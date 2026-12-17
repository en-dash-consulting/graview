import { readFileSync } from "node:fs";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { ECONOMICS_MANIFEST, kit, placementApp, placementSeed } from "../../../../scripts/fixtures/placement-app.js";
import { runWorkerViewHeadless, type HeadlessDescribed } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { checkPresses } from "../../src/headless/presses.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";

/**
 * A HEADLESS RUN HANDS A VIEW ITS PLACE BACK. A view that keeps its tab in
 * the address (`graview.here`) draws from `props.here`, so a press on a tab
 * draws nothing until the host hands the place back. A run has no address:
 * it keeps the place for the run alone and pushes it back as the page's host
 * does, so the press check sees the tab draw what it shows, rather than
 * refusing every tab as a control that does nothing. What it refuses on the
 * page it refuses here, in the same sentence, in the view's console.
 */
const store = () => new Store({ schema: placementApp.schema, mutations: placementApp.mutations ?? [], policy: placementApp.policy!, snapshot: structuredClone(placementSeed) as never }) as unknown as Store<AnySchema>;
const manifest = ECONOMICS_MANIFEST as unknown as WorkerViewManifest;
const ran = async (source: string, press?: string) => {
  const result = await runWorkerViewHeadless({ manifest, source, store: store(), principal: kit, run: nodeIsolate(), input: { node: { id: "placement:rhea" } }, ...(press ? { press } : { presses: checkPresses }) });
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result as HeadlessDescribed;
};

/**
 * Two tabs kept in the address, what shows drawn from `props.here` alone:
 * the example the view host's own guide gives (the README's "A view's own
 * place, kept in the address"), run as it is written there.
 */
const README = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
const TABS = /### A view's own place, kept in the address\n[\s\S]*?```js\n([\s\S]*?)```/.exec(README)![1]!;

describe("a view that keeps its tab in the address, run headless", () => {
  it("is handed the place it asked to keep, and draws what it shows there", async () => {
    const run = await ran(TABS, "#members");
    expect(run.pressed?.redrew).toBe(true);
    // What it drew once pressed: the tab the place names, and no longer the one it opened on.
    const after = JSON.stringify(run.transcript.renders.slice(run.transcript.pressed!.renders));
    expect(JSON.stringify(run.transcript.renders.slice(0, run.transcript.pressed!.renders))).toContain("The overview");
    expect(after).toContain("The members");
  });

  it("passes the press check: each tab draws again, and the one already showing leaves the view as it is", async () => {
    const said = Object.fromEntries(((await ran(TABS)).presses?.controls ?? []).map((one) => [one.control, one]));
    expect(said["“Members”"]).toMatchObject({ ok: true, says: "“Members”, pressed, draws again." });
    expect(said["“Overview”"]).toMatchObject({ ok: true, says: expect.stringContaining('aria-selected="true"') });
  });

  it("is told in its console why a place it asked to keep was refused, and is handed none", async () => {
    const refused = await ran(`
graview.onProps((props) => graview.render(graview.html\`<button id="go">Go</button><p>\${props.here ?? "nowhere"}</p>\`));
graview.on("click", "#go", () => graview.here({ tab: "fees" }));
`, "#go");
    expect(refused.transcript.logs.join("\n")).toMatch(/A view's place is a string or null/);
    expect(refused.pressed?.redrew).toBe(false);
  });

  it("is pushed where it stands once a place it asked to keep is refused, as a page pushes it", async () => {
    const refused = await ran(`
let told = 0;
graview.onProps((props) => graview.render(graview.html\`<button id="go">Go</button><p>\${props.here ?? "nowhere"}, told \${(told += 1)}</p>\`));
graview.on("click", "#go", () => graview.here("—".repeat(300)));
`, "#go");
    expect(refused.transcript.logs.join("\n")).toMatch(/at most 512 bytes/);
    // Drawn again from what it was pushed: where it stands, which is nowhere.
    expect(JSON.stringify(refused.transcript.renders.at(-1))).toContain("told 2");
    expect(JSON.stringify(refused.transcript.renders)).not.toContain("—");
  });

  it("stops handing a view that moves its place on every push its place back, and judges it as one that floods", async () => {
    const result = await runWorkerViewHeadless({ manifest, source: `graview.onProps((props) => { graview.render(graview.html\`<p>\${props.here ?? ""}</p>\`); graview.here(props.here === "a" ? "b" : "a"); });`, store: store(), principal: kit, run: nodeIsolate(), input: { node: { id: "placement:rhea" } } });
    expect(result).toMatchObject({ ok: false, reason: "flood" });
  });
});

/**
 * THE SKILL'S OWN EXAMPLE (`graview-view-links/examples/tabs.js`): a home
 * with two tabs, an offer opened under the list and a search, each kept in
 * its place. Run here over LifeLogics' offers so the guide cannot drift from
 * what the host hands a view, and held to the keyboard and screen-reader
 * rules and the press check a chat's view is held to.
 */
describe("the guide's example of a view that keeps its place", () => {
  const fixtures = new URL("../../../core/tests/document/fixtures/", import.meta.url);
  const compiled = compileDocument(JSON.parse(readFileSync(new URL("lifelogics.gdd.json", fixtures), "utf8")));
  if (!compiled.ok) throw new Error("the LifeLogics fixture compiles");
  const app = compiled.app as GraviewApp<AnySchema>;
  const seed = JSON.parse(readFileSync(new URL("lifelogics.seed.json", fixtures), "utf8"));
  const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
  const example = readFileSync(new URL("../../../skills/skills/graview-view-links/examples/tabs.js", import.meta.url), "utf8");
  /** The manifest the example opens with, read from its own comment. */
  const front = Function(`return (${/manifest: (\{[\s\S]*?\n\/\/ \})/.exec(example)![1]!.replace(/^\/\/ ?/gm, "")});`)() as WorkerViewManifest;
  const drawn = async (given: { here?: string; press?: string; presses?: boolean; audit?: boolean } = {}) => {
    const result = await runWorkerViewHeadless({
      manifest: front,
      source: example,
      store: new Store<AnySchema>({ schema: app.schema as AnySchema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: structuredClone(seed) }),
      principal: owner,
      run: nodeIsolate(),
      ...(given.here !== undefined ? { here: given.here } : {}),
      ...(given.press ? { press: given.press } : {}),
      ...(given.presses ? { presses: checkPresses } : {}),
      ...(given.audit ? { audit: true } : {}),
    });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    return result as HeadlessDescribed;
  };

  it("opens on its first tab with no place, and on the tab, the open offer and the search a place names", async () => {
    const first = await drawn();
    expect(first.props.here).toBeUndefined();
    expect(first.description.text).toContain("The small start");
    expect(first.description.problems).toEqual([]);
    const linked = await drawn({ here: "offers|offer-workshop|work" });
    expect(linked.props.here).toBe("offers|offer-workshop|work");
    expect(linked.description.text).toContain("Its own page");
    expect(linked.description.text).not.toContain("The small start");
    // A place nobody wrote, typed into the address: the first tab, and nothing thrown.
    expect((await drawn({ here: "nowhere|offer-none" })).description.text).toContain("The small start");
  });

  it("goes to the other tab on a press, drawn from the place it was handed back", async () => {
    const run = await drawn({ press: "#offers" });
    expect(run.pressed?.redrew).toBe(true);
    expect(JSON.stringify(run.transcript.renders.slice(run.transcript.pressed!.renders))).toContain("Two-day workshop");
  });

  it("passes the press check and the audit", async () => {
    const run = await drawn({ presses: true, audit: true });
    expect((run.presses?.controls ?? []).filter((one) => !one.ok)).toEqual([]);
    expect(run.audit?.problems).toEqual([]);
  });
});
