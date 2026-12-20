/**
 * Flow test for the partial-failure alert in cron-create-deliveries.
 *
 * The alert used to load admins from `profiles` filtered by a `role`
 * column that does not exist in the live schema, so it always threw and
 * the failure was only visible as a console.error. This test serves the
 * real handler over HTTP on a faked Bahia day 1, forces one delivery
 * creation to fail, and makes the recipients RPC fail too. It pins the
 * preserved contract:
 * - logCronSuccess runs BEFORE the alert is attempted (the work is
 *   recorded as done, exactly as today);
 * - the alert is attempted through tonart_admin_alert_recipients and its
 *   failure does not change the handler's result (207 + the error list);
 * - no e-mail leaves.
 *
 * Against the pre-fix function this test fails: the old code never calls
 * the recipients RPC (it queries `profiles` by `role`, which the stub
 * answers with the live schema's 42703 error).
 *
 * NOTE: importing the function starts its HTTP server on port 8000, so
 * run this file on its own (deno test cron-create-deliveries.test.ts),
 * not in parallel with other server-binding Edge tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { FakeTime } from "https://deno.land/std@0.224.0/testing/time.ts";

const SUPABASE_URL = "https://test.supabase.co";
const CRON_SECRET = "test-cron-secret";

Deno.env.set("SUPABASE_URL", SUPABASE_URL);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
Deno.env.set("CRON_SECRET", CRON_SECRET);
Deno.env.set("EMAIL_API_KEY", "test-email-key");
Deno.env.set("EMAIL_FROM", "alerts@test.co");
Deno.env.set("FRONTEND_URL", "https://example.com");

const realFetch = globalThis.fetch;

interface StubState {
  sends: string[];
  order: string[];
}

const state: StubState = { sends: [], order: [] };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function postgrestError(code: string, message: string, status: number): Response {
  return jsonResponse({ code, message, details: null, hint: null }, status);
}

globalThis.fetch = ((
  input: RequestInfo | URL,
  init?: RequestInit,
) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();

  if (url.startsWith("https://api.resend.com/")) {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      to: string | string[];
    };
    state.sends.push(Array.isArray(body.to) ? body.to[0] : body.to);
    return Promise.resolve(jsonResponse({ id: `email-${state.sends.length}` }));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/rpc/`)) {
    const fn = url.slice(`${SUPABASE_URL}/rest/v1/rpc/`.length).split("?")[0];

    if (fn === "check_rate_limit") {
      return Promise.resolve(jsonResponse(true));
    }
    if (fn === "start_cron_job_log") {
      return Promise.resolve(
        jsonResponse("11111111-1111-1111-1111-111111111111"),
      );
    }
    if (fn === "complete_cron_job_log") {
      state.order.push("complete_cron_job_log");
      return Promise.resolve(jsonResponse(null));
    }
    if (fn === "tonart_admin_alert_recipients") {
      state.order.push("tonart_admin_alert_recipients");
      return Promise.resolve(
        postgrestError(
          "PGRST202",
          "Could not find the function public.tonart_admin_alert_recipients",
          404,
        ),
      );
    }
    return Promise.resolve(jsonResponse(null));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/system_settings`)) {
    return Promise.resolve(jsonResponse({ value: "5" }));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/holidays`)) {
    return Promise.resolve(jsonResponse([]));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/subscriptions`)) {
    return Promise.resolve(
      jsonResponse([
        {
          id: "sub-1",
          user_id: "user-1",
          plan_type: "monthly",
          deliveries_total: 2,
        },
      ]),
    );
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/subscription_deliveries`)) {
    if (method === "POST") {
      return Promise.resolve(
        postgrestError(
          "23505",
          "duplicate key value violates unique constraint",
          400,
        ),
      );
    }
    return Promise.resolve(jsonResponse([]));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/cron_job_logs`)) {
    return Promise.resolve(new Response(null, { status: 201 }));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/profiles`)) {
    // Live-schema emulation: profiles has no `role` column.
    if (url.includes("role=")) {
      return Promise.resolve(
        postgrestError("42703", "column profiles.role does not exist", 400),
      );
    }
    return Promise.resolve(jsonResponse([]));
  }

  return realFetch(input, init);
}) as typeof fetch;

await import("./index.ts");

Deno.test({
  name: "partial failure alert failure leaves the logged success and the 207 result intact",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    // 2026-12-01 15:00 UTC == 12:00 in America/Bahia: day 1, the only day
    // this cron does work.
    const time = new FakeTime("2026-12-01T15:00:00.000Z");
    try {
      const response = await realFetch("http://127.0.0.1:8000/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-cron-secret": CRON_SECRET,
        },
        body: "{}",
      });
      const body = await response.json();

      assertEquals(response.status, 207);
      assertEquals(body.success, false);
      assertEquals(body.errors.length, 1);
      assertEquals(body.deliveriesCreated, 0);

      const successAt = state.order.indexOf("complete_cron_job_log");
      const alertAt = state.order.indexOf("tonart_admin_alert_recipients");
      assertEquals(successAt >= 0, true);
      assertEquals(alertAt > successAt, true);
      assertEquals(state.sends, []);
    } finally {
      time.restore();
    }
  },
});
