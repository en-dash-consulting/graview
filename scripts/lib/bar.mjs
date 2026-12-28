/**
 * THE APP BAR'S MENU AND INBOX, PRESSED AS A PERSON PRESSES THEM (Roadmap
 * f-app-bar-calm, Graview HQ feature:f-one-menu-as-drawn).
 *
 * The bar's row holds the app, its pages and the mark (`app-menu-open`),
 * which opens the one menu, a card; just left of the mark stand the search
 * and Chat (`openTalk`). The scene and the pages, Search
 * and Notifications are items of that card, drawn only while it is open.
 * What waits for a person and what has happened are one inbox, its item
 * Notifications (`inbox-button`), whose pane opens from the mark as the
 * menu closes; its tabs are For you, Activity and Your asks. A harness that went to the scene, or read Activity, does it
 * through these, so a claim downstream of them cannot pass without the
 * press. Each takes a Page or a Frame, and `within` — a selector — where a
 * page holds more than one bar.
 */

/**
 * THE ONE FACE HAS COME. While its part is on its way the routed page,
 * its bar included, stands where it is drawn meanwhile, and once the part
 * arrives that page moves into the one face's sheet
 * (`data-graview-one-face-arriving` on `<html>` until then). A harness that
 * loads the routed page and presses the bar waits for it here, so its press
 * meets the bar where it stays. Gone already, or never there (the scene, an
 * embed's frame), it waits for nothing; on a page whose face never comes it
 * gives up after `timeout` and the claim downstream says what it found.
 */
export async function oneFaceArrived(page, { timeout = 60_000 } = {}) {
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-graview-one-face-arriving"), null, { timeout }).catch(() => {
    process.stderr.write(`the one face had not come after ${timeout} ms; pressing the bar where it stands\n`);
  });
}

const at = (page, within, selector) => (within ? page.locator(within).locator(selector) : page.locator(selector)).locator("visible=true").first();

/**
 * Open the one menu from the mark, unless it stands open or is opening.
 * The pane is always drawn, hidden while the menu is closed. A press that only
 * put away what stood open before it (a record's acts, a context menu) leaves
 * the mark unexpanded, and is pressed again, as a person would. A press that
 * took (the mark says `aria-expanded="true"`) is never pressed again, however
 * late the pane shows on a loaded runner: a second press closed a menu that
 * was opening, and the press after it found nothing.
 */
async function openFromTheMark(page, { within, timeout }) {
  await oneFaceArrived(page, { timeout: Math.max(timeout, 30_000) });
  const menu = at(page, within, '[data-testid="app-menu"]');
  const mark = at(page, within, '[data-testid="app-menu-open"]');
  const expanded = async () => (await mark.getAttribute("aria-expanded", { timeout: 1_000 }).catch(() => null)) === "true";
  for (let press = 0; press < 2 && !(await menu.isVisible().catch(() => false)); press++) {
    if (!(await expanded())) {
      await mark.click({ timeout });
      // The mark says it took the press, or the pane shows; a press that took neither within 2 s was eaten.
      await page
        .waitForFunction(
          (within) => {
            const root = within ? document.querySelector(within) : document;
            const shown = (one) => one && one.getClientRects().length > 0 && getComputedStyle(one).visibility !== "hidden";
            const marks = [...(root?.querySelectorAll('[data-testid="app-menu-open"]') ?? [])].filter(shown);
            const panes = [...(root?.querySelectorAll('[data-testid="app-menu"]') ?? [])].filter(shown);
            return panes.length > 0 || marks.some((one) => one.getAttribute("aria-expanded") === "true");
          },
          within ?? null,
          { timeout: 2_000 },
        )
        .catch(() => {});
    }
    if (await expanded()) {
      // Opening: wait for the pane, and press no more.
      await menu.waitFor({ state: "visible", timeout });
      return;
    }
  }
}

/** Open the one menu (if it is not open already) and wait for its rows. */
export async function openAppMenu(page, { within, timeout = 10_000 } = {}) {
  await openFromTheMark(page, { within, timeout });
  await at(page, within, '[data-testid="app-menu"] [data-testid="app-faces"] button, [data-testid="app-menu"] [data-testid="app-menu-item"], [data-testid="app-menu"] [data-testid="app-menu-display"], [data-testid="app-menu"] [data-testid="profile-open"], [data-testid="app-menu"] [data-testid="profile-signed-out"]').waitFor({ state: "visible", timeout });
}

/** Put the one menu away, by its own control, where it is open. */
export async function closeAppMenu(page, { within } = {}) {
  if ((await at(page, within, '[data-testid="app-menu"]').count()) === 0) return;
  await at(page, within, '[data-testid="app-menu-open"]').click();
}

/** Go to a face — "scene" or "pages" — from the one menu: open it, press the face's row (which puts the menu away). */
export async function toFace(page, which, { within, timeout = 10_000 } = {}) {
  await openAppMenu(page, { within, timeout });
  const row = at(page, within, `[data-testid="app-face-${which}"]`);
  await row.waitFor({ state: "visible", timeout });
  await row.click({ timeout });
}

/** Which face the one menu says is current ("scene", "pages" or null where it offers neither), read by opening it and putting it away again. */
export async function faceShown(page, { within, timeout = 10_000 } = {}) {
  await openAppMenu(page, { within, timeout });
  const pressed = async (which) => (await at(page, within, `[data-testid="app-face-${which}"]`).getAttribute("aria-pressed", { timeout: 2_000 }).catch(() => null)) === "true";
  const shown = (await pressed("scene")) ? "scene" : (await pressed("pages")) ? "pages" : null;
  await closeAppMenu(page, { within });
  return shown;
}

/**
 * Open the one menu and its Display row (the scheme, text size, motion),
 * which opens in place: what it holds is hidden until it is pressed.
 */
export async function openDisplay(page, { within, timeout = 10_000 } = {}) {
  await openAppMenu(page, { within, timeout });
  const row = at(page, within, '[data-testid="app-menu"] [data-testid="app-menu-display"]');
  await row.waitFor({ state: "visible", timeout });
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click({ timeout });
  await at(page, within, '[data-testid="app-menu"] [data-testid="app-menu-display-pane"]').waitFor({ state: "visible", timeout });
}

/** Choose the app's appearance — "system", "light" or "dark" — from the one menu's Display, and put it away. */
export async function chooseScheme(page, value, { within, timeout = 10_000 } = {}) {
  await openDisplay(page, { within, timeout });
  await at(page, within, `[data-testid="app-menu-scheme-${value}"]`).click({ timeout });
  await closeAppMenu(page, { within });
}

/**
 * Open the inbox (if it is not open already) on a tab — "for-you",
 * "activity" or "asks" — and wait for what that tab holds. The bell is drawn
 * only when there is anything, so this waits for it first.
 */
export async function openInboxTab(page, tab = "activity", { within, timeout = 10_000 } = {}) {
  if ((await at(page, within, '[data-testid="inbox"]').count()) === 0) await pressInTheMenu(page, '[data-testid="inbox-button"]', { within, timeout });
  const chosen = at(page, within, `[data-testid="inbox-tab-${tab}"]`);
  await chosen.waitFor({ state: "visible", timeout });
  if ((await chosen.getAttribute("aria-selected")) !== "true") await chosen.click({ timeout });
  await at(page, within, `[data-testid="inbox-panel-${tab}"]`).waitFor({ state: "visible", timeout });
}

/** Open the inbox on Activity and wait for its feed (`[data-testid="activity"]`). */
export async function openActivity(page, options = {}) {
  await openInboxTab(page, "activity", options);
  await at(page, options.within, '[data-testid="activity"]').waitFor({ state: "attached", timeout: options.timeout ?? 10_000 });
}

/** Open the inbox on what needs you and wait for the rules broken, in words, under it (`[data-testid="problems"]`). */
export async function openProblems(page, options = {}) {
  await openInboxTab(page, "for-you", options);
  await at(page, options.within, '[data-testid="problems"] li').first().waitFor({ state: "attached", timeout: options.timeout ?? 10_000 });
}

/** Put the inbox away, by its own bell, where it is open. */
export async function closeInbox(page, { within } = {}) {
  if ((await at(page, within, '[data-testid="inbox"]').count()) === 0) return;
  await page.keyboard.press("Escape");
}

/**
 * PRESS ONE OF THE ONE MENU'S ITEMS — Notifications (`inbox-button`), Search (`app-menu-search-open`), who else is here
 * (`here-open`) — as a person does: open the menu from the mark, wait for
 * the item, press it. The menu puts itself away.
 */
export async function pressInTheMenu(page, selector, { within, timeout = 10_000 } = {}) {
  await openFromTheMark(page, { within, timeout });
  const item = at(page, within, `[data-testid="app-menu"] ${selector}`);
  await item.waitFor({ state: "visible", timeout });
  await item.click({ timeout });
}

/** Press Chat on the bar, between the search and the person's indicator (Graview HQ feature:f-chat-beside-the-indicator): it opens the Talk panel, or puts it away. */
export async function openTalk(page, { within, timeout = 10_000 } = {}) {
  await at(page, within, '[data-testid="app-bar-end"] [data-testid="talk-open"]').click({ timeout });
}

/** The bar's end as it is read across: the search (its box, or its magnifier), Chat, the person's indicator; `ok` where they stand in that order and none covers another. */
export async function barOrder(page) {
  return page.evaluate(() => {
    const end = document.querySelector('[data-testid="app-bar-end"]');
    const stands = ["app-find", "app-find-open", "talk-open", "app-menu-open"].flatMap((id) => {
      const box = end?.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
      return box && box.width > 0 ? [{ id, left: Math.round(box.left), right: Math.round(box.right) }] : [];
    });
    return { stands, ok: stands.length === 3 && stands[1].id === "talk-open" && stands[2].id === "app-menu-open" && stands.every((one, i) => i === 0 || stands[i - 1].right <= one.left) && stands[2].right <= innerWidth };
  });
}

/** Open this app's Find over the bar's row, from the one menu's Search, and wait for its box. */
export async function openFind(page, { within, timeout = 10_000 } = {}) {
  // The bar's own box, or a page's own Find standing in it (a list's "Narrow this list", `nav-find`).
  const box = at(page, within, '[data-testid="app-bar"] :is([data-testid="find-box"], input[data-testid="nav-find"])').locator("visible=true").first();
  if ((await box.count()) > 0) return box;
  await pressInTheMenu(page, '[data-testid="app-menu-search-open"]', { within, timeout });
  await box.waitFor({ state: "visible", timeout });
  return box;
}
