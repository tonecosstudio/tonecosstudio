/**
 * Admin alert recipients, derived from the canonical admin authority
 * (private_api.admin_users) through the public.tonart_admin_alert_recipients
 * RPC (migration 20261216130000).
 *
 * This is the single source Edge Functions use to address admin alerts:
 * the recipient set is exactly the set the admin panel treats as admins.
 * Throws on RPC error; each caller applies its own error contract
 * (warn-and-return, log-and-continue, or propagate to a 500).
 */

export interface AdminAlertRecipient {
  user_id: string;
  email: string;
  full_name: string | null;
}

interface AdminRecipientsClient {
  rpc(
    fn: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{
    data: unknown;
    error: { message: string } | null;
  }>;
}

export async function getAdminAlertRecipients(
  supabase: AdminRecipientsClient,
): Promise<AdminAlertRecipient[]> {
  const { data, error } = await supabase.rpc("tonart_admin_alert_recipients");

  if (error) {
    throw new Error(`Failed to load admin alert recipients: ${error.message}`);
  }

  return (data ?? []) as AdminAlertRecipient[];
}
