// @vitest-environment jsdom
import { createSchema, defineNode, imageField, Store, z, type AnySchema, type Principal } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createGuestPictures, IN_SIGHT_AREA, PICTURES_SETTLE_MS, standInPictures, type GuestPictures } from "../../src/host/pictures.js";
import { VIEW_PROBLEM_CODES } from "../../src/host/problems.js";
import type { GuestProps } from "../../src/protocol.js";

/*
 * A VIEW OVER ITS PICTURES BUDGET IS A FINDING NAMING WHAT IT LEFT OUT
 * (Graview HQ f-view-pictures-under-budget, from
 * request:picture-budget-per-view). A roster of 96 portraits came to about
 * 15.7 MB against the 12 MB a view is handed in one draw, and the page
 * dropped about 15 of them with only a notice on the page: nothing an agent
 * reads said so. A headless run now says it once, as one problem with a
 * code and a key, naming each picture left out, and its audit carries it.
 */
const hero = defineNode("hero", { fields: z.object({ label: z.string(), portrait: imageField().optional() }), plural: "Heroes", label: (node) => node.label });
const schema = createSchema([hero]);
/* A portrait as the record says it: 164 000 bytes, 480 pixels across — drawn as it is, so it is reckoned at its bytes. */
const portrait = (index: number) => ({ href: `/graview/files/hero-${index}.jpg`, name: `hero-${index}.jpg`, type: "image/jpeg", bytes: 164_000, width: 480, height: 640 });
const HEROES = 96;
const store = () =>
  new Store({
    schema,
    mutations: [],
    snapshot: { nodes: Array.from({ length: HEROES }, (_, index) => ({ id: `hero:${index}`, kind: "hero", label: `Hero ${index}`, portrait: portrait(index) })), edges: [] } as never,
  }) as unknown as Store<AnySchema>;
const viewer: Principal = { kind: "human", id: "person:nick", roles: [] };
const roster: WorkerViewManifest = { name: "roster", title: "Roster", attach: "home", cardinality: "many", reads: { kinds: ["hero"] }, pictures: { width: 480 } };
const source = `graview.onProps((props) => graview.render(graview.html\`<ul>\${props.nodes.map((one) => graview.html\`<li>\${one.portrait.src ? graview.html\`<img src="\${one.portrait.src}" alt="\${one.label}">\` : one.label}</li>\`)}</ul>\`));`;

afterEach(() => vi.restoreAllMocks());

/*
 * A worker view's pictures load as they come into sight (Graview HQ
 * f-view-pictures-lazy), so a headless run reckons its first screen: a grid
 * of square thumbs 120 across holds all 96 on one desk screen, each counted
 * at 164 000 for its src and 41 000 for its thumb.
 */
const grid: WorkerViewManifest = { ...roster, pictures: { width: 480, thumb: { width: 120, aspect: 1 } } };

describe("a headless run of a view whose first screen holds more pictures than its budget", () => {
  it("says one finding, by its code and key, naming each picture that waits", async () => {
    const result = await runWorkerViewHeadless({ manifest: grid, source, store: store(), principal: viewer, run: nodeIsolate() });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    const pictures = result.description.problems.filter((one) => one.at === "pictures");
    /* 96 at 205 000 come to 19 680 000; 58 fit in 12 000 000, and 38 wait. */
    expect(pictures).toHaveLength(1);
    const [finding] = pictures;
    expect(finding!.code).toBe("pictures-over-budget");
    expect(finding!.key).toBe("pictures-over-budget:roster");
    expect(finding!.pictures).toHaveLength(38);
    expect(finding!.pictures![0]).toEqual({ record: "hero:58", label: "Hero 58", field: "portrait", name: "hero-58.jpg", bytes: 205_000 });
    expect(finding!.pictures!.map((one) => one.record).at(-1)).toBe("hero:95");
    expect(finding!.says).toContain('The view "Roster" is over its pictures budget on its first screen: the pictures a screen and the one below it hold come to 19,680,000 bytes drawn on a sharp screen, and a view is handed at most 12,000,000 bytes of pictures in sight at once, so 38 wait until others leave sight — "hero-58.jpg" on "Hero 58"');
    expect(finding!.says).toContain(", and 26 more.");
    expect(finding!.says).toContain('"width"');
    expect(finding!.says).toContain('"records"');
    expect(finding!.says).toContain('"most"');
    /* What a chat quotes says it too. */
    expect(result.description.text).toContain("is over its pictures budget");
  });

  it("carries the same finding on its audit, beside the rules and none of them", async () => {
    const result = await runWorkerViewHeadless({ manifest: grid, source, store: store(), principal: viewer, run: nodeIsolate(), audit: true });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    expect(result.audit!.pictures?.code).toBe("pictures-over-budget");
    expect(result.audit!.pictures!.left).toHaveLength(38);
    expect(result.audit!.pictures!.budget).toBe(12_000_000);
    expect(result.audit!.pictures!.asked).toBe(19_680_000);
    expect(result.audit!.pictures!.handed).toBe(58 * 205_000);
    expect(result.audit!.problems.some((one) => (one.rule as string) === "pictures-over-budget")).toBe(false);
  });

  it("says nothing of the budget for a long list whose first screen keeps under it, and hands every picture a src", async () => {
    /* 480 by 640 each: seven fill a desk screen and the one below it, 1 148 000 bytes; the other 89 are fetched as they are scrolled to. */
    const result = await runWorkerViewHeadless({ manifest: roster, source, store: store(), principal: viewer, run: nodeIsolate(), audit: true });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    expect(result.description.problems.filter((one) => one.at === "pictures")).toEqual([]);
    expect(result.audit!.pictures).toBeUndefined();
    const props = standInPictures({ view: "roster", edges: [], acts: [], nodes: Array.from({ length: HEROES }, (_, index) => ({ id: `hero:${index}`, kind: "hero", label: `Hero ${index}`, portrait: portrait(index) })) } as unknown as GuestProps, { view: '"Roster"', pictures: { width: 480 }, standIn: "data:x", inSight: true });
    expect((props.props.nodes ?? []).every((node) => (node["portrait"] as { src?: string }).src === "data:x")).toBe(true);
    expect(IN_SIGHT_AREA).toBe(1_280 * 800 * 2);
  });

  it("says nothing of the budget for a view that keeps under it", async () => {
    const result = await runWorkerViewHeadless({ manifest: { ...grid, pictures: { width: 480, thumb: { width: 120, aspect: 1 }, most: 40 } }, source, store: store(), principal: viewer, run: nodeIsolate(), audit: true });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    expect(result.description.problems.filter((one) => one.code === "pictures-over-budget")).toEqual([]);
    expect(result.audit!.pictures).toBeUndefined();
  });
});

describe("the numbers the authoring skill gives (graview-view-drawing, examples/pictures-budget.md)", () => {
  /* Ninety-six portraits, each 2 000 000 bytes and 4 000 pixels across. */
  const props = { view: "roster", edges: [], acts: [], nodes: Array.from({ length: 96 }, (_, index) => ({ id: `hero:${index}`, kind: "hero", label: `Hero ${index}`, portrait: { ...portrait(index), bytes: 2_000_000, width: 4_000, height: 3_000 } })) } as unknown as GuestProps;
  const handed = (pictures: GuestPictures) => {
    const run = standInPictures(props, { view: '"Roster"', pictures, standIn: "data:x" });
    return (run.props.nodes ?? []).filter((node) => (node["portrait"] as { src?: string }).src).length;
  };
  it("hand 16 at the default width, all 96 at width 480, and 93 with a thumb of 160 beside", () => {
    expect(handed(true)).toBe(16);
    expect(handed({ width: 480 })).toBe(96);
    expect(handed({ width: 480, thumb: 160 })).toBe(93);
  });
  it("are said in the skill as the run reckons them", () => {
    const example = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../skills/skills/graview-view-drawing/examples/pictures-budget.md"), "utf8");
    for (const row of ["| 720,000 | 16 of 96 |", "| 115,200 | all 96 |", "| 115,200 + 12,800 | 93 of 96 |"]) expect(example).toContain(row);
    expect(example).toContain("**12,000,000\nbytes**");
  });
});

describe("the page", () => {
  it("says each picture its budget left out by the same code, pictures-over-budget", async () => {
    expect(VIEW_PROBLEM_CODES).toContain("pictures-over-budget");
    vi.spyOn(window, "fetch").mockImplementation(async () => new Response(new Uint8Array(100), { status: 200, headers: { "content-type": "image/jpeg" } }));
    const codes: string[] = [];
    const host = createGuestPictures(window, { as: "data", view: '"Roster"', pictures: { width: 480 }, limits: { picturesBytes: 400_000 }, moved: () => {}, onLeft: (_, problem) => codes.push(problem.code), shrink: async (blob) => blob });
    const props = { view: "roster", edges: [], acts: [], nodes: [0, 1, 2].map((index) => ({ id: `hero:${index}`, kind: "hero", label: `Hero ${index}`, portrait: portrait(index) })) } as unknown as GuestProps;
    host.hand(props);
    for (let i = 0; i < 20; i += 1) await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, PICTURES_SETTLE_MS));
    host.dispose();
    expect(codes).toEqual(["pictures-over-budget"]);
  });
});
