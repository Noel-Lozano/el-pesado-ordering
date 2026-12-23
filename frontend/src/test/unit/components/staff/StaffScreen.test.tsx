// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StaffScreen } from "@/components/staff/StaffScreen";
import { STAFF_POLL_INTERVAL_MS } from "@/hooks/useStaffOrders";
import { ApiError, getStaffOrders, updateOrderStatus } from "@/lib/api";
import { playChime } from "@/lib/orderChime";
import { loadStaffKey, saveStaffKey } from "@/lib/staffKey";
import type { StaffOrder } from "@/types/staff";
import { staffOrder } from "../../../staffOrderFixture";

vi.mock("@/lib/orderChime", () => ({ unlockChime: vi.fn(), playChime: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getStaffOrders: vi.fn(),
  updateOrderStatus: vi.fn(),
}));

const KEY = "0123456789abcdef".repeat(4);

const flush = () => act(() => vi.advanceTimersByTimeAsync(0));
const nextPoll = () => act(() => vi.advanceTimersByTimeAsync(STAFF_POLL_INTERVAL_MS));
const column = (name: RegExp) => screen.getByRole("region", { name });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function startShift(orders: StaffOrder[]) {
  vi.mocked(getStaffOrders).mockResolvedValue(orders);
  render(<StaffScreen />);
  click("Iniciar turno");
  await flush();
  // The tap plays the chime once as a sound check.
  vi.mocked(playChime).mockClear();
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  saveStaffKey(KEY);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe("StaffScreen", () => {
  it("asks for pairing when there is no key", () => {
    window.localStorage.clear();
    render(<StaffScreen />);
    expect(screen.getByText("Este dispositivo no está vinculado")).toBeTruthy();
    expect(getStaffOrders).not.toHaveBeenCalled();
  });

  it("unpairs itself when the key has been rotated", async () => {
    vi.mocked(getStaffOrders).mockRejectedValue(new ApiError(401, "unauthorized", "no"));
    render(<StaffScreen />);
    click("Iniciar turno");
    await flush();
    expect(screen.getByText("Este dispositivo no está vinculado")).toBeTruthy();
    expect(loadStaffKey()).toBeNull();
  });

  it("rings for a new order, but not for ones already there", async () => {
    await startShift([staffOrder({ id: 1 })]);
    await nextPoll();
    expect(playChime).not.toHaveBeenCalled();

    vi.mocked(getStaffOrders).mockResolvedValue([staffOrder({ id: 1 }), staffOrder({ id: 2 })]);
    await nextPoll();
    expect(playChime).toHaveBeenCalledOnce();
    await nextPoll();
    expect(playChime).toHaveBeenCalledOnce();
  });

  it("keeps listening for orders while the tab is hidden", async () => {
    await startShift([]);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    vi.mocked(getStaffOrders).mockResolvedValue([staffOrder()]);
    await nextPoll();
    visibility.mockRestore();
    expect(playChime).toHaveBeenCalledOnce();
  });

  it("moves an order right away and puts it back if saving fails", async () => {
    await startShift([staffOrder()]);
    const save = deferred<void>();
    vi.mocked(updateOrderStatus).mockReturnValue(save.promise);

    click("Preparar");
    expect(within(column(/Preparando/)).getByText("#1")).toBeTruthy();
    expect(updateOrderStatus).toHaveBeenCalledWith(KEY, 1, { from: "created", to: "preparing", currencyPaid: undefined });

    await act(async () => save.reject(new ApiError(500, "internal_error", "no")));
    expect(within(column(/Recibido/)).getByText("#1")).toBeTruthy();
    expect(screen.getByText(/No se guardó el cambio del pedido #1/)).toBeTruthy();
  });

  it("ignores a poll that started before a save finished", async () => {
    await startShift([staffOrder()]);
    const stalePoll = deferred<StaffOrder[]>();
    vi.mocked(getStaffOrders).mockReturnValueOnce(stalePoll.promise);
    await nextPoll();

    vi.mocked(updateOrderStatus).mockResolvedValue(undefined);
    vi.mocked(getStaffOrders).mockReturnValue(new Promise(() => {}));
    click("Preparar");
    await flush();
    await act(async () => stalePoll.resolve([staffOrder({ status: "created" })]));
    expect(within(column(/Preparando/)).getByText("#1")).toBeTruthy();
  });

  it("records the currency when a cash order is handed over", async () => {
    await startShift([staffOrder({ status: "ready" })]);
    vi.mocked(updateOrderStatus).mockResolvedValue(undefined);
    click("Entregado · pagó en dólares");
    await flush();
    expect(updateOrderStatus).toHaveBeenCalledWith(KEY, 1, { from: "ready", to: "picked_up", currencyPaid: "USD" });
  });

  it("asks before cancelling", async () => {
    await startShift([staffOrder()]);
    vi.mocked(updateOrderStatus).mockResolvedValue(undefined);
    click("Cancelar");
    expect(updateOrderStatus).not.toHaveBeenCalled();
    click("No");
    click("Cancelar");
    click("Sí");
    await flush();
    expect(updateOrderStatus).toHaveBeenCalledWith(KEY, 1, { from: "created", to: "cancelled", currencyPaid: undefined });
  });

  it("warns when the connection drops and keeps the last orders on screen", async () => {
    await startShift([staffOrder()]);
    vi.mocked(getStaffOrders).mockRejectedValue(new ApiError(0, "network_error", "down"));
    await nextPoll();
    expect(screen.getByText(/Sin conexión/)).toBeTruthy();
    expect(screen.getByText("#1")).toBeTruthy();
  });
});
