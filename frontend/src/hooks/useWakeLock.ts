import { useEffect } from "react";

// Keeps the screen on while mounted. The browser drops the lock whenever the
// page is hidden, so it is requested again each time the page comes back.
export function useWakeLock(): void {
  useEffect(() => {
    let isCancelled = false;
    let lock: WakeLockSentinel | null = null;

    async function acquire() {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      try {
        const newLock = await navigator.wakeLock.request("screen");
        if (isCancelled) {
          void newLock.release();
          return;
        }
        lock = newLock;
      } catch {
        // Refused (e.g. low battery): the board works, the screen may sleep.
      }
    }

    function handleVisibilityChange() {
      void acquire();
    }

    void acquire();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      isCancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      void lock?.release();
    };
  }, []);
}
