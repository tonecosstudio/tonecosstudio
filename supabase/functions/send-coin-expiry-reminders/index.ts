import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { assertRateLimitedAdmin } from "../_shared/admin-rate-limit.ts";
import {
  EmailService,
  escapeHtml,
  getEmailConfig,
  sanitizeEmailSubject,
} from "../_shared/email.ts";
import { getPublicBaseUrl } from "../_shared/public-url.ts";
import { requireRateLimitedSharedSecret } from "../_shared/secret-rate-limit.ts";
import { getServiceClient } from "../_shared/supabase.ts";

/**
 * Daily bonus-Coins expiry reminders (30/14/3 days), phase 2 of the
 * cashback writer act (migration 20261221090000, decision D-CB3).
 *
 * The database owns the truth: `tonecos_coin_expiry_reminder_candidates`
 * lists the bonus lots (cashback_bonus and shipment_bonus) whose expiry
 * date is exactly 30, 14 or 3 days ahead, with positive FIFO remaining
 * and no reminder recorded for that band. This function claims each lot
 * BEFORE sending (`record_tonecos_coin_expiry_reminder`): a claimed lot
 * is never reminded twice for the same band, even across overlapping
 * runs. Claim-before-send is at-most-once by design -- a crash between
 * the claim and the send loses that one reminder instead of risking a
 * duplicate. One e-mail per customer, listing every claimed lot.
 *
 * Fail-closed like the other cron functions of the house: without the
 * caller's CRON_SECRET (x-cron-secret header) or an admin session,
 * nothing is read and nothing is sent.
 */

interface CandidateRow {
  entry_id: string;
  user_id: string;
  email: string | null;
  expires_at: string;
  band_days: number;
  remaining: number;
}

interface ClaimedLot {
  entryId: string;
  expiresAt: string;
  bandDays: number;
  remaining: number;
}

function json(
  body: unknown,
  corsHeaders: HeadersInit,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}

async function authorize(req: Request): Promise<Response | null> {
  if (req.headers.has("x-cron-secret")) {
    return await requireRateLimitedSharedSecret(
      req,
      "CRON_SECRET",
      "x-cron-secret",
      "send-coin-expiry-reminders",
    );
  }

  const admin = await assertRateLimitedAdmin(
    req,
    "send-coin-expiry-reminders-manual",
  );
  return admin.rateLimited ?? null;
}

function formatCoins(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid expiry date from candidates: ${iso}`);
  }
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Bahia",
    dateStyle: "long",
  }).format(parsed);
}

function generateEmailBody(lots: ClaimedLot[], siteUrl: string): string {
  const items = lots
    .map(
      (lot) =>
        `<li><strong>${formatCoins(lot.remaining)} Coins</strong> vencem em ${lot.bandDays} dias (${escapeHtml(formatDate(lot.expiresAt))})</li>`,
    )
    .join("\n      ");
  const accountUrl = new URL("/", siteUrl).toString();
  return `<!doctype html>
<html lang="pt-BR">
  <body style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
    <h1>Seus Coins de bônus estão perto de vencer</h1>
    <p>Estes bônus têm validade de 12 meses e ainda estão disponíveis:</p>
    <ul>
      ${items}
    </ul>
    <p>Use seus Coins na sua próxima peça antes do vencimento -- eles valem desconto de verdade, em até 40% do valor da peça.</p>
    <p><a href="${escapeHtml(accountUrl)}">Ver meus Coins</a></p>
  </body>
</html>`;
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        ...corsHeaders,
        "Access-Control-Allow-Methods": "POST",
      },
    });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, corsHeaders, 405);
    }

    const forbidden = await authorize(req);
    if (forbidden) return forbidden;

    const supabase = getServiceClient();

    const { data: candidateData, error: candidateError } = await supabase.rpc(
      "tonecos_coin_expiry_reminder_candidates",
    );
    if (candidateError) {
      throw new Error(
        `Failed to fetch expiry reminder candidates: ${candidateError.message}`,
      );
    }
    const candidates = (candidateData || []) as CandidateRow[];
    if (candidates.length === 0) {
      return json(
        { success: true, candidates: 0, claimed: 0, emailsSent: 0, failureCount: 0 },
        corsHeaders,
      );
    }

    // Claim first: only the lots this run records are sent by this run.
    const claimedByUser = new Map<
      string,
      { email: string; lots: ClaimedLot[] }
    >();
    let claimedCount = 0;
    for (const candidate of candidates) {
      if (typeof candidate.email !== "string" || !candidate.email.trim()) {
        continue;
      }
      const { data: claimed, error: claimError } = await supabase.rpc(
        "record_tonecos_coin_expiry_reminder",
        { p_entry_id: candidate.entry_id, p_band_days: candidate.band_days },
      );
      if (claimError) {
        throw new Error(
          `Failed to claim reminder for entry ${candidate.entry_id}: ${claimError.message}`,
        );
      }
      if (claimed !== true) continue;
      claimedCount += 1;
      const group = claimedByUser.get(candidate.user_id) ?? {
        email: candidate.email,
        lots: [],
      };
      group.lots.push({
        entryId: candidate.entry_id,
        expiresAt: candidate.expires_at,
        bandDays: candidate.band_days,
        remaining: Number(candidate.remaining),
      });
      claimedByUser.set(candidate.user_id, group);
    }

    const siteUrl = getPublicBaseUrl(["SITE_URL", "BASE_URL"]);
    const emailService = new EmailService(
      getEmailConfig({ fromName: "TONART Coins" }),
    );

    let emailsSent = 0;
    let failureCount = 0;
    for (const [userId, group] of claimedByUser) {
      const nearestBand = Math.min(...group.lots.map((lot) => lot.bandDays));
      try {
        await emailService.sendEmail({
          to: group.email,
          subject: sanitizeEmailSubject(
            `Seus Coins vencem em ${nearestBand} dias`,
          ),
          html: generateEmailBody(group.lots, siteUrl),
        });
        emailsSent += 1;
      } catch (error) {
        // The lots stay claimed (at-most-once): the failure is reported
        // in the run summary instead of retried into a duplicate.
        console.error(
          `Failed to send coin expiry reminder to customer ${userId}`,
          error,
        );
        failureCount += 1;
      }
    }

    return json(
      {
        success: failureCount === 0,
        candidates: candidates.length,
        claimed: claimedCount,
        emailsSent,
        failureCount,
        generatedAt: new Date().toISOString(),
      },
      corsHeaders,
      failureCount === 0 ? 200 : 207,
    );
  } catch (error) {
    console.error("Error in send-coin-expiry-reminders function:", error);
    return json(
      { success: false, error: "Internal server error" },
      corsHeaders,
      500,
    );
  }
});
