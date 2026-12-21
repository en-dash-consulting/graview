import { describe, expect, it } from "vitest";
import type { AppAddress, DescribedApp } from "@graview/hub/runtime";
import { framing, project, type CameraState, type Viewport } from "@graview/graverse/camera";
import { mostRecentSpace, universeLayout, type UniverseLayout } from "@graview/graverse/layout";
import { boxOf, labelsFor, NEAREST, type Label } from "../../src/labels.js";

/*
 * THE LABELS STAY CALM (Graview HQ feature:f-graverse-legible). Pointing at
 * an app names it, with its count and how lately it changed, and at most a
 * few of the apps nearest it, by name alone: never a column of cards. A
 * space chosen or come into names its apps where there is room, by name
 * alone; counts and ages are the focused app's. A space's name is placed
 * where no app's label stands, or not at all.
 */

const TODAY = "2026-11-30T12:00:00.000Z";
const BASE: CameraState = { target: { x: 0, y: 0, z: 0 }, distance: 1000, yaw: 0.32, pitch: 0.78, fov: 46 };
const DESK: Viewport = { width: 1440, height: 900, inset: { top: 60, right: 0, bottom: 40, left: 340 } };
const PHONE: Viewport = { width: 390, height: 844, inset: { top: 45, right: 0, bottom: 396, left: 0 } };

function app(address: `@${string}/${string}`, name: string, records: number, hoursAgo: number): DescribedApp {
  return {
    app: { address: address as AppAddress, name, url: `/${address}/`, space: address.slice(1).split("/")[0]! },
    state: "ready",
    host: { kind: "local", checkouts: [] },
    facts: { seen: ["note"], counts: { note: records }, changedByKind: {}, unlinked: 0, store: "live", changed: new Date(Date.parse(TODAY) - hoursAgo * 3_600_000).toISOString() },
  };
}

// The spaces Nick saw collide: long names, a dozen apps in one.
const LABS = ["Our Fair Deal", "Fair Deal", "Cohort Planner", "Mentor Match", "Venue Finder", "Wedding", "Board Minutes", "Grant Tracker", "Alumni", "Workshops", "Speakers", "Sponsors"];
const APPS = [
  ...LABS.map((name, i) => app(`@lexington-leadership-labs/${name.toLowerCase().replace(/\s+/g, "-")}`, name, 20 + i * 45, i + 1)),
  ...["Graview HQ", "Release Notes", "Design Review", "Factory Floor"].map((name, i) => app(`@graview/${name.toLowerCase().replace(/\s+/g, "-")}`, name, 300 + i * 10, 20 + i)),
  ...["Clients", "Invoices", "Hiring"].map((name, i) => app(`@en-dash/${name.toLowerCase()}`, name, 80 + i * 30, 40 + i)),
];
const layout = universeLayout({ apps: APPS, overlap: [] }, { today: TODAY });
const busy = layout.spaces.find((one) => one.space === "lexington-leadership-labs")!;
const landing = (view: Viewport) => framing(BASE, busy.at, busy.radius * 1.05, view);
const appsOf = (labels: Label[]) => labels.filter((one) => one.kind === "app");
const overlaps = (a: Label, b: Label) => {
  const [p, q] = [boxOf(a), boxOf(b)];
  return p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
};

describe("pointing at an app", () => {
  for (const [where, view] of [
    ["at a desk", DESK],
    ["on a phone", PHONE],
  ] as const) {
    it(`names it with its count and age, and at most ${NEAREST} nearest by name alone, never a column, ${where}`, () => {
      const camera = landing(view);
      for (const pointed of layout.apps.filter((one) => one.space === busy.space)) {
        const labels = appsOf(labelsFor(layout, camera, view, { selected: {}, matches: null, kinds: new Map(), today: TODAY, pointed: { space: busy.space, app: pointed.address } }));
        expect(labels.length).toBeLessThanOrEqual(1 + NEAREST);
        const it = labels.find((one) => one.app === pointed.address);
        expect(it?.sub).toMatch(/records · .*ago/);
        // The others are named alone, and each stands at its own app: never stepped down into a column.
        for (const other of labels.filter((one) => one.app !== pointed.address)) {
          expect(other.sub).toBeUndefined();
          const seen = project(camera, view, layout.apps.find((one) => one.address === other.app)!.at);
          expect(Math.abs(other.y - seen.y)).toBeLessThan(1);
        }
        for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) expect(overlaps(labels[i]!, labels[j]!)).toBe(false);
      }
    });
  }

  it("pointing at a space's ground names none of its apps", () => {
    const camera = framing(BASE, layout.center, layout.extent, DESK);
    const labels = labelsFor(layout, camera, DESK, { selected: {}, matches: null, kinds: new Map(), today: TODAY, pointed: { space: busy.space } });
    expect(appsOf(labels)).toEqual([]);
  });
});

describe("counts and ages", () => {
  it("are the focused app's alone: a space chosen or come into names its apps by name", () => {
    const camera = landing(DESK);
    const inside = appsOf(labelsFor(layout, camera, DESK, { selected: {}, matches: null, kinds: new Map(), today: TODAY }));
    expect(inside.length).toBeGreaterThan(3);
    expect(inside.every((one) => one.sub === undefined)).toBe(true);
    const chosen = appsOf(labelsFor(layout, camera, DESK, { selected: { space: busy.space }, matches: null, kinds: new Map(), today: TODAY }));
    expect(chosen.every((one) => one.sub === undefined)).toBe(true);
    const focused = busy.apps[3]!;
    const withApp = appsOf(labelsFor(layout, camera, DESK, { selected: { space: busy.space, app: focused }, matches: null, kinds: new Map(), today: TODAY }));
    expect(withApp.filter((one) => one.sub !== undefined).map((one) => one.app)).toEqual([focused]);
  });

  it("names a line's two ends by name, as it is pointed at", () => {
    const camera = landing(DESK);
    const [a, b] = [busy.apps[0]!, busy.apps[5]!];
    const labels = appsOf(labelsFor(layout, camera, DESK, { selected: {}, matches: null, kinds: new Map(), today: TODAY, ends: [a, b], pointed: { space: busy.space } }));
    expect(labels.filter((one) => one.app === a || one.app === b)).toHaveLength(2);
  });
});

describe("a space's name", () => {
  /** Every camera a person comes to: everything, each space come into, each app pointed at and chosen, at a desk and on a phone. */
  function* cameras(lay: UniverseLayout) {
    for (const view of [DESK, PHONE]) {
      const home = framing(BASE, lay.center, lay.extent, view);
      yield { view, camera: home, selected: {}, pointed: undefined };
      for (const space of lay.spaces) {
        const into = framing(BASE, space.at, space.radius * 1.05, view);
        yield { view, camera: into, selected: {}, pointed: undefined };
        yield { view, camera: into, selected: { space: space.space }, pointed: undefined };
        for (const address of space.apps) {
          yield { view, camera: into, selected: {}, pointed: { space: space.space, app: address } };
          yield { view, camera: home, selected: {}, pointed: { space: space.space, app: address } };
        }
      }
    }
  }

  it("never stands over an app's label, wherever the camera is", () => {
    let spoken = 0;
    for (const { view, camera, selected, pointed } of cameras(layout)) {
      const labels = labelsFor(layout, camera, view, { selected, matches: null, kinds: new Map(), today: TODAY, ...(pointed ? { pointed } : {}) });
      const spaces = labels.filter((one) => one.kind === "space");
      spoken += spaces.length;
      for (const space of spaces) for (const label of appsOf(labels)) expect(overlaps(space, label), `${space.text} over ${label.text}`).toBe(false);
      for (let i = 0; i < spaces.length; i++) for (let j = i + 1; j < spaces.length; j++) expect(overlaps(spaces[i]!, spaces[j]!)).toBe(false);
    }
    expect(spoken).toBeGreaterThan(20);
  });

  it("is still the one word per space at rest", () => {
    const home = framing(BASE, layout.center, layout.extent, DESK);
    const labels = labelsFor(layout, home, DESK, { selected: {}, matches: null, kinds: new Map(), today: TODAY });
    expect(labels.map((one) => one.kind)).toEqual(["space", "space", "space"]);
    expect(mostRecentSpace(layout)?.space).toBe(busy.space);
  });
});

/** An app's point on the screen, as the drawing lights it: a reason's label must leave it seen. */
const POINT = 9;
const covers = (label: Label, point: { readonly x: number; readonly y: number }) => {
  const box = boxOf(label);
  return box.left < point.x + POINT && point.x - POINT < box.right && box.top < point.y + POINT && point.y - POINT < box.bottom;
};

describe("a line's reason", () => {
  const camera = landing(DESK);
  const seen = (address: AppAddress) => project(camera, DESK, layout.apps.find((one) => one.address === address)!.at);
  const [a, b, c] = layout.apps.filter((one) => one.space === busy.space).map((one) => one.address);
  // Its middle lands on a third app's point, where the drawing would have hidden it.
  const middle = seen(c!);
  // The line runs on from there, down and to the left, across the space.
  const along = Array.from({ length: 9 }, (_, i) => ({ x: middle.x - 40 * i, y: middle.y + 18 * i }));
  const state = (lines: NonNullable<Parameters<typeof labelsFor>[3]["lines"]>) => ({ selected: { app: a! }, matches: null, kinds: new Map(), today: TODAY, ends: [a!, b!], lines });

  it("never covers an app's point, an app's label or a space's name: it moves along its line to where it is clear", () => {
    const labels = labelsFor(layout, camera, DESK, state([{ key: "a b", text: "nearly the same records", space: busy.space, x: middle.x, y: middle.y, asked: true, along }]));
    const why = labels.find((one) => one.kind === "line");
    expect(why).toBeDefined();
    for (const app of layout.apps) {
      const at = project(camera, DESK, app.at);
      if (at.depth > 0) expect(covers(why!, at), app.name).toBe(false);
    }
    for (const other of labels.filter((one) => one.kind === "app" || one.kind === "space")) expect(overlaps(why!, other), other.text).toBe(false);
  });

  it("is said only when its line is pointed at, where no clear place along it exists", () => {
    const labels = labelsFor(layout, camera, DESK, state([{ key: "a b", text: "nearly the same records", space: busy.space, x: middle.x, y: middle.y, asked: true, along: [middle] }]));
    expect(labels.filter((one) => one.kind === "line")).toEqual([]);
  });
});

describe("the kinds inside an app", () => {
  it("never stand over one another or over an app's label", () => {
    const app = layout.apps.find((one) => one.space === busy.space)!;
    const camera = { ...framing(BASE, app.at, app.radius * 2, DESK) };
    // Six kinds crowded at nearly one place, as a small cloud's are.
    const kinds = Array.from({ length: 6 }, (_, i) => ({ kind: `k${i}`, plural: `kind number ${i}s`, count: 10 + i, at: { x: (i - 2.5) * app.radius * 0.12, y: 0, z: (i % 2) * app.radius * 0.1 }, spread: app.radius * 0.1 }));
    const labels = labelsFor(layout, camera, DESK, { selected: { app: app.address }, matches: null, kinds: new Map([[app.address, kinds as never]]), today: TODAY });
    const shown = labels.filter((one) => one.kind === "kind");
    expect(shown.length).toBeGreaterThan(0);
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) expect(overlaps(shown[i]!, shown[j]!), `${shown[i]!.text} / ${shown[j]!.text}`).toBe(false);
    for (const kind of shown) for (const name of appsOf(labels)) expect(overlaps(kind, name), `${kind.text} / ${name.text}`).toBe(false);
  });
});
