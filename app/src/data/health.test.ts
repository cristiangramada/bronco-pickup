import { describe, expect, it } from "vitest";
import type { DataClient } from "./client";
import { createHealthProbe } from "./health";

function fakeClient(result: () => Promise<{ data: unknown; error: unknown }>): DataClient {
  return { rpc: () => ({ abortSignal: () => result() }) } as unknown as DataClient;
}

describe("createHealthProbe", () => {
  it("is ok only when health_check returns true", async () => {
    expect(await createHealthProbe(fakeClient(async () => ({ data: true, error: null }))).checkDatabase()).toBe("ok");
    expect(await createHealthProbe(fakeClient(async () => ({ data: null, error: { message: "x" } }))).checkDatabase()).toBe("unreachable");
    expect(await createHealthProbe(fakeClient(async () => ({ data: false, error: null }))).checkDatabase()).toBe("unreachable");
  });

  it("reports unreachable when the request throws (network failure or timeout)", async () => {
    expect(await createHealthProbe(fakeClient(() => Promise.reject(new Error("fetch failed")))).checkDatabase()).toBe("unreachable");
  });
});
