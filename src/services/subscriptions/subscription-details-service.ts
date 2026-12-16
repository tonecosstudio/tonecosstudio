import { supabase } from "@/integrations/supabase/client";
import {
  fetchActiveSubscriptionSummary,
  type ActiveSubscriptionSummary,
} from "@/services/subscriptions/subscription-summary-service";

interface SubscriptionCollectionSummary {
  id: string;
  name: string;
  slug: string;
}

interface SubscriptionPlanSummary {
  id: string;
  name: string;
  price: number;
  billing_interval: string | null;
  deliveries_per_cycle: number | null;
}

interface ActiveSubscriptionDetails extends ActiveSubscriptionSummary {
  collections_list: SubscriptionCollectionSummary[];
  plan: SubscriptionPlanSummary | null;
}



export async function fetchActiveSubscriptionDetails(
  userId: string,
): Promise<ActiveSubscriptionDetails | null> {
  const subscription = await fetchActiveSubscriptionSummary(userId);

  if (!subscription) {
    return null;
  }

  // The current schema links a subscription to its collection directly
  // (subscriptions.collection_id); the retired subscription_collections
  // join table does not exist. The list therefore holds at most one entry.
  const [collectionQuery, planQuery] = await Promise.all([
    subscription.collection_id
      ? supabase
          .from("collections")
          .select("id, name, slug")
          .eq("id", subscription.collection_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    subscription.plan_id
      ? supabase
          .from("subscription_plans")
          .select("id, name, price, billing_interval, deliveries_per_cycle")
          .eq("id", subscription.plan_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (collectionQuery.error) {
    throw collectionQuery.error;
  }

  if (planQuery.error) {
    throw planQuery.error;
  }

  return {
    ...subscription,
    collections_list: collectionQuery.data
      ? [
          {
            id: collectionQuery.data.id,
            name: collectionQuery.data.name,
            slug: collectionQuery.data.slug ?? "",
          },
        ]
      : [],
    plan: planQuery.data,
  };
}
