/**
 * A LIST ARRANGES ON ONE QUIET LINE, measured in a browser.
 *
 * Nick, on Graview Cloud's "Purchase scenarios": the list's head — an
 * eyebrow count, the title, "Related:", "See … as:", two form-sized selects
 * and a full-width "Only…" — stood some 400 pixels between the top of the
 * page and its first record. These read what a person meets instead: how
 * far down the first record is, whether any select is left for arranging,
 * whether the keyboard reaches every way to arrange, and what an address
 * opens. `verify-pages` asks them of todo and seedbed, `verify-rota` of the
 * rota's shifts, and `verify-chrome-quiet` of Cloud's workshop.
 */

import { takeKeyboardOff } from "./leave.mjs";

/**
 * How far a list's first record stands from the top of the page's content,
 * at most, by the window's width. A phone's line holds Filter as a word of
 * its own and the list's choices as a rail of chips beside "Arrange" (the
 * Roadmap's f-filters-that-scale): one row of them more than the 240 it was.
 */
export const FIRST_RECORD_WITHIN = { desk: 210, phone: 275 };

/** The page's head, measured: where its content begins (under the bar), where the first record is, and what arranges it. */
export function listHead(page) {
  return page.evaluate(() => {
    const shown = (element) => {
      if (!element) return false;
      const box = element.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return false;
      for (let at = element; at; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.display === "none" || style.visibility === "hidden") return false;
      }
      return true;
    };
    // The content begins under the app's bar, and under a phone's place line beneath it.
    const bar = document.querySelector("[data-graview-app-bar]");
    const line = bar?.parentElement?.querySelector(".graview-bar-line");
    const under = Math.max(bar ? bar.getBoundingClientRect().bottom : 0, line && shown(line) ? line.getBoundingClientRect().bottom : 0);
    const first = [...document.querySelectorAll('[data-testid="records"] li:not([data-graview-far]), [data-testid="records"] [data-testid="record-row"]')].find(shown);
    const lines = [...document.querySelectorAll('[role="group"][aria-label="Arrange"]')].filter(shown);
    const selects = lines.flatMap((one) => [...one.querySelectorAll("select")].filter(shown)).length;
    const count = lines[0]?.querySelector('[data-testid$="-count"]')?.textContent?.trim() ?? null;
    const eyebrow = [...document.querySelectorAll("main p, main span")].filter(shown).some((one) => getComputedStyle(one).textTransform === "uppercase" && /\d/.test(one.textContent ?? "") && one.closest('[role="group"]') === null);
    // The Related line's links, each saying something its neighbors do not.
    const related = [...document.querySelectorAll('[data-testid="kind-relations"] a')].map((a) => (a.textContent ?? "").trim());
    return {
      under: Math.round(under),
      relatedRepeats: related.filter((words, at) => related.indexOf(words) !== at),
      first: first ? Math.round(first.getBoundingClientRect().top) : null,
      fromTop: first ? Math.round(first.getBoundingClientRect().top - under) : null,
      lines: lines.length,
      selects,
      count,
      countedInAnEyebrow: eyebrow,
      scrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });
}

/**
 * Scrolled to its end, whether the page's last line stands clear of what is
 * fixed at the foot (`data-graview-foot`: the way back, the zoom): the old
 * ask field covered a phone's last row however far the page scrolled.
 */
/**
 * The list drawn: nothing in it busy (`aria-busy`). A long list draws only
 * the rows near the screen (packages/primitives/src/near-rows.tsx), so this is
 * the rows near the window, never every row: read the records from the
 * store, or scroll to a row before looking for it.
 */
export const wholeList = (page, timeout = 60_000) => page.waitForFunction(() => !document.querySelector('.graview-list[aria-busy="true"]'), null, { timeout });

export async function endClearsTheFoot(page) {
  return page.evaluate(async () => {
    // The page's own column, not a host's page around an embed (which goes on under the box).
    const main = document.querySelector("[data-graview-page-title]")?.closest("main, section") ?? document.querySelector("main");
    if (!main) return { ok: false, why: "no main" };
    for (let at = main; at; at = at.parentElement) if (at.scrollHeight > at.clientHeight + 1) at.scrollTop = at.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    // The last thing drawn in the page's column: its content's end, less its own padding.
    const leaves = [...main.querySelectorAll("a, button, input, li, p, h2, h3, label")].filter((one) => {
      const box = one.getBoundingClientRect();
      // Not the field itself, nor what is drawn for a screen reader alone.
      return box.width > 2 && box.height > 2 && getComputedStyle(one).visibility !== "hidden" && !one.closest("[data-graview-foot], [data-graview-popover]");
    });
    const end = Math.max(...leaves.map((one) => one.getBoundingClientRect().bottom));
    const feet = [...document.querySelectorAll("[data-graview-foot]")]
      .map((one) => one.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0 && box.top < innerHeight);
    const left = Math.min(...leaves.map((one) => one.getBoundingClientRect().left));
    const right = Math.max(...leaves.map((one) => one.getBoundingClientRect().right));
    const over = feet.filter((box) => box.right > left && box.left < right && box.top < end);
    const last = leaves.find((one) => Math.round(one.getBoundingClientRect().bottom) === Math.round(end));
    // `window`: how tall the window is, so a caller can say the end it scrolled to is on the screen.
    return { end: Math.round(end), window: innerHeight, feet: feet.map((box) => Math.round(box.top)), last: last ? `${last.tagName.toLowerCase()} ${(last.getAttribute("data-testid") ?? last.textContent ?? "").trim().slice(0, 40)}` : null, ok: over.length === 0 };
  });
}

/**
 * Every way to arrange, from the keyboard alone: each word on the line is
 * reached with Tab, opened with Enter, and its list walked with the arrow
 * keys until every entry has had the keyboard; Escape closes it and gives
 * the keyboard back to the word. On a narrow line the one "Arrange" holds
 * them all. `prefix` is the line's test id prefix (`arrange`, `list`).
 */
export async function arrangeByKeyboard(page, prefix) {
  const words = await page.evaluate((prefix) => {
    const shown = (element) => element.getBoundingClientRect().width > 0 && getComputedStyle(element).visibility !== "hidden";
    return ["sort", "group", "add", "all"].filter((word) => {
      const element = document.querySelector(`button[data-testid="${prefix}-${word}"]`);
      return element && shown(element);
    });
  }, prefix);
  const seen = [];
  for (const word of words) {
    const trigger = `button[data-testid="${prefix}-${word}"]`;
    // Reached as a person reaches it: Tab from the page until the keyboard is on it.
    await takeKeyboardOff(page);
    let reached = false;
    for (let presses = 0; presses < 80 && !reached; presses++) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate((selector) => document.activeElement?.matches(selector) ?? false, trigger);
    }
    if (!reached) {
      seen.push({ word, reached: false });
      continue;
    }
    await page.keyboard.press("Enter");
    // The lists come when one is first opened: given a moment to arrive.
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="arrange-list"] button').length > 0, null, { timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(100);
    const entries = await page.evaluate(() => document.querySelectorAll('[data-testid="arrange-list"] button:not([disabled])').length);
    const visited = new Set();
    for (let presses = 0; presses < entries + 2; presses++) {
      const at = await page.evaluate(() => {
        const active = document.activeElement;
        const pane = document.querySelector('[data-testid="arrange-list"]');
        if (!pane || !active || !pane.contains(active)) return null;
        return [...pane.querySelectorAll("button:not([disabled])")].indexOf(active);
      });
      if (at !== null && at >= 0) visited.add(at);
      await page.keyboard.press("ArrowDown");
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    const back = await page.evaluate((selector) => ({ closed: document.querySelector('[data-testid="arrange-list"]') === null, onTrigger: document.activeElement?.matches(selector) ?? false }), trigger);
    seen.push({ word, reached: true, entries, visited: visited.size, ...back });
  }
  return { words, seen, ok: words.length > 0 && seen.every((one) => one.reached && one.entries > 0 && one.visited === one.entries && one.closed && one.onTrigger) };
}

/** Chooses one entry on the line with the pointer: the word, then the entry whose value is `value` (`due`, `price:at-most:25000`). */
export async function chooseOnTheLine(page, prefix, word, value) {
  const visible = await page.locator(`button[data-testid="${prefix}-${word}"]`).isVisible().catch(() => false);
  // A narrow line holds every word in its one "Arrange".
  await page.click(`button[data-testid="${prefix}-${visible ? word : "all"}"]`);
  await page.waitForSelector('[data-testid="arrange-list"]', { timeout: 5_000 });
  await openFilterSection(page, value);
  await page.click(`[data-testid="arrange-list"] [data-value="${value}"]`);
}

/**
 * Opens the Filter list's heading an entry stands under, when it is closed:
 * each heading starts closed, so the list opens short. `value` is the
 * entry's (`size:large`, `price:at-most:25000`, `became.stage:building`).
 */
export async function openFilterSection(page, value) {
  const key = value.slice(0, value.indexOf(":"));
  const entry = page.locator(`[data-testid="arrange-list"] [data-value="${value}"]`);
  // The list's part is fetched at the first press on the line: its heading, or the entry, is waited for before either is read.
  await page.locator(`[data-testid="arrange-list"] [data-section="${key}"], [data-testid="arrange-list"] [data-value="${value}"]`).first().waitFor({ state: "attached", timeout: 5_000 }).catch(() => {});
  if ((await entry.count()) > 0) return;
  const heading = page.locator(`[data-testid="arrange-list"] [data-section="${key}"] > button[aria-expanded="false"]`).first();
  if ((await heading.count()) > 0) await heading.click();
}
