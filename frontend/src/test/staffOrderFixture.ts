import type { StaffOrder } from "@/types/staff";

export function staffOrder(overrides: Partial<StaffOrder> = {}): StaffOrder {
  return {
    id: 1,
    status: "created",
    fulfillmentType: "asap",
    requestedClockTime: null,
    createdClockTime: "10:05",
    customerName: "Ana",
    phoneLast4: "4567",
    paymentMethod: "cash",
    paymentStatus: "unpaid",
    totalCents: 9000,
    items: [{ id: 1, name: "Asado", categoryName: "Montadas", quantity: 2, notes: "sin cebolla" }],
    ...overrides,
  };
}
