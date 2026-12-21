import { supabase } from "@/integrations/supabase/client";
import {
  assertCurrentUserId,
  requireAuthenticatedUserId,
} from "@/services/auth/current-user";
import { fetchActiveSubscriptionSummary } from "@/services/subscriptions/subscription-summary-service";
import type {
  ActiveSubscription,
  ProfilePaymentMethod,
} from "@/types/profile-sections";

interface ProfileSectionRpcError {
  message: string;
}

interface ProfileSectionRpcClient {
  rpc(
    name: "delete_profile_payment_method",
    args: { p_payment_method_id: string }
  ): Promise<{ data: string | null; error: ProfileSectionRpcError | null }>;
  rpc(
    name: "set_default_profile_payment_method",
    args: { p_payment_method_id: string }
  ): Promise<{ data: string | null; error: ProfileSectionRpcError | null }>;
}

const profileSectionRpc = supabase as unknown as ProfileSectionRpcClient;

interface ProfilePaymentMethodsQuery extends PromiseLike<{
  data: ProfilePaymentMethod[] | null;
  error: { message: string } | null;
}> {
  eq(column: string, value: string | boolean): ProfilePaymentMethodsQuery;
  order(column: string, options?: { ascending?: boolean }): ProfilePaymentMethodsQuery;
}

interface ProfileSectionsGateway {
  from(table: "payment_methods"): {
    select(columns: "*"): ProfilePaymentMethodsQuery;
  };
}

const profileSectionsGateway = supabase as unknown as ProfileSectionsGateway;

export async function listProfilePaymentMethods(userId: string): Promise<ProfilePaymentMethod[]> {
  await assertCurrentUserId(userId);

  const { data, error } = await profileSectionsGateway
    .from("payment_methods")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("is_default", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function deleteProfilePaymentMethod(paymentMethodId: string): Promise<void> {
  await requireAuthenticatedUserId();

  const { error } = await profileSectionRpc.rpc("delete_profile_payment_method", {
    p_payment_method_id: paymentMethodId,
  });

  if (error) throw error;
}

export async function setDefaultProfilePaymentMethod(paymentMethodId: string): Promise<void> {
  await requireAuthenticatedUserId();

  const { error } = await profileSectionRpc.rpc("set_default_profile_payment_method", {
    p_payment_method_id: paymentMethodId,
  });

  if (error) throw error;
}

export async function getActiveSubscription(userId: string): Promise<ActiveSubscription | null> {
  await assertCurrentUserId(userId);
  return fetchActiveSubscriptionSummary(userId);
}
