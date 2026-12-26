import { deskRpc } from "./desk-service";
import { deskExample } from "./desk-example";
import { isDeskExample } from "./example-mode";
import type { PastSales, PastSalesFile, PastStatus } from "./past-sales";

export async function loadPastSales(): Promise<PastSales> {
  if (isDeskExample()) return structuredClone(deskExample().pastSales);
  return deskRpc<PastSales>("admin_past_sales");
}

/** Só acrescenta: repetir o arquivo não duplica nem desfaz o que já foi mudado. */
export async function importPastSales(
  file: PastSalesFile,
): Promise<{ customers: number; orders: number }> {
  if (isDeskExample()) return { customers: 0, orders: 0 };
  return deskRpc("admin_import_past_sales", {
    p_customers: file.customers,
    p_orders: file.orders,
  });
}

export async function savePastOrder(
  number: number,
  status: PastStatus,
  note: string,
): Promise<void> {
  if (isDeskExample()) {
    Object.assign(
      deskExample().pastSales.orders.find((item) => item.number === number)!,
      { status, note: note.trim() || null },
    );
    return;
  }
  await deskRpc("admin_set_past_order", {
    p_number: number,
    p_status: status,
    p_note: note,
  });
}

export async function savePastCustomer(
  id: string,
  problem: boolean,
  note: string,
): Promise<void> {
  if (isDeskExample()) {
    Object.assign(
      deskExample().pastSales.customers.find((item) => item.id === id)!,
      { problem, note: note.trim() || null },
    );
    return;
  }
  await deskRpc("admin_set_past_customer", {
    p_id: id,
    p_problem: problem,
    p_note: note,
  });
}
