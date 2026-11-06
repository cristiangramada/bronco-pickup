import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./icon";

type NoticeTone = "info" | "success" | "warning" | "error";

const toneStyles: Record<NoticeTone, { box: string; icon: IconName }> = {
  info: { box: "border-line bg-surface text-ink", icon: "info" },
  success: { box: "border-[#bfe3d2] bg-mint text-brand", icon: "check" },
  warning: { box: "border-[#f3dc9a] bg-gold-soft text-gold-deep", icon: "alert" },
  error: { box: "border-[#eccaca] bg-danger-soft text-danger", icon: "alert" },
};

/**
 * Inline status message. Errors use role="alert" (announced immediately); others use role="status".
 * Use `live={false}` for static notices present on first render that should not be announced.
 */
export function Notice({
  tone = "info",
  title,
  children,
  live = true,
  className,
}: {
  tone?: NoticeTone;
  title?: string;
  children?: ReactNode;
  live?: boolean;
  className?: string;
}) {
  const role = live ? (tone === "error" ? "alert" : "status") : undefined;
  const style = toneStyles[tone];
  return (
    <div role={role} className={cn("flex gap-3 rounded-[14px] border p-4 text-sm leading-relaxed", style.box, className)}>
      <Icon name={style.icon} className="mt-0.5" />
      <div className="min-w-0">
        {title ? <p className="font-extrabold">{title}</p> : null}
        {children ? <div className={title ? "mt-1" : undefined}>{children}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon = "ball",
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[22px] border border-dashed border-[#b9c9c0] bg-surface px-6 py-12 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-mint text-brand">
        <Icon name={icon} size={26} />
      </span>
      <h2 className="mt-3 text-xl font-bold">{title}</h2>
      {children ? <div className="mx-auto mt-1 max-w-md text-muted">{children}</div> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

/** Accessible loading placeholder. */
export function LoadingBlock({ label = "Loading…", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="grid gap-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-[22px] bg-[#e7ede9]" aria-hidden />
      ))}
    </div>
  );
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-[7px] overflow-hidden rounded-full bg-[#e7ede9]"
    >
      <span className="block h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
    </div>
  );
}
