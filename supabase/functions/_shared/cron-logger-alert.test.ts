/**
 * Flow tests for the cron error alert path in cron-logger.ts
 * (logCronError -> sendCronErrorAlert -> getAdminAlertRecipients).
 *
 * Until this file, that path had zero coverage: the recipient query read
 * `profiles.role`, a column that does not exist in the live schema, so the
 * alert died silently (warn + return) for every cron failure. These tests
 * stub fetch at the PostgREST boundary and emulate the live schema --
 * including the 42703 error a `profiles` query filtered by `role` returns
 * in production -- so the "two recipients" case FAILS against the pre-fix
 * cron-logger and passes with the recipients RPC in place.
 *
 * Contracts pinned here (unchanged by the fix):
 * - recipients resolve => one e-mail per admin;
 * - recipients RPC errors or is empty => warn + return, never throws,
 *   no e-mail is sent (the cron log remains the primary record).
 */

import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";

const SUPABASE_URL = "https://test.supabase.co";

Deno.env.set("SUPABASE_URL", SUPABASE_URL);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
Deno.env.set("EMAIL_API_KEY", "test-email-key");
Deno.env.set("EMAIL_FROM", "alerts@test.co");
Deno.env.set("FRONTEND_URL", "https://example.com");

const { logCronError } = await import("./cron-logger.ts");

type RecipientsMode = "two" | "error" | "empty";

interface StubState {
  mode: RecipientsMode;
  sends: Array<{ to: string; subject: string }>;
  rpcCalls: string[];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function installStub(state: StubState): () => void {
  const original = globalThis.fetch;

  globalThis.fetch = ((
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

    if (url.startsWith("https://api.resend.com/")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        to: string | string[];
        subject: string;
      };
      const to = Array.isArray(body.to) ? body.to[0] : body.to;
      state.sends.push({ to, subject: body.subject });
      return Promise.resolve(jsonResponse({ id: `email-${state.sends.length}` }));
    }

    if (url.startsWith(`${SUPABASE_URL}/rest/v1/rpc/`)) {
      const fn = url
        .slice(`${SUPABASE_URL}/rest/v1/rpc/`.length)
        .split("?")[0];
      state.rpcCalls.push(fn);

      if (fn === "fail_cron_job_log") {
        return Promise.resolve(jsonResponse(null));
      }

      if (fn === "tonart_admin_alert_recipients") {
        if (state.mode === "error") {
          return Promise.resolve(
            jsonResponse(
              {
                code: "PGRST202",
                message: "Could not find the function public.tonart_admin_alert_recipients",
                details: null,
                hint: null,
              },
              404,
            ),
          );
        }
        if (state.mode === "empty") {
          return Promise.resolve(jsonResponse([]));
        }
        return Promise.resolve(
          jsonResponse([
            {
              user_id: "admin-1",
              email: "admin1@test.co",
              full_name: "Admin One",
            },
            {
              user_id: "admin-2",
              email: "admin2@test.co",
              full_name: "Admin Two",
            },
          ]),
        );
      }

      return Promise.resolve(jsonResponse(null));
    }

    if (url.startsWith(`${SUPABASE_URL}/rest/v1/cron_job_logs`)) {
      return Promise.resolve(
        jsonResponse({
          job_name: "test-job",
          started_at: "2026-12-16T12:00:00.000Z",
        }),
      );
    }

    if (url.startsWith(`${SUPABASE_URL}/rest/v1/profiles`)) {
      // Live-schema emulation: profiles has no `role` column, so any query
      // filtering by it fails exactly like PostgREST does in production.
      if (url.includes("role=")) {
        return Promise.resolve(
          jsonResponse(
            {
              code: "42703",
              message: "column profiles.role does not exist",
              details: null,
              hint: null,
            },
            400,
          ),
        );
      }
      return Promise.resolve(jsonResponse([]));
    }

    throw new Error(`Unexpected fetch in test: ${url}`);
  }) as typeof fetch;

  return () => {
    globalThis.fetch = original;
  };
}

async function runAlert(mode: RecipientsMode): Promise<StubState> {
  const state: StubState = { mode, sends: [], rpcCalls: [] };
  const restore = installStub(state);
  try {
    await logCronError("log-1", new Error("kaboom"));
  } finally {
    restore();
  }
  return state;
}

Deno.test("cron error alert e-mails every admin recipient", async () => {
  const state = await runAlert("two");

  assertEquals(state.rpcCalls.includes("tonart_admin_alert_recipients"), true);
  assertEquals(
    state.sends.map((send) => send.to),
    ["admin1@test.co", "admin2@test.co"],
  );
});

Deno.test("cron error alert warns and returns when the recipients RPC fails", async () => {
  // logCronError resolving at all is the assertion: the alert path must
  // never throw, and no e-mail may leave.
  const state = await runAlert("error");

  assertEquals(state.sends, []);
});

Deno.test("cron error alert warns and returns when there are no admins", async () => {
  const state = await runAlert("empty");

  assertEquals(state.sends, []);
});
