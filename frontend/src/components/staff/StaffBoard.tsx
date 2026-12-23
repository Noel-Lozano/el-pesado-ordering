"use client";

import { useEffect, useState } from "react";
import { StaffOrderCard } from "@/components/staff/StaffOrderCard";
import { Notice } from "@/components/ui/Notice";
import { useStaffOrders } from "@/hooks/useStaffOrders";
import { useWakeLock } from "@/hooks/useWakeLock";
import { cx } from "@/lib/cx";
import { playChime } from "@/lib/orderChime";
import { groupByColumn, STAFF_COLUMNS, type StaffColumn } from "@/lib/staffBoard";
import { strings } from "@/lib/strings";

interface StaffBoardProps {
  staffKey: string;
  onUnauthorized: () => void;
}

// The count of waiting orders, visible even when another tab is in front.
function setTabTitle(title: string): void {
  document.title = title;
}

// Three columns side by side from 1024px up; below that, one at a time with
// buttons that show each column's count.
export function StaffBoard({ staffKey, onUnauthorized }: StaffBoardProps) {
  const { orders, isOffline, savingIds, errorMessage, dismissError, changeStatus } = useStaffOrders({
    staffKey,
    onNewOrder: playChime,
    onUnauthorized,
  });
  useWakeLock();
  const [visibleColumn, setVisibleColumn] = useState<StaffColumn>("received");

  const columns = groupByColumn(orders ?? []);
  const receivedCount = columns.received.length;
  useEffect(() => {
    setTabTitle(strings.staff.documentTitle(receivedCount));
  }, [receivedCount]);

  return (
    <main className="flex flex-1 flex-col gap-3 p-3">
      <h1 className="sr-only">{strings.staff.pageTitle}</h1>
      {isOffline && (
        <Notice tone="warning" className="text-xl">
          {strings.staff.offline}
        </Notice>
      )}
      {errorMessage && (
        <Notice tone="warning" className="text-xl" onDismiss={dismissError}>
          {errorMessage}
        </Notice>
      )}

      <div role="group" aria-label={strings.staff.columnsLabel} className="flex gap-2 lg:hidden">
        {STAFF_COLUMNS.map((column) => (
          <button
            key={column}
            type="button"
            aria-pressed={column === visibleColumn}
            onClick={() => setVisibleColumn(column)}
            className={cx(
              "min-h-14 flex-1 rounded border-2 border-navy px-2 text-lg font-black",
              column === visibleColumn ? "bg-navy text-yellow" : "bg-white",
            )}
          >
            {strings.staff.columns[column]} · {columns[column].length}
          </button>
        ))}
      </div>

      {orders === null ? (
        !isOffline && (
          <p role="status" className="py-10 text-center text-2xl font-bold">
            {strings.staff.loading}
          </p>
        )
      ) : (
        <div className="grid flex-1 gap-3 lg:grid-cols-3">
          {STAFF_COLUMNS.map((column) => (
            <section
              key={column}
              aria-labelledby={`staff-column-${column}`}
              className={cx("min-w-0 flex-col gap-3 lg:flex", column === visibleColumn ? "flex" : "hidden")}
            >
              <h2
                id={`staff-column-${column}`}
                className="hidden rounded bg-navy px-3 py-2 font-display text-2xl font-normal text-yellow lg:block"
              >
                {strings.staff.columns[column]} · {columns[column].length}
              </h2>
              {columns[column].length === 0 && (
                <p className="py-6 text-center text-xl font-bold text-muted">{strings.staff.emptyColumn}</p>
              )}
              {columns[column].map((order) => (
                <StaffOrderCard
                  // A new status is a new card, so a half-finished confirmation never carries over.
                  key={`${order.id}-${order.status}`}
                  order={order}
                  isSaving={savingIds.has(order.id)}
                  onChangeStatus={(to, currencyPaid) => void changeStatus(order, to, currencyPaid)}
                />
              ))}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
