import type { Pool } from "pg";
import { AppError } from "../middleware/errorHandler.js";
import { logEvent } from "./log.js";
import { ACTIVE_ORDER_STATUSES, canTransition, type OrderStatus } from "./orderTransitions.js";
import { toShopClockTime } from "./pickupRules.js";
import { SHOP_TIMEZONE } from "./shopHours.js";

// Orders as the store screen sees them (ADR-008).

export type CashCurrency = "MXN" | "USD";

export interface StaffOrderItemResponse {
  id: number;
  name: string;
  // Names repeat across categories ("Asado" burrito vs montada), so the kitchen needs both.
  categoryName: string;
  quantity: number;
  notes: string | null;
}

export interface StaffOrderResponse {
  id: number;
  status: OrderStatus;
  fulfillmentType: string;
  // "HH:MM" in the shop's timezone; null for ASAP orders.
  requestedClockTime: string | null;
  createdClockTime: string;
  customerName: string | null;
  phoneLast4: string;
  paymentMethod: string;
  paymentStatus: string;
  totalCents: number;
  items: StaffOrderItemResponse[];
}

interface StaffOrderRow {
  id: number;
  status: OrderStatus;
  fulfillment_type: string;
  requested_time: Date | null;
  created_at: Date;
  customer_name: string | null;
  phone_last4: string;
  payment_method: string;
  payment_status: string;
  total_cents: number;
}

interface StaffOrderItemRow {
  id: number;
  order_id: number;
  name: string;
  category: string;
  quantity: number;
  notes: string | null;
}

// Today's unfinished orders, soonest pickup first. "Today" is the shop's
// calendar day, not UTC's. ASAP orders are due from the moment they came in.
// Always two queries, however many orders there are.
export async function listActiveOrdersForDay(pool: Pool, now: Date): Promise<StaffOrderResponse[]> {
  const { rows: orderRows } = await pool.query<StaffOrderRow>(
    `SELECT o.id, o.status, o.fulfillment_type, o.requested_time, o.created_at,
            c.name AS customer_name, right(c.phone, 4) AS phone_last4,
            o.payment_method, o.payment_status, o.total_cents
     FROM orders o
     JOIN customers c ON c.id = o.customer_id
     WHERE o.status = ANY($1)
       AND o.created_at >= date_trunc('day', $2::timestamptz AT TIME ZONE $3) AT TIME ZONE $3
       AND o.created_at < (date_trunc('day', $2::timestamptz AT TIME ZONE $3) + interval '1 day') AT TIME ZONE $3
     ORDER BY COALESCE(o.requested_time, o.created_at), o.id`,
    [ACTIVE_ORDER_STATUSES, now, SHOP_TIMEZONE],
  );
  if (orderRows.length === 0) {
    return [];
  }

  const { rows: itemRows } = await pool.query<StaffOrderItemRow>(
    `SELECT oi.id, oi.order_id, m.name, m.category, oi.quantity, oi.notes
     FROM order_items oi
     JOIN menu_items m ON m.id = oi.menu_item_id
     WHERE oi.order_id = ANY($1)
     ORDER BY oi.id`,
    [orderRows.map((order) => order.id)],
  );
  const itemsByOrderId = new Map<number, StaffOrderItemResponse[]>();
  for (const row of itemRows) {
    const items = itemsByOrderId.get(row.order_id) ?? [];
    items.push({
      id: row.id,
      name: row.name,
      categoryName: row.category,
      quantity: row.quantity,
      notes: row.notes,
    });
    itemsByOrderId.set(row.order_id, items);
  }

  return orderRows.map((order) => ({
    id: order.id,
    status: order.status,
    fulfillmentType: order.fulfillment_type,
    requestedClockTime: order.requested_time ? toShopClockTime(order.requested_time) : null,
    createdClockTime: toShopClockTime(order.created_at),
    customerName: order.customer_name,
    phoneLast4: order.phone_last4,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    totalCents: order.total_cents,
    items: itemsByOrderId.get(order.id) ?? [],
  }));
}

export interface StatusChange {
  orderId: number;
  // The status the device was showing. If the order has moved since, the
  // change is refused instead of being applied to a state staff never saw.
  from: OrderStatus;
  to: OrderStatus;
  // What cash was handed over; only when picking up an unpaid cash order.
  currencyPaid: CashCurrency | null;
}

interface LockedOrderRow {
  customer_id: number;
  status: OrderStatus;
  payment_method: string;
  payment_status: string;
}

export async function changeOrderStatus(pool: Pool, change: StatusChange): Promise<void> {
  const { orderId, from, to, currencyPaid } = change;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Locks the row so two devices can't act on the same order at once.
    const { rows } = await client.query<LockedOrderRow>(
      `SELECT customer_id, status, payment_method, payment_status FROM orders WHERE id = $1 FOR UPDATE`,
      [orderId],
    );
    const order = rows[0];
    if (!order) {
      throw new AppError("not_found", "Order not found", 404);
    }
    if (order.status !== from) {
      throw new AppError("order_changed", `Order is now ${order.status}, not ${from}`, 409);
    }
    if (!canTransition(from, to)) {
      throw new AppError("invalid_transition", `An order can't go from ${from} to ${to}`, 409);
    }

    const isCashHandoff = to === "picked_up" && order.payment_method === "cash" && order.payment_status !== "paid";
    if (isCashHandoff !== (currencyPaid !== null)) {
      throw new AppError(
        "invalid_currency_paid",
        "currencyPaid is required when an unpaid cash order is picked up, and not allowed otherwise",
        400,
      );
    }

    await client.query(
      `UPDATE orders
       SET status = $2,
           payment_status = CASE WHEN $3::text IS NULL THEN payment_status ELSE 'paid' END,
           currency_paid = COALESCE($3::text, currency_paid),
           updated_at = now()
       WHERE id = $1`,
      [orderId, to, currencyPaid],
    );
    if (to === "no_show") {
      await client.query(
        `UPDATE customers SET no_show_count = no_show_count + 1, updated_at = now() WHERE id = $1`,
        [order.customer_id],
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  logEvent("info", "order_status_changed", { orderId, from, to, currencyPaid });
}
