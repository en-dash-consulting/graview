#!/usr/bin/env node
/**
 * Getting somewhere, and getting back.
 *
 * Traveling is a double click, and the screen you land on is the one nobody
 * designs: you arrived by accident as often as on purpose, and the first thing
 * you want is out. Every stop here is a URL, so back and forward are the
 * browser's. The bar drew them again as ← and → for a while; it is the one
 * app bar now, on the scene as in an embed, and the browser's own back and
 * forward are the way — so this walks them, and holds that the stops they
 * walk are the ones a person made, and that the bar draws no arrows of its
 * own beside the browser's.
 *
 * This walks it in a real browser, because history is not something static
 * rendering has an opinion about.
 *
 *   node scripts/verify-navigation.mjs [--headed]
 *
 * Writes docs/navigation.json.
 */
import { openFind } from "./lib/bar.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deadline, judgedWhole } from "./lib/deadline.mjs";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { serving } from "./lib/serve.mjs";
import { unfold } from "./lib/menu-more.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { settled } from "./lib/settled.mjs";
import { takeKeyboardOff } from "./lib/leave.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();

/**
 * The app this harness drives — borrowed if a dev server is already holding
 * the port, started and owned otherwise. See `lib/serve.mjs`: spawning a
 * second vite blindly meant every harness died with "vite did not start"
 * whenever anyone had the app open.
 */
function startVite(name, port) {
  return serving(name, port, repoRoot);
}

const report = { at: new Date().toISOString(), engine: ENGINE, steps: [], checks: {} };
let browser;
let vite;
const reach = deadline({ verdict: resolve(repoRoot, "docs/navigation.json"), report, cleanup: () => Promise.all([browser?.close(), vite?.stop()]) });

const where = (page) => page.evaluate(() => window.location.hash);
const note = async (page, step) =>
  report.steps.push({
    step,
    url: await where(page),
    arrows: await page.evaluate(() => document.querySelector('[data-testid="backtrack"]') !== null),
    trail: await page.evaluate(
      () => document.querySelector('nav[aria-label="View"]')?.textContent?.trim() ?? null,
    ),
    // Each relation's caption, as drawn over the band — once each (W-095).
    captions: await page.evaluate(() =>
      [...document.querySelectorAll("[data-graview-relation]")].map((el) => el.textContent.trim()),
    ),
  });

/*
 * THE STEPS, in the order the run takes them. Each writes its claims into
 * `report`; the run below calls them in the order they always ran, on the
 * one page where a step goes on from where the last one left it.
 */

/** Travel by double click, deeper through a pick target, back twice and forward once by the browser's own arrows, and Escape home: each stop noted as it is reached. */
async function walkingThereAndBack(page) {
  await page.goto(`${at("todo")}/scene/?today=2026-09-01`, { waitUntil: "load" });
  await page.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  await page.waitForTimeout(900);
  await note(page, "landed");

  // Travel: the double click, and the screen it lands on.
  await page.dblclick('[data-graview-pick="t-deposit"]');
  await page.waitForTimeout(800);
  await note(page, "traveled");

  /*
   * Travel again, deeper — through a PICK TARGET rather than a card.
   *
   * Double-clicking a card with no pick target inside it zooms it in close,
   * which is a different move with a different meaning ("give this the
   * room") — and an ordinary stop like any other. Traveling is following a
   * thing the view nominated, and that is what a chain of stops is made of.
   */
  const onward = await page.evaluate(
    () =>
      [...document.querySelectorAll("[data-graview-pick]")]
        .map((el) => el.getAttribute("data-graview-pick"))
        .find((id) => id?.startsWith("reason")) ?? null,
  );
  if (onward) {
    await page.dblclick(`[data-graview-pick="${onward}"]`);
    await page.waitForTimeout(800);
    await note(page, "traveled again");
  }
  report.wentDeeper = onward !== null;

  // And back, twice, by the browser's own back.
  await page.goBack();
  await page.waitForTimeout(600);
  await note(page, "back once");
  await page.goBack();
  await page.waitForTimeout(600);
  await note(page, "back twice");

  // And forward one.
  await page.goForward();
  await page.waitForTimeout(600);
  await note(page, "forward once");

  // And Escape gets you home: the focused record's own card names it, so no crumb repeats it over the picture.
  await page.locator("main").focus().catch(() => {});
  // Escape backs out a step at a time — the selection first, then the focus — so it is pressed until it has left the record, at most three times.
  for (let press = 0; press < 3 && (await where(page)).includes("focus=t-deposit"); press++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
  }
  await note(page, "home by escape");
}

/*
 * WHAT A CLAIM READS, ONCE IT IS THERE. A fixed 1.2 s after the page was
 * ready read the week's lines before a CPU four times slower had measured
 * the cards they join (GRAVIEW_SLOW=4): the scene is waited on until it
 * has stopped moving, and then until what the claim looks for is drawn,
 * or fifteen seconds have gone, when the claim reads what is there and
 * fails by name.
 */
async function drawnWith(page, drawn) {
  await page.waitForSelector(".graview-ground[data-graview-settled]", { timeout: 15_000 }).catch(() => {});
  await page.waitForFunction(drawn, undefined, { timeout: 15_000 }).catch(() => {});
}

/*
 * A VIEW THAT DRAWS BOTH ENDS HAS DRAWN THE RELATION. With the lists in
 * focus and every task raised, each task is drawn inside its list; a line
 * from the list column to the same task's chip says nothing the column
 * does not. Twelve of them over the panel were the picture Nick sent.
 */
async function aViewThatDrawsBothEnds(page) {
  await page.goto(`${at("todo")}/scene/?today=2026-09-01#focus=aggregate%3Alist&relation=task`, { waitUntil: "load" });
  await page.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  await drawnWith(page, () => document.querySelectorAll('[data-graview-plane="1"]').length >= 12 && document.querySelectorAll('[data-graview-view="aggregate:list"] [data-graview-pick^="t-"]').length >= 12);
  report.restated = await page.evaluate(() => ({
    holds: document.querySelectorAll('[data-graview-connector="holds"]').length,
    chips: document.querySelectorAll('[data-graview-plane="1"]').length,
    inside: document.querySelectorAll('[data-graview-view="aggregate:list"] [data-graview-pick^="t-"]').length,
  }));
  await note(page, "lists with every task raised");

  // The other way round: the week in focus, the lists raised as cards. A card
  // summarizing its members as chips has not drawn the relation between the
  // week's entries and itself; every entry keeps its line to its list.
  await page.goto(`${at("todo")}/scene/?today=2026-09-01#focus=aggregate%3Atask&relation=list`, { waitUntil: "load" });
  await page.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  await drawnWith(page, () => {
    const entries = document.querySelectorAll('[data-graview-view="aggregate:task"] [data-graview-pick^="t-"]').length;
    return entries >= 9 && document.querySelectorAll('[data-graview-connector="holds"]').length >= entries;
  });
  report.restated = {
    ...report.restated,
    entries: await page.evaluate(() => document.querySelectorAll('[data-graview-view="aggregate:task"] [data-graview-pick^="t-"]').length),
    weekLines: await page.evaluate(() => document.querySelectorAll('[data-graview-connector="holds"]').length),
  };
  await note(page, "the week with the lists raised");
}

/*
 * The altitude control is a TOGGLE, and says which way it goes.
 *
 * "Graview" from the ground, "Focus" from altitude, aria state agreeing
 * with the word — and the mark morphs between its two states on the
 * scene's own curve rather than being swapped. Sampled mid-transition on
 * the way back down: a mark caught between its states is morphing; one
 * already at its end is cutting. Which of those is RIGHT depends on the
 * engine: where the property registers, the scene morphs and so must the
 * mark; where it cannot, the scene cuts and the mark must cut with it.
 */
async function theAltitudeControlIsAToggle(page) {
  const control = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-testid="overview"]');
      if (!el) return null;
      const wing = el.querySelector(".graview-altitude-mark-wing");
      return {
        label: el.textContent.trim(),
        pressed: el.getAttribute("aria-pressed"),
        name: el.getAttribute("aria-label"),
        wingOpacity: wing ? Number(getComputedStyle(wing).opacity) : null,
        registered: typeof globalThis.CSSPropertyRule !== "undefined",
      };
    });
  report.control = { ground: await control() };
  await page.click('[data-testid="overview"]');
  await page.waitForTimeout(900);
  // A starved runner is still on the way at 900 ms (0.54 on the nightly's GPU leg): the state is read once the mark has arrived.
  await page
    .waitForFunction(() => {
      const wing = document.querySelector('[data-testid="overview"] .graview-altitude-mark-wing');
      return !wing || Number(getComputedStyle(wing).opacity) < 0.02;
    }, null, { timeout: 5000 })
    .catch(() => {});
  report.control.altitude = await control();
  /*
   * MIDWAY IS A FRAME CAUGHT ON THE WAY, not whatever stood 300 ms after
   * the press. On the nightly's runner, three harnesses side by side, the
   * reading at 300 ms came before the morph began (0 on the GPU leg) or
   * after it was nearly done (0.72 on the DOM leg), and the reading at a
   * second was still on its way (0.36): the same morph, read at moments a
   * starved machine had moved. Every frame from the press until the mark
   * settles is read, and the one nearest halfway is midway; ground again
   * is the mark once it has stopped moving, or after four seconds.
   */
  /*
   * AND THE TRANSITION ITSELF, heard rather than sampled. A runner that drew
   * no frame between the two states (docs/flakes.json, 0.1.35's branch
   * Nightly) read a morph as a cut; the browser says a transition of the
   * altitude began however few frames it then draws.
   */
  await page.evaluate(() => {
    const control = document.querySelector('[data-testid="overview"]');
    globalThis.__altitudeTransition = false;
    control?.addEventListener("transitionrun", (event) => {
      if (event.propertyName === "--graview-altitude") globalThis.__altitudeTransition = true;
    });
  });
  const frames = page.evaluate(
    () =>
      new Promise((done) => {
        const wing = () => document.querySelector('[data-testid="overview"] .graview-altitude-mark-wing');
        const seen = [];
        const began = performance.now();
        const tick = () => {
          const el = wing();
          seen.push(el ? Number(getComputedStyle(el).opacity) : null);
          const last = seen.slice(-6);
          const still = last.length === 6 && last.every((one) => one === last[0]) && last[0] !== 0;
          if (still || performance.now() - began > 4000) return done(seen);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.click('[data-testid="overview"]');
  const read = (await frames).filter((one) => typeof one === "number");
  // From the first frame that moved: a cut is then its end alone, a morph every step on the way.
  const wings = read.slice(Math.max(0, read.findIndex((one) => one !== read[0])));
  const halfway = wings.reduce((best, one) => (best === null || Math.abs(one - 0.375) < Math.abs(best - 0.375) ? one : best), null);
  const transitioned = await page.evaluate(() => globalThis.__altitudeTransition === true);
  report.control.midway = { ...(await control()), wingOpacity: halfway, frames: wings.length, transitioned };
  report.control.groundAgain = await control();
}

/*
 * WHAT YOU CAN PRESS IS WHAT YOU CAN SEE.
 *
 * A record read from altitude was drawn scaled inside a host the size of
 * the layout's slot, its content filling only part of it, and the
 * invisible rest had to be kept from taking presses meant for the
 * districts under it. It stands in the panel beside the map now, at the
 * size a person reads: nothing of it is stamped over the city, and its
 * name in the panel is where a press on it lands.
 */
/*
 * Reached by its address: a district's records are listed beside the map
 * now (the panel), not opened in place as chips to double-click.
 */
async function whatYouCanPressIsWhatYouCanSee(page) {
  await page.evaluate(() => {
    window.location.hash = "#overview=1&focus=t-deposit";
  });
  await page.waitForTimeout(1200);
  report.hitArea = {
    ...(report.hitArea ?? {}),
    ...(await page.evaluate(() => {
      const stamped = [...document.querySelectorAll('[data-graview-view="t-deposit"]')].filter((el) => !el.closest("[data-graview-map-panel]")).length;
      const title = document.querySelector('[data-testid="record-panel"] [data-testid="record-panel-title"]');
      if (!title) return { stamped, title: null };
      const box = title.getBoundingClientRect();
      const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { stamped, title: title.textContent.trim(), pressedLandsOnIt: at !== null && title.contains(at) };
    })),
  };
}

/*
 * A MOVE BELONGS TO THE STOP IT WAS MADE AT.
 *
 * Drag the focus a little, then travel: the next stop starts where the
 * layout puts things — no pin in its address, no pinned host on the
 * scene — and Back returns to the arranged picture, pin and all.
 */
async function aMoveBelongsToTheStopItWasMadeAt(page) {
  await page.click('[data-testid="overview"]');
  await page.waitForTimeout(900);
  {
    const card = await page.$('[data-graview-plane="0"] [data-graview-natural] > *, [data-graview-plane="0"] > :not(.graview-kind-tag)');
    const box = await card.boundingBox();
    const fromX = box.x + box.width - 14;
    const fromY = box.y + box.height - 14;
    await page.mouse.move(fromX, fromY);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(fromX + i * 8, fromY - i * 4);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await page.waitForTimeout(500);
  }
  const pinnedNow = () =>
    page.evaluate(() => ({
      url: location.hash,
      pinned: [...document.querySelectorAll("[data-graview-pinned]")].map((el) => el.dataset.graviewView),
    }));
  report.moves = { arranged: await pinnedNow() };
  const next = await page.evaluate(() => {
    const focus = document.querySelector('[data-graview-plane="0"]')?.dataset.graviewView;
    return [...document.querySelectorAll("[data-graview-pick]")].map((el) => el.dataset.graviewPick).find((id) => id && id !== focus) ?? null;
  });
  if (next) {
    await page.dblclick(`[data-graview-pick="${next}"]`);
    await page.waitForTimeout(900);
    report.moves.traveled = await pinnedNow();
    await page.goBack();
    await page.waitForTimeout(900);
    report.moves.back = await pinnedNow();
  }
}

/*
 * GOING DEEPER INTO A DISTRICT THAT HAS A PICTURE OF ITS OWN.
 *
 * A district explodes into a ring of chips because a bag of names is the
 * best a generic card can do with its members. A kind with a lens over it
 * has something better, and the card draws a ◆ to say so — and going
 * deeper burst it into chips anyway. Both branches, from the same gesture:
 * "task" has the week lens over it, "reason" has nothing but the default.
 */
// Rise — the control is a TOGGLE, so ask where it is rather than pressing it.
async function goingDeeperIntoADistrict(page) {
  const rise = async () => {
    const up = await page.evaluate(
      () => document.querySelector('[data-testid="overview"]')?.getAttribute("aria-pressed") === "true",
    );
    if (!up) {
      await page.click('[data-testid="overview"]');
      await page.waitForTimeout(900);
    }
  };
  await rise();
  const deeper = async (kind) => {
    await rise();
    await page.evaluate(() => {
      for (const button of document.querySelectorAll("[data-testid^='open-']")) {
        if (button.getAttribute("aria-expanded") === "true") button.click();
      }
    });
    await page.waitForTimeout(400);
    const card = await page.$(`[data-graview-view="kind:${kind}"]`);
    const box = await card.boundingBox();
    // The district's own ground, in the middle of its plot: never its name, never the open control.
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(900);
    // Where it went, and what stands beside the map for it: a lens, or the kind's own stop.
    const at = await page.evaluate(() => `${location.hash}|stop=${document.querySelector('[data-graview-map-panel] [data-testid="kind-stop"]')?.getAttribute("data-graview-kind-stop") ?? ""}`);
    await page.goBack();
    await page.waitForTimeout(700);
    return at;
  };
  report.districts = {
    withAPicture: await deeper("task"),
    withoutOne: await deeper("reason"),
  };
  // And it is listed in the panel beside the map, every record in it, at a size a person reads.
  const listing = await browser.newPage({ viewport: { width: 1560, height: 940 } });
  listing.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
  await listing.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1&sel=kind%3Areason`, { waitUntil: "load" });
  await listing.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  await listing.waitForSelector('[data-testid="district-panel"]', { timeout: 10_000 }).catch(() => {});
  report.districts.listed = await listing.evaluate(() => {
    const panel = document.querySelector('[data-testid="district-panel"]');
    const rows = [...(panel?.querySelectorAll("[data-graview-record]") ?? [])];
    return {
      panel: panel?.getAttribute("data-graview-map-panel") ?? null,
      rows: rows.length,
      font: rows[0] ? parseFloat(getComputedStyle(rows[0]).fontSize) : null,
      // Nothing of the district floats over the map as a card of chips.
      floating: document.querySelectorAll(".graview-kind-members").length,
    };
  });
  await listing.close();
}

/*
 * THE PROBLEM COUNT ON A DISTRICT'S NAME IS A CONTROL. "⚠ 3" on Tasks was
 * dead text: nothing on the map said what the warning was. It is a button
 * now, a fingertip tall, named "3 problems in Tasks"; pressed (or Enter on
 * the keyboard) it chooses the district and brings its problems up beside
 * the map, the bar's own rows, as many as it said — and Escape gives the
 * keyboard back to something, never to the page.
 */
async function theProblemCountIsAControl() {
  const problems = await browser.newPage({ viewport: { width: 1560, height: 940 } });
  problems.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
  await problems.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1`, { waitUntil: "load" });
  await problems.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  await problems.waitForSelector(".graview-district-problems", { timeout: 15_000 }).catch(() => {});
  const asButton = await problems.evaluate(() =>
    [...document.querySelectorAll(".graview-district-problems")].map((el) => {
      const box = el.getBoundingClientRect();
      return { tag: el.tagName, name: el.getAttribute("aria-label"), said: el.getAttribute("data-graview-problems"), title: el.getAttribute("title"), width: box.width, height: box.height };
    }),
  );
  const first = asButton[0];
  const kind = first ? await problems.evaluate(() => document.querySelector(".graview-district-problems")?.getAttribute("data-testid")?.replace("district-problems-", "") ?? "") : "";
  if (first) {
    await problems.focus(`[data-testid="district-problems-${kind}"]`);
    await problems.keyboard.press("Enter");
    await problems.waitForSelector('[data-testid="district-problem-rows"] li', { timeout: 10_000 }).catch(() => {});
  }
  const opened = await problems.evaluate(() => ({
    panel: document.querySelector('[data-testid="district-panel"]') !== null,
    rows: document.querySelectorAll('[data-testid="district-problem-rows"] li').length,
    said: document.querySelector('[data-testid="district-problems"]')?.getAttribute("data-graview-problems") ?? null,
    keyboard: document.activeElement?.getAttribute("data-testid") ?? null,
  }));
  await problems.keyboard.press("Escape");
  await problems.waitForTimeout(500);
  const closed = await problems.evaluate(() => ({ panel: document.querySelector('[data-testid="district-panel"]') !== null, onBody: document.activeElement === document.body || document.activeElement === null }));
  report.districtProblems = { asButton, opened, closed };
  await problems.close();
}

/*
 * THE SAME TRUE THING ON THE GROUND. The flat district cards along the foot
 * of the ground painted the MEMBER count in the warning color with a ⚠ —
 * "⚠ 12" on a district with two problems. They say the members as a plain
 * count, with its own title, and the problems as the same button: the same
 * number, named, and pressing it rises to the map with the problems open.
 */
async function theSameTrueThingOnTheGround() {
  const ground = await browser.newPage({ viewport: { width: 1560, height: 940 } });
  ground.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
  await ground.goto(`${at("todo")}/scene/?today=2026-09-01`, { waitUntil: "load" });
  await ground.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  await ground.waitForSelector('[data-graview-view^="kind:"] .graview-district-problems', { timeout: 15_000 }).catch(() => {});
  const onTheGround = await ground.evaluate(() => {
    const button = document.querySelector('[data-graview-view^="kind:"] .graview-district-problems');
    const card = button?.closest('[data-graview-view^="kind:"]');
    const members = [...(card?.querySelectorAll("span[title]") ?? [])].find((el) => /^\d[\d,]* /.test(el.getAttribute("title") ?? "") && !el.contains(button));
    return {
      up: document.querySelector('[data-testid="overview"]')?.getAttribute("aria-pressed") === "true",
      name: button?.getAttribute("aria-label") ?? null,
      said: button?.getAttribute("data-graview-problems") ?? null,
      members: members?.textContent?.trim() ?? null,
      membersTitle: members?.getAttribute("title") ?? null,
      // The count itself never carries the mark.
      markOnTheMembers: members ? members.textContent.includes("⚠") : null,
      height: button?.getBoundingClientRect().height ?? 0,
      kind: button?.getAttribute("data-testid")?.replace("district-problems-", "") ?? null,
    };
  });
  if (onTheGround.kind) {
    await ground.focus(`[data-testid="district-problems-${onTheGround.kind}"]`);
    await ground.keyboard.press("Enter");
    await ground.waitForSelector('[data-testid="district-problem-rows"] li', { timeout: 10_000 }).catch(() => {});
  }
  onTheGround.risen = await ground.evaluate(() => ({
    up: document.querySelector('[data-testid="overview"]')?.getAttribute("aria-pressed") === "true",
    rows: document.querySelectorAll('[data-testid="district-problem-rows"] li').length,
  }));
  report.districtProblems.onTheGround = onTheGround;
  await ground.close();
}

/*
 * A DISTRICT'S NAME IS NOT MOVED BY HAND, from altitude. The city is laid
 * out by the data, and a name stands under its own plot; a name dragged
 * off its plot and pinned in the address is geometry that compensates for
 * the layout. A drag that starts on it is the ground's own gesture — it
 * pans the city, plot and name together — and writes no pin; an old pin in
 * a bookmark is ignored.
 */
async function aDistrictsNameIsNotMovedByHand() {
  const unmoved = await browser.newPage({ viewport: { width: 1560, height: 940 } });
  unmoved.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
  const nameAgainstPlot = () =>
    unmoved.evaluate(() => {
      const face = document.querySelector('[data-graview-view="kind:task"] .graview-kind-face')?.getBoundingClientRect();
      const tile = document.querySelector('[data-graview-plot="kind:task"] .graview-plot-tile')?.getBoundingClientRect();
      return face && tile ? { dx: Math.round(face.x + face.width / 2 - (tile.x + tile.width / 2)), dy: Math.round(face.y - (tile.y + tile.height)), tileX: Math.round(tile.x), tileY: Math.round(tile.y), hash: location.hash, pinned: document.querySelectorAll("[data-graview-pinned]").length } : null;
    });
  await unmoved.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1`, { waitUntil: "load" });
  await unmoved.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  /*
   * Where the name rests once the picture has its first frame, not after a
   * fixed wait. On the GPU path a captured view's box stands at the
   * canvas's origin until the compositor first says where it drew it, and
   * on a software adapter (the Nightly's SwiftShader, Chrome 157) that first
   * frame comes two to three seconds after the page is ready: read at 1.5 s
   * the name was at the origin, 401 px off its plot, and there was nothing
   * under the hand to drag. Where it settles is held by the claim (under its
   * plot, dy >= 0), so waiting cannot hide a name drawn in the wrong place.
   * So: the district's box standing on its plot, and then the name still.
   */
  const settledName = async (least) => {
    await unmoved.waitForTimeout(least);
    await unmoved
      .waitForFunction(
        () => {
          const view = document.querySelector('[data-graview-view="kind:task"]')?.getBoundingClientRect();
          const tile = document.querySelector('[data-graview-plot="kind:task"] .graview-plot-tile')?.getBoundingClientRect();
          return Boolean(view && tile) && view.left <= tile.left + 1 && view.right >= tile.right - 1 && view.top <= tile.top + 1 && view.bottom >= tile.bottom - 1;
        },
        undefined,
        { timeout: 15_000 },
      )
      .catch(() => {});
    let last = await nameAgainstPlot();
    for (const end = Date.now() + 10_000; Date.now() < end; ) {
      await unmoved.waitForTimeout(400);
      const now = await nameAgainstPlot();
      if (JSON.stringify(now) === JSON.stringify(last)) return now;
      last = now;
    }
    return last;
  };
  const resting = await settledName(1500);
  const grab = await unmoved.evaluate(() => {
    const face = document.querySelector('[data-graview-view="kind:task"] .graview-kind-face');
    const box = face?.getBoundingClientRect();
    if (!face || !box) return null;
    // On the name itself, not on a control drawn in it.
    for (const fx of [0.5, 0.35, 0.65, 0.2]) {
      for (const fy of [0.3, 0.5, 0.7]) {
        const x = Math.round(box.x + box.width * fx);
        const y = Math.round(box.y + box.height * fy);
        const el = document.elementFromPoint(x, y);
        if (el && face.contains(el) && !el.closest("button, a, [role='button']")) return { x, y };
      }
    }
    return null;
  });
  let dragged = null;
  if (grab) {
    await unmoved.mouse.move(grab.x, grab.y);
    await unmoved.mouse.down();
    for (let i = 1; i <= 16; i++) {
      await unmoved.mouse.move(grab.x + i * 8, grab.y + i * 4);
      await unmoved.waitForTimeout(16);
    }
    await unmoved.mouse.up();
    dragged = await settledName(600);
  }
  // And a pin an old bookmark carries for a district is ignored.
  await unmoved.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1&pin.kind%3Atask=40,40`, { waitUntil: "load" });
  const bookmarked = await settledName(1800);
  report.districtName = { resting, dragged, bookmarked };
  await unmoved.close();
}

/*
 * THE PANEL FLOATS OVER THE MAP; it is not a column beside it. Docked on a
 * desk (or a sheet on a phone) it is inset from the edges of the picture by
 * the app's gap, below the bar, with the app's radius on its corners and a
 * real elevation — and on a desk the city is laid out in the room left, so
 * no district, name or control stands under it; on a phone the city stays
 * where it stood and only the chosen district is lifted above the sheet, so
 * it and the scene's controls stand clear of it.
 */
async function thePanelFloatsOverTheMap() {
  report.mapPanel = {};
  for (const [width, height] of [[1560, 940], [390, 844]]) {
    const floating = await browser.newPage({ viewport: { width, height } });
    floating.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    await floating.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1&focus=aggregate%3Atask&in.view=the-week`, { waitUntil: "load" });
    await floating.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
    await floating.waitForSelector('[data-graview-map-panel]', { timeout: 15_000 }).catch(() => {});
    await floating.waitForTimeout(1500);
    report.mapPanel[width] = await floating.evaluate(() => {
      const panel = document.querySelector("[data-graview-map-panel]");
      const box = panel?.getBoundingClientRect();
      if (!panel || !box) return null;
      const bar = document.querySelector('[data-testid="app-bar"]')?.getBoundingClientRect();
      const style = getComputedStyle(panel);
      /*
       * THE SCENE IS PAINTED UNDER IT: the ground fills the picture's whole
       * width (a phone's, its whole height) and the panel overlaps it, so in
       * the gap around the panel what stands on top is the scene's own
       * ground, not the page behind a narrowed box.
       */
      const ground = document.querySelector(".graview-ground")?.getBoundingClientRect();
      const sheet = panel.getAttribute("data-graview-map-panel") === "sheet";
      const gapPoints = sheet
        ? [0.15, 0.4, 0.65, 0.9].flatMap((f) => [[box.left - 3, box.top + box.height * f], [box.right + 3, box.top + box.height * f], [box.left + box.width * f, box.bottom + 3]])
        : [0.1, 0.35, 0.65, 0.9].flatMap((f) => [[box.right + 3, box.top + box.height * f], [box.left + box.width * f, box.bottom + 3], [box.left + box.width * f, box.top - 3]]);
      const gapIsGround = gapPoints.every(([x, y]) => {
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true;
        const top = document.elementsFromPoint(x, y).find((el) => !el.closest("[data-graview-offstage]"));
        return top?.closest(".graview-ground") !== null && top?.closest(".graview-ground") !== undefined;
      });
      const meets = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const under = [];
      /*
       * ON A PHONE, THE CHOSEN DISTRICT. A phone's sheet leaves the city where it stood and lifts the chosen district above it
       * (Roadmap f-scene-sheet-keeps-the-city), so the other districts may lie under a sheet that stands over the map; what was
       * chosen, and the scene's own controls, may not.
       */
      const chosen = new URLSearchParams(location.hash.slice(1)).get("focus")?.replace(/^aggregate:/, "") ?? null;
      for (const el of document.querySelectorAll('[data-graview-view^="kind:"] .graview-kind-face, [data-graview-plot] .graview-plot-tile, [data-testid="overview"], [data-testid="lines-key"], .graview-zoom')) {
        const of = el.closest("[data-graview-view]")?.getAttribute("data-graview-view")?.replace(/^kind:/, "") ?? el.closest("[data-graview-plot]")?.getAttribute("data-graview-plot")?.replace(/^kind:/, "") ?? null;
        if (sheet && of !== null && of !== chosen) continue;
        const r = el.getBoundingClientRect();
        // What is drawn outside the window is not under anything.
        if (r.width > 0 && r.height > 0 && meets(r, box)) under.push(el.getAttribute("data-testid") ?? el.getAttribute("class")?.split(" ")[0] ?? el.tagName);
      }
      return {
        kind: panel.getAttribute("data-graview-map-panel"),
        right: Math.round(innerWidth - box.right),
        bottom: Math.round(innerHeight - box.bottom),
        left: Math.round(box.left),
        belowTheBar: bar ? box.top >= bar.bottom : null,
        top: Math.round(box.top),
        radius: parseFloat(style.borderTopLeftRadius) || 0,
        shadow: style.boxShadow !== "none",
        edge: parseFloat(style.borderTopWidth) > 0,
        under,
        groundRightGap: ground ? Math.round(innerWidth - ground.right) : null,
        groundBottomGap: ground ? Math.round(innerHeight - ground.bottom) : null,
        groundWidth: ground ? Math.round(ground.width) : null,
        overlapsGround: ground ? meets(ground, box) : false,
        gapIsGround,
      };
    });
    await floating.close();
  }
}

/*
 * TAB NEVER LANDS ON A DISTRICT THE PANEL COVERS. The panel floats over
 * the scene, and the city's fit keeps every district in the part the
 * reader sees — until the reader comes closer: zoomed in, the city runs
 * under the panel, and Tab walked into districts nobody could see, the
 * focus ring drawn under the panel. A district wholly under it is passed
 * over; one partly under it is brought into the part that is seen.
 */
async function tabNeverLandsUnderThePanel() {
  report.coveredTab = {};
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const covering = await browser.newPage({ viewport: { width, height } });
    covering.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    await covering.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1&focus=aggregate%3Atask&in.view=the-week`, { waitUntil: "load" });
    await covering.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
    await covering.waitForSelector("[data-graview-map-panel]", { timeout: 15_000 }).catch(() => {});
    await covering.waitForTimeout(1200);
    /*
     * Closer, so the city runs under the panel: about the middle of the part that is seen at a desk, and on a phone about the
     * chosen district. A phone's sheet does not fit the city again above it — the city keeps its size and the chosen district
     * is lifted over the sheet — so the middle of what the sheet leaves can be bare ground, and a zoom about it carried every
     * district off the screen.
     */
    const seen = await covering.evaluate(() => {
      const ground = document.querySelector(".graview-ground")?.getBoundingClientRect();
      const panel = document.querySelector("[data-graview-map-panel]")?.getBoundingClientRect();
      if (!ground || !panel) return null;
      const sheet = document.querySelector("[data-graview-map-panel]")?.getAttribute("data-graview-map-panel") === "sheet";
      if (!sheet) return { x: ground.left + (panel.left - ground.left) / 2, y: ground.top + ground.height / 2 };
      const chosen = document.querySelector('.graview-ground [data-graview-view="kind:task"]')?.getBoundingClientRect();
      return chosen ? { x: chosen.left + chosen.width / 2, y: chosen.top + chosen.height / 2 } : { x: ground.left + ground.width / 2, y: ground.top + (panel.top - ground.top) / 2 };
    });
    if (seen) {
      await covering.mouse.move(seen.x, seen.y);
      await covering.keyboard.down("Control");
      for (let i = 0; i < 6; i++) {
        await covering.mouse.wheel(0, -120);
        await covering.waitForTimeout(60);
      }
      await covering.keyboard.up("Control");
    }
    await covering.waitForSelector(".graview-ground[data-graview-settled]", { timeout: 5_000 }).catch(() => {});
    await covering.waitForTimeout(700);
    // Then the ground dragged toward the panel, far enough that the district nearest it goes under.
    const toward = await covering.evaluate(() => {
      const element = document.querySelector("[data-graview-map-panel]");
      const panel = element?.getBoundingClientRect();
      const ground = document.querySelector(".graview-ground")?.getBoundingClientRect();
      if (!panel || !ground) return null;
      const sheet = element.getAttribute("data-graview-map-panel") === "sheet";
      const seen = [...document.querySelectorAll('.graview-ground [data-graview-view^="kind:"]')]
        .map((card) => card.getBoundingClientRect())
        // Clear of the panel, or partly under a phone's sheet already: the one nearest it is carried under. On a phone one the
        // zoom carried partly past the top counts too: the city keeps its size under the sheet, and comes closer past both.
        // And on the screen across: one past the right edge carried under the sheet is under nothing anybody sees.
        .filter((r) => r.right > ground.left + 20 && r.left < ground.right - 20 && r.bottom > ground.top && (sheet ? r.top < panel.top && r.bottom > ground.top + 20 : r.right <= panel.left && r.left >= ground.left));
      if (seen.length === 0) return null;
      // The one nearest the panel, carried just past its edge.
      const nearest = sheet ? seen.reduce((a, b) => (b.bottom > a.bottom ? b : a)) : seen.reduce((a, b) => (b.right > a.right ? b : a));
      const from = sheet ? { x: ground.left + ground.width / 2, y: ground.top + 40 } : { x: ground.left + 40, y: ground.top + ground.height / 2 };
      // Under a phone's sheet its top is carried past the sheet's; one already partly under it is the nearest.
      return { from, dx: sheet ? 0 : panel.left - nearest.left + 24, dy: sheet ? panel.top - nearest.top + 24 : 0 };
    });
    if (toward) {
      await covering.mouse.move(toward.from.x, toward.from.y);
      await covering.mouse.down();
      for (let i = 1; i <= 20; i++) {
        await covering.mouse.move(toward.from.x + (toward.dx * i) / 20, toward.from.y + (toward.dy * i) / 20);
        await covering.waitForTimeout(16);
      }
      await covering.mouse.up();
      await covering.waitForTimeout(900);
    }
    /** Where each district's card stands against the panel: wholly under it, partly, or clear. */
    const standing = () =>
      covering.evaluate(() => {
        const panel = document.querySelector("[data-graview-map-panel]")?.getBoundingClientRect();
        const out = {};
        if (!panel) return out;
        const ground = document.querySelector(".graview-ground")?.getBoundingClientRect();
        for (const card of document.querySelectorAll('.graview-ground [data-graview-view^="kind:"]')) {
          // What of it is on the screen: a card past the picture's edge is not under the panel.
          const box = card.getBoundingClientRect();
          const r = { left: Math.max(box.left, ground.left), right: Math.min(box.right, ground.right), top: Math.max(box.top, ground.top), bottom: Math.min(box.bottom, ground.bottom) };
          if (r.right - r.left < 1 || r.bottom - r.top < 1) {
            out[card.getAttribute("data-graview-view")] = "off the screen";
            continue;
          }
          // Under the panel: on its side of the picture (a desk) or below its top (a phone), the gap to the edge with it.
          const sheet = document.querySelector("[data-graview-map-panel]")?.getAttribute("data-graview-map-panel") === "sheet";
          const inside = sheet ? r.top >= panel.top - 1 : r.left >= panel.left - 1;
          const meets = r.left < panel.right - 1 && panel.left < r.right - 1 && r.top < panel.bottom - 1 && panel.top < r.bottom - 1;
          out[card.getAttribute("data-graview-view")] = inside ? "covered" : meets ? "partly" : "clear";
        }
        return out;
      });
    const before = await standing();
    // From the bar's last control, forward through the scene until the keyboard reaches the panel.
    await covering.evaluate(() => document.querySelector('[data-testid="app-menu-open"]')?.focus());
    const landed = [];
    for (let i = 0; i < 80; i++) {
      /*
       * WHERE EACH DISTRICT STOOD AT THE PRESS is what Tab chose by. A
       * district off the screen is not under the panel, and the camera
       * glides the one Tab lands on into the part that is seen — from
       * below the window, past the panel's side, on the way. Read 120 ms
       * after the press, a starved runner's glide was still in flight and
       * the district crossing under the panel was said to be one Tab
       * landed on there (the nightly's GPU leg, kind:rule at 1440).
       */
      const atThePress = await standing();
      await covering.keyboard.press("Tab");
      await covering.waitForTimeout(120);
      const at = await covering.evaluate(() => {
        const active = document.activeElement;
        if (!active) return { where: "nothing" };
        if (active.closest("[data-graview-map-panel]")) return { where: "panel" };
        const card = active.closest('.graview-ground [data-graview-view^="kind:"]');
        if (!card) return { where: "elsewhere" };
        const panel = document.querySelector("[data-graview-map-panel]")?.getBoundingClientRect();
        const ground = document.querySelector(".graview-ground")?.getBoundingClientRect();
        const box = card.getBoundingClientRect();
        const r = { left: Math.max(box.left, ground.left), right: Math.min(box.right, ground.right), top: Math.max(box.top, ground.top), bottom: Math.min(box.bottom, ground.bottom) };
        const onScreen = r.right - r.left >= 1 && r.bottom - r.top >= 1;
        const sheet = document.querySelector("[data-graview-map-panel]")?.getAttribute("data-graview-map-panel") === "sheet";
        const inside = onScreen && panel && (sheet ? r.top >= panel.top - 1 : r.left >= panel.left - 1);
        return { where: "district", id: card.getAttribute("data-graview-view"), inside: Boolean(inside) };
      });
      if (at.where === "panel") break;
      if (at.where !== "district") continue;
      /*
       * A district partly under the panel is brought into the part that is
       * seen once the camera has moved: asked until it is, for up to three
       * seconds, not once at half a second. On the nightly's runner the
       * camera was still on its way at 500 ms, and the district was said to
       * be under the panel it was leaving.
       */
      const afterwards = (id) => covering.evaluate((id) => {
        const panel = document.querySelector("[data-graview-map-panel]")?.getBoundingClientRect();
        const ground = document.querySelector(".graview-ground")?.getBoundingClientRect();
        const r = document.querySelector(`.graview-ground [data-graview-view="${CSS.escape(id)}"]`)?.getBoundingClientRect();
        if (!panel || !ground || !r) return null;
        const sheet = document.querySelector("[data-graview-map-panel]")?.getAttribute("data-graview-map-panel") === "sheet";
        // The part that is seen: the picture less the panel's side (a desk) or its foot (a phone).
        const seen = sheet ? { left: ground.left, right: ground.right, top: ground.top, bottom: panel.top } : { left: ground.left, right: panel.left, top: ground.top, bottom: ground.bottom };
        // A card larger than the part that is seen shows its start there; any other stands wholly in it.
        const across = r.width <= seen.right - seen.left ? r.left >= seen.left - 1 && r.right <= seen.right + 1 : r.left >= seen.left - 1 && r.left < seen.right;
        const down = r.height <= seen.bottom - seen.top ? r.top >= seen.top - 1 && r.bottom <= seen.bottom + 1 : r.top >= seen.top - 1 && r.top < seen.bottom;
        return across && down ? "clear" : "under";
      }, id);
      let after = null;
      for (const until = Date.now() + 3000; ; ) {
        await covering.waitForTimeout(250);
        after = await afterwards(at.id);
        if (after === "clear" || Date.now() > until) break;
      }
      // Covered when Tab landed: wholly under the panel as the key went down. Where the glide had it 120 ms on is kept, said, not judged.
      landed.push({ id: at.id, was: before[at.id] ?? null, atThePress: atThePress[at.id] ?? null, coveredWhenLanded: atThePress[at.id] === "covered", underInFlight: at.inside, afterwards: after });
    }
    report.coveredTab[width] = { before, landed };
    await covering.close();
  }
}

/*
 * THE ACT THAT REMOVES WHAT YOU ARE STANDING IN.
 *
 * Every stop here is an id in the address, and ordinary acts remove
 * things. Traveled into a task and dropped it, the focus was an id
 * nothing resolved: the layout placed nothing, the view host measured its
 * own kind tag instead of the panel that was no longer there, and moved
 * it nine pixels up and fourteen right on every render until React gave
 * up with "Maximum update depth exceeded" and blanked the page. Selecting
 * a record and dropping it left its pane open, titled with the raw node
 * id and saying "nothing can be done with this mix of kinds".
 */
async function theActThatRemovesWhereYouStand(page) {
  const dropTheFocus = async () => {
    await page.evaluate(() => {
      const up = document.querySelector('[data-testid="overview"]');
      if (up?.getAttribute("aria-pressed") === "true") up.click();
    });
    await page.waitForTimeout(900);
    // Whichever task the scene is showing: the point is the act, not the row.
    const victim = await page.evaluate(
      () =>
        [...document.querySelectorAll("[data-graview-pick]")]
          .map((el) => el.dataset.graviewPick)
          .find((id) => id?.startsWith("t-")) ?? null,
    );
    if (!victim) return { standingIn: null, landedOn: null, views: 0, pane: "no task on screen" };
    await page.dblclick(`[data-graview-pick="${victim}"]`);
    await page.waitForTimeout(900);
    const standingIn = await page.evaluate(() => location.hash);
    // The destructive act by its own row, in the menu the acts key opens on the card.
    await page.evaluate((id) => document.querySelector(`[data-graview-view="${CSS.escape(id)}"]`)?.focus(), victim);
    await page.keyboard.press("a");
    await page.waitForSelector('[data-testid="context-menu"] [data-pin-for="drop"]', { state: "attached", timeout: 10_000 }).catch(() => {});
    // The acts past the first few wait behind More…, as a person finds them.
    await unfold(page);
    await page
      .locator('[data-testid="context-menu"] li:has([data-pin-for="drop"]) button[data-affordance]')
      .first()
      .click();
    await page.waitForTimeout(1000);
    return {
      standingIn,
      landedOn: await page.evaluate(() => location.hash),
      // A live picture, not a blank page.
      views: await page.evaluate(() => document.querySelectorAll("[data-graview-view]").length),
      /*
       * What must not survive is the DEAD NODE — a menu still offering acts
       * on a thing that is gone, or the seat still about it.
       */
      pane: await page.evaluate(
        () => document.querySelector('[data-testid="context-menu"]')?.innerText ?? null,
      ),
      seat: await page.evaluate(() => document.querySelector('[data-testid="quick-ask"]')?.innerText ?? null),
      victim,
    };
  };
  const removed = await dropTheFocus();
  report.removed = {
    ...removed,
    ok:
      removed.standingIn !== null &&
      removed.standingIn.includes("focus=t-") &&
      !removed.landedOn.includes(removed.standingIn.replace(/^#focus=/, "").split("&")[0]) &&
      removed.views > 0 &&
      // Nothing left standing about the thing that is gone.
      !(removed.seat ?? "").includes(removed.victim ?? "\u0000") &&
      !(removed.pane ?? "").includes(removed.victim ?? "\u0000"),
  };
}

/* --------------- the two doors the back button did not know about */
/*
 * "Show the installation" and the studio are both STOPS: one raises the
 * installation's own districts into the scene, the other opens the app's
 * declaration over it. Neither pushed a history entry — the address
 * changed and the entry was REPLACED — so the arrows stayed gray and one
 * Back from either left the app entirely. Both live behind the profile
 * now, which is also where a harness has to go to find them.
 */
async function theTwoDoorsAreStops(page) {
  const doorState = () =>
    page.evaluate(() => ({
      hash: decodeURIComponent(window.location.hash),
      studio: document.querySelector('[data-testid="studio"]') !== null,
      installation: document.querySelector('[data-graview-view="kind:user"]') !== null,
    }));
  const openProfile = async () => {
    const shown = await page.evaluate(() => {
      const pane = document.querySelector('[data-testid="app-menu"]');
      return pane !== null && !pane.hasAttribute("hidden");
    });
    if (shown) return;
    await page.click('[data-testid="app-menu-open"]');
    await page.waitForTimeout(350);
  };

  await page.goto(`${at("todo")}/scene/?today=2026-09-01&fresh=1&as=user-nora`, { waitUntil: "load" });
  await page.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
  await page.waitForTimeout(900);

  await openProfile();
  await page.click('[data-testid="show-installation"]');
  await page.waitForTimeout(800);
  const shownInstallation = await doorState();
  await page.goBack();
  await page.waitForTimeout(800);
  const afterBack = await doorState();
  await page.goForward();
  await page.waitForTimeout(800);
  const afterForward = await doorState();
  report.installationIsAStop = {
    shown: shownInstallation,
    back: afterBack,
    forward: afterForward,
    ok: shownInstallation.installation && !afterBack.installation && afterBack.hash.includes("today") === false && afterForward.installation,
  };

  await openProfile();
  await page.click('[data-testid="studio-place"]');
  await page.waitForSelector('[data-testid="studio"]', { timeout: 20_000 });
  await page.waitForTimeout(900);
  const inStudio = await doorState();
  await page.goBack();
  await page.waitForTimeout(900);
  const outOfStudio = await doorState();
  await page.goForward();
  await page.waitForTimeout(900);
  const backInStudio = await doorState();
  report.theStudioIsAStop = {
    inStudio,
    outOfStudio,
    backInStudio,
    ok:
      inStudio.studio &&
      inStudio.hash.includes("in.studio=open") &&
      /* Back leaves the STUDIO, not the app: the scene is still there. */
      !outOfStudio.studio &&
      !outOfStudio.hash.includes("in.studio") &&
      backInStudio.studio,
  };
}

/*
 * A LENS IS A DRIVE-IN. From altitude a kind's named pictures are a
 * marquee on its district — real buttons. Pressing a showing opens the
 * picture BESIDE THE MAP at a size a person reads — a panel docked at the
 * side, never the lens drawn small on its plot — and the panel's Open goes
 * down to the picture's place in ONE gesture, tweening from the plot, which
 * the mid-tween capture asserts: at a hundred milliseconds in, the lens's
 * host is nearer the plot than the canvas center.
 */
async function aLensIsADriveIn() {
  try {
    const drive = await browser.newPage({ viewport: { width: 1560, height: 940 } });
    drive.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    await drive.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1`, { waitUntil: "load" });
    await drive.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
    await drive.waitForTimeout(1200);
    const marquee = await drive.evaluate(() =>
      [...document.querySelectorAll('[data-testid="drive-in-task"] .graview-drive-in-thumb-press')].map((el) => ({
        label: el.getAttribute("aria-label"),
        focusable: el.tabIndex >= 0 && !el.disabled,
      })),
    );
    const noteDriveIn = await drive.evaluate(() => document.querySelector('[data-testid="drive-in-reason"]') !== null);
    /*
     * Each place tile on the marquee says its place's whole name in words
     * (FR-118) and holds exactly one control, its press: the name is text a
     * person reads, never a second control or a lens drawn small. Counted
     * per tile, so a marquee with no tiles has nothing to pass on.
     */
    const tiles = await drive.evaluate(() =>
      [...document.querySelectorAll('[data-testid="drive-in-task"] .graview-drive-in-thumb')].map((tile) => ({
        name: tile.querySelector(".graview-drive-in-thumb-title")?.textContent?.trim() ?? "",
        label: tile.querySelector(".graview-drive-in-thumb-press")?.getAttribute("aria-label") ?? "",
        controls: [...tile.querySelectorAll("button, a, input, select, textarea, [tabindex]")].filter((el) => !el.closest("[inert]")).length,
        pictures: tile.querySelectorAll("svg, canvas, img, [data-graview-view]").length,
      })),
    );
    /* Switch showings at altitude: focus the tasks' month by the marquee, rise stays. */
    await drive.evaluate(() => {
      window.location.hash = "#overview=1&focus=aggregate%3Atask&in.view=the-week";
    });
    await drive.waitForTimeout(1200);
    /*
     * THE PICTURE OPENS BESIDE THE MAP, at a size a person reads: a panel
     * docked at the side, the lens in it at its own size — no billboard of
     * the lens drawn small on its plot, and no line drawn over it.
     */
    // The panel and the lens in it, drawn: under GRAVIEW_SLOW=10 the panel stood with no record in it yet when it was read.
    await drawnWith(drive, () => document.querySelector('[data-testid="lens-panel"] [data-graview-pick]') !== null);
    const standing = await drive.evaluate(() => {
      const panel = document.querySelector('[data-testid="lens-panel"]');
      const box = panel?.getBoundingClientRect() ?? null;
      const picks = [...(panel?.querySelectorAll("[data-graview-pick]") ?? [])];
      const first = picks[0] ?? null;
      const at = first ? first.getBoundingClientRect() : null;
      const over = at ? document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2) : null;
      return {
        panel: panel?.getAttribute("data-graview-map-panel") ?? null,
        title: panel?.querySelector('[data-testid="lens-panel-title"]')?.textContent ?? null,
        width: box ? Math.round(box.width) : 0,
        right: box ? Math.round(innerWidth - box.right) : null,
        font: first ? parseFloat(getComputedStyle(first).fontSize) : null,
        scaled: first ? Math.abs(first.getBoundingClientRect().width - first.offsetWidth) > 1 : null,
        onTop: over !== null && panel !== null && panel.contains(over),
        screens: document.querySelectorAll("[data-graview-screen]").length,
        url: location.hash,
      };
    });
    await drive.focus('[data-testid="showing-the-month"]');
    await drive.click('[data-testid="showing-the-month"]');
    await drive.waitForTimeout(600);
    const switched = await drive.evaluate(() => ({
      url: location.hash,
      up: document.querySelector('[data-testid="overview"]')?.getAttribute("aria-pressed") === "true",
    }));
    /* Switch KINDS at altitude: the tasks' picture sinks into its village while the lists' rises out of its own.
       Captured mid-tween, because the fault was two pictures over each other for the length of it. */
    const panelTitle = () => drive.evaluate(() => document.querySelector('[data-testid="lens-panel-title"]')?.textContent ?? null);
    const before = await panelTitle();
    await drive.focus('[data-testid="showing-the-lists"]');
    await drive.click('[data-testid="showing-the-lists"]');
    await drive.waitForTimeout(1200);
    // One panel, now the lists': the tasks' picture gave way rather than standing beside it.
    const afterSwitch = { title: await panelTitle(), panels: await drive.evaluate(() => document.querySelectorAll('[data-testid="lens-panel"]').length) };
    // Back to the tasks' month for the descent below.
    await drive.focus('[data-testid="showing-the-month"]');
    await drive.click('[data-testid="showing-the-month"]');
    await drive.waitForTimeout(1200);
    /* Open: the panel's own control is the way to the place; capture mid-tween. */
    const centerX = 1560 / 2;
    const plot = await drive.evaluate(() => {
      const b = document.querySelector('[data-graview-plot="kind:task"]')?.getBoundingClientRect();
      return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    });
    /*
     * WATCHED EVERY FRAME, not read once at a hundred and ten milliseconds.
     * On the nightly's runner (and under GRAVIEW_SLOW=4) the press took longer
     * than that to reach the first frame of the tween, so the one reading saw
     * the lens still on its plot and called a descent that then tweened all
     * the way a jump. Where the lens stood on each frame for a second after
     * the press is the question; the claim below asks whether any of those
     * frames had it between the plot and the middle.
     */
    const watching = drive.evaluate(
      () =>
        new Promise((done) => {
          const seen = [];
          const started = performance.now();
          const frame = () => {
            const b = document.querySelector('[data-graview-view="aggregate:task"]')?.getBoundingClientRect();
            if (b) seen.push({ t: Math.round(performance.now() - started), x: b.x + b.width / 2, y: b.y + b.height / 2, width: b.width });
            if (performance.now() - started < 1400) requestAnimationFrame(frame);
            else done(seen);
          };
          requestAnimationFrame(frame);
        }),
    );
    await drive.click('[data-testid="lens-panel-open"]');
    const frames = await watching;
    await drive.waitForTimeout(300);
    const landed = await drive.evaluate(() => ({
      url: location.hash,
      up: document.querySelector('[data-testid="overview"]')?.getAttribute("aria-pressed") === "true",
    }));
    const plotX = plot ? plot.x : null;
    const between = (x) => plotX !== null && Math.min(plotX, centerX) + 20 < x && x < Math.max(plotX, centerX) - 20;
    // The first frame on its way, else the frame nearest halfway: what the report shows as midway.
    const midway = frames.find((one) => between(one.x)) ?? frames[Math.floor(frames.length / 2)] ?? null;
    report.driveIn = {
      marquee,
      tiles,
      leavingBefore: before,
      afterSwitch,
      noteDriveIn,
      standing,
      switched,
      midway,
      frames: frames.length,
      plot,
      landed,
      /*
       * Mid-tween the lens is on its way from the plot: between the plot's
       * column and the middle it lands in, at neither end. (It was "nearer the
       * plot than the middle", which held only while the district stood near
       * the middle; upstream districts now stand at the city's left, and a
       * tween eased out is past halfway at a hundred milliseconds.) Some frame
       * after the press, not the frame at a fixed time: a jump has none.
       */
      movedFromThePlot: frames.some((one) => between(one.x)),
    };
    await drive.close();
  } catch (error) {
    report.driveIn = { error: String(error).slice(0, 2000) };
  }
}

/*
 * ZOOM AND PAN BY HAND, from altitude. Ctrl+wheel (what a trackpad pinch
 * arrives as) zooms the city about the pointer; the plain wheel over the
 * ground pans; the corner controls zoom; and the ground can be dragged as
 * far as the camera reaches even after the camera flew to a village.
 */
async function zoomAndPanByHand() {
  try {
    const cam = await browser.newPage({ viewport: { width: 1560, height: 940 } });
    cam.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    await cam.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1&focus=aggregate%3Alist&in.view=the-lists`, { waitUntil: "load" });
    await cam.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
    await cam.waitForTimeout(1500);
    const ground = () =>
      cam.evaluate(() => {
        const el = document.querySelector(".graview-ground");
        const st = el.style;
        const pan = new URLSearchParams(location.hash.slice(1)).get("pan");
        return {
          cell: parseFloat(st.getPropertyValue("--graview-lattice-cell")),
          latticeX: parseFloat(st.getPropertyValue("--graview-lattice-x")),
          pan,
          level: document.querySelector('[data-testid="zoom-level"]')?.textContent ?? null,
          reach: (el.getAttribute("data-graview-reach") ?? "0 0").split(" ").map(Number),
        };
      });
    const start = await ground();
    // A pinch in: ctrl+wheel with a negative delta zooms in, about the pointer.
    const spot = { x: 700, y: 600 };
    await cam.mouse.move(spot.x, spot.y);
    await cam.mouse.wheel(0, -120).catch(() => {});
    await cam.keyboard.down("Control");
    for (let i = 0; i < 6; i++) await cam.mouse.wheel(0, -40);
    await cam.keyboard.up("Control");
    await cam.waitForTimeout(400);
    const zoomedIn = await ground();
    /*
     * The plain wheel over the ground pans. OVER THE GROUND: a fixed point
     * was (400, 300) until the lists' picture grew over it, and a wheel over
     * a scrolling list scrolls the list — rightly. So the point is found, not
     * assumed: the first on a coarse grid with no picture or card under it.
     */
    const open = await cam.evaluate(() => {
      for (let y = 160; y < innerHeight - 60; y += 40) {
        for (let x = 120; x < innerWidth - 120; x += 40) {
          const el = document.elementFromPoint(x, y);
          // On the ground — the element the wheel is heard on — and not on anything drawn over it.
          if (el?.closest(".graview-ground") && !el.closest("[data-graview-view], .graview-scroll, [data-graview-overlay], .graview-zoom, button, a, input")) return { x, y };
        }
      }
      return { x: 400, y: 300 };
    });
    await cam.mouse.move(open.x, open.y);
    await cam.mouse.wheel(60, 80);
    await cam.waitForTimeout(400);
    const wheeled = await ground();
    // The controls.
    await cam.click('[data-testid="zoom-out"]');
    await cam.waitForTimeout(400);
    const buttonOut = await ground();
    await cam.click('[data-testid="zoom-in"]');
    await cam.waitForTimeout(400);
    const buttonIn = await ground();
    // Dragging the ground as far as it goes: the whole offset reaches the limit, not the pan alone.
    // The ground runs under a panel floating over it: the hand takes it where it is bare, left of the panel.
    const box = await cam.evaluate(() => {
      const b = document.querySelector(".graview-ground").getBoundingClientRect();
      const panel = document.querySelector("[data-graview-map-panel=dock]")?.getBoundingClientRect();
      return { x: b.x, y: b.y, w: (panel ? panel.left : b.right) - b.x, h: b.height };
    });
    const dragFrom = { x: box.x + box.w - 60, y: box.y + box.h / 2 };
    await cam.mouse.move(dragFrom.x, dragFrom.y);
    await cam.mouse.down();
    for (let i = 1; i <= 20; i++) await cam.mouse.move(dragFrom.x - i * 90, dragFrom.y, { steps: 2 });
    await cam.mouse.up();
    await cam.waitForTimeout(400);
    const dragged = await ground();
    /*
     * AND THE CITY BESIDE AN OPEN PICTURE PANS. A picture chosen from
     * altitude opens beside the map, which lays itself out in the room left;
     * the ground there still moves under the hand.
     */
    await cam.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1&focus=aggregate%3Alist&in.view=the-lists`, { waitUntil: "load" });
    /*
     * A LOAD, NOT A HASH CHANGE: the address differs from the last only after
     * the #, so without one the camera kept the drag above, already at the
     * limit of how far the picture goes that way — and a drag the same way
     * moved nothing. With the left rail gone that limit is where the drag
     * above leaves it.
     */
    await cam.reload({ waitUntil: "load" });
    await cam.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
    await cam.waitForTimeout(1500);
    const before = await ground();
    /* The picture stands beside the map; the city beside it still pans under the hand. */
    const city = await cam.$(".graview-ground");
    let onThePicture = { ok: false, why: "no city drawn" };
    if (city) {
      const at = await city.boundingBox();
      const from = await cam.evaluate(() => {
        for (let y = 200; y < innerHeight - 80; y += 30) {
          for (let x = 80; x < innerWidth - 80; x += 30) {
            const el = document.elementFromPoint(x, y);
            if (el?.closest(".graview-ground") && !el.closest("[data-graview-view], button, a, input, [data-graview-overlay]")) return { x, y };
          }
        }
        return null;
      }) ?? { x: at.x + at.width / 2, y: at.y + at.height / 2 };
      await cam.mouse.move(from.x, from.y);
      await cam.mouse.down();
      for (let i = 1; i <= 10; i++) await cam.mouse.move(from.x - i * 24, from.y, { steps: 2 });
      await cam.mouse.up();
      await cam.waitForTimeout(400);
      const after = await ground();
      onThePicture = {
        moved: Math.round((before.latticeX ?? 0) - (after.latticeX ?? 0)),
        ok: Math.abs((after.latticeX ?? 0) - (before.latticeX ?? 0)) > 100,
      };
    }
    /*
     * THE GROUND TRAVELS WITH THE CARDS. The lattice, the plots and the roads
     * were drawn from the live pan and the destination's cell while the cards
     * rode the tween — so choosing a picture snapped the whole ground to the
     * new place on one frame and the buildings walked over to join it.
     */
    /*
     * THE PAGE'S CLOCK, STEPPED A FRAME AT A TIME. The ground's easing was
     * read on the page's own frames, and a starved runner drew so few of
     * them that an easing looked like a cut: two frames on 0.1.37's Nightly,
     * three on 0.1.35's — the same move, read at moments a busy machine had
     * chosen — and reading longer, asking three times and loosening what
     * "eased" meant each only moved where it failed. A tween runs on
     * requestAnimationFrame and performance.now, so the page's clock is
     * installed and paused once the city has settled, and stepped sixteen
     * milliseconds at a time after the press: every frame of the move is
     * drawn and read however slow the machine, and the claim judges the
     * move itself. Between steps the page is let render (three message hops,
     * which React's scheduler and the layout it measures ride on), and the
     * stepping goes on until the ground has moved and the scene says it has
     * settled, or thirty seconds have gone.
     */
    const measureTravel = async () => {
      await cam.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1`, { waitUntil: "load" });
      await cam.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
      await cam.waitForSelector(".graview-ground[data-graview-settled]", { timeout: 15_000 }).catch(() => {});
      await cam.clock.install();
      await cam.clock.pauseAt(Date.now() + 1_000);
      const read = () =>
        cam.evaluate(() => {
          const g = document.querySelector(".graview-ground");
          return {
            cell: Math.round(parseFloat(g?.style.getPropertyValue("--graview-lattice-cell") ?? "") || 0),
            x: Math.round(parseFloat(g?.style.getPropertyValue("--graview-lattice-x") ?? "") || 0),
            settled: g?.hasAttribute("data-graview-settled") ?? false,
          };
        });
      const rendered = () =>
        cam.evaluate(
          () =>
            new Promise((done) => {
              const hop = (left) => {
                if (left === 0) return done(undefined);
                const channel = new MessageChannel();
                channel.port1.onmessage = () => hop(left - 1);
                channel.port2.postMessage(0);
              };
              hop(3);
            }),
        );
      const seen = [{ ...(await read()), t: 0 }];
      await cam.evaluate(() => document.querySelector('[data-testid="showing-the-week"]')?.click());
      await rendered();
      const began = Date.now();
      for (let step = 1; Date.now() - began < 30_000; step++) {
        await cam.clock.runFor(16);
        await rendered();
        const now = { ...(await read()), t: step * 16 };
        seen.push(now);
        const moved = seen.some((one) => one.cell !== seen[0].cell || one.x !== seen[0].x);
        if (moved && now.settled && seen.slice(-4).every((one) => one.cell === now.cell && one.x === now.x)) break;
      }
      /*
       * A LEAP IS MOST OF THE WAY IN ONE STEP: a cut puts the whole move in
       * one frame; an easing puts no more than a share of it in any one. The
       * same rule for the lattice's cell as for where it stands — a picture
       * opens beside the map, and the city is laid out again in the room
       * left, at the same cell when the room's height is what held it.
       */
      const summary = (key) => {
        const whole = Math.abs(seen[seen.length - 1][key] - seen[0][key]);
        const stepsOf = seen.map((one, at) => (at > 0 ? Math.abs(one[key] - seen[at - 1][key]) : 0));
        return {
          steps: new Set(seen.map((one) => one[key])).size,
          jumps: stepsOf.filter((step) => step > Math.max(20, whole * 0.6)).length,
          share: whole === 0 ? 0 : Math.max(...stepsOf) / whole,
        };
      };
      const cell = summary("cell");
      const x = summary("x");
      const changed = seen.filter((one, at) => at > 0 && (one.cell !== seen[at - 1].cell || one.x !== seen[at - 1].x)).map((one) => one.t);
      return {
        steps: cell.steps,
        jumps: cell.jumps,
        share: cell.share,
        first: seen[0].cell,
        last: seen[seen.length - 1].cell,
        xSteps: x.steps,
        xJumps: x.jumps,
        xShare: x.share,
        xFirst: seen[0].x,
        xLast: seen[seen.length - 1].x,
        frames: seen.length,
        movingMs: changed.length > 0 ? changed[changed.length - 1] - changed[0] + 16 : 0,
      };
    };
    // Eased: five steps or more on the way, and no one step carrying most of the move.
    const eased = (steps, share) => steps >= 5 && share < 0.6;
    const traveled = (one) =>
      one.jumps === 0 &&
      one.xJumps === 0 &&
      (one.last !== one.first || one.xLast !== one.xFirst) &&
      (one.last === one.first || eased(one.steps, one.share)) &&
      (one.xLast === one.xFirst || eased(one.xSteps, one.xShare));
    const travel = await measureTravel();
    report.checks = {
      ...(report.checks ?? {}),
      theCityPansBesideAnOpenPicture: onThePicture,
      // Many small steps and no leap: the ground eased from one cell to the other.
      theGroundTravelsWithTheCards: {
        ...travel,
        // Whatever moved — the cell, where the ground stands, or both — eased there in many small steps and no leap, and something moved.
        ok: traveled(travel),
      },
    };
    report.camera = { start, zoomedIn, wheelAt: open, wheeled, buttonOut, buttonIn, dragged, onThePicture };
    await cam.close();
  } catch (error) {
    report.camera = { error: String(error).slice(0, 2000) };
  }
}

/*
 * A SEARCH IS A STOP, AND THE PICTURE IS THE RESULT LIST. `/` reaches the
 * Find box from the city; typing lights the districts the words found and
 * dims the rest, without piling up history; the strip names the hits as a
 * listbox; pressing a lit district's count lands inside it narrowed by the
 * same words; Back returns to the lit city; Escape clears the words. And
 * on a phone at a 32px root font the strip is a sheet, nothing scrolls
 * sideways, and nothing in the box is under 24px.
 */
async function aSearchIsAStop() {
  try {
    const find = await browser.newPage({ viewport: { width: 1560, height: 940 } });
    find.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    await find.goto(`${at("todo")}/scene/?today=2026-09-01#overview=1`, { waitUntil: "load" });
    await find.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
    await find.waitForTimeout(1200);
    const history = () => find.evaluate(() => window.history.length);
    const before = await history();
    await find.keyboard.press("/");
    const reached = await find.evaluate(() => document.activeElement?.getAttribute("data-testid"));
    await find.keyboard.type("deposit", { delay: 40 });
    await find.waitForTimeout(700);
    const lit = await find.evaluate(() => {
      const cards = [...document.querySelectorAll(".graview-kind-card[data-graview-emphasis]")];
      const box = document.querySelector('[data-testid="find-box"]');
      return {
        url: location.hash,
        lit: cards.filter((el) => el.getAttribute("data-graview-emphasis") === "lit").map((el) => el.closest("[data-graview-view]")?.getAttribute("data-graview-view")),
        dimmed: cards.filter((el) => el.getAttribute("data-graview-emphasis") === "dimmed").length,
        hits: [...document.querySelectorAll('[data-testid="find-hit"]')].map((el) => el.getAttribute("data-about")),
        role: box?.getAttribute("role"),
        expanded: box?.getAttribute("aria-expanded"),
        controls: box?.getAttribute("aria-controls") === document.querySelector('[data-testid="find-strip"]')?.id,
        count: document.querySelector('[data-testid="find-count"]')?.textContent ?? "",
      };
    });
    const typedHistory = await history();
    await find.keyboard.press("ArrowDown");
    await find.waitForTimeout(250);
    const active = await find.evaluate(() => {
      const id = document.querySelector('[data-testid="find-box"]')?.getAttribute("aria-activedescendant");
      return id ? document.getElementById(id)?.getAttribute("aria-selected") : null;
    });
    // Out of the box, then the lit district's count: into it, narrowed.
    await takeKeyboardOff(find);
    await find.click('[data-testid="hits-task"]');
    /*
     * Until the district has drawn, not 1.2 s: on the nightly's GPU leg the
     * address had moved by then and the district had not drawn its row or a
     * task yet (2026-12-10, run 48483767896). Its row and a task in it, and
     * the page still after them; a district that never draws is read as it
     * stands after fifteen seconds and fails by name.
     */
    await find
      .waitForFunction(
        () => location.hash.includes("in.q=") && document.querySelector('[data-testid="arrange-query"]') !== null && document.querySelector("[data-graview-pick^='t-']") !== null,
        undefined,
        { timeout: 15_000 },
      )
      .catch(() => {});
    await settled(find, { most: 5_000 });
    const landed = await find.evaluate(() => ({
      url: location.hash,
      row: document.querySelector('[data-testid="arrange-query"]')?.value ?? null,
      tasks: [...new Set([...document.querySelectorAll("[data-graview-pick^='t-']")].map((el) => el.getAttribute("data-graview-pick")))],
    }));
    await find.goBack();
    await find.waitForTimeout(900);
    const back = await find.evaluate(() => ({
      url: location.hash,
      box: document.querySelector('[data-testid="find-box"]')?.value,
      lit: document.querySelectorAll('.graview-kind-card[data-graview-emphasis="lit"]').length,
    }));
    await takeKeyboardOff(find);
    await find.keyboard.press("Escape");
    await find.waitForTimeout(500);
    const cleared = await find.evaluate(() => ({
      url: location.hash,
      lit: document.querySelectorAll(".graview-kind-card[data-graview-emphasis]").length,
    }));
    /*
     * A TYPO FINDS THE RECORD, SAID AS NEAR. "depsoit" is "deposit" with two
     * letters swapped: the strip names the deposit task and says it is near
     * the word typed, the count says so, and its district lights.
     */
    await find.keyboard.press("/");
    await find.keyboard.type("depsoit", { delay: 40 });
    await find.waitForTimeout(700);
    const typo = await find.evaluate(() => ({
      rows: [...document.querySelectorAll('[data-testid="find-hit"]')].map((el) => ({
        near: el.hasAttribute("data-near"),
        text: el.textContent ?? "",
      })),
      said: document.querySelector('[data-testid="find-near"]')?.textContent ?? "",
      count: document.querySelector('[data-testid="find-count"]')?.textContent ?? "",
      lit: [...document.querySelectorAll('.graview-kind-card[data-graview-emphasis="lit"]')].map((el) => el.closest("[data-graview-view]")?.getAttribute("data-graview-view")),
    }));
    await find.keyboard.press("Escape");
    /*
     * THE LIST STAYS STILL UNDER THE POINTER, AND ACTS ARE ASKED FOR. A
     * record the pointer passed over unfolded its acts under it and every
     * row below jumped. The pointer crosses three records: each is lit, and
     * no row is put in, taken out or moved; the lit record's acts stand in
     * the panel beside the list, and → reaches them there.
     */
    await find.keyboard.press("/");
    await find.keyboard.type("the", { delay: 40 });
    await find.waitForTimeout(700);
    const rowsNow = () =>
      find.evaluate(() =>
        [...document.querySelectorAll('[data-testid="find-list"] [role="option"]')].map((el) => {
          const r = el.getBoundingClientRect();
          return `${el.id}@${Math.round(r.top)}:${Math.round(r.height)}`;
        }),
      );
    const still = { before: await rowsNow(), lit: [] };
    const records = find.locator('[data-testid="find-hit"][data-about="node"]');
    for (let at = 0; at < Math.min(3, await records.count()); at++) {
      const box = await records.nth(at).boundingBox();
      if (!box) continue;
      await find.mouse.move(box.x + 30, box.y + box.height / 2, { steps: 3 });
      await find.waitForTimeout(250);
      const wanted = await records.nth(at).getAttribute("id");
      still.lit.push((await find.locator('[data-testid="find-box"]').getAttribute("aria-activedescendant")) === wanted);
    }
    still.after = await rowsNow();
    still.actsInList = await find.locator('[data-testid="find-list"] [data-testid="find-act"]').count();
    still.panelActs = await find.locator('[data-testid="find-panel"] [data-testid="find-act"]').count();
    await find.keyboard.press("ArrowDown");
    await find.keyboard.press("ArrowRight");
    await find.waitForTimeout(200);
    still.rightReaches = await find.evaluate(() => {
      const id = document.querySelector('[data-testid="find-box"]')?.getAttribute("aria-activedescendant");
      const el = id ? document.getElementById(id) : null;
      return el?.getAttribute("data-testid") === "find-act" && document.querySelector('[data-testid="find-panel"]')?.contains(el) === true;
    });
    still.keysTaught = (await find.locator('[data-testid="find-keys"]').textContent().catch(() => "")) ?? "";
    await find.keyboard.press("Escape");
    await find.close();

    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
    phone.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    await phone.goto(`${at("todo")}/scene/?today=2026-09-01`, { waitUntil: "load" });
    await phone.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 120_000 });
    await phone.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
    await phone.waitForTimeout(1200);
    // Find is Search in the one menu, at every width: pressed, the box opens over the bar's row (Graview HQ feature:f-one-menu-as-drawn).
    await openFind(phone);
    await phone.focus('[data-testid="find-box"]');
    await phone.keyboard.type("move", { delay: 40 });
    await phone.waitForTimeout(700);
    const onAPhone = await phone.evaluate(() => {
      const strip = document.querySelector('[data-testid="find-strip"]').getBoundingClientRect();
      const box = document.querySelector('[data-testid="find-box"]').getBoundingClientRect();
      const small = [...document.querySelectorAll('[data-testid="find-box"], [data-testid="find-hit"], [data-testid="find-acts-open"]')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && (r.height < 23.5 || r.width < 23.5)).length;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        width: innerWidth,
        strip: { left: Math.round(strip.left), top: Math.round(strip.top), width: Math.round(strip.width) },
        boxBottom: Math.round(box.bottom),
        boxWidth: Math.round(box.width),
        small,
        actsBefore: document.querySelectorAll('[data-testid="find-act"]').length,
        panel: document.querySelector('[data-testid="find-panel"]') !== null,
      };
    });
    // On a phone a record's acts are asked for: its "⋯" opens them under its row, and only then.
    const more = phone.locator('[data-testid="find-acts-open"]').first();
    onAPhone.asks = await more.isVisible().catch(() => false);
    if (onAPhone.asks) {
      await more.click();
      await phone.waitForTimeout(300);
      onAPhone.actsAfter = await phone.locator('[data-testid="find-act"]').count();
      onAPhone.smallActs = await phone.evaluate(() => [...document.querySelectorAll('[data-testid="find-act"]')].map((el) => el.getBoundingClientRect()).filter((r) => r.height < 23.5).length);
      onAPhone.scrollAfter = await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    }
    await phone.close();

    report.search = {
      reached, lit, before, typedHistory, active, landed, back, cleared, onAPhone, typo, still,
      ok:
        reached === "find-box" &&
        lit.url.includes("q=deposit") &&
        lit.lit.includes("kind:task") &&
        lit.dimmed > 0 &&
        typedHistory === before &&
        landed.url.includes("focus=aggregate%3Atask") &&
        landed.url.includes("in.q=deposit") &&
        back.url.includes("q=deposit") &&
        !back.url.includes("focus=aggregate%3Atask") &&
        back.lit > 0 &&
        !cleared.url.includes("q="),
    };
  } catch (error) {
    report.search = { error: String(error).slice(0, 2000) };
  }
}

try {
  vite = await startVite("todo", portFor("todo"));
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const page = await browser.newPage({ viewport: { width: 1560, height: 940 } });
  /*
   * A page that throws is not navigating, whatever the addresses say. The
   * blank screen this file now drives into was an unhandled React error
   * with a perfectly ordinary-looking hash behind it.
   */
  report.pageErrors = [];
  page.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
  /*
   * Each step under a deadline of its own (lib/deadline.mjs): a step that
   * hangs fails by its name in minutes, as a claim, and the chain gives it
   * its second look; it is not a browser that stopped.
   */
  for (const [name, run] of Object.entries({
    walkingThereAndBack: () => walkingThereAndBack(page),
    aViewThatDrawsBothEnds: () => aViewThatDrawsBothEnds(page),
    theAltitudeControlIsAToggle: () => theAltitudeControlIsAToggle(page),
    whatYouCanPressIsWhatYouCanSee: () => whatYouCanPressIsWhatYouCanSee(page),
    aMoveBelongsToTheStopItWasMadeAt: () => aMoveBelongsToTheStopItWasMadeAt(page),
    goingDeeperIntoADistrict: () => goingDeeperIntoADistrict(page),
    theProblemCountIsAControl,
    theSameTrueThingOnTheGround,
    aDistrictsNameIsNotMovedByHand,
    thePanelFloatsOverTheMap,
    tabNeverLandsUnderThePanel,
    theActThatRemovesWhereYouStand: () => theActThatRemovesWhereYouStand(page),
    theTwoDoorsAreStops: () => theTwoDoorsAreStops(page),
    aLensIsADriveIn,
    zoomAndPanByHand,
    aSearchIsAStop,
  })) {
    reach(name);
    await run();
  }
  reach.done();
} catch (error) {
  report.error = String(error).slice(0, 1800);
} finally {
  await browser?.close();
  if (vite) {
    vite.stop();
  }
}

const step = (name) => report.steps.find((entry) => entry.step === name);
const near = (value, target) => typeof value === "number" && Math.abs(value - target) < 0.03;
const between = (value, low, high) => typeof value === "number" && value > low && value < high;
/*
 * The stop without its selection. A stop's address carries what was selected
 * at it — deliberately, so returning restores the pane — and the click that
 * precedes a double-click's travel updates the departing stop's selection.
 * Claims about GOING BACK are claims about places.
 */
const placeOf = (hash) => {
  const params = new URLSearchParams((hash ?? "").replace(/^#/, ""));
  params.delete("sel");
  return params.toString();
};
/** The claims, judged from what the steps wrote, in the order the verdict has always listed them. */
const theVerdict = () => ({
  /*
   * A RELATION IS CAPTIONED ONCE at every stop walked. A caption per run of
   * the id-sorted frame said "the songs they are featured on" twice over one
   * artist, and — keyed by edge kind alone — left an old stop's captions on
   * the next one (W-095).
   */
  everyRelationIsCaptionedOnce:
    report.steps.length > 0 &&
    report.steps.every((step) => new Set(step.captions ?? []).size === (step.captions ?? []).length),
  // A kind with named pictures has a drive-in whose showings are real, labeled, focusable buttons, each in a tile that says its name whole and holds no other control or picture; a kind with only defaults has none.
  aDriveInHasAMarquee:
    (report.driveIn?.marquee?.length ?? 0) >= 2 &&
    report.driveIn.marquee.every((button) => /^Tasks: /.test(button.label ?? "") && button.focusable) &&
    report.driveIn?.noteDriveIn === false &&
    (report.driveIn?.tiles?.length ?? 0) === report.driveIn.marquee.length &&
    report.driveIn.tiles.every((tile) => tile.name.length > 0 && tile.label === `Tasks: ${tile.name}` && tile.controls === 1 && tile.pictures === 0),
  // Ctrl+wheel from altitude zooms the city — the cell grows — and says so in the corner.
  theWheelZoomsTheCity:
    (report.camera?.zoomedIn?.cell ?? 0) > (report.camera?.start?.cell ?? 0) * 1.1 &&
    report.camera?.zoomedIn?.level !== report.camera?.start?.level,
  // The plain wheel over the ground pans: the lattice, pinned to the city, moves with it.
  theWheelPansTheGround:
    report.camera?.wheeled !== undefined &&
    Math.abs((report.camera?.wheeled?.latticeX ?? 0) - (report.camera?.zoomedIn?.latticeX ?? 0)) > 20,
  // The corner controls zoom out and in.
  theZoomControlsWork:
    (report.camera?.buttonOut?.cell ?? 0) < (report.camera?.wheeled?.cell ?? 0) &&
    (report.camera?.buttonIn?.cell ?? 0) > (report.camera?.buttonOut?.cell ?? 0),
  // With a picture open beside it, the city still pans under the hand.
  theCityPansBesideAnOpenPicture: report.camera?.onThePicture?.ok === true,
  // And flying closer is travel, not a cut: the ground eases with the cards on it.
  theGroundTravelsWithTheCards: report.checks?.theGroundTravelsWithTheCards?.ok === true,
  /*
   * Dragged as far as it goes, the ground reaches the camera's limit: the far side is reachable. (It was "more than
   * 400 px" while choosing a picture flew the camera half as close again; the picture opens beside the map now, the
   * city keeps its size in the room left, and how far is far is the limit the scene itself says.)
   */
  theGroundReachesItsFarEdge:
    (report.camera?.buttonIn?.latticeX ?? 0) - (report.camera?.dragged?.latticeX ?? 0) > 40 &&
    Math.abs(Number((report.camera?.dragged?.pan ?? "0").split(",")[0])) >= (report.camera?.dragged?.reach?.[0] ?? Infinity) - 2,
  // Switching kinds: the panel gives the tasks' picture up for the lists', one panel and never two.
  switchingKindsSwapsThePicture:
    report.driveIn?.leavingBefore !== null &&
    report.driveIn?.leavingBefore !== report.driveIn?.afterSwitch?.title &&
    report.driveIn?.afterSwitch?.title === "The lists" &&
    report.driveIn?.afterSwitch?.panels === 1,
  // A pressed showing opens beside the map: docked at the side, wide enough to read, its text at its own size, nothing drawn over it, and no billboard on the plot.
  aPictureOpensBesideTheMapAtASizeYouRead:
    report.driveIn?.standing?.panel === "dock" &&
    // Floating over the map, a gap in from the right edge, not flush to it (see theMapPanelFloatsOver...).
    (report.driveIn?.standing?.right ?? 0) >= 4 &&
    (report.driveIn?.standing?.width ?? 0) >= 440 &&
    (report.driveIn?.standing?.font ?? 0) >= 12 &&
    report.driveIn?.standing?.scaled === false &&
    report.driveIn?.standing?.onTop === true &&
    report.driveIn?.standing?.screens === 0,
  // Pressing a showing at altitude changes in.view and stays up; the panel's Open is the way to its place.
  switchingAShowingStaysUp:
    (report.driveIn?.switched?.url ?? "").includes("in.view=the-month") && report.driveIn?.switched?.up === true,
  openGoesToThePlaceInOneGesture:
    report.driveIn?.landed?.up === false && (report.driveIn?.landed?.url ?? "").includes("in.view=the-month"),
  theDescentTweensFromThePlot: report.driveIn?.movedFromThePlot === true,
  // The browser's back and forward are the way: the bar draws no arrows of its own beside them.
  theBarDrawsNoArrowsOfItsOwn: report.steps.length > 0 && report.steps.every((one) => one.arrows === false),
  travelingChangesTheAddress: step("traveled")?.url !== step("landed")?.url,
  backActuallyGoesBack: placeOf(step("back once")?.url) === placeOf(step("traveled")?.url),
  // The pane you had open at that stop comes back with it.
  backRestoresTheSelection: (step("back once")?.url ?? "").includes("sel="),
  wentDeeperThanOnce: report.wentDeeper === true,
  eachTravelIsItsOwnStop: step("traveled again")?.url !== step("traveled")?.url,
  // Two stops back from two stops in is where you started.
  backAgainReachesTheStart: placeOf(step("back twice")?.url) === placeOf(step("landed")?.url),
  // The lists draw their tasks, the band draws them again, and no line restates it.
  aViewThatDrawsBothEndsDrawsTheRelation: (report.restated?.inside ?? 0) >= 12 && (report.restated?.chips ?? 0) >= 12 && report.restated?.holds === 0,
  // Nine entries on the week, nine lines to the lists that hold them.
  aCardsChipsDoNotSilenceItsLines: (report.restated?.entries ?? 0) >= 9 && (report.restated?.weekLines ?? 0) >= (report.restated?.entries ?? 0),
  // Forward is ONE step, not all the way back to where you had got to.
  forwardActuallyGoesForward: placeOf(step("forward once")?.url) === placeOf(step("traveled")?.url),
  // Where you are is said once, by the record's own card, not again by a crumb over it; Escape gets you out.
  theFocusIsNotNamedAgainOverThePicture: report.steps.every((one) => !(one.trail ?? "").includes("deposit")),
  escapeGetsYouHome: placeOf(step("home by escape")?.url) === placeOf(step("landed")?.url),
  // The altitude control: a toggle that names where it takes you.
  theControlSaysUpOnTheGround:
    report.control?.ground?.label === "Up" &&
    report.control?.ground?.name === "Up" &&
    report.control?.ground?.pressed === "false",
  // From altitude the control says what pressing it does — "Close the map" — and, to the keyboard, where you land.
  theControlSaysCloseTheMapFromAltitude:
    report.control?.altitude?.label === "Close the map" &&
    /^Close the map, down to /.test(report.control?.altitude?.name ?? "") &&
    report.control?.altitude?.pressed === "true",
  theMarkHasTwoStates:
    near(report.control?.ground?.wingOpacity, 0.75) && near(report.control?.altitude?.wingOpacity, 0),
  // Morphing where the scene morphs; cutting where it cuts.
  // Morphing where the property registers (a transition of it ran, or a frame stood between the states); cutting where it cannot.
  theMarkMovesAsTheSceneDoes: report.control?.midway?.registered
    ? report.control?.midway?.transitioned === true || between(report.control?.midway?.wingOpacity, 0.04, 0.71)
    : report.control?.midway?.transitioned !== true && near(report.control?.midway?.wingOpacity, 0.75),
  theControlComesBackDown:
    report.control?.groundAgain?.label === "Up" &&
    near(report.control?.groundAgain?.wingOpacity, 0.75),
  // An invisible box is not a target: the record answers on its content and nowhere else.
  // A move belongs to the stop it was made at: the next stop is the layout's, and Back has the arrangement.
  aNewStopStartsWhereTheLayoutPutsThings:
    (report.moves?.arranged?.pinned?.length ?? 0) > 0 &&
    report.moves?.arranged?.url.includes("pin.") &&
    report.moves?.traveled?.pinned?.length === 0 &&
    !report.moves?.traveled?.url.includes("pin.") &&
    (report.moves?.back?.pinned?.length ?? 0) > 0,
  // A kind with a lens goes INTO the lens; a kind without one opens in place.
  aDistrictWithAPictureGoesIntoIt:
    (report.districts?.withAPicture ?? "").includes("focus=aggregate%3Atask") &&
    (report.districts?.withAPicture ?? "").includes("zoom=1") &&
    !(report.districts?.withAPicture ?? "").includes("expand="),
  // A district's "⚠ N" is a control: a button, a fingertip tall, named for what it opens; pressed, it brings up as many problems as it said.
  aDistrictsProblemCountIsAControlThatRevealsItsProblems:
    (report.districtProblems?.asButton?.length ?? 0) > 0 &&
    report.districtProblems.asButton.every((one) => one.tag === "BUTTON" && one.height >= 24 && one.width >= 24 && /^\d+ problems? in /.test(one.name ?? "") && (one.title ?? "").includes(one.name ?? "~")) &&
    report.districtProblems.opened.panel === true &&
    report.districtProblems.opened.rows > 0 &&
    String(report.districtProblems.opened.rows) === report.districtProblems.asButton[0].said &&
    report.districtProblems.opened.said === report.districtProblems.asButton[0].said &&
    report.districtProblems.closed.panel === false &&
    report.districtProblems.closed.onBody === false &&
    // On the ground the card says its members plainly and the problems as the same control, which rises to the map with them open.
    report.districtProblems.onTheGround?.markOnTheMembers === false &&
    /^\d+ problems? in /.test(report.districtProblems.onTheGround.name ?? "") &&
    report.districtProblems.onTheGround.height >= 24 &&
    /^\d/.test(report.districtProblems.onTheGround.membersTitle ?? "") &&
    report.districtProblems.onTheGround.risen.up === true &&
    String(report.districtProblems.onTheGround.risen.rows) === report.districtProblems.onTheGround.said,
  // A district's name is not moved by hand from altitude: a drag that starts on it pans the city (plot and name together), writes no pin, and an old pin in a bookmark is ignored.
  aDistrictsNameDoesNotMoveWhenDragged:
    report.districtName?.resting !== null &&
    report.districtName?.dragged !== null &&
    // Under its plot, not over its buildings (the GPU path drew it at the plot's top on Chrome 157).
    report.districtName.resting.dy >= 0 &&
    // The name stands where it stood under its plot, and the city went with the hand.
    report.districtName.dragged.dx === report.districtName.resting.dx &&
    report.districtName.dragged.dy === report.districtName.resting.dy &&
    Math.hypot(report.districtName.dragged.tileX - report.districtName.resting.tileX, report.districtName.dragged.tileY - report.districtName.resting.tileY) > 20 &&
    !report.districtName.dragged.hash.includes("pin.") &&
    report.districtName.dragged.pinned === 0 &&
    report.districtName.bookmarked?.dx === report.districtName.resting.dx &&
    report.districtName.bookmarked?.dy === report.districtName.resting.dy &&
    report.districtName.bookmarked?.pinned === 0,
  // The panel beside the map floats over it: inset from the right and the foot, below the bar, rounded, edged and lifted — and nothing of the city stands under it.
  theMapPanelFloatsOverTheMapInsteadOfRunningFlushToItsEdges:
    ["1560", "390"].every((width) => {
      const one = report.mapPanel?.[width];
      return (
        one !== null &&
        one !== undefined &&
        one.right >= 4 &&
        one.bottom >= 4 &&
        one.belowTheBar === true &&
        one.radius > 0 &&
        one.shadow === true &&
        one.edge === true &&
        one.under.length === 0 &&
        // The scene is not narrowed or shortened by it: the ground runs to the picture's edges beneath it, and the gap shows the ground.
        one.groundRightGap <= 1 &&
        one.groundBottomGap <= 1 &&
        one.groundWidth >= Number(width) - 1 &&
        one.overlapsGround === true &&
        one.gapIsGround === true &&
        (width === "390" ? one.left >= 4 && one.kind === "sheet" : one.kind === "dock" && one.top >= (report.mapPanel[width].top ?? 0))
      );
    }),
  // Closer in, with the city running under the panel, Tab passes over a district wholly under it and brings one partly under it into
  // the part that is seen — at 1440 and 390. Some district is covered, and Tab still reaches districts, or the claim says nothing.
  tabNeverLandsOnADistrictThePanelCovers: ["1440", "390"].every((width) => {
    const one = report.coveredTab?.[width];
    if (!one) return false;
    const covered = Object.values(one.before ?? {}).filter((standing) => standing === "covered").length;
    return (
      covered > 0 &&
      one.landed.length > 0 &&
      one.landed.every((landing) => landing.coveredWhenLanded === false && landing.afterwards === "clear")
    );
  }),
  // A kind without one opens to its stop beside the map, in the panel a lens opens in, rather than in place over its neighbors;
  // chosen, it is listed there, every record in it.
  aDistrictWithoutOneIsListedBesideTheMap:
    (report.districts?.withoutOne ?? "").includes("focus=aggregate%3Areason") &&
    (report.districts?.withoutOne ?? "").includes("overview=1") &&
    (report.districts?.withoutOne ?? "").endsWith("|stop=reason") &&
    !(report.districts?.withoutOne ?? "").includes("expand=") &&
    report.districts?.listed?.panel === "dock" &&
    (report.districts?.listed?.rows ?? 0) > 0 &&
    (report.districts?.listed?.font ?? 0) >= 12 &&
    report.districts?.listed?.floating === 0,
  // Typing lights the districts the words found and dims the rest, as an adjustment rather than a stop per letter;
  // pressing a lit district lands inside it narrowed by the same words; Back returns to the lit city; Escape clears.
  typingLightsAndALitDistrictLandsNarrowed: report.search?.ok === true,
  // The box is a combobox over a listbox, ↓ moves an active descendant, and a live region says the count.
  theFindBoxIsACombobox:
    report.search?.lit?.role === "combobox" &&
    report.search?.lit?.expanded === "true" &&
    report.search?.lit?.controls === true &&
    report.search?.active === "true" &&
    /found/.test(report.search?.lit?.count ?? ""),
  // Inside the district only what the words found is drawn, and its row says the words.
  theDistrictOpensNarrowed:
    report.search?.landed?.row === "deposit" &&
    (report.search?.landed?.tasks ?? []).length === 1 &&
    report.search?.landed?.tasks?.[0] === "t-deposit",
  // At 390 and a 32px root font: a sheet the screen's width under the box, no sideways scroll, no target under 24px.
  theStripIsASheetOnAPhone:
    report.search?.onAPhone?.scrollWidth <= report.search?.onAPhone?.width &&
    report.search?.onAPhone?.strip?.left === 0 &&
    report.search?.onAPhone?.strip?.width >= report.search?.onAPhone?.width - 1 &&
    report.search?.onAPhone?.strip?.top >= report.search?.onAPhone?.boxBottom - 1 &&
    report.search?.onAPhone?.small === 0,
  // The pointer crossing three records lights each, and no row of the list is put in, taken out or moved; no act is unfolded in the list.
  theListStaysStillUnderThePointer:
    (report.search?.still?.lit ?? []).length === 3 &&
    report.search.still.lit.every(Boolean) &&
    JSON.stringify(report.search.still.before) === JSON.stringify(report.search.still.after) &&
    report.search.still.actsInList === 0,
  // A record's acts are asked for: beside the list on a desk, reached there by →; under the row on a phone only once its "⋯" is pressed.
  actsOpenOnlyWhenAskedFor:
    (report.search?.still?.panelActs ?? 0) > 0 &&
    report.search?.still?.rightReaches === true &&
    report.search?.onAPhone?.panel === false &&
    report.search?.onAPhone?.actsBefore === 0 &&
    report.search?.onAPhone?.asks === true &&
    (report.search?.onAPhone?.actsAfter ?? 0) > 0 &&
    report.search?.onAPhone?.smallActs === 0 &&
    report.search?.onAPhone?.scrollAfter === true,
  // The strip says its keys under the list on a desk.
  theStripTeachesItsKeys: /move/.test(report.search?.still?.keysTaught ?? "") && /actions/.test(report.search?.still?.keysTaught ?? ""),
  // "depsoit" finds "Pay the deposit": a row said as near the word typed, the count says how many are near, and its district lights.
  aTypoFindsTheRecordSaidAsNear:
    (report.search?.typo?.rows ?? []).some((row) => row.near && row.text.includes("Pay the deposit")) &&
    /Near “depsoit”/.test(report.search?.typo?.said ?? "") &&
    /near/.test(report.search?.typo?.count ?? "") &&
    (report.search?.typo?.lit ?? []).includes("kind:task"),
  // The act that removes what you are standing in leaves you somewhere real.
  theStopSurvivesWhatItNames: report.removed?.ok === true,
  whatYouCanPressIsWhatYouCanSee:
    report.hitArea?.stamped === 0 &&
    typeof report.hitArea?.title === "string" &&
    report.hitArea.title.length > 0 &&
    report.hitArea?.pressedLandsOnIt === true,
});
// A step that never reached what a claim reads fails that verdict by name, and never throws past the verdict (lib/deadline.mjs).
report.verdict = judgedWhole(theVerdict, report);
report.passed =
  Object.values(report.verdict).every(Boolean) &&
  !report.error &&
  (report.pageErrors?.length ?? 0) === 0;

mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/navigation.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(report.verdict, null, 2)}\n\nwrote docs/navigation.json\n`);
process.exit(report.passed ? 0 : 1);
