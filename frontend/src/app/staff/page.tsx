import type { Metadata } from "next";
import { StaffScreen } from "@/components/staff/StaffScreen";
import { strings } from "@/lib/strings";

export const metadata: Metadata = {
  title: strings.staff.pageTitle,
  robots: { index: false, follow: false },
};

export default function StaffPage() {
  return <StaffScreen />;
}
