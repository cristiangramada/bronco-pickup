"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { GameMessage, MessageCursor } from "@/application/messages";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { loadOlderMessagesAction, sendGameMessageAction } from "./actions";

export function MessageRoom({ gameId, initialMessages, initialNextCursor, canPost }: { gameId: string; initialMessages: GameMessage[]; initialNextCursor: MessageCursor | null; canPost: boolean }) {
  const [messages, setMessages] = useState(initialMessages);
  const [nextCursor, setNextCursor] = useState(initialNextCursor);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const value = body.trim();
    if (!value) {
      setError("Enter a message before sending.");
      return;
    }
    startTransition(async () => {
      const result = await sendGameMessageAction(gameId, value);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setBody("");
      setMessages((current) => (current.some((message) => message.id === result.message.id) ? current : [...current, result.message]));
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
      setMessages((current) => [...result.page.items, ...current.filter((old) => !result.page.items.some((next) => next.id === old.id))]);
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
                  <time className="text-xs text-muted" dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words">{message.body}</p>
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
