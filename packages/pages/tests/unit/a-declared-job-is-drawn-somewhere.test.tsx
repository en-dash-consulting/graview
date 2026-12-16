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
 * A DECLARED JOB IS DRAWN SOMEWHERE (Graview HQ feature:f-declared-job-drawn-somewhere).
 *
 * The derived home opens on an app's jobs. An app whose home is a view of
 * its own drew "What's waiting on me?" nowhere a person saw it. While the
 * home is its own, the bar offers each job this seat may see as a place,
 * and the job's page lists its records with the job's act; a job a place
 * already answers is offered once, as that place.
 */
const document = {
  format: "graview-document",
  formatVersion: 2,
  name: "Chores",
  kinds: {
    task: {
      noun: "task",
      plural: "tasks",
      fields: { label: { type: "string", required: true }, status: { type: "enum", options: ["todo", "review", "done"], default: "todo", required: true } },
    },
    payout: { noun: "payout", plural: "payouts", fields: { label: { type: "string", required: true }, paid: { type: "boolean" } } },
  },
  acts: { finish: { title: "Finish", on: "task", sets: { status: "done" } } },
  roles: ["owner", "helper"],
  policy: {
    grants: [{ roles: ["owner", "helper"], mutations: "*" }],
    sees: [
      { roles: "*", kinds: ["task"] },
      { roles: ["owner"], kinds: ["payout"] },
    ],
  },
  views: {
    home: [{ headline: "{count(all('task')) | words | capital} tasks" }],
    items: [{ id: "the-board", title: "The board", of: "task", draws: "columns", bindings: { task: { column: "status" } } }],
  },
  purpose: {
    jobs: [
      { name: "waiting", ask: "What's waiting on me?", kind: "task", where: "status == 'todo'", act: "finish" },
      { name: "in-review", ask: "What's in review?", kind: "task", where: "status == 'review'" },
      { name: "unpaid", ask: "What's unpaid?", kind: "payout", where: "not paid" },
    ],
  },
};
const inReview = { id: "in-review", of: "task", draws: "blocks", title: "In review", options: { blocks: [{ list: "all('task') where status == 'review'", as: "row" }] } };

const appOf = (more: Record<string, unknown> = {}): GraviewApp<AnySchema> => {
  const compiled = compileDocument({ ...document, ...more } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
};
const seed = {
  nodes: [
    { id: "t1", kind: "task", label: "Sweep", status: "todo" },
    { id: "t2", kind: "task", label: "Mop", status: "todo" },
    { id: "t3", kind: "task", label: "Dust", status: "review" },
    { id: "p1", kind: "payout", label: "March", paid: false },
  ],
  edges: [],
};
const OWNER: Principal = { kind: "human", id: "o", roles: ["owner"] };
const HELPER: Principal = { kind: "human", id: "h", roles: ["helper"] };

beforeAll(() => fetchDeclaredLenses());

const storeOf = (app: GraviewApp<AnySchema>) => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: structuredClone(seed) as never });
const jobsOnTheBar = (app: GraviewApp<AnySchema>, principal: Principal) =>
  barPlaces({ store: storeOf(app), principal, views: declaredViews(app), app })
    .filter((place) => place.key.startsWith("job:") || place.group === "pictures")
    .map((place) => [place.label, place.path]);

async function rendered(app: GraviewApp<AnySchema>, principal: Principal, path: string) {
  const store = storeOf(app);
  const host = window.document.createElement("div");
  window.document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store, views: declaredViews(app), principal, app }} initialPath={path} />));
  await act(async () => new Promise((done) => setTimeout(done, 20)));
  const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)];
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { host, store, all, done };
}

describe("a declared job is drawn somewhere", () => {
  it("offers each job's question from the bar while the home is the app's own, right after Home, for a seat that may see its kind", () => {
    const places = barPlaces({ store: storeOf(appOf()), principal: OWNER, views: declaredViews(appOf()), app: appOf() });
    expect(places.slice(0, 4).map((place) => [place.label, place.path])).toEqual([
      ["Home", "/"],
      ["What's waiting on me?", "/~jobs/waiting"],
      ["What's in review?", "/~jobs/in-review"],
      ["What's unpaid?", "/~jobs/unpaid"],
    ]);
    // Two of them stand on the row; the rest wait in More, so the questions never push every list off it.
    expect(places.filter((place) => place.key.startsWith("job:")).map((place) => place.primary)).toEqual([true, true, false]);
  });

  it("does not offer a job over a kind the seat may not see", () => {
    expect(jobsOnTheBar(appOf(), HELPER).map(([label]) => label)).toEqual(["What's waiting on me?", "What's in review?", "The board"]);
  });

  it("offers no job where the derived home already answers every one, nor where the bar was not handed the app", () => {
    const { views: { home: _home, ...items }, ...derived } = document;
    const app = appOf({ ...derived, views: items });
    expect(barPlaces({ store: storeOf(app), principal: OWNER, views: declaredViews(app), app }).filter((place) => place.key.startsWith("job:"))).toEqual([]);
    expect(barPlaces({ store: storeOf(appOf()), principal: OWNER, views: declaredViews(appOf()) }).filter((place) => place.key.startsWith("job:"))).toEqual([]);
  });

  it("offers a place that answers a job once, as that place, and no second entry for the job", () => {
    const app = appOf({ views: { ...document.views, items: [...document.views.items, inReview] } });
    expect(jobsOnTheBar(app, OWNER)).toEqual([
      ["What's waiting on me?", "/~jobs/waiting"],
      ["What's unpaid?", "/~jobs/unpaid"],
      ["The board", "/places/the-board"],
      ["In review", "/places/in-review"],
    ]);
  });

  it("opens the job's page from the bar: its question as the title, every record it holds, each with the job's act", async () => {
    const { host, store, all, done } = await rendered(appOf(), OWNER, "/");
    const entry = all("a").find((link) => link.getAttribute("href") === "/~jobs/waiting");
    expect(entry?.textContent).toContain("What's waiting on me?");
    await act(async () => entry!.click());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(host.querySelector("[data-graview-page-title]")?.textContent).toBe("What's waiting on me?");
    expect(all('[data-testid="job-row"]').map((row) => row.getAttribute("data-graview-record"))).toEqual(["t1", "t2"]);
    const press = all('[data-testid="job-act"]')[0]!;
    expect(press.getAttribute("aria-label")).toBe("Finish: Sweep");
    await act(async () => press.click());
    await act(async () => host.querySelector<HTMLFormElement>('[data-testid="form-finish"]')!.requestSubmit());
    expect(store.graph.getNode("t1")).toMatchObject({ status: "done" });
    expect(all('[data-testid="job-row"]').map((row) => row.getAttribute("data-graview-record"))).toEqual(["t2"]);
    await done();
  });

  it("says a job over a kind kept from the seat is not here, and lists none of its records", async () => {
    const { host, all, done } = await rendered(appOf(), HELPER, "/~jobs/unpaid");
    expect(host.querySelector("[data-graview-page-title]")?.textContent).toBe("Nothing to answer here");
    expect(all('[data-testid="job-row"]')).toEqual([]);
    await done();
  });
});
