// Which status changes staff may make. This map is the only place they are
// defined; the server enforces it (routes/staff.ts).

export const ORDER_STATUSES = [
  "created",
  "confirmed",
  "preparing",
  "ready",
  "picked_up",
  "no_show",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

// Orders still on the board. The other three statuses are final.
export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = ["created", "confirmed", "preparing", "ready"];

export const STAFF_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  created: ["preparing", "cancelled"],
  // Nothing sets "confirmed" yet; it is reserved for paid online orders (Phase 3).
  confirmed: ["preparing", "cancelled"],
  // Going back one step undoes a mistaken tap.
  preparing: ["ready", "created", "cancelled"],
  ready: ["picked_up", "no_show", "preparing", "cancelled"],
  // Final: these record money taken or a no-show against the customer.
  picked_up: [],
  no_show: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return STAFF_TRANSITIONS[from].includes(to);
}
