import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, typed by its use here.
import { afterFirstLook, FLOOR_SECONDS, holds, judgeRestart, limitFor, stopOf, stoppedVerdict } from "../scripts/lib/stopped-browser.mjs";
// @ts-expect-error — a plain .mjs module, typed by its use here.
import { mergeParts, PARTS, unitsOf } from "../scripts/lib/parts.mjs";
// @ts-expect-error — a plain .mjs module, typed by its use here.
import { allHeld, runHeld, terminalLines } from "../scripts/lib/on-github.mjs";

/** What quiet's Firefox part printed on 0.4.20's first Nightly, an hour after it began. */
const firefoxClosed = "browserContext.newPage: Target page, context or browser has been closed\n    at open (scripts/verify-chrome-quiet.mjs:510:36)";
const navigationRed = `{\n  "theMarkHasTwoStates": false,\n  "ok": false\n}`;
const look = (code: number, output = "", more: Record<string, unknown> = {}) => {
  const stop = stopOf({ code, output, ...more });
  return { name: "quiet.firefox-steady", harness: "quiet", file: "verify-chrome-quiet.mjs", code, took: 10, output, gist: "", timing: { wall: 10 }, stop };
};

describe("each harness and each part has a time limit of its own", () => {
  it("gives a part three times what it took last, not the whole harness's hour", () => {
    expect(limitFor({ took: 300, ceiling: 3600 })).toBe(900);
  });

  it("never gives a unit less than ten minutes, nor more than the limit it had before", () => {
    expect(limitFor({ took: 144, ceiling: 3600 })).toBe(FLOOR_SECONDS);
    expect(limitFor({ took: 1400, ceiling: 1500 })).toBe(1500);
  });

  it("keeps the limit it had for a unit never timed", () => {
    expect(limitFor({ took: null, ceiling: 1500 })).toBe(1500);
  });

  it("gives a throttled run as much more as it is throttled, and GRAVIEW_HARNESS_MINUTES every unit's", () => {
    expect(limitFor({ took: 300, slow: 4, ceiling: 3600 })).toBe(3600);
    expect(limitFor({ took: 100, slow: 4, ceiling: 3600 })).toBe(1200);
    expect(limitFor({ took: 300, ceiling: 3600, said: 120 })).toBe(120);
  });
});

describe("a browser that stops is its own verdict, not a claim that came out false", () => {
  it("says the browser stopped when it closed under the harness", () => {
    expect(stopOf({ code: 1, output: `✗ noPageThrew\n${firefoxClosed}` })).toMatchObject({ reason: "closed" });
  });

  it("says the browser stopped when the harness ran past its limit", () => {
    expect(stopOf({ code: 143, output: "", overLimit: true, limit: 600 })).toEqual({ reason: "limit", said: "ran past its limit of 10 minutes" });
  });

  it("says nothing stopped when a claim came out false with the browser up", () => {
    expect(stopOf({ code: 1, output: navigationRed })).toBeNull();
    expect(stopOf({ code: 0, output: "closed the dialog" })).toBeNull();
  });
});

describe("a stopped browser is started again once, and a false claim never is", () => {
  it("never runs a claim that came out false again for a stopped browser", () => {
    expect(afterFirstLook(look(1, navigationRed))).toBe("second-look");
    expect(afterFirstLook(look(0))).toBe("done");
    expect(afterFirstLook(look(1, firefoxClosed))).toBe("restart");
  });

  it("fails the run when the browser stops twice in one run", () => {
    const judged = judgeRestart(look(1, firefoxClosed), look(143, "", { overLimit: true, limit: 600 }));
    expect(judged.verdict).toBe("stopped");
    expect(judged.code).not.toBe(0);
    expect(holds(judged.verdict)).toBe(false);
    expect(judged.stops.map((stop: { reason: string }) => stop.reason)).toEqual(["closed", "limit"]);
  });

  it("fails a restarted unit whose claim came out false, and does not look at it again", () => {
    const judged = judgeRestart(look(1, firefoxClosed), look(1, navigationRed));
    expect(judged.verdict).toBe("failed");
    expect(holds(judged.verdict)).toBe(false);
  });

  it("lists a restart that held in its results, its timing and its missed, so a browser that keeps stopping is seen", () => {
    const judged = judgeRestart(look(1, firefoxClosed), look(0));
    expect(judged.verdict).toBe("restarted");
    expect(holds(judged.verdict)).toBe(true);
    expect(judged.timing.stops).toHaveLength(1);
    expect(judged.missed[0]).toMatch(/^the browser stopped: browserContext\.newPage/);
    expect(terminalLines([{ name: "quiet.firefox-steady", verdict: "restarted", took: 90, claims: judged.missed }])).toEqual([
      "again quiet.firefox-steady   90s",
      `        ${judged.missed[0]}`,
    ]);
    expect(allHeld([{ name: "quiet.firefox-steady", verdict: "restarted" }])).toBe(true);
    expect(runHeld([{ name: "quiet.firefox-steady", verdict: "stopped" }], "success")).toBe(false);
  });
});

describe("a part whose browser stopped leaves the other parts' claims as they came out", () => {
  const held = (extra: Record<string, unknown> = {}) => ({ at: "2027-01-02T02:00:00.000Z", passed: true, checks: { noPill: { ok: true } }, ...extra });

  it("fails the harness by the stop, not by the stopped part's claims", () => {
    const merged = mergeParts([
      { part: "chromium-steady", verdict: held() },
      { part: "firefox-steady", verdict: { ...stoppedVerdict([{ reason: "limit", said: "ran past its limit of 10 minutes" }]), checks: { noPill: { ok: false } } } },
    ]);
    expect(merged.checks.noPill).toEqual({ ok: true, byPart: { "chromium-steady": { ok: true } } });
    expect(merged.checks.noPartsBrowserStoppedTwice.ok).toBe(false);
    expect(merged.checks.everyPartWroteAVerdict.ok).toBe(true);
    expect(merged.passed).toBe(false);
  });

  it("names a part that held once restarted, and holds", () => {
    const merged = mergeParts([
      { part: "chromium-steady", verdict: held() },
      { part: "firefox-steady", verdict: held({ timing: { wall: 90, stops: [{ reason: "closed", said: "closed", look: 1 }] } }) },
    ]);
    expect(merged.restarted).toEqual(["firefox-steady"]);
    expect(merged.passed).toBe(true);
  });

  it("runs playback an engine a part, so the engine that stopped is the one started again", () => {
    expect(PARTS.playback.verdict).toBe("docs/playback.json");
    expect(unitsOf(["playback"])).toEqual(["playback.chromium", "playback.webkit", "playback.firefox"]);
  });
});

describe("a claim its own deadline stopped is not a stopped browser", () => {
  it("leaves a claim the deadline failed, and the close after it, to the second look", () => {
    const output = "stopped at theMarkHasTwoStates: it did not finish in 180s\n\nwrote docs/navigation.json\npage.click: Target page, context or browser has been closed";
    expect(stopOf({ code: 1, output })).toBeNull();
    expect(afterFirstLook(look(1, output))).toBe("second-look");
  });
});

describe("a journeys part whose browser stopped is named, not merged", () => {
  it("fails the journeys by the stop and leaves the stopped part's apps out", async () => {
    // @ts-expect-error — a plain .mjs module, typed by its use here.
    const { mergeJourneys } = await import("../scripts/lib/journeys-verdict.mjs");
    const merged = mergeJourneys([{ part: "todo", verdict: { ...stoppedVerdict([{ reason: "closed", said: "closed" }]), apps: { todo: { jobs: {} } } } }]);
    expect(merged.checks.noPartsBrowserStoppedTwice.ok).toBe(false);
    expect(merged.checks.everyPartWroteAVerdict.ok).toBe(true);
    expect(merged.apps).toEqual({});
    expect(merged.passed).toBe(false);
  });
});
