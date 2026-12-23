// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StaffSetupView } from "@/components/staff/StaffSetupView";
import { ApiError, pingStaff } from "@/lib/api";
import { loadStaffKey } from "@/lib/staffKey";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  pingStaff: vi.fn(),
}));

const KEY = "0123456789abcdef".repeat(4);

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", `/staff/setup#key=${KEY}`);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("StaffSetupView", () => {
  it("saves a valid key, clears the address and opens the board", async () => {
    vi.mocked(pingStaff).mockResolvedValue(undefined);
    // StrictMode runs effects twice, as `next dev` does.
    render(<StaffSetupView />, { wrapper: StrictMode });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/staff"));
    expect(pingStaff).toHaveBeenCalledWith(KEY);
    expect(loadStaffKey()).toBe(KEY);
    expect(window.location.hash).toBe("");
  });

  it("saves nothing when the server rejects the key", async () => {
    vi.mocked(pingStaff).mockRejectedValue(new ApiError(401, "unauthorized", "no"));
    render(<StaffSetupView />);
    expect(await screen.findByText("Clave inválida")).toBeTruthy();
    expect(loadStaffKey()).toBeNull();
    expect(window.location.hash).toBe("");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("doesn't call the server without a key", async () => {
    window.history.replaceState(null, "", "/staff/setup");
    render(<StaffSetupView />);
    expect(await screen.findByText("Clave inválida")).toBeTruthy();
    expect(pingStaff).not.toHaveBeenCalled();
  });

  it("can retry after a network error without reopening the link", async () => {
    vi.mocked(pingStaff).mockRejectedValueOnce(new ApiError(0, "network_error", "down")).mockResolvedValue(undefined);
    render(<StaffSetupView />);
    await userEvent.click(await screen.findByRole("button", { name: "Intentar de nuevo" }));
    await waitFor(() => expect(loadStaffKey()).toBe(KEY));
  });
});
