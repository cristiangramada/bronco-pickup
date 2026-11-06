import type { Metadata } from "next";
import { AuthHeading, TextLink } from "@/features/auth/form-parts";
import { ForgotPasswordForm } from "@/features/auth/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Reset your password" intro="Enter your CPP email and we will send you a link to choose a new password." />
      <ForgotPasswordForm />
      <p className="mt-6 text-sm text-muted">
        Remembered it? <TextLink href="/sign-in">Sign in</TextLink>
      </p>
    </>
  );
}
