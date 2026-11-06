"use client";

import { useState } from "react";
import { avatarSrc } from "@/domain/avatar-rules";
import { initialsOf } from "@/domain/profile-rules";
import { cn } from "@/lib/cn";

/**
 * A student's avatar: their photo when they have one, otherwise their initials. Falls back to the
 * initials if the image can't be loaded (removed object, signed out, offline).
 *
 * Use `decorative` when the name is printed right next to it (sidebar, roster rows), so screen
 * readers don't hear the name twice; otherwise the image gets meaningful alternative text.
 */
export function Avatar({
  name,
  path,
  previewUrl,
  size = 42,
  decorative = false,
  alt,
  className,
  tone = "gold",
}: {
  name: string;
  path: string | null | undefined;
  /** A local object URL for a not-yet-uploaded preview. */
  previewUrl?: string | null;
  size?: number;
  decorative?: boolean;
  alt?: string;
  className?: string;
  tone?: "gold" | "soft";
}) {
  const src = previewUrl ?? avatarSrc(path);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && failedSrc !== src;
  const label = alt ?? `Photo of ${name}`;
  const box = cn(
    "grid shrink-0 place-items-center overflow-hidden rounded-full font-extrabold",
    tone === "gold" ? "bg-gold text-gold-ink" : "bg-gold-soft text-[#6f4b00]",
    className,
  );
  const style = { width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) };

  if (showImage) {
    return (
      <span className={box} style={style} aria-hidden={decorative || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private, same-origin image; next/image optimisation would cache it publicly */}
        <img src={src} alt={decorative ? "" : label} width={size} height={size} className="size-full object-cover" onError={() => setFailedSrc(src)} />
      </span>
    );
  }
  return (
    <span className={box} style={style} {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": `${name} (no photo)` })}>
      {initialsOf(name)}
    </span>
  );
}
