"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./icon";

/**
 * Accessible modal built on the native <dialog> element: showModal() provides focus containment,
 * inert background and Escape-to-close. Focus returns to the previously focused element on close.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={() => {
        onClose();
        returnFocus.current?.focus();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(100%-2.5rem,480px)] rounded-[25px] bg-surface p-7 text-ink shadow-[0_28px_90px_rgba(0,0,0,.3)]"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-2xl font-bold tracking-tight">
          {title}
        </h2>
        <button type="button" onClick={onClose} className="grid size-11 place-items-center rounded-full border border-line hover:bg-mint" aria-label="Close dialog">
          <Icon name="x" />
        </button>
      </div>
      {description ? (
        <div id={descId} className="mt-2 leading-relaxed text-muted">
          {description}
        </div>
      ) : null}
      {children}
      {actions ? <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div> : null}
    </dialog>
  );
}
