import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { stallOf, watchLoads } from "../scripts/lib/page-stall.mjs";

/*
 * The guest harness's drop run in WebKit timed out waiting for
 * `window.__ready` (Nightly 53311108659) and crashed with no verdict and no
 * word of what the page had. What it had is now said (scripts/lib/page-stall.mjs).
 */
const request = (url: string, failure?: string) => ({ method: () => "GET", url: () => url, failure: () => (failure ? { errorText: failure } : null) });

function fakePage(inPage: unknown) {
  const page = new EventEmitter() as EventEmitter & { evaluate: (fn: unknown, arg: unknown) => Promise<unknown> };
  page.evaluate = async () => {
    if (inPage instanceof Error) throw inPage;
    return inPage;
  };
  return page;
}

describe("a page that never gets ready", () => {
  it("says its errors, its console, which requests failed, answered badly or never finished, and how far its entry got", async () => {
    const page = fakePage({ readyState: "complete", globals: { __handle: "object", __ready: "unset" } });
    const watched = watchLoads(page as never);
    const entry = request("http://127.0.0.1:5600/entry.js?x=1");
    const chunk = request("http://127.0.0.1:5600/chunk-A.js");
    const lost = request("http://127.0.0.1:5600/chunk-B.js", "The network connection was lost.");
    const missing = request("http://127.0.0.1:5600/chunk-C.js");
    for (const one of [entry, chunk, lost, missing]) page.emit("request", one);
    page.emit("response", { status: () => 200, request: () => entry });
    page.emit("requestfinished", entry);
    page.emit("requestfailed", lost);
    page.emit("response", { status: () => 404, request: () => missing });
    page.emit("requestfinished", missing);
    page.emit("pageerror", new Error("boom"));
    page.emit("console", { type: () => "error", text: () => "Failed to load module" });
    page.emit("console", { type: () => "log", text: () => "said, not kept" });

    const had = await stallOf(page as never, watched, { entry: "/entry.js", globals: ["__handle", "__ready"] });
    expect(had.entry).toEqual({ state: "finished", status: 200, why: undefined });
    expect(had.page).toEqual({ readyState: "complete", globals: { __handle: "object", __ready: "unset" } });
    expect(had.pageErrors).toEqual(["Error: boom"]);
    expect(had.console).toEqual(["error: Failed to load module"]);
    expect(had.failed.map((one) => [one.request, one.why])).toEqual([["GET http://127.0.0.1:5600/chunk-B.js", "The network connection was lost."]]);
    expect(had.answeredBadly.map((one) => one.status)).toEqual([404]);
    expect(had.unfinished.map((one) => one.request)).toEqual(["GET http://127.0.0.1:5600/chunk-A.js"]);
    expect(had.requests).toBe(4);
  });

  it("says its entry was never asked for, and what the page could not say of itself, from the last open alone", async () => {
    const page = fakePage(new Error("Target closed"));
    const watched = watchLoads(page as never);
    page.emit("request", request("http://127.0.0.1:5600/before.js"));
    watched.reset();
    const had = await stallOf(page as never, watched, { entry: "/entry.js" });
    expect(had.entry).toBe("never asked for");
    expect(had.requests).toBe(0);
    expect(had.page).toEqual({ unreadable: "Error: Target closed" });
  });

  it("says so when the page never answers, rather than waiting on it", async () => {
    const page = new EventEmitter() as EventEmitter & { evaluate: () => Promise<unknown> };
    page.evaluate = () => new Promise(() => {});
    const watched = watchLoads(page as never);
    const had = await stallOf(page as never, watched, { entry: "/entry.js", answerMs: 20 });
    expect(had.page).toEqual({ unreadable: "the page did not answer in 20 ms" });
  });
});

describe("the guest harness", () => {
  const drop = readFileSync(resolve(__dirname, "../scripts/lib/guest-drop-suite.mjs"), "utf8");
  const sandbox = readFileSync(resolve(__dirname, "../scripts/guest-sandbox.mjs"), "utf8");

  it("records a drop page that never gets ready as a named failing claim with what it had, and stops with its verdict", () => {
    expect(drop).toContain('const OPENED = "every page the drop suite opens draws its embed and Saturday\'s card in time";');
    expect(drop).toMatch(/const had = await stallOf\(on, watched, \{ entry: "\/entry\.js"/);
    expect(drop).toMatch(/claim\(OPENED, false, \{ opened, stalled: \{ query, waited/);
    expect(drop).toContain("if (!(error instanceof OpenStalled)) throw error;");
  });

  it("writes a verdict with a failing claim when any run throws, rather than crashing with none", () => {
    expect(sandbox).toMatch(/\} catch \(error\) \{[\s\S]{0,200}claim\(`the \$\{TRANSPORT\} run in \$\{ENGINE\} reached its end`, false/);
    expect(sandbox.indexOf("reached its end")).toBeLessThan(sandbox.indexOf("writeFileSync(resolve(repoRoot, VERDICT)"));
  });
});
