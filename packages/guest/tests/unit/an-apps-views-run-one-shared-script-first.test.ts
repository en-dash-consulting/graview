import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { Store, type AnySchema } from "@graview/core";
import { describe, expect, it } from "vitest";
import { lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { headlessScript, runWorkerViewHeadless, type HeadlessResult, type RunWorkerViewHeadlessOptions } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { viewScript } from "../../src/host/view-script.js";
import { checkSharedViewSource, withSharedScript } from "../../src/host/view-source.js";

/**
 * AN APP'S VIEWS RUN ONE SHARED SCRIPT FIRST (HQ feature:f-views-share-derived-logic).
 *
 * In Homeflow five views each carried a pasted copy of the same helpers —
 * who has a kid when, a caregiver's hours, covers and skips — the copies
 * drifted, and four pages disagreed with the records. An app now writes
 * those helpers once, as one more plain script, and every worker view of
 * the app runs it before its own: in the same isolate, against the same
 * `graview` global, held to what a view is held to and named in what is
 * said of it. Here it runs headless, in the isolate `graview view check`
 * runs a view in.
 */
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never }) as unknown as Store<AnySchema>;
const run = nodeIsolate();
const manifest: WorkerViewManifest = { name: "offers", title: "The offers", attach: "offer", cardinality: "many" };

const headless = (given: Partial<RunWorkerViewHeadlessOptions<AnySchema>> & Pick<RunWorkerViewHeadlessOptions<AnySchema>, "source">) => runWorkerViewHeadless({ store: store(), principal: lin, run, manifest, ...given });
const text = (result: HeadlessResult) => {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.description.text;
};
const failure = (result: HeadlessResult) => {
  if (result.ok) throw new Error(`it ran: ${result.description.text}`);
  return result;
};

/* What two views would each have carried a copy of: the shared script declares it once, reading the same global. */
const SHARED = `
function offersByTitle() {
  return graview.props.nodes.filter((node) => node.kind === "offer").map((node) => node.label).sort();
}
const SAID_BY = "the shared script";
`;

describe("a view after the app's shared script", () => {
  it("calls what the shared script declares, which reads the same graview global the view is handed", async () => {
    const drawn = text(await headless({ shared: SHARED, source: `graview.onProps(() => graview.render(graview.html\`<h2>Offers, from \${SAID_BY}</h2><ul>\${offersByTitle().map((title) => graview.html\`<li>\${title}</li>\`)}</ul>\`));` }));
    expect(drawn).toContain("Offers, from the shared script");
    expect(drawn).toMatch(/- AI strategy sprint\n- Copernicus build\n/);
  });

  it("may declare a name the shared script declares too: its own is the one it reads", async () => {
    const drawn = text(await headless({ shared: SHARED, source: `const SAID_BY = "the view itself"; graview.onProps(() => graview.render(graview.html\`<p>From \${SAID_BY}, \${offersByTitle().length} offers</p>\`));` }));
    expect(drawn).toContain("From the view itself, 3 offers");
  });

  it("runs as it did without one", async () => {
    expect(text(await headless({ source: `graview.onProps((props) => graview.render(graview.html\`<p>\${props.nodes.length} records</p>\`));` }))).toMatch(/\d+ records/);
    expect(headlessScript("x();")).toBe(headlessScript("x();", undefined));
    expect(withSharedScript("x();", undefined)).toBe("x();");
  });
});

describe("the shared script is held to what a view is, and named in what is said", () => {
  it("is refused before anything runs where it says import, naming it", async () => {
    const refused = failure(await headless({ shared: `// import nothing\nfunction helper() {}`, source: `graview.render("x");` }));
    expect(refused).toMatchObject({ reason: "source" });
    expect(refused.detail).toMatch(/^The app's shared view script says import/);
    expect(checkSharedViewSource("export const x = 1;")[0]).toMatch(/^The app's shared view script exports something/);
  });

  it("has a budget of its own, and a view's budget counts only the view's own script", async () => {
    const big = `const PADDING = "${"x".repeat(200)}";\nfunction count() { return graview.props.nodes.length; }`;
    const view = `graview.onProps(() => graview.render(graview.html\`<p>\${count()} counted</p>\`));`;
    /* The view is under its own limit and the shared script over the view's: it runs, held to its own. */
    expect(text(await headless({ shared: big, source: view, limits: { maxSourceBytes: view.length + 10 } }))).toMatch(/\d+ counted/);
    const over = failure(await headless({ shared: big, source: view, limits: { maxSharedBytes: 100 } }));
    expect(over).toEqual(expect.objectContaining({ reason: "source", detail: "The app's shared view script is longer than the 100 bytes it may be." }));
  });

  it("that throws as it first runs is said to have failed, apart from the view", async () => {
    const thrown = failure(await headless({ shared: `throw new Error("no kids today");`, source: `graview.render("x");` }));
    expect(thrown.reason).toBe("error");
    expect(thrown.detail).toContain("The app's shared view script failed: no kids today");
    const own = failure(await headless({ shared: SHARED, source: `throw new Error("the view's own");` }));
    expect(own.detail).toContain("the view's own");
    expect(own.detail).not.toContain("shared view script");
  });
});

describe("a shared script that cannot be read, or stops before the view", () => {
  it("that does not parse is refused as the shared script's", async () => {
    const unread = failure(await headless({ shared: "function (", source: `graview.render("x");` }));
    expect(unread.reason).toBe("source");
    expect(unread.detail).toMatch(/^The app's shared view script could not be read/);
  });

  it("that returns before the view began is said, not drawn as nothing", async () => {
    const stopped = failure(await headless({ shared: "return;", source: `graview.render("x");` }));
    expect(stopped.reason).toBe("error");
    expect(stopped.detail).toContain("The app's shared view script failed: returned before the view began");
  });
});

describe("the skill's worked example", () => {
  it("may run as an app's shared script as it is written", async () => {
    const example = readFileSync(new URL("../../../skills/skills/graview-worker-view/examples/shared.js", import.meta.url), "utf8");
    expect(checkSharedViewSource(example)).toEqual([]);
    expect(() => new Script(withSharedScript("graview.render(String(onDay(graview.today).length));", example))).not.toThrow();
  });
});

describe("the page's worker script", () => {
  it("is the runtime, the shared script, then the view inside it, as one classic script", async () => {
    const script = await viewScript(`graview.render(offersByTitle().join(", "));`, SHARED);
    expect(() => new Script(script)).not.toThrow();
    const shared = script.indexOf("function offersByTitle()");
    const view = script.indexOf(`graview.render(offersByTitle()`);
    expect(shared).toBeGreaterThan(0);
    expect(view).toBeGreaterThan(shared);
    /* No module, no loader: the words a view may not say are not said for it. */
    expect(script.slice(script.indexOf(SHARED))).not.toMatch(/\bimport\b|\bimportScripts\b|\brequire\s*\(/);
  });
});
