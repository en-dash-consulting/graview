import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, typed by its use here.
import { allHeld, downloadEach, NOT_DOWNLOADED, runHeld, terminalLines, withoutAVerdict } from "../scripts/lib/on-github.mjs";

/**
 * A VERDICT verify:github COULD NOT DOWNLOAD (HQ feature
 * f-verify-on-github-downloads-retry). One artifact's connection reset
 * stopped the whole download, and some thirty harnesses whose jobs had all
 * succeeded were printed as FAIL, "no shard said anything of it". Each
 * artifact is now downloaded on its own and tried again after a wait; one
 * that still cannot be brought is said as not downloaded, and only a job
 * that failed or a verdict that says failed makes the run fail.
 */
type Harness = { name: string; verdict: string; took: number | null; claims: string[]; files: string[] };

describe("each artifact, downloaded on its own", () => {
  it("tries an artifact again after a wait that grows, and brings the rest whatever one of them does", async () => {
    const calls: string[] = [];
    const waits: number[] = [];
    let resets = 2;
    const result = await downloadEach({
      names: ["verdicts-0", "verdicts-1", "verdicts-2"],
      fetch: async (name: string) => {
        calls.push(name);
        if (name === "verdicts-1" && resets-- > 0) throw new Error("read: connection reset by peer");
      },
      wait: async (ms: number) => {
        waits.push(ms);
      },
      tries: 4,
      firstWait: 1000,
    });
    expect(result.got).toEqual(["verdicts-0", "verdicts-1", "verdicts-2"]);
    expect(result.missed).toEqual([]);
    expect(calls).toEqual(["verdicts-0", "verdicts-1", "verdicts-1", "verdicts-1", "verdicts-2"]);
    expect(waits).toEqual([1000, 2000]);
  });

  it("gives an artifact up after its tries, says what the last try said, and still brings the next", async () => {
    const result = await downloadEach({
      names: ["verdicts-0", "verdicts-1"],
      fetch: async (name: string) => {
        if (name === "verdicts-0") throw Object.assign(new Error("failed"), { stderr: "error downloading verdicts-0: connection reset\nmore" });
      },
      wait: async () => {},
      tries: 3,
      firstWait: 10,
    });
    expect(result.got).toEqual(["verdicts-1"]);
    expect(result.missed).toEqual([{ name: "verdicts-0", tries: 3, said: "error downloading verdicts-0: connection reset" }]);
  });
});

describe("a harness whose verdict was never brought", () => {
  const held: Harness = { name: "one-face", verdict: "held", took: 90, claims: [], files: [] };

  it("is said as not downloaded when an artifact could not be brought, never FAIL", () => {
    const missing = withoutAVerdict("pages", { notDownloaded: ["verdicts-3"], run: "https://example.test/run/1" }) as Harness;
    expect(missing.verdict).toBe(NOT_DOWNLOADED);
    expect(missing.claims.join(" ")).toMatch(/verdicts-3/);
    const lines = terminalLines([held, missing]).join("\n");
    expect(lines).not.toMatch(/FAIL/);
    expect(lines).toMatch(/not downloaded\s+pages|pages[\s\S]*not downloaded/);
  });

  it("is still no verdict, a failure, when every artifact came and no shard said anything of it", () => {
    const missing = withoutAVerdict("pages", { notDownloaded: [] }) as Harness;
    expect(missing.verdict).toBe("no verdict");
    expect(terminalLines([missing]).join("\n")).toMatch(/FAIL\s+pages/);
    expect(allHeld([missing])).toBe(false);
  });

  it("fails the run only when a job failed or a verdict says failed", () => {
    const unread = withoutAVerdict("pages", { notDownloaded: ["verdicts-3"] }) as Harness;
    expect(runHeld([held, unread], "success")).toBe(true);
    expect(runHeld([held, unread], "failure")).toBe(false);
    expect(runHeld([held, { ...held, name: "menu", verdict: "failed", claims: ["x"] }], "success")).toBe(false);
    expect(runHeld([held, withoutAVerdict("pages", { notDownloaded: [] })], "success")).toBe(false);
    expect(runHeld([], "success")).toBe(false);
  });
});
