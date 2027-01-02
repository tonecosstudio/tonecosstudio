// Envia os avisos de pedido que o banco deixou pendentes em order_emails.
// Não recebe conteúdo nem destinatário: chamar de fora só adianta o que já ia sair.

import {
  EmailService,
  getEmailConfig,
  sanitizeEmailSubject,
} from "../_shared/email.ts";
import {
  CONTACT_EMAIL,
  type OrderEmailDetails,
  renderOrderEmail,
} from "../_shared/order-email-template.ts";
import { getServiceClient } from "../_shared/supabase.ts";

interface PendingEmail {
  id: string;
  recipient_email: string;
  title: string;
  message: string;
  path: string;
  button: string;
  /** Nulo quando o aviso não aponta para um pedido ou uma assinatura. */
  details?: OrderEmailDetails | null;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  try {
    // Antes de reservar: sem a chave, nada é tirado da fila nem conta tentativa.
    const config = getEmailConfig({ baseUrlEnvNames: ["SITE_URL"] });
    const email = new EmailService(config);
    const service = getServiceClient();
    const { data, error } = await service.rpc("claim_order_emails", {
      p_limit: 20,
    });
    if (error) throw new Error(error.message);

    let sent = 0;
    for (const row of (data ?? []) as PendingEmail[]) {
      const result: { p_provider_message_id?: string; p_error?: string } = {};
      try {
        const { id } = await email.sendEmail({
          to: row.recipient_email,
          subject: sanitizeEmailSubject(row.title),
          html: renderOrderEmail({
            ...row,
            url: new URL(row.path, config.baseUrl).href,
          }),
          // Equipe responde direto ao cliente; cliente responde à loja.
          replyTo: row.details?.replyTo || CONTACT_EMAIL,
          // Se o registro abaixo falhar, a repetição não chega duas vezes.
          idempotencyKey: row.id,
        });
        result.p_provider_message_id = id;
        sent += 1;
      } catch (cause) {
        result.p_error = cause instanceof Error ? cause.message : "unknown";
        console.error("order email:", result.p_error);
      }
      const { error: saveError } = await service.rpc("finish_order_email", {
        p_id: row.id,
        ...result,
      });
      if (saveError) console.error("order email result:", saveError.message);
    }
    return json({ ok: true, sent });
  } catch (cause) {
    console.error(
      "tonart-order-emails:",
      cause instanceof Error ? cause.message : cause,
    );
    return json({ ok: false }, 500);
  }
});
