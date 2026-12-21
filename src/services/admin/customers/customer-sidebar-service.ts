import { log } from "@/lib/logger";
import { fetchOrdersByUserId } from "@/services/admin/orders/orders-service";
import { updateDeliveryStatus } from "@/services/admin/delivery/delivery-detail-service";
import {
  fetchActiveSubscriptionSummary,
  type ActiveSubscriptionSummary,
} from "@/services/subscriptions/subscription-summary-service";
import {
  fetchCustomerProfile,
  type CustomerProfileData,
} from "@/services/admin/customers/customer-profile-service";
import type { UnifiedOrder, OrderStatus } from "@/types/admin/orders";

export type CustomerProfile = CustomerProfileData;

export interface CustomerSidebarOrder {
  id: string;
  type: "subscription_delivery";
  reference_number: string;
  user_id: string;
  amount: number;
  status: OrderStatus;
  payment_type: string | null;
  created_at: string;
  tracking_code?: string;
}

export interface CustomerSidebarQuote {
  id: string;
  user_id: string;
  status: string;
  payment_status: string;
  total_amount: number;
  created_at: string;
  items_count?: number;
  items_summary?: string;
  notes?: string | null;
}

export interface CustomerSidebarSubscription {
  id: string;
  user_id: string;
  collection_id: string;
  plan_type: string;
  status: string;
  next_delivery_date: string;
  created_at: string;
  updated_at: string;
  deliveries_completed: number;
  deliveries_total: number | null;
  total_paid: number | null;
  payment_method: string | null;
}

export interface CustomerSidebarPayment {
  id: string;
  reference_number: string;
  user_id: string;
  amount: number;
  status: string;
  payment_type: string;
  payment_method_label: string;
  created_at: string;
}

export interface CustomerSidebarData {
  profile: CustomerProfile | null;
  orders: CustomerSidebarOrder[];
  quotes: CustomerSidebarQuote[];
  subscription: CustomerSidebarSubscription | null;
  payments: CustomerSidebarPayment[];
}

function toSidebarOrder(order: UnifiedOrder): CustomerSidebarOrder | null {
  if (order.type !== "subscription_delivery") {
    return null;
  }

  return {
    id: order.id,
    type: order.type,
    reference_number: order.id,
    user_id: order.customer.id,
    amount: order.amount,
    status: order.status,
    payment_type: "subscription_delivery",
    created_at: order.createdAt,
    tracking_code: order.trackingCode ?? undefined,
  };
}

function toSidebarSubscription(row: ActiveSubscriptionSummary): CustomerSidebarSubscription {
  return {
    id: row.id,
    user_id: row.user_id,
    collection_id: row.collection_id ?? "",
    plan_type: row.plan_type ?? "",
    status: row.status,
    next_delivery_date: row.next_delivery_at ?? "",
    created_at: row.created_at,
    updated_at: row.updated_at,
    deliveries_completed: row.deliveries_completed,
    deliveries_total: row.deliveries_total,
    total_paid: row.total_paid,
    payment_method: row.payment_method,
  };
}

function toSidebarQuoteFromUnified(order: UnifiedOrder): CustomerSidebarQuote | null {
  if (order.type !== "quote" || !order.quote) {
    return null;
  }

  return {
    id: order.id,
    user_id: order.customer.id,
    status: order.status,
    payment_status: order.quote.paymentStatus ?? "pending",
    total_amount: order.amount,
    created_at: order.createdAt,
    items_count: order.quote.itemsCount ?? order.quote.items.length,
    items_summary: order.quote.itemsSummary ?? undefined,
    notes: order.quote.notes,
  };
}

function toSidebarPaymentFromUnified(order: UnifiedOrder): CustomerSidebarPayment | null {
  if (order.type !== "manual_payment" || !order.manualPayment) {
    return null;
  }

  return {
    id: order.id,
    reference_number: order.manualPayment.referenceId ?? order.id,
    user_id: order.customer.id,
    amount: order.amount,
    status: order.status,
    payment_type: order.manualPayment.referenceType ?? "manual_payment",
    payment_method_label: order.manualPayment.paymentMethod ?? "Nao informado",
    created_at: order.createdAt,
  };
}

export async function getUserSubscription(
  userId: string
): Promise<CustomerSidebarSubscription | null> {
  try {
    const subscription = await fetchActiveSubscriptionSummary(userId);
    return subscription ? toSidebarSubscription(subscription) : null;
  } catch (error) {
    log.error("Erro ao buscar assinatura ativa do usuario", { error, userId });
    return null;
  }
}

export async function getCustomerSidebarData(userId: string): Promise<CustomerSidebarData> {
  const [profile, unifiedOrders, subscription] = await Promise.all([
    fetchCustomerProfile(userId),
    fetchOrdersByUserId(userId),
    getUserSubscription(userId),
  ]);

  const orders = unifiedOrders
    .map(toSidebarOrder)
    .filter((order): order is CustomerSidebarOrder => order !== null);
  const quotes = unifiedOrders
    .map(toSidebarQuoteFromUnified)
    .filter((quote): quote is CustomerSidebarQuote => quote !== null);
  const payments = unifiedOrders
    .map(toSidebarPaymentFromUnified)
    .filter((payment): payment is CustomerSidebarPayment => payment !== null);

  return {
    profile,
    orders,
    quotes,
    subscription,
    payments,
  };
}

export async function updateOrderStatus(
  orderId: string,
  orderType: CustomerSidebarOrder["type"],
  status: OrderStatus
): Promise<void> {
  if (orderType === "subscription_delivery") {
    await updateDeliveryStatus({
      deliveryId: orderId,
      newStatus: status,
    });
    return;
  }
}
