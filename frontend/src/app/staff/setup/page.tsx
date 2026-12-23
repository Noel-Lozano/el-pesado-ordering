import type { Metadata } from "next";
import { StaffSetupView } from "@/components/staff/StaffSetupView";
import { strings } from "@/lib/strings";

export const metadata: Metadata = {
  title: strings.staff.setupTitle,
  robots: { index: false, follow: false },
};

export default function StaffSetupPage() {
  return <StaffSetupView />;
}
