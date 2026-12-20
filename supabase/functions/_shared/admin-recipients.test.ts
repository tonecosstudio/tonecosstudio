/**
 * Unit tests for admin-recipients.ts
 *
 * The helper is the single source Edge Functions use to resolve admin
 * alert recipients (public.tonart_admin_alert_recipients, backed by
 * private_api.admin_users). These tests pin its contract: rows pass
 * through, an RPC error throws (each caller applies its own error
 * contract), and an empty recipient set resolves to an empty list.
 */

import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { getAdminAlertRecipients } from "./admin-recipients.ts";

function fakeClient(result: {
  data: unknown;
  error: { message: string } | null;
}) {
  const calls: string[] = [];
  return {
    calls,
    rpc(fn: string) {
      calls.push(fn);
      return Promise.resolve(result);
    },
  };
}

Deno.test("getAdminAlertRecipients returns the RPC rows", async () => {
  const rows = [
    { user_id: "admin-1", email: "admin1@test.co", full_name: "Admin One" },
    { user_id: "admin-2", email: "admin2@test.co", full_name: null },
  ];
  const client = fakeClient({ data: rows, error: null });

  const recipients = await getAdminAlertRecipients(client);

  assertEquals(recipients, rows);
  assertEquals(client.calls, ["tonart_admin_alert_recipients"]);
});

Deno.test("getAdminAlertRecipients throws on RPC error", async () => {
  const client = fakeClient({
    data: null,
    error: { message: "Could not find the function" },
  });

  await assertRejects(
    () => getAdminAlertRecipients(client),
    Error,
    "Failed to load admin alert recipients: Could not find the function",
  );
});

Deno.test("getAdminAlertRecipients resolves to [] when there are no admins", async () => {
  const client = fakeClient({ data: null, error: null });

  assertEquals(await getAdminAlertRecipients(client), []);
});
