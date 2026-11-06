"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { signInHref } from "@/domain/auth-rules";

type Props = Omit<ComponentProps<typeof Link>, "href">;

function CurrentPathLink(props: Props) {
  return <Link href={signInHref(usePathname())} {...props} />;
}

/** Link to sign-in that brings the student back to the current page afterwards. */
export function SignInLink(props: Props) {
  return (
    <Suspense fallback={<Link href="/sign-in" {...props} />}>
      <CurrentPathLink {...props} />
    </Suspense>
  );
}
