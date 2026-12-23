// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { declaredLenses, Store, type AnySchema, type GraviewApp } from "@graview/core";
import { placesOf } from "@graview/core/seat";
import { checkApp, describeApp, compileDocument } from "@graview/core/check";
import { declaredViews, fetchDeclaredLenses } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PagesApp } from "../../src/index.js";

/**
 * A DECLARED LENS IS A PAGE (FR-79), AND THE HOME IS ARRANGED AS DECLARED
 * (FR-80) — on the routed face, from a document and nothing else.
 *
 * The document declares one lens of each type the framework ships and a
 * `pages` arrangement: three kinds in order, one hidden, a lens first. The
 * registry is `declaredViews(app)` — no view the app wrote — and the
 * places it holds, the places `placesOf` lists, `check`'s silence and
 * `describe`'s sentences all come from `declaredLenses`, one list.
 */
const hall = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/every-lens.gdd.json"), "utf8"));
const compiled = compileDocument(hall, { today: () => "2026-09-01" });
if (!compiled.ok) throw new Error("every-lens did not compile");
const app = compiled.app as GraviewApp<AnySchema>;

const seed = {
  nodes: [
    { id: "s1", kind: "shift", label: "Monday door", day: "mon", from: 540, until: 720, on: "2026-09-07" },
    { id: "s2", kind: "shift", label: "Friday bar", day: "fri", from: 1080, until: 1320, on: "2026-09-11" },
    { id: "v1", kind: "volunteer", label: "Ada" },
    { id: "seat-1", kind: "seat", label: "Front left", x: 0.2, y: 0.3 },
    { id: "r1", kind: "room", label: "The cellar" },
    { id: "m1", kind: "member", label: "Nora" },
  ],
  edges: [
    { id: "e1", kind: "covered-by", from: "s1", to: "v1" },
    { id: "e2", kind: "taken-by", from: "seat-1", to: "v1" },
  ],
};
const store = () =>
  new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: seed as never });

beforeAll(() => fetchDeclaredLenses());

async function rendered(path: string) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: store(), views: declaredViews(app), principal: { kind: "human", id: "m1", roles: ["keeper"] } }} initialPath={path} />));
  // Wait for the draw, not a fixed time: the one face loads its parts lazily, and on a loaded runner they arrive late.
  for (let waited = 0; waited < 10_000 && !host.querySelector("[data-graview-page-title]"); waited += 20) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((done) => setTimeout(done, 20));
    });
  }
  await act(async () => new Promise((done) => setTimeout(done, 20)));
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { host, done };
}

describe("a document's declared lenses, on the routed face", { timeout: 30_000 }, () => {
  it("are the registry's places — the same list placesOf, check and describe read", () => {
    const views = declaredViews(app);
    const drawn = declaredLenses(app).drawn;
    expect(views.places().map((place) => [place.kind, place.title])).toEqual(drawn.flatMap((lens) => lens.kinds.map((kind) => [kind, lens.title])));
    expect(placesOf(app).filter((place) => place.lens).map((place) => place.title).sort()).toEqual(views.places().map((place) => place.title).sort());
    expect(checkApp(app).findings.filter((finding) => /^(lens|pages)-/.test(finding.code))).toEqual([]);
    const said = describeApp(app);
    for (const place of views.places()) expect(said).toContain(`"${place.title}"`);
  });

  it("draws each lens, by its title, at its own page", async () => {
    for (const place of declaredViews(app).places()) {
      const { host, done } = await rendered(`/places/${place.as}`);
      expect(host.querySelector('[data-testid="place-lens"]'), place.title).not.toBeNull();
      expect(host.querySelector("[data-graview-page-title]")?.textContent).toContain(place.title);
      // Drawn: the lens put something of its own in the frame.
      expect(host.querySelector('[data-testid="place-lens"]')?.children.length ?? 0, place.title).toBeGreaterThan(0);
      await done();
    }
  });

  it("keeps a picture's frame for a calendar, a board and the columns, and lets a place of blocks and a coverage stand in the page", async () => {
    const framed: Record<string, { flows: boolean; height: string; overflow: string }> = {};
    const titles: Record<string, number> = {};
    const panels: Record<string, string[]> = {};
    const grounds: Record<string, string[]> = {};
    const under: Record<string, string> = {};
    for (const place of declaredViews(app).places()) {
      const { host, done } = await rendered(`/places/${place.as}`);
      const lens = host.querySelector<HTMLElement>('[data-testid="place-lens"]')!;
      framed[place.title] = { flows: lens.hasAttribute("data-flows"), height: lens.style.height, overflow: lens.style.overflow };
      // One title and one frame (feature:f-designed-apps-next-pass): the page names the place, and the lens's panel is the page here.
      titles[place.title] = [...host.querySelectorAll("h1, h2, h3, strong")].filter((element) => element.textContent?.trim() === place.title).length;
      panels[place.title] = [...lens.querySelectorAll('[data-graview-primitive="panel"]')].slice(0, 1).map((panel) => panel.getAttribute("data-graview-variant") ?? "");
      // What stands still over a coverage's grid is painted in the ground of the page it stands on, not a panel's tint behind the matrix.
      grounds[place.title] = [...new Set([...lens.querySelectorAll<HTMLElement>('[style*="sticky"]')].map((element) => element.style.background))];
      under[place.title] = lens.querySelector('[data-graview-primitive="panel"]')?.getAttribute("style") ?? "";
      await done();
    }
    for (const title of ["The month", "The floor", "By day"]) expect(framed[title], title).toEqual({ flows: false, height: "min(72vh, 760px)", overflow: "auto" });
    expect(framed["Who keeps the hall"]).toEqual({ flows: true, height: "", overflow: "" });
    // A coverage is a table, and a table scrolls with the page: no frame of its own.
    expect(framed["Who covers what"]).toEqual({ flows: false, height: "", overflow: "" });
    expect(titles["Who covers what"]).toBe(1);
    expect(panels["Who covers what"]).toEqual(["page"]);
    expect(grounds["Who covers what"]).toEqual(["var(--graview-under, var(--graview-panel))"]);
    expect(under["Who covers what"]).toContain("--graview-under: var(--graview-ground)");
  });

  it("opens on the place pages.first names, and the app's name on the bar still goes home", async () => {
    const { host, done } = await rendered("/");
    expect(host.querySelector("[data-graview-page-title]")?.textContent).toContain("The floor");
    await act(async () => (host.querySelector('[data-testid="app-home"]') as HTMLAnchorElement).click());
    expect(host.querySelector('[data-testid="standing"]')).not.toBeNull();
    await done();
  });

  it("orders the nav and the home's kinds as declared, leaves a hidden kind off the home and the nav and keeps it at its address", async () => {
    const { host, done } = await rendered("/problems");
    const nav = [...host.querySelectorAll('[data-testid="app-places"] a')].map((a) => a.textContent ?? "");
    const kinds = nav.filter((text) => /^(Volunteers|Seats|Shifts|Rooms|Members)$/.test(text));
    // The rooms `pages.hide` keeps off the places are not in the drop-down (Roadmap q-custom-views-in-nav).
    expect(kinds).toEqual(["Volunteers", "Seats", "Shifts", "Members"]);
    await act(async () => (host.querySelector('[data-testid="app-home"]') as HTMLAnchorElement).click());
    const counted = [...host.querySelectorAll('[data-testid="kinds"] li a')].map((a) => a.getAttribute("href"));
    expect(counted).toEqual(["/volunteers", "/seats", "/shifts", "/members"]);
    await done();
    const rooms = await rendered("/rooms");
    expect(rooms.host.textContent).toContain("The cellar");
    await rooms.done();
    const found = await rendered("/search?q=cellar");
    expect(found.host.textContent).toContain("The cellar");
    await found.done();
  });
});
