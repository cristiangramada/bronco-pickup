"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LoadingBlock, Notice } from "@/components/ui/feedback";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { SPORTS } from "@/domain/vocabulary";

/** Interactive component states for the design preview. Nothing here submits or saves. */
export function ComponentGallery() {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="gallery-forms" className="rounded-[22px] border border-line bg-surface p-6 shadow-card">
        <h3 id="gallery-forms" className="mb-4 text-lg font-bold">
          Form fields
        </h3>
        <form onSubmit={(e) => e.preventDefault()} noValidate aria-describedby="gallery-forms-note">
          <p id="gallery-forms-note" className="mb-4 text-sm text-muted">
            Display only: this form cannot be submitted.
          </p>
          <TextField label="Game title" placeholder="e.g. Sunset doubles" help="Up to 120 characters." required />
          <SelectField label="Sport" defaultValue="">
            <option value="" disabled>
              Choose a sport
            </option>
            {SPORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </SelectField>
          <TextAreaField label="Description" error="Add a short description so players know what to expect." />
        </form>
      </section>

      <section aria-labelledby="gallery-feedback" className="grid content-start gap-4 rounded-[22px] border border-line bg-surface p-6 shadow-card">
        <h3 id="gallery-feedback" className="text-lg font-bold">
          Feedback and dialogs
        </h3>
        <Notice tone="success" title="Success style" live={false}>
          Shown only after the server confirms a save.
        </Notice>
        <Notice tone="error" title="Error style" live={false}>
          Explains what failed and keeps the user&apos;s input.
        </Notice>
        <LoadingBlock rows={1} label="Loading example" />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setOpen(true)}>Open example dialog</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="gold">Gold</Button>
          <Button variant="danger">Danger</Button>
          <Button pending pendingLabel="Saving…">
            Save
          </Button>
        </div>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Example dialog"
          description="Dialogs trap focus, close with Escape, and return focus to the button that opened them."
          actions={<Button onClick={() => setOpen(false)}>Close</Button>}
        />
      </section>
    </div>
  );
}
