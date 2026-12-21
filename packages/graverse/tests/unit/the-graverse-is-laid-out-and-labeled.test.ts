import { describe, expect, it } from "vitest";
import type { DescribedApp, UniverseDescription } from "@graview/hub/runtime";
import { framing, positionOf, project, type CameraState } from "@graview/graverse/camera";
import { between, brightnessOf, DIMMEST, kindPlaces, mostRecentSpace, recordPlaces, samePlaces, universeLayout } from "@graview/graverse/layout";
import { insideOf, labelsFor } from "../../src/labels.js";

/*
 * WHERE THINGS STAND AND WHICH WORDS SHOW (Graview HQ feature:f-graverse-page):
 * the layout is a pure function of the description, the same whatever order
 * it lists apps in; an app's kinds stand where its city map puts them; and
 * the labels are quiet at rest and unmistakable while a search is on.
 */

const TODAY = "2026-11-30T12:00:00.000Z";

function app(address: `@${string}/${string}`, counts: Record<string, number>, changed?: string, kinds: { kind: string; relations?: { name: string; to: string[]; many: boolean }[] }[] = []): DescribedApp {
  const [space, name] = address.slice(1).split("/") as [string, string];
  return {
    app: { address, name: name[0]!.toUpperCase() + name.slice(1), url: `/${address}/`, space },
    state: "ready",
    host: { kind: "local", checkouts: [] },
    facts: { seen: Object.keys(counts), counts, changedByKind: {}, unlinked: 0, store: "live", ...(changed ? { changed } : {}) },
    ...(kinds.length
      ? {
          shape: {
            kinds: kinds.map((one) => ({ kind: one.kind, noun: one.kind, plural: `${one.kind}s`, dates: [], fields: [], relations: one.relations ?? [], supplied: false })),
          } as unknown as DescribedApp["shape"],
        }
      : {}),
  };
}

const APPS: DescribedApp[] = [
  app("@club/roster", { player: 28, team: 4 }, "2026-11-29T10:00:00.000Z"),
  app("@club/fixtures", { match: 14, ground: 4 }, "2026-10-01T10:00:00.000Z"),
  app("@home/kitchen", { meal: 16, recipe: 10, ingredient: 16 }),
  app("@work/crm", { person: 400, deal: 120 }, "2026-11-30T09:00:00.000Z"),
];
const DESCRIPTION: Pick<UniverseDescription, "apps" | "overlap"> = { apps: APPS, overlap: [] };

describe("the universe's layout", () => {
  it("is the same whatever order the description lists its apps in", () => {
    const one = universeLayout(DESCRIPTION, { today: TODAY });
    const other = universeLayout({ apps: [...APPS].reverse(), overlap: [] }, { today: TODAY });
    expect(other).toEqual(one);
  });

  it("packs a space's apps on its ground without one standing on another", () => {
    const layout = universeLayout(DESCRIPTION, { today: TODAY });
    for (let i = 0; i < layout.apps.length; i++) {
      for (let j = i + 1; j < layout.apps.length; j++) {
        const a = layout.apps[i]!;
        const b = layout.apps[j]!;
        expect(Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z)).toBeGreaterThanOrEqual(a.radius + b.radius);
      }
    }
    for (const placed of layout.apps) {
      const space = layout.spaces.find((one) => one.space === placed.space)!;
      expect(Math.hypot(placed.at.x - space.at.x, placed.at.z - space.at.z) + placed.radius).toBeLessThanOrEqual(space.radius);
      expect(placed.at.y).toBe(0);
    }
  });

  it("sizes an app by the cube root of its records and lights it by how lately it changed", () => {
    const layout = universeLayout(DESCRIPTION, { today: TODAY });
    const crm = layout.apps.find((one) => one.address === "@work/crm")!;
    const roster = layout.apps.find((one) => one.address === "@club/roster")!;
    expect(crm.radius / roster.radius).toBeLessThan(2.5);
    expect(crm.brightness).toBeGreaterThan(roster.brightness);
    expect(layout.apps.find((one) => one.address === "@home/kitchen")!.brightness).toBe(DIMMEST);
    expect(brightnessOf("2024-01-01T00:00:00.000Z", TODAY)).toBe(DIMMEST);
  });

  it("stands an app's kinds where its city map puts them: kinds that share an edge side by side, a kind tied to nothing apart", () => {
    const kitchen = app("@home/kitchen", { meal: 16, recipe: 10, ingredient: 16, note: 3 }, undefined, [
      { kind: "meal", relations: [{ name: "cooks", to: ["recipe"], many: false }] },
      { kind: "recipe", relations: [{ name: "uses", to: ["ingredient"], many: true }] },
      { kind: "ingredient" },
      { kind: "note" },
    ]);
    const cloud = { kinds: ["meal", "recipe", "ingredient", "note"].map((kind) => ({ kind, count: 5, records: `/${kind}s`, path: `/${kind}s` })) };
    const places = kindPlaces(kitchen, cloud, 100);
    const at = Object.fromEntries(places.map((one) => [one.kind, one.at]));
    const apart = (a: string, b: string) => Math.hypot(at[a]!.x - at[b]!.x, at[a]!.z - at[b]!.z);
    expect(apart("meal", "recipe")).toBeLessThan(apart("meal", "ingredient"));
    expect(apart("recipe", "ingredient")).toBeLessThan(apart("meal", "ingredient"));
    for (const place of places) expect(Math.hypot(place.at.x, place.at.z)).toBeLessThanOrEqual(100);
    // The same records land in the same places however many come with them.
    const few = recordPlaces("@home/kitchen", { kinds: cloud.kinds, points: [{ id: "meal:1", k: 0, label: "Sunday", to: [] }], beyond: 0 }, places);
    const many = recordPlaces("@home/kitchen", { kinds: cloud.kinds, points: [{ id: "recipe:2", k: 1, label: "Soup", to: [] }, { id: "meal:1", k: 0, label: "Sunday", to: [] }], beyond: 0 }, places);
    expect(many[1]).toEqual(few[0]);
  });
});

describe("one layout becoming another (Graview HQ feature:f-graverse-legible)", () => {
  it("slides what stands in both from where it stood, stands a new app at its place, and ends where the next one is", () => {
    const counted = universeLayout(DESCRIPTION, { today: TODAY });
    const fewer = universeLayout({ apps: APPS.slice(0, 3).map((one) => ({ ...one, facts: undefined })), overlap: [] }, { today: TODAY });
    const half = between(fewer, counted, 0.5);
    const roster = (lay: typeof counted) => lay.apps.find((one) => one.address === "@club/roster")!;
    expect(roster(half).at.x).toBeCloseTo((roster(fewer).at.x + roster(counted).at.x) / 2, 6);
    expect(roster(half).radius).toBeCloseTo((roster(fewer).radius + roster(counted).radius) / 2, 6);
    // The CRM was not in what was drawn first: it stands where it goes.
    expect(half.apps.find((one) => one.address === "@work/crm")).toEqual(counted.apps.find((one) => one.address === "@work/crm"));
    expect(between(fewer, counted, 1)).toBe(counted);
    expect(samePlaces(counted, universeLayout(DESCRIPTION, { today: TODAY }))).toBe(true);
    expect(samePlaces(fewer, counted)).toBe(false);
  });
});

describe("the labels", () => {
  const VIEW = { width: 1440, height: 900 };
  const layout = universeLayout(DESCRIPTION, { today: TODAY });
  const home: CameraState = framing({ target: layout.center, distance: 1000, yaw: 0.32, pitch: 0.78, fov: 46 }, layout.center, layout.extent, VIEW);

  it("at rest only one label per space shows", () => {
    const labels = labelsFor(layout, home, VIEW, { selected: {}, matches: null, kinds: new Map() });
    expect(labels.every((one) => one.kind === "space")).toBe(true);
    expect(labels.map((one) => one.space).sort()).toEqual(["club", "home", "work"]);
  });

  it("while a search is on, every app with matches is labeled with its count at any distance", () => {
    const matches = new Map([
      ["@club/roster", 4],
      ["@home/kitchen", 1],
    ] as const);
    for (const distance of [home.distance, home.distance * 2.4, home.distance * 0.6]) {
      const camera = { ...home, distance };
      const labels = labelsFor(layout, camera, VIEW, { selected: {}, matches, kinds: new Map() });
      expect(labels.filter((one) => one.kind === "space")).toEqual([]);
      for (const [address, count] of matches) expect(labels.find((one) => one.app === address)).toEqual(expect.objectContaining({ kind: "app", sub: `${count} found`, found: true }));
      expect(labels.some((one) => one.app === "@work/crm" || one.app === "@club/fixtures")).toBe(false);
      // Two names never cover each other.
      const apps = labels.filter((one) => one.kind === "app");
      for (let i = 0; i < apps.length; i++) for (let j = i + 1; j < apps.length; j++) expect(Math.abs(apps[i]!.y - apps[j]!.y) >= 30 || Math.abs(apps[i]!.x - apps[j]!.x) > 60).toBe(true);
    }
  });

  it("names an app, then its kinds, as the camera comes near", () => {
    const roster = layout.apps.find((one) => one.address === "@club/roster")!;
    const near = { ...home, target: roster.at, distance: roster.radius * 2 };
    const kinds = new Map([["@club/roster" as const, kindPlaces(APPS[0]!, { kinds: [{ kind: "player", count: 28, records: "/players", path: "/players" }, { kind: "team", count: 4, records: "/teams", path: "/teams" }] }, roster.radius)]]);
    const labels = labelsFor(layout, near, VIEW, { selected: {}, matches: null, kinds });
    expect(labels.some((one) => one.kind === "app" && one.app === "@club/roster")).toBe(true);
    expect(labels.filter((one) => one.kind === "kind").map((one) => one.text).sort()).toEqual(["player", "team"]);
    expect(positionOf(near).y).toBeGreaterThan(0);
  });

  it("names every app by its folder when a person chose to see apps by folder, and by its own name otherwise", () => {
    const matches = new Map([
      ["@club/roster", 4],
      ["@home/kitchen", 1],
    ] as const);
    const byName = labelsFor(layout, home, VIEW, { selected: {}, matches, kinds: new Map() });
    const names = new Map([
      ["@club/roster" as const, "club-roster-site"],
      ["@home/kitchen" as const, "kitchen-graview"],
    ]);
    const byFolder = labelsFor(layout, home, VIEW, { selected: {}, matches, kinds: new Map(), names });
    for (const [address, folder] of names) {
      expect(byFolder.find((one) => one.app === address)?.text).toBe(folder);
      expect(byName.find((one) => one.app === address)?.text).toBe(layout.apps.find((one) => one.address === address)!.name);
    }
    // Only the words change: where each label stands, and what choosing it chooses, are the same.
    expect(byFolder.map(({ text: _text, ...rest }) => rest)).toEqual(byName.map(({ text: _text, ...rest }) => rest));
  });
});

describe("the first view", () => {
  const VIEW = { width: 1440, height: 900, inset: { top: 60, right: 0, bottom: 40, left: 340 } };
  const BASE: CameraState = { target: { x: 0, y: 0, z: 0 }, distance: 1000, yaw: 0.32, pitch: 0.78, fov: 46 };

  it("opens on the space changed most lately, the one the index lists first", () => {
    const layout = universeLayout(DESCRIPTION, { today: TODAY });
    expect(mostRecentSpace(layout)?.space).toBe("work");
    // A tie goes by name, as the index sorts spaces.
    const tied = universeLayout({ apps: [app("@b/one", { x: 3 }, TODAY), app("@a/two", { x: 3 }, TODAY)], overlap: [] }, { today: TODAY });
    expect(mostRecentSpace(tied)?.space).toBe("a");
  });

  it("comes into that space and names its apps by name alone, where from everything it names only the spaces", () => {
    // A space of a dozen apps, as a demo workspace is, and a quieter one beside it.
    const busy = Array.from({ length: 12 }, (_, i) => app(`@demos/app-${String(i).padStart(2, "0")}`, { note: 40 + i * 70 }, new Date(Date.parse(TODAY) - (i + 1) * 3_600_000).toISOString()));
    const quiet = [app("@personal/budget", { line: 300 }, "2026-10-01T10:00:00.000Z"), app("@personal/garden", { plant: 90 }, "2026-09-01T10:00:00.000Z")];
    const layout = universeLayout({ apps: [...busy, ...quiet], overlap: [] }, { today: TODAY });
    const space = mostRecentSpace(layout)!;
    expect(space.space).toBe("demos");
    const landing = framing(BASE, space.at, space.radius * 1.05, VIEW);
    const home = framing(BASE, layout.center, layout.extent, VIEW);
    expect(insideOf(layout, landing, VIEW)?.space).toBe("demos");
    expect(insideOf(layout, home, VIEW)).toBeUndefined();

    const atHome = labelsFor(layout, home, VIEW, { selected: {}, matches: null, kinds: new Map(), today: TODAY });
    expect(atHome.every((one) => one.kind === "space")).toBe(true);

    const first = labelsFor(layout, landing, VIEW, { selected: {}, matches: null, kinds: new Map(), today: TODAY });
    const named = first.filter((one) => one.kind === "app");
    // Most of the space's apps are named, the one changed last among them, and none of the other space's.
    expect(named.length).toBeGreaterThanOrEqual(8);
    expect(named.every((one) => one.space === "demos")).toBe(true);
    // By name alone: counts and ages are the focused app's (Graview HQ feature:f-graverse-legible).
    expect(named.find((one) => one.app === "@demos/app-00")).toEqual(expect.objectContaining({ text: "App-00" }));
    expect(named.every((one) => one.sub === undefined)).toBe(true);
    // Each name stands at its own app, beside it, whole inside what the panels leave, and no name covers another.
    const width = (one: { text: string; sub?: string }) => Math.max(one.text.length, one.sub?.length ?? 0) * 7 + 18;
    const span = (one: (typeof named)[number]) => (one.side === "left" ? [one.x - 8 - width(one), one.x] : [one.x, one.x + 8 + width(one)]) as [number, number];
    for (const label of named) {
      const placed = layout.apps.find((one) => one.address === label.app)!;
      const seen = project(landing, VIEW, placed.at);
      expect(Math.abs(label.x - seen.x) + Math.abs(label.y - seen.y)).toBeLessThan(1);
      expect(span(label)[0]).toBeGreaterThanOrEqual(VIEW.inset.left);
      expect(span(label)[1]).toBeLessThanOrEqual(VIEW.width - VIEW.inset.right);
    }
    for (let i = 0; i < named.length; i++)
      for (let j = i + 1; j < named.length; j++) {
        const [a, b] = [span(named[i]!), span(named[j]!)];
        expect(a[0] < b[1] && b[0] < a[1] && Math.abs(named[i]!.y - named[j]!.y) < 30).toBe(false);
      }
    // The space's own label is there still, once.
    expect(first.filter((one) => one.kind === "space" && one.space === "demos")).toHaveLength(1);
  });

  it("names an app once it is pointed at, with its count and age, and the names around it give way", () => {
    const busy = Array.from({ length: 12 }, (_, i) => app(`@demos/app-${String(i).padStart(2, "0")}`, { note: 40 + i * 70 }, new Date(Date.parse(TODAY) - (i + 1) * 3_600_000).toISOString()));
    const layout = universeLayout({ apps: busy, overlap: [] }, { today: TODAY });
    const space = mostRecentSpace(layout)!;
    const landing = framing(BASE, space.at, space.radius * 1.05, VIEW);
    const width = (one: { text: string; sub?: string }) => Math.max(one.text.length, one.sub?.length ?? 0) * 7 + 18;
    const span = (one: { x: number; side?: "left"; text: string; sub?: string }) => (one.side === "left" ? [one.x - 8 - width(one), one.x] : [one.x, one.x + 8 + width(one)]) as [number, number];
    for (const pointed of layout.apps) {
      const labels = labelsFor(layout, landing, VIEW, { selected: {}, matches: null, kinds: new Map(), today: TODAY, pointed: { app: pointed.address } }).filter((one) => one.kind === "app");
      expect(labels.filter((one) => one.app === pointed.address)).toEqual([expect.objectContaining({ sub: expect.stringMatching(/records · /) })]);
      // The names around it gave way: none covers another.
      for (let i = 0; i < labels.length; i++)
        for (let j = i + 1; j < labels.length; j++) {
          const [a, b] = [span(labels[i]!), span(labels[j]!)];
          expect(a[0] < b[1] && b[0] < a[1] && Math.abs(labels[i]!.y - labels[j]!.y) < 24).toBe(false);
        }
    }
  });

  it("on a phone's narrow strip, names the app changed most lately whole, beside it", () => {
    const PHONE = { width: 390, height: 844, inset: { top: 45, right: 0, bottom: 396, left: 0 } };
    const layout = universeLayout({ apps: [app("@home/kitchen", { meal: 16, recipe: 10, ingredient: 16 }, "2026-11-30T11:59:00.000Z"), app("@club/roster", { player: 28 }, "2026-10-01T10:00:00.000Z")], overlap: [] }, { today: TODAY });
    const space = mostRecentSpace(layout)!;
    const landing = framing(BASE, space.at, space.radius * 1.05, PHONE);
    const labels = labelsFor(layout, landing, PHONE, { selected: {}, matches: null, kinds: new Map(), today: TODAY });
    const kitchen = labels.find((one) => one.app === "@home/kitchen");
    expect(kitchen).toEqual(expect.objectContaining({ text: "Kitchen" }));
    expect(kitchen?.sub).toBeUndefined();
  });
});
