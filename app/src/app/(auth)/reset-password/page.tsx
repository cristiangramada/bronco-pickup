import type { Metadata } from "next";
import { AuthUnavailable } from "@/components/layout/auth-unavailable";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return <AuthUnavailable title="Choose a new password" intro="Set a new password for your account." />;
}
