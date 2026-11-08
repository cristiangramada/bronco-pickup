import { act, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Account changes must never leave the previous student's pages in the document (Stage 8: account
 * switching can't leak a schedule). The real sign-out/sign-in flow is covered by e2e/my-games.spec.ts
 * and e2e/auth.spec.ts.
 */

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

async function load() {
  vi.resetModules(); // A fresh module = a freshly loaded document.
  const mod = await import("./auth-sync");
  const { fullLoad } = await import("@/lib/full-load");
  const reload = vi.spyOn(fullLoad, "reloadCurrent").mockImplementation(() => {});
  return { ...mod, reload, fullLoad };
}

/** Use the real reloadCurrent (with a stubbed location) instead of the spy. */
function reloadSpyRestore(fullLoad: { reloadCurrent: unknown }) {
  (fullLoad.reloadCurrent as unknown as { mockRestore: () => void }).mockRestore();
}

beforeEach(() => {
  refresh.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

describe("AuthSync", () => {
  it("the first render of a document records the account and doesn't reload", async () => {
    const { AuthSync, reload } = await load();
    localStorage.setItem("bp:auth", "someone-else");
    sessionStorage.setItem("bp:last-search", "?q=x");
    render(<AuthSync accountKey="user-a" />);
    expect(reload).not.toHaveBeenCalled();
    expect(localStorage.getItem("bp:auth")).toBe("user-a");
    // A different account was recorded before this load: private client state is cleared.
    expect(sessionStorage.getItem("bp:last-search")).toBeNull();
  });

  it("re-rendering for the same account changes nothing", async () => {
    const { AuthSync, reload } = await load();
    const view = render(<AuthSync accountKey="user-a" />);
    view.rerender(<AuthSync accountKey="user-a" />);
    expect(reload).not.toHaveBeenCalled();
  });

  it("sign-out or a different student in the same document: clears private state and reloads fully", async () => {
    const { AuthSync, reload } = await load();
    const view = render(<AuthSync accountKey="user-a" />);
    sessionStorage.setItem("bp:last-search", "?q=a");
    sessionStorage.setItem("unrelated", "kept");
    view.rerender(<AuthSync accountKey="visitor" />);
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem("bp:auth")).toBe("visitor");
    expect(sessionStorage.getItem("bp:last-search")).toBeNull();
    expect(sessionStorage.getItem("unrelated")).toBe("kept");
  });

  it("the change is noticed across layouts (a second AuthSync mounting for another account)", async () => {
    const { AuthSync, reload } = await load();
    const first = render(<AuthSync accountKey="visitor" />);
    first.unmount();
    render(<AuthSync accountKey="user-b" />);
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("a full load a form already started wins over the safety-net reload", async () => {
    const { AuthSync, fullLoad } = await load();
    reloadSpyRestore(fullLoad);
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign, replace: vi.fn(), href: "http://localhost/auth/confirm?x=1" });
    try {
      const view = render(<AuthSync accountKey="visitor" />);
      // The confirm form's effect (same commit) loads its next page first...
      view.rerender(<AuthSync accountKey="user-b" />);
      fullLoad.assign("/profile");
      await new Promise((r) => setTimeout(r, 5));
      // ...so the deferred reload of the confirm URL never happens.
      expect(assign).toHaveBeenCalledWith("/profile");
      expect(window.location.replace).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("another tab switching accounts makes this tab re-render from the server", async () => {
    const { AuthSync, reload } = await load();
    render(<AuthSync accountKey="user-a" />);
    sessionStorage.setItem("bp:last-search", "?q=a");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "bp:auth", newValue: "user-b" }));
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("bp:last-search")).toBeNull();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "bp:auth", newValue: "user-a" }));
      window.dispatchEvent(new StorageEvent("storage", { key: "other", newValue: "x" }));
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });
});
