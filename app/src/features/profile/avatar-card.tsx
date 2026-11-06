"use client";

import { useActionState, useEffect, useRef, useState, type ChangeEvent } from "react";
import type { FormResult } from "@/application/auth";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { AVATAR_ACCEPT, AVATAR_MAX_BYTES, AVATAR_SIZE_MESSAGE, AVATAR_TYPE_MESSAGE } from "@/domain/avatar-rules";
import { removeAvatarAction, uploadAvatarAction } from "./actions";

const ACCEPTED = new Set(AVATAR_ACCEPT.split(","));

/** Quick in-browser check for fast feedback. The server checks the actual bytes again. */
function localProblem(file: File): string | null {
  if (!ACCEPTED.has(file.type)) return AVATAR_TYPE_MESSAGE;
  if (file.size > AVATAR_MAX_BYTES) return AVATAR_SIZE_MESSAGE;
  if (file.size === 0) return "Choose an image file.";
  return null;
}

function Result({ state }: { state: FormResult | null }) {
  if (!state) return null;
  return state.ok ? (
    <Notice tone="success" className="mt-4">
      <p>{state.message}</p>
    </Notice>
  ) : (
    <Notice tone="error" title="Photo not changed" className="mt-4">
      <p>{state.message}</p>
    </Notice>
  );
}

/**
 * Player-card overview with the optional avatar (D06). Students without a photo see their initials.
 * Choosing a file shows a local preview, labelled as not saved, until it is uploaded.
 */
export function AvatarCard({
  displayName,
  avatarPath,
  email,
  isAdministrator,
}: {
  displayName: string;
  avatarPath: string | null;
  email: string;
  isAdministrator: boolean;
}) {
  const [uploadState, upload, uploading] = useActionState(uploadAvatarAction, null);
  const [removeState, remove, removing] = useActionState(removeAvatarAction, null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [lastAction, setLastAction] = useState<"upload" | "remove" | null>(null);

  // A finished upload (saved or refused) ends the local preview; React also resets the file input.
  const [seenUpload, setSeenUpload] = useState(uploadState);
  if (seenUpload !== uploadState) {
    setSeenUpload(uploadState);
    setPreview(null);
    setProblem(null);
  }

  // Release the object URL when it is replaced or the card unmounts.
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function onChoose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setPreview(null);
      setProblem(null);
      return;
    }
    const issue = localProblem(file);
    setProblem(issue);
    setPreview(issue ? null : URL.createObjectURL(file));
  }

  const state = lastAction === "remove" ? removeState : lastAction === "upload" ? uploadState : null;
  const busy = uploading || removing;

  return (
    <section aria-labelledby="player-card-heading" className="rounded-[22px] border border-line bg-surface p-6 text-center shadow-card">
      <h2 id="player-card-heading" className="sr-only">
        Your player card
      </h2>
      <Avatar
        name={displayName}
        path={avatarPath}
        previewUrl={preview}
        size={104}
        alt={preview ? "Preview of your new photo (not saved yet)" : `Your photo, shown to signed-in students`}
        className="mx-auto mb-4"
      />
      {preview ? <p className="mb-2 text-xs font-bold text-gold-deep">Preview: not saved yet</p> : null}
      <p className="text-xl font-bold break-words">{displayName}</p>
      <p className="text-muted">CPP student{isAdministrator ? " · Administrator" : ""}</p>

      <dl className="mt-5 rounded-[13px] bg-[#f5f8f6] p-3 text-left text-sm">
        <dt className="font-extrabold">CPP email</dt>
        <dd className="break-all">{email}</dd>
        <dd className="mt-1 text-xs text-muted">Private. Used to sign in; other students never see it.</dd>
      </dl>

      <form
        action={(formData) => {
          setLastAction("upload");
          upload(formData);
        }}
        className="mt-5 grid gap-2 text-left"
        aria-label="Upload a photo"
      >
        <label htmlFor="avatar-input" className="text-sm font-extrabold">
          {avatarPath ? "Replace photo" : "Add a photo"} <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          ref={inputRef}
          id="avatar-input"
          name="avatar"
          type="file"
          accept={AVATAR_ACCEPT}
          onChange={onChoose}
          aria-describedby="avatar-help avatar-error"
          aria-invalid={problem ? true : undefined}
          className="w-full rounded-[13px] border border-line bg-surface p-2 text-sm file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-full file:border-0 file:bg-mint file:px-3 file:font-bold file:text-brand"
        />
        <p id="avatar-help" className="text-xs text-muted">
          JPEG, PNG or WebP, up to 2 MB. Cropped to a square; location and camera details are removed. Only signed-in students can see it.
        </p>
        <p id="avatar-error" className="text-sm font-semibold text-danger">
          {problem ?? ""}
        </p>
        <Button type="submit" variant="secondary" pending={uploading} pendingLabel="Uploading…" disabled={busy || !preview}>
          Upload photo
        </Button>
      </form>

      {avatarPath ? (
        <form
          action={() => {
            setLastAction("remove");
            remove();
          }}
          className="mt-2 grid"
        >
          <Button type="submit" variant="ghost" pending={removing} pendingLabel="Removing…" disabled={busy}>
            Remove photo
          </Button>
        </form>
      ) : null}

      <div aria-live="polite">
        <Result state={state} />
      </div>
    </section>
  );
}
