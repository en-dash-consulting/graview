// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { barPlaces, declaredViews, fetchDeclaredLenses } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";

/**
 * A JOB SAYS A SHORT NAME ON THE BAR, OR STAYS OFF IT (Graview HQ
 * feature:f-job-without-a-bar-item). While an app's home is its own, each
 * job's question stands on the bar as a place, and three long questions
 * ("Which carols can everyone sing, even the littlest?") made the bar long
 * and wordy, so an app took its jobs away though the home and the design
 * check read them. A job's `bar` is the short name the bar says in place of
 * its question, or `false` to keep the job off the bar; its page, at
 * `/~jobs/<name>`, still asks the question. An app that sets neither looks
 * as it did.
 */
const jobs = [
  { name: "everyone", ask: "Which carols can everyone sing, even the littlest?", kind: "carol", where: "easy", bar: "Easy carols" },
  { name: "rehearse", ask: "Which carols still need a rehearsal before the night?", kind: "carol", where: "not easy", bar: false },
  { name: "readers", ask: "Who is reading which lesson this year?", kind: "carol" },
];
const document = {
  format: "graview-document",
  formatVersion: 2,
  name: "Carols by Candlelight",
  kinds: { carol: { noun: "carol", plural: "carols", fields: { label: { type: "string", required: true }, easy: { type: "boolean" } } } },
  views: { home: [{ headline: "{count(all('carol')) | words | capital} carols" }] },
  purpose: { jobs },
};
const appOf = (more: Record<string, unknown> = {}): GraviewApp<AnySchema> => {
  const compiled = compileDocument({ ...document, ...more } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
};
const seed = { nodes: [{ id: "c1", kind: "carol", label: "Silent Night", easy: true }, { id: "c2", kind: "carol", label: "O Holy Night", easy: false }], edges: [] };
const OWNER: Principal = { kind: "human", id: "o", roles: ["owner"] };
const storeOf = (app: GraviewApp<AnySchema>) => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: structuredClone(seed) as never });
const jobsOnTheBar = (app: GraviewApp<AnySchema>) =>
  barPlaces({ store: storeOf(app), principal: OWNER, views: declaredViews(app), app })
    .filter((place) => place.key.startsWith("job:"))
    .map((place) => [place.label, place.path, place.primary]);

beforeAll(() => fetchDeclaredLenses());

describe("a job's bar", () => {
  it("says the job's short name in place of its question, and leaves off a job that says false", () => {
    expect(jobsOnTheBar(appOf())).toEqual([
      ["Easy carols", "/~jobs/everyone", true],
      // The job kept off the bar takes no place on the row: the next job stands in its stead.
      ["Who is reading which lesson this year?", "/~jobs/readers", true],
    ]);
  });

  it("says every question, as before, where no job says a bar", () => {
    const plain = jobs.map(({ bar: _bar, ...job }) => job);
    expect(jobsOnTheBar(appOf({ purpose: { jobs: plain } })).map(([label]) => label)).toEqual(jobs.map((job) => job.ask));
  });

  it("is refused where it is empty, or longer than a bar's place says", () => {
    for (const bar of ["", "x".repeat(41), true]) {
      const compiled = compileDocument({ ...document, purpose: { jobs: [{ ...jobs[0], bar }] } } as never);
      expect(compiled.ok, JSON.stringify(bar)).toBe(false);
    }
  });

  it("still opens a job kept off the bar at its own address, asking its question", async () => {
    const app = appOf();
    const host = window.document.createElement("div");
    window.document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(<PagesApp context={{ store: storeOf(app), views: declaredViews(app), principal: OWNER, app }} initialPath="/~jobs/rehearse" />));
    await act(async () => new Promise((done) => setTimeout(done, 20)));
    expect(host.querySelector("[data-graview-page-title]")?.textContent).toBe("Which carols still need a rehearsal before the night?");
    expect([...host.querySelectorAll('[data-testid="job-row"]')].map((row) => row.getAttribute("data-graview-record"))).toEqual(["c2"]);
    // The short name is the bar's: the job's own page asks the question.
    const easy = window.document.createElement("div");
    window.document.body.appendChild(easy);
    const other = createRoot(easy);
    await act(async () => other.render(<PagesApp context={{ store: storeOf(app), views: declaredViews(app), principal: OWNER, app }} initialPath="/~jobs/everyone" />));
    await act(async () => new Promise((done) => setTimeout(done, 20)));
    expect(easy.querySelector("[data-graview-page-title]")?.textContent).toBe("Which carols can everyone sing, even the littlest?");
    await act(async () => root.unmount());
    await act(async () => other.unmount());
    host.remove();
    easy.remove();
  });
});
