import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { formatMXN } from "@/lib/money";
import { strings } from "@/lib/strings";
import { formatClockTime } from "@/lib/time";
import type { OrderStatus } from "@/types/order";
import type { CashCurrency, StaffOrder } from "@/types/staff";

type ChangeStatus = (to: OrderStatus, currencyPaid?: CashCurrency) => void;

interface StaffOrderCardProps {
  order: StaffOrder;
  isSaving: boolean;
  onChangeStatus: ChangeStatus;
}

// The main button(s): the order's next step. Handing over an unpaid cash order
// also records which currency came in, so that is one tap, not two.
function NextStepButtons({ order, isSaving, onChangeStatus }: StaffOrderCardProps) {
  if (order.status === "ready") {
    const isCashDue = order.paymentMethod === "cash" && order.paymentStatus !== "paid";
    if (!isCashDue) {
      return (
        <Button disabled={isSaving} onClick={() => onChangeStatus("picked_up")}>
          {strings.staff.pickedUp}
        </Button>
      );
    }
    return (["MXN", "USD"] as const).map((currency) => (
      <Button key={currency} disabled={isSaving} onClick={() => onChangeStatus("picked_up", currency)}>
        {strings.staff.paidWith[currency]}
      </Button>
    ));
  }
  if (order.status === "preparing") {
    return (
      <Button disabled={isSaving} onClick={() => onChangeStatus("ready")}>
        {strings.staff.markReady}
      </Button>
    );
  }
  return (
    <Button disabled={isSaving} onClick={() => onChangeStatus("preparing")}>
      {strings.staff.startPreparing}
    </Button>
  );
}

const UNDO_BY_STATUS: Partial<Record<OrderStatus, "created" | "preparing">> = {
  preparing: "created",
  ready: "preparing",
};

const MINOR_BUTTON_CLASSES =
  "min-h-11 rounded border-2 border-navy bg-white px-3 text-base font-extrabold disabled:border-disabled disabled:text-muted";

// Undo, "No vino" and "Cancelar". The last two can't be undone, so they ask first.
function MinorActions({ order, isSaving, onChangeStatus }: StaffOrderCardProps) {
  const [confirming, setConfirming] = useState<"no_show" | "cancelled" | null>(null);
  const undoTo = UNDO_BY_STATUS[order.status];

  if (confirming) {
    const question =
      confirming === "no_show" ? strings.staff.confirmNoShow(order.id) : strings.staff.confirmCancel(order.id);
    return (
      <div role="group" aria-label={question} className="flex flex-col gap-2 rounded bg-yellow p-3">
        <p className="text-lg font-black">{question}</p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => onChangeStatus(confirming)}
            className={`${MINOR_BUTTON_CLASSES} flex-1`}
          >
            {strings.staff.confirmYes}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => setConfirming(null)}
            className={`${MINOR_BUTTON_CLASSES} flex-1`}
          >
            {strings.staff.confirmNo}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {undoTo && (
        <button
          type="button"
          disabled={isSaving}
          onClick={() => onChangeStatus(undoTo)}
          className={MINOR_BUTTON_CLASSES}
        >
          {strings.staff.undo[undoTo]}
        </button>
      )}
      {order.status === "ready" && (
        <button
          type="button"
          disabled={isSaving}
          onClick={() => setConfirming("no_show")}
          className={MINOR_BUTTON_CLASSES}
        >
          {strings.staff.noShow}
        </button>
      )}
      <button
        type="button"
        disabled={isSaving}
        onClick={() => setConfirming("cancelled")}
        className={MINOR_BUTTON_CLASSES}
      >
        {strings.staff.cancel}
      </button>
    </div>
  );
}

// One order, sized to be read from about 1.5 m away.
export function StaffOrderCard(props: StaffOrderCardProps) {
  const { order } = props;
  const paymentLabel = order.paymentStatus === "paid" ? strings.staff.paid : strings.staff.cash;

  return (
    <article
      aria-label={strings.staff.orderNumber(order.id)}
      className="flex flex-col gap-3 rounded border-2 border-navy bg-white p-4 shadow-hard"
    >
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="font-display text-4xl font-normal">{strings.staff.orderNumber(order.id)}</h3>
          <p className="text-2xl font-black">
            {order.requestedClockTime ? formatClockTime(order.requestedClockTime) : strings.staff.pickupAsap}
          </p>
        </div>
        <div className="flex flex-wrap justify-between gap-x-3 text-lg font-bold">
          <p className="min-w-0 break-words">{strings.staff.customer(order.customerName, order.phoneLast4)}</p>
          <p className="text-muted">{strings.staff.receivedAt(formatClockTime(order.createdClockTime))}</p>
        </div>
      </header>

      <ul className="flex flex-col gap-2 border-y-2 border-line py-3">
        {order.items.map((item) => (
          <li key={item.id}>
            <p className="text-2xl font-black leading-tight">
              {item.quantity} × {item.name}
            </p>
            <p className="text-lg font-bold text-muted">
              {strings.cart.variantByCategory[item.categoryName] ?? item.categoryName}
            </p>
            {item.notes && (
              <p className="mt-1 break-words rounded-sm bg-yellow px-2 py-1 text-xl font-black">{item.notes}</p>
            )}
          </li>
        ))}
      </ul>

      <p className="flex justify-between text-xl font-black">
        <span>{paymentLabel}</span>
        <span className="tabular-nums">{strings.cart.totalWithCurrency(formatMXN(order.totalCents))}</span>
      </p>

      <NextStepButtons {...props} />
      <MinorActions {...props} />
    </article>
  );
}
