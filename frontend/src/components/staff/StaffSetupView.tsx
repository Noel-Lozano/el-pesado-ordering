"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { StaffMessage } from "@/components/staff/StaffMessage";
import { Button } from "@/components/ui/Button";
import { ApiError, pingStaff } from "@/lib/api";
import { parseStaffKeyFromHash, saveStaffKey } from "@/lib/staffKey";
import { strings } from "@/lib/strings";

type SetupState = "checking" | "invalid" | "offline";

const HTTP_UNAUTHORIZED = 401;

// Pairs this browser: /staff/setup#key=<secret> (ADR-008). The key is in the
// fragment because browsers never send that part to a server.
export function StaffSetupView() {
  const router = useRouter();
  const [state, setState] = useState<SetupState>("checking");
  const keyRef = useRef<string | null>(null);

  const pair = useCallback(async () => {
    const key = keyRef.current;
    if (!key) {
      setState("invalid");
      return;
    }
    setState("checking");
    try {
      await pingStaff(key);
    } catch (error) {
      setState(error instanceof ApiError && error.status === HTTP_UNAUTHORIZED ? "invalid" : "offline");
      return;
    }
    saveStaffKey(key);
    router.replace("/staff");
  }, [router]);

  useEffect(() => {
    function readKeyAndPair() {
      const { hash, pathname } = window.location;
      // No fragment on a re-run (React's dev double effect) means the key was already read.
      if (hash || keyRef.current === null) {
        keyRef.current = parseStaffKeyFromHash(hash);
      }
      // Take the key out of the address bar and history right away.
      window.history.replaceState(null, "", pathname);
      void pair();
    }

    readKeyAndPair();
    // Pasting another link into the same tab only changes the fragment.
    window.addEventListener("hashchange", readKeyAndPair);
    return () => window.removeEventListener("hashchange", readKeyAndPair);
  }, [pair]);

  if (state === "invalid") {
    return <StaffMessage title={strings.staff.setupInvalid} body={strings.staff.setupInvalidBody} />;
  }
  if (state === "offline") {
    return (
      <StaffMessage title={strings.staff.setupTitle} body={strings.staff.setupOffline}>
        <Button onClick={() => void pair()}>{strings.staff.retry}</Button>
      </StaffMessage>
    );
  }
  return <StaffMessage title={strings.staff.setupTitle} body={strings.staff.setupChecking} />;
}
