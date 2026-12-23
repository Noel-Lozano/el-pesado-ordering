import { describe, expect, it } from "vitest";
import { applyPendingStatuses, groupByColumn } from "@/lib/staffBoard";
import { staffOrder } from "../../staffOrderFixture";

describe("groupByColumn", () => {
  it("puts each status in its column, keeps the order, and drops final ones", () => {
    const columns = groupByColumn([
      staffOrder({ id: 3, status: "confirmed" }),
      staffOrder({ id: 1, status: "created" }),
      staffOrder({ id: 2, status: "ready" }),
      staffOrder({ id: 4, status: "picked_up" }),
    ]);
    expect(columns.received.map((order) => order.id)).toEqual([3, 1]);
    expect(columns.preparing).toEqual([]);
    expect(columns.ready.map((order) => order.id)).toEqual([2]);
  });
});

describe("applyPendingStatuses", () => {
  it("overrides only the orders being saved", () => {
    const orders = [staffOrder({ id: 1 }), staffOrder({ id: 2 })];
    const result = applyPendingStatuses(orders, new Map([[2, "preparing"]]));
    expect(result.map((order) => order.status)).toEqual(["created", "preparing"]);
    expect(orders[1]?.status).toBe("created");
  });
});
