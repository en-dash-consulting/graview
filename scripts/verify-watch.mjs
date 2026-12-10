#!/usr/bin/env node
/**
 * The watch, made to fire.
 *
 * A rule that never fires is indistinguishable from a rule that cannot.
 * This builds one page per rule that breaks it on purpose, and one that
 * keeps every rule, and asks the watch (lib/watch.mjs) what it saw: each
 * rule must name its page, and the clean page must name nothing.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINES, engineName, launchEngine } from "./lib/engine.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { takeViolations } from "./lib/watch.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const engine = engineName();

/*
 * app-drew-nothing (found fixing the Nightly's engines leg, #330): the
 * gauntlet's page module awaited openStore at its top level, the await
 * rejected with QuotaExceededError, and WebKit said nothing — no pageerror,
 * no error or unhandledrejection on the window, and import() of the same
 * module resolves — so the watch passed a blank page. The app's root is
 * what says so in every engine. And nothing where the module's await
 * resolves and then draws, nor on a harness's own host page whose mount
 * point waits to be mounted into. In all three engines, since it is
 * WebKit's silence the rule is for: three tabs side by side, held until the
 * rule has spoken. The other two engines go first, so the watch's report
 * keeps this harness's own engine's name (the chain reads it by that name).
 */
const modules = {
  "/rejects.js": `await new Promise((_, reject) => setTimeout(() => reject(new DOMException("The quota has been exceeded.", "QuotaExceededError")), 50));
document.getElementById("root").textContent = "Loans";`,
  "/draws.js": `await new Promise((resolve) => setTimeout(resolve, 600));
document.getElementById("root").innerHTML = "<main><h1>Loans</h1></main>";`,
};
const ROOTED = {
  rejected: `<div id="root"></div><script type="module" src="/rejects.js"></script>`,
  resolved: `<div id="root"></div><script type="module" src="/draws.js"></script>`,
  host: `<main><h1>A host page</h1><div id="app"></div></main>`,
};
const drewNothingIn = async (launched) => {
  const tabs = await Promise.all(
    Object.keys(ROOTED).map(async (which) => {
      const tab = await launched.newPage();
      await tab.route("http://drawn.test/**", (route) => {
        const path = new URL(route.request().url()).pathname;
        return route.fulfill(
          modules[path] ? { contentType: "text/javascript", body: modules[path] } : { contentType: "text/html", body: `<!doctype html><html><body>${ROOTED[which]}</body></html>` },
        );
      });
      await tab.goto(`http://drawn.test/${which}`);
      await tab.waitForLoadState("load");
      return tab;
    }),
  );
  await tabs[0].waitForTimeout(9000);
  const found = takeViolations().filter((v) => v.rule === "app-drew-nothing");
  for (const tab of tabs) await tab.context().close();
  return Object.fromEntries(Object.keys(ROOTED).map((which) => [which, found.filter((v) => v.at === which).map((v) => v.detail)]));
};
const drewNothing = {};
for (const other of ENGINES.filter((name) => name !== engine)) {
  const launched = await launchEngine(other);
  drewNothing[other] = await drewNothingIn(launched);
  await launched.close();
}

const browser = await launchEngine(engine);
const page = await browser.newPage();
const settle = () => page.waitForTimeout(2800);
/*
 * THE STRIP'S HALF, PLAYED BY THE FRAMEWORK ITSELF (carried from W-228 and
 * W-238): a store and the press the scene's strip makes — the act's preview
 * first, then its apply — bundled from the workspace's sources, so the claim
 * below holds the code that tells the watch, not a page pretending to.
 */
const strip = await createRequire(import.meta.url)("esbuild").build({
  stdin: {
    contents: `
      import { bindSchema, createSchema, defineNode, nodeRef, Store, z } from "@graview/core";
      import { applyAffordance, previewAffordance } from "@graview/tools";
      const loan = defineNode("loan", { fields: z.object({ label: z.string(), late: z.boolean() }), plural: "Loans", label: (node) => node.label });
      const schema = createSchema([loan]);
      const { defineMutation } = bindSchema(schema);
      const giveBack = defineMutation("give-back", {
        title: "Check it back in",
        subject: { kinds: ["loan"], arg: "loanId" },
        writes: ["late"],
        input: z.object({ loanId: nodeRef(["loan"]), note: z.string().min(3).optional() }),
        apply: (ctx, args) => void ctx.patchNode(args.loanId, { late: false }),
      });
      const store = new Store({ schema, mutations: [giveBack], snapshot: { nodes: [{ id: "l1", kind: "loan", label: "Hammer drill", late: true }], edges: [] } });
      const seat = { kind: "human", id: "staff:tomas", roles: [] };
      // Offered whole, with an argument its act's input refuses: the strip's preview refuses before the apply.
      const offer = { id: "invariant:on-time:give-back", mutation: "give-back", label: "Check it back in", args: { loanId: "l1", note: 7 }, open: [] };
      const press = (affordance, extra) => {
        try {
          previewAffordance(store, affordance, extra, { pressed: { author: seat } });
          applyAffordance(store, affordance, extra, { author: seat });
        } catch {
          // Said in the strip; what the watch hears is the claim.
        }
      };
      // Working out what to offer, before anything is pressed: a preview that is not a press tells nothing.
      try { previewAffordance(store, offer); } catch {}
      document.getElementById("offer").addEventListener("click", () => press(offer, {}));
      document.querySelector("form").addEventListener("submit", (event) => {
        event.preventDefault();
        press({ ...offer, args: { loanId: "l1" } }, { note: document.getElementById("typed").value });
      });
    `,
    resolveDir: repoRoot,
    loader: "ts",
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
  plugins: [graviewSources(repoRoot)],
  logLevel: "silent",
});
/* Served, not setContent: the watch is an init script, and only a navigation runs one. */
let served = "";
await page.route("http://watch.test/**", (route) =>
  route.request().url().endsWith("/strip.js")
    ? route.fulfill({ contentType: "text/javascript", body: strip.outputFiles[0].text })
    : route.fulfill({ contentType: "text/html", body: served }),
);
let visit = 0;
const show = async (html) => {
  served = `<!doctype html><html><body>${html}</body></html>`;
  await page.goto(`http://watch.test/${++visit}`);
};

/* The store's half, played by the page: what @graview/core tells a watching harness. */
const learn = () =>
  page.evaluate(() =>
    window.__graviewWatch.learn({ ids: ["deal", "close-deal", "sales-manager", "closedAt", "user-priya"], words: ["Close the deal", "Deals"] }),
  );

const checks = {};

/* keyboard-lands-nowhere: Escape closes a popover by removing it, and nothing takes the keyboard. */
await show(`<main><button id="opener">Open</button><div id="pop"><button id="inside">Close</button></div></main>
<script>document.getElementById("inside").addEventListener("keydown", (e) => { if (e.key === "Escape") document.getElementById("pop").remove(); });</script>`);
await page.focus("#inside");
await page.keyboard.press("Escape");
await settle();
checks.theKeyboardLeftOnBodyIsCaught = takeViolations().some((v) => v.rule === "keyboard-lands-nowhere" && v.detail.startsWith("Escape"));

/*
 * keyboard-lands-nowhere, and what a harness or a person did after: a press
 * that left the keyboard on its control is not charged with the harness
 * taking it off (a blur it says it makes, a press on the page's heading)
 * before the watch looked. A press that dropped it is still caught when a
 * press elsewhere follows: the keyboard was already on nothing.
 */
await show(`<main><h1>Heading</h1><button id="kept">Keep</button><button id="taken">Take</button><div id="pop"><button id="dropped">Close</button></div></main>
<script>document.getElementById("dropped").addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("pop").remove(); });</script>`);
await page.focus("#kept");
await page.keyboard.press("Enter");
await page.evaluate(() => {
  window.__graviewWatch.leave?.();
  document.activeElement.blur();
});
await page.focus("#taken");
await page.keyboard.press("Enter");
await page.click("h1");
await settle();
const movedOn = takeViolations().filter((v) => v.rule === "keyboard-lands-nowhere");
checks.aKeyboardTheHarnessMovedIsNotCharged = movedOn.length === 0;
await page.focus("#dropped");
await page.keyboard.press("Enter");
await page.click("h1");
await settle();
checks.aKeyboardDroppedBeforeAPressElsewhereIsCaught = takeViolations().some((v) => v.rule === "keyboard-lands-nowhere" && v.detail.startsWith("Enter on <button") && v.detail.includes("Close"));
/* A drop that comes late, after a press that never moved the keyboard (its mousedown prevented): still the Enter's. */
await show(`<main><button id="still">Bold</button><div id="later"><button id="slow">Close slowly</button></div></main>
<script>document.getElementById("still").addEventListener("mousedown", (e) => e.preventDefault());
document.getElementById("slow").addEventListener("keydown", (e) => { if (e.key === "Enter") setTimeout(() => document.getElementById("later").remove(), 300); });</script>`);
await page.focus("#slow");
await page.keyboard.press("Enter");
await page.click("#still");
await settle();
checks.aLateDropAfterAPressThatMovedNothingIsCaught = takeViolations().some((v) => v.rule === "keyboard-lands-nowhere" && v.detail.includes("Close slowly"));

/* machine-words-shown: an act's name on a button, and a field key in a tooltip. */
await show(`<main><button>close-deal</button><span title="closedAt">09:00</span><p>Close the deal — a sales manager can.</p><code>close-deal</code></main>`);
await learn();
await settle();
const shown = takeViolations().filter((v) => v.rule === "machine-words-shown");
checks.anActsNameAsTextIsCaught = shown.some((v) => v.detail.includes('"close-deal" is shown as text'));
checks.aFieldKeyReadOutIsCaught = shown.some((v) => v.detail.includes('"closedAt" is read out in title'));
checks.codeIsNotPeopleText = shown.length === 2;

/* machine-words-shown, the key's own words: "Vin" over a field the kind calls "VIN", "suv" where the record says "SUV". */
await show(`<main><form><label><span>Vin *</span><input></label><label><span>Body style</span><select><option>suv</option><option>Saloon</option></select></label></form><p>The vin is on the windscreen.</p></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: ["vin"], words: ["VIN"], unsaid: ["Vin", "suv", "Suv"] }));
await settle();
const plain = takeViolations().filter((v) => v.rule === "machine-words-shown").map((v) => v.detail);
checks.aKeysOwnWordsAreCaught = plain.some((d) => d.startsWith('"Vin" is shown')) && plain.some((d) => d.startsWith('"suv" is shown'));
checks.aWordInASentenceIsNotAKey = plain.length === 2;

/* One store's key is another's declared word: the studio's "people" flag says "People", and the app it edits calls its people "People". */
await show(`<main><h2><span>People</span></h2></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: ["people"], words: ["stands for the people"], unsaid: ["People"] }));
await page.evaluate(() => window.__graviewWatch.learn({ ids: ["user"], words: ["People"], unsaid: [] }));
await settle();
checks.aWordAnotherStoreDeclaresIsNotAKey = takeViolations().filter((v) => v.rule === "machine-words-shown").length === 0;

/* Shown though not spoken: a kind's id on a card's tag that screen readers skip is still read by eye. */
await show(`<main><div role="group" aria-label="2024 Kia Sportage"><span aria-hidden="true">vehicle</span><span aria-hidden="true">close-deal</span></div></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: ["vehicle", "close-deal"], words: ["Car"], unsaid: ["vehicle"] }));
await settle();
const tagged = takeViolations().filter((v) => v.rule === "machine-words-shown").map((v) => v.detail);
checks.shownThoughNotSpokenIsCaught = tagged.some((d) => d.startsWith('"vehicle"')) && tagged.some((d) => d.startsWith('"close-deal"'));

/* machine-words-shown, a record's minted id (the twelfth walk): in a closed picker's options too; a kind said in a sentence is not one. */
await show(`<main><form><label><span>Film</span><select><option>—</option><option>Small Harbor · film:small-harbor</option></select></label></form><p>A film: something the festival keeps.</p></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [], kinds: ["film", "venue"] }));
await settle();
const minted = takeViolations().filter((v) => v.rule === "machine-words-shown").map((v) => v.detail);
checks.aRecordsIdInAPickerIsCaught = minted.length === 1 && minted[0].startsWith('"film:small-harbor" is shown');

/* offered-then-refused by the act's own input (the twelfth walk): a press on an offer is caught; a form a person filled wrongly is not. */
await show(`<main><button id="offer">Schedule Under Weather</button><form><input id="typed"><button id="send">Schedule</button></form></main>
<script>document.querySelector("form").addEventListener("submit", (e) => e.preventDefault());</script>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await page.click("#offer");
await page.evaluate(() => window.__graviewWatch.refusedInput({ mutation: "schedule", message: "venueId: expected string", author: "staff:tomas" }));
await page.click("#send");
await page.evaluate(() => window.__graviewWatch.refusedInput({ mutation: "schedule", message: "startsAt: expected string", author: "staff:tomas" }));
await settle();
const refusedByInput = takeViolations().filter((v) => v.rule === "offered-then-refused").map((v) => v.detail);
checks.anOfferItsInputRefusesIsCaught = refusedByInput.length === 1 && refusedByInput[0].includes("its own input refused it: venueId");

/*
 * offered-then-refused by the act's own input, in the strip's preview
 * (carried from W-228 and W-238): the scene's strip previews a press before
 * it applies it, so the input refused it there and the store never told the
 * watch. A press on the offer is caught; the same act answered wrongly in
 * its form is not; and a preview before any press tells nothing.
 */
await show(`<main><button id="offer">Check it back in</button><form><input id="typed" value="ok"><button id="send">Check it back in</button></form></main><script type="module" src="/strip.js"></script>`);
await page.waitForFunction(() => document.querySelector("#offer") !== null);
await page.waitForLoadState("load");
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await page.click("#offer");
await page.click("#send");
await settle();
const refusedInTheStrip = takeViolations().filter((v) => v.rule === "offered-then-refused").map((v) => v.detail);
checks.aPressTheStripsPreviewRefusesIsCaught = refusedInTheStrip.length === 1 && refusedInTheStrip[0].includes('reached "give-back"') && refusedInTheStrip[0].includes("its own input refused it: note");

/* shown-what-is-not-theirs: a customer the seat may not see, named on the page; a name it may see is not. */
await show(`<main><h1>Cars</h1><p>Shortlisted by Freya Davies</p><p>Signed in as Bethan Okonkwo</p></main>`);
await page.evaluate(() => window.__graviewWatch.unseen({ words: ["Freya Davies", "freya.davies1@mail.example"] }));
await settle();
const exposed = takeViolations().filter((v) => v.rule === "shown-what-is-not-theirs").map((v) => v.detail);
checks.aRecordTheSeatMayNotSeeIsCaught = exposed.length === 1 && exposed[0].startsWith('"Freya Davies"');

/* Two surfaces, two seats: a name one of them may see is not caught on the page they share. */
await show(`<main><section aria-label="As the store"><p>Shortlisted by Freya Davies</p></section><section aria-label="As Bethan"><p>Signed in as Bethan Okonkwo</p></section></main>`);
await page.evaluate(() => {
  window.__graviewWatch.unseen({ words: ["Freya Davies"], from: "bethan" });
  window.__graviewWatch.unseen({ words: [], from: "store" });
});
await settle();
checks.whatOneSeatMaySeeIsNotCaughtBesideAnother = takeViolations().filter((v) => v.rule === "shown-what-is-not-theirs").length === 0;

/* A seat switcher names the people one may sit as; that is not showing their record. */
await show(`<main><div role="group" aria-label="Seat"><button type="button">Aiyana Whitehorse, volunteer</button></div><p>Shortlisted by Freya Davies</p></main>`);
await page.evaluate(() => window.__graviewWatch.unseen({ words: ["Aiyana Whitehorse", "Freya Davies"] }));
await settle();
const seated = takeViolations().filter((v) => v.rule === "shown-what-is-not-theirs").map((v) => v.detail);
checks.aSeatToTakeIsNotARecordShown = seated.length === 1 && seated[0].startsWith('"Freya Davies"');

/* breaks-at-width: a page wider than its window. */
await page.setViewportSize({ width: 390, height: 800 });
await show(`<main><p style="white-space:nowrap">ravi.robertson63@mail.example-and-a-long-unbroken-word-past-the-edge-of-a-phone</p></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
checks.aPageThatScrollsSidewaysIsCaught = takeViolations().some((v) => v.rule === "breaks-at-width");
await page.setViewportSize({ width: 1280, height: 800 });

/*
 * target-too-small: two 22-pixel controls side by side — the districts'
 * "open" at a phone's width, the eighth walk — and none where the same small
 * control stands alone, or is a link in a sentence.
 */
await show(`<main><span><button style="all:unset;width:22px;height:22px;display:inline-block">open</button><button style="all:unset;width:22px;height:22px;display:inline-block">open</button></span></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
const crowded = takeViolations().filter((v) => v.rule === "target-too-small");
await show(`<main><button style="all:unset;width:22px;height:22px;display:inline-block">open</button><p style="margin-top:40px">Read <a href="#more">more</a> about it.</p></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
const alone = takeViolations().filter((v) => v.rule === "target-too-small");
checks.aTargetTooSmallIsCaught = crowded.length > 0 && alone.length === 0;

/*
 * control-covered: a raised chip standing over the arranging line's "Sort"
 * (the rota, the tenth walk) — and nothing where a menu was opened over the
 * same control on purpose, or where the chip stands clear of it.
 */
const chipOver = (top) =>
  `<main style="position:relative;padding:40px"><div style="padding-top:20px"><button style="width:80px;height:28px">Sort</button><button style="width:80px;height:28px">Filter</button></div>
<div style="position:absolute;left:30px;top:${top}px;background:#fff;padding:4px"><button style="width:90px;height:26px">Shifts ×</button></div></main>`;
await show(chipOver(52));
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
const standsOver = takeViolations().filter((v) => v.rule === "control-covered");
await show(chipOver(0));
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
const standsClear = takeViolations().filter((v) => v.rule === "control-covered");
await show(`<main style="position:relative;padding:40px"><button style="width:80px;height:28px">Sort</button>
<div role="menu" style="position:absolute;left:30px;top:30px;background:#fff;padding:4px"><button role="menuitem" style="width:120px;height:40px">Sort by name</button></div></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
const openedOver = takeViolations().filter((v) => v.rule === "control-covered");
/*
 * And nothing under a bar stuck to the top of the page, at the page's foot:
 * graview.dev's long version at 900 wide, scrolled to its end, with
 * "Chapter fourteen" under the lower half of the sticky rail. Scrolling
 * back up brings it out; it was said to be covered because the link in
 * the rail had its middle lower than the chapter's.
 */
await show(`<div style="position:sticky;top:0;height:150px;background:#fff;z-index:1"><a href="#a" style="position:absolute;left:20px;top:110px;display:block;width:200px;height:30px">The garden, grown</a></div>
<main style="margin:0"><div style="height:2400px"></div><p style="margin:0;padding-left:20px"><a href="#b" style="display:inline-block;height:24px;width:140px">Chapter fourteen</a></p><div style="height:676px"></div></main>`);
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
// Scrolled to its end, and then the page changes there, as a chapter mounting at the foot does.
await page.evaluate(() => {
  window.scrollTo({ top: 1e6, behavior: "instant" });
  document.querySelector("main").setAttribute("title", "The long version");
});
await settle();
const stuckAtTheTop = takeViolations().filter((v) => v.rule === "control-covered");
checks.aControlCoveredByAnotherIsCaught = standsOver.length > 0 && standsOver[0].detail.includes("Sort") && standsClear.length === 0 && openedOver.length === 0 && stuckAtTheTop.length === 0;

/*
 * card-wider-than-screen: seedbed's plot card on a phone, two columns of 200
 * and 220 pixels in a card 293 wide, its relationships cut off past the
 * screen (the tenth walk) — and nothing where the wide part is a scroller.
 */
await page.setViewportSize({ width: 390, height: 800 });
const plotCard = (scrolls) =>
  `<main><div data-graview-primitive="panel" data-graview-variant="card" style="width:293px;margin-left:24px;overflow:hidden"><h2>Plot 1</h2>
<div style="${scrolls ? "overflow-x:auto" : ""}"><div style="display:grid;grid-template-columns:200px 220px;gap:34px"><div>Beds 4</div><div>Who looks after it: June</div></div></div></div></main>`;
await show(plotCard(false));
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
const cutOff = takeViolations().filter((v) => v.rule === "card-wider-than-screen");
await show(plotCard(true));
await page.evaluate(() => window.__graviewWatch.learn({ ids: [], words: [] }));
await settle();
const scrolled = takeViolations().filter((v) => v.rule === "card-wider-than-screen");
checks.aCardWiderThanItsScreenIsCaught = cutOff.length > 0 && scrolled.length === 0;
await page.setViewportSize({ width: 1280, height: 800 });

/* offered-then-refused: the store refused a press. */
await show(`<main><button>Close the deal</button></main>`);
await page.evaluate(() => window.__graviewWatch.refused({ mutation: "close-deal", kind: "deal", message: "Not permitted", author: "user-priya" }));
await settle();
checks.aRefusedPressIsCaught = takeViolations().some((v) => v.rule === "offered-then-refused" && v.detail.includes("close-deal"));

/* app-drew-nothing, judged in every engine (set up above). */
drewNothing[engine] = await drewNothingIn(browser);
const everyEngine = (holds) => Object.values(drewNothing).every(holds);
checks.aPageWhoseModuleRejectedIsCaught = everyEngine((seen) => seen.rejected.length === 1 && seen.rejected[0].includes('id="root"'));
checks.anAppThatDrewAfterItsAwaitIsNotCaught = everyEngine((seen) => seen.resolved.length === 0);
checks.aHostPagesEmptyMountIsNotCaught = everyEngine((seen) => seen.host.length === 0);

/* The clean page: focus moves back to the opener, every name is in words. */
await show(`<main><button id="opener">Open</button><div id="pop"><button id="inside">Close the deal</button></div><p>Deals</p></main>
<script>document.getElementById("inside").addEventListener("keydown", (e) => { if (e.key === "Escape") { document.getElementById("pop").remove(); document.getElementById("opener").focus(); } });</script>`);
await learn();
await page.focus("#inside");
await page.keyboard.press("Escape");
await settle();
const clean = takeViolations();
checks.aCleanPageNamesNothing = clean.length === 0;

await browser.close();
const passed = Object.values(checks).every(Boolean);
const report = { at: new Date().toISOString(), engine, checks, drewNothing, ...(clean.length ? { cleanPageSaw: clean } : {}), passed };
mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/watch-check.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, ok] of Object.entries(checks)) process.stdout.write(`${ok ? "ok  " : "FAIL"} ${name}\n`);
process.stdout.write(passed ? "the watch fires on every rule and nowhere else\n" : "the watch does not hold\n");
process.exit(passed ? 0 : 1);
