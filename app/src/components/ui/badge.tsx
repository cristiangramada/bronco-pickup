import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "mint" | "gold" | "rust" | "neutral" | "danger";

const tones: Record<Tone, string> = {
  mint: "bg-mint text-brand",
  gold: "bg-gold-soft text-gold-deep",
  rust: "bg-[#f8e7df] text-rust",
  neutral: "bg-[#eef3f0] text-ink",
  danger: "bg-danger-soft text-danger",
};

export function Badge({ tone = "mint", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-[11px] py-[7px] text-xs leading-none font-bold", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Small uppercase label. Use tone="light" on dark backgrounds. */
export function Eyebrow({ tone = "rust", className, children }: { tone?: "rust" | "light"; className?: string; children: ReactNode }) {
  return (
    <span className={cn("text-xs font-extrabold tracking-[.14em] uppercase", tone === "light" ? "text-[#ffd66c]" : "text-rust", className)}>
      {children}
    </span>
  );
}
