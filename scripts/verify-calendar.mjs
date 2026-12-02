#!/usr/bin/env node
/**
 * THE CALENDAR, driven the way a person drives one.
 *
 * The timeline binds minutes of a day in named columns, which is a week
 * grid: it cannot say "due on the 14th of next month". This checks the
 * things a calendar owes that a week grid never had to — every range, a
 * multi-day span drawn on every cell it covers, overflow that OPENS the cell
 * rather than hiding it, the month you are looking at being a place Back
 * returns to, and every entry still being a real node the scene selects.
 *
 * And the LONGER HORIZONS, in the two demos that have something to show at
 * them: the garden's rotation over four years, a month per cell, with a drop
 * onto a coarse cell saying out loud what date it wrote; and the rota's
 * quarter, a week per cell.
 *
 *   node scripts/verify-calendar.mjs [--engine=chromium|webkit|firefox]
 */
import { placesNamed, pressPlace } from "./lib/places.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { serving } from "./lib/serve.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { openActivity } from "./lib/bar.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };
const app = await serving("todo", portFor("todo"), repoRoot);
const garden = await serving("seedbed", portFor("seedbed"), repoRoot);
const roster = await serving("rota", portFor("rota"), repoRoot);
let browser;

const showing = (page) =>
  page.evaluate(() => {
    const cal = document.querySelector('[data-testid="calendar"]');
    return {
      range: cal?.getAttribute("data-calendar-range") ?? null,
      at: cal?.getAttribute("data-calendar-at") ?? null,
      days: document.querySelectorAll("[data-calendar-day]").length,
      entries: [...document.querySelectorAll("[data-calendar-entry]")].length,
      hash: location.hash,
    };
  });

try {
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const page = await browser.newPage({ viewport: { width: 1560, height: 940 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  /* ----------------------------------- the month is a place on the bar */
  await page.goto(`${at("todo")}/scene/?today=2026-09-01&fresh=1`, { waitUntil: "load" });
  await page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const places = await placesNamed(page);
  await pressPlace(page, "The month");
  await page.waitForSelector('[data-testid="calendar"]', { timeout: 20_000 });
  await page.waitForTimeout(700);
  const opened = await showing(page);
  report.checks.aSecondPictureOfOneGroupIsASecondPlace = {
    places,
    opened,
    /* Three pictures over two groups: the month, the week and the lists.
       Until a place could be addressed, a kind had exactly one. */
    ok:
      places.includes("The month") &&
      places.includes("The week") &&
      opened.range === "month" &&
      opened.days === 42 &&
      opened.entries > 0 &&
      opened.hash.includes("in.view=the-month"),
  };

  /* ------------------------------- the month you left is a place to return to */
  await page.locator('[data-testid="calendar"] button[aria-label="Next"]').click();
  await page.waitForTimeout(600);
  const next = await showing(page);
  await page.goBack();
  await page.waitForTimeout(900);
  const back = await showing(page);
  report.checks.theMonthYouLeftIsWhereBackGoes = {
    next: next.at,
    back: back.at,
    ok: next.at === "2026-10-01" && back.at === "2026-09-01" && back.range === "month",
  };

  /* --------------------------------------------- all four ranges answer */
  const ranges = {};
  for (const range of ["week", "day", "agenda", "month"]) {
    await page.click(`[data-testid="calendar-range-${range}"]`);
    await page.waitForTimeout(500);
    ranges[range] = await showing(page);
  }
  report.checks.fourRangesOverTheSameEntries = {
    ...Object.fromEntries(Object.entries(ranges).map(([key, value]) => [key, value.days])),
    ok:
      ranges["week"].days === 7 &&
      ranges["day"].days === 1 &&
      ranges["agenda"].days > 0 &&
      ranges["month"].days === 42 &&
      Object.values(ranges).every((one) => one.range !== null),
  };

  /* ------------------ an entry is a node: chosen, its acts are one key away */
  await page.click('[data-testid="calendar-range-month"]');
  await page.waitForTimeout(500);
  const first = await page.evaluate(
    () => document.querySelector("[data-calendar-entry]")?.getAttribute("data-calendar-entry") ?? null,
  );
  await page.focus(`[data-calendar-entry="${first}"]`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  // The acts key opens the entry's acts at the pointer, as a right-click would (the scene draws no strip).
  await page.focus(`[data-calendar-entry="${first}"]`);
  await page.keyboard.press("a");
  await page.waitForSelector('[data-testid="context-menu"] [data-affordance]', { timeout: 10_000 });
  const acted = await page.evaluate((id) => ({
    strip: [...document.querySelectorAll('[data-testid="context-menu"] [data-affordance]')].map((b) =>
      b.textContent?.trim(),
    ),
    lit: document.querySelector(`[data-calendar-entry="${id}"]`)?.getAttribute("data-graview-emphasis"),
  }), first);
  report.checks.anEntryIsANodeAndItsActsKnowIt = {
    entry: first,
    ...acted,
    ok: acted.strip.length > 0 && acted.lit === "lit",
  };

  /* -------------------------- a busy day says how many, and opens itself */
  // 2026-09-04 onwards: the example's tasks cluster, so at one per cell the
  // overflow is guaranteed rather than hoped for.
  await page.goto(`${at("todo")}/scene/?today=2026-09-01#focus=aggregate:task&in.view=the-month&in.range=day&in.at=2026-09-03`, {
    waitUntil: "load",
  });
  await page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 });
  await page.waitForSelector('[data-testid="calendar"]', { timeout: 20_000 });
  await page.waitForTimeout(600);
  const oneDay = await showing(page);
  report.checks.aRangeInTheAddressOpensThere = {
    ...oneDay,
    ok: oneDay.range === "day" && oneDay.at === "2026-09-03" && oneDay.days === 1,
  };

  /* ---------------- dragging an entry to a day is an act, and undoes */
  /*
   * A calendar you cannot drag in is a picture of a schedule rather than a
   * schedule. The lens asks the DECLARATION which act writes the bound
   * date, the store judges it, and the log records it — so one undo puts
   * the entry back on the day it came from.
   */
  await page.goto(`${at("todo")}/scene/?today=2026-09-01&fresh=1#focus=aggregate:task&in.view=the-month`, {
    waitUntil: "load",
  });
  await page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 });
  await page.waitForSelector('[data-testid="calendar"]', { timeout: 20_000 });
  await page.waitForTimeout(700);
  const dragged = await page.evaluate(() => {
    const entry = document.querySelector('[data-calendar-entry]');
    const id = entry?.getAttribute("data-calendar-entry");
    const was = entry?.closest("[data-calendar-day]")?.getAttribute("data-calendar-day");
    const onto = [...document.querySelectorAll("[data-calendar-day]")].find(
      (cell) => cell.getAttribute("data-calendar-day") === "2026-09-23",
    );
    if (!entry || !id || !onto) return { id, was, moved: false };
    /*
     * The browser's own drag, driven by hand: Playwright's dragTo needs a
     * real pointer sequence that the scene's card drag would intercept
     * first, and what is under test here is the DROP contract, not the
     * pointer emulation.
     */
    const data = new DataTransfer();
    entry.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: data }));
    onto.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: data }));
    onto.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
    return { id, was, moved: true };
  });
  await page.waitForTimeout(700);
  const landed = await page.evaluate(
    (id) =>
      document
        .querySelector(`[data-calendar-entry="${id}"]`)
        ?.closest("[data-calendar-day]")
        ?.getAttribute("data-calendar-day") ?? null,
    dragged.id,
  );
  // The rail only offers a turn to take back once there IS one, so it is
  // opened after the drop rather than before.
  await openActivity(page, { timeout: 20_000 });
  await page.waitForSelector('[data-testid="undo-turn"]', { timeout: 20_000 });
  await page.locator('[data-testid="undo-turn"]').first().click();
  await page.waitForTimeout(900);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const returned = await page.evaluate(
    (id) =>
      document
        .querySelector(`[data-calendar-entry="${id}"]`)
        ?.closest("[data-calendar-day]")
        ?.getAttribute("data-calendar-day") ?? null,
    dragged.id,
  );
  report.checks.draggingAnEntryIsAnActWithUndo = {
    ...dragged,
    landed,
    returned,
    refused: await page.evaluate(
      () => document.querySelector('[data-testid="calendar-refused"]')?.textContent ?? null,
    ),
    ok: dragged.moved && landed === "2026-09-23" && returned === dragged.was,
  };

  /* ------------------------------ the garden's rotation, four years out */
  /*
   * A bed is turned through four families and comes back to the first four
   * years later. Until the cell could coarsen, that was off the end of every
   * picture the framework could draw — a month grid you page through
   * forty-eight times. A month per cell, the span drawn across every cell it
   * covers, and the years themselves as stops down into one of them.
   */
  await page.goto(`${at("seedbed")}/scene/?chapter=16&theme=light#focus=agg:rotation&in.view=the-rotation`, {
    waitUntil: "load",
  });
  await page.waitForFunction(() => "__seedbedReady" in window, null, { timeout: 60_000 });
  await page.waitForSelector('[data-testid="calendar"]', { timeout: 20_000 });
  await page.waitForTimeout(900);
  const horizon = await page.evaluate(() => {
    const cells = [...document.querySelectorAll("[data-calendar-cell]")];
    const entry = document.querySelector("[data-calendar-entry]");
    const id = entry?.getAttribute("data-calendar-entry") ?? null;
    return {
      range: document.querySelector('[data-testid="calendar"]')?.getAttribute("data-calendar-range") ?? null,
      grain: cells[0]?.getAttribute("data-calendar-grain") ?? null,
      cells: cells.length,
      years: [...document.querySelectorAll('[data-testid="calendar-years"] button')].map((b) => b.textContent?.trim()),
      named: [...document.querySelectorAll('[data-testid="calendar-ranges"] button')].map((b) => b.textContent?.trim()),
      /* One rotation, drawn across every month it runs through: eight months
         of a growing year, opening in March and closing in October. */
      across: id ? document.querySelectorAll(`[data-calendar-entry="${id}"]`).length : 0,
      parts: id
        ? [...document.querySelectorAll(`[data-calendar-entry="${id}"]`)].map((e) => e.getAttribute("data-calendar-part"))
        : [],
    };
  });
  report.checks.aHorizonTheAppNamesDrawsAMonthPerCell = {
    ...horizon,
    ok:
      horizon.range === "years" &&
      horizon.grain === "month" &&
      // Four years the GARDEN named, twelve months each.
      horizon.cells === 48 &&
      horizon.years.length === 4 &&
      horizon.named.includes("The rotation") &&
      horizon.across === 8 &&
      horizon.parts[0] === "opens" &&
      horizon.parts[horizon.parts.length - 1] === "closes",
  };

  /* ------------------------- down a level is an ordinary stop, and Back returns */
  await page.click('[data-testid="calendar-year-2028"]');
  await page.waitForTimeout(800);
  const aYear = await page.evaluate(() => ({
    range: document.querySelector('[data-testid="calendar"]')?.getAttribute("data-calendar-range") ?? null,
    at: document.querySelector('[data-testid="calendar"]')?.getAttribute("data-calendar-at") ?? null,
    cells: document.querySelectorAll("[data-calendar-cell]").length,
    hash: location.hash,
  }));
  await page.goBack();
  await page.waitForTimeout(900);
  const returnedToHorizon = await page.evaluate(
    () => document.querySelector('[data-testid="calendar"]')?.getAttribute("data-calendar-range") ?? null,
  );
  report.checks.goingDownALevelIsAnOrdinaryStop = {
    ...aYear,
    returnedToHorizon,
    ok: aYear.range === "year" && aYear.at === "2028-01-01" && aYear.cells === 12 && returnedToHorizon === "years",
  };

  /* --------------- a coarse cell rounds a drop, and SAYS what it wrote */
  const rounded = await page.evaluate(() => {
    const entry = document.querySelector("[data-calendar-entry]");
    const id = entry?.getAttribute("data-calendar-entry");
    const onto = [...document.querySelectorAll("[data-calendar-cell]")].find(
      (cell) => cell.getAttribute("data-calendar-cell") === "2028-06-01",
    );
    if (!entry || !id || !onto) return { id, moved: false };
    const data = new DataTransfer();
    entry.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: data }));
    onto.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: data }));
    onto.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
    return { id, moved: true };
  });
  await page.waitForTimeout(800);
  const saidSo = await page.evaluate(() => ({
    rounded: document.querySelector('[data-testid="calendar-rounded"]')?.textContent?.trim() ?? null,
    refused: document.querySelector('[data-testid="calendar-refused"]')?.textContent?.trim() ?? null,
  }));
  report.checks.aCoarseCellSaysWhatTheDropMeant = {
    ...rounded,
    ...saidSo,
    /* Either it wrote the date and said which one, or the policy refused it
       in its own words — never a silent rounding. */
    ok:
      rounded.moved &&
      ((saidSo.rounded !== null && /Jun 1\b/.test(saidSo.rounded) && /Undo/.test(saidSo.rounded)) ||
        saidSo.refused !== null),
  };

  /* ------------------------------------- and the rota plans by the quarter */
  await page.goto(`${at("rota")}/scene/?today=2026-09-14&fresh=1#focus=aggregate:shift&in.view=the-quarter`, {
    waitUntil: "load",
  });
  await page.waitForFunction(() => "__rotaReady" in window, null, { timeout: 60_000 }).catch(() => {});
  await page.waitForSelector('[data-testid="calendar"]', { timeout: 30_000 });
  await page.waitForTimeout(900);
  const quarter = await page.evaluate(() => {
    const cells = [...document.querySelectorAll("[data-calendar-cell]")];
    return {
      range: document.querySelector('[data-testid="calendar"]')?.getAttribute("data-calendar-range") ?? null,
      grain: cells[0]?.getAttribute("data-calendar-grain") ?? null,
      cells: cells.length,
      withEntries: cells.filter((cell) => Number(cell.getAttribute("data-calendar-count")) > 0).length,
      places: [...document.querySelectorAll('[data-testid^="app-place-scene:"]')].map((b) => b.textContent?.trim()),
    };
  });
  report.checks.theRotaPlansByTheQuarter = {
    ...quarter,
    ok:
      quarter.range === "quarter" &&
      quarter.grain === "week" &&
      quarter.cells >= 13 &&
      quarter.withEntries > 0 &&
      quarter.places.includes("The quarter"),
  };

  /* ------------- and a horizon a machine can read, at both widths and schemes */
  /*
   * A NEW PICTURE IS A NEW CHANCE TO BE UNREADABLE. Forty-eight cells in a
   * grid is the densest thing this framework draws, and a phone is where
   * density goes wrong: read by axe at 390 and 1280 in both schemes, at the
   * reader's own text size, and with their motion setting honored.
   */
  const axeSource = readFileSync(resolve(repoRoot, "node_modules/axe-core/axe.min.js"), "utf8");
  const horizons = [
    ["the rotation", `${at("seedbed")}/scene/?chapter=16#focus=agg:rotation&in.view=the-rotation`, "__seedbedReady"],
    ["the quarter", `${at("rota")}/scene/?today=2026-09-14#focus=aggregate:shift&in.view=the-quarter`, "__rotaReady"],
  ];
  const violations = {};
  for (const width of [390, 1280]) {
    for (const theme of ["light", "dark"]) {
      const seen = await browser.newPage({ viewport: { width, height: 900 } });
      for (const [what, where] of horizons) {
        await seen.goto(`${where.replace("?", `?theme=${theme}&`)}`, { waitUntil: "load" });
        await seen.waitForSelector('[data-testid="calendar"]', { timeout: 30_000 });
        await seen.waitForTimeout(600);
        await seen.addScriptTag({ content: axeSource });
        const found = await seen.evaluate(async () => {
          const result = await window.axe.run(document, { resultTypes: ["violations"] });
          return result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
        });
        if (found.length > 0) violations[`${width}-${theme} · ${what}`] = found;
      }
      await seen.close();
    }
  }
  report.checks.theHorizonsReadCleanAtBothWidths = { ...violations, ok: Object.keys(violations).length === 0 };

  /* -------- the reader's own text size, and their say about movement */
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await phone.goto(`${at("seedbed")}/scene/?chapter=16#focus=agg:rotation&in.view=the-rotation`, { waitUntil: "load" });
  await phone.waitForSelector('[data-testid="calendar"]', { timeout: 30_000 });
  await phone.evaluate(() => {
    document.documentElement.style.fontSize = "32px";
  });
  /*
   * Long enough for the re-layout to SETTLE.
   *
   * Every size the scene draws is the reader's, so changing the text size
   * moves every card — and the scene animates that move like any other, in
   * 380ms plus whatever the browser is doing. At 500ms this was measuring a
   * frame mid-flight and calling it the layout: a card on its way to a new
   * slot is briefly wherever the tween has it, which is not a claim about
   * where anything ends up. Every other harness here settles before it
   * counts.
   */
  await phone.waitForTimeout(1600);
  const reflow = await phone.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    width: window.innerWidth,
    /* Anything reaching past the viewport that is not inside something
       scrollable — the grid itself is allowed to scroll, the page is not. */
    spilling: [...document.querySelectorAll("*")]
      .filter((el) => {
        if (el.getBoundingClientRect().right <= window.innerWidth + 1) return false;
        for (let at = el.parentElement; at; at = at.parentElement) {
          const overflow = getComputedStyle(at).overflowX;
          if ((overflow === "auto" || overflow === "scroll") && at.scrollWidth > at.clientWidth + 1) return false;
        }
        return true;
      })
      .slice(0, 3)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className || "").split(" ")[0]}`),
  }));
  await phone.close();

  const still = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await still.goto(`${at("seedbed")}/scene/?chapter=16#focus=agg:rotation&in.view=the-rotation`, { waitUntil: "load" });
  await still.waitForSelector('[data-testid="calendar"]', { timeout: 30_000 });
  await still.waitForTimeout(500);
  const motion = await still.evaluate(() => {
    const cell = document.querySelector("[data-calendar-cell]");
    return {
      transition: cell ? parseFloat(getComputedStyle(cell).transitionDuration) : null,
      scroll: getComputedStyle(document.documentElement).scrollBehavior,
    };
  });
  await still.close();
  report.checks.theReaderSSettingsAreHonored = {
    ...reflow,
    ...motion,
    ok:
      reflow.spilling.length === 0 &&
      reflow.scrollWidth <= reflow.width + 1 &&
      (motion.transition === null || motion.transition < 0.05) &&
      motion.scroll === "auto",
  };

  /* ------------------------------------------ the week beside the map */
  /*
   * THE WEEK, OPENED FROM ALTITUDE, IS THE WEEK. Pressed on the shifts'
   * marquee it opens in the panel beside the map (a sheet on a phone), and
   * it drew a sliver sixty pixels tall: the day names, half an hour's label,
   * and not one shift — the grid is placed in percentages of its own box,
   * and the panel's body gave it no height. Here: the grid is tall enough to
   * read, every shift in the week is a block on it with a height of its own
   * and inside the panel, and nothing in the panel scrolls but the panel.
   */
  /*
   * THE WEEK'S WORDS, read in a page: every block's name broken only between
   * words (a word sliced at the block's edge is broken too, unless the name
   * says so with an ellipsis), and every day's head over its own column and
   * whole. Handed the scope to read in: the panel, or the page.
   */
  const readTheWeek = (scope) => {
    const root = scope ? document.querySelector(scope) : document;
    const brokenWords = [];
    for (const name of root?.querySelectorAll("[data-graview-span]:not([data-graview-moment]) > div") ?? []) {
      const style = getComputedStyle(name);
      const text = name.firstChild;
      if (text?.nodeType === 3) {
        for (const word of text.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) brokenWords.push(`${text.data}: ${word[0]}`);
        }
      }
      if (name.scrollWidth > name.clientWidth + 1 && style.textOverflow !== "ellipsis") brokenWords.push(`${name.textContent} (cut at the edge)`);
    }
    const heads = [...(root?.querySelectorAll("[data-graview-day-head]") ?? [])];
    const columns = [...(root?.querySelectorAll("[data-graview-day-column]") ?? [])];
    const offColumn = heads.filter((head, i) => {
      const at = head.getBoundingClientRect();
      const under = columns[i]?.getBoundingClientRect();
      const middle = at.left + at.width / 2;
      return !under || middle < under.left || middle > under.right || Math.abs(at.width - under.width) > 1;
    }).map((head) => head.textContent);
    const cutHeads = heads.filter((head) => head.scrollWidth > head.clientWidth + 1).map((head) => head.textContent);
    return { brokenWords, heads: heads.map((head) => head.textContent), offColumn, cutHeads };
  };
  const weekBeside = {};
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const beside = await browser.newPage({ viewport: { width, height } });
    beside.on("pageerror", (error) => errors.push(error.message));
    await beside.goto(`${at("rota")}/scene/?today=2026-09-14#overview=1&focus=aggregate%3Ashift&in.view=the-week`, { waitUntil: "load" });
    await beside.waitForFunction(() => "__rotaReady" in window, null, { timeout: 60_000 });
    await beside.waitForSelector('[data-testid="lens-panel"] [data-graview-lens]', { timeout: 20_000 }).catch(() => undefined);
    await beside.waitForTimeout(1400);
    const words = await beside.evaluate(readTheWeek, '[data-testid="lens-panel"]');
    weekBeside[width] = await beside.evaluate(() => {
      const panel = document.querySelector('[data-testid="lens-panel"]');
      const lens = panel?.querySelector("[data-graview-lens]") ?? null;
      const body = lens?.parentElement ?? null;
      const grid = panel?.querySelector("[data-graview-timeline-grid]") ?? null;
      const box = lens?.getBoundingClientRect();
      // How many shifts the district holds: its blocks and any it had no room for.
      const village = document.querySelector('[data-graview-plot="kind:shift"] .graview-village');
      const shifts = Number(village?.getAttribute("data-graview-village") ?? 0) + Number(village?.getAttribute("data-graview-rest") ?? 0);
      const blocks = [...(panel?.querySelectorAll("[data-graview-span]") ?? [])].map((el) => el.getBoundingClientRect());
      const scrollsInside = [...(panel?.querySelectorAll("*") ?? [])].filter((el) => {
        if (el === body) return false;
        const style = getComputedStyle(el);
        return (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) || (/(auto|scroll)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1);
      }).length;
      return {
        panel: panel?.getAttribute("data-graview-map-panel") ?? null,
        gridHeight: grid ? Math.round(grid.getBoundingClientRect().height) : 0,
        shifts,
        blocks: blocks.length,
        thinnest: blocks.length ? Math.round(Math.min(...blocks.map((b) => b.height))) : 0,
        outside: box ? blocks.filter((b) => b.left < box.left - 1 || b.right > box.right + 1).length : blocks.length,
        scrollsInside,
        pageSideways: document.documentElement.scrollWidth > innerWidth + 1,
        // The shifts with a problem, marked in the week as the plot marks them.
        flagged: panel?.querySelectorAll("[data-graview-span][data-graview-flagged]").length ?? 0,
        flaggedOnThePlot: document.querySelectorAll('[data-graview-plot="kind:shift"] .graview-building[data-graview-flagged]').length,
      };
    });
    weekBeside[width] = { ...weekBeside[width], brokenWords: words.brokenWords };
    await beside.close();
  }
  report.checks.theWeekBesideTheMapDrawsEveryShift = {
    ...weekBeside,
    ok: Object.values(weekBeside).every(
      (one) =>
        one.panel !== null &&
        one.gridHeight >= 240 &&
        one.shifts > 0 &&
        one.blocks === one.shifts &&
        one.thinnest >= 12 &&
        one.outside === 0 &&
        one.scrollsInside === 0 &&
        !one.pageSideways &&
        one.brokenWords.length === 0 &&
        one.flaggedOnThePlot > 0 &&
        one.flagged === one.flaggedOnThePlot,
    ),
  };

  /*
   * EACH DAY'S HEAD STANDS OVER ITS OWN COLUMN, WHOLE. The heads were a row
   * with no gap over columns four pixels apart, so they drifted off their
   * columns, and on a narrow card "MONTUEWEDTHU" ran together with SUN cut
   * off. Read on the week's own place at a phone's width and a desk's, and
   * beside the map at a phone's: seven heads, each centered over its column
   * and as wide, none cut.
   */
  const heads = {};
  for (const [where, width, hash, scope] of [
    ["the place at 390", 390, "#focus=aggregate%3Ashift&in.view=the-week", null],
    ["the place at 1440", 1440, "#focus=aggregate%3Ashift&in.view=the-week", null],
    ["beside the map at 390", 390, "#overview=1&focus=aggregate%3Ashift&in.view=the-week", '[data-testid="lens-panel"]'],
  ]) {
    const seen = await browser.newPage({ viewport: { width, height: 844 } });
    seen.on("pageerror", (error) => errors.push(error.message));
    await seen.goto(`${at("rota")}/scene/?today=2026-09-14${hash}`, { waitUntil: "load" });
    await seen.waitForFunction(() => "__rotaReady" in window, null, { timeout: 60_000 });
    await seen.waitForTimeout(1400);
    heads[where] = await seen.evaluate(readTheWeek, scope);
    await seen.close();
  }
  report.checks.eachDaySHeadStandsOverItsColumnWhole = {
    ...heads,
    ok: Object.values(heads).every((one) => one.heads.length === 7 && one.offColumn.length === 0 && one.cutHeads.length === 0 && one.brokenWords.length === 0),
  };

  /*
   * NO DISTRICT'S NAME STANDS ON ANOTHER'S SHOWINGS. A district a lens is
   * open on hangs the names of its pictures under its nameplate; on a phone
   * the volunteers' name was placed on the shifts' showings, over "The
   * fortnight", because the city kept names clear of names and ground but
   * not of the showings, and the sign for a district past the left edge
   * stood on "The quarter". At 390 and 1440, no name and no edge sign on the
   * screen overlaps the marquee of another district.
   */
  const marquees = {};
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const seen = await browser.newPage({ viewport: { width, height } });
    seen.on("pageerror", (error) => errors.push(error.message));
    await seen.goto(`${at("rota")}/scene/?today=2026-09-14#overview=1&focus=aggregate%3Ashift&in.view=the-week`, { waitUntil: "load" });
    await seen.waitForFunction(() => "__rotaReady" in window, null, { timeout: 60_000 });
    await seen.waitForTimeout(1600);
    marquees[width] = await seen.evaluate(() => {
      const shown = [...document.querySelectorAll(".graview-drive-in[data-graview-showing]")].filter((el) => getComputedStyle(el).opacity !== "0");
      // A district's name, and the sign at the edge for one past it: what is drawn over the ground with words on it.
      const plates = [...document.querySelectorAll("[data-graview-nameplate], .graview-edge-sign")].filter((el) => el.getAttribute("data-graview-nameplate") !== "none" && el.getBoundingClientRect().width > 0);
      // Only what is on the screen: a name standing past the window's edge covers nothing anybody sees.
      const seen = (b) => ({ left: Math.max(0, b.left), right: Math.min(innerWidth, b.right), top: Math.max(0, b.top), bottom: Math.min(innerHeight, b.bottom) });
      const on = [];
      for (const marquee of shown) {
        const m = seen(marquee.getBoundingClientRect());
        const card = marquee.closest("[data-graview-view]");
        for (const plate of plates) {
          if (card?.contains(plate)) continue;
          const p = seen(plate.getBoundingClientRect());
          const what = plate.closest("[data-graview-view]")?.getAttribute("data-graview-view") ?? `the sign for ${plate.getAttribute("data-graview-past-edge")}`;
          if (p.left < m.right && m.left < p.right && p.top < m.bottom && m.top < p.bottom) on.push(`${what} on ${card?.getAttribute("data-graview-view")}'s showings`);
        }
      }
      return { marquees: shown.length, on };
    });
    await seen.close();
  }
  report.checks.noDistrictSNameStandsOnAnotherSShowings = {
    ...marquees,
    ok: Object.values(marquees).every((one) => one.marquees > 0 && one.on.length === 0),
  };

  /*
   * NO TWO RECORD NAMES ON A DISTRICT LIE OVER EACH OTHER. Come down on the
   * city and a district's blocks say their names; every block wrote its own
   * over itself whatever stood beside it, and the shifts' ten names were one
   * smudge. A name is said where it has room and the rest wait for the
   * camera to come closer: at every step down, no two overlap, and the
   * closest step still names blocks.
   */
  const namesAt = [];
  const ground = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  ground.on("pageerror", (error) => errors.push(error.message));
  await ground.goto(`${at("rota")}/scene/?today=2026-09-14#overview=1&focus=aggregate%3Ashift&in.view=the-week`, { waitUntil: "load" });
  await ground.waitForFunction(() => "__rotaReady" in window, null, { timeout: 60_000 });
  await ground.waitForTimeout(1200);
  for (let step = 0; step < 4; step++) {
    await ground.click('[data-testid="zoom-in"]');
    await ground.waitForTimeout(900);
    namesAt.push(
      await ground.evaluate(() => {
        let names = 0;
        const overlapping = [];
        for (const plot of document.querySelectorAll(".graview-plot")) {
          const said = [...plot.querySelectorAll(".graview-building-name")].map((text) => ({ box: text.getBoundingClientRect(), name: text.textContent }));
          names += said.length;
          for (let i = 0; i < said.length; i++) {
            for (let j = i + 1; j < said.length; j++) {
              const a = said[i].box;
              const b = said[j].box;
              if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlapping.push(`${said[i].name} / ${said[j].name}`);
            }
          }
        }
        return { zoom: document.querySelector('[data-testid="zoom-level"]')?.textContent ?? null, names, overlapping };
      }),
    );
  }
  await ground.close();
  report.checks.noTwoRecordNamesOnADistrictOverlap = {
    steps: namesAt,
    ok: namesAt.every((step) => step.overlapping.length === 0) && (namesAt.at(-1)?.names ?? 0) > 0,
  };

  report.pageErrors = errors;
  report.passed = Object.values(report.checks).every((check) => check.ok) && errors.length === 0;
} catch (error) {
  report.error = String(error);
  report.passed = false;
} finally {
  await browser?.close();
  app.stop();
  garden.stop();
  roster.stop();
}

writeFileSync(resolve(repoRoot, "docs/calendar.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report.checks, null, 1)}\n\nwrote docs/calendar.json\n`);
process.exit(report.passed ? 0 : 1);
