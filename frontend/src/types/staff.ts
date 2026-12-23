import type { OrderStatus } from "@/types/order";

// Shapes for /api/v1/staff/* (ADR-008). Money is integer centavos.

export type CashCurrency = "MXN" | "USD";

export interface StaffOrderItem {
  id: number;
  name: string;
  categoryName: string;
  quantity: number;
  notes: string | null;
}

export interface StaffOrder {
  id: number;
  status: OrderStatus;
  fulfillmentType: "asap" | "scheduled";
  // "HH:MM" in the shop's timezone; null for ASAP orders.
  requestedClockTime: string | null;
  createdClockTime: string;
  customerName: string | null;
  phoneLast4: string;
  paymentMethod: string;
  paymentStatus: string;
  totalCents: number;
  items: StaffOrderItem[];
}

export interface StaffStatusChange {
  // The status this device was showing; the server refuses the change (409) if
  // the order has moved since.
  from: OrderStatus;
  to: OrderStatus;
  // Required when an unpaid cash order is picked up.
  currencyPaid?: CashCurrency;
}
