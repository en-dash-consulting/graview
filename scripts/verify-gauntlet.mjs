#!/usr/bin/env node
/**
 * The awkward example, driven into as many states as it has.
 *
 * Every other harness drives a tame fixture: short unique ASCII names, one
 * person, permitted seats, a few dozen records. `apps/gauntlet` is the
 * opposite on purpose — long, accented, case-variant and duplicate names, a
 * kind with no label field, an edge name on two kinds, two relations
 * between one pair, a lifecycle with retired members, a volunteer refused
 * nearly everything, an agent seat, a calendar over two kinds, and four
 * thousand records (see its `src/domain/schema.ts`).
 *
 * This harness's job is to REACH states: both faces, at 1440 and at 390,
 * in both schemes, as every seat; districts opened, records with long and
 * duplicate names focused, the calendar opened and paged, asks and forms
 * opened and put away with Escape, acts pressed from the keyboard, undone.
 * It judges very little itself — whether each state was reached, and that
 * nothing threw — because the rules that hold on every screen belong to
 * the in-page watch that `launchEngine` attaches, which judges every state
 * this reaches without this file having to know what the rules are.
 *
 *   node scripts/verify-gauntlet.mjs [--headed] [--engine=webkit]
 *
 * Writes docs/gauntlet.json.
 */
import { unfold } from "./lib/menu-more.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { serving } from "./lib/serve.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { openActivity, openFind as openFindFromTheMenu, pressInTheMenu } from "./lib/bar.mjs";
import { settled } from "./lib/settled.mjs";
import { takeKeyboardOff } from "./lib/leave.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const PORT = portFor("gauntlet");
const BASE = at("gauntlet");

/** Every seat the app offers, by the id `?as=` takes — none of them a name. */
const ALL_SEATS = [
  { id: "u-4f1c9a", who: "chair" },
  { id: "u-9b27e0", who: "reviewer" },
  { id: "u-02d8c4", who: "volunteer" },
  { id: "agent-sched-7", who: "agent" },
  { id: "u-anon-0", who: "visitor" },
];
/*
 * QUICK, while iterating (GRAVIEW_QUICK, `pnpm verify --quick`): the seat
 * that may do most and the seat that may do least, in one scheme — the
 * nine-minute sweep in about two. The nightly walks every seat.
 */
const QUICK = process.env["GRAVIEW_QUICK"] === "1";
const SEATS = QUICK ? ALL_SEATS.filter((seat) => seat.who === "chair" || seat.who === "volunteer") : ALL_SEATS;
const WIDTHS = [1440, 390];
/** The seats whose role grants an act on a talk; the volunteer and the visitor have none. */
const MAY_ACT_ON_A_TALK = ["chair", "reviewer", "agent"];
const SCHEMES = QUICK ? ["light"] : ["light", "dark"];
/*
 * Who is on staff is the program's own people's to see
 * (apps/gauntlet/src/domain/policy.ts, `sees`): the visitor, with no role,
 * is shown six districts, and a staff member is kept from it on both faces.
 */
const MAY_SEE_STAFF = ["chair", "reviewer", "volunteer", "agent"];
const seesStaff = (seat) => MAY_SEE_STAFF.includes(ALL_SEATS.find((one) => one.id === seat)?.who);
/*
 * Where a speaker comes from is the program's own people's to see too, by a
 * sight that hides a field (Roadmap f-field-sight): the visitor reads Wei
 * Zhang and not "Canada" — on the page, in a search, in the city — and the
 * program's own people read both. The same seats as the staff.
 */
const seesCountry = seesStaff;

/*
 * Records chosen for their shape, by the ids the seed generator mints
 * (apps/gauntlet/scripts/generate-seed.mjs is deterministic, so these are
 * stable). A rename there fails here as "not reached", by name.
 */
const RECORDS = {
  longTalk: "talk:uber-die-zuverlassigkeit-verteilter-systeme-erfahrungen-aus-a-startup-that-grew-faster-than-its-database",
  submittedTalk: "talk:uber-die-zuverlassigkeit-verteilter-systeme-erfahrungen-aus-a-municipal-water-utility-6",
  openingRemarks: "talk:opening-remarks-7",
  weiZhang: "speaker:wei-zhang-2",
  nonLatin: "speaker:王-芳",
  longSpeaker: "speaker:maximiliane-franziska-wilhelmina-von-hohenzollern-sigmaringen-ostbrandenburg",
  room: "room:aula",
  staff: "staff:sam-taylor-2",
  workshop: "workshop:hands-on-fifty-people-twenty-four-chairs-and-one-projector",
  session: "session:2026-day-1-morning-track-a-distributed-systems-and-the-long-tail-of-reliability-engineering",
  /*
   * Two kinds sharing a field name, chosen together through one rule
   * (carried from walks XI and XII, W-228): a workshop whose leader presents
   * both of next year's keynotes that day. A talk's status and a workshop's
   * are each in words of their own.
   */
  clashingWorkshop: "workshop:hands-on-planning-the-next-ten-years-with-the-keynote-speaker",
  clashingTalks: ["talk:keynote-the-next-ten-years-of-the-program", "talk:keynote-the-next-ten-years-of-the-program-revisited"],
};

const report = { at: new Date().toISOString(), engine: ENGINE, states: [], pageErrors: [], checks: {} };

const focusHash = (id) => `#focus=${encodeURIComponent(id)}&sel=${encodeURIComponent(id)}`;
const pagePath = (plural, id) => `/${plural}/${encodeURIComponent(id)}`;

/**
 * One state: what was asked, whether it was reached, and anything the page
 * threw while getting there. A step that throws is recorded as not reached
 * and the walk goes on — one broken door must not hide every room behind it.
 */
async function reach(page, where, name, step) {
  const before = page.__errors.length;
  let reached = false;
  let detail;
  let error;
  try {
    const result = await Promise.race([
      step(),
      new Promise((_, fail) => setTimeout(() => fail(new Error("timed out after 60s")), 60_000)),
    ]);
    reached = result === undefined ? true : Boolean(result.reached ?? result);
    detail = typeof result === "object" && result !== null ? result.detail : undefined;
  } catch (thrown) {
    error = String(thrown?.message ?? thrown).split("\n")[0].slice(0, 240);
  }
  const threw = page.__errors.slice(before);
  report.states.push({
    state: name,
    ...where,
    reached,
    ...(detail !== undefined ? { detail } : {}),
    ...(error ? { error } : {}),
    ...(threw.length > 0 ? { pageErrors: threw } : {}),
  });
  process.stdout.write(`${reached && threw.length === 0 ? "ok  " : "MISS"} ${where.face.padEnd(5)} ${String(where.width).padEnd(4)} ${where.scheme.padEnd(5)} ${where.seat.padEnd(9)} ${name}${error ? ` — ${error}` : ""}${threw.length ? ` — threw: ${threw[0]}` : ""}\n`);
  return reached;
}

async function newPage(browser, width, scheme) {
  const page = await browser.newPage({ viewport: { width, height: width < 600 ? 844 : 900 }, colorScheme: scheme });
  page.__errors = [];
  page.on("pageerror", (thrown) => {
    const text = String(thrown).slice(0, 240);
    page.__errors.push(text);
    report.pageErrors.push(text);
  });
  return page;
}

/** Find, as a person reaches it: Search in the one menu, which opens the box over the bar's row (Graview HQ feature:f-one-menu-as-drawn). */
async function openFind(page) {
  await openFindFromTheMenu(page);
  await page.click('[data-testid="find-box"]');
}

/** Open a URL of the app as a seat, in a scheme, and wait until the store has opened. */
async function open(page, path, { scheme, seat, hash = "" }) {
  const query = new URLSearchParams({ theme: scheme, as: seat });
  const [pathname, extra] = path.split("?");
  const url = `${BASE}${pathname}?${query}${extra ? `&${extra}` : ""}${hash}`;
  await page.goto(url, { waitUntil: "load", timeout: 120_000 });
  await page.waitForFunction(() => "__graviewReady" in window, undefined, { timeout: 120_000 });
  await settled(page, { most: 1500 });
}

const count = (page, selector) => page.evaluate((s) => document.querySelectorAll(s).length, selector);
const has = async (page, selector) => (await count(page, selector)) > 0;
const go = async (page, hash, settle = 1500) => {
  await page.evaluate((next) => {
    window.location.hash = next;
  }, hash);
  await settled(page, { most: settle });
};
/**
 * A record's acts: the menu the acts key opens on its card, at any width —
 * the scene draws no strip beside a selection any more. Opened from the
 * keyboard, as the walk's acts are pressed from it.
 */
const showActs = async (page, id) => {
  if (await has(page, '[data-testid="context-menu"]')) return;
  const card = await page.evaluate((target) => {
    const one = document.querySelector(`[data-graview-view="${CSS.escape(target)}"]`);
    one?.focus();
    return one !== null;
  }, id);
  if (card) await page.keyboard.press("a");
  await page.waitForSelector('[data-testid="context-menu"]', { timeout: 5000 }).catch(() => {});
  await settled(page, { most: 300 });
};
/**
 * Every place the bar offers, by what it is called (on the bar's row on a
 * desk, in the pill's sheet on a phone): those standing on the row and
 * those folded under More (drawn, hidden, until it opens) alike.
 */
const barNames = (page) =>
  page.evaluate(() => [...document.querySelectorAll('[data-testid="app-bar"] [data-place-path]')].map((entry) => (entry.lastElementChild?.textContent ?? entry.textContent ?? "").trim()));
/** A bar that names no place twice, and names the timetable — one calendar over talks and workshops — once. */
const namesEachPlaceOnce = async (page) => {
  const names = await barNames(page);
  const twice = names.filter((name, at) => names.indexOf(name) !== at);
  return { reached: twice.length === 0 && names.filter((name) => name === "The timetable").length === 1, detail: { names, twice } };
};

/** Rise to altitude whichever way the toggle stands. */
const rise = async (page) => {
  const up = await page.evaluate(() => document.querySelector('[data-testid="overview"]')?.getAttribute("aria-pressed") === "true");
  if (!up) {
    await page.click('[data-testid="overview"]');
    await settled(page, { most: 1200 });
  }
};

/* ------------------------------------------------------------- landings */

/** Both faces, both widths, both schemes, every seat: the door each one walks in by. */
async function landings(browser) {
  for (const width of WIDTHS) {
    for (const scheme of SCHEMES) {
      const page = await newPage(browser, width, scheme);
      for (const { id: seat } of SEATS) {
        const scene = { face: "scene", width, scheme, seat };
        await reach(page, scene, "the city from altitude", async () => {
          await open(page, "/scene/", { scheme, seat, hash: "#overview=1" });
          const districts = await count(page, '[data-graview-view^="kind:"]');
          return { reached: districts === (seesStaff(seat) ? 7 : 6), detail: districts };
        });
        const pages = { face: "pages", width, scheme, seat };
        await reach(page, pages, "the pages' home", async () => {
          await open(page, "/", { scheme, seat });
          return has(page, '[data-testid="app-home"]');
        });
      }
      await page.close();
    }
  }
  /*
   * THE NARROWEST PHONE AT A READER'S LARGEST TEXT (W-189): the bar's
   * person was pushed 23 pixels past the edge of every page of the tool
   * library at 320 wide and 32px text. The watch judges the sideways scroll;
   * this is the state for it to judge.
   */
  const narrow = await newPage(browser, 320, "light");
  await open(narrow, "/", { scheme: "light", seat: SEATS[0].id });
  await narrow.evaluate(() => { document.documentElement.style.fontSize = "32px"; });
  await settled(narrow, { most: 1200 });
  await narrow.close();
}

/* ---------------------------------------------------------- the scene */

/**
 * A walk through the scene as one seat, at one width, in one scheme:
 * districts, long and duplicate names, the calendar, an ask put away with
 * Escape, an act pressed from the keyboard, and the turn taken back.
 */
async function sceneWalk(browser, { width, scheme, seat, who }) {
  const page = await newPage(browser, width, scheme);
  const where = { face: "scene", width, scheme, seat };
  await open(page, "/scene/", { scheme, seat, hash: "#overview=1" });

  /* The scene's bar read "The timetable · The timetable": one calendar over two kinds was a tab per kind. */
  await reach(page, where, "the scene's bar names each picture once", () => namesEachPlaceOnce(page));

  for (const kind of ["talk", "speaker", "session"]) {
    await reach(page, where, `the ${kind} district listed beside the map`, async () => {
      await rise(page);
      // The district chosen before is put down first: on a phone its sheet stands over the city.
      if ((await page.locator("[data-graview-map-panel]").count()) > 0) {
        await page.locator('[data-testid="map-panel-close"]').first().click();
        await settled(page, { most: 400 });
      }
      const control = page.locator(`[data-testid="open-${kind}"]`).first();
      // On a phone a district can stand past the edge of the ground; its sign brings it in, as a person would press it.
      const sign = page.locator(`[data-graview-past-edge="kind:${kind}"]`).first();
      if ((await sign.count()) > 0) {
        await sign.click();
        await settled(page, { most: 800 });
      }
      await control.click();
      await settled(page, { most: 1200 });
      return { reached: (await control.getAttribute("aria-expanded")) === "true", detail: await count(page, '[data-testid="district-panel"] [data-graview-record]') };
    });
  }

  await reach(page, where, "a district gone deeper into", async () => {
    await go(page, "#focus=aggregate%3Atalk", 2500);
    return has(page, '[data-graview-view="aggregate:talk"]');
  });

  for (const [label, id] of [
    ["a talk with a long, shared-prefix title focused", RECORDS.longTalk],
    ["one of ten Opening Remarks focused", RECORDS.openingRemarks],
    ["one of three Wei Zhangs focused", RECORDS.weiZhang],
    ["a speaker named in Han script focused", RECORDS.nonLatin],
    ["a speaker with a seventy-character name focused", RECORDS.longSpeaker],
    ["a room with no label field focused", RECORDS.room],
    ["a workshop over its room's seats focused", RECORDS.workshop],
  ]) {
    await reach(page, where, label, async () => {
      await go(page, focusHash(id), 2000);
      return { reached: await has(page, `[data-graview-view="${id}"]`), detail: await page.evaluate(() => location.hash) };
    });
  }

  if (seesStaff(seat)) {
    await reach(page, where, "one of two staff members of one name focused", async () => {
      await go(page, focusHash(RECORDS.staff), 2000);
      return { reached: await has(page, `[data-graview-view="${RECORDS.staff}"]`), detail: await page.evaluate(() => location.hash) };
    });
  } else {
    await reach(page, where, "a staff member kept from a seat that may not see them", async () => {
      await go(page, focusHash(RECORDS.staff), 2000);
      return { reached: !(await has(page, `[data-graview-view="${RECORDS.staff}"]`)), detail: await page.evaluate(() => location.hash) };
    });
  }

  await reach(page, where, "the acts on a submitted talk, withheld acts shown", async () => {
    await go(page, focusHash(RECORDS.submittedTalk), 2000);
    await showActs(page, RECORDS.submittedTalk);
    const more = page.locator('[data-testid="withheld-more"]');
    if (await more.count()) await more.first().click();
    await settled(page, { most: 400 });
    const offered = await count(page, '[data-testid="affordances"] [data-affordance]');
    const withheld = await count(page, '[data-testid="withheld"] [data-affordance]');
    return { reached: offered + withheld > 0, detail: { offered, withheld } };
  });

  /*
   * TWO KINDS SHARING A FIELD, CHOSEN THROUGH THE RULE THEY BREAK (carried
   * from walks XI and XII, W-228). The problem pressed under the standing
   * chooses the workshop and both keynotes at once, and its acts open over
   * them: what is offered there whole is the watch's to judge — an
   * alignment of their `status` told a value one kind's input refuses is
   * offered-then-refused — and the chair presses the repair and takes it
   * back, so the offer is walked to the store and not only drawn.
   */
  await reach(page, where, "a workshop and two talks chosen through the rule they break", async () => {
    await go(page, "#overview=1", 1500);
    // Notifications is an item of the one menu, opened from the mark (Graview HQ feature:f-one-menu-as-drawn).
    const standing = page.locator('[data-testid="app-menu"] [data-testid="inbox-button"]');
    if ((await standing.count()) === 0) return { reached: false, detail: "no Notifications in the menu on the scene" };
    await pressInTheMenu(page, '[data-testid="inbox-button"]');
    // A seat that may not fix it is told of it under Updates, and the inbox need not open there: For you, then.
    await page.locator('[data-testid="inbox-tab-for-you"]').click({ timeout: 10_000 }).catch(() => {});
    // The rows are fetched with the bar's panes, as the bell is first pressed.
    await page.waitForSelector('[data-testid="problems"] button', { timeout: 10_000 }).catch(() => {});
    const problem = page.locator('[data-testid="problems"] button', { hasText: "leads Hands-on: Planning the Next Ten Years" }).locator("visible=true").first();
    if ((await problem.count()) === 0) return { reached: false, detail: `the problem is not listed: bell ${await standing.getAttribute("aria-label")}, inbox ${await page.locator('[data-testid="inbox"]').count()}, rows ${JSON.stringify(await page.locator('[data-testid="problems"] button').allTextContents())}` };
    await problem.click();
    await page.waitForSelector('[data-testid="context-menu"]', { timeout: 10_000 }).catch(() => {});
    await settled(page, { most: 800 });
    const chosen = await page.evaluate(() => decodeURIComponent(location.hash));
    const wanted = [RECORDS.clashingWorkshop, ...RECORDS.clashingTalks];
    const offered = await page.evaluate(() => [...document.querySelectorAll('[data-testid="affordances"] [data-affordance]:not([disabled])')].map((one) => one.textContent?.trim() ?? ""));
    // Neither kind's status told the other's words, nor one brought "in line" through a relation only the others hold.
    const aligned = offered.filter((label) => (/align/i.test(label) && /status/i.test(label)) || /in line with the others/.test(label));
    let repaired = null;
    if (who === "chair") {
      const repair = page.locator('[data-affordance^="invariant:a-leader-is-free-on-their-workshops-day"]').locator("visible=true").first();
      if ((await repair.count()) > 0) {
        await repair.focus();
        await page.keyboard.press("Enter");
        await settled(page, { most: 1200 });
        repaired = !(await page.locator('[data-testid="problems"] button', { hasText: "leads Hands-on: Planning the Next Ten Years" }).count());
        // Taken back, so the walk after it meets the seed as it was.
        await openActivity(page);
        await settled(page, { most: 800 });
        const undo = page.locator('[data-testid="undo-turn"]');
        if ((await undo.count()) > 0) await undo.first().click();
        await settled(page, { most: 800 });
        await page.keyboard.press("Escape");
        await settled(page, { most: 400 });
      } else repaired = false;
    }
    await page.keyboard.press("Escape");
    await settled(page, { most: 400 });
    // Back on the talk the next steps open their acts over.
    await go(page, focusHash(RECORDS.submittedTalk), 2000);
    return {
      reached: wanted.every((id) => chosen.includes(id)) && aligned.length === 0 && repaired !== false,
      detail: { offered, aligned, ...(repaired === null ? {} : { repaired }) },
    };
  });

  /*
   * A seat with no act on a talk reaches a different state — the acts with
   * every one withheld — and that is the state worth reaching for it.
   */
  if (!MAY_ACT_ON_A_TALK.includes(who)) {
    await reach(page, where, "a talk with every act withheld", async () => {
      await showActs(page, RECORDS.submittedTalk);
      const offered = await count(page, '[data-testid="affordances"] [data-affordance]:not([disabled])');
      return { reached: offered === 0, detail: { offered } };
    });
  } else await reach(page, where, "an ask opened from the acts and put away with Escape", async () => {
    await showActs(page, RECORDS.submittedTalk);
    const asks = page.locator('[data-testid="affordances"] [data-affordance]:not([disabled])', { hasText: /Add a presenter|Say what it is about|Give it a slot/ });
    if ((await asks.count()) === 0) return { reached: false, detail: "this seat is offered no act that asks" };
    // Past the menu's first few acts, the rest wait behind More…, as a person finds them.
    if (!(await asks.first().isVisible().catch(() => false))) await unfold(page);
    await asks.first().focus();
    await page.keyboard.press("Enter");
    await settled(page, { most: 900 });
    const asked = await has(page, "[data-graview-asking]");
    await page.keyboard.press("Escape");
    await settled(page, { most: 600 });
    return { reached: asked && !(await has(page, "[data-graview-asking]")), detail: { asked } };
  });

  await reach(page, where, "the Find box asked for a name ten records share", async () => {
    await openFind(page);
    await page.fill('[data-testid="find-box"]', "");
    await page.keyboard.type("Opening Remarks", { delay: 20 });
    await settled(page, { most: 1500 });
    const hits = await count(page, '[data-testid="find-strip"] [data-testid="find-hit"]');
    await page.keyboard.press("Escape");
    await settled(page, { most: 500 });
    return { reached: hits > 1, detail: { hits } };
  });

  /*
   * Typed as text the keyboard has no key for (an IME's, Playwright's
   * insertText). With a talk of a hundred characters focused at a desk,
   * the trail's crumb squeezed the Find box to 23px, and Chromium commits
   * such text into a field that narrow with the caret left at the start:
   * "Плинов" read "вонилП" and found nothing. The box now keeps a floor and
   * the crumb truncates (the Shell and the Trail in @graview/primitives).
   */
  await reach(page, where, "the Find box asked in another script", async () => {
    await openFind(page);
    await page.fill('[data-testid="find-box"]', "");
    await page.keyboard.type("Плинов", { delay: 20 });
    await settled(page, { most: 1500 });
    const hits = await count(page, '[data-testid="find-strip"] [data-testid="find-hit"]');
    await page.keyboard.press("Escape");
    await settled(page, { most: 500 });
    return { reached: hits > 0, detail: { hits } };
  });

  await reach(page, where, "the timetable over talks and workshops opened", async () => {
    await go(page, "#focus=aggregate%3Atalk&in.view=the-timetable", 3000);
    return has(page, '[data-testid="calendar"]');
  });

  await reach(page, where, "the timetable paged a week on", async () => {
    await page.locator('[data-testid="calendar"] button[aria-label="Next"]').first().click();
    await settled(page, { most: 1200 });
    return has(page, '[data-testid="calendar"]');
  });

  await reach(page, where, "the timetable over all ten editions", async () => {
    // Buttons at a desk, a select on a phone: the same ranges either way.
    const button = page.locator('[data-testid="calendar-range-years"]');
    if ((await button.count()) > 0) await button.first().click();
    else await page.locator('select[data-testid="calendar-ranges"]').first().selectOption("years");
    await settled(page, { most: 2000 });
    return { reached: await has(page, '[data-testid="calendar"]'), detail: await page.evaluate(() => location.hash) };
  });

  await reach(page, where, "the workshops' timetable, the calendar's second kind", async () => {
    await go(page, "#focus=aggregate%3Aworkshop&in.view=the-timetable", 2500);
    return has(page, '[data-testid="calendar"]');
  });

  await reach(page, where, "what the talks are about, at real size", async () => {
    await go(page, "#focus=aggregate%3Atalk&in.view=what-the-talks-are-about", 3000);
    return has(page, '[data-graview-view="aggregate:talk"]');
  });

  /*
   * AN ACT, PRESSED FROM THE KEYBOARD, AND TAKEN BACK. Each seat presses
   * the act it may take: the chair and the reviewer accept a submitted
   * talk, the volunteer checks a speaker in, the scheduler moves a
   * session's room. A visitor may take none, so walks past both.
   */
  const act = {
    chair: [RECORDS.submittedTalk, /Accept it/],
    reviewer: [RECORDS.submittedTalk, /Accept it/],
    volunteer: [RECORDS.weiZhang, /Check them in/],
    agent: [RECORDS.session, /Say which room/],
  }[who];
  let pressed = false;
  if (act) await reach(page, where, "an act pressed from the keyboard", async () => {
    await go(page, focusHash(act[0]), 2000);
    await showActs(page, act[0]);
    const button = page.locator('[data-testid="affordances"] [data-affordance]:not([disabled])', { hasText: act[1] });
    if ((await button.count()) === 0) return { reached: false, detail: `${who} is offered no ${act[1]}` };
    await button.first().focus();
    await page.keyboard.press("Enter");
    await settled(page, { most: 1200 });
    // An act that still asks: answer each question with its first offer, by the keyboard.
    for (let step = 0; step < 3 && (await has(page, "[data-graview-asking]")); step++) {
      const choice = page.locator("[data-graview-asking] button:not([disabled])").first();
      if ((await choice.count()) === 0) break;
      await choice.focus();
      await page.keyboard.press("Enter");
      await settled(page, { most: 800 });
    }
    if (await has(page, "[data-graview-asking]")) {
      await page.keyboard.press("Escape");
      return { reached: false, detail: "the act asked for more than a choice" };
    }
    pressed = true;
    return true;
  });

  if (act) await reach(page, where, "the turn taken back from the activity", async () => {
    await openActivity(page);
    await settled(page, { most: 800 });
    const undo = page.locator('[data-testid="undo-turn"]');
    if (!pressed || (await undo.count()) === 0) {
      await page.keyboard.press("Escape");
      return { reached: false, detail: pressed ? "no turn to take back" : "nothing was pressed" };
    }
    await undo.first().click();
    await settled(page, { most: 1000 });
    const refused = await page.evaluate(() => document.querySelector('[data-testid="undo-refused"]')?.textContent ?? null);
    await page.keyboard.press("Escape");
    await settled(page, { most: 400 });
    return { reached: refused === null, detail: refused ?? undefined };
  });

  await reach(page, where, "the keyboard walked from the page and Escape pressed", async () => {
    await go(page, focusHash(RECORDS.longTalk), 1500);
    await takeKeyboardOff(page);
    for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await settled(page, { most: 400 });
    return { reached: true, detail: await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null) };
  });

  await reach(page, where, "the profile opened and the seats listed", async () => {
    await page.click('[data-testid="app-menu-open"]');
    await settled(page, { most: 500 });
    // The seats the person's menu lists, not the ask field at the picture's foot.
    const seats = await count(page, '[data-testid="app-menu"] [data-testid^="seat-"]');
    await page.keyboard.press("Escape");
    await settled(page, { most: 300 });
    return { reached: seats === ALL_SEATS.length, detail: { seats } };
  });

  if (who === "chair") {
    await reach(page, where, "the studio opened over the declaration", async () => {
      await page.click('[data-testid="app-menu-open"]');
      await settled(page, { most: 400 });
      await page.click('[data-testid="studio-place"]');
      await page.waitForSelector('[data-testid="studio"]', { timeout: 30_000 });
      await settled(page, { most: 1200 });
      const shown = await has(page, '[data-testid="studio"]');
      await page.goBack();
      await settled(page, { most: 1000 });
      return shown;
    });
  }
  await page.close();
}

/* ---------------------------------------------------------- the pages */

async function pagesWalk(browser, { width, scheme, seat, who }) {
  const page = await newPage(browser, width, scheme);
  const where = { face: "pages", width, scheme, seat };
  const visit = (name, path, selector) =>
    reach(page, where, name, async () => {
      await open(page, path, { scheme, seat });
      // Waited for by what the place is known by: a page can stand still for a moment before it draws it (a dozen workshops' "See all" did).
      await page.locator(selector).first().waitFor({ state: "attached", timeout: 10_000 }).catch(() => {});
      return { reached: await has(page, selector), detail: { wide: await page.evaluate(() => document.documentElement.scrollWidth) } };
    });

  await reach(page, where, "the pages' bar names each place once", async () => {
    await open(page, "/", { scheme, seat });
    return namesEachPlaceOnce(page);
  });
  await visit("the talks, every one of two thousand", "/talks", '[data-testid="records"]');
  await visit("the talks, the past widened", "/talks?filter=is%3Aany", '[data-testid="records"]');
  await visit("the speakers", "/speakers", '[data-testid="records"]');
  if (seesStaff(seat)) await visit("the staff, a mass noun", "/staff", '[data-testid="records"] [href*="/staff/"]');
  else
    await reach(page, where, "the staff kept from a seat that may not see them", async () => {
      await open(page, "/staff", { scheme, seat });
      return { reached: !(await has(page, '[href*="/staff/"]')), detail: await page.evaluate(() => document.title) };
    });
  await visit("a talk with a long, shared-prefix title", pagePath("talks", RECORDS.longTalk), '[data-testid="record-fields"]');
  await visit("one of ten Opening Remarks", pagePath("talks", RECORDS.openingRemarks), '[data-testid="record-fields"]');
  await visit("one of three Wei Zhangs", pagePath("speakers", RECORDS.weiZhang), '[data-testid="record-fields"]');
  await reach(page, where, seesCountry(seat) ? "where a speaker comes from shown to a seat that may see it" : "where a speaker comes from kept from a seat that may not see it", async () => {
    await open(page, pagePath("speakers", RECORDS.weiZhang), { scheme, seat });
    await page.waitForSelector('[data-testid="record-fields"]', { timeout: 30_000 });
    const page_ = await page.evaluate(() => document.body.innerText);
    await open(page, "/search?q=Canada", { scheme, seat });
    await settled(page, { most: 500 });
    const found = await page.locator('[data-testid="search-hit"]').count();
    const shown = page_.includes("Canada");
    return { reached: seesCountry(seat) ? shown && found > 0 : !shown && found === 0, detail: { shown, found } };
  });
  await visit("a speaker whose id is in Han script", pagePath("speakers", RECORDS.nonLatin), '[data-testid="record-fields"]');
  await visit("a room with no label field", pagePath("rooms", RECORDS.room), '[data-testid="record-fields"]');
  await visit("a session, held in a room and chaired by one", pagePath("sessions", RECORDS.session), '[data-testid="record-fields"]');
  await visit("the places", "/places", '[data-testid="places"], [data-testid="gallery"]');
  await visit("the timetable's place", "/places/the-timetable", '[data-testid="place-lens"]');
  await visit("the coverage's place", "/places/what-the-talks-are-about", '[data-testid="place-lens"]');
  // A list cut short, and the way to the rest of it (the ninth walk, W-198).
  await visit("a dozen workshops, and the way to the rest", "/places/a-dozen-workshops", '[data-testid="see-all"]');
  await visit("the problems the seed was written with", "/problems", '[data-testid="repairs"]');
  await visit("a search for a name ten records share", "/search?q=Opening%20Remarks", '[data-testid="search-hit"]');
  await visit("a search that folds an accent", "/search?q=zoe%20lamarre", '[data-testid="search-hit"]');
  await visit("the map of the kinds", "/map", '[data-testid="kind-map"]');

  if (!MAY_ACT_ON_A_TALK.includes(who)) {
    await reach(page, where, "a talk's page with every act withheld", async () => {
      await open(page, pagePath("talks", RECORDS.submittedTalk), { scheme, seat });
      const offered = await count(page, '[data-testid="record-actions"] button[data-affordance]');
      return { reached: offered === 0, detail: { offered } };
    });
  } else await reach(page, where, "a form opened on a submitted talk and put away with Escape", async () => {
    await open(page, pagePath("talks", RECORDS.submittedTalk), { scheme, seat });
    const actions = page.locator('[data-testid="record-actions"] button[data-affordance]');
    if ((await actions.count()) === 0) return { reached: false, detail: "this seat is offered nothing here" };
    const wanted = page.locator('[data-testid="record-actions"] button[data-affordance]', { hasText: /Add a presenter|Say what it is about|Give it a slot/ });
    const button = (await wanted.count()) > 0 ? wanted.first() : actions.first();
    await button.focus();
    await page.keyboard.press("Enter");
    await settled(page, { most: 800 });
    const form = await has(page, 'form[data-testid^="form-"]');
    await page.keyboard.press("Escape");
    await settled(page, { most: 400 });
    return { reached: form, detail: { form, expanded: await button.getAttribute("aria-expanded") } };
  });

  await reach(page, where, "a refused act on a page says why", async () => {
    await open(page, pagePath("talks", RECORDS.submittedTalk), { scheme, seat });
    return { reached: true, detail: { withheld: await count(page, '[data-testid="withheld"] li, [data-testid="withheld"] [data-affordance]') } };
  });
  await page.close();
}

/* -------------------------------------------------------------- the run */

/*
 * A SYNC AN OLD LOG KEPT, ON THE PAGES FACE'S LISTS OF WHAT HAPPENED (the
 * BLT Navigator's wall): one op by the app itself patching forty talks and
 * twenty-six speakers, its intent every record's id and every field's key
 * joined, as `graview sync-seed` once wrote it. A home's Recently and a
 * talk's "What has happened" are read for that row: one line or two, and
 * no record's id.
 */
async function anOldSync(browser) {
  report.oldSync = [];
  for (const width of WIDTHS) {
    const page = await newPage(browser, width, "light");
    await page.addInitScript(() => {
      const watch = (window.__graviewWatch ??= {});
      const handed = watch.store;
      watch.store = (store) => {
        handed?.(store);
        (window.__syncStores ??= []).push(store);
      };
    });
    const where = { face: "pages", width, scheme: "light", seat: "chair" };
    const seen = {};
    await reach(page, where, "an old sync's row on a home's Recently and a talk's history", async () => {
      await open(page, "/?fresh=1", { scheme: "light", seat: "u-4f1c9a" });
      const talk = await page.evaluate(() => {
        const store = window.__syncStores.find((one) => one.schema.kinds.includes("talk"));
        const records = [...store.graph.nodesOfKind("talk").slice(0, 40), ...store.graph.nodesOfKind("speaker").slice(0, 26)];
        const primitives = records.map((node) => {
          const key = Object.keys(node).find((one) => !["id", "kind"].includes(one) && typeof node[one] === "string");
          return { op: "patch-node", id: node.id, before: { [key]: node[key] }, after: { [key]: `${node[key]}` } };
        });
        const intent = `seed sync: ${primitives.map((one) => `${one.id} is patched: ${Object.keys(one.after).join(", ")}`).join("; ")}`;
        const at = new Date().toISOString();
        store.receive([{ id: `sync:${at}`, seq: -1, batch: `sync:${at}`, author: { kind: "system", id: "ship:sync-seed" }, intent, mutation: null, primitives, reads: [], writes: records.map((node) => node.id), at }]);
        return records[0].id;
      });
      const read = (selector) =>
        page.evaluate((selector) => {
          const store = window.__syncStores.find((one) => one.schema.kinds.includes("talk"));
          const ids = new Set(store.graph.allNodes().map((node) => node.id).filter((id) => !/^\p{L}+$/u.test(id)));
          const row = [...document.querySelectorAll(selector)].find((one) => /^(Changed |seed sync)/.test((one.textContent ?? "").trim()));
          const said = row?.querySelector("span") ?? row;
          const text = said?.textContent?.trim() ?? null;
          return { text, lines: said ? said.getClientRects().length : 0, ids: text ? text.split(/[^\p{L}\p{N}:_-]+/u).filter((word) => ids.has(word)) : [] };
        }, selector);
      await page.waitForSelector('[data-testid="recently-row"]', { timeout: 15_000 });
      seen.home = await read('[data-testid="recently-row"]');
      // To the talk's page in the same load, as a link would take a person: the store keeps the op.
      await page.evaluate((path) => {
        window.history.pushState({}, "", path);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, pagePath("talks", talk));
      await page.waitForSelector('[data-testid="record-history"] li', { timeout: 15_000 });
      seen.record = await read('[data-testid="record-history"] li');
      return { reached: seen.home.text !== null && seen.record.text !== null, detail: seen };
    });
    report.oldSync.push({ width, ...seen });
    await page.context().close();
  }
}

let browser;
let app;
try {
  app = await serving("gauntlet", PORT, repoRoot);
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });

  // `--seat=volunteer` walks one seat and skips the landings: for working on the walk, never for a verdict.
  const only = process.argv.find((arg) => arg.startsWith("--seat="))?.slice("--seat=".length);
  if (!only) await landings(browser);
  if (!only) await anOldSync(browser);

  /*
   * The walks, one per seat, spread over the widths and schemes so every
   * combination is walked by somebody: the chair and the agent at a desk,
   * the reviewer and the volunteer on a phone, the visitor in the dark.
   */
  const WALKS = [
    { seat: "u-4f1c9a", who: "chair", width: 1440, scheme: "light" },
    { seat: "u-9b27e0", who: "reviewer", width: 390, scheme: "light" },
    { seat: "u-02d8c4", who: "volunteer", width: 390, scheme: "dark" },
    { seat: "agent-sched-7", who: "agent", width: 1440, scheme: "dark" },
    { seat: "u-anon-0", who: "visitor", width: 1440, scheme: "dark" },
  ];
  for (const walk of WALKS.filter((one) => (!only || one.who === only) && SEATS.some((seat) => seat.id === one.seat))) {
    await sceneWalk(browser, walk);
    await pagesWalk(browser, walk);
  }
} catch (error) {
  report.error = String(error?.stack ?? error).slice(0, 600);
} finally {
  await browser?.close();
  app?.stop();
}

/* ---------------------------------------------------------- the claims */

const reached = (name, match = () => true) => {
  const states = report.states.filter((one) => one.state === name && match(one));
  return states.length > 0 && states.every((one) => one.reached);
};
const missed = report.states.filter((one) => !one.reached).map((one) => `${one.face} ${one.width} ${one.scheme} ${one.seat}: ${one.state}${one.detail ? ` (${JSON.stringify(one.detail)})` : ""}${one.error ? ` — ${one.error}` : ""}`);
report.missed = missed;

/*
 * THE HARNESS'S OWN CLAIMS: that it got where it meant to, and that nothing
 * broke on the way. What is TRUE on each of those screens is the watch's to
 * say, not this file's.
 */
report.checks = {
  // Both faces opened at 1440 and 390, in both schemes, as every seat.
  everyFaceOpensAtEveryWidthSchemeAndSeat:
    report.states.filter((one) => one.state === "the city from altitude" || one.state === "the pages' home").length === WIDTHS.length * SCHEMES.length * SEATS.length * 2 &&
    reached("the city from altitude") &&
    reached("the pages' home"),
  // Every district clicked open at altitude, opened.
  everyDistrictIsListedBesideTheMap: ["talk", "speaker", "session"].every((kind) => reached(`the ${kind} district listed beside the map`)),
  // Each record chosen for an awkward name is reached on both faces.
  everyAwkwardRecordIsReached:
    [
      "a talk with a long, shared-prefix title focused",
      "one of ten Opening Remarks focused",
      "one of three Wei Zhangs focused",
      "a speaker named in Han script focused",
      "a speaker with a seventy-character name focused",
      "a room with no label field focused",
      "one of two staff members of one name focused",
      "a workshop over its room's seats focused",
    ].every((name) => reached(name)) &&
    ["a talk with a long, shared-prefix title", "one of ten Opening Remarks", "one of three Wei Zhangs", "a speaker whose id is in Han script", "a room with no label field"].every((name) => reached(name)),
  // Two kinds sharing a field name are chosen together through the rule they break, on the scene, as every seat; nothing aligns them, and the chair's repair is pressed and taken back (W-228).
  twoKindsSharingAFieldAreChosenThroughTheirRule: reached("a workshop and two talks chosen through the rule they break"),
  // The calendar over two kinds opens, pages and widens to ten years, on both faces.
  theCalendarOverTwoKindsOpens:
    reached("the timetable over talks and workshops opened") &&
    reached("the timetable paged a week on") &&
    reached("the timetable over all ten editions") &&
    reached("the workshops' timetable, the calendar's second kind") &&
    reached("the timetable's place"),
  // No two places in either face's bar share a name: one picture over two kinds is one tab (a lens is listed once).
  noTwoPlacesInTheBarShareAName: reached("the scene's bar names each picture once") && reached("the pages' bar names each place once"),
  // What a seat may not see is not reached: the visitor is kept from the staff on both faces.
  whatASeatMayNotSeeIsKeptFromIt:
    !SEATS.some((seat) => !seesStaff(seat.id)) ||
    (reached("a staff member kept from a seat that may not see them") && reached("the staff kept from a seat that may not see them")),
  // A field a seat may not see is kept from it, on the page and in a search; a seat that may see it reads it (Roadmap f-field-sight).
  aFieldASeatMayNotSeeIsKeptFromIt:
    reached("where a speaker comes from shown to a seat that may see it") &&
    (!SEATS.some((seat) => !seesCountry(seat.id)) || reached("where a speaker comes from kept from a seat that may not see it")),
  // Find and search answer a name ten records share, and one in another script.
  findingReachesAwkwardNames:
    reached("the Find box asked for a name ten records share") &&
    reached("the Find box asked in another script") &&
    reached("a search for a name ten records share") &&
    reached("a search that folds an accent"),
  // A seat that may act opens an ask and puts it away with Escape; a page opens a form.
  asksAndFormsOpenAndClose:
    reached("an ask opened from the acts and put away with Escape", (one) => ["u-4f1c9a", "u-9b27e0", "agent-sched-7"].includes(one.seat)) &&
    reached("a form opened on a submitted talk and put away with Escape", (one) => ["u-4f1c9a", "u-9b27e0", "agent-sched-7"].includes(one.seat)),
  // Every seat that may act presses an act from the keyboard and takes it back.
  anActIsPressedAndTakenBackByEverySeatThatMayAct:
    reached("an act pressed from the keyboard", (one) => one.seat !== "u-anon-0") &&
    reached("the turn taken back from the activity", (one) => one.seat !== "u-anon-0"),
  // Nothing the harness asked threw inside the harness.
  // A sync an old log kept is one short line on a home's Recently and on a record's history, naming no record by id (BLT Navigator's wall).
  thePagesFaceSaysAnOldSyncInOneLineWithNoId:
    report.oldSync?.length === WIDTHS.length &&
    report.oldSync.every((at) => ["home", "record"].every((list) => at[list]?.text && /^Changed /.test(at[list].text) && at[list].lines <= 2 && at[list].ids.length === 0)),
  noStepThrew: report.states.every((one) => !one.error) && !report.error,
  // And nothing threw inside the page.
  noPageErrors: report.pageErrors.length === 0,
};
report.reached = `${report.states.filter((one) => one.reached).length} of ${report.states.length} states`;
report.passed = Object.values(report.checks).every(Boolean);

mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/gauntlet.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
process.stdout.write(`\n${JSON.stringify(report.checks, null, 2)}\n${missed.length ? `\nnot reached:\n  ${missed.join("\n  ")}\n` : ""}\n${report.reached} reached · wrote docs/gauntlet.json\n`);
process.exit(report.passed ? 0 : 1);
