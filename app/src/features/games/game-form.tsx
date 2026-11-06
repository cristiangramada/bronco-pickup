"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { FormResult } from "@/application/auth";
import { UNCERTAIN_CREATE_MESSAGE, UNCERTAIN_EDIT_MESSAGE, type GameFormResult } from "@/application/games";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { FormError } from "@/features/auth/form-parts";
import { OFFSET_LABELS, campusTimeOptions, isCalendarDate, isClockTime, type UtcOffset } from "@/domain/campus-local-time";
import { GAME_FORM_FIELDS, normalizeDescription, parseGameForm, trimText, type GameField, type GameFormValues } from "@/domain/game-rules";
import {
  ATMOSPHERES,
  CAPACITY,
  LIMITS,
  LOCATIONS,
  SKILL_LEVELS,
  SPORTS,
  atmosphereLabel,
  isAtmosphere,
  isLocation,
  isSkillLevel,
  isSport,
  isSportOfferedAt,
  locationLabel,
  skillLevelLabel,
  sportLabel,
} from "@/domain/vocabulary";
import { formatCampusDate, formatCampusTime } from "@/lib/campus-time";
import { cn } from "@/lib/cn";
import { createGameAction, updateGameAction } from "./actions";
import { MEETING_POINT_NOTICE } from "./copy";

/**
 * Create and edit form for a game (FR-05, FR-06). The same component serves both modes so the two
 * can't drift apart. Inputs are controlled and submitted in a transition (as on /profile), so a
 * failed save never wipes what the organizer typed; method="post" keeps typed values out of URLs
 * before hydration. The browser checks the same rules as the server first (fast feedback), then the
 * server action and the database check everything again.
 */

type Props =
  | { mode: "create"; initial: GameFormValues; today: string; requestId: string }
  | { mode: "edit"; initial: GameFormValues; today: string; gameId: string; version: string; participantCount: number };

type Failure = Extract<GameFormResult, { ok: false }>;

const SKILL_HINTS: Record<string, string> = {
  beginner: "Learning is welcome",
  intermediate: "Comfortable with basics",
  advanced: "Experienced players",
  all_levels: "Everyone can play",
};
const ATMOSPHERE_HINTS: Record<string, string> = { casual: "Social, relaxed play", competitive: "Focused and energetic" };

function valuesFrom(formData: FormData): GameFormValues {
  return Object.fromEntries(GAME_FORM_FIELDS.map((f) => [f, String(formData.get(f) ?? "")])) as unknown as GameFormValues;
}

/** Human-readable value of one field, for the "changed since you opened it" list. */
function describe(field: GameField, v: GameFormValues): string {
  switch (field) {
    case "sport":
      return isSport(v.sport) ? sportLabel(v.sport) : v.sport;
    case "location":
      return isLocation(v.location) ? locationLabel(v.location) : v.location;
    case "skillLevel":
      return isSkillLevel(v.skillLevel) ? skillLevelLabel(v.skillLevel) : v.skillLevel;
    case "atmosphere":
      return isAtmosphere(v.atmosphere) ? atmosphereLabel(v.atmosphere) : v.atmosphere;
    case "description":
      return v.description.length > 80 ? `${v.description.slice(0, 80)}…` : v.description;
    default:
      return v[field];
  }
}

const FIELD_LABELS: Record<GameField, string> = {
  title: "Title",
  sport: "Sport",
  description: "Description",
  localDate: "Date",
  localTime: "Start time",
  utcOffset: "Time offset",
  location: "Location",
  skillLevel: "Skill level",
  atmosphere: "Atmosphere",
  maxPlayers: "Maximum players",
};

function sameField(field: GameField, a: GameFormValues, b: GameFormValues): boolean {
  if (field === "title") return trimText(a.title) === trimText(b.title);
  if (field === "description") return normalizeDescription(a.description) === normalizeDescription(b.description);
  return a[field].trim() === b[field].trim();
}

export function GameForm(props: Props) {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const minPlayers = isEdit ? Math.max(CAPACITY.min, props.participantCount) : CAPACITY.min;

  const [values, setValues] = useState<GameFormValues>(props.initial);
  const [version, setVersion] = useState(isEdit ? props.version : "");
  const [clientFailure, setClientFailure] = useState<Failure | null>(null);
  const [dismissed, setDismissed] = useState<GameFormResult | null>(null);
  const [locationNote, setLocationNote] = useState("");
  // Fields changed since the last attempt: their old error is hidden until the next submit.
  const [edited, setEdited] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const [state, dispatch, pending] = useActionState(async (prev: GameFormResult | null, formData: FormData): Promise<GameFormResult> => {
    try {
      return isEdit ? await updateGameAction(prev, formData) : await createGameAction(prev, formData);
    } catch {
      // The request may or may not have reached the server. Create retries reuse the request id, so
      // they can't publish twice; edit retries are protected by the version token.
      return {
        ok: false,
        code: "UNAVAILABLE",
        message: isEdit ? UNCERTAIN_EDIT_MESSAGE : UNCERTAIN_CREATE_MESSAGE,
        values: valuesFrom(formData),
        requestId: isEdit ? undefined : String(formData.get("requestId") ?? ""),
      };
    } finally {
      inFlight.current = false;
    }
  }, null);

  const serverResult = state !== dismissed ? state : null;
  const shown: GameFormResult | null = clientFailure ?? serverResult;
  const failure = shown && !shown.ok ? shown : null;
  const navigating = Boolean(state?.ok && !state.unchanged);

  // Create: keep using the request id the server asked for (the same one, unless it was rotated).
  const requestId = !isEdit ? ((state && !state.ok && state.requestId) || props.requestId) : "";

  useEffect(() => {
    if (state?.ok && !state.unchanged) {
      router.push(`/games/${state.gameId}?${isEdit ? "saved" : "published"}=1`);
    }
  }, [state, router, isEdit]);

  // FormError focuses itself when the object changes, so give it a stable one per failure.
  const summary = useMemo<FormResult | null>(() => (failure ? { ok: false, message: failure.message } : null), [failure]);
  const err = (field: GameField) => (edited.has(field) ? undefined : failure?.fieldErrors?.[field]?.[0]);

  function markEdited(...fields: GameField[]) {
    setEdited((prev) => (fields.every((f) => prev.has(f)) ? prev : new Set([...prev, ...fields])));
  }

  function set<K extends GameField>(field: K, value: GameFormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
    // The date and time decide together whether the time exists or needs an offset.
    markEdited(...(field === "localDate" || field === "localTime" ? (["localDate", "localTime", "utcOffset"] as const) : [field]));
  }

  function changeSport(sport: string) {
    const clear = isSport(sport) && isLocation(values.location) && !isSportOfferedAt(values.location, sport);
    setValues((prev) => ({ ...prev, sport, location: clear ? "" : prev.location }));
    markEdited("sport", "location");
    setLocationNote(
      clear && isSport(sport) && isLocation(values.location)
        ? `${locationLabel(values.location)} doesn't offer ${sportLabel(sport)}, so the location was cleared. Choose another one.`
        : "",
    );
  }

  function submit(withVersion?: string) {
    const form = formRef.current;
    if (!form || inFlight.current || pending || navigating) return;
    const formData = new FormData(form);
    if (isEdit) formData.set("version", withVersion ?? version);
    const parsed = parseGameForm(valuesFrom(formData), { now: new Date(), minPlayers: isEdit ? minPlayers : undefined });
    if (!parsed.ok) {
      setClientFailure({ ok: false, code: "VALIDATION", message: "Some game details need attention.", fieldErrors: parsed.fieldErrors });
      setEdited(new Set());
      return;
    }
    setClientFailure(null);
    setEdited(new Set());
    inFlight.current = true;
    startTransition(() => dispatch(formData));
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  // Conflict handling (edit): load the latest saved details, or save these edits over them.
  const latest = failure?.code === "VERSION_CONFLICT" ? failure.latest : undefined;
  function loadLatest() {
    if (!latest) return;
    setValues(latest.values);
    setVersion(latest.version);
    setClientFailure(null);
    setEdited(new Set());
    setDismissed(state);
  }
  function overwrite() {
    if (!latest) return;
    setVersion(latest.version);
    submit(latest.version);
  }

  // Campus time preview and the fall-back choice (D04).
  const timeOptions = isCalendarDate(values.localDate) && isClockTime(values.localTime) ? campusTimeOptions(values.localDate, values.localTime) : null;
  const ambiguous = timeOptions !== null && timeOptions.length > 1;
  const chosen = timeOptions?.length === 1 ? timeOptions[0] : timeOptions?.find((o) => o.offset === values.utcOffset);
  const sportId = isSport(values.sport) ? values.sport : null;
  const locations = sportId ? LOCATIONS.filter((l) => isSportOfferedAt(l.id, sportId)) : LOCATIONS;
  const titleLeft = LIMITS.gameTitle.max - trimText(values.title).length;
  const descriptionLeft = LIMITS.gameDescription.max - normalizeDescription(values.description).length;

  return (
    <form
      ref={formRef}
      method="post"
      onSubmit={onSubmit}
      noValidate
      aria-label={isEdit ? "Edit game" : "Create a game"}
      className="max-w-[900px] rounded-[22px] border border-line bg-surface p-[clamp(22px,4vw,38px)] shadow-card"
    >
      {isEdit ? (
        <>
          <input type="hidden" name="gameId" value={props.gameId} />
          <input type="hidden" name="version" value={version} />
        </>
      ) : (
        <input type="hidden" name="requestId" value={requestId} />
      )}
      {!ambiguous ? <input type="hidden" name="utcOffset" value="" /> : null}

      <FormError state={summary}>
        {failure?.code === "VERSION_CONFLICT" ? <ConflictDetails latest={latest} values={values} onLoadLatest={loadLatest} onOverwrite={overwrite} gameId={isEdit ? props.gameId : ""} /> : null}
        {failure?.fieldErrors && Object.keys(failure.fieldErrors).length > 0 ? (
          <p className="mt-1">Check the fields marked below.</p>
        ) : null}
      </FormError>
      {state?.ok && state.unchanged && !clientFailure ? (
        <Notice tone="info" title="No changes" className="mb-5">
          <p>{state.message}</p>
        </Notice>
      ) : null}

      <FormSection title="Game basics" intro="Tell students what you want to play.">
        <div className="grid gap-x-[17px] sm:grid-cols-2">
          <TextField
            wrapperClassName="sm:col-span-2"
            label="Game title"
            name="title"
            required
            maxLength={LIMITS.gameTitle.max}
            placeholder="e.g., Friday Friendly Volleyball"
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            help={`${Math.max(0, titleLeft)} of ${LIMITS.gameTitle.max} characters left.`}
            error={err("title")}
          />
          <SelectField label="Sport" name="sport" required value={values.sport} onChange={(e) => changeSport(e.target.value)} error={err("sport")}>
            <option value="">Choose a sport</option>
            {SPORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Maximum players"
            name="maxPlayers"
            type="number"
            inputMode="numeric"
            required
            min={minPlayers}
            max={CAPACITY.max}
            step={1}
            value={values.maxPlayers}
            onChange={(e) => set("maxPlayers", e.target.value)}
            help={
              isEdit
                ? `Includes you. ${props.participantCount} ${props.participantCount === 1 ? "player has" : "players have"} joined, so choose ${minPlayers} to ${CAPACITY.max}.`
                : `Includes you. Choose ${CAPACITY.min} to ${CAPACITY.max}.`
            }
            error={err("maxPlayers")}
          />
          <TextAreaField
            wrapperClassName="sm:col-span-2"
            label="Description"
            name="description"
            required
            maxLength={LIMITS.gameDescription.max}
            placeholder="What should players expect or bring?"
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            help={`${Math.max(0, descriptionLeft)} of ${LIMITS.gameDescription.max} characters left.`}
            error={err("description")}
          />
        </div>
      </FormSection>

      <FormSection title="When and where" intro="Times are campus time (Pacific), whatever time zone your device uses.">
        <div className="grid gap-x-[17px] sm:grid-cols-2">
          <TextField
            label="Date"
            name="localDate"
            type="date"
            required
            min={props.today}
            value={values.localDate}
            onChange={(e) => set("localDate", e.target.value)}
            error={err("localDate")}
          />
          <TextField
            label="Start time"
            name="localTime"
            type="time"
            required
            value={values.localTime}
            onChange={(e) => set("localTime", e.target.value)}
            error={err("localTime")}
          />
        </div>

        {ambiguous && timeOptions ? (
          <ChoiceGroup
            legend={`Which ${formatCampusTime(timeOptions[0].startsAt).replace(/\s?P[DS]T$/, "")}?`}
            help="Clocks fall back an hour on this date, so this time happens twice."
            name="utcOffset"
            value={values.utcOffset}
            onChange={(v) => set("utcOffset", v)}
            error={err("utcOffset")}
            columns={2}
            options={timeOptions.map((o, i) => ({
              id: o.offset,
              label: `${formatCampusTime(o.startsAt)}`,
              hint: i === 0 ? `The first one (${OFFSET_LABELS[o.offset as UtcOffset]}, before clocks fall back)` : `The second one (${OFFSET_LABELS[o.offset as UtcOffset]}, after clocks fall back)`,
            }))}
          />
        ) : err("utcOffset") ? (
          <p className="mb-4 text-sm font-semibold text-danger">{err("utcOffset")}</p>
        ) : null}

        <p className="mb-5 text-sm text-muted" aria-live="polite" suppressHydrationWarning>
          {chosen ? (
            <>
              <Icon name="clock" size={16} className="mr-1 inline align-[-3px]" />
              Starts {formatCampusDate(chosen.startsAt)} at {formatCampusTime(chosen.startsAt)} (campus time).
            </>
          ) : timeOptions && timeOptions.length === 0 ? (
            "That time doesn't exist on this date in campus time, because clocks spring forward an hour."
          ) : null}
        </p>

        <SelectField
          label="CPP location"
          name="location"
          required
          value={values.location}
          onChange={(e) => {
            set("location", e.target.value);
            setLocationNote("");
          }}
          help={sportId ? `Only locations that offer ${sportLabel(sportId)} are listed.` : "Choose a sport first to see only the locations that offer it."}
          error={err("location")}
        >
          <option value="">Choose a location</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </SelectField>
        <p role="status" className={cn("text-sm font-semibold text-gold-deep", locationNote ? "mb-4" : "sr-only")}>
          {locationNote}
        </p>
        <Notice tone="info" live={false} title="A meeting point, not a reservation">
          <p>{MEETING_POINT_NOTICE}</p>
        </Notice>
      </FormSection>

      <FormSection title="Set expectations" intro="Help people find a game that feels right for them.">
        <ChoiceGroup
          legend="Skill level"
          name="skillLevel"
          value={values.skillLevel}
          onChange={(v) => set("skillLevel", v)}
          error={err("skillLevel")}
          columns={4}
          options={SKILL_LEVELS.map((s) => ({ id: s.id, label: s.label, hint: SKILL_HINTS[s.id] }))}
        />
        <ChoiceGroup
          legend="Atmosphere"
          name="atmosphere"
          value={values.atmosphere}
          onChange={(v) => set("atmosphere", v)}
          error={err("atmosphere")}
          columns={2}
          options={ATMOSPHERES.map((a) => ({ id: a.id, label: a.label, hint: ATMOSPHERE_HINTS[a.id] }))}
        />
      </FormSection>

      <div className="flex flex-col-reverse gap-3 border-t border-line pt-[22px] sm:flex-row sm:items-center sm:justify-end">
        <ButtonLink href={isEdit ? `/games/${props.gameId}` : "/games"} variant="secondary">
          {isEdit ? "Discard changes" : "Leave without publishing"}
        </ButtonLink>
        <Button type="submit" pending={pending || navigating} pendingLabel={navigating ? "Opening your game…" : isEdit ? "Saving…" : "Publishing…"}>
          <Icon name="check" /> {isEdit ? "Save changes" : "Publish game"}
        </Button>
      </div>
      {isEdit ? (
        <p className="mt-4 text-xs text-muted sm:text-right">
          Discard changes leaves without saving. It doesn&apos;t call off the game: games can&apos;t be cancelled in this version, so update the
          details or description to let players know about changes.
        </p>
      ) : null}
    </form>
  );
}

function FormSection({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <section className="mb-[29px]" aria-label={title}>
      <h2 className="mb-1 text-[1.18rem] font-bold">{title}</h2>
      <p className="mb-[17px] text-[.83rem] text-muted">{intro}</p>
      {children}
    </section>
  );
}

/** A radio group drawn as cards (UI reference), built on real radio inputs inside a fieldset. */
function ChoiceGroup({
  legend,
  help,
  name,
  value,
  onChange,
  error,
  options,
  columns,
}: {
  legend: string;
  help?: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  options: { id: string; label: string; hint: string }[];
  columns: 2 | 4;
}) {
  const helpId = `${name}-help`;
  const errorId = `${name}-error`;
  const describedBy = [help ? helpId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <fieldset className="mb-5" aria-describedby={describedBy}>
      <legend className="mb-[7px] text-sm font-extrabold">
        {legend}
        <span className="text-danger" aria-hidden>
          {" "}*
        </span>
      </legend>
      {help ? (
        <p id={helpId} className="mb-3 text-xs text-muted">
          {help}
        </p>
      ) : null}
      <div className={cn("grid gap-2.5", columns === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-2")}>
        {options.map((o) => {
          const checked = value === o.id;
          return (
            <label
              key={o.id}
              className={cn(
                "relative block h-full min-h-11 cursor-pointer rounded-[14px] border p-3.5 transition",
                "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold",
                checked ? "border-brand bg-mint shadow-[inset_0_0_0_1px_var(--color-brand)]" : "border-line bg-surface hover:border-brand-hover",
                error && !value ? "border-danger" : null,
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.id}
                checked={checked}
                onChange={() => onChange(o.id)}
                className="absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none rounded-[14px] opacity-0"
              />
              <strong className="mb-[3px] block">{o.label}</strong>
              <small className="text-muted">{o.hint}</small>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="mt-2 text-sm font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function ConflictDetails({
  latest,
  values,
  onLoadLatest,
  onOverwrite,
  gameId,
}: {
  latest: Failure["latest"];
  values: GameFormValues;
  onLoadLatest: () => void;
  onOverwrite: () => void;
  gameId: string;
}) {
  if (!latest) {
    return (
      <p className="mt-2">
        <a href={`/games/${gameId}/edit`} className="font-bold underline underline-offset-2">
          Reload to edit the latest details
        </a>{" "}
        (your edits on this page will be lost).
      </p>
    );
  }
  const changed = GAME_FORM_FIELDS.filter((f) => f !== "utcOffset" && !sameField(f, values, latest.values));
  return (
    <div className="mt-2 grid gap-3">
      {changed.length > 0 ? (
        <div>
          <p className="font-bold">Saved now, different from your edits:</p>
          <ul className="mt-1 list-disc pl-5">
            {changed.map((f) => (
              <li key={f} className="break-words">
                {FIELD_LABELS[f]}: {describe(f, latest.values) || "(empty)"}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>The saved details already match your edits, so your earlier save probably went through.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onLoadLatest}>
          Load the latest details
        </Button>
        <Button type="button" variant="danger" size="sm" onClick={onOverwrite}>
          Save my edits over them
        </Button>
      </div>
    </div>
  );
}
