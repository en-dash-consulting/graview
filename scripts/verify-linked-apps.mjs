#!/usr/bin/env node
/**
 * A RECORD LINKED IN ANOTHER APP, READ THROUGH THE LOCAL HUB AS THE PERSON
 * LOOKING (HQ feature:f-linked-records-in-views).
 *
 * Runs the built command line under a GRAVIEW_HOME of its own, never the
 * person's, with two apps as a person would have them: an Org app of people
 * and the components each owns, served with `graview serve --hub` (which
 * registers it with the hub), and an HR app whose departures link the
 * person leaving (`"to": ["@nick/en-dash-org/person"]`), previewed with
 * `graview preview` and a worker view of a departure. A browser asks:
 *
 *   the departure's page names the person leaving, read from Org: the
 *   linked record and a computed value through it (`person.name`);
 *   a computed value walks on from the person inside Org: what they own
 *   there (`in(person, 'owner')`);
 *   the worker view reads the relation in its manifest and is handed the
 *   far record, and names it (`graview.linked(node, "person")`);
 *   the preview's door answers only the seat the page sits in, and only of
 *   an app this one links: any other seat is told the far app is not open
 *   to it, and nothing of the record;
 *   the hub answers a linked question only with its key;
 *   the checker accepts a walk on from the linked record wherever the
 *   evaluator walks it — in one-argument form inside a where over linked
 *   records, in a view spec and in a job's where — and the value it works
 *   out reaches the view (HQ feature:f-linked-records-in-views-follow-ups);
 *   a frame view (`registerFrameView`) on a page mounted with the host's
 *   reader is handed the far record as its seat reads it, and a computed
 *   value that walks on from it; a seat that may not open the other app
 *   is handed the no-access marker and nothing of the record (HQ
 *   feature:f-frame-views-get-linked-reader).
 *
 *   node scripts/verify-linked-apps.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * Writes docs/linked-apps.json.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { admit, keyedFetch, keyHeaders, scrub } from "./lib/serve-key.mjs";
import { portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };

if (!existsSync(resolve(repoRoot, "packages/graview/dist/preview/index.html")) || !existsSync(resolve(repoRoot, "packages/hub/dist/daemon.js"))) {
  process.stderr.write("verify-linked-apps: the framework is not built. Run pnpm build first.\n");
  process.exit(1);
}

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-verify-linked-")));
const home = join(scratch, "home");
const KEY = `verify-linked-${Math.random().toString(36).slice(2)}-0123456789`;
const { hubKey } = await import(pathToFileURL(resolve(repoRoot, "packages/ship/dist/dev.js")).href);
const HUB_KEY = hubKey(KEY);
const env = { ...process.env, GRAVIEW_HOME: home, GRAVIEW_DOOR_KEY: KEY };

/* ---- the two apps, each a checkout of its own */
const org = join(scratch, "nick", "en-dash-org");
const hr = join(scratch, "nick", "en-dash-hr");
for (const folder of [org, hr]) mkdirSync(folder, { recursive: true });
writeFileSync(
  join(org, "app.json"),
  JSON.stringify({
    format: "graview-document",
    formatVersion: 1,
    name: "En Dash Org",
    address: "@nick/en-dash-org",
    kinds: {
      person: { noun: "person", plural: "people", fields: { name: { type: "string", required: true } }, label: "{name}" },
      component: { fields: { name: { type: "string", required: true } }, edges: { owner: { to: ["person"], cardinality: "one" } }, label: "{name}" },
    },
    acts: { "add-person": { title: "Add a person", creates: "person" } },
  }),
);
writeFileSync(
  join(org, "seed.json"),
  JSON.stringify({
    nodes: [
      { id: "person-nick", kind: "person", name: "Nick Daniel" },
      { id: "person-ana", kind: "person", name: "Ana Ruiz" },
      { id: "c-billing", kind: "component", name: "Billing engine" },
      { id: "c-search", kind: "component", name: "Search index" },
      { id: "c-mail", kind: "component", name: "Mail relay" },
    ],
    edges: [
      { id: "e1", kind: "owner", from: "c-billing", to: "person-nick" },
      { id: "e2", kind: "owner", from: "c-search", to: "person-nick" },
      { id: "e3", kind: "owner", from: "c-mail", to: "person-ana" },
    ],
  }),
);
writeFileSync(
  join(hr, "app.json"),
  JSON.stringify({
    format: "graview-document",
    formatVersion: 1,
    name: "En Dash HR",
    address: "@nick/en-dash-hr",
    kinds: {
      departure: {
        fields: { title: { type: "string", required: true } },
        edges: { person: { to: ["@nick/en-dash-org/person"], cardinality: "one", description: "the person leaving" } },
        label: "{title}",
        computed: {
          who: { expr: "person.name", label: "Who is leaving" },
          owns: { expr: "in(person, 'owner')", label: "Hands over" },
          stillOwning: { expr: "count(person where count(in('owner')) > 0)", label: "Still owning" },
        },
      },
    },
    views: { departure: { card: [{ title: "{title}" }, { figure: "count(in(person, 'owner'))", label: "Owns" }] } },
    purpose: { for: "The people who see someone out", jobs: [{ name: "still-owning", ask: "Who is leaving and still owns something?", kind: "departure", where: "count(person where count(in('owner')) > 0) > 0" }] },
    acts: { "add-departure": { title: "Add a departure", creates: "departure", description: "Record that someone is leaving, and who." } },
  }),
);
writeFileSync(join(hr, "seed.json"), JSON.stringify({ nodes: [{ id: "d1", kind: "departure", title: "Offboarding", person: "person:person-nick" }], edges: [] }));
writeFileSync(join(hr, "manifest.json"), JSON.stringify({ name: "offboarding", attach: "departure", cardinality: "one", reads: { edges: ["person"] } }));
writeFileSync(
  join(hr, "view.js"),
  `graview.onProps((p) => {
  const [person] = graview.linked(p.node, "person");
  const said = !person ? "no one" : person.denied ? "no access" : person.unread ? "not read yet" : person.label;
  const owns = (p.node.owns ?? []).map((one) => one.label).join(", ");
  graview.render(graview.html\`<p data-testid="leaving">Leaving: \${said}</p><p data-testid="owns">Owns: \${owns}</p><p data-testid="still">Still owning: \${p.node.stillOwning ?? "unread"}</p>\`);
});
`,
);

const graview = (cwd, ...args) => {
  const ran = spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: "utf8", timeout: 60_000 });
  return { code: ran.status, said: `${ran.stdout ?? ""}${ran.stderr ?? ""}` };
};
const hubBase = `http://127.0.0.1:${portFor("linked-hub")}`;
const orgBase = `http://127.0.0.1:${portFor("linked-org")}`;
const hrBase = `http://127.0.0.1:${portFor("linked-hr")}`;
await vacant(portFor("linked-hub"), portFor("linked-org"), portFor("linked-hr"));

const running = [];
/** A command that keeps running, waited for until its health answers. */
async function started(name, cwd, args, base) {
  const child = spawn(process.execPath, [CLI, ...args], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  running.push(child);
  let said = "";
  child.stdout.on("data", (chunk) => (said += chunk));
  child.stderr.on("data", (chunk) => (said += chunk));
  const since = Date.now();
  for (;;) {
    try {
      if ((await keyedFetch(`${base}/graview/health`)).ok) return child;
    } catch {
      // not listening yet
    }
    if (Date.now() - since > 30_000 || child.exitCode !== null) throw new Error(`${name} did not start:\n${scrub(said)}`);
    await new Promise((ready) => setTimeout(ready, 200));
  }
}

/*
 * A FRAME VIEW'S PAGE (HQ feature:f-frame-views-get-linked-reader): the HR app
 * mounted in a page of its own with the Org app's records read in the page
 * (`linkedRecordsOver`), as a host hands `linkedRecords`, and a frame view of
 * a departure that names the person leaving with `guest.linked` and what they
 * own there with a computed value. `?seat=staff` sits a seat the Org app does
 * not open to.
 */
const FRAME_PAGE = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body>
<p id="leaving">Leaving: …</p><p id="owns">Owns: …</p>
<script>${readFileSync(resolve(repoRoot, "packages/guest/client.js"), "utf8").replace(/<\/script/gi, "<\\/script")}</script>
<script>
const guest = GraviewGuest.connect();
guest.autoSize();
guest.subscribe((props) => {
  const [person] = guest.linked(props.node, "person");
  const said = !person ? "no one" : person.denied ? "no access" : person.unread ? "not read yet" : person.label;
  document.getElementById("leaving").textContent = "Leaving: " + said;
  document.getElementById("owns").textContent = "Owns: " + (props.node && props.node.ownsCount !== undefined ? props.node.ownsCount : "unread");
});
</script></body></html>`;
async function serveFrameHost() {
  const esbuild = createRequire(import.meta.url)("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-linked-frame-"));
  const orgDoc = JSON.parse(readFileSync(join(org, "app.json"), "utf8"));
  const orgSeed = JSON.parse(readFileSync(join(org, "seed.json"), "utf8"));
  const hrDoc = JSON.parse(readFileSync(join(hr, "app.json"), "utf8"));
  hrDoc.kinds.departure.computed = { ...hrDoc.kinds.departure.computed, ownsCount: { expr: "count(in(person, 'owner'))", label: "Owns" } };
  const hrSeed = JSON.parse(readFileSync(join(hr, "seed.json"), "utf8"));
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { registerFrameView } from "@graview/guest/host";
        import { compileDocumentWithoutCheck } from "@graview/core/document";
        import { Store } from "@graview/core";
        import { linkedRecordsOver } from "@graview/core/linked";
        const staff = new URLSearchParams(location.search).get("seat") === "staff";
        const orgApp = compileDocumentWithoutCheck(${JSON.stringify(orgDoc)});
        const hrApp = compileDocumentWithoutCheck(${JSON.stringify(hrDoc)});
        if (!orgApp.ok || !hrApp.ok) throw new Error("a document did not compile");
        const orgStore = new Store({ schema: orgApp.app.schema, mutations: orgApp.app.mutations ?? [], snapshot: ${JSON.stringify(orgSeed)} });
        // The Org app opens to the owner's seat alone: a staff seat may not open it.
        const linkedRecords = linkedRecordsOver({ "@nick/en-dash-org": { store: orgStore, name: "En Dash Org", opens: (viewer) => (viewer.roles ?? []).includes("owner") } });
        window.__handle = mount(document.getElementById("app"), {
          sceneUnderPages: false,
          app: hrApp.app,
          seed: ${JSON.stringify(hrSeed)},
          principal: staff ? { kind: "human", id: "u:staff", roles: ["staff"] } : { kind: "human", id: "u:owner", roles: ["owner"] },
          linkedRecords,
          face: "pages",
          views: (schema, registry) => registerFrameView(registry, { manifest: { name: "leaving", attach: "departure", cardinality: "one", reads: { edges: ["person"] } }, url: "/leaving.html" }),
          label: "En Dash HR",
          height: "100%",
          fonts: false,
          studio: false,
          routing: "address",
          basePath: "/hr/",
        });
        window.__handle.drawn().then(() => { window.__ready = true; });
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
    jsx: "automatic",
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  });
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>En Dash HR</title><style>body{margin:0}#app{position:relative;height:100vh}</style></head><body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    const file = join(out, path.replace(/^\/+/, ""));
    if (path.endsWith(".js") && file.startsWith(out) && existsSync(file)) return void (response.writeHead(200, { "content-type": "text/javascript" }), response.end(readFileSync(file)));
    if (path === "/leaving.html") return void (response.writeHead(200, { "content-type": "text/html" }), response.end(FRAME_PAGE()));
    if (path === "/hr" || path.startsWith("/hr/")) return void (response.writeHead(200, { "content-type": "text/html" }), response.end(page));
    response.writeHead(404);
    response.end();
  });
  await vacant(portFor("linked-frame-host"));
  await new Promise((ready) => server.listen(portFor("linked-frame-host"), ready));
  return { stop: () => (server.close(), rmSync(out, { recursive: true, force: true })) };
}

let browser;
let frameHost;
const errors = [];
try {
  const hubStart = graview(org, "hub", "start", "--port", String(portFor("linked-hub")));
  if (hubStart.code !== 0) throw new Error(`graview hub start: ${scrub(hubStart.said)}`);
  await started("graview serve", org, ["serve", "app.json", "--data", "data", "--seed", "seed.json", "--port", String(portFor("linked-org")), "--hub"], orgBase);
  await started("graview preview", hr, ["preview", "app.json", "--seed", "seed.json", "--port", String(portFor("linked-hr")), "--view", "view.js", "--manifest", "manifest.json"], hrBase);
  await admit(hrBase);

  browser = await launchEngine(ENGINE);
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${hrBase}/departures/d1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
  const failed = await page.evaluate(() => window.__graviewFailed ?? null);
  if (failed) throw new Error(`the page failed: ${failed}`);
  const text = () => page.evaluate(() => document.body.innerText);
  const until = (test) => page.waitForFunction(test, null, { timeout: 30_000 }).then(() => true, () => false);

  /* ---- the page names the person leaving, read from Org, and what they own there */
  {
    const named = await until(() => document.body.innerText.includes("Nick Daniel"));
    const owns = await until(() => document.body.innerText.includes("Billing engine") && document.body.innerText.includes("Search index"));
    const seen = await text();
    report.checks.theDeparturesPageNamesThePersonReadFromTheOtherApp = { named, ok: named };
    report.checks.aComputedValueWalksOnFromThePersonInsideTheOtherApp = { owns, otherPersons: seen.includes("Mail relay"), ok: owns && !seen.includes("Mail relay") };
  }

  /* ---- the worker view is handed the far record, and names it */
  {
    const leaving = page.locator('[data-testid="leaving"]');
    const drawn = await leaving.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    const said = drawn ? await page.waitForFunction(() => {
      const found = [...document.querySelectorAll("*")].flatMap((one) => (one.shadowRoot ? [...one.shadowRoot.querySelectorAll('[data-testid="leaving"], [data-testid="owns"]')] : []));
      const words = found.map((one) => one.textContent ?? "").join(" | ");
      return words.includes("Nick Daniel") && words.includes("Billing engine") ? words : null;
    }, null, { timeout: 30_000 }).then((handle) => handle.jsonValue(), () => null) : null;
    const fallback = said ?? (drawn ? await leaving.textContent() : null);
    report.checks.aWorkerViewIsHandedTheLinkedRecordAndNamesIt = { said: fallback, ok: typeof said === "string" && said.includes("Leaving: Nick Daniel") && said.includes("Owns: Billing engine, Search index") };
  }

  /* ---- the checker accepts a walk on from the linked record wherever it is walked, and its value reaches the view */
  {
    const checked = graview(hr, "check", "app.json");
    const still = await page
      .waitForFunction(() => {
        const found = [...document.querySelectorAll("*")].flatMap((one) => (one.shadowRoot ? [...one.shadowRoot.querySelectorAll('[data-testid="still"]')] : []));
        const words = found.map((one) => one.textContent ?? "").join(" | ");
        return words.includes("Still owning: 1") ? words : null;
      }, null, { timeout: 30_000 })
      .then((handle) => handle.jsonValue(), () => null);
    report.checks.theCheckerAcceptsAWalkOnFromTheLinkedRecordWhereverTheEvaluatorWalksIt = { checked: checked.code, refused: scrub(checked.said).split("\n").filter((line) => line.startsWith("✗")), still, ok: checked.code === 0 && typeof still === "string" };
  }

  /* ---- the preview's door reads only as the seat the page sits in */
  {
    const ask = (headers) =>
      fetch(`${hrBase}/graview/linked`, { method: "POST", headers: { ...keyHeaders, "content-type": "application/json", ...headers }, body: JSON.stringify({ ref: { address: "@nick/en-dash-org", kind: "person", id: "person-nick" } }) }).then((answered) => answered.json());
    const document = await keyedFetch(`${hrBase}/graview/document`).then((answered) => answered.json());
    const principal = document.principal;
    const asThePage = await ask({ "x-graview-seat": principal.id, ...(principal.roles?.length ? { "x-graview-roles": principal.roles.join(",") } : {}) });
    const asSomeoneElse = await ask({ "x-graview-seat": "someone-else" });
    // An app this one links nothing in is no way in, whoever asks.
    const pageSeat = { "x-graview-seat": principal.id, ...(principal.roles?.length ? { "x-graview-roles": principal.roles.join(",") } : {}) };
    const unlinked = await fetch(`${hrBase}/graview/linked`, { method: "POST", headers: { ...keyHeaders, "content-type": "application/json", ...pageSeat }, body: JSON.stringify({ ref: { address: "@nick/en-dash-hr", kind: "departure", id: "d1" } }) }).then((answered) => answered.json());
    report.checks.thePreviewReadsTheOtherAppOnlyAsTheSeatThePageSitsIn = {
      asThePage: asThePage.answer?.label ?? asThePage,
      asSomeoneElse: asSomeoneElse.answer,
      unlinked: unlinked.answer,
      // Another seat is answered as at an address no relation goes to.
      ok: asThePage.answer?.label === "Nick Daniel" && asSomeoneElse.answer === null && JSON.stringify(asSomeoneElse) === JSON.stringify(unlinked) && unlinked.answer === null,
    };
  }

  /* ---- the hub answers a linked question only with its key */
  {
    const body = JSON.stringify({ walk: { from: { address: "@nick/en-dash-org", kind: "person", id: "person-nick" }, direction: "in", relation: "owner" } });
    const bare = await fetch(`${hubBase}/universe/linked`, { method: "POST", headers: { "content-type": "application/json" }, body }).then((answered) => answered.status, () => 0);
    const keyed = await fetch(`${hubBase}/universe/linked`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${HUB_KEY}` }, body }).then((answered) => answered.json(), () => null);
    const labels = Array.isArray(keyed?.answer) ? keyed.answer.map((one) => one.label).sort() : keyed;
    report.checks.theHubAnswersALinkedQuestionOnlyWithItsKey = { bare, labels, ok: bare === 401 && JSON.stringify(labels) === JSON.stringify(["Billing engine", "Search index"]) };
  }

  /* ---- a frame view is handed the far record as its seat reads it, and walks on from it */
  {
    frameHost = await serveFrameHost();
    /** What the frame view drew for a seat: the words in its own document, once they name the person or say the marker. */
    const framed = async (query) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`http://localhost:${portFor("linked-frame-host")}/hr/departures/d1${query}`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 }).catch(() => undefined);
      const drawn = await page.waitForFunction(() => document.querySelector('iframe[data-guest-view="leaving"]')?.hasAttribute("data-guest-view-drawn"), null, { timeout: 30_000 }).then(() => true, () => false);
      const inside = page.frames().find((one) => one.url().endsWith("/leaving.html"));
      const said = inside
        ? await inside.waitForFunction(() => {
            const words = document.body.innerText;
            return /Leaving: (?!…|not read yet)/.test(words) && !/Owns: (…|unread)/.test(words) ? words : null;
          }, null, { timeout: 30_000 }).then((handle) => handle.jsonValue(), async () => inside.evaluate(() => document.body.innerText))
        : null;
      await page.close();
      return { drawn, said };
    };
    const owner = await framed("");
    report.checks.aFrameViewIsHandedTheLinkedRecordAndWalksOnFromIt = { ...owner, ok: owner.drawn && typeof owner.said === "string" && owner.said.includes("Leaving: Nick Daniel") && owner.said.includes("Owns: 2") };
    const staff = await framed("?seat=staff");
    report.checks.aFrameViewForASeatTheOtherAppIsNotOpenToIsHandedOnlyTheMarker = { ...staff, ok: staff.drawn && typeof staff.said === "string" && staff.said.includes("Leaving: no access") && !staff.said.includes("Nick Daniel") };
  }

  report.checks.noPageThrew = { errors, ok: errors.length === 0 };
  report.passed = Object.values(report.checks).every((check) => check.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
  frameHost?.stop();
  graview(org, "hub", "stop");
  for (const child of running) child.kill();
  rmSync(scratch, { recursive: true, force: true });
}

const verdict = JSON.stringify(report, null, 2).replaceAll(scratch, "<scratch>").replaceAll(HUB_KEY, "<hub key>").replaceAll(KEY, "<key>");
mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/linked-apps.json"), `${verdict}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error.replaceAll(scratch, "<scratch>")}\n`);
process.stdout.write("wrote docs/linked-apps.json\n");
process.exit(report.passed ? 0 : 1);
