"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { StaffBoard } from "@/components/staff/StaffBoard";
import { StaffMessage } from "@/components/staff/StaffMessage";
import { Button } from "@/components/ui/Button";
import { playChime, unlockChime } from "@/lib/orderChime";
import { clearStaffKey, loadStaffKey } from "@/lib/staffKey";
import { strings } from "@/lib/strings";

// Fires when another tab pairs or unpairs this browser.
function subscribeToStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

// Decides what /staff shows: not paired, the start-of-shift gate, or the board.
export function StaffScreen() {
  // undefined on the server, where there is no storage to read.
  const staffKey = useSyncExternalStore(subscribeToStorage, loadStaffKey, () => undefined);
  const [hasStarted, setHasStarted] = useState(false);
  const [isRejected, setIsRejected] = useState(false);

  const handleUnauthorized = useCallback(() => {
    clearStaffKey();
    setIsRejected(true);
  }, []);

  if (staffKey === undefined) {
    return <StaffMessage title={strings.common.loading} />;
  }
  if (staffKey === null || isRejected) {
    return <StaffMessage title={strings.staff.unpairedTitle} body={strings.staff.unpairedBody} />;
  }
  if (!hasStarted) {
    return (
      <StaffMessage title={strings.staff.startTitle} body={strings.staff.startBody}>
        <Button
          className="min-h-24 w-full text-4xl"
          onClick={() => {
            // This tap is what lets the browser play sound later. The chime
            // also lets staff check the volume.
            unlockChime();
            playChime();
            setHasStarted(true);
          }}
        >
          {strings.staff.startShift}
        </Button>
      </StaffMessage>
    );
  }
  return <StaffBoard staffKey={staffKey} onUnauthorized={handleUnauthorized} />;
}
