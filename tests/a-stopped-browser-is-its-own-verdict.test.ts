import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, typed by its use here.
import { afterFirstLook, deadlineAt, FLOOR_SECONDS, groupsUnder, holds, judgeRestart, limitFor, NO_TIME_LEFT, restartLimit, stillLeading, stopOf, stoppedVerdict, timesFrom, timeToRestart, tookFrom } from "../scripts/lib/stopped-browser.mjs";
// @ts-expect-error — a plain .mjs module, typed by its use here.
import { lookWithRestart, resultsOf, secondLooksFor, watchesNow, writtenThisLook } from "../scripts/lib/looks.mjs";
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

  it("says nothing stopped when the verdict it wrote has a claim false, though the page closed after it", () => {
    // A hang a harness's own wait timed out on: the claim came out false, and the page was closed after it.
    const verdict = { checks: { theTimelineOpens: false, noPageErrors: true }, error: firefoxClosed };
    expect(stopOf({ code: 1, output: firefoxClosed, verdicts: [verdict] })).toBeNull();
    expect(stopOf({ code: 1, output: firefoxClosed, verdicts: [{ checks: {}, error: firefoxClosed, passed: false }] })).toMatchObject({ reason: "closed" });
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

describe("a time recorded wrong sets no limit for good", () => {
  it("never gives a whole run a limit from a quick time", () => {
    const recorded = { "quiet.firefox-rest": { quick: 20 }, playback: { whole: 89, quick: 30 } };
    expect([...tookFrom(recorded)]).toEqual([["playback", 89]]);
    expect([...tookFrom(recorded, { quick: true })]).toEqual([["quiet.firefox-rest", 20], ["playback", 30]]);
  });

  it("records the time only of a unit that held, and of a restart the restart's own", () => {
    const results = [
      { name: "quiet.firefox-rest", verdict: "failed", took: 60, timing: { wall: 60 } },
      { name: "quiet.firefox-steady", verdict: "stopped", took: 600, timing: { wall: 600 } },
      { name: "quiet.webkit-steady", verdict: "restarted", took: 95, timing: { wall: 95, stops: [{ reason: "limit" }] } },
      { name: "playback.webkit", verdict: "held", took: 49, timing: { wall: 49 } },
    ];
    expect(timesFrom(results)).toEqual([["quiet.webkit-steady", 95], ["playback.webkit", 49]]);
  });

  it("gives a restart after a look past its limit twice that limit, up to the harness's ceiling", () => {
    // quiet's ceiling is an hour: a part stopped at ten minutes is given twenty, not sixty, so Nightly's job can hold both.
    expect(restartLimit({ reason: "limit" }, { limit: 600, ceiling: 3600 })).toBe(1200);
    expect(restartLimit({ reason: "limit" }, { limit: 1000, ceiling: 1500 })).toBe(1500);
    expect(restartLimit({ reason: "closed" }, { limit: 600, ceiling: 3600 })).toBe(600);
  });
});

describe("the looks a unit gets, put together", () => {
  const looking = (...answers: Array<ReturnType<typeof look>>) => {
    const asked: Array<{ kind: string; limit: number }> = [];
    const put: string[] = [];
    return {
      asked,
      put,
      options: {
        look: async (_unit: string, how: { kind: string; limit: number }) => (asked.push(how), answers[asked.length - 1]),
        limitOf: () => 600,
        ceilingOf: () => 3600,
        beforeRestart: async () => void put.push("away"),
      },
    };
  };

  it("restarts a look past its limit once, with twice its limit, after putting away what it left", async () => {
    const run = looking(look(143, "", { overLimit: true, limit: 600 }), look(0));
    const looked = await lookWithRestart("quiet.firefox-steady", run.options);
    expect(run.asked).toEqual([{ kind: "first", limit: 600 }, { kind: "restart", limit: 1200 }]);
    expect(run.put).toEqual(["away"]);
    expect(looked.restarted.verdict).toBe("restarted");
  });

  it("never restarts a claim that came out false, and gives it the second look", async () => {
    const run = looking(look(1, navigationRed));
    const looked = await lookWithRestart("quiet.firefox-steady", run.options);
    expect(run.asked).toHaveLength(1);
    expect(looked.restarted).toBeUndefined();
    expect(secondLooksFor([looked]).map((one: { name: string }) => one.name)).toEqual(["quiet.firefox-steady"]);
    expect(secondLooksFor([looked], { strict: true })).toEqual([]);
  });

  it("gives a restarted unit no second look, even when its restart failed", async () => {
    const looked = await lookWithRestart("quiet.firefox-steady", looking(look(1, firefoxClosed), look(1, navigationRed)).options);
    expect(looked.restarted.verdict).toBe("failed");
    expect(secondLooksFor([looked])).toEqual([]);
  });

  it("keeps the restart's result, and says a browser that stopped on the second look", () => {
    const restarted = { ...look(1, firefoxClosed), restarted: judgeRestart(look(1, firefoxClosed), look(0)) };
    const red = { ...look(1, navigationRed), name: "navigation" };
    const results = resultsOf(["quiet.firefox-steady", "navigation"], [restarted, red], new Map([["navigation", { ...look(1, firefoxClosed), name: "navigation" }]]));
    expect(results.map((one: { verdict: string }) => one.verdict)).toEqual(["restarted", "failed"]);
    expect(results[1].secondLookStopped).toMatchObject({ reason: "closed" });
    expect(results[1].missed).toEqual(["theMarkHasTwoStates", expect.stringMatching(/^the browser stopped: .* \(on the second look\)$/)]);
  });

  it("reads a part file as this look's only when this look wrote it", () => {
    expect(writtenThisLook(10_000, 10_500)).toBe(true);
    expect(writtenThisLook(5_000, 10_500)).toBe(false);
    expect(writtenThisLook(undefined, 10_500)).toBe(false);
  });
});

describe("a stopped look leaves no browser running beside its restart", () => {
  // The shell 100 leads its group; node 101 is in it; the browser 200 leads a group of its own, its renderer 201 in it.
  const table = ["  1     0     1 /sbin/launchd", "100    50   100 bash -c node", "101   100   100 node scripts/verify-playback.mjs", "200   101   200 /ms-playwright/webkit/pw_run.sh", "201   200   200 WebKitWebProcess", "300     1   300 vim"].join("\n");

  it("finds the process groups a browser leads under the harness's shell", () => {
    expect(groupsUnder(table, 100)).toEqual([{ pgid: 200, command: "/ms-playwright/webkit/pw_run.sh" }]);
  });

  it("stops only a group still led by the process that led it, once the harness has ended", () => {
    const seen = groupsUnder(table, 100);
    // The harness ended: the browser is no longer under it, and is still its group's leader.
    expect(stillLeading(["  1     0     1 /sbin/launchd", "200     1   200 /ms-playwright/webkit/pw_run.sh"].join("\n"), seen)).toEqual([200]);
    // The browser is gone and a new process took its number: not ours to stop.
    expect(stillLeading(["200   300   200 vim notes.txt"].join("\n"), seen)).toEqual([]);
    expect(stillLeading("", seen)).toEqual([]);
  });
});

describe("a restart that would outlast the job is not started", () => {
  const options = (asked: string[]) => ({
    look: async (_unit: string, how: { kind: string }) => (asked.push(how.kind), how.kind === "first" ? look(143, "", { overLimit: true, limit: 600 }) : look(0)),
    limitOf: () => 600,
    ceilingOf: () => 3600,
  });

  it("records the unit stopped, with no time left to start it again, when the restart cannot end before the job's deadline", async () => {
    const asked: string[] = [];
    const now = Date.parse("2027-01-02T03:00:00Z");
    const looked = await lookWithRestart("quiet.firefox-steady", { ...options(asked), deadline: String(now + 15 * 60_000), now: () => now });
    expect(asked).toEqual(["first"]);
    expect(looked.restarted.verdict).toBe("stopped");
    expect(holds(looked.restarted.verdict)).toBe(false);
    expect(looked.restarted.missed).toContain(NO_TIME_LEFT);
  });

  it("starts the restart when it can end before the deadline, and whenever there is none", async () => {
    const now = Date.parse("2027-01-02T03:00:00Z");
    const asked: string[] = [];
    await lookWithRestart("quiet.firefox-steady", { ...options(asked), deadline: new Date(now + 25 * 60_000).toISOString(), now: () => now });
    expect(asked).toEqual(["first", "restart"]);
    expect(timeToRestart({ limit: 1200, deadline: null })).toBe(true);
    expect(deadlineAt("not a time")).toBeNull();
  });
});

describe("a browser that closed under playback's engine is a stop, though its claims read false", () => {
  // What verify-playback.mjs wrote for WebKit on 0.4.20's first Nightly: the run's error, and every claim false because a run had one.
  const webkit = {
    at: "2027-01-02T03:05:42.685Z",
    quick: false,
    engines: ["webkit"],
    runs: [{ engine: "webkit", errors: [], error: "Error: page.evaluate: Target page, context or browser has been closed" }],
    checks: { theTimelineOpensFromARowOfActivity: false, aTickPerChangeMarkedByWhoMadeIt: false, noPageErrors: true },
    ok: false,
  };
  const output = "✗ theTimelineOpensFromARowOfActivity\n\nwebkit: Error: page.evaluate: Target page, context or browser has been closed\nwrote docs/playback.part-webkit.json";

  it("restarts the engine whose every run ended with its browser gone", () => {
    expect(stopOf({ code: 1, output, verdicts: [webkit] })).toMatchObject({ reason: "closed" });
  });

  it("leaves the claims of a run that finished to the second look", () => {
    const whole = { ...webkit, engines: ["chromium", "webkit"], runs: [{ engine: "chromium", errors: [] }, ...webkit.runs] };
    expect(stopOf({ code: 1, output, verdicts: [whole] })).toBeNull();
  });
});

describe("a harness stopped mid-way still writes a verdict", () => {
  it("fails the verdict by name when a claim reads a step that never ran, rather than throwing past it", async () => {
    // @ts-expect-error — a plain .mjs module, typed by its use here.
    const { judgedWhole } = await import("../scripts/lib/deadline.mjs");
    // navigation's report once its steps stopped before aDistrictsNameIsNotMovedByHand: no districtName.
    const report: Record<string, unknown> = { steps: [] };
    const verdict = () => ({ aDistrictsNameDoesNotMoveWhenDragged: (report as { districtName: { resting: { dy: number } } }).districtName.resting.dy >= 0 });
    expect(judgedWhole(verdict, report)).toEqual({ everyClaimCouldBeJudged: false });
    expect(report.error).toMatch(/^the verdict could not be judged: .*resting/);
    expect(judgedWhole(() => ({ held: true }), { steps: [] })).toEqual({ held: true });
  });
});

describe("navigation says which step hung", () => {
  it("runs each step under a deadline of its own and judges its verdict whole", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../scripts/verify-navigation.mjs", import.meta.url), "utf8");
    expect(source).toMatch(/const reach = deadline\(\{ verdict: resolve\(repoRoot, "docs\/navigation\.json"\)/);
    expect(source).toMatch(/reach\(name\);\s*await run\(\);/);
    expect(source).toMatch(/report\.verdict = judgedWhole\(theVerdict, report\);/);
  });
});

describe("an error thrown in a live page is a claim, not a stopped browser", () => {
  it("gives a Playwright timeout in a page the second look, as before", () => {
    // present on a Nightly: the press was called intercepted by the dialog it had just opened.
    const verdict = { checks: { aChangeAskedInADeckStandsOverItUntilItIsAnswered: { ok: false, stopped: "TimeoutError: frame.click: Timeout 30000ms exceeded.\n  - <dialog open data-graview-confirm-act> intercepts pointer events" } } };
    const output = '  "aChangeAskedInADeckStandsOverItUntilItIsAnswered": {\n  "ok": false,\n  "stopped": "TimeoutError: frame.click: Timeout 30000ms exceeded."\nwrote docs/present.json';
    expect(stopOf({ code: 1, output, verdicts: [verdict] })).toBeNull();
    expect(afterFirstLook(look(1, output))).toBe("second-look");
  });
});

describe("the chain's own watch adds no load to a harness that times frames", () => {
  it("reads no process table and starts no server while a unit that times something runs", () => {
    expect(watchesNow({ timingNow: 1 })).toBe(false);
    expect(watchesNow({ timingNow: 2 })).toBe(false);
    expect(watchesNow({ timingNow: 0 })).toBe(true);
  });

  it("holds the chain to it: the sampling and the restart's servers both ask first", async () => {
    const { readFileSync } = await import("node:fs");
    const chain = readFileSync(new URL("../scripts/verify-all.mjs", import.meta.url), "utf8");
    expect(chain).toMatch(/setInterval\(\(\) => watchesNow\(\{ timingNow \}\) && sample\(child\.pid\), SAMPLE_MS\)/);
    expect(chain).toMatch(/const freshServers = async \(\) => \{[^}]*while \(!watchesNow\(\{ timingNow \}\)\)/);
    expect(chain).toMatch(/const times = TIMING\.has\(splitUnit\(unit\)\.name\);\s*if \(times\) timingNow \+= 1;/);
  });
});
