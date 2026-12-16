import { supabase } from "@/integrations/supabase/client";
import { fetchOrdersCounts } from "@/services/admin/orders/orders-counts-service";
import { fetchAdminUsers } from "@/services/admin/users/admin-users-service";
import { fetchUnifiedOrders } from "@/services/admin/orders/orders-service";
import { fetchAdminOrderMetrics } from "@/services/admin/orders/admin-order-metrics-service";
import { fetchActiveSubscriptionCount } from "@/services/admin/analytics/admin-subscription-analytics-service";

export type AdminAnalyticsStats = {
  totalUsers: number;
  totalOrders: number;
  totalModels: number;
  activeSubscriptions: number;
  totalRevenue: number;
  avgCompletion: number;
};

export type RecentUser = {
  id: string;
  email: string;
  created_at: string;
};

export type RecentOrder = {
  id: string;
  status: string;
  created_at: string;
};

export type TopCollector = {
  id: string;
  display_name: string | null;
  full_name: string | null;
  collector_level: number | null;
  pieces_owned: number | null;
  total_spent: number | null;
};

export type CollectionsStats = {
  total: number;
  active: number;
  inactive: number;
};

export async function fetchAdminAnalyticsStats(): Promise<AdminAnalyticsStats> {
  const [
    { count: totalUsers },
    ordersCounts,
    { data: publishedModelCount },
    activeSubscriptions,
    orderMetrics,
  ] = await Promise.all([
    supabase.from("profiles").select("*", { count: "exact", head: true }),
    fetchOrdersCounts(),
    // Published models only, counted at the source: the direct read on
    // public_catalog_models is revoked (migration
    // 20261216193000_public_catalog_preview_leak_hardening), and the old
    // head count also inflated the metric with the Telegram preview rows
    // (27,565 total vs 23,303 published).
    supabase.rpc("public_catalog_published_count"),
    fetchActiveSubscriptionCount(),
    fetchAdminOrderMetrics(),
  ]);

  // The current profiles table has no profile_completion column, so the
  // average completion metric has no live source; the dead select always
  // errored and the metric already fell back to 0 in production.
  const avgCompletion = 0;

  return {
    totalUsers: totalUsers || 0,
    totalOrders: ordersCounts.all,
    totalModels: publishedModelCount || 0,
    activeSubscriptions,
    totalRevenue: orderMetrics.revenue,
    avgCompletion: Math.round(avgCompletion),
  };
}

export async function fetchAdminAnalyticsRecentUsers(): Promise<RecentUser[]> {
  const users = await fetchAdminUsers();
  return users
    .map((user) => ({
      id: user.id,
      email: user.email || "",
      created_at: user.created_at,
    }))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);
}

export async function fetchAdminAnalyticsRecentOrders(): Promise<RecentOrder[]> {
  const recentOrders = await fetchUnifiedOrders(
    {
      type: "all",
      status: [],
      dateFrom: null,
      dateTo: null,
      searchQuery: "",
    },
    {
      page: 1,
      pageSize: 5,
    },
  );

  return recentOrders.data.map((order) => ({
    id: order.id,
    status: order.status,
    created_at: order.createdAt,
  }));
}

export async function fetchAdminAnalyticsTopCollectors(): Promise<TopCollector[]> {
  // The current profiles table carries no collector ranking columns
  // (collector_level, pieces_owned, total_spent and display_name all
  // belong to the retired schema), so the top-collectors ranking has no
  // live source. The old select always errored and threw, taking the
  // analytics section down; the ranking stays empty until it is rebuilt
  // on the live Coins lineage (registered in the stage-4 correction).
  return [];
}

export async function fetchAdminAnalyticsCollectionsStats(): Promise<CollectionsStats> {
  const { data, error } = await supabase.from("collections").select("id, name, is_active");
  if (error) throw error;

  const active = data?.filter((c) => c.is_active).length || 0;
  const inactive = data?.filter((c) => !c.is_active).length || 0;

  return { total: data?.length || 0, active, inactive };
}
