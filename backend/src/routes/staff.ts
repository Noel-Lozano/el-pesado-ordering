import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { ORDER_STATUSES } from "../lib/orderTransitions.js";
import { changeOrderStatus, listActiveOrdersForDay } from "../lib/staffOrders.js";
import { requireStaffKey } from "../middleware/requireStaffKey.js";

// The store screen's API (ADR-008). Every route needs the device key.
export const staffRouter = Router();

staffRouter.use(requireStaffKey);

// Lets the setup page check a key before saving it.
staffRouter.get("/ping", (_req, res) => {
  res.status(204).end();
});

// Polled every 7 s by the board.
staffRouter.get("/orders", async (_req, res, next) => {
  try {
    res.json({ orders: await listActiveOrdersForDay(pool, new Date()) });
  } catch (err) {
    next(err);
  }
});

const POSTGRES_INTEGER_MAX = 2_147_483_647;
const orderIdParamSchema = z.coerce.number().int().positive().max(POSTGRES_INTEGER_MAX);

const changeStatusSchema = z.object({
  from: z.enum(ORDER_STATUSES),
  to: z.enum(ORDER_STATUSES),
  currencyPaid: z.enum(["MXN", "USD"]).optional(),
});

staffRouter.patch("/orders/:id/status", async (req, res, next) => {
  try {
    const orderId = orderIdParamSchema.parse(req.params.id);
    const { from, to, currencyPaid } = changeStatusSchema.parse(req.body);
    await changeOrderStatus(pool, { orderId, from, to, currencyPaid: currencyPaid ?? null });
    res.json({ id: orderId, status: to });
  } catch (err) {
    next(err);
  }
});
