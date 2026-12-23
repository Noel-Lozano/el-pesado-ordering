import { describe, expect, it } from "vitest";
import {
  ACTIVE_ORDER_STATUSES,
  canTransition,
  ORDER_STATUSES,
  type OrderStatus,
} from "../../../lib/orderTransitions.js";

const ALLOWED: ReadonlyArray<[OrderStatus, OrderStatus]> = [
  ["created", "preparing"],
  ["created", "cancelled"],
  ["confirmed", "preparing"],
  ["confirmed", "cancelled"],
  ["preparing", "ready"],
  ["preparing", "created"],
  ["preparing", "cancelled"],
  ["ready", "picked_up"],
  ["ready", "no_show"],
  ["ready", "preparing"],
  ["ready", "cancelled"],
];

describe("canTransition", () => {
  // Every pair, so a new move can't slip into the map unnoticed.
  const pairs = ORDER_STATUSES.flatMap((from) => ORDER_STATUSES.map((to) => [from, to] as const));

  it.each(pairs)("%s -> %s", (from, to) => {
    const isAllowed = ALLOWED.some(([allowedFrom, allowedTo]) => allowedFrom === from && allowedTo === to);
    expect(canTransition(from, to)).toBe(isAllowed);
  });

  it("only leaves the board through a final status", () => {
    const finalStatuses = ORDER_STATUSES.filter((status) => !ACTIVE_ORDER_STATUSES.includes(status));
    expect(finalStatuses).toEqual(["picked_up", "no_show", "cancelled"]);
  });
});
