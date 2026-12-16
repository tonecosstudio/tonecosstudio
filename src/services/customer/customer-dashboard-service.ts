import { supabase } from "@/integrations/supabase/client";
import { assertCurrentUserId } from "@/services/auth/current-user";

type CustomerDashboardQuote = {
  id: string;
  status: string | null;
  created_at: string;
};

type CustomerDashboardCollector = {
  collector_level: number | null;
  collector_xp: number | null;
  pieces_owned: number | null;
  total_spent: number | null;
};

type CustomerDashboardNotification = {
  id: string;
  title: string;
  message: string;
  created_at: string;
};

type CustomerDashboardStats = {
  quotes: CustomerDashboardQuote[];
  totalQuotes: number;
  totalLikes: number;
  totalWishlist: number;
  collector: CustomerDashboardCollector | null;
};

export async function getCustomerDashboardStats(userId: string): Promise<CustomerDashboardStats> {
  await assertCurrentUserId(userId);

  const quotesRes = await supabase
    .from("quotes")
    .select("id, status, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(5);

  if (quotesRes.error) throw quotesRes.error;

  const quotes = (quotesRes.data ?? []) as CustomerDashboardQuote[];

  return {
    quotes,
    totalQuotes: quotes.length,
    // The current schema has no model_likes or wishlist table (the live
    // catalog persists neither), so both counts are factually zero. The
    // dead queries were removed in the stage-4 types correction; they made
    // this whole read throw, taking the live quotes data with it.
    totalLikes: 0,
    totalWishlist: 0,
    // The current profiles table carries no collector columns
    // (collector_level/collector_xp/pieces_owned/total_spent are retired
    // schema), so the collector summary has no live source here and stays
    // null until it is rebuilt on the live Coins lineage.
    collector: null,
  };
}

export async function listCustomerDashboardNotifications(
  userId: string,
): Promise<CustomerDashboardNotification[]> {
  await assertCurrentUserId(userId);

  const { data, error } = await supabase
    .from("user_notifications")
    .select("id,title,message,created_at")
    .eq("user_id", userId)
    .eq("is_read", false)
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) throw error;
  return (data ?? []).map((notification) => ({
    ...notification,
    message: notification.message ?? "",
  }));
}
