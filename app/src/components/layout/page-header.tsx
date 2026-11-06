import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui/badge";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col items-start justify-between gap-5 md:flex-row md:items-end">
      <div>
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h1 className="mt-2 mb-2 text-[clamp(2rem,4vw,3.5rem)] leading-none font-extrabold tracking-[-0.05em]">{title}</h1>
        {description ? <p className="leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
