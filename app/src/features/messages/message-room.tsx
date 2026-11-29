"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type { GameMessage, MessageCursor } from "@/application/messages";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { formatCampusDate, formatCampusTime } from "@/lib/campus-time";
import { loadLatestMessagesAction, loadOlderMessagesAction, sendGameMessageAction } from "./actions";
import { ReportDialog } from "@/features/moderation/report-dialog";

const POLL_MS = 4_000;

function mergeMessages(current: GameMessage[], incoming: GameMessage[]): GameMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

function syncLatestMessages(current: GameMessage[], incoming: GameMessage[], hasOlder: boolean): GameMessage[] {
  if (incoming.length === 0 && !hasOlder) return [];
  if (incoming.length === 0) return current;
  const firstIncoming = incoming[0].createdAt;
  const visibleIds = new Set(incoming.map((message) => message.id));
  const retained = current.filter((message) => message.createdAt < firstIncoming || visibleIds.has(message.id));
  return mergeMessages(retained, incoming);
}

function formatMessageTime(iso: string): string {
  return `${formatCampusDate(iso)} ${formatCampusTime(iso)}`;
}

export function MessageRoom({ gameId, initialMessages, initialNextCursor, canPost }: { gameId: string; initialMessages: GameMessage[]; initialNextCursor: MessageCursor | null; canPost: boolean }) {
  const [messages, setMessages] = useState(initialMessages);
  const [nextCursor, setNextCursor] = useState(initialNextCursor);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const requestIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const result = await loadLatestMessagesAction(gameId);
      if (!active || !result.ok) return;
      setMessages((current) => syncLatestMessages(current, result.page.items, result.page.nextCursor !== null));
      setNextCursor((current) => current ?? result.page.nextCursor);
    };
    const timer = window.setInterval(refresh, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [gameId]);

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const value = body.trim();
    if (!value) {
      setError("Enter a message before sending.");
      return;
    }
    requestIdRef.current ??= crypto.randomUUID();
    const requestId = requestIdRef.current;
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof sendGameMessageAction>>;
      try {
        result = await sendGameMessageAction(gameId, value, requestId);
      } catch {
        setError("Messages are temporarily unavailable. Try again.");
        return;
      }
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setBody("");
      requestIdRef.current = null;
      setMessages((current) => mergeMessages(current, [result.message]));
    });
  };

  const loadOlder = () => {
    if (!nextCursor) return;
    startTransition(async () => {
      const result = await loadOlderMessagesAction(gameId, nextCursor);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessages((current) => mergeMessages(current, result.page.items));
      setNextCursor(result.page.nextCursor);
    });
  };

  return (
    <section aria-labelledby="messages-heading" className="grid gap-5 rounded-[22px] border border-line bg-surface p-[clamp(18px,4vw,30px)] shadow-card">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-muted">Participants</p>
        <h2 id="messages-heading" className="mt-1 text-2xl font-extrabold">Game room</h2>
        <p className="mt-1 text-sm text-muted">A private discussion for current participants.</p>
      </div>
      {error ? <Notice tone="error" title="Message not sent"><p>{error}</p></Notice> : null}
      {nextCursor ? <Button variant="secondary" size="sm" onClick={loadOlder} pending={pending} pendingLabel="Loading older messages…">Load older messages</Button> : null}
      {messages.length === 0 ? (
        <EmptyState icon="message" title="No messages yet"><p>Start the conversation with the other players.</p></EmptyState>
      ) : (
        <ol aria-live="polite" className="grid gap-3">
          {messages.map((message) => (
            <li key={message.id} className="flex gap-3 rounded-[16px] bg-[#f5f8f6] p-3">
              <Avatar name={message.author.displayName} path={message.author.avatarPath} size={36} decorative />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <strong className="break-words">{message.author.displayName}</strong>
                  <time className="text-xs text-muted" dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p>
                <div className="mt-1 flex justify-end"><ReportDialog targetType="message" targetId={message.id} targetLabel="this message" /></div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {canPost ? (
        <form onSubmit={send} className="grid gap-3 border-t border-line pt-4">
          <label htmlFor="message-body" className="font-bold">Message players</label>
          <textarea id="message-body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={3} className="min-h-24 rounded-[14px] border border-line bg-white p-3" placeholder="Write a message…" disabled={pending} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted">Plain text only · {body.length}/2000</span>
            <Button type="submit" pending={pending} pendingLabel="Sending…">Send message</Button>
          </div>
        </form>
      ) : <Notice tone="info" title="Messaging is closed"><p>This game has started. You can read the conversation, but new messages are closed.</p></Notice>}
    </section>
  );
}
