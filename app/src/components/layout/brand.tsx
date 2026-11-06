import Link from "next/link";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";

export function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <span
      className={cn(
        "grid place-items-center bg-gold text-gold-ink shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]",
        small ? "size-[38px] rounded-xl" : "size-[43px] rounded-[14px]",
      )}
      aria-hidden
    >
      <Icon name="ball" size={small ? 22 : 26} />
    </span>
  );
}

export function BrandLink({ className, small }: { className?: string; small?: boolean }) {
  return (
    <Link href="/games" className={cn("inline-flex items-center gap-3 text-xl font-black tracking-tight", className)}>
      <BrandMark small={small} />
      Bronco Pickup
    </Link>
  );
}
