import { randomInt } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { StaffOrderResponse } from "../../../lib/staffOrders.js";

// Store screen routes against the real database. Orders are inserted
// directly so each test controls status, times and payment.

vi.mock("../../../lib/twilio.js", () => ({
  startWhatsAppVerification: vi.fn(async () => {}),
  isVerificationCodeApproved: vi.fn(async () => true),
}));

const { createApp } = await import("../../../app.js");
const { pool } = await import("../../../db/pool.js");

const app = createApp();
const STAFF_KEY = process.env.STAFF_API_KEY as string;
const TEST_PHONE = `+1555011${String(randomInt(0, 10_000)).padStart(4, "0")}`;
// A Wednesday; the shop is at UTC-6 on this date.
const NOW = new Date("2026-10-28T10:05:00-06:00");

let customerId: number;
let menuItemId: number;

interface OrderOverrides {
  status?: string;
  createdAt?: string;
  requestedTime?: string;
  paymentMethod?: string;
  paymentStatus?: string;
}

async function insertOrder(overrides: OrderOverrides = {}): Promise<number> {
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO orders (customer_id, channel, status, fulfillment_type, requested_time, payment_method, payment_status, total_cents, created_at)
     VALUES ($1, 'online', $2, $3, $4, $5, $6, 9000, $7) RETURNING id`,
    [
      customerId,
      overrides.status ?? "created",
      overrides.requestedTime ? "scheduled" : "asap",
      overrides.requestedTime ?? null,
      overrides.paymentMethod ?? "cash",
      overrides.paymentStatus ?? "unpaid",
      overrides.createdAt ?? NOW.toISOString(),
    ],
  );
  const orderId = rows[0]!.id;
  await pool.query(
    `INSERT INTO order_items (order_id, menu_item_id, quantity, price_at_order_cents, notes) VALUES ($1, $2, 2, 4500, 'sin cebolla')`,
    [orderId, menuItemId],
  );
  return orderId;
}

const withKey = (req: request.Test, key = STAFF_KEY) => req.set("Authorization", `Bearer ${key}`);
const patchStatus = (orderId: number | string, body: object) =>
  withKey(request(app).patch(`/api/v1/staff/orders/${orderId}/status`)).send(body);

// Only this file's orders: the shared database may hold others.
async function listTestOrders(ids: number[]): Promise<StaffOrderResponse[]> {
  const res = await withKey(request(app).get("/api/v1/staff/orders"));
  expect(res.status).toBe(200);
  return (res.body.orders as StaffOrderResponse[]).filter((order) => ids.includes(order.id));
}

async function readOrder(orderId: number) {
  const { rows } = await pool.query(`SELECT status, payment_status, currency_paid FROM orders WHERE id = $1`, [orderId]);
  return rows[0];
}

async function noShowCount(): Promise<number> {
  const { rows } = await pool.query<{ no_show_count: number }>(`SELECT no_show_count FROM customers WHERE id = $1`, [
    customerId,
  ]);
  return rows[0]!.no_show_count;
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  const customer = await pool.query<{ id: number }>(
    `INSERT INTO customers (phone, phone_verified, name) VALUES ($1, true, 'Prueba Cocina') RETURNING id`,
    [TEST_PHONE],
  );
  customerId = customer.rows[0]!.id;
  const item = await pool.query<{ id: number }>(
    `SELECT id FROM menu_items WHERE category = 'Burritos' AND name = 'Frijoles con queso'`,
  );
  menuItemId = item.rows[0]!.id;
});

afterEach(async () => {
  await pool.query(`DELETE FROM orders WHERE customer_id = $1`, [customerId]);
});

afterAll(async () => {
  vi.useRealTimers();
  await pool.query(`DELETE FROM customers WHERE id = $1`, [customerId]);
  await pool.end();
});

describe("staff key", () => {
  it("guards every route", async () => {
    const responses = await Promise.all([
      request(app).get("/api/v1/staff/ping"),
      request(app).get("/api/v1/staff/orders"),
      request(app).patch("/api/v1/staff/orders/1/status").send({ from: "created", to: "preparing" }),
      withKey(request(app).get("/api/v1/staff/ping"), "wrong"),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("unauthorized");
    }
  });

  it("answers ping with 204 for a paired device", async () => {
    expect((await withKey(request(app).get("/api/v1/staff/ping"))).status).toBe(204);
  });

  it("allows the browser's preflight for a status change", async () => {
    const res = await request(app)
      .options("/api/v1/staff/orders/1/status")
      .set("Origin", process.env.CORS_ORIGINS!.split(",")[0]!)
      .set("Access-Control-Request-Method", "PATCH")
      .set("Access-Control-Request-Headers", "authorization,content-type");
    expect(res.headers["access-control-allow-methods"]).toContain("PATCH");
    expect(res.headers["access-control-allow-headers"]).toContain("Authorization");
  });
});

describe("GET /staff/orders", () => {
  it("returns what the kitchen needs and never the full phone number", async () => {
    const id = await insertOrder();
    const res = await withKey(request(app).get("/api/v1/staff/orders"));
    expect(res.body.orders.find((order: StaffOrderResponse) => order.id === id)).toEqual({
      id,
      status: "created",
      fulfillmentType: "asap",
      requestedClockTime: null,
      createdClockTime: "10:05",
      customerName: "Prueba Cocina",
      phoneLast4: TEST_PHONE.slice(-4),
      paymentMethod: "cash",
      paymentStatus: "unpaid",
      totalCents: 9000,
      items: [
        {
          id: expect.any(Number),
          name: "Frijoles con queso",
          categoryName: "Burritos",
          quantity: 2,
          notes: "sin cebolla",
        },
      ],
    });
    expect(res.text).not.toContain(TEST_PHONE);
  });

  it("sorts by when the order is due, not when it was placed", async () => {
    const earlyButForLater = await insertOrder({
      createdAt: "2026-10-28T08:00:00-06:00",
      requestedTime: "2026-10-28T14:00:00-06:00",
    });
    const asap = await insertOrder({ createdAt: "2026-10-28T10:00:00-06:00" });
    const orders = await listTestOrders([earlyButForLater, asap]);
    expect(orders.map((order) => order.id)).toEqual([asap, earlyButForLater]);
    expect(orders[1]?.requestedClockTime).toBe("14:00");
  });

  it("uses the shop's day, not UTC's", async () => {
    // 18:30 in the shop is already the next day in UTC.
    vi.setSystemTime(new Date("2026-10-28T18:30:00-06:00"));
    const yesterday = await insertOrder({ createdAt: "2026-10-27T23:59:59-06:00" });
    const today = await insertOrder({ createdAt: "2026-10-28T00:00:00-06:00" });
    const tomorrow = await insertOrder({ createdAt: "2026-10-29T00:00:00-06:00" });
    const orders = await listTestOrders([yesterday, today, tomorrow]);
    vi.setSystemTime(NOW);
    expect(orders.map((order) => order.id)).toEqual([today]);
  });

  it("leaves out finished orders", async () => {
    const ids = await Promise.all(["picked_up", "no_show", "cancelled"].map((status) => insertOrder({ status })));
    expect(await listTestOrders(ids)).toEqual([]);
  });
});

describe("PATCH /staff/orders/:id/status", () => {
  it("moves an order through the kitchen and records the cash", async () => {
    const id = await insertOrder();
    expect((await patchStatus(id, { from: "created", to: "preparing" })).body).toEqual({ id, status: "preparing" });
    expect((await patchStatus(id, { from: "preparing", to: "ready" })).status).toBe(200);
    expect((await patchStatus(id, { from: "ready", to: "picked_up", currencyPaid: "USD" })).status).toBe(200);
    expect(await readOrder(id)).toEqual({ status: "picked_up", payment_status: "paid", currency_paid: "USD" });
  });

  it("undoes a mistaken tap", async () => {
    const id = await insertOrder({ status: "ready" });
    expect((await patchStatus(id, { from: "ready", to: "preparing" })).status).toBe(200);
    expect(await readOrder(id)).toMatchObject({ status: "preparing", payment_status: "unpaid" });
  });

  it("requires the currency for cash, and refuses it anywhere else", async () => {
    const cash = await insertOrder({ status: "ready" });
    const card = await insertOrder({ status: "ready", paymentMethod: "card", paymentStatus: "paid" });
    const missing = await patchStatus(cash, { from: "ready", to: "picked_up" });
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe("invalid_currency_paid");
    expect((await patchStatus(cash, { from: "ready", to: "no_show", currencyPaid: "MXN" })).status).toBe(400);
    expect(await readOrder(cash)).toMatchObject({ status: "ready", payment_status: "unpaid" });

    expect((await patchStatus(card, { from: "ready", to: "picked_up" })).status).toBe(200);
    expect(await readOrder(card)).toEqual({ status: "picked_up", payment_status: "paid", currency_paid: null });
  });

  it("counts a no-show once", async () => {
    const id = await insertOrder({ status: "ready" });
    const before = await noShowCount();
    expect((await patchStatus(id, { from: "ready", to: "no_show" })).status).toBe(200);
    expect((await patchStatus(id, { from: "ready", to: "no_show" })).status).toBe(409);
    expect(await noShowCount()).toBe(before + 1);
  });

  it("rolls the status back if the no-show count can't be saved", async () => {
    const id = await insertOrder({ status: "ready" });
    // The next increment overflows the integer column and fails.
    await pool.query(`UPDATE customers SET no_show_count = 2147483647 WHERE id = $1`, [customerId]);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await patchStatus(id, { from: "ready", to: "no_show" });
    errorLog.mockRestore();
    await pool.query(`UPDATE customers SET no_show_count = 0 WHERE id = $1`, [customerId]);
    expect(res.status).toBe(500);
    expect(await readOrder(id)).toMatchObject({ status: "ready" });
  });

  it("lets only one of two devices make the same change", async () => {
    const id = await insertOrder();
    const results = await Promise.all([
      patchStatus(id, { from: "created", to: "preparing" }),
      patchStatus(id, { from: "created", to: "preparing" }),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it("refuses a change based on an outdated screen", async () => {
    // ready -> preparing is a legal undo, but this device still shows "created".
    const id = await insertOrder({ status: "ready" });
    const res = await patchStatus(id, { from: "created", to: "preparing" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("order_changed");
    expect(await readOrder(id)).toMatchObject({ status: "ready" });
  });

  it("rejects forbidden moves, unknown orders and bad input", async () => {
    const id = await insertOrder();
    const skipped = await patchStatus(id, { from: "created", to: "picked_up", currencyPaid: "MXN" });
    expect(skipped.status).toBe(409);
    expect(skipped.body.error.code).toBe("invalid_transition");
    expect((await patchStatus(2_147_483_647, { from: "created", to: "preparing" })).status).toBe(404);
    expect((await patchStatus("99999999999", { from: "created", to: "preparing" })).status).toBe(400);
    expect((await patchStatus(id, { from: "created", to: "received" })).status).toBe(400);
  });
});
