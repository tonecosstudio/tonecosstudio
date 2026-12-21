import { useCallback } from "react";
import {
  updateOrderStatus,
  type CustomerSidebarOrder,
} from "@/services/admin/customers/customer-sidebar-service";

export type { CustomerSidebarOrder } from "@/services/admin/customers/customer-sidebar-service";
import type { OrderStatus } from "@/types/admin/orders";

export function useCustomerSidebarActions() {
  const changeOrderStatus = useCallback(async (
    orderId: string,
    orderType: CustomerSidebarOrder["type"],
    status: OrderStatus
  ): Promise<void> => {
    await updateOrderStatus(orderId, orderType, status);
  }, []);

  return {
    changeOrderStatus,
  };
}
