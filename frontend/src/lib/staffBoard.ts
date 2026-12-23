import type { OrderStatus } from "@/types/order";
import type { StaffOrder } from "@/types/staff";

export type StaffColumn = "received" | "preparing" | "ready";

export const STAFF_COLUMNS: readonly StaffColumn[] = ["received", "preparing", "ready"];

// Final statuses have no column: those orders leave the board.
const COLUMN_BY_STATUS: Partial<Record<OrderStatus, StaffColumn>> = {
  created: "received",
  confirmed: "received",
  preparing: "preparing",
  ready: "ready",
};

// Keeps the server's order (soonest pickup first) inside each column.
export function groupByColumn(orders: readonly StaffOrder[]): Record<StaffColumn, StaffOrder[]> {
  const columns: Record<StaffColumn, StaffOrder[]> = { received: [], preparing: [], ready: [] };
  for (const order of orders) {
    const column = COLUMN_BY_STATUS[order.status];
    if (column) columns[column].push(order);
  }
  return columns;
}

// Shows changes that are still being saved as if they had already succeeded.
export function applyPendingStatuses(
  orders: readonly StaffOrder[],
  pending: ReadonlyMap<number, OrderStatus>,
): StaffOrder[] {
  return orders.map((order) => {
    const status = pending.get(order.id);
    return status ? { ...order, status } : order;
  });
}
