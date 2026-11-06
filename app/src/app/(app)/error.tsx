"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="max-w-xl">
      <h1 className="mb-4 text-3xl font-extrabold tracking-tight">Something went wrong</h1>
      <Notice tone="error" title="This page could not be loaded.">
        <p>Your last action may not have been saved. Try again, or go back to Discover.</p>
      </Notice>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={reset}>Try again</Button>
        <ButtonLink href="/games" variant="secondary">
          Back to Discover
        </ButtonLink>
      </div>
    </div>
  );
}
