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
 *   out reaches the view (HQ feature:f-linked-records-in-views-follow-ups).
 *
 *   node scripts/verify-linked-apps.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * Writes docs/linked-apps.json.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { admit, keyedFetch, keyHeaders, scrub } from "./lib/serve-key.mjs";
import { portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";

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

let browser;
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
      ok: asThePage.answer?.label === "Nick Daniel" && asSomeoneElse.answer?.denied === true && !JSON.stringify(asSomeoneElse).includes("Nick") && unlinked.answer === null,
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

  report.checks.noPageThrew = { errors, ok: errors.length === 0 };
  report.passed = Object.values(report.checks).every((check) => check.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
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
