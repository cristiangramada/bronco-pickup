"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import {
  discoveryHref,
  filtersToSearchParams,
  hasActiveFilters,
  normalizeSearch,
  panelFilterCount,
  type DiscoveryFilters,
} from "@/domain/discovery-rules";
import { isCalendarDate } from "@/domain/campus-local-time";
import { ATMOSPHERES, LIMITS, LOCATIONS, SKILL_LEVELS, SPORTS, isAtmosphere, isLocation, isSkillLevel, isSport } from "@/domain/vocabulary";
import { cn } from "@/lib/cn";

/** Quick chips from the UI reference (the full sport list is in the Sport filter). */
const QUICK_SPORTS = ["tennis", "basketball", "soccer", "volleyball", "badminton"] as const;

const PANEL_ID = "discovery-filter-panel";

/**
 * Search box, quick sport chips and the six FR-04 filters. The URL is the state: every change
 * navigates to /games?<filters> (a new history entry, so Back/Forward step through searches), and
 * the server renders the matching page from the database. Selects and the date apply as soon as
 * they change; the search applies on Enter or the Search button. Without JavaScript the form is a
 * plain GET form with the same parameters.
 */
export function DiscoveryFilterForm({ filters, today }: { filters: DiscoveryFilters; today: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const urlKey = filtersToSearchParams(filters).toString();
  const [syncedKey, setSyncedKey] = useState(urlKey);
  const [draft, setDraft] = useState<DiscoveryFilters>(filters);
  const [open, setOpen] = useState(panelFilterCount(filters) > 0);

  // Back/Forward or a link changed the URL: show what the URL says (inputs keep focus).
  if (syncedKey !== urlKey) {
    setSyncedKey(urlKey);
    setDraft(filters);
    if (panelFilterCount(filters) > 0) setOpen(true);
  }

  const go = (next: DiscoveryFilters) => {
    const href = discoveryHref({ ...next, q: normalizeSearch(next.q) });
    startTransition(() => router.push(href, { scroll: false }));
  };

  const apply = (patch: Partial<DiscoveryFilters>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    go(next);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    go(draft);
  };

  const activeInPanel = panelFilterCount(filters);
  const chipClass = (active: boolean) =>
    cn(
      "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-bold transition",
      active ? "border-brand bg-brand text-white" : "border-line bg-surface text-ink hover:bg-mint",
    );

  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Quick sport filters" className="flex flex-wrap gap-2">
        <Link href={discoveryHref({ ...filters, sport: null })} aria-current={filters.sport === null ? "true" : undefined} className={chipClass(filters.sport === null)}>
          All sports
        </Link>
        {QUICK_SPORTS.map((sport) => (
          <Link
            key={sport}
            href={discoveryHref({ ...filters, sport })}
            aria-current={filters.sport === sport ? "true" : undefined}
            className={chipClass(filters.sport === sport)}
          >
            {SPORTS.find((s) => s.id === sport)?.label}
          </Link>
        ))}
      </div>

      <form role="search" aria-label="Search and filter games" action="/games" method="get" onSubmit={onSubmit} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative min-w-0">
            <label htmlFor="discovery-q" className="sr-only">
              Search games
            </label>
            <Icon name="search" className="pointer-events-none absolute top-3.5 left-4 text-muted" />
            <input
              id="discovery-q"
              name="q"
              type="search"
              value={draft.q}
              maxLength={LIMITS.searchQuery.max}
              onChange={(e) => setDraft({ ...draft, q: e.target.value })}
              placeholder="Search by title, sport or location…"
              autoComplete="off"
              className="min-h-12 w-full rounded-[13px] border border-line bg-surface py-3 pr-3.5 pl-12 text-ink transition focus:border-brand-hover focus:shadow-[0_0_0_4px_rgba(23,131,102,.1)] focus:outline-none"
            />
          </div>
          <Button type="submit" pending={pending} pendingLabel="Searching…">
            <Icon name="search" /> Search
          </Button>
          <Button
            variant="secondary"
            aria-expanded={open}
            aria-controls={PANEL_ID}
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name="filter" /> Filters
            {activeInPanel > 0 ? (
              <>
                {" "}
                <span className="rounded-full bg-brand px-2 text-xs text-white">{activeInPanel}</span>
                <span className="sr-only"> active</span>
              </>
            ) : null}
          </Button>
        </div>

        <div id={PANEL_ID} hidden={!open} className="rounded-[18px] border border-line bg-surface p-4 shadow-card">
          <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <SelectField
              label="Sport"
              name="sport"
              wrapperClassName="mb-0"
              value={draft.sport ?? ""}
              onChange={(e) => apply({ sport: isSport(e.target.value) ? e.target.value : null })}
            >
              <option value="">Any sport</option>
              {SPORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </SelectField>
            <TextField
              label="Date"
              name="date"
              type="date"
              wrapperClassName="mb-0"
              min={today}
              value={draft.date ?? ""}
              help="Campus time (Pomona)."
              onChange={(e) => {
                const value = e.target.value;
                if (value === "") apply({ date: null });
                // Only complete dates navigate; a year still being typed (0002…) just updates the field.
                else if (isCalendarDate(value) && value >= "2000-01-01") apply({ date: value });
                else setDraft({ ...draft, date: value });
              }}
            />
            <SelectField
              label="Campus location"
              name="location"
              wrapperClassName="mb-0"
              value={draft.location ?? ""}
              onChange={(e) => apply({ location: isLocation(e.target.value) ? e.target.value : null })}
            >
              <option value="">Any location</option>
              {LOCATIONS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Skill level"
              name="skill"
              wrapperClassName="mb-0"
              value={draft.skill ?? ""}
              help="A level also shows games open to all levels."
              onChange={(e) => apply({ skill: isSkillLevel(e.target.value) ? e.target.value : null })}
            >
              <option value="">Any level</option>
              {SKILL_LEVELS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Atmosphere"
              name="atmosphere"
              wrapperClassName="mb-0"
              value={draft.atmosphere ?? ""}
              onChange={(e) => apply({ atmosphere: isAtmosphere(e.target.value) ? e.target.value : null })}
            >
              <option value="">Any atmosphere</option>
              {ATMOSPHERES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Availability"
              name="availability"
              wrapperClassName="mb-0"
              value={draft.availability}
              onChange={(e) => apply({ availability: e.target.value === "open" ? "open" : "all" })}
            >
              <option value="all">Any capacity</option>
              <option value="open">Open spots only</option>
            </SelectField>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="submit" variant="secondary" size="sm">
              Apply filters
            </Button>
            {hasActiveFilters(filters) ? (
              <ButtonLink href="/games" variant="ghost" size="sm">
                <Icon name="x" size={18} /> Clear all
              </ButtonLink>
            ) : null}
          </div>
        </div>
      </form>

      <p role="status" className="min-h-5 text-sm font-semibold text-muted">
        {pending ? "Updating results…" : ""}
      </p>
    </div>
  );
}
