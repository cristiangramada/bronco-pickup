"use client";

import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const control =
  "w-full min-h-12 rounded-[13px] border border-line bg-surface px-3.5 py-3 text-ink transition " +
  "focus:border-brand-hover focus:shadow-[0_0_0_4px_rgba(23,131,102,.1)] focus:outline-none " +
  "aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:bg-[#f2f5f3] disabled:text-muted";

interface FieldShellProps {
  label: string;
  help?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}

/** Associates a visible label, help text and error message with one form control. */
export function FieldShell({ label, help, error, required, className, children }: FieldShellProps) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("mb-4 grid gap-[7px]", className)}>
      <label htmlFor={id} className="text-sm font-extrabold">
        {label}
        {required ? (
          <span className="text-danger" aria-hidden>
            {" "}*
          </span>
        ) : null}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {help ? (
        <p id={helpId} className="text-xs text-muted">
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type Common = { label: string; help?: ReactNode; error?: string; wrapperClassName?: string };

export function TextField({ label, help, error, required, wrapperClassName, className, ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} help={help} error={error} required={required} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} required={required} className={cn(control, className)} {...rest} />
      )}
    </FieldShell>
  );
}

export function SelectField({
  label,
  help,
  error,
  required,
  wrapperClassName,
  className,
  children,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell label={label} help={help} error={error} required={required} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} required={required} className={cn(control, className)} {...rest}>
          {children}
        </select>
      )}
    </FieldShell>
  );
}

export function TextAreaField({ label, help, error, required, wrapperClassName, className, ...rest }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} help={help} error={error} required={required} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          required={required}
          className={cn(control, "min-h-28 resize-y", className)}
          {...rest}
        />
      )}
    </FieldShell>
  );
}
