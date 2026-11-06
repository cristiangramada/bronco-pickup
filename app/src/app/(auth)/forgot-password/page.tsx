import type { Metadata } from "next";
import { AuthUnavailable } from "@/components/layout/auth-unavailable";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return <AuthUnavailable title="Reset your password" intro="We will email you a link to choose a new password." />;
}
