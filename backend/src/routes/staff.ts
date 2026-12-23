import { Router } from "express";
import { requireStaffKey } from "../middleware/requireStaffKey.js";

// The store screen's API (ADR-008). Every route needs the device key.
export const staffRouter = Router();

staffRouter.use(requireStaffKey);

// Lets the setup page check a key before saving it.
staffRouter.get("/ping", (_req, res) => {
  res.status(204).end();
});
