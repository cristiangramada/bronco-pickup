"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { OwnProfile } from "@/application/profile";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { FormError, fieldError } from "@/features/auth/form-parts";
import { skillFieldName, type SkillMap } from "@/domain/profile-rules";
import { LIMITS, PROFILE_SKILL_LEVELS, SPORTS, type Sport } from "@/domain/vocabulary";
import { saveProfileAction } from "./actions";

/**
 * Profile editor (FR-02): display name, short bio, preferred sports and one skill level per
 * preferred sport (A08). Inputs are controlled and the form is submitted manually, so React's
 * automatic form reset never wipes what the student typed when a save fails. The form uses
 * method="post", so nothing typed can end up in a URL even before the page has hydrated.
 */
export function ProfileForm({ profile }: { profile: OwnProfile }) {
  const [state, action, pending] = useActionState(saveProfileAction, null);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [sports, setSports] = useState<Set<Sport>>(() => new Set(profile.preferredSports));
  const [skills, setSkills] = useState<SkillMap>(profile.skillLevels);

  const selected = SPORTS.filter((s) => sports.has(s.id));
  const bioLeft = LIMITS.bio.max - bio.replace(/\r\n?/g, "\n").length;

  function toggleSport(sport: Sport, on: boolean) {
    setSports((prev) => {
      const next = new Set(prev);
      if (on) next.add(sport);
      else next.delete(sport);
      return next;
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  return (
    <section aria-labelledby="profile-details-heading" className="rounded-[22px] border border-line bg-surface p-6 shadow-card">
      <h2 id="profile-details-heading" className="mb-5 text-xl font-bold">
        Profile details
      </h2>
      <FormError state={state} />
      {state?.ok ? (
        <Notice tone="success" title="Saved" className="mb-5">
          <p>{state.message} Other signed-in students see your new name on games you host or join.</p>
        </Notice>
      ) : null}
      <form method="post" onSubmit={onSubmit} noValidate aria-label="Edit your profile">
        <TextField
          label="Display name"
          name="displayName"
          autoComplete="nickname"
          required
          maxLength={LIMITS.displayName.max}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          help="Shown to other signed-in students on games you host or join."
          error={fieldError(state, "displayName")}
        />
        <TextAreaField
          label="Short bio"
          name="bio"
          maxLength={LIMITS.bio.max}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          help={`Optional and private: only you can see it. ${Math.max(0, bioLeft)} of ${LIMITS.bio.max} characters left.`}
          error={fieldError(state, "bio")}
        />

        <fieldset className="mb-4" aria-describedby="sports-help">
          <legend className="mb-[7px] text-sm font-extrabold">Preferred sports</legend>
          <p id="sports-help" className="mb-3 text-xs text-muted">
            Optional. Choose any number; you&apos;ll set your level for each one below.
          </p>
          <div className="flex flex-wrap gap-2">
            {SPORTS.map((s) => {
              const checked = sports.has(s.id);
              return (
                <label
                  key={s.id}
                  className={
                    "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-bold transition " +
                    "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold " +
                    (checked ? "border-brand bg-mint text-brand" : "border-line bg-surface text-ink hover:border-brand-hover")
                  }
                >
                  <input
                    type="checkbox"
                    name="sports"
                    value={s.id}
                    checked={checked}
                    onChange={(e) => toggleSport(s.id, e.target.checked)}
                    className="size-4 accent-[var(--color-brand)]"
                  />
                  {s.label}
                </label>
              );
            })}
          </div>
          {fieldError(state, "sports") ? <p className="mt-2 text-sm font-semibold text-danger">{fieldError(state, "sports")}</p> : null}
        </fieldset>

        <fieldset className="mb-4">
          <legend className="mb-[7px] text-sm font-extrabold">Skill level per sport</legend>
          {selected.length === 0 ? (
            <p className="text-sm text-muted">Choose a preferred sport above to set your level for it.</p>
          ) : (
            <div className="grid gap-x-4 sm:grid-cols-2">
              {selected.map((s) => (
                <SelectField
                  key={s.id}
                  label={`${s.label} level`}
                  name={skillFieldName(s.id)}
                  required
                  value={skills[s.id] ?? ""}
                  onChange={(e) => setSkills((prev) => ({ ...prev, [s.id]: e.target.value || undefined }))}
                  error={fieldError(state, skillFieldName(s.id))}
                >
                  <option value="">Choose a level</option>
                  {PROFILE_SKILL_LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </SelectField>
              ))}
            </div>
          )}
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" pending={pending} pendingLabel="Saving…">
            <Icon name="check" /> Save profile
          </Button>
        </div>
      </form>
    </section>
  );
}
