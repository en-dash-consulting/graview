/**
 * A VIEW OF MANY IS TOLD THE CUT, AND ASKS FOR MORE, IN A REAL BROWSER
 * (Graview HQ feature:f-guest-views-know-the-cut): the more transport of
 * `scripts/guest-sandbox.mjs`.
 *
 * Seven rocks; a guest sees only the five shared ones. A plain view in a
 * real worker, handed two records at a time (`limits.records`,
 * `limits.moreRecords`), draws what it was handed, its total, its cut and
 * its seq, and asks `graview.more()` on a press. Each page it draws is the
 * next as the guest's sight holds them, the two unshared rocks never among
 * them; a page with nothing left says so; a change to the app pushes every
 * page it asked for again; and a cursor it never was handed is refused.
 */
import { createServer } from "node:http";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { graviewSources } from "./graview-sources.mjs";

const DOCUMENT = {
  format: "graview-document",
  formatVersion: 2,
  name: "Rocks",
  roles: ["family", "guest"],
  kinds: {
    rock: { noun: "rock", plural: "rocks", fields: { title: { type: "string", required: true }, shared: { type: "boolean" } } },
  },
  policy: {
    grants: [],
    sees: [
      { roles: ["family"], kinds: ["rock"] },
      { roles: ["guest"], kinds: ["rock"], where: [{ field: "shared", is: [true] }] },
    ],
  },
};
const ROCKS = ["Quartz", "Agate", "Hidden garnet", "Jasper", "Obsidian", "Secret opal", "Pyrite"];
const SEED = { nodes: ROCKS.map((title, at) => ({ id: `rock:${at + 1}`, kind: "rock", title, shared: !title.startsWith("Hidden") && !title.startsWith("Secret") })), edges: [] };
const UNSEEN = ["rock:3", "rock:6", "Hidden garnet", "Secret opal"];

/* Draws what it holds: its props' records, and every page it asked for after them until the next push. */
const VIEW = `
let extra = [];
let cursor;
let said = "";
const draw = (props) => graview.render(graview.html\`<div data-root="">
  <ol id="rocks">\${[...props.nodes, ...extra].map((node) => graview.html\`<li data-record="\${node.id}">\${node.title}</li>\`)}</ol>
  <p id="total">\${props.total ? props.total.count + (props.total.exact ? "" : "+") : "none"}</p>
  <p id="cut">\${String(props.cut)}</p>
  <p id="asof">\${String(props.asOf)}</p>
  <p id="left">\${cursor ? "more" : "none"}</p>
  <p id="said">\${said}</p>
  <button id="more">More</button>
  <button id="forged">Forged</button>
</div>\`);
graview.onProps((props) => {
  extra = [];
  cursor = props.more;
  draw(props);
});
graview.on("click", "#more", () => graview.more(cursor).then((page) => {
  extra = [...extra, ...page.nodes];
  cursor = page.more;
  said = page.moved ? "moved" : "page";
  draw(graview.props);
}, (refused) => { said = refused.message; draw(graview.props); }));
graview.on("click", "#forged", () => graview.more("not-a-cursor").then(() => { said = "answered"; draw(graview.props); }, (refused) => { said = "refused: " + refused.message; draw(graview.props); }));
`;

export async function moreSuite({ repoRoot, build, browser, claim, report, HOST, HOST_PORT }) {
  const out = mkdtempSync(join(tmpdir(), "graview-guest-more-"));
  await build({
    stdin: {
      contents: `
import { Store } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { mountWorkerView } from "@graview/guest/host/worker";
const compiled = compileDocument(${JSON.stringify(DOCUMENT)});
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app;
const store = new Store({ schema: app.schema, mutations: app.mutations, policy: app.policy, snapshot: ${JSON.stringify(SEED)} });
window.__store = store;
const guest = { kind: "human", id: "visitor:ada", roles: ["guest"] };
window.__problems = [];
mountWorkerView(document.querySelector("main"), {
  manifest: { name: "rocks", title: "Rocks", attach: "rock", cardinality: "many" },
  worker: { source: window.VIEW },
  store,
  principal: guest,
  limits: { records: 2, moreRecords: 2 },
  onProblem: (said) => window.__problems.push(said),
});
/* A change the guest sees, made by the host: every page the view asked for is pushed again. */
window.__touch = () => {
  const before = store.graph.getNode("rock:1");
  store.applyPrimitives([{ op: "patch-node", id: "rock:1", before: { title: before.title }, after: { title: "Rose quartz" } }], { author: { kind: "system", id: "system:harness", roles: [] } });
};
window.__ready = true;
`,
      resolveDir: resolve(repoRoot, "packages/embed"),
      loader: "js",
    },
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    outdir: out,
    entryNames: "entry",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  });
  const json = (value) => JSON.stringify(value).replace(/<\/script/gi, "<\\/script");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>A view of many asks for more</title></head><body><main></main><script>window.VIEW = ${json(VIEW)};</script><script type="module" src="/entry.js"></script></body></html>`;
  const server = createServer((request, response) => {
    const path = new URL(request.url, HOST).pathname;
    if (path === "/") {
      response.writeHead(200, { "content-type": "text/html" });
      return response.end(html);
    }
    try {
      const body = readFileSync(join(out, path));
      response.writeHead(200, { "content-type": path.endsWith(".css") ? "text/css" : "text/javascript" });
      return response.end(body);
    } catch {
      response.writeHead(404);
      return response.end();
    }
  }).listen(HOST_PORT, "127.0.0.1");

  try {
    const context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
    const tab = await context.newPage();
    tab.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    await tab.goto(`${HOST}/`, { waitUntil: "load" });
    await tab.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 });
    const view = tab.locator('[data-worker-view="rocks"]');
    const text = (id) => view.locator(`#${id}`).textContent({ timeout: 15_000 });
    const rocks = () => view.locator("#rocks li").evaluateAll((items) => items.map((one) => one.getAttribute("data-record")));
    const drawnAll = () => view.evaluate((region) => region.shadowRoot?.innerHTML ?? "");
    /* Waits until the list holds `count` rows, then says what it holds. */
    const holding = async (count) => {
      await tab.waitForFunction((count) => (document.querySelector('[data-worker-view="rocks"]')?.shadowRoot?.querySelectorAll("#rocks li").length ?? 0) === count, count, { timeout: 15_000 }).catch(() => undefined);
      return rocks();
    };
    const press = (id) => view.locator(`#${id}`).click();

    const first = await holding(2);
    const told = { total: await text("total"), cut: await text("cut"), asOf: await text("asof"), left: await text("left") };
    const seq = await tab.evaluate(() => window.__store.servedSeq);
    claim("a worker view handed two of five is told it was cut, the total its seat's sight holds, and the seq", JSON.stringify(first) === JSON.stringify(["rock:1", "rock:2"]) && told.total === "5" && told.cut === "true" && told.asOf === String(seq) && told.left === "more", { first, told, seq });

    await press("more");
    const second = await holding(4);
    await press("more");
    const third = await holding(5);
    const end = { left: await text("left"), said: await text("said") };
    claim("a worker view asking more draws the next page, as its seat sees the records", JSON.stringify(second) === JSON.stringify(["rock:1", "rock:2", "rock:4", "rock:5"]) && JSON.stringify(third) === JSON.stringify(["rock:1", "rock:2", "rock:4", "rock:5", "rock:7"]) && end.left === "none" && end.said === "page", { second, third, end });
    const drawn = await drawnAll();
    claim("no page it was handed names a record its seat may not see", UNSEEN.every((word) => !drawn.includes(word)), UNSEEN.filter((word) => drawn.includes(word)));

    await press("forged");
    await tab.waitForFunction(() => /^refused:/.test(document.querySelector('[data-worker-view="rocks"]')?.shadowRoot?.querySelector("#said")?.textContent ?? ""), null, { timeout: 15_000 }).catch(() => undefined);
    const forged = await text("said");
    claim("a cursor the host never handed the view is refused, in a sentence", /^refused: \S/.test(forged ?? "") && !UNSEEN.some((word) => (forged ?? "").includes(word)), forged);

    await tab.evaluate(() => window.__touch());
    await tab.waitForFunction(() => document.querySelector('[data-worker-view="rocks"]')?.shadowRoot?.querySelector("#rocks li")?.textContent === "Rose quartz", null, { timeout: 15_000 }).catch(() => undefined);
    const pushed = { rocks: await rocks(), cut: await text("cut"), asOf: await text("asof"), first: await view.locator("#rocks li").first().textContent() };
    claim("the push after a change hands every page the view asked for, as of the new seq", JSON.stringify(pushed.rocks) === JSON.stringify(["rock:1", "rock:2", "rock:4", "rock:5", "rock:7"]) && pushed.cut === "false" && pushed.first === "Rose quartz" && Number(pushed.asOf) > seq, pushed);

    claim("the host page throws nothing, and the view says no problem", report.pageErrors.length === 0 && (await tab.evaluate(() => window.__problems.length)) === 0, { errors: report.pageErrors, problems: await tab.evaluate(() => window.__problems) });
    await context.close();
  } finally {
    server.close();
  }
}
