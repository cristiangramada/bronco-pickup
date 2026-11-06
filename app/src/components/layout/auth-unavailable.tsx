import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";

/** Honest account-page placeholder until Supabase authentication is implemented (Stage 3). */
export function AuthUnavailable({ title, intro }: { title: string; intro: string }) {
  return (
    <>
      <h1 className="my-2.5 text-[clamp(2rem,3.5vw,3rem)] font-extrabold tracking-[-0.04em]">{title}</h1>
      <p className="mb-7 leading-relaxed text-muted">{intro}</p>
      <Notice tone="warning" title="Accounts are not available yet" live={false}>
        <p>
          Registration and sign-in with your @cpp.edu email are planned for Stage 3 (FR-01). There is no demo sign-in: this page does not create
          or check accounts.
        </p>
      </Notice>
      <div className="mt-6 grid gap-2.5">
        <ButtonLink href="/games" className="w-full">
          Browse as a visitor
        </ButtonLink>
      </div>
      <p className="mt-6 text-sm text-muted">
        <Link href="/sign-in" className="font-bold text-brand underline-offset-2 hover:underline">
          Sign in
        </Link>
        {" · "}
        <Link href="/register" className="font-bold text-brand underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
