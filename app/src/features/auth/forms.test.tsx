import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FormResult } from "@/application/auth";

/**
 * Sign-in and registration forms: what they send, how a refusal is shown (focused summary, field
 * messages tied to their inputs, typed values kept, passwords never refilled), and what follows a
 * success. The actions are fakes here; e2e/auth.spec.ts runs the real ones against local Auth.
 */

type Action = (prev: FormResult | null, data: FormData) => Promise<FormResult>;
const signInAction = vi.fn<Action>();
const registerAction = vi.fn<Action>();
const resendConfirmationAction = vi.fn<Action>();
vi.mock("./actions", () => ({
  signInAction: (p: FormResult | null, d: FormData) => signInAction(p, d),
  registerAction: (p: FormResult | null, d: FormData) => registerAction(p, d),
  resendConfirmationAction: (p: FormResult | null, d: FormData) => resendConfirmationAction(p, d),
}));

const { SignInForm } = await import("./sign-in-form");
const { RegisterForm } = await import("./register-form");
const { fullLoad } = await import("@/lib/full-load");
const assign = vi.spyOn(fullLoad, "assign").mockImplementation(() => {});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SignInForm", () => {
  it("sends email, password and the return path; a refusal is focused and keeps the email but not the password", async () => {
    signInAction.mockResolvedValue({ ok: false, code: "UNAUTHENTICATED", message: "Email or password is incorrect.", values: { email: "ana@cpp.edu" } });
    render(<SignInForm next="/my-games" />);
    await userEvent.type(screen.getByLabelText(/CPP email/), "ana@cpp.edu");
    await userEvent.type(screen.getByLabelText(/^Password/), "wrong-pass");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    const sent = signInAction.mock.calls[0][1];
    expect(Object.fromEntries(sent)).toEqual({ next: "/my-games", email: "ana@cpp.edu", password: "wrong-pass" });
    const summary = await screen.findByText("Email or password is incorrect.");
    await waitFor(() => expect(summary.closest("[tabindex='-1']")).toHaveFocus());
    expect(screen.getByLabelText(/CPP email/)).toHaveValue("ana@cpp.edu");
    expect(screen.getByLabelText(/^Password/)).toHaveValue("");
    expect(assign).not.toHaveBeenCalled();
  });

  it("field errors are attached to their inputs", async () => {
    signInAction.mockResolvedValue({ ok: false, code: "VALIDATION", message: "Some details need attention.", fieldErrors: { email: ["Enter your email address."] } });
    render(<SignInForm next="/games" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    const email = await screen.findByLabelText(/CPP email/);
    await waitFor(() => expect(email).toHaveAccessibleDescription(/Enter your email address/));
    expect(email).toHaveAttribute("aria-invalid", "true");
  });

  it("an unconfirmed account is offered a new confirmation link for the typed address", async () => {
    signInAction.mockResolvedValue({ ok: false, code: "FORBIDDEN", message: "Confirm your email before signing in.", values: { email: "new@cpp.edu" } });
    resendConfirmationAction.mockResolvedValue({ ok: true, message: "A new link is on its way." });
    render(<SignInForm next="/profile" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await userEvent.click(await screen.findByRole("button", { name: "Send a new confirmation link" }));
    expect(Object.fromEntries(resendConfirmationAction.mock.calls[0][1])).toEqual({ email: "new@cpp.edu", next: "/profile" });
    expect(await screen.findByText("A new link is on its way.")).toBeVisible();
  });

  it("after signing in, the next page is loaded in full", async () => {
    signInAction.mockResolvedValue({ ok: true, message: "You're signed in.", continueTo: "/my-games" });
    render(<SignInForm next="/my-games" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/my-games"));
    expect(screen.queryByRole("form", { name: "Sign in" })).not.toBeInTheDocument();
  });
});

describe("RegisterForm", () => {
  it("sends every field and, on success, says where the link went with a resend option and a sign-in link", async () => {
    registerAction.mockResolvedValue({ ok: true, message: "Check your @cpp.edu inbox for a confirmation link.", values: { email: "ana@cpp.edu" } });
    render(<RegisterForm next="/games/new" />);
    await userEvent.type(screen.getByLabelText(/Display name/), "Ana");
    await userEvent.type(screen.getByLabelText(/CPP email/), "ana@cpp.edu");
    await userEvent.type(screen.getByLabelText(/^Password/), "long-enough-1");
    await userEvent.type(screen.getByLabelText(/Confirm password/), "long-enough-1");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(Object.fromEntries(registerAction.mock.calls[0][1])).toEqual({
      next: "/games/new",
      displayName: "Ana",
      email: "ana@cpp.edu",
      password: "long-enough-1",
      confirmPassword: "long-enough-1",
    });
    expect(await screen.findByText("Check your email")).toBeVisible();
    expect(screen.getByText("ana@cpp.edu")).toBeVisible();
    expect(screen.getByRole("button", { name: "Send a new confirmation link" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?next=%2Fgames%2Fnew");
  });

  it("a refusal keeps name and email, clears the passwords and points at the problem fields", async () => {
    registerAction.mockResolvedValue({
      ok: false,
      code: "VALIDATION",
      message: "Some details need attention.",
      fieldErrors: { email: ["Use your @cpp.edu address."], confirmPassword: ["The passwords do not match."] },
      values: { displayName: "Ana", email: "ana@gmail.com" },
    });
    render(<RegisterForm next="/games" />);
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Some details need attention.")).toBeVisible();
    expect(screen.getByLabelText(/Display name/)).toHaveValue("Ana");
    expect(screen.getByLabelText(/CPP email/)).toHaveValue("ana@gmail.com");
    expect(screen.getByLabelText(/CPP email/)).toHaveAccessibleDescription(/Use your @cpp.edu address/);
    expect(screen.getByLabelText(/Confirm password/)).toHaveAccessibleDescription(/do not match/);
    expect(screen.getByLabelText(/^Password/)).toHaveValue("");
  });
});
