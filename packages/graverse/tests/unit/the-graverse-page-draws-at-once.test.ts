// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AppAddress, DescribedApp, Refused, UniverseDescription } from "@graview/hub/runtime";
import { mountGraverse, REMEMBERED_KEY, type Graverse, type GraverseClient, type GraverseOptions } from "../../src/index.js";

/*
 * THE GRAVERSE DRAWS AT ONCE, THEN FILLS IN (Graview HQ
 * feature:f-graverse-legible). The page draws every space and app from the
 * first describe answer, and the counts, recency and what changed lately
 * come into the drawn page as they arrive, no row moving under the reader.
 * The universe it last drew is kept in this browser for the seat the host
 * names, drawn first on the next visit, then reconciled with the hub's.
 */

const TODAY = "2026-12-16T12:00:00.000Z";
const PAGE = 4;
const hoursAgo = (n: number) => new Date(Date.parse(TODAY) - n * 3_600_000).toISOString();

function app(i: number): DescribedApp {
  const address = `@demos/app-${String(i).padStart(2, "0")}` as AppAddress;
  return { app: { address, name: `App ${String(i).padStart(2, "0")}`, url: `/${address}/`, space: i % 3 === 0 ? "personal" : "demos" }, state: "ready", changed: hoursAgo(i), host: { kind: "local", checkouts: [] } };
}
const facts = (i: number) => ({ seen: ["note"], counts: { note: 10 * i }, changed: hoursAgo(i), changedByKind: {}, unlinked: 0, store: "live" as const });
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A host that answers describe in pages of `PAGE` apps' facts, each `apart` ms after it was asked; `gate` holds every answer after the first until it is opened. */
function host(apps: readonly DescribedApp[], { apart = 30, refuseLater = false, failLater = false }: { apart?: number; refuseLater?: boolean; failLater?: boolean } = {}) {
  let open!: () => void;
  const gate = new Promise<void>((done) => (open = done));
  const asked: string[] = [];
  let refuse = false;
  const describeOf = (from: number): UniverseDescription => {
    const upTo = Math.min(apps.length, from + PAGE);
    const rest = apps.slice(upTo).map((one) => one.app.address);
    return { apps: apps.map((one, i) => (i >= from && i < upTo ? { ...one, facts: facts(i + 1) } : one)), spaces: [], overlap: [], starts: [], noFactsYet: rest, slow: [], ...(rest.length > 0 ? { next: `from:${upTo}` } : {}), said: "" };
  };
  const refused = async (): Promise<Refused> => ({ refused: "no" });
  const client: GraverseClient = {
    async describe(options = {}) {
      asked.push(`describe${options.after ? ` ${options.after}` : ""}`);
      if (refuse) return { refused: "You are signed out." };
      await wait(apart);
      if (options.after) await gate;
      if (refuseLater && options.after) return { refused: "You are signed out." };
      // As the hub's own client says a hub restarting: a refusal that may pass.
      if (failLater && options.after) return { refused: "The hub answered 503.", passing: true } as Refused;
      return describeOf(options.after ? Number(options.after.slice(5)) : 0);
    },
    async cloud() {
      await gate;
      return { kinds: [{ kind: "note", count: 1, records: "/notes" }], points: [{ id: "n", k: 0, label: "A note", at: hoursAgo(1), to: [] }], beyond: 0 };
    },
    async *find() {},
    apps: refused,
    look: refused,
    add: async () => ({ ok: false, said: "no" }),
    remove: async () => ({ ok: false, said: "no" }),
    use: async () => ({ ok: false, said: "no" }),
    async *scan() {},
    graverse: refused,
  };
  return { client, asked, open: () => open(), refuseNext: () => (refuse = true) };
}

let mounted: Graverse | null = null;
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  mounted?.destroy();
  mounted = null;
  document.body.innerHTML = "";
});

function mount(client: GraverseClient, options: GraverseOptions = {}) {
  const root = document.createElement("div");
  document.body.append(root);
  mounted = mountGraverse(root, { client, space: false, kept: false, today: TODAY, ...options });
  const shell = () => root.querySelector<HTMLElement>(".gv")!;
  const rows = () => [...root.querySelectorAll(".gv-row.app")].map((row) => row.querySelector(".t")?.textContent);
  const counts = () => [...root.querySelectorAll(".gv-row.app .n")].map((one) => one.textContent);
  return { root, shell, rows, counts };
}
const until = async (holds: () => boolean, most = 2000) => {
  for (let waited = 0; !holds(); waited += 10) {
    if (waited > most) throw new Error("never held");
    await wait(10);
  }
};

describe("the Graverse page draws at once", () => {
  it("draws every app from the first answer, before the counts of the rest have come", async () => {
    const apps = Array.from({ length: 12 }, (_, i) => app(i + 1));
    const { client, asked, open } = host(apps);
    const page = mount(client, { manage: false });
    await mounted!.ready;
    // Ready on the first answer alone: the rest are held at the gate.
    expect(asked).toEqual(["describe", "describe from:4"]);
    expect(page.shell().dataset["graverse"]).toBe("ready");
    expect(page.rows()).toHaveLength(12);
    expect(page.counts().filter((one) => /^\d+$/.test(one ?? ""))).toHaveLength(PAGE);
    const order = page.rows();
    open();
    await until(() => page.shell().dataset["described"] === "whole");
    // Every count came in, and no row moved to make room for one.
    expect(page.counts().every((one) => /^\d+$/.test(one ?? ""))).toBe(true);
    expect(page.rows()).toEqual(order);
  });

  it("says it is asking only until the first answer", async () => {
    const { client } = host([app(1), app(2)], { apart: 60 });
    const page = mount(client, { manage: false });
    expect(page.root.querySelector(".gv-listed")?.textContent).toBe("Asking the hub for every app…");
    await mounted!.ready;
    expect(page.rows()).toHaveLength(2);
  });
});

describe("the universe kept in this browser", () => {
  it("is drawn first on the next visit, then reconciled: an app gone is taken away, a new one added", async () => {
    const first = host(Array.from({ length: 6 }, (_, i) => app(i + 1)));
    first.open();
    const one = mount(first.client, { remember: "hub" });
    await until(() => one.shell().dataset["described"] === "whole");
    expect(window.localStorage.getItem(`${REMEMBERED_KEY}:hub`)).toContain("App 06");
    mounted!.destroy();
    document.body.innerHTML = "";

    // The next visit: app 6 is gone and app 7 is new, and the hub is slow to say so.
    const next = host([...Array.from({ length: 5 }, (_, i) => app(i + 1)), app(7)], { apart: 200 });
    next.open();
    const two = mount(next.client, { remember: "hub" });
    await until(() => two.rows().length > 0, 150);
    // Drawn from what was kept, every count with it, before the hub answered.
    expect(two.shell().dataset["drawnFrom"]).toBe("kept");
    expect(two.rows()).toContain("App 06");
    expect(two.counts().every((count) => /^\d+$/.test(count ?? ""))).toBe(true);
    await until(() => two.shell().dataset["described"] === "whole");
    expect(two.rows()).not.toContain("App 06");
    expect(two.rows()).toContain("App 07");
  });

  it("is forgotten when the host refuses the seat, and nothing it held is shown", async () => {
    const first = host([app(1), app(2)]);
    first.open();
    const one = mount(first.client, { remember: "hub" });
    await until(() => one.shell().dataset["described"] === "whole");
    mounted!.destroy();
    document.body.innerHTML = "";
    const next = host([app(1), app(2)]);
    next.refuseNext();
    const two = mount(next.client, { remember: "hub" });
    await until(() => two.shell().dataset["graverse"] === "refused");
    expect(two.rows()).toEqual([]);
    expect(window.localStorage.getItem(`${REMEMBERED_KEY}:hub`)).toBeNull();
  });

  it("is kept for a host's page only under the seat it names, and never by a host that names none", async () => {
    const a = host([app(1)]);
    a.open();
    const one = mount(a.client, { manage: false });
    await until(() => one.shell().dataset["described"] === "whole");
    expect(Object.keys(window.localStorage).filter((key) => key.startsWith(REMEMBERED_KEY))).toEqual([]);
    mounted!.destroy();
    const b = host([app(1)]);
    b.open();
    const two = mount(b.client, { manage: false, remember: "seat-1" });
    await until(() => two.shell().dataset["described"] === "whole");
    expect(Object.keys(window.localStorage)).toContain(`${REMEMBERED_KEY}:seat-1`);
    // Another seat in the same browser is drawn nothing of it.
    mounted!.destroy();
    const c = host([app(2)], { apart: 200 });
    c.open();
    const three = mount(c.client, { manage: false, remember: "seat-2" });
    await wait(60);
    expect(three.rows()).toEqual([]);
  });

  it("is kept by a host's page that hands its own client and names no seat, even one that manages apps: nothing", async () => {
    const a = host([app(1), app(2)]);
    a.open();
    const one = mount(a.client);
    await until(() => one.shell().dataset["described"] === "whole");
    await wait(30);
    expect(Object.keys(window.localStorage).filter((key) => key.startsWith(REMEMBERED_KEY))).toEqual([]);
  });

  it("keeps only what this visit's answers said: counts kept from before and not said again are not kept again", async () => {
    const apps = Array.from({ length: 8 }, (_, i) => app(i + 1));
    const first = host(apps);
    first.open();
    const one = mount(first.client, { remember: "hub" });
    await until(() => one.shell().dataset["described"] === "whole");
    mounted!.destroy();
    document.body.innerHTML = "";
    // The next visit follows no further than the first answer: its rows still show what was kept...
    const next = host(apps);
    const two = mount(next.client, { remember: "hub", describeCalls: 0 });
    await until(() => two.shell().dataset["drawnFrom"] === "kept" && next.asked.length > 0);
    await mounted!.ready;
    await wait(60);
    expect(two.counts().every((count) => /^\d+$/.test(count ?? ""))).toBe(true);
    // ...but what is kept again holds the facts this visit was told, and no others.
    const kept = JSON.parse(window.localStorage.getItem(`${REMEMBERED_KEY}:hub`) ?? "{}") as { description: UniverseDescription };
    expect(kept.description.apps.filter((one) => one.facts).map((one) => one.app.name)).toEqual(apps.slice(0, PAGE).map((one) => one.app.name));
  });

  it("is forgotten when the host refuses a later page of the answer, and nothing is shown or kept", async () => {
    const apps = Array.from({ length: 8 }, (_, i) => app(i + 1));
    const first = host(apps);
    first.open();
    const one = mount(first.client, { remember: "hub" });
    await until(() => one.shell().dataset["described"] === "whole");
    mounted!.destroy();
    document.body.innerHTML = "";
    const next = host(apps, { refuseLater: true });
    next.open();
    const two = mount(next.client, { remember: "hub" });
    await until(() => two.shell().dataset["graverse"] === "refused");
    await wait(30);
    expect(two.rows()).toEqual([]);
    expect(window.localStorage.getItem(`${REMEMBERED_KEY}:hub`)).toBeNull();
  });

  it("stays drawn and kept through a hub that fails a later page, as one restarting does", async () => {
    const apps = Array.from({ length: 8 }, (_, i) => app(i + 1));
    const first = host(apps);
    first.open();
    const one = mount(first.client, { remember: "hub" });
    await until(() => one.shell().dataset["described"] === "whole");
    mounted!.destroy();
    document.body.innerHTML = "";
    const next = host(apps, { failLater: true });
    next.open();
    const two = mount(next.client, { remember: "hub" });
    await until(() => next.asked.length >= 2);
    await wait(80);
    expect(two.shell().dataset["graverse"]).toBe("ready");
    expect(two.rows()).toHaveLength(8);
    expect(window.localStorage.getItem(`${REMEMBERED_KEY}:hub`)).toContain("App 08");
  });

  it("carries a kept app's facts only of kinds the seat still sees, its age from those alone", async () => {
    const shaped = (i: number, kinds: string[]): DescribedApp => ({ ...app(i), shape: { description: "", kinds: kinds.map((kind) => ({ kind, noun: kind, plural: `${kind}s`, dates: [], fields: [], relations: [], supplied: false })), acts: [], reachesOut: [], places: [], rooms: false, workflows: [] } as unknown as DescribedApp["shape"] });
    window.localStorage.setItem(
      `${REMEMBERED_KEY}:hub`,
      JSON.stringify({
        v: 1,
        at: TODAY,
        description: {
          apps: [{ ...shaped(1, ["note", "secret"]), facts: { seen: ["note", "secret"], counts: { note: 3, secret: 9 }, changed: hoursAgo(0.1), changedByKind: { note: hoursAgo(30), secret: hoursAgo(0.1) }, unlinked: 0, store: "live" } }],
          overlap: [],
          starts: [],
        },
      }),
    );
    // The host now shows the seat notes alone, and has not counted them yet.
    const { client } = host([]);
    const uncounted: GraverseClient = { ...client, describe: async () => ({ apps: [shaped(1, ["note"])], spaces: [], overlap: [], starts: [], noFactsYet: [app(1).app.address], slow: [], said: "" }) };
    const two = mount(uncounted, { remember: "hub" });
    await mounted!.ready;
    (two.root.querySelector("[data-key='app:@demos/app-01']") as HTMLElement).click();
    const detail = two.root.querySelector(".gv-detail")?.textContent ?? "";
    expect(detail).toContain("notes");
    expect(detail).not.toContain("secret");
    // Its age is its notes' alone: thirty hours, not the hidden kind's six minutes.
    expect(detail).not.toMatch(/minutes? ago|just now/);
  });

  it("shows nothing it had chosen once the host refuses the seat, and says no more is being counted", async () => {
    const apps = Array.from({ length: 8 }, (_, i) => app(i + 1));
    const first = host(apps, { refuseLater: true });
    const one = mount(first.client, { remember: "hub" });
    await mounted!.ready;
    (one.root.querySelector("[data-key='app:@demos/app-01']") as HTMLElement).click();
    expect(one.root.querySelector(".gv-detail:not([hidden]) h2")?.textContent).toBe("App 01");
    first.open();
    await until(() => one.shell().dataset["graverse"] === "refused");
    expect(one.root.querySelector(".gv-detail:not([hidden]) h2")).toBeNull();
    expect(one.root.querySelector(".gv-crumbs")?.textContent ?? "").not.toContain("App 01");
  });

  it("is not left counting when a host's describe throws", async () => {
    const { client } = host([app(1)]);
    const throwing: GraverseClient = { ...client, describe: async () => Promise.reject(new Error("down")) };
    const page = mount(throwing, { manage: false });
    await mounted!.ready.catch(() => {});
    expect(page.root.querySelector("[data-testid=count-the-rest]")?.textContent ?? "").not.toBe("Counting…");
  });

  it("keeps no record of any app, only the apps, their counts and what they share", async () => {
    const first = host([app(1), app(2)]);
    first.open();
    const one = mount(first.client, { remember: "hub" });
    await until(() => one.shell().dataset["described"] === "whole");
    await wait(50);
    expect(window.localStorage.getItem(`${REMEMBERED_KEY}:hub`)).not.toContain("A note");
  });
});
