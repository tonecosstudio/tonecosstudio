import { supabase } from '@/integrations/supabase/client';

export interface OrdersCounts {
  all: number;
  subscription_delivery: number;
  manual_payment: number;
  quote: number;
}

export async function fetchOrdersCounts(): Promise<OrdersCounts> {
  const [subscriptionDeliveries, payments, quotes] = await Promise.all([
    supabase.from('subscription_deliveries').select('id', { count: 'exact', head: true }),
    supabase.from('manual_payments').select('id', { count: 'exact', head: true }),
    supabase.from('quotes').select('id', { count: 'exact', head: true }),
  ]);

  const subscriptionDeliveriesCount = subscriptionDeliveries.count || 0;
  const paymentsCount = payments.count || 0;
  const quotesCount = quotes.count || 0;

  return {
    all: subscriptionDeliveriesCount + paymentsCount + quotesCount,
    subscription_delivery: subscriptionDeliveriesCount,
    manual_payment: paymentsCount,
    quote: quotesCount,
  };
}
