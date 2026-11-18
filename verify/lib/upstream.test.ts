import { beforeEach, describe, expect, it } from "vitest";
import { UpstreamError, breakerState, callUpstream, resetBreakers, type UpstreamDeps } from "./upstream";

function fakeDeps() {
  let t = 1_000_000;
  const sleeps: number[] = [];
  const deps: UpstreamDeps = {
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 1,
  };
  return { deps, sleeps, advance: (ms: number) => (t += ms) };
}

const fail = () => Promise.reject(new Error("boom"));

beforeEach(() => resetBreakers());

describe("callUpstream", () => {
  it("passes a successful result through untouched", async () => {
    const { deps } = fakeDeps();
    await expect(callUpstream("a", async () => 42, {}, deps)).resolves.toBe(42);
  });

  it("retries within its budget and returns the first success", async () => {
    const { deps, sleeps } = fakeDeps();
    let calls = 0;
    const out = await callUpstream("b", async () => (++calls < 3 ? fail() : "ok"), { retries: 2, backoffMs: 100 }, deps);
    expect(out).toBe("ok");
    expect(calls).toBe(3);
    expect(sleeps).toEqual([100, 200]); // doubling backoff, jitter factor 1 here
  });

  it("stops at the retry budget and throws a failed error", async () => {
    const { deps } = fakeDeps();
    let calls = 0;
    await expect(callUpstream("c", () => (calls++, fail()), { retries: 1 }, deps)).rejects.toMatchObject({ kind: "failed", key: "c" });
    expect(calls).toBe(2);
  });

  it("aborts an attempt that does not answer, and says timeout", async () => {
    const { deps } = fakeDeps();
    let aborted = false;
    const hang = (signal: AbortSignal) =>
      new Promise<never>((_, reject) => {
        signal.addEventListener("abort", () => {
          aborted = true;
          reject(new Error("aborted"));
        });
      });
    await expect(callUpstream("d", hang, { timeoutMs: 20, retries: 0 }, deps)).rejects.toMatchObject({ kind: "timeout" });
    expect(aborted).toBe(true);
  });
});

describe("circuit breaker", () => {
  it("opens after the failure threshold and then fails fast without calling the dependency", async () => {
    const { deps } = fakeDeps();
    let calls = 0;
    const opts = { retries: 0, failureThreshold: 3, openMs: 10_000 };
    for (let i = 0; i < 3; i++) await expect(callUpstream("e", () => (calls++, fail()), opts, deps)).rejects.toBeInstanceOf(UpstreamError);
    expect(calls).toBe(3);
    expect(breakerState("e", 10_000, deps.now)).toBe("open");
    await expect(callUpstream("e", () => (calls++, fail()), opts, deps)).rejects.toMatchObject({ kind: "open" });
    expect(calls).toBe(3); // the fourth call never reached the dependency
  });

  it("lets one trial through after the open window, and closes on success", async () => {
    const { deps, advance } = fakeDeps();
    const opts = { retries: 0, failureThreshold: 1, openMs: 5_000 };
    await expect(callUpstream("f", fail, opts, deps)).rejects.toBeInstanceOf(UpstreamError);
    expect(breakerState("f", 5_000, deps.now)).toBe("open");
    advance(5_001);
    expect(breakerState("f", 5_000, deps.now)).toBe("half_open");
    await expect(callUpstream("f", async () => "back", opts, deps)).resolves.toBe("back");
    expect(breakerState("f", 5_000, deps.now)).toBe("closed");
  });

  it("re-opens when the half-open trial fails", async () => {
    const { deps, advance } = fakeDeps();
    const opts = { retries: 0, failureThreshold: 1, openMs: 5_000 };
    await expect(callUpstream("g", fail, opts, deps)).rejects.toBeInstanceOf(UpstreamError);
    advance(6_000);
    await expect(callUpstream("g", fail, opts, deps)).rejects.toMatchObject({ kind: "failed" });
    expect(breakerState("g", 5_000, deps.now)).toBe("open");
  });

  it("keeps breakers apart by key: one failing dependency does not open another", async () => {
    const { deps } = fakeDeps();
    const opts = { retries: 0, failureThreshold: 1, openMs: 10_000 };
    await expect(callUpstream("x", fail, opts, deps)).rejects.toBeInstanceOf(UpstreamError);
    await expect(callUpstream("y", async () => "fine", opts, deps)).resolves.toBe("fine");
    expect(breakerState("y", 10_000, deps.now)).toBe("closed");
  });
});
