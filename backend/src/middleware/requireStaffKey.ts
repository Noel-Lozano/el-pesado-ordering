import { timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { AppError } from "./errorHandler.js";

const BEARER_PREFIX = "Bearer ";

function isStaffKey(candidate: string): boolean {
  const expected = Buffer.from(env.STAFF_API_KEY);
  const actual = Buffer.from(candidate);
  // timingSafeEqual throws on different lengths, so compare those first.
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Guards the store screen's routes with the shared device key (ADR-008).
// Every failure gets the same answer. Never log the key or this header.
export function requireStaffKey(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith(BEARER_PREFIX) || !isStaffKey(header.slice(BEARER_PREFIX.length))) {
    throw new AppError("unauthorized", "This device is not paired", 401);
  }
  next();
}
