/**
 * Flow tests for send-alert-digest recipient resolution.
 *
 * The digest used to intersect notification subscribers with `profiles`
 * filtered by a `role` column that does not exist in the live schema, so
 * with at least one subscriber the function died with a 500 before any
 * send. These tests serve the real handler over HTTP with fetch stubbed
 * at the PostgREST boundary (the stub emulates the live schema, including
 * the 42703 error for `profiles` queries filtered by `role`), so the
 * happy path FAILS against the pre-fix function and passes once the
 * admin condition comes from the tonart_admin_alert_recipients RPC
 * (private_api.admin_users).
 *
 * Contracts pinned here:
 * - a subscriber who is not an admin receives nothing (SSOT intersection);
 * - a recipients RPC error keeps the current contract: HTTP 500.
 *
 * NOTE: importing the function starts its HTTP server on port 8000, so
 * run this file on its own (deno test send-alert-digest.test.ts), not in
 * parallel with other server-binding Edge tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";

const SUPABASE_URL = "https://test.supabase.co";
const CRON_SECRET = "test-cron-secret";
const ADMIN_1 = "11111111-1111-1111-1111-111111111111";
const ADMIN_2 = "22222222-2222-2222-2222-222222222222";

Deno.env.set("SUPABASE_URL", SUPABASE_URL);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
Deno.env.set("CRON_SECRET", CRON_SECRET);
Deno.env.set("EMAIL_API_KEY", "test-email-key");
Deno.env.set("EMAIL_FROM", "alerts@test.co");
Deno.env.set("SITE_URL", "https://example.com");

const realFetch = globalThis.fetch;

interface StubState {
  recipientsMode: "one" | "error";
  sends: string[];
  profilesQueryIds: string[] | null;
}

const state: StubState = {
  recipientsMode: "one",
  sends: [],
  profilesQueryIds: null,
};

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
  const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = decodeURIComponent(rawUrl);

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

    if (fn === "tonart_admin_alert_recipients") {
      if (state.recipientsMode === "error") {
        return Promise.resolve(
          postgrestError(
            "PGRST202",
            "Could not find the function public.tonart_admin_alert_recipients",
            404,
          ),
        );
      }
      // Only ADMIN_1 is an admin; ADMIN_2 subscribes but is not one.
      return Promise.resolve(
        jsonResponse([
          { user_id: ADMIN_1, email: "admin1@test.co", full_name: "Admin One" },
        ]),
      );
    }

    return Promise.resolve(jsonResponse(null));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/production_queue`)) {
    return Promise.resolve(jsonResponse([]));
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/admin_notification_settings`)) {
    return Promise.resolve(
      jsonResponse([{ user_id: ADMIN_1 }, { user_id: ADMIN_2 }]),
    );
  }

  if (url.startsWith(`${SUPABASE_URL}/rest/v1/profiles`)) {
    // Live-schema emulation: profiles has no `role` column.
    if (url.includes("role=")) {
      return Promise.resolve(
        postgrestError("42703", "column profiles.role does not exist", 400),
      );
    }
    const match = url.match(/id=in\.\(([^)]*)\)/);
    const ids = match ? match[1].split(",").filter(Boolean) : [];
    state.profilesQueryIds = ids;
    const directory: Record<string, { id: string; email: string }> = {
      [ADMIN_1]: { id: ADMIN_1, email: "admin1@test.co" },
      [ADMIN_2]: { id: ADMIN_2, email: "admin2@test.co" },
    };
    return Promise.resolve(
      jsonResponse(ids.map((id) => directory[id]).filter(Boolean)),
    );
  }

  // Anything else (including this test's own call to the function under
  // test on 127.0.0.1:8000) goes to the real fetch.
  return realFetch(input, init);
}) as typeof fetch;

await import("./index.ts");

interface DigestResponseBody {
  success?: boolean;
  totalSubscribers?: number;
  error?: string;
}

async function postDigest(): Promise<{ status: number; body: DigestResponseBody }> {
  const response = await realFetch("http://127.0.0.1:8000/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-cron-secret": CRON_SECRET,
    },
    body: "{}",
  });
  return { status: response.status, body: await response.json() };
}

const testOptions = { sanitizeOps: false, sanitizeResources: false };

Deno.test({
  name: "digest reaches only subscribers who are admins",
  ...testOptions,
  fn: async () => {
    state.recipientsMode = "one";
    state.sends = [];
    state.profilesQueryIds = null;

    const { status, body } = await postDigest();

    assertEquals(status, 200);
    assertEquals(body.totalSubscribers, 1);
    assertEquals(state.profilesQueryIds, [ADMIN_1]);
    assertEquals(state.sends, ["admin1@test.co"]);
  },
});

Deno.test({
  name: "digest keeps the 500 contract when the recipients RPC fails",
  ...testOptions,
  fn: async () => {
    state.recipientsMode = "error";
    state.sends = [];

    const { status, body } = await postDigest();

    assertEquals(status, 500);
    assertEquals(body.success, false);
    assertEquals(state.sends, []);
  },
});
