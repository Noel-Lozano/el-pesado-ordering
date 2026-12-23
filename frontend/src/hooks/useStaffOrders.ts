import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, getStaffOrders, updateOrderStatus } from "@/lib/api";
import { applyPendingStatuses } from "@/lib/staffBoard";
import { strings } from "@/lib/strings";
import type { OrderStatus } from "@/types/order";
import type { CashCurrency, StaffOrder } from "@/types/staff";

export const STAFF_POLL_INTERVAL_MS = 7_000;

const HTTP_UNAUTHORIZED = 401;
const HTTP_CONFLICT = 409;

interface UseStaffOrdersOptions {
  staffKey: string;
  onNewOrder: () => void;
  // The server rejected the key (the owner rotated it).
  onUnauthorized: () => void;
}

export interface StaffOrdersState {
  // null until the first load succeeds.
  orders: StaffOrder[] | null;
  isOffline: boolean;
  savingIds: ReadonlySet<number>;
  errorMessage: string | null;
  dismissError: () => void;
  changeStatus: (order: StaffOrder, to: OrderStatus, currencyPaid?: CashCurrency) => Promise<void>;
}

// Polls the board and saves status changes optimistically. Unlike the customer
// page, it keeps polling while hidden: a kitchen PC with another window in
// front must still ring for a new order.
export function useStaffOrders({ staffKey, onNewOrder, onUnauthorized }: UseStaffOrdersOptions): StaffOrdersState {
  const [serverOrders, setServerOrders] = useState<StaffOrder[] | null>(null);
  const [pending, setPending] = useState<ReadonlyMap<number, OrderStatus>>(new Map());
  const [isOffline, setIsOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Goes up whenever a save finishes. A poll that started before that may hold
  // the old status, so its answer is thrown away.
  const savesFinishedRef = useRef(0);
  const refetchRef = useRef<() => void>(() => {});
  const callbacksRef = useRef({ onNewOrder, onUnauthorized });
  useEffect(() => {
    callbacksRef.current = { onNewOrder, onUnauthorized };
  }, [onNewOrder, onUnauthorized]);

  useEffect(() => {
    let isStopped = false;
    let isInFlight = false;
    let timer: number | undefined;
    // null until the first load, whose orders aren't "new".
    let seenIds: Set<number> | null = null;

    async function poll() {
      window.clearTimeout(timer);
      if (isStopped || isInFlight) return;
      isInFlight = true;
      const savesFinishedAtStart = savesFinishedRef.current;
      let isOutdated = false;
      try {
        const orders = await getStaffOrders(staffKey);
        if (isStopped) return;
        setIsOffline(false);
        isOutdated = savesFinishedRef.current !== savesFinishedAtStart;
        if (!isOutdated) {
          const previouslySeen = seenIds;
          if (previouslySeen && orders.some((order) => !previouslySeen.has(order.id))) {
            callbacksRef.current.onNewOrder();
          }
          seenIds = new Set([...(previouslySeen ?? []), ...orders.map((order) => order.id)]);
          setServerOrders(orders);
        }
      } catch (error) {
        if (isStopped) return;
        if (error instanceof ApiError && error.status === HTTP_UNAUTHORIZED) {
          isStopped = true;
          callbacksRef.current.onUnauthorized();
          return;
        }
        setIsOffline(true);
      } finally {
        isInFlight = false;
      }
      timer = window.setTimeout(poll, isOutdated ? 0 : STAFF_POLL_INTERVAL_MS);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void poll();
    }

    refetchRef.current = () => void poll();
    void poll();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      isStopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [staffKey]);

  const changeStatus = useCallback(
    async (order: StaffOrder, to: OrderStatus, currencyPaid?: CashCurrency) => {
      setErrorMessage(null);
      setPending((current) => new Map(current).set(order.id, to));
      try {
        await updateOrderStatus(staffKey, order.id, { from: order.status, to, currencyPaid });
        setServerOrders(
          (current) => current?.map((item) => (item.id === order.id ? { ...item, status: to } : item)) ?? null,
        );
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        if (status === HTTP_UNAUTHORIZED) {
          callbacksRef.current.onUnauthorized();
          return;
        }
        setErrorMessage(
          status === HTTP_CONFLICT ? strings.staff.updateConflict(order.id) : strings.staff.updateFailed(order.id),
        );
      } finally {
        // Dropping the pending status is also the rollback when the save failed.
        setPending((current) => {
          const next = new Map(current);
          next.delete(order.id);
          return next;
        });
        savesFinishedRef.current += 1;
      }
      refetchRef.current();
    },
    [staffKey],
  );

  const orders = useMemo(
    () => (serverOrders ? applyPendingStatuses(serverOrders, pending) : null),
    [serverOrders, pending],
  );
  const savingIds = useMemo(() => new Set(pending.keys()), [pending]);
  const dismissError = useCallback(() => setErrorMessage(null), []);

  return { orders, isOffline, savingIds, errorMessage, dismissError, changeStatus };
}
