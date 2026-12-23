import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";

const STAFF_KEY = "unit-test-staff-key-0123456789abcdef";
vi.mock("../../../config/env.js", () => ({ env: { STAFF_API_KEY: "unit-test-staff-key-0123456789abcdef" } }));

const { requireStaffKey } = await import("../../../middleware/requireStaffKey.js");

function run(authorization?: string) {
  const next = vi.fn();
  requireStaffKey({ headers: { authorization } } as Request, {} as Response, next);
  return next;
}

describe("requireStaffKey", () => {
  it("lets the correct key through", () => {
    expect(run(`Bearer ${STAFF_KEY}`)).toHaveBeenCalledOnce();
  });

  it.each([
    ["a missing header", undefined],
    ["another scheme", `Basic ${STAFF_KEY}`],
    ["an empty key", "Bearer "],
    ["a wrong key of the same length", `Bearer ${"x".repeat(STAFF_KEY.length)}`],
    ["a wrong-length key", "Bearer short"],
    ["a key with the same characters but more bytes", `Bearer ${"é".repeat(STAFF_KEY.length)}`],
  ])("rejects %s with 401", (_case, header) => {
    expect(() => run(header)).toThrowError(expect.objectContaining({ code: "unauthorized", status: 401 }));
  });
});
