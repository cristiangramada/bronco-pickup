import type { Metadata } from "next";
import { AuthUnavailable } from "@/components/layout/auth-unavailable";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return <AuthUnavailable title="Welcome back" intro="Sign in to host and join games." />;
}
