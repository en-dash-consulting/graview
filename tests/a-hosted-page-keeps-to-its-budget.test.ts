import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  beforeDrawnLimit,
  COMPILER_MODULES,
  HOSTED_PAGE_BUDGET,
  HOSTED_PAGE_COMPILED_BUDGET,
  HOSTED_PAGE_COMPILED_ENTRY,
  keepingSubscriptions,
  measureHostedPage,
  packageOf,
  raiseSaid,
  // @ts-expect-error — a plain .mjs module, without types.
} from "../scripts/lib/hosted-page.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { hostedPageMarkdown } from "../scripts/lib/hosted-page-notes.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { holdBytes } from "../scripts/lib/budget-mode.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { FIRST_LOAD_RULE, hostedLimitsRaised, limitFrom, readSizes } from "../scripts/lib/sizes.mjs";

/**
 * A HOSTED PAGE KEEPS TO ITS BUDGET (FR-57). Graview Cloud's shell —
 * `openRemote` plus the embed over a document-compiled app — carried
 * 1.11 MB of framework before the app drew. Built the way Cloud builds it,
 * over the vendors document, it is measured from esbuild's metafile
 * (`pnpm hosted` writes the same as docs/hosted-page.json).
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
type Measured = {
  upFront: { minified: number; gzipped: number; zod: number; packages: Record<string, number>; modules: Record<string, number> };
  whenAsked: { minified: number; packages: Record<string, number>; doors: { module: string; minified: number }[] };
  beforeDrawn: Record<"scene" | "pages", { minified: number; fetched: number; packages: Record<string, number> }>;
  over: boolean;
};

let measured: Measured;
let handed: Measured;
beforeAll(async () => {
  [measured, handed] = (await Promise.all([measureHostedPage(repo), measureHostedPage(repo, HOSTED_PAGE_COMPILED_ENTRY)])) as [Measured, Measured];
}, 120_000);

describe("a hosted page", () => {
  it("is measured as Cloud's shell is built: React, zod and the framework that draws the app are in what it loads up front", () => {
    for (const name of ["react-dom", "zod", "@graview/core", "@graview/embed", "@graview/ship"]) expect(Object.keys(measured.upFront.packages)).toContain(name);
  });

  it(`carries at most its limit up front, minified and gzipped: ${(HOSTED_PAGE_BUDGET.minified / 1024).toFixed(1)} KB and ${(HOSTED_PAGE_BUDGET.gzipped / 1024).toFixed(1)} KB, 2% over its size at 0.4.18`, () => {
    // A byte ceiling: over on a pull request that is not a batch, a warning (GRAVIEW_BUDGET=warn); its zod is held below, everywhere.
    expect(holdBytes({ name: "a hosted page", minified: measured.upFront.minified, gzipped: measured.upFront.gzipped, budget: HOSTED_PAGE_BUDGET })).toEqual([]);
  });

  it("carries at most 150 KB of zod up front", () => {
    expect(measured.upFront.zod, `${Math.round(measured.upFront.zod / 1024)} KB`).toBeLessThanOrEqual(HOSTED_PAGE_BUDGET.zod);
  });

  it("draws either face without loading the other: the scene carries no routed face, the pages no scene", () => {
    const scene = Object.keys(measured.beforeDrawn.scene.packages);
    const pages = Object.keys(measured.beforeDrawn.pages.packages);
    expect(scene).not.toContain("@graview/pages");
    expect(scene).not.toContain("react-router");
    // The scene itself is @graview/react's; the pages draw with its provider alone.
    expect(measured.beforeDrawn.pages.packages["@graview/react"] ?? 0).toBeLessThan(measured.beforeDrawn.scene.packages["@graview/react"]! / 2);
    expect(pages).toContain("@graview/pages");
  });

  it("keeps what it loads before either face draws within its limit", () => {
    // What a visitor loads before a face draws: its limit in scripts/sizes.json, 5% over its size at 0.4.18. A byte ceiling: over on a pull request that is not a batch, a warning (GRAVIEW_BUDGET=warn).
    for (const [face, one] of Object.entries(measured.beforeDrawn)) expect(holdBytes({ name: `a hosted page before its ${face} face draws`, minified: one.minified, budget: beforeDrawnLimit(face) })).toEqual([]);
  });

  it("fetches the inspector's pane, and the seat's tools behind it, when an act is first wanted or the page is idle, not with the scene", () => {
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("primitives/src/workbench/inspector.tsx");
    const inputs = (measured as unknown as { metafile: { inputs: Record<string, { imports: { path: string; kind: string }[] }> } }).metafile.inputs;
    const affordances = Object.entries(inputs).find(([input]) => input.endsWith("react/src/affordances.ts"))![1];
    expect(affordances.imports.map((one) => one.path).filter((path) => path.endsWith("tools/src/index.ts"))).toEqual([]);
    const sceneDoor = (measured.whenAsked.doors as { module: string; packages: Record<string, number> }[]).find((door) => door.module === "embed/src/scene-face.tsx")!;
    expect(sceneDoor.packages["@graview/tools"] ?? 0).toBeLessThan(20 * 1024);
  });

  it("carries no studio, up front or when asked: the shell stubs it out", () => {
    expect(Object.keys(measured.upFront.packages)).not.toContain("@graview/studio");
    expect(Object.keys(measured.whenAsked.packages)).not.toContain("@graview/studio");
  });

  it("loads no classic zod: the framework builds a document's schemas in zod/mini", () => {
    const modules = Object.keys(measured.upFront.modules);
    expect(modules.filter((module) => module.startsWith("zod/v4/classic/"))).toEqual([]);
  });

  it("carries no checker: the page compiles with compileDocumentWithoutCheck, and graview check stays in Node", () => {
    expect(Object.keys(measured.upFront.modules).filter((module) => module.startsWith("core/src/cli/"))).toEqual([]);
  });

  it("carries none of the words that judge the shape of the app's views up front: compileDocument refuses a malformed views.items before a host keeps it, and the page reads the views it is handed", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("core/src/document/view-items-shape.ts");
  });

  it("names the package each input of the metafile belongs to", () => {
    expect(packageOf("packages/core/src/store.ts")).toBe("@graview/core");
    expect(packageOf("../../node_modules/.pnpm/zod@4.6.5/node_modules/zod/v4/core/schemas.js")).toBe("zod");
    expect(packageOf("zod-locales:/x/zod/v4/locales/index.js")).toBe("zod");
    expect(packageOf("../../node_modules/.pnpm/react-dom@19.2.0/node_modules/react-dom/cjs/react-dom-client.production.js")).toBe("react-dom");
    expect(packageOf("<stdin>")).toBe("(the page)");
  });

  it("is held to 2% over its size at 0.4.18, handed a compiled app or not: what every visitor loads first keeps the closest limit", () => {
    const sizes = readSizes();
    for (const name of ["a hosted page", "a hosted page handed a compiled app"]) {
      const entry = sizes.sizes[name];
      expect(entry.limit, name).toEqual(limitFrom(entry.base, FIRST_LOAD_RULE));
    }
    expect({ minified: HOSTED_PAGE_BUDGET.minified, gzipped: HOSTED_PAGE_BUDGET.gzipped }).toEqual(sizes.sizes["a hosted page"].limit);
    expect(HOSTED_PAGE_COMPILED_BUDGET).toEqual(sizes.sizes["a hosted page handed a compiled app"].limit);
    // Its zod is a guard, not a size: held here, everywhere.
    expect(HOSTED_PAGE_BUDGET.zod).toBe(150 * 1024);
  });

  /*
   * TIED DOORS (the headroom after 0.1.29, again). A bundler splits what a
   * page loads first by which of its doors reach each file, and the page
   * loaded 23 chunks before it drew, each compressed alone with its own
   * names in and out. Each door imports the barrel the page drew first, so
   * the files every door reaches are one set (`primitives/src/frame.ts`).
   */
  it("loads at most 13 chunks before it draws, handed a compiled app or not: every door is tied to what the page drew first", () => {
    for (const page of [measured, handed] as unknown as { upFront: { chunks: number } }[]) expect(page.upFront.chunks).toBeLessThanOrEqual(13);
  });

  it("fetches what draws a notice with the first, and carries none of what only a fetched face says or moves: @graview/core/words, @graview/layout/view-moves", () => {
    for (const page of [measured, handed]) {
      for (const module of ["primitives/src/notice-stacks.tsx", "primitives/src/notice-place.ts", "core/src/schema/value-words.ts", "layout/src/view-moves.ts"]) {
        expect(Object.keys(page.upFront.modules), module).not.toContain(module);
      }
      expect(page.whenAsked.doors.map((door) => door.module)).toContain("primitives/src/notice-stacks.tsx");
    }
  });

  /*
   * ZOD'S JSON-SCHEMA WRITER IS ON NO PAGE (the headroom after 0.1.29). Every
   * zod barrel the page imports to build an app's fields reaches it, so the
   * moment anything on the page — the seat, fetched when first asked —
   * called `z.toJSONSchema`, its 20 KB rode in the first chunk. A tool's
   * schema is graview's own (`core/src/schema/to-json-schema.ts`), written
   * when the seat first lists its tools.
   */
  it("carries none of zod's JSON-Schema writer, up front or when asked: a tool's schema is written by graview's own walker, fetched with the seat", () => {
    const writer = ["zod/v4/core/json-schema-processors.js", "zod/v4/core/to-json-schema.js", "zod/v4/core/json-schema-generator.js"];
    for (const page of [measured, handed]) {
      expect(Object.keys(page.upFront.modules).filter((module) => writer.includes(module))).toEqual([]);
      expect(Object.keys(page.upFront.modules)).not.toContain("core/src/schema/to-json-schema.ts");
      const outputs = (page as unknown as { metafile: { outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }> } }).metafile.outputs;
      const anywhere = Object.values(outputs).flatMap((output) => Object.entries(output.inputs).filter(([, input]) => input.bytesInOutput > 0).map(([input]) => input.replace(/^.*node_modules\//, "")));
      expect(anywhere.filter((module) => writer.includes(module))).toEqual([]);
      expect(anywhere.some((module) => module.endsWith("core/src/schema/to-json-schema.ts"))).toBe(true);
    }
  });

  /*
   * WHAT ONLY A FETCHED FACE USES IS NOT REACHABLE FROM WHAT THE PAGE
   * IMPORTS UP FRONT. esbuild places a whole module in every chunk that can
   * reach it, so a name exported from a barrel the page imports (`@graview/core`,
   * `@graview/core/document`) rides in the first chunk as soon as anything
   * lazy uses it. These left for subpaths of their own; none may come back.
   */
  it("carries no block resolver, city, figure or checker up front: they are @graview/core/blocks, /scene, /figures and /check, reached only by what is fetched", () => {
    const modules = Object.keys(measured.upFront.modules);
    for (const module of ["core/src/document/blocks.ts", "core/src/document/computed-values.ts", "core/src/city.ts", "core/src/scene-districts.ts", "core/src/document/thumbnail.ts", "core/src/schema/figures.ts"]) {
      expect(modules).not.toContain(module);
    }
    expect(modules.filter((module) => module.startsWith("core/src/cli/"))).toEqual([]);
  });

  it("carries nothing up front that only a drawn view uses: those are @graview/react/drawing, /tools/edit and /core/arrange, reached only by what is fetched", () => {
    const modules = Object.keys(measured.upFront.modules);
    for (const module of [
      "react/src/drawn.ts",
      "react/src/kit.ts",
      "react/src/view-boundary.tsx",
      "react/src/emphasis.ts",
      "react/src/editable-fields.ts",
      "react/src/placement.ts",
      "react/src/attention.ts",
      "react/src/picking.ts",
      "tools/src/edit.ts",
      "tools/src/pins.ts",
      "layout/src/label-fit.ts",
      "core/src/arranging.ts",
    ]) {
      expect(modules).not.toContain(module);
    }
    expect(Object.keys(measured.upFront.packages)).not.toContain("@graview/render");
  });

  it("carries no drafting engine up front: @graview/tools/draft is a door, fetched when the seat is first asked to draw a view", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("tools/src/draft.ts");
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("tools/src/draft.ts");
  });

  it("fetches where an ask goes and the frame a drawn view stands in when asked, never up front: @graview/tools/go and the draft frame are doors", () => {
    for (const module of ["tools/src/go.ts", "primitives/src/draft-frame.tsx", "tools/src/draft.ts"]) {
      expect(Object.keys(measured.upFront.modules), module).not.toContain(module);
      expect(measured.whenAsked.doors.map((door) => door.module), module).toContain(module);
    }
  });

  /*
   * TALK LOADS WHEN IT OPENS (Graview HQ feature:f-talk-to-the-app). The
   * pages face draws the door — "Talk" on the bar, the badges on rows —
   * and nothing else of it: the panel, the room it takes from the window and
   * the light it casts on the Map are one chunk, fetched with the first
   * press, never with the face.
   */
  it("fetches Talk's panel and the light it casts on the Map when Talk is first opened, never with the pages face", () => {
    const { outputs } = (measured as unknown as { metafile: { outputs: Record<string, { entryPoint?: string; inputs: Record<string, unknown>; imports: { path: string; kind: string }[] }> } }).metafile;
    const closure = (from: string) => {
      const found = new Set([from]);
      for (const file of found) for (const one of outputs[file]!.imports) if (one.kind === "import-statement" && outputs[one.path]) found.add(one.path);
      return found;
    };
    const holding = (module: string) => Object.keys(outputs).filter((file) => Object.keys(outputs[file]!.inputs).some((input) => input.endsWith(module)));
    const face = new Set(Object.keys(outputs).filter((file) => outputs[file]!.entryPoint?.endsWith("embed/src/pages-content.tsx") || outputs[file]!.entryPoint === "<stdin>").flatMap((file) => [...closure(file)]));
    expect(face.size).toBeGreaterThan(1);
    for (const module of ["pages/src/talk-panel.tsx", "pages/src/talk-light.tsx"]) {
      expect(holding(module).length, module).toBeGreaterThan(0);
      expect(holding(module).filter((file) => face.has(file)), module).toEqual([]);
    }
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("pages/src/talk-panel.tsx");
    // The door is drawn with the face.
    expect(holding("pages/src/talk-door.tsx").some((file) => face.has(file))).toBe(true);
  });

  it("fetches the seat's model — its framing, a host's turn with the read tools and the reading of its answer — with the first ask a model answers, never up front (FR-160)", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("tools/src/seat-model.ts");
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("tools/src/seat-model.ts");
    expect(Object.keys(handed.upFront.modules)).not.toContain("tools/src/seat-model.ts");
  });

  it("never carries the keeping of a lens: @graview/tools/keep (the edit vocabulary and the checker) is the host's, up front or when asked", () => {
    const inputs = Object.keys((measured as unknown as { metafile: { inputs: Record<string, unknown> } }).metafile.inputs);
    expect(inputs.filter((input) => input.endsWith("tools/src/keep.ts"))).toEqual([]);
    expect(Object.keys(measured.upFront.modules)).not.toContain("tools/src/keep.ts");
  });

  it("fetches the describer when a place is first asked about, not with the assistant's seat", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("core/src/document/describe-place.ts");
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("core/src/describe.ts");
  });

  it("carries none of the scene's own rules up front: the scene face draws them, and fetches them as it is drawn (FR-104)", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("primitives/src/scene-css.ts");
    expect(measured.beforeDrawn.scene.packages["@graview/primitives"]).toBeGreaterThan(measured.upFront.packages["@graview/primitives"]!);
  });

  it("carries the frame's measures without the primitives' index, and its descent without the scene's way back (FR-104)", () => {
    const modules = Object.keys(measured.upFront.modules);
    expect(modules).toContain("primitives/src/primitives/measure.ts");
    expect(modules).not.toContain("primitives/src/primitives/index.tsx");
    expect(modules).not.toContain("primitives/src/workbench/back-out.tsx");
  });

  it("says its weight by package as the release notes carry it: a table that sums to the page, and the headroom (FR-104)", () => {
    const notes = hostedPageMarkdown(measured) as string;
    const rows = [...notes.matchAll(/^\| (?!Package|---|\*\*Total)([^|]+) \| ([\d.]+) \|$/gm)];
    expect(rows.map((row) => row[1])).toEqual(Object.keys(measured.upFront.packages));
    expect(notes).toContain(`**Total** | **${(measured.upFront.minified / 1024).toFixed(1)}**`);
    expect(notes).toContain(`**${((HOSTED_PAGE_BUDGET.minified - measured.upFront.minified) / 1024).toFixed(1)} KB of headroom**`);
  });
});

/**
 * HANDED A COMPILED APP, THE PAGE CARRIES NO COMPILER (FR-123). Graview
 * Cloud compiles a document on its server at every change; its shell then
 * compiled it again in the page. Handed `serializeCompiled(compileDocument(doc))`
 * beside the document, the shell builds the app with `appFromOrCompile` from
 * `@graview/core/compiled`, and fetches the compiler only for a compiled app
 * it cannot read (one cached from another build).
 */
describe("a hosted page handed a compiled app", () => {
  it(`carries at most its budget up front: ${(HOSTED_PAGE_COMPILED_BUDGET.minified / 1024).toFixed(1)} KB minified and ${(HOSTED_PAGE_COMPILED_BUDGET.gzipped / 1024).toFixed(1)} KB gzipped`, () => {
    expect(holdBytes({ name: "a hosted page handed a compiled app", minified: handed.upFront.minified, gzipped: handed.upFront.gzipped, budget: HOSTED_PAGE_COMPILED_BUDGET })).toEqual([]);
  });

  it("carries no compiler up front: no reader, validator, expression or template parser, view checker or document schema", () => {
    const modules = Object.keys(handed.upFront.modules);
    expect(COMPILER_MODULES.filter((module: string) => modules.includes(module))).toEqual([]);
    // What it does carry, to run the app: the builder, the evaluator and the renderer.
    for (const module of ["core/src/document/compiled.ts", "core/src/document/expr/evaluate.ts", "core/src/document/template.ts"]) expect(modules).toContain(module);
  });

  it("fetches the compiler only when it must compile after all", () => {
    expect(handed.whenAsked.doors.map((door) => door.module)).toContain("core/src/document/compile.ts");
  });

  it("is at least 40 KB lighter up front than the page that compiles the document itself", () => {
    expect(measured.upFront.minified - handed.upFront.minified, `${((measured.upFront.minified - handed.upFront.minified) / 1024).toFixed(1)} KB`).toBeGreaterThanOrEqual(40 * 1024);
  });
});

/**
 * NOTIFY ME KEPT ON THE HOST'S STORE (FR-182): the compiled shell handing
 * `mount` a `remoteSubscriptions` store. The route's client half is a module
 * of its own, so the page carries none of the rule language its server half
 * judges a subscription with.
 */
describe("a hosted page that keeps Notify me on its host's store", () => {
  let subscribed: Measured;
  beforeAll(async () => {
    subscribed = (await measureHostedPage(repo, keepingSubscriptions(HOSTED_PAGE_COMPILED_ENTRY))) as Measured;
  }, 120_000);

  it("carries no rule parser up front: no expression or template parser, and none of @graview/core/subscriptions", () => {
    const modules = Object.keys(subscribed.upFront.modules);
    expect([...COMPILER_MODULES, "core/src/subscriptions.ts"].filter((module: string) => modules.includes(module))).toEqual([]);
    expect(modules).toContain("ship/src/remote-subscriptions.ts");
  });

  it("weighs at most 1 KB more up front than the same page keeping them in its memory", () => {
    const more = subscribed.upFront.minified - handed.upFront.minified;
    expect(more, `${more} bytes`).toBeLessThanOrEqual(1024);
  });
});

/**
 * WHAT A FACE DRAWS IS FETCHED WITH THE FACE (FR-179). The studio's door,
 * the quick ask's card, the lenses, a frame guest's host and the matcher are
 * each a door of their own, fetched when the face that draws them is first
 * drawn or asked — never before — and what only they use stays off the
 * barrels a page imports up front.
 */
describe("a hosted page's faces", () => {
  it("fetch the quick ask's card, the declared lenses and a frame guest's host when they are first drawn or asked, and the matcher with the scene that searches, never up front", () => {
    const doors = measured.whenAsked.doors.map((door) => door.module);
    for (const module of ["primitives/src/quick-ask.tsx", "primitives/src/declared-lenses.tsx", "guest/src/host/frame.ts"]) {
      expect(Object.keys(measured.upFront.modules), module).not.toContain(module);
      expect(Object.keys(handed.upFront.modules), module).not.toContain(module);
      expect(doors, module).toContain(module);
    }
    const sceneDoor = (measured.whenAsked.doors as { module: string; packages: Record<string, number> }[]).find((door) => door.module === "embed/src/scene-face.tsx")!;
    expect(sceneDoor.packages["@graview/core"]).toBeGreaterThan(0);
    for (const module of ["core/src/search.ts", "guest/src/host/session.ts", "guest/src/host/theme.ts", "core/src/answer-seen.ts", "core/src/app-places.ts", "core/src/schema/reading.ts", "core/src/mutations/arg-shape.ts", "core/src/mutations/words.ts", "core/src/beginning.ts", "core/src/arrangement.ts", "layout/src/sizes.ts"]) {
      expect(Object.keys(measured.upFront.modules), module).not.toContain(module);
      expect(Object.keys(handed.upFront.modules), module).not.toContain(module);
    }
  });

  it("carry no studio's door up front, even where the studio is not stubbed: the embed fetches @graview/studio as its place is first drawn", () => {
    const inputs = (measured as unknown as { metafile: { inputs: Record<string, { imports: { path: string; kind: string }[] }> } }).metafile.inputs;
    // The frame lends its studio from the entry: `@graview/embed`'s `every-face.tsx` (Graview HQ feature:f-embed-smaller-offline-entry).
    const embed = Object.entries(inputs).find(([input]) => input.endsWith("embed/src/every-face.tsx"))![1];
    const studio = embed.imports.filter((one) => one.path.includes("studio"));
    expect(studio.length).toBeGreaterThan(0);
    expect(studio.every((one) => one.kind === "dynamic-import")).toBe(true);
  });
});

/**
 * A RAISE OF A HOSTED PAGE'S LIMIT SAYS ITSELF (FR-179): a pull request that
 * raises either page's limit in scripts/sizes.json adds a changeset that
 * says the kilobytes it adds up front (`scripts/require-changeset.mjs`).
 */
describe("a raise of a hosted page's limit", () => {
  const file = (page: number, handed: number) => ({ sizes: { "a hosted page": { limit: { minified: page, gzipped: 40_000 } }, "a hosted page handed a compiled app": { limit: { minified: handed, gzipped: 38_000 } }, "every face": { limit: { minified: 1, gzipped: 1 } } } });

  it("is found from the file before a change to the file after it, with the bytes it adds, and only for a hosted page", () => {
    const raised = hostedLimitsRaised(file(100_000, 90_000), { sizes: { ...file(101_229, 90_000).sizes, "every face": { limit: { minified: 5, gzipped: 5 } } } });
    expect(raised).toEqual([{ budget: "a hosted page", minified: 1_229, gzipped: 0 }]);
    expect(raiseSaid(raised[0])).toBe("1.2 KB");
  });

  it("says a raise of the gzipped limit alone in gzipped kilobytes", () => {
    const gzipOnly = { sizes: { ...file(100_000, 90_000).sizes, "a hosted page": { limit: { minified: 100_000, gzipped: 40_410 } } } };
    const raised = hostedLimitsRaised(file(100_000, 90_000), gzipOnly);
    expect(raised).toEqual([{ budget: "a hosted page", minified: 0, gzipped: 410 }]);
    expect(raiseSaid(raised[0])).toBe("0.4 KB gzipped");
  });

  it("is not found where a limit stays or comes down, or where the file before had none", () => {
    expect(hostedLimitsRaised(file(100_000, 90_000), file(100_000, 89_000))).toEqual([]);
    expect(hostedLimitsRaised(null, file(100_000, 90_000))).toEqual([]);
  });

  it("is asked for by the changeset check on a pull request", () => {
    const check = readFileSync(resolve(repo, "scripts/require-changeset.mjs"), "utf8");
    expect(check).toContain("hostedLimitsRaised(");
    expect(check).toContain("raiseSaid(");
  });
});
