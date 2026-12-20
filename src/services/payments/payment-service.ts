/**
 * PaymentService - Service for reading and reviewing manual payments.
 *
 * Customer-side creation is intentionally not exposed here. New payment records
 * must come from a server-authoritative commercial contract where amount,
 * currency, payment type, and ownership are derived from the linked domain
 * record instead of browser input.
 */

import { supabase } from "@/integrations/supabase/client";
import type {
  ManualPayment,
  PaymentFilters,
  PaymentDetails,
  PaymentTimelineAction,
  PaymentTimelineEvent,
} from "@/types/manual-payment";
import {
  assertCurrentUserId,
  requireAuthenticatedUserId,
} from "@/services/auth/current-user";
import { sanitizePostgrestSearchTerm } from "@/lib/postgrest-search";
import { parsePaymentTimelineResponse } from "./payment-timeline-response";

type PaymentDetailsRow = Omit<
  PaymentDetails,
  "timeline" | "conversation" | "customer_name" | "customer_email"
>;

type TimelinePayment = Pick<
  PaymentDetailsRow,
  "id" | "status" | "rejection_reason" | "created_at" | "updated_at" | "files"
>;

function actionForTimelineStatus(
  status: string,
  notes: string | null,
): PaymentTimelineAction {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  if (status === "requires_info" && notes?.trim()) return "info_requested";
  return "status_changed";
}

async function loadPaymentTimelineFromRls(
  payment: TimelinePayment,
): Promise<PaymentTimelineEvent[]> {
  // The retired order_status_history table does not exist in the current
  // schema. Its live successor for payment review events is
  // payment_verification_audit_logs (same order_id/order_type addressing;
  // previous_status is the old_status column under its current name).
  const historyResult = await supabase
    .from("payment_verification_audit_logs")
    .select("id,previous_status,new_status,notes,created_at")
    .eq("order_id", payment.id)
    .eq("order_type", "manual_payment")
    .order("created_at", { ascending: true });

  if (historyResult.error) {
    throw new Error(
      `Failed to load payment status history: ${historyResult.error.message}`,
    );
  }

  const events: Array<Record<string, unknown>> = [
    {
      id: `created:${payment.id}`,
      payment_id: payment.id,
      action_type: "created",
      old_status: null,
      new_status: "pending",
      notes: null,
      created_at: payment.created_at,
    },
  ];

  for (const row of historyResult.data ?? []) {
    events.push({
      id: row.id,
      payment_id: payment.id,
      action_type: actionForTimelineStatus(row.new_status, row.notes),
      old_status: row.previous_status,
      new_status: row.new_status,
      notes: row.notes,
      created_at: row.created_at,
    });
  }

  for (const file of payment.files ?? []) {
    events.push({
      id: file.id,
      payment_id: payment.id,
      action_type: "file_uploaded",
      old_status: null,
      new_status: null,
      notes: file.file_name,
      created_at: file.created_at,
    });
  }

  const currentStatus = payment.status;
  const hasCurrentStatusEvent = events.some(
    (event) => event.new_status === currentStatus,
  );

  if (currentStatus !== "pending" && !hasCurrentStatusEvent) {
    events.push({
      id: `current:${payment.id}:${currentStatus}`,
      payment_id: payment.id,
      action_type: actionForTimelineStatus(
        currentStatus,
        currentStatus === "rejected" ? payment.rejection_reason ?? null : null,
      ),
      old_status: null,
      new_status: currentStatus,
      notes: currentStatus === "rejected" ? payment.rejection_reason ?? null : null,
      created_at: payment.updated_at,
    });
  }

  events.sort(
    (a, b) =>
      new Date(String(a.created_at)).getTime() -
      new Date(String(b.created_at)).getTime(),
  );

  return parsePaymentTimelineResponse(events, payment.id);
}

/**
 * Fetch a payment by ID under database RLS.
 * Customers can resolve only their own rows; admins may resolve rows allowed by
 * the admin RLS policy. Timeline sources are also read under database RLS and
 * are sanitized before being exposed to the UI.
 */
async function fetchPaymentById(id: string): Promise<PaymentDetails | null> {
  // The admin_payment_methods and payment_files relations do not exist in
  // the current schema (payment method is now a plain column on
  // manual_payments; voucher files live in the quote/payment storage
  // flow), so the old joined select failed at runtime and no payment
  // detail ever loaded. The base record loads on its own; the method
  // object and the files list stay empty until the admin payments hub
  // read model is rebuilt on the live sources (registered in the stage-4
  // correction report).
  const { data, error } = await supabase
    .from("manual_payments")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const base = data as unknown as Omit<
    PaymentDetailsRow,
    "payment_method" | "files"
  > | null;

  if (!base) {
    return null;
  }

  const result: PaymentDetailsRow = {
    ...base,
    payment_method: null,
    files: [],
  };

  const [timeline, profileResult] = await Promise.all([
    loadPaymentTimelineFromRls(result),
    supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", result.user_id)
      .maybeSingle(),
  ]);

  return {
    ...result,
    timeline,
    customer_name: profileResult.data?.full_name ?? undefined,
    customer_email: profileResult.data?.email ?? undefined,
  };
}

export async function getPaymentById(
  id: string,
): Promise<PaymentDetails | null> {
  return fetchPaymentById(id);
}

export async function getMyPaymentById(
  id: string,
): Promise<PaymentDetails | null> {
  const userId = await requireAuthenticatedUserId();
  const payment = await fetchPaymentById(id);

  if (!payment) {
    return null;
  }

  if (payment.user_id !== userId) {
    throw new Error("Payment not found");
  }

  return payment;
}

/**
 * List payments by user with optional filtering.
 */
export async function listPaymentsByUser(
  userId: string,
  filters?: PaymentFilters,
): Promise<ManualPayment[]> {
  await assertCurrentUserId(userId);

  let query = supabase
    .from("manual_payments")
    .select("*")
    .eq("user_id", userId);

  if (filters?.status && filters.status.length > 0) {
    query = query.in("status", filters.status);
  }

  if (filters?.payment_method_id) {
    query = query.eq("payment_method_id", filters.payment_method_id);
  }

  if (filters?.date_from) {
    query = query.gte("created_at", filters.date_from);
  }

  if (filters?.date_to) {
    query = query.lte("created_at", filters.date_to);
  }

  if (filters?.search) {
    const search = sanitizePostgrestSearchTerm(filters.search);
    if (search) {
      query = query.or(`reference_number.ilike.%${search}%`);
    }
  }

  query = query.order("created_at", { ascending: false });

  const { data: payments, error } = await query;

  if (error) {
    throw new Error(`Failed to list payments: ${error.message}`);
  }

  return payments as ManualPayment[];
}
