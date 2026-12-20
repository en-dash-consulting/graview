#!/usr/bin/env node
/**
 * PRESENTING TOGETHER (Graview HQ feature:f-present-lead-and-follow), in a
 * real browser, as three people in one app.
 *
 * A host page mounts the tasks the way `verify-present` does, with one
 * worker view, "Our talk", that presents: an opening slide with two build
 * steps, speaker notes and planned minutes, a slide for each task the seat
 * may see — each named for its task (`data-slide="t1"`) — and a closing
 * slide. Three pages in one browser share a presence channel
 * (`createBroadcastPresence`), as a host's own channel carries it between
 * people: Ada and Lin, owners, and Grace, a viewer whose sight keeps one
 * task from her, so her deck has one slide fewer.
 *
 * Ada takes the lead and Grace follows: Grace's deck moves with Ada's arrow
 * keys, slide and build step. On the task Grace may not see, Grace's deck
 * holds where it is and says the lead is on a slide not shown to her, and
 * nothing of that slide reaches her page; on the next slide they both have,
 * she is with Ada again. Grace steps herself and stops following, and
 * Follow brings her back to Ada's slide. Lin takes the lead over: Ada and
 * Grace both follow Lin, and Grace, who has no edit access, is offered no
 * lead. Lin opens the presenter view in a second window: the slide's notes,
 * the next slide, a timer and the pace against planned minutes, in step
 * with Lin's deck both ways — and Grace following through it.
 *
 * Claims (docs/present-together.json):
 *   aFollowerStaysOnTheLeadsSlideAndBuildStep
 *   aFollowerWhoseRoleHidesASlideHoldsAndIsNeverShownIt
 *   aFollowerStopsFollowingAndComesBack
 *   theLeadIsHandedOverToAnotherEditor
 *   aPresenterViewInASecondWindowStaysInStep
 *   theOthersAreToldThePlacesThePersonsOwnStepsReach
 *
 * Where the app's sight is not total, the others are told the places the
 * lead's own steps reach: a slide the view moves the deck to itself is not
 * one, nor a step on from it, and a step that names where it ends (End) is.
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { vacant } from "./lib/serve.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { portFor } from "./lib/ports.mjs";
import { deadline } from "./lib/deadline.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const SHOTS = process.env.GRAVIEW_PRESENT_SHOTS;
const VERDICT = resolve(repoRoot, "docs/present-together.json");
const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };
let browser;
let host;
const reach = deadline({
  verdict: VERDICT,
  report,
  cleanup: async () => {
    await browser?.close();
    host?.stop();
  },
});

const TASKS = resolve(repoRoot, "packages/core/tests/document/fixtures/tasks.gdd.json");
const BASE = "/together";
const TALK = { name: "talk", title: "Our talk", attach: "task", cardinality: "many", present: true, slides: ["open", "close"] };
/** An opening with two build steps and notes, a slide for each task the seat sees, named for it, and a close: each with its planned minutes. */
const TALK_SOURCE = `graview.style(\`
  .ot-slide { box-sizing: border-box; min-height: 100vh; padding: 48px; }
  .ot-slide h2 { font-size: 3rem; margin: 0 0 16px; }
\`);
/* A button in the view that moves its deck itself: to the close. */
let lastSlide = 0;
graview.on("click", "[data-jump]", () => graview.present(lastSlide));
graview.onProps((props) => {
  const tasks = props.nodes.filter((node) => node.kind === "task");
  lastSlide = tasks.length + 1;
  graview.render(graview.html\`<div>
    <section class="ot-slide" data-slide="open" data-minutes="2" data-key="open"><h2>Opening</h2><p data-build data-key="b1">First point</p><p data-build data-key="b2">Second point</p><aside data-notes data-key="n0">Welcome everyone, then the two points.</aside><button type="button" data-jump data-key="jump">To the end</button></section>
    \${tasks.map((task) => graview.html\`<section class="ot-slide" data-slide="\${task.id}" data-minutes="1" data-key="\${task.id}"><h2>\${task.label}</h2><p>Status: \${task.status}</p><aside data-notes>Say who has \${task.label}.</aside></section>\`)}
    <section class="ot-slide" data-slide="close" data-minutes="1" data-key="close"><h2>Close</h2><aside data-notes data-key="n9">Thank them and take questions.</aside></section>
  </div>\`);
});`;
const SEATS = {
  ada: { kind: "human", id: "p1", roles: ["owner"] },
  lin: { kind: "human", id: "p3", roles: ["owner"] },
  grace: { kind: "human", id: "p2", roles: ["viewer"] },
};
const SEED = {
  nodes: [
    { id: "t1", kind: "task", label: "Write the brief", status: "todo" },
    { id: "t2", kind: "task", label: "Book the hall", status: "doing" },
    { id: "t3", kind: "task", label: "Print the flyers", status: "doing" },
    { id: "p1", kind: "person", label: "Ada" },
    { id: "p2", kind: "person", label: "Grace" },
    { id: "p3", kind: "person", label: "Lin" },
  ],
  edges: [
    { id: "e1", kind: "assigned-to", from: "t1", to: "p2" },
    { id: "e2", kind: "assigned-to", from: "t2", to: "p2" },
  ],
};
/** The task Grace's sight keeps from her. */
const HIDDEN = "Print the flyers";

async function serveHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-present-together-"));
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { registerWorkerView } from "@graview/guest/host/views";
        import { createBroadcastPresence } from "@graview/ship/browser";
        import { compileDocumentWithoutCheck } from "@graview/core/document";
        import tasks from ${JSON.stringify(TASKS)};
        const seats = ${JSON.stringify(SEATS)};
        const principal = seats[new URLSearchParams(location.search).get("seat") ?? "ada"] ?? seats.ada;
        const compiled = compileDocumentWithoutCheck({ ...tasks, pages: {} }, { today: () => "2026-09-01" });
        if (!compiled.ok) throw new Error("the document did not compile");
        window.__handle = mount(document.getElementById("app"), {
          sceneUnderPages: false,
          app: compiled.app,
          seed: ${JSON.stringify(SEED)},
          principal,
          presence: createBroadcastPresence("present-together"),
          face: "pages",
          views: (schema, registry) => {
            registerWorkerView(registry, { manifest: ${JSON.stringify(TALK)}, worker: { source: ${JSON.stringify(TALK_SOURCE)} } });
            return registry;
          },
          bar: true,
          label: "The tasks",
          heading: 1,
          height: "100%",
          fonts: false,
          studio: false,
          routing: "address",
          basePath: "${BASE}/",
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
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The tasks</title><style>body{margin:0}#app{position:relative;height:100vh}</style></head><body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    const file = join(out, path.replace(/^\/+/, ""));
    if (path.endsWith(".js") && file.startsWith(out) && existsSync(file)) {
      response.writeHead(200, { "content-type": "text/javascript" });
      response.end(readFileSync(file));
      return;
    }
    if (path === BASE || path.startsWith(`${BASE}/`)) {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(page);
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await vacant(portFor("present-together-host"));
  await new Promise((ready) => server.listen(portFor("present-together-host"), ready));
  return { stop: () => (server.close(), rmSync(out, { recursive: true, force: true })) };
}

const URL_OF = (seat) => `http://localhost:${portFor("present-together-host")}${BASE}/places/our-talk?seat=${seat}`;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${ENGINE}-together-${name}.png`) });
}

/** What a person's deck stands as now: the slide shown, its build steps shown, the count, who leads and whether they follow, and everything the page has drawn. */
const deck = (page) =>
  page.evaluate(() => {
    const dialog = document.querySelector("dialog[data-graview-present]");
    const region = dialog?.querySelector('[data-worker-view="talk"]');
    const slides = region?.shadowRoot ? [...region.shadowRoot.querySelectorAll("[data-slide]")] : [];
    const shown = slides.find((slide) => getComputedStyle(slide).display !== "none");
    const active = document.activeElement;
    const text = (testid) => document.querySelector(`[data-testid="${testid}"]`)?.textContent ?? null;
    return {
      open: dialog?.open === true,
      slides: slides.length,
      heading: shown?.querySelector("h2")?.textContent ?? null,
      built: shown ? [...shown.querySelectorAll("[data-build]")].filter((step) => getComputedStyle(step).visibility !== "hidden").length : null,
      notesShown: shown ? [...shown.querySelectorAll("[data-notes]")].some((notes) => getComputedStyle(notes).display !== "none") : null,
      count: text("present-count"),
      together: text("present-together"),
      follow: text("present-follow"),
      lead: text("present-lead"),
      keyboard: active === document.body ? "body" : active === dialog ? "deck" : (active?.getAttribute("data-testid") ?? active?.tagName.toLowerCase() ?? null),
      everything: `${document.body.innerText}\n${slides.map((slide) => slide.textContent).join("\n")}`,
    };
  });

/** Waits until a page's deck says what `want` says of it, and answers what it says then. */
async function until(page, want, timeout = 5_000) {
  await page
    .waitForFunction(
      (wanted) => {
        const dialog = document.querySelector("dialog[data-graview-present]");
        const region = dialog?.querySelector('[data-worker-view="talk"]');
        const slides = region?.shadowRoot ? [...region.shadowRoot.querySelectorAll("[data-slide]")] : [];
        const shown = slides.find((slide) => getComputedStyle(slide).display !== "none");
        const built = shown ? [...shown.querySelectorAll("[data-build]")].filter((step) => getComputedStyle(step).visibility !== "hidden").length : null;
        const together = document.querySelector('[data-testid="present-together"]')?.textContent ?? null;
        return (wanted.heading === undefined || shown?.querySelector("h2")?.textContent === wanted.heading) && (wanted.built === undefined || built === wanted.built) && (wanted.together === undefined || together === wanted.together);
      },
      want,
      { timeout },
    )
    .catch(() => {});
  return deck(page);
}

async function open(context, seat, errors) {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${seat}: ${error.message}`));
  await page.goto(URL_OF(seat));
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  await page.waitForFunction(() => (document.querySelector('dialog[data-graview-present] [data-worker-view="talk"]')?.shadowRoot?.querySelectorAll("[data-slide]").length ?? 0) > 0, null, { timeout: 30_000 });
  await page.waitForFunction(() => /^1 \/ \d+$/.test(document.querySelector('[data-testid="present-count"]')?.textContent ?? ""), null, { timeout: 10_000 });
  return page;
}

/** A key pressed in a person's deck, with the keyboard on the deck first. */
async function press(page, key) {
  await page.bringToFront();
  await page.keyboard.press(key);
}

/* `--serve`: the host page alone, for a person to open three seats by hand (`?seat=ada`, `lin`, `grace`). */
if (process.argv.includes("--serve")) {
  reach.done();
  host = await serveHost();
  process.stdout.write(`${URL_OF("ada")}\n`);
  await new Promise(() => {});
}

try {
  host = await serveHost();
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const ada = await open(context, "ada", errors);
  const grace = await open(context, "grace", errors);

  reach("aFollowerStaysOnTheLeadsSlideAndBuildStep");
  {
    await ada.click('[data-testid="present-lead"]');
    const adaLeads = await until(ada, { together: "You lead" });
    const offered = await until(grace, { together: "Ada leads" });
    await grace.click('[data-testid="present-follow"]');
    const following = await until(grace, { together: "Following Ada" });
    await shot(grace, "following");
    const steps = [];
    for (const [key, heading, built] of [
      ["ArrowRight", "Opening", 1],
      ["ArrowRight", "Opening", 2],
      ["ArrowRight", "Write the brief", 0],
      ["ArrowLeft", "Opening", 2],
      ["ArrowRight", "Write the brief", 0],
    ]) {
      await press(ada, key);
      const lead = await until(ada, { heading, built });
      const follower = await until(grace, { heading, built });
      steps.push({ key, want: { heading, built }, lead: { heading: lead.heading, built: lead.built }, follower: { heading: follower.heading, built: follower.built, keyboard: follower.keyboard } });
    }
    report.checks.aFollowerStaysOnTheLeadsSlideAndBuildStep = {
      adaLeads: { together: adaLeads.together, lead: adaLeads.lead },
      offered: { together: offered.together, follow: offered.follow, lead: offered.lead },
      following: { together: following.together, follow: following.follow, notesShown: following.notesShown },
      steps,
      ok:
        adaLeads.together === "You lead" &&
        adaLeads.lead === "Stop leading" &&
        offered.together === "Ada leads" &&
        offered.follow === "Follow Ada" &&
        offered.lead === null &&
        following.together === "Following Ada" &&
        following.notesShown === false &&
        steps.every((step) => step.lead.heading === step.want.heading && step.lead.built === step.want.built && step.follower.heading === step.want.heading && step.follower.built === step.want.built),
    };
  }

  reach("aFollowerWhoseRoleHidesASlideHoldsAndIsNeverShownIt");
  {
    const counts = { ada: (await deck(ada)).slides, grace: (await deck(grace)).slides };
    await press(ada, "ArrowRight");
    await until(ada, { heading: "Book the hall" });
    const together = await until(grace, { heading: "Book the hall" });
    await press(ada, "ArrowRight");
    const onHidden = await until(ada, { heading: HIDDEN });
    const held = await until(grace, { together: "Following Ada, on a slide not shown to you" });
    await shot(grace, "held");
    await press(ada, "ArrowRight");
    const lead = await until(ada, { heading: "Close" });
    const back = await until(grace, { heading: "Close", together: "Following Ada" });
    report.checks.aFollowerWhoseRoleHidesASlideHoldsAndIsNeverShownIt = {
      counts,
      together: { heading: together.heading, count: together.count },
      onHidden: { heading: onHidden.heading, count: onHidden.count },
      held: { heading: held.heading, together: held.together, count: held.count, saysTheHiddenTask: held.everything.includes(HIDDEN) },
      close: { lead: { heading: lead.heading, count: lead.count }, follower: { heading: back.heading, count: back.count, together: back.together } },
      ok:
        counts.ada === counts.grace + 1 &&
        together.heading === "Book the hall" &&
        onHidden.heading === HIDDEN &&
        held.heading === "Book the hall" &&
        held.together === "Following Ada, on a slide not shown to you" &&
        !held.everything.includes(HIDDEN) &&
        back.heading === "Close" &&
        back.together === "Following Ada" &&
        lead.count !== back.count,
    };
  }

  reach("aFollowerStopsFollowingAndComesBack");
  {
    await press(ada, "Home");
    await until(ada, { heading: "Opening", built: 0 });
    await until(grace, { heading: "Opening", built: 0 });
    // Grace steps herself: she stops following, and stays where she stepped as Ada moves on.
    await press(grace, "ArrowRight");
    const stepped = await until(grace, { together: "Ada leads" });
    await press(ada, "End");
    await until(ada, { heading: "Close" });
    await grace.waitForTimeout(400);
    const stayed = await deck(grace);
    // Follow brings her back to Ada's slide, and the keyboard stays on the button she pressed.
    await grace.click('[data-testid="present-follow"]');
    const back = await until(grace, { heading: "Close", together: "Following Ada" });
    report.checks.aFollowerStopsFollowingAndComesBack = {
      stepped: { heading: stepped.heading, built: stepped.built, together: stepped.together, follow: stepped.follow },
      stayed: { heading: stayed.heading, built: stayed.built, together: stayed.together },
      back: { heading: back.heading, together: back.together, follow: back.follow, keyboard: back.keyboard },
      ok:
        stepped.together === "Ada leads" &&
        stepped.follow === "Follow Ada" &&
        stayed.heading === "Opening" &&
        stayed.built === 1 &&
        back.heading === "Close" &&
        back.together === "Following Ada" &&
        back.follow === "Stop following" &&
        back.keyboard === "present-follow",
    };
  }

  const lin = await open(context, "lin", errors);
  reach("theLeadIsHandedOverToAnotherEditor");
  {
    const offered = await until(lin, { together: "Ada leads" });
    await lin.click('[data-testid="present-lead"]');
    const linLeads = await until(lin, { together: "You lead" });
    const adaFollows = await until(ada, { together: "Following Lin" });
    const graceFollows = await until(grace, { together: "Following Lin" });
    await press(lin, "ArrowRight");
    await press(lin, "ArrowRight");
    await press(lin, "ArrowRight");
    const linAt = await until(lin, { heading: "Write the brief" });
    const adaAt = await until(ada, { heading: "Write the brief" });
    const graceAt = await until(grace, { heading: "Write the brief" });
    await shot(ada, "handed-over");
    report.checks.theLeadIsHandedOverToAnotherEditor = {
      offered: { together: offered.together, lead: offered.lead },
      linLeads: { together: linLeads.together, lead: linLeads.lead },
      ada: { together: adaFollows.together, lead: adaFollows.lead, heading: adaAt.heading },
      grace: { together: graceFollows.together, lead: graceFollows.lead, heading: graceAt.heading },
      lin: { heading: linAt.heading },
      ok:
        offered.lead === "Take the lead" &&
        linLeads.together === "You lead" &&
        adaFollows.together === "Following Lin" &&
        adaFollows.lead === "Take the lead" &&
        graceFollows.together === "Following Lin" &&
        graceFollows.lead === null &&
        linAt.heading === "Write the brief" &&
        adaAt.heading === "Write the brief" &&
        graceAt.heading === "Write the brief",
    };
  }

  reach("aPresenterViewInASecondWindowStaysInStep");
  {
    await press(lin, "Home");
    await until(lin, { heading: "Opening", built: 0 });
    const [second] = await Promise.all([context.waitForEvent("page"), lin.click('[data-testid="present-presenter"]')]);
    second.on("pageerror", (error) => errors.push(`presenter: ${error.message}`));
    await second.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
    await second.waitForFunction(() => document.querySelector('[data-testid="presenter-notes"]')?.textContent?.startsWith("Welcome"), null, { timeout: 30_000 }).catch(() => {});
    /** What the presenter view shows: the slide, the notes, the next slide's heading, the timer and the pace. */
    const presenter = () =>
      second.evaluate(() => {
        const text = (testid) => document.querySelector(`[data-testid="${testid}"]`)?.textContent ?? null;
        const region = document.querySelector('dialog[data-graview-present] [data-worker-view="talk"]');
        const slides = region?.shadowRoot ? [...region.shadowRoot.querySelectorAll("[data-slide]")] : [];
        const shown = slides.find((slide) => getComputedStyle(slide).display !== "none");
        const next = document.querySelector('[data-testid="presenter-next"]');
        return {
          heading: shown?.querySelector("h2")?.textContent ?? null,
          built: shown ? [...shown.querySelectorAll("[data-build]")].filter((step) => getComputedStyle(step).visibility !== "hidden").length : null,
          notes: text("presenter-notes"),
          next: next?.shadowRoot?.querySelector("h2")?.textContent ?? null,
          nextInert: next?.hasAttribute("inert") ?? null,
          timer: text("presenter-timer"),
          pace: text("presenter-pace"),
        };
      });
    const opened = await presenter();
    await shot(second, "presenter-view");
    // A second window of Lin's is a figure of its own that leads nothing: Lin still leads, and Grace still follows her.
    await second.waitForTimeout(1_000);
    const linStill = await deck(lin);
    const graceStill = await deck(grace);
    const sessions = await Promise.all([lin, second].map((one) => one.evaluate(() => sessionStorage.getItem(window.name.startsWith("graview-presenter:") ? `graview:session:${window.name}` : "graview:session"))));
    // Lin steps in her deck: the presenter view moves with her.
    await press(lin, "ArrowRight");
    await press(lin, "ArrowRight");
    await press(lin, "ArrowRight");
    await until(lin, { heading: "Write the brief" });
    await second.waitForFunction(() => document.querySelector('[data-testid="presenter-notes"]')?.textContent === "Say who has Write the brief.", null, { timeout: 5_000 }).catch(() => {});
    const followedLin = await presenter();
    // A key in the presenter view steps Lin's deck, and Grace follows through it.
    await press(second, "ArrowRight");
    const linMoved = await until(lin, { heading: "Book the hall" });
    const graceMoved = await until(grace, { heading: "Book the hall" });
    await second.waitForFunction(() => document.querySelector('[data-testid="presenter-notes"]')?.textContent === "Say who has Book the hall.", null, { timeout: 5_000 }).catch(() => {});
    const stepped = await presenter();
    await second.waitForTimeout(1_100);
    const later = await presenter();
    report.checks.aPresenterViewInASecondWindowStaysInStep = {
      opened,
      followedLin,
      stepped,
      lin: { heading: linMoved.heading },
      grace: { heading: graceMoved.heading, together: graceMoved.together },
      timer: { then: stepped.timer, later: later.timer },
      stillLeads: { lin: linStill.together, grace: graceStill.together, sessions },
      ok:
        linStill.together === "You lead" &&
        graceStill.together === "Following Lin" &&
        sessions[1] !== null && sessions[1] !== sessions[0] &&
        opened.heading === "Opening" &&
        opened.notes === "Welcome everyone, then the two points." &&
        opened.next === "Write the brief" &&
        /^\d+:\d\d$/.test(opened.timer ?? "") &&
        typeof opened.pace === "string" &&
        opened.pace.includes("planned") &&
        followedLin.heading === "Write the brief" &&
        followedLin.notes === "Say who has Write the brief." &&
        followedLin.next === "Book the hall" &&
        linMoved.heading === "Book the hall" &&
        graceMoved.heading === "Book the hall" &&
        stepped.heading === "Book the hall" &&
        stepped.notes === "Say who has Book the hall." &&
        later.timer !== stepped.timer,
    };
    await second.close();
  }

  reach("theOthersAreToldThePlacesThePersonsOwnStepsReach");
  {
    await press(lin, "Home");
    await until(lin, { heading: "Opening", built: 0 });
    const start = { ada: await until(ada, { heading: "Opening", built: 0 }), grace: await until(grace, { heading: "Opening", built: 0 }) };
    // The view's own button moves Lin's deck to the close: those following stay on her own place.
    await lin.click('dialog[data-graview-present] [data-jump]');
    const jumped = await until(lin, { heading: "Close" });
    await grace.waitForTimeout(800);
    const afterJump = { ada: await deck(ada), grace: await deck(grace) };
    // A step back from there is not said either.
    await press(lin, "ArrowLeft");
    const back = await until(lin, { heading: HIDDEN });
    await grace.waitForTimeout(800);
    const afterBack = { ada: await deck(ada), grace: await deck(grace) };
    // End names where it goes: followed again.
    await press(lin, "End");
    await until(lin, { heading: "Close" });
    const ended = { ada: await until(ada, { heading: "Close" }), grace: await until(grace, { heading: "Close" }) };
    report.checks.theOthersAreToldThePlacesThePersonsOwnStepsReach = {
      start: { ada: start.ada.heading, grace: start.grace.heading },
      jumped: jumped.heading,
      afterJump: { ada: afterJump.ada.heading, adaTogether: afterJump.ada.together, grace: afterJump.grace.heading, graceTogether: afterJump.grace.together },
      back: back.heading,
      afterBack: { ada: afterBack.ada.heading, grace: afterBack.grace.heading },
      ended: { ada: ended.ada.heading, grace: ended.grace.heading, graceTogether: ended.grace.together },
      ok:
        start.ada.heading === "Opening" &&
        start.grace.heading === "Opening" &&
        jumped.heading === "Close" &&
        afterJump.ada.heading === "Opening" &&
        afterJump.grace.heading === "Opening" &&
        afterJump.grace.together === "Following Lin" &&
        back.heading === HIDDEN &&
        afterBack.ada.heading === "Opening" &&
        afterBack.grace.heading === "Opening" &&
        ended.ada.heading === "Close" &&
        ended.grace.heading === "Close" &&
        ended.grace.together === "Following Lin",
    };
  }

  reach.done();
  report.pageErrors = errors;
  report.passed = Object.values(report.checks).every((check) => check.ok) && errors.length === 0;
} catch (error) {
  reach.done();
  if (!report.checks[reach.at()]) report.checks[reach.at()] = { ok: false, stopped: String(error) };
  report.stoppedAt = reach.at();
  report.error = String(error);
  report.passed = false;
} finally {
  await browser?.close();
  host?.stop();
}

writeFileSync(VERDICT, `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report.checks, null, 1)}\n\nwrote docs/present-together.json\n`);
process.exit(report.passed ? 0 : 1);
