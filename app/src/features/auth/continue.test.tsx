import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FormResult } from "@/application/auth";

/**
 * Account changes end in a full page load (never a client navigation), so no page of the previous
 * account stays mounted in the tab. Real flows: e2e/auth.spec.ts and e2e/my-games.spec.ts.
 */

const signOutNowAction = vi.fn<() => Promise<void>>();
vi.mock("./actions", () => ({ signOutAction: vi.fn(), signOutNowAction: () => signOutNowAction() }));

const { ContinueNotice, ContinueTo, isLocalPath, useContinueAfterAccountChange } = await import("./continue");
const { fullLoad } = await import("@/lib/full-load");
const { SignOutForm } = await import("./sign-out-form");

const assign = vi.spyOn(fullLoad, "assign").mockImplementation(() => {});

beforeEach(() => {
  assign.mockClear();
  signOutNowAction.mockReset();
});

function Probe({ state }: { state: FormResult | null }) {
  const target = useContinueAfterAccountChange(state);
  return target ? <ContinueNotice message="You're signed in" href={target} /> : <p>form</p>;
}

describe("continue after an account change", () => {
  it("accepts only local paths", () => {
    expect(isLocalPath("/my-games")).toBe(true);
    expect(isLocalPath("/games?q=a")).toBe(true);
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "my-games", ""]) expect(isLocalPath(bad)).toBe(false);
  });

  it("a successful sign-in loads the next page in full and shows a working link meanwhile", async () => {
    render(<Probe state={{ ok: true, message: "You're signed in.", continueTo: "/my-games" }} />);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/my-games"));
    expect(screen.getByRole("status")).toHaveTextContent("You're signed in");
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/my-games");
  });

  it("nothing happens without a success, without a target, or with a non-local target", () => {
    const states: (FormResult | null)[] = [
      null,
      { ok: false, message: "Wrong password" },
      { ok: true, message: "Saved" },
      { ok: true, continueTo: "//evil.example" },
    ];
    for (const state of states) {
      const { unmount } = render(<Probe state={state} />);
      expect(screen.getByText("form")).toBeInTheDocument();
      unmount();
    }
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("ContinueTo (already signed in)", () => {
  it("loads the destination in full, and falls back to /games for a non-local one", async () => {
    render(<ContinueTo href="/my-games" message="You're signed in" />);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/my-games"));
    render(<ContinueTo href="//evil.example" message="You're signed in" />);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/games"));
    expect(screen.getAllByRole("link", { name: "Continue" }).map((a) => a.getAttribute("href"))).toEqual(["/my-games", "/games"]);
  });
});

describe("fullLoad", () => {
  it("only the first full load in a document counts", async () => {
    vi.resetModules();
    const { fullLoad: fresh } = await import("@/lib/full-load");
    const location = { assign: vi.fn(), replace: vi.fn(), href: "http://localhost/sign-in" };
    vi.stubGlobal("location", location);
    try {
      fresh.assign("/my-games");
      fresh.assign("/games");
      fresh.reloadCurrent();
      expect(location.assign).toHaveBeenCalledTimes(1);
      expect(location.assign).toHaveBeenCalledWith("/my-games");
      expect(location.replace).not.toHaveBeenCalled();
      expect(fresh.started()).toBe(true);
      // Restored from the browser's back/forward cache: the document is live again.
      const restored = new Event("pageshow") as Event & { persisted: boolean };
      Object.defineProperty(restored, "persisted", { value: true });
      window.dispatchEvent(restored);
      expect(fresh.started()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("SignOutForm", () => {
  it("signs out once, then loads the signed-out sign-in page in full", async () => {
    let finish!: () => void;
    signOutNowAction.mockReturnValue(new Promise<void>((r) => (finish = r)));
    render(<SignOutForm className="btn" />);
    const button = screen.getByRole("button", { name: "Sign out" });
    await userEvent.click(button);
    expect(screen.getByRole("button", { name: "Signing out…" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Signing out…" }));
    expect(signOutNowAction).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/sign-in?signed_out=1"));
  });

  it("still moves on to the sign-in page (which re-checks the session) if the response is lost", async () => {
    signOutNowAction.mockRejectedValue(new Error("network"));
    render(<SignOutForm className="btn" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/sign-in?signed_out=1"));
  });
});
