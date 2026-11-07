"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { failureOutcome, type ParticipationAction, type ParticipationOutcome } from "@/application/participation";
import { SignInLink } from "@/components/layout/sign-in-link";
import { Button, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { joinGameAction, leaveGameAction } from "./actions";

/**
 * Join / leave control on the details page (FR-08, UC-08). The button shown comes only from the
 * server-rendered, committed state (`state`); nothing here assumes a join or leave worked. While a
 * request is in flight the button is busy and disabled, so a double click sends one request (and the
 * database would treat a second one as an unchanged retry anyway). The outcome notice is announced
 * and focused; the page itself re-renders from committed rows in the same response.
 */

export type ParticipationState = "visitor" | "profile_missing" | "organizer" | "member" | "open" | "full" | "started";

const NOTICE_TONE = {
  joined: "success",
  left: "success",
  already_joined: "info",
  not_member: "info",
  full: "warning",
  started: "warning",
  unavailable: "warning",
  forbidden: "error",
  signed_out: "error",
  uncertain: "error",
} as const;

export function ParticipationControl({ gameId, gameTitle, state }: { gameId: string; gameTitle: string; state: ParticipationState }) {
  const [outcome, setOutcome] = useState<ParticipationOutcome | null>(null);
  const [running, setRunning] = useState<ParticipationAction | null>(null);
  const [isPending, startTransition] = useTransition();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const noticeRef = useRef<HTMLDivElement>(null);
  const fullReasonId = useId();
  // Re-entry guard: a second click in the same frame (double click) must not send a second request.
  const inFlight = useRef(false);

  // Cache Components keep this page mounted (hidden) after navigating away. A result notice or an
  // open dialog belongs to that moment, so clear both when the page is hidden.
  useLayoutEffect(
    () => () => {
      setOutcome(null);
      setConfirmLeave(false);
    },
    [],
  );

  useEffect(() => {
    if (outcome) noticeRef.current?.focus();
  }, [outcome]);

  function run(action: ParticipationAction) {
    if (inFlight.current) return;
    inFlight.current = true;
    setConfirmLeave(false);
    setOutcome(null);
    setRunning(action);
    startTransition(async () => {
      let next: ParticipationOutcome;
      try {
        next = await (action === "join" ? joinGameAction(gameId) : leaveGameAction(gameId));
      } catch (err) {
        // The request itself failed (offline, server unreachable): the result is unknown.
        next = failureOutcome(action, err);
      }
      inFlight.current = false;
      startTransition(() => {
        setOutcome(next);
        setRunning(null);
      });
    });
  }

  const busy = isPending || running !== null;

  return (
    <div className="mt-4 grid gap-3 empty:hidden">
      {outcome ? (
        <div ref={noticeRef} tabIndex={-1} className="rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <Notice tone={NOTICE_TONE[outcome.kind]} title={outcome.title}>
            <p>{outcome.message}</p>
            {outcome.kind === "signed_out" ? (
              <p className="mt-1">
                <SignInLink className="font-bold underline underline-offset-2">Sign in again</SignInLink>
              </p>
            ) : null}
          </Notice>
        </div>
      ) : null}

      {state === "visitor" ? (
        <SignInLink className={buttonClasses("primary", "md", "w-full")}>
          <Icon name="user" /> Sign in to join
        </SignInLink>
      ) : null}

      {state === "profile_missing" ? (
        <Notice tone="warning" title="Your profile isn't set up yet" live={false}>
          <p>You can join games once your profile exists. Reload the page and choose Try again, or sign out and back in.</p>
        </Notice>
      ) : null}

      {state === "open" ? (
        <Button className="w-full" onClick={() => run("join")} pending={busy && running === "join"} disabled={busy} pendingLabel="Joining…">
          <Icon name="plus" /> Join this game
        </Button>
      ) : null}

      {state === "full" ? (
        <Button className="w-full" disabled aria-describedby={fullReasonId}>
          Game is full
        </Button>
      ) : null}

      {state === "member" ? (
        <>
          <p className="flex items-center gap-2 text-sm font-bold text-brand">
            <Icon name="check" size={18} /> You&apos;re on the player list
          </p>
          <Button
            variant="danger"
            className="w-full"
            onClick={() => setConfirmLeave(true)}
            pending={busy && running === "leave"}
            disabled={busy}
            pendingLabel="Leaving…"
          >
            Leave game
          </Button>
          <Dialog
            open={confirmLeave}
            onClose={() => setConfirmLeave(false)}
            title="Leave this game?"
            description={
              <>
                You&apos;ll be taken off the player list for <strong className="break-words text-ink">{gameTitle}</strong>. If the game fills up,
                you may not get your spot back.
              </>
            }
            actions={
              <>
                <Button variant="secondary" onClick={() => setConfirmLeave(false)}>
                  Stay in the game
                </Button>
                <Button variant="danger" onClick={() => run("leave")}>
                  Leave game
                </Button>
              </>
            }
          />
        </>
      ) : null}
      {state === "full" ? (
        <p id={fullReasonId} className="text-xs text-muted">
          Every spot is taken. A spot opens up if a player leaves.
        </p>
      ) : null}
    </div>
  );
}
