import type { Metadata } from "next";
import { AuthUnavailable } from "@/components/layout/auth-unavailable";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return <AuthUnavailable title="Create your account" intro="Join with your Cal Poly Pomona email to host and join games." />;
}
