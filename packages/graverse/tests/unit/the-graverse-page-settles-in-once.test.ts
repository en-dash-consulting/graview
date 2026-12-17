// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import type { AppAddress, AppCloud, DescribedApp, Refused, UniverseDescription } from "@graview/hub/runtime";
import { LATELY_RECORDS, LATELY_WAIT_MS, mountGraverse, type Graverse, type GraverseClient } from "../../src/index.js";

/*
 * THE GRAVERSE PAGE SETTLES IN ONCE, AND OPENS ON WHAT IS ALIVE (Graview HQ
 * feature:f-graverse-page-arrives-alive). A host that answers describe in
 * four pages, apart, still has the index drawn one time, on the whole; the
 * first view names the records changed most lately, with their app and
 * when; and an app slow to give its records neither holds the page nor
 * moves it when they come.
 */

const TODAY = "2026-12-16T12:00:00.000Z";
const PAGE = 8;
const hoursAgo = (n: number) => new Date(Date.parse(TODAY) - n * 3_600_000).toISOString();

function app(i: number): DescribedApp {
  const address = `@demos/app-${String(i).padStart(2, "0")}` as AppAddress;
  return { app: { address, name: `App ${String(i).padStart(2, "0")}`, url: `/${address}/`, space: i % 3 === 0 ? "personal" : "demos" }, state: "ready", host: { kind: "local", checkouts: [] } };
}

/** App i changed i hours ago: app 1 most lately. */
const facts = (i: number) => ({ seen: ["note"], counts: { note: 10 * i }, changed: hoursAgo(i), changedByKind: {}, unlinked: 0, store: "live" as const });

const cloudOf = (i: number): AppCloud => ({
  kinds: [{ kind: "note", count: 3, records: "/notes" }],
  points: [0, 1, 2].map((n) => ({ id: `note-${i}-${n}`, k: 0, label: `Note ${n} of app ${i}`, at: hoursAgo(i + n * 0.1), to: [] })),
  beyond: 0,
});

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** A host that answers describe in pages of `PAGE` apps' facts, each answer `apart` ms after it was asked, and each app's records after `cloudMs`. */
function host(apps: readonly DescribedApp[], { apart = 40, cloudMs = 5 }: { apart?: number; cloudMs?: number | ((i: number) => number) } = {}) {
  const asked: string[] = [];
  const describeOf = (from: number): UniverseDescription => {
    const upTo = Math.min(apps.length, from + PAGE);
    const rest = apps.slice(upTo).map((one) => one.app.address);
    return {
      apps: apps.map((one, i) => (i >= from && i < upTo ? { ...one, facts: facts(i + 1) } : one)),
      spaces: [],
      overlap: [],
      starts: [],
      noFactsYet: rest,
      slow: [],
      ...(rest.length > 0 ? { next: `from:${upTo}` } : {}),
      said: "",
    };
  };
  const refused = async (): Promise<Refused> => ({ refused: "no" });
  const client: GraverseClient = {
    async describe(options = {}) {
      asked.push(`describe${options.after ? ` ${options.after}` : ""}`);
      await wait(apart);
      return describeOf(options.after ? Number(options.after.slice(5)) : 0);
    },
    async cloud(address) {
      asked.push(`cloud ${address}`);
      const i = Number(address.slice(-2));
      await wait(typeof cloudMs === "function" ? cloudMs(i) : cloudMs);
      return cloudOf(i);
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
  return { client, asked };
}

let mounted: Graverse | null = null;
afterEach(() => {
  mounted?.destroy();
  mounted = null;
  document.body.innerHTML = "";
});

/** Mounts the page and records the index each time it changed, from the first paint until it is ready. */
async function open(client: GraverseClient): Promise<{ root: HTMLElement; drawn: string[] }> {
  const root = document.createElement("div");
  document.body.append(root);
  const drawn: string[] = [];
  const watch = new MutationObserver(() => {
    const listed = root.querySelector(".gv-listed");
    const now = [...(listed?.querySelectorAll(".gv-row.app") ?? [])].map((row) => row.textContent).join("|");
    if (now && now !== drawn.at(-1)) drawn.push(now);
  });
  watch.observe(root, { childList: true, subtree: true, characterData: true });
  mounted = mountGraverse(root, { client, space: false, manage: false, kept: false, today: TODAY });
  await mounted.ready;
  await wait(20);
  watch.disconnect();
  return { root, drawn };
}

describe("the Graverse page settles in once", () => {
  it("draws the index one time when four describe answers arrive apart", async () => {
    const apps = Array.from({ length: 30 }, (_, i) => app(i + 1));
    const { client, asked } = host(apps);
    const { root, drawn } = await open(client);
    expect(asked.filter((one) => one.startsWith("describe"))).toHaveLength(4);
    // The apps were drawn once, already whole: every one with its count, in their final order.
    expect(drawn).toHaveLength(1);
    expect(root.querySelectorAll(".gv-row.app")).toHaveLength(30);
    expect([...root.querySelectorAll(".gv-row.app .n")].every((one) => /^\d+$/.test(one.textContent ?? ""))).toBe(true);
    // Laid out once, and ready only then.
    expect(root.querySelector<HTMLElement>(".gv")!.dataset["layouts"]).toBe("1");
    expect(root.querySelector<HTMLElement>(".gv")!.dataset["graverse"]).toBe("ready");
  });

  it("says it is asking until then, and nothing else", async () => {
    const apps = Array.from({ length: 30 }, (_, i) => app(i + 1));
    const { client } = host(apps, { apart: 60 });
    const root = document.createElement("div");
    document.body.append(root);
    mounted = mountGraverse(root, { client, space: false, manage: false, kept: false, today: TODAY });
    for (let i = 0; i < 4; i++) {
      await wait(70);
      if (root.querySelector<HTMLElement>(".gv")!.dataset["graverse"] === "ready") break;
      expect(root.querySelectorAll(".gv-row")).toHaveLength(0);
      expect(root.querySelector(".gv-listed")?.textContent).toBe("Asking the hub for every app…");
    }
    await mounted.ready;
  });
});

describe("the Graverse page's first view", () => {
  it("names the records changed most lately, newest first, each with its app and when, and opens each where it is", async () => {
    const apps = Array.from({ length: 12 }, (_, i) => app(i + 1));
    const { client, asked } = host(apps);
    const { root } = await open(client);
    // The three apps changed most lately were asked for their records, and only they.
    expect(asked.filter((one) => one.startsWith("cloud")).sort()).toEqual(["cloud @demos/app-01", "cloud @demos/app-02", "cloud @demos/app-03"]);
    const lately = [...root.querySelectorAll<HTMLAnchorElement>("[data-testid=lately] a")];
    expect(lately).toHaveLength(LATELY_RECORDS);
    expect(lately.map((one) => one.querySelector(".l")?.textContent)).toEqual(["Note 0 of app 1", "Note 1 of app 1", "Note 2 of app 1", "Note 0 of app 2", "Note 1 of app 2"]);
    expect(lately[0]!.querySelector(".gv-why")?.textContent).toBe("App 01an hour ago");
    expect(lately[0]!.getAttribute("href")).toBe("/@demos/app-01/notes/note-1-0");
    // Before what the universe suggests, and before the spaces.
    const headings = [...root.querySelectorAll(".gv-listed h3")].map((one) => one.textContent);
    expect(headings[0]).toBe("Changed lately");
  });

  it("does not wait past its moment for an app slow to give its records, nor move when they come", async () => {
    const apps = Array.from({ length: 6 }, (_, i) => app(i + 1));
    // The app changed most lately is slow; the next two answer at once.
    const { client } = host(apps, { cloudMs: (i) => (i === 1 ? LATELY_WAIT_MS + 600 : 5) });
    const started = Date.now();
    const { root, drawn } = await open(client);
    expect(Date.now() - started).toBeLessThan(LATELY_WAIT_MS + 1000);
    expect(drawn).toHaveLength(1);
    const before = root.querySelector("[data-testid=lately]")?.textContent;
    expect(before).toContain("Note 0 of app 2");
    expect(before).not.toContain("of app 1");
    await wait(900);
    expect(root.querySelector("[data-testid=lately]")?.textContent).toBe(before);
  });
});
