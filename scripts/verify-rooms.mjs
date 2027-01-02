#!/usr/bin/env node
/**
 * PEOPLE TALK IN THE APP, AND TO THE HOST'S STAFF (Graview HQ
 * feature:f-chat-rooms, feature:f-support-chat) — driven in a real browser.
 *
 * Things declares a room for the household and a thread on each task. Two
 * people, in two browsers on one served store, each see what the other
 * says as it is said, in the room and on a task's thread; each edits and
 * removes only their own; a mention reaches the person it names, on the
 * bell; what is new is counted there until it is read. The gauntlet's
 * program team room is kept from a visitor, and so is the thread on a
 * member of staff they cannot see. The support panel sends each message
 * with where the person was, and shows a reply. A desk and a phone, and
 * the keyboard alone.
 *
 * And (Graview HQ feature:f-chat-threads-and-plain-words,
 * feature:f-conversations-in-the-graph): a reply folds under the message
 * it answers, "1 reply" and what is new; a reply to a reply goes under the
 * same message; a record's composer asks for "a comment" in plain words;
 * every conversation is one list, from the person's menu; and a record
 * something is said about has a count on its building at Nearby and on the
 * Map that opens its thread.
 *
 * And (Graview HQ feature:f-host-turns-chat-off): opened with chat off,
 * the same store routes no room and no Conversations, draws no thread, no
 * talk on the city and nothing on the bell, offers no message act, and
 * keeps what was said; the host's own support chat is still offered.
 *
 * And (Graview HQ feature:f-room-page-looks-like-chat): a room reads as a
 * conversation — newest at the bottom and kept in sight, "1 new message"
 * when the reader has scrolled back; the composer on the bottom edge,
 * growing with its text; a run from one person under one name; Reply,
 * Edit and Remove out of sight until a message is pointed at or reached;
 * a mention of the reader marked stronger than one of anybody else; and
 * on a phone the composer above the keyboard.
 *
 * And (Graview HQ feature:f-talk-to-the-app): Talk docks beside the Page,
 * Nearby and the Map — at the right on a desk, the face laid out beside it,
 * a sheet from the foot on a phone — and the keyboard goes in and back; a
 * thread chosen lights on the Map what it touched and quiets the rest, the
 * same buildings fading both ways; the one composer guesses where words go
 * and offers the other ways in one tap, a way it cannot use grayed with
 * why; a record lists the threads elsewhere that named it; and with chat
 * off there is no Talk at all.
 *
 * And (Graview HQ feature:f-resolve-a-chat-thread): a thread resolved from
 * its menu folds into "1 resolved" at the foot of its room, the keyboard on
 * that line; Enter opens it in place, and Reopen brings the thread back.
 *
 * And (Graview HQ feature:f-mention-any-marked-kind-and-act-as): typing
 * "@" offers the people and the app's agents (its personas), grouped, each
 * with a badge of its own, and the keyboard names one.
 *
 * And (Graview HQ feature:f-at-offers-an-apps-members): in an app that
 * declares no people, "@" lists the members its host names, and the one
 * named finds it on their bell; with nobody to name it says so, and how to
 * have somebody only to an owner; and an @ button opens the same list by
 * mouse, touch and keyboard, in a room and in Talk, down to 320 pixels.
 *
 * And (Graview HQ feature:f-room-keyboard-jump-on-phone): on a phone whose
 * keyboard shrinks only what is seen, and whose browser scrolls the page to
 * bring the field into sight (WebKit's way, stood in for here in every
 * engine), the message box stays just above the keyboard with the last
 * messages above it: no jump and no gap, at the first focus and after.
 *
 *   node scripts/verify-rooms.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * Writes docs/rooms.json; with ROOMS_SHOTS=<dir>, photographs into it.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { serving, vacant } from "./lib/serve.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { deadline } from "./lib/deadline.mjs";
import { barOrder, openTalk, pressInTheMenu } from "./lib/bar.mjs";
import { takeKeyboardOff } from "./lib/leave.mjs";
import { serveMembersHost } from "./lib/members-host.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const VERDICT = resolve(repoRoot, "docs/rooms.json");
const SHOTS = process.env.ROOMS_SHOTS ? resolve(process.env.ROOMS_SHOTS) : undefined;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const DAY = "today=2026-09-01";
const PORT = portFor("rooms-served");
const SERVER = at("rooms-served");
const DATA = mkdtempSync(join(tmpdir(), "graview-rooms-"));

const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };
let todo;
let gauntlet;
let membersHost;
let server;
let browser;
const stopServer = () => {
  if (!server) return;
  try {
    process.kill(-server.child.pid, "SIGTERM");
  } catch {
    server.child.kill("SIGTERM");
  }
};
const reach = deadline({
  verdict: VERDICT,
  report,
  cleanup: async () => {
    await browser?.close();
    todo?.stop();
    gauntlet?.stop();
    membersHost?.stop();
    stopServer();
  },
});

/** Things' store behind `graview serve`, as somebody hosting it would start it. */
function startServer() {
  const child = spawn("node", ["packages/graview/dist/cli.js", "serve", "apps/todo/dist/domain/app.js", "--data", DATA, "--seed", "apps/todo/src/data/example.json", "--port", String(PORT), "--allow-origin", at("todo")], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"], detached: true });
  return new Promise((ready, fail) => {
    const timer = setTimeout(() => fail(new Error("the store server did not start")), 30_000);
    let said = "";
    child.stdout.on("data", (chunk) => {
      said += String(chunk);
      const key = /[?&]graview_key=([\w-]+)/.exec(said)?.[1];
      if (said.includes(SERVER) && key) {
        clearTimeout(timer);
        ready({ child, key });
      }
    });
    child.stderr.on("data", (chunk) => (said += String(chunk)));
    child.on("exit", (code) => {
      clearTimeout(timer);
      fail(new Error(`the store server exited with ${code}: ${said.slice(-400)}`));
    });
  });
}

/* A stand-in for a host's staff: what the page sends is kept, and staff answer half a second later. */
const SUPPORT = () => {
  const listeners = [];
  window.__supportSent = [];
  window.__todoSupport = {
    title: "Things support",
    transport: {
      async send(message, context) {
        window.__supportSent.push({ message, context });
        const kept = { id: `p${window.__supportSent.length}`, body: message.body, at: new Date().toISOString(), author: context.person?.id ?? "person", from: "person" };
        setTimeout(() => listeners.forEach((hear) => hear({ id: `r${window.__supportSent.length}`, body: "Thanks — Ada here. A list is shared by inviting them from People.", at: new Date().toISOString(), author: "staff", authorName: "Ada at Things", from: "staff" })), 500);
        return kept;
      },
      subscribe(onReply) {
        listeners.push(onReply);
        return () => listeners.splice(listeners.indexOf(onReply), 1);
      },
    },
  };
};

/*
 * A phone's keyboard, as WebKit on an iPhone brings it: the window keeps its
 * height, only what is seen (the visual viewport) shrinks, the page may
 * scroll that much further, and the field taking the keyboard is scrolled
 * into sight just above it. Where the field stands each frame after is kept.
 */
const PHONE_KEYBOARD = () => {
  const KEYBOARD = 313;
  let up = 0;
  const seen = new EventTarget();
  const tall = () => document.documentElement.clientHeight || innerHeight;
  Object.defineProperties(seen, {
    width: { get: () => document.documentElement.clientWidth },
    height: { get: () => tall() - up },
    offsetTop: { get: () => 0 },
    offsetLeft: { get: () => 0 },
    pageTop: { get: () => scrollY },
    pageLeft: { get: () => scrollX },
    scale: { get: () => 1 },
  });
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => seen });
  const typed = (one) => one instanceof HTMLElement && one.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), [contenteditable="true"]');
  // Said as a resize alone: the page's own scroll moves no visual viewport against the window, so no browser says a scroll on it.
  const say = () => seen.dispatchEvent(new Event("resize"));
  window.__keyboard = { up: false, frames: [] };
  document.addEventListener(
    "focusin",
    (event) => {
      const field = event.target;
      if (!typed(field) || up) return;
      up = KEYBOARD;
      document.body.style.paddingBottom = `${KEYBOARD}px`;
      const box = field.getBoundingClientRect();
      if (box.bottom > tall() - up) window.scrollBy(0, box.bottom - (tall() - up) + 8);
      const frames = [];
      window.__keyboard = { up: true, at: performance.now(), scrolled: scrollY, atFocus: field.getBoundingClientRect().top, frames };
      const begun = performance.now();
      const follow = () => {
        if (!field.isConnected) return;
        frames.push(Math.round(field.getBoundingClientRect().top));
        if (performance.now() - begun < 900) requestAnimationFrame(follow);
      };
      requestAnimationFrame(follow);
      say();
    },
    true,
  );
  document.addEventListener(
    "focusout",
    (event) => {
      if (!typed(event.target) || !up) return;
      up = 0;
      document.body.style.paddingBottom = "";
      window.__keyboard = { up: false, frames: [] };
      say();
    },
    true,
  );
};

const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const ready = async (page) => {
  await page.waitForFunction(() => "__todoReady" in window, undefined, { timeout: 90_000 });
  await page.waitForTimeout(800);
};
const bodies = (page, within = "") => page.$$eval(`${within} [data-testid="message"]`, (all) => all.map((one) => ({ id: one.getAttribute("data-message-id"), body: one.querySelector('[data-testid="message-body"]')?.textContent ?? null, removed: one.hasAttribute("data-removed"), edited: /\(edited\)/.test(one.textContent ?? ""), edit: one.hasAttribute("data-editable") })));
const said = (page, text, within = "", timeout = 15_000) => page.waitForFunction(([words, scope]) => [...document.querySelectorAll(`${scope} [data-testid="message-body"]`)].some((one) => one.textContent?.includes(words)), [text, within], { timeout }).then(() => true, () => false);
const keyboard = (page) => page.evaluate(() => ({ body: document.activeElement === document.body || document.activeElement === null, on: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName.toLowerCase() ?? null }));
const overflows = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const write = async (page, within, text) => {
  const field = page.locator(`${within} [data-testid="composer-field"]`);
  await field.click();
  await field.fill(text);
  await field.press("Enter");
};
/*
 * The same, and where the keyboard is on every frame from Enter for 1.2
 * seconds: each frame's focused element named by its test id where it is
 * in `within`, and every frame it was anywhere else (`out`, the first few).
 */
const sendKeeping = async (page, within, text) => {
  const field = page.locator(`${within} [data-testid="composer-field"]`);
  await field.click();
  await field.fill(text);
  await page.evaluate((scope) => {
    window.__keptFrames = null;
    // Heard after the composer's own handler (on the window, as the key bubbles out), so each frame is read as it is painted: after anything the composer does before the paint.
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Enter") return;
        const seen = [];
        const start = performance.now();
        const step = () => {
          const active = document.activeElement;
          const where = document.querySelector(scope)?.contains(active) ? (active.getAttribute("data-testid") ?? active.tagName.toLowerCase()) : null;
          seen.push(where ?? `out: ${active ? `${active.tagName.toLowerCase()}${active.getAttribute?.("data-testid") ? `[${active.getAttribute("data-testid")}]` : ""}` : "nothing"}`);
          if (performance.now() - start < 1200) requestAnimationFrame(step);
          else window.__keptFrames = seen;
        };
        requestAnimationFrame(step);
      },
      { once: true },
    );
  }, within);
  await field.press("Enter");
  const seen = await page.waitForFunction(() => window.__keptFrames, undefined, { timeout: 15_000 }).then((handle) => handle.jsonValue(), () => []);
  const out = seen.filter((one) => one.startsWith("out: "));
  return { count: seen.length, out: out.slice(0, 5), outFrames: out.length, last: seen.at(-1) ?? null };
};
/* A message's menu, opened from its "⋯", and one of its rows pressed. */
const fromMenu = async (page, message, row) => {
  await page.hover(message);
  await page.click(`${message} > .gv-tools [data-testid="message-more"]`);
  await page.click(`${message} [data-testid="message-menu"] [data-testid="${row}"]`);
};
const visible = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel)].some((one) => one instanceof HTMLElement && getComputedStyle(one).visibility === "visible" && one.getBoundingClientRect().width > 0), selector);
/* To a level of the one face: its stop where the control shows the three, else the level's key. */
const toLevel = async (page, level) => {
  const stop = page.locator(`[data-testid="altitude-stop-${level}"]`);
  if ((await stop.count()) > 0 && (await stop.first().isVisible())) await stop.first().click();
  else {
    await page.locator("h1").first().click({ timeout: 2_000 }).catch(() => undefined);
    await page.keyboard.press(String(level + 1));
  }
  await page.waitForFunction((want) => Math.abs(Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-altitude-now") ?? -1) - want) < 0.002, level, { timeout: 15_000 }).catch(() => {
    throw new Error(`the face did not come to level ${level}`);
  });
  await page.waitForTimeout(900);
};
const bell = (page) => page.getAttribute('[data-testid="inbox-button"]', "aria-label").catch(() => null);
const notices = async (page) => {
  if ((await page.locator('[data-testid="inbox"]').count()) === 0) await pressInTheMenu(page, '[data-testid="inbox-button"]');
  await page.waitForSelector('[data-testid="inbox"]', { timeout: 10_000 });
  const tab = page.locator('[data-testid="inbox-tab-for-you"]');
  if ((await tab.count()) > 0 && (await tab.getAttribute("aria-selected")) !== "true") await tab.click();
  await page.waitForTimeout(300);
  const listed = await page.$$eval('[data-testid="inbox-notification"]', (all) => all.map((one) => one.textContent?.replace(/\s+/g, " ").trim() ?? ""));
  await page.keyboard.press("Escape");
  return listed;
};

const errors = [];
try {
  todo = await serving("todo", portFor("todo"), repoRoot);
  await vacant(PORT);
  server = await startServer();
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const printed = encodeURIComponent(`${SERVER}/?graview_key=${server.key}`);
  const opened = async (as, path, viewport = { width: 1440, height: 900 }, before = undefined) => {
    const page = await browser.newPage({ viewport });
    if (before) await page.addInitScript(before);
    page.on("pageerror", (error) => errors.push(`${as} ${path}: ${error.message}`));
    await page.goto(`${at("todo")}${path}?${DAY}&server=${printed}&as=${as}`, { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    return page;
  };

  /* ------------------------------------- two seats, one room, each sees the other */
  reach("twoSeatsSeeEachOtherLive");
  const nora = await opened("user-nora", "/~rooms/household");
  const sam = await opened("user-sam", "/~rooms/household");
  await nora.waitForSelector('[data-testid="room-page"] [data-testid="composer-field"]', { timeout: 30_000 });
  await sam.waitForSelector('[data-testid="room-page"] [data-testid="composer-field"]', { timeout: 30_000 });
  await write(nora, '[data-testid="room-page"]', "Who has the van keys?");
  const samSaw = await said(sam, "Who has the van keys?");
  await write(sam, '[data-testid="room-page"]', "On the hook by the door.");
  const noraSaw = await said(nora, "On the hook by the door.");
  const live = await bodies(nora, '[data-testid="room-page"]');
  report.checks.twoSeatsSeeEachOtherLive = {
    samSaw,
    noraSaw,
    log: live.map((one) => one.body),
    logRegion: await nora.$eval('[data-testid="room-page"] [data-testid="chat-log"]', (log) => ({ role: log.getAttribute("role"), live: log.getAttribute("aria-live"), label: log.getAttribute("aria-label") })),
    ok: samSaw && noraSaw && live.length === 2,
  };
  await shot(nora, "room-desk");

  /* ---------------------------------------------- a thread on a record */
  reach("aThreadOnARecord");
  await nora.goto(`${at("todo")}/tasks/t-book?${DAY}&server=${printed}&as=user-nora`, { waitUntil: "load" });
  await sam.goto(`${at("todo")}/tasks/t-book?${DAY}&server=${printed}&as=user-sam`, { waitUntil: "load" });
  await ready(nora);
  await ready(sam);
  const THREAD = '[data-testid="record-thread"][data-about="t-book"]';
  await nora.waitForSelector(`${THREAD} [data-testid="composer-field"]`, { timeout: 30_000 });
  await write(nora, THREAD, "Saturday morning works for the van.");
  const threadSeen = await said(sam, "Saturday morning works for the van.", THREAD);
  const notInTheRoom = await nora.evaluate(() => document.querySelectorAll('[data-testid="room-page"]').length === 0);
  report.checks.aThreadOnARecord = {
    threadSeen,
    heading: await nora.textContent(`${THREAD} h2`).catch(() => null),
    composer: await nora.$eval(`${THREAD} [data-testid="composer"]`, (form) => ({ placeholder: form.querySelector("textarea")?.getAttribute("placeholder") ?? null, label: form.querySelector("textarea")?.getAttribute("aria-label") ?? null, labelShown: form.querySelectorAll("label").length, hint: form.querySelector('[data-testid="composer-hint"]')?.textContent ?? null })),
    ok: threadSeen && notInTheRoom,
  };
  report.checks.aThreadOnARecord.ok &&= report.checks.aThreadOnARecord.composer.placeholder === "Write a comment…" && report.checks.aThreadOnARecord.composer.labelShown === 0 && /^Comment on /.test(report.checks.aThreadOnARecord.composer.label ?? "") && report.checks.aThreadOnARecord.composer.hint === "Enter to send · @ to mention" && /^Comments/.test(report.checks.aThreadOnARecord.heading ?? "");
  await nora.locator(THREAD).scrollIntoViewIfNeeded();
  await shot(nora, "thread-desk");

  /* -------------------------------- edit and remove your own, and only your own */
  reach("editAndRemoveOwn");
  await write(sam, THREAD, "I can drive it bak.");
  await said(nora, "I can drive it bak.", THREAD);
  const before = await bodies(sam, THREAD);
  const noraMessage = before.find((one) => one.body?.includes("Saturday morning"));
  const samMessage = before.find((one) => one.body?.includes("drive it"));
  await fromMenu(sam, `${THREAD} [data-message-id="${samMessage.id}"]`, "message-edit");
  const editing = sam.locator(`${THREAD} [data-testid="message-editing"] textarea`);
  await editing.fill("I can drive it back.");
  await editing.press("Enter");
  const editSeen = await said(nora, "I can drive it back.", THREAD);
  const afterEdit = await bodies(nora, THREAD);
  await fromMenu(sam, `${THREAD} [data-message-id="${samMessage.id}"]`, "message-remove");
  const removedSeen = await nora.waitForSelector(`${THREAD} [data-message-id="${samMessage.id}"][data-removed]`, { timeout: 15_000 }).then(() => true, () => false);
  report.checks.editAndRemoveOwn = {
    samMayEditNoras: noraMessage?.edit ?? null,
    editSeen,
    saidEdited: afterEdit.find((one) => one.id === samMessage.id)?.edited ?? false,
    removedSeen,
    removedSays: await nora.textContent(`${THREAD} [data-message-id="${samMessage.id}"] [data-testid="message-removed"]`).catch(() => null),
    ok: noraMessage?.edit === false && samMessage?.edit === true && editSeen && afterEdit.find((one) => one.id === samMessage.id)?.edited === true && removedSeen,
  };

  /* ------------------------- a reply folds under the message it answers, one level deep */
  reach("repliesFoldUnderTheirMessage");
  const rootId = noraMessage.id;
  const ROOT = `${THREAD} [data-thread="${rootId}"]`;
  await sam.click(`${ROOT} [data-message-id="${rootId}"] [data-testid="message-reply"]`);
  await sam.waitForSelector(`${ROOT} [data-testid="reply-composer"] [data-testid="composer-field"]`, { timeout: 10_000 });
  const replyFocused = (await keyboard(sam)).on === "composer-field";
  await sam.keyboard.type("Saturday is good for me.");
  await sam.keyboard.press("Enter");
  const toggleSeen = await nora.waitForFunction((sel) => /1 reply/.test(document.querySelector(`${sel} [data-testid="thread-toggle"]`)?.textContent ?? ""), ROOT, { timeout: 15_000 }).then(() => true, () => false);
  const toggleSays = await nora.textContent(`${ROOT} [data-testid="thread-toggle"]`).catch(() => null);
  const foldedBeforeOpening = await nora.locator(`${ROOT} [data-testid="message"][data-reply]`).count();
  await nora.click(`${ROOT} [data-testid="thread-toggle"]`);
  const replySeen = await said(nora, "Saturday is good for me.", ROOT);
  // A reply to the reply is filed under the same first message.
  const replyId = await nora.getAttribute(`${ROOT} [data-message-id][data-reply]`, "data-message-id");
  await nora.click(`${ROOT} [data-message-id="${replyId}"] [data-testid="message-reply"]`);
  await nora.waitForSelector(`${ROOT} [data-testid="reply-composer"] [data-testid="composer-field"]`, { timeout: 10_000 });
  await nora.keyboard.type("Then Saturday it is.");
  await nora.keyboard.press("Enter");
  const secondSeen = await said(nora, "Then Saturday it is.", ROOT);
  const filed = await nora.evaluate((sel) => ({ replies: document.querySelectorAll(`${sel} [data-testid="message"][data-reply]`).length, aloneAsAThread: [...document.querySelectorAll('[data-testid="thread"] > [data-testid="message"] [data-testid="message-body"]')].some((one) => one.textContent?.includes("Then Saturday it is.")) }), ROOT);
  await nora.locator(ROOT).scrollIntoViewIfNeeded();
  await shot(nora, "thread-replies-desk");
  report.checks.repliesFoldUnderTheirMessage = {
    replyFocused,
    toggleSays,
    foldedBeforeOpening,
    replySeen,
    secondSeen,
    filed,
    ok: replyFocused && toggleSeen && /^1 reply · 1 new$/.test(toggleSays ?? "") && foldedBeforeOpening === 0 && replySeen && secondSeen && filed.replies === 2 && !filed.aloneAsAThread,
  };

  /* ------------------------------ what is new is counted on the bell until read */
  reach("unreadCounts");
  await nora.goto(`${at("todo")}/?${DAY}&server=${printed}&as=user-nora`, { waitUntil: "load" });
  await ready(nora);
  await sam.goto(`${at("todo")}/~rooms/household?${DAY}&server=${printed}&as=user-sam`, { waitUntil: "load" });
  await ready(sam);
  await sam.waitForSelector('[data-testid="room-page"] [data-testid="composer-field"]', { timeout: 30_000 });
  await write(sam, '[data-testid="room-page"]', "Bins go out tonight.");
  await sam.waitForTimeout(400);
  await write(sam, '[data-testid="room-page"]', "And the recycling.");
  await nora.waitForFunction(() => [...document.querySelectorAll('[data-testid="inbox-button"]')].some((one) => /new update|need/.test(one.getAttribute("aria-label") ?? "")), undefined, { timeout: 15_000 }).catch(() => undefined);
  const unreadBell = await bell(nora);
  const unreadListed = await notices(nora);
  await nora.goto(`${at("todo")}/~rooms/household?${DAY}&server=${printed}&as=user-nora`, { waitUntil: "load" });
  await ready(nora);
  await nora.waitForSelector('[data-testid="room-page"] [data-testid="message"]', { timeout: 20_000 });
  await nora.waitForTimeout(800);
  const readListed = await notices(nora);
  report.checks.unreadCounts = {
    bell: unreadBell,
    listed: unreadListed,
    afterReading: readListed,
    ok: unreadListed.some((one) => /^2 new in Household/.test(one) || /4 new in Household/.test(one) || /new in Household/.test(one)) && !readListed.some((one) => /new in Household/.test(one)),
  };

  /* ---------------------------------------- a mention reaches the person it names */
  reach("aMentionReachesTheirNotices");
  await nora.goto(`${at("todo")}/lists?${DAY}&server=${printed}&as=user-nora`, { waitUntil: "load" });
  await ready(nora);
  await write(sam, '[data-testid="room-page"]', "@Nora can you take the van back on Monday?");
  let mentioned = [];
  for (let tries = 0; tries < 20 && !mentioned.some((one) => /mentioned you/.test(one)); tries++) {
    await nora.waitForTimeout(750);
    mentioned = await notices(nora);
  }
  const mentionBell = await bell(nora);
  const shownAsMention = await sam.$$eval('[data-testid="room-page"] [data-testid="mention"]', (all) => all.map((one) => `${one.textContent}:${one.getAttribute("data-person")}`));
  report.checks.aMentionReachesTheirNotices = {
    bell: mentionBell,
    listed: mentioned,
    shownAsMention,
    ok: mentioned.some((one) => /Sam mentioned you in Household/.test(one)) && /need/.test(mentionBell ?? "") && shownAsMention.includes("@Nora:user-nora"),
  };

  /* --------------- the @ picker offers the people and the agents, each badged (Graview HQ feature:f-mention-any-marked-kind-and-act-as) */
  reach("theAtPickerOffersPeopleAndAgents");
  {
    const field = sam.locator('[data-testid="room-page"] [data-testid="composer-field"]');
    await field.click();
    await field.fill("");
    await sam.keyboard.type("Ask @");
    await sam.waitForSelector('[data-testid="room-page"] [data-testid="mention-picker"]', { timeout: 10_000 });
    const offered = await sam.$$eval('[data-testid="room-page"] [data-testid="mention-option"]', (all) => all.map((one) => ({ group: one.closest('[data-testid="mention-group"]')?.getAttribute("aria-label"), name: one.firstElementChild?.textContent, badge: one.querySelector('[data-testid="mention-badge"]')?.textContent, badgeIs: one.querySelector('[data-testid="mention-badge"]')?.getAttribute("data-badge") })));
    const pointsAt = await field.getAttribute("aria-activedescendant");
    await sam.keyboard.type("Pl");
    await sam.waitForFunction(() => document.querySelectorAll('[data-testid="room-page"] [data-testid="mention-option"]').length === 1, undefined, { timeout: 5_000 }).catch(() => undefined);
    await sam.keyboard.press("Enter");
    await sam.waitForTimeout(300);
    const written = await field.inputValue();
    const closed = (await sam.locator('[data-testid="room-page"] [data-testid="mention-picker"]').count()) === 0;
    const kept = await keyboard(sam);
    await shot(sam, "mention-picker");
    await field.fill("");
    const person = offered.filter((one) => one.badgeIs === "person").map((one) => `${one.name} (${one.badge})`);
    const agents = offered.filter((one) => one.badgeIs === "agent").map((one) => `${one.name} (${one.badge})`);
    report.checks.theAtPickerOffersPeopleAndAgents = {
      offered,
      pointsAt,
      written,
      closed,
      kept,
      ok: person.includes("Nora (Person)") && person.includes("Sam (Person)") && agents.includes("Planner (Agent)") && offered.findIndex((one) => one.badgeIs === "agent") > offered.findLastIndex((one) => one.badgeIs === "person") && offered.find((one) => one.name === "Planner")?.group === "Agents" && !!pointsAt && written === "Ask @Planner " && closed && kept.on === "composer-field",
    };
  }

  /* -------------------------- every conversation, one list, from the person's menu */
  // Chat, on the bar between the search and the person's indicator, opens the docked Talk panel beside the page: no item of the menu opens it, nor the rooms and threads in it (Graview HQ feature:f-chat-beside-the-indicator).
  reach("everyConversationFromChatOnTheBar");
  await nora.goto(`${at("todo")}/lists?${DAY}&server=${printed}&as=user-nora`, { waitUntil: "load" });
  await ready(nora);
  await nora.click('[data-testid="app-menu-open"]');
  await nora.locator('[data-testid="app-menu"] [data-testid="inbox-button"]').waitFor({ state: "visible", timeout: 10_000 });
  const menuRows = await nora.evaluate(() => [...document.querySelectorAll('[data-testid="app-menu"] [data-testid="app-menu-item"], [data-testid="app-menu"] [data-testid="talk-open"]')].map((one) => one.textContent?.replace(/\s+/g, " ").trim() ?? ""));
  // The host's support chat is a row of its own at the foot of the host's part, not a way into Talk.
  const noTalkRow = menuRows.filter((one) => /^Chat$|^Conversations$|^Talk in /.test(one)).length === 0;
  await nora.keyboard.press("Escape");
  const order = await barOrder(nora);
  await openTalk(nora);
  const panelOpened = await nora.waitForSelector('[data-testid="talk-panel"] [data-testid="talk-conversation"]', { timeout: 20_000 }).then(() => true, () => false);
  const listed = await nora.$$eval('[data-testid="talk-panel"] [data-testid="talk-conversation"]', (rows) => rows.map((row) => ({ key: row.getAttribute("data-key"), unread: row.getAttribute("data-unread"), at: row.querySelector("time")?.getAttribute("datetime") ?? null, text: row.textContent?.replace(/\s+/g, " ").trim() ?? "" })));
  const newestFirst = listed.every((one, i) => i === 0 || (listed[i - 1].at ?? "") >= (one.at ?? ""));
  await shot(nora, "conversations-desk");
  await nora.keyboard.press("Escape");
  report.checks.everyConversationFromChatOnTheBar = {
    order,
    menuRows,
    noTalkRow,
    panelOpened,
    url: new URL(nora.url()).pathname,
    listed,
    newestFirst,
    ok: order.ok && noTalkRow && panelOpened && new URL(nora.url()).pathname === "/lists" && listed.some((one) => one.key === "household") && listed.some((one) => one.key === "task-talk@t-book") && newestFirst,
  };

  /* ----------------------- what is said about a record, on its building at Nearby and the Map */
  reach("aRecordsTalkOnItsBuilding");
  await nora.goto(`${at("todo")}/tasks/t-book?${DAY}&server=${printed}&as=user-nora`, { waitUntil: "load" });
  await ready(nora);
  await toLevel(nora, 1);
  const BADGE = '[data-graview-talk="t-book"]';
  const nearby = await nora.waitForFunction((sel) => { const one = document.querySelector(sel); return one instanceof HTMLElement && getComputedStyle(one).visibility === "visible"; }, BADGE, { timeout: 10_000 }).then(() => true, () => false);
  const badge = await nora.$eval(BADGE, (one) => ({ count: one.getAttribute("data-count"), label: one.getAttribute("aria-label"), box: one.getBoundingClientRect().toJSON() })).catch(() => null);
  const onItsBuilding = await nora.evaluate((sel) => {
    const one = document.querySelector(sel)?.getBoundingClientRect();
    const building = document.querySelector('[data-graview-building="t-book"]')?.getBoundingClientRect();
    if (!one || !building) return false;
    const middle = { x: one.left + one.width / 2, y: one.top + one.height / 2 };
    return Math.abs(middle.x - building.right) < one.width && middle.y > building.top && middle.y < building.bottom;
  }, BADGE);
  await shot(nora, "nearby-badge-desk");
  await toLevel(nora, 2);
  const onTheMap = await visible(nora, BADGE);
  await shot(nora, "map-badge-desk");
  await nora.click(BADGE);
  const badgeOpened = await nora.waitForFunction(() => location.pathname === "/tasks/t-book", undefined, { timeout: 15_000 }).then(() => true, () => false);
  await nora.waitForTimeout(1200);
  const threadInSight = await nora.evaluate(() => {
    const box = document.querySelector('[data-testid="record-thread"]')?.getBoundingClientRect();
    return box ? box.top < window.innerHeight && box.bottom > 0 : false;
  });
  const keyboardAfter = await keyboard(nora);
  const noMessageDistrict = (await nora.locator('[data-graview-plot="kind:message"]').count()) === 0 && !(await visible(nora, '[data-graview-district-tag="message"]'));
  report.checks.aRecordsTalkOnItsBuilding = {
    nearby,
    badge,
    onItsBuilding,
    onTheMap,
    opened: badgeOpened,
    threadInSight,
    keyboardAfter,
    noMessageDistrict,
    ok: !keyboardAfter.body && nearby && Number(badge?.count) >= 2 && onItsBuilding && onTheMap && badgeOpened && threadInSight && noMessageDistrict,
  };
  await nora.close();

  /* ---------------------------------------------------------- a phone */
  reach("aPhone");
  const phone = await opened("user-sam", "/~rooms/household", { width: 390, height: 844 });
  await phone.waitForSelector('[data-testid="room-page"] [data-testid="composer-field"]', { timeout: 30_000 });
  await write(phone, '[data-testid="room-page"]', "Sent from my phone.");
  const phoneSaid = await said(phone, "Sent from my phone.");
  const send = await phone.locator('[data-testid="room-page"] [data-testid="composer-send"]').boundingBox();
  const roomOverflows = await overflows(phone);
  await shot(phone, "room-phone");
  await phone.goto(`${at("todo")}/tasks/t-book?${DAY}&server=${printed}&as=user-sam`, { waitUntil: "load" });
  await ready(phone);
  await phone.waitForSelector(`${THREAD} [data-testid="composer-field"]`, { timeout: 30_000 });
  await phone.locator(THREAD).scrollIntoViewIfNeeded();
  const threadBox = await phone.locator(THREAD).boundingBox();
  const threadOverflows = await overflows(phone);
  await shot(phone, "thread-phone");
  // Its replies opened, at a phone's width.
  const phoneToggle = phone.locator(`${THREAD} [data-testid="thread-toggle"]`).first();
  const phoneHasReplies = (await phoneToggle.count()) > 0;
  if (phoneHasReplies) await phoneToggle.click();
  // On a phone a thread's replies open in a sheet from the foot, the window's width, over the page.
  const sheet = await phone.waitForSelector('[data-testid="thread-sheet"][open]', { timeout: 5_000 }).then(() => phone.$eval('[data-testid="thread-sheet"]', (one) => ({ box: one.getBoundingClientRect().toJSON(), replies: one.querySelectorAll('[data-testid="message"][data-reply]').length, keyboard: one.contains(document.activeElement) })), () => null);
  const repliesOverflow = await overflows(phone);
  await shot(phone, "thread-replies-phone");
  await phone.keyboard.press("Escape");
  const sheetClosed = await phone.waitForFunction(() => document.querySelector('[data-testid="thread-sheet"]') === null, undefined, { timeout: 5_000 }).then(() => true, () => false);
  // Reply on a phone opens the sheet with the keyboard in the field to reply in.
  const replyRoot = await phone.$eval(`${THREAD} [data-testid="thread"][data-replies]:not([data-replies="0"])`, (one) => one.getAttribute("data-thread")).catch(() => null);
  await phone.hover(`${THREAD} [data-message-id="${replyRoot}"]`).catch(() => undefined);
  await phone.click(`${THREAD} [data-message-id="${replyRoot}"] > .gv-tools [data-testid="message-reply"]`).catch(() => undefined);
  await phone.waitForSelector('[data-testid="thread-sheet"][open]', { timeout: 5_000 }).catch(() => undefined);
  await phone.waitForTimeout(300);
  const replyInSheet = (await keyboard(phone)).on;
  await phone.keyboard.press("Escape");
  await phone.waitForTimeout(300);
  await toLevel(phone, 1);
  const phoneBadge = await visible(phone, '[data-graview-talk="t-book"]');
  await shot(phone, "nearby-badge-phone");
  await phone.goto(`${at("todo")}/~conversations?${DAY}&server=${printed}&as=user-sam`, { waitUntil: "load" });
  await ready(phone);
  await phone.waitForSelector('[data-testid="conversation"]', { timeout: 20_000 });
  const conversationsOverflow = await overflows(phone);
  await shot(phone, "conversations-phone");
  report.checks.aPhone = {
    phoneSaid,
    send,
    roomOverflows,
    thread: threadBox,
    threadOverflows,
    phoneHasReplies,
    sheet,
    sheetClosed,
    replyInSheet,
    repliesOverflow,
    phoneBadge,
    conversationsOverflow,
    ok: phoneSaid && !roomOverflows && !threadOverflows && phoneHasReplies && sheet !== null && sheet.replies > 0 && sheet.keyboard && sheet.box.x === 0 && sheet.box.width === 390 && Math.abs(sheet.box.bottom - 844) < 2 && sheetClosed && replyInSheet === "composer-field" && !repliesOverflow && phoneBadge && !conversationsOverflow && send !== null && send.x + send.width <= 390 && send.width >= 44 && threadBox !== null && threadBox.x >= 0 && threadBox.x + threadBox.width <= 391,
  };
  await phone.close();

  /* ------------------------------------------------------- the keyboard alone */
  reach("keyboardOnly");
  const keys = await opened("user-sam", "/~rooms/household");
  await keys.waitForSelector('[data-testid="room-page"] [data-testid="composer-field"]', { timeout: 30_000 });
  let reached = false;
  for (let press = 0; press < 60 && !reached; press++) {
    await keys.keyboard.press("Tab");
    reached = (await keyboard(keys)).on === "composer-field";
  }
  await keys.keyboard.type("Line one");
  await keys.keyboard.press("Shift+Enter");
  await keys.keyboard.type("line two");
  const twoLines = await keys.inputValue('[data-testid="room-page"] [data-testid="composer-field"]');
  await keys.keyboard.press("Enter");
  const sentByEnter = await said(keys, "line two");
  const multiline = await keys.$$eval('[data-testid="room-page"] [data-testid="message-body"]', (all) => all.some((one) => one.querySelector("br") !== null && /Line one/.test(one.textContent ?? "")));
  const afterSend = await keyboard(keys);
  // Edit in place, and Escape leaves it as it was.
  const mine = (await bodies(keys, '[data-testid="room-page"]')).filter((one) => one.edit).at(-1);
  // Edit is behind the message's "⋯": Enter opens its menu with the keyboard on the first row, the arrows move to Edit.
  await keys.focus(`[data-testid="room-page"] [data-message-id="${mine.id}"] > .gv-tools [data-testid="message-more"]`);
  await keys.keyboard.press("Enter");
  await keys.waitForSelector(`[data-message-id="${mine.id}"] [data-testid="message-menu"]`, { timeout: 5_000 });
  await keys.waitForTimeout(100);
  const menuFirst = (await keyboard(keys)).on;
  for (let press = 0; press < 5 && (await keyboard(keys)).on !== "message-edit"; press++) await keys.keyboard.press("ArrowDown");
  await keys.keyboard.press("Enter");
  await keys.waitForSelector('[data-testid="message-editing"] textarea', { timeout: 5_000 });
  const editFocused = await keys.evaluate(() => document.activeElement?.closest('[data-testid="message-editing"]') !== null);
  await keys.keyboard.press("Escape");
  const escaped = (await keys.locator('[data-testid="message-editing"]').count()) === 0;
  await keys.waitForTimeout(100);
  const afterEscape = await keyboard(keys);
  // Reply from the keyboard: Enter on Reply puts the keyboard in the reply's field; Enter sends; Escape on an empty field folds the thread and the keyboard goes back to it.
  await keys.focus(`[data-testid="room-page"] [data-message-id="${mine.id}"] [data-testid="message-reply"]`);
  await keys.keyboard.press("Enter");
  await keys.waitForSelector('[data-testid="reply-composer"] [data-testid="composer-field"]', { timeout: 5_000 });
  const replyField = (await keyboard(keys)).on === "composer-field";
  await keys.keyboard.type("Replied from the keys.");
  await keys.keyboard.press("Enter");
  const repliedByKeys = await said(keys, "Replied from the keys.");
  await keys.keyboard.press("Escape");
  await keys.waitForTimeout(200);
  const foldedBack = await keyboard(keys);
  report.checks.keyboardOnly = {
    reached,
    twoLines,
    sentByEnter,
    multiline,
    afterSend,
    menuFirst,
    editFocused,
    escaped,
    afterEscape,
    replyField,
    repliedByKeys,
    foldedBack,
    ok: reached && twoLines === "Line one\nline two" && sentByEnter && multiline && !afterSend.body && menuFirst === "message-menu-reply" && editFocused && escaped && afterEscape.on === "message" && replyField && repliedByKeys && foldedBack.on === "thread-toggle",
  };
  await keys.close();
  await sam.close();

  /* -------------- the room reads as a conversation (Graview HQ feature:f-room-page-looks-like-chat) */
  reach("newestAtTheBottomAndPinned");
  const ROOM = '[data-testid="room-page"]';
  const LOG = `${ROOM} [data-testid="chat-log"]`;
  const reader = await opened("user-nora", "/~rooms/household");
  const talker = await opened("user-sam", "/~rooms/household");
  await reader.waitForSelector(`${ROOM} [data-testid="composer-field"]`, { timeout: 30_000 });
  await talker.waitForSelector(`${ROOM} [data-testid="composer-field"]`, { timeout: 30_000 });
  // Enough said that the log scrolls.
  for (let n = 1; n <= 16; n++) await write(talker, ROOM, `Line ${n} of the shopping list.`);
  await said(reader, "Line 16 of the shopping list.", ROOM);
  await reader.waitForTimeout(500);
  const atTheEnd = (page) =>
    page.$eval(LOG, (log) => {
      const last = [...log.querySelectorAll('[data-testid="message"]')].at(-1)?.getBoundingClientRect();
      const box = log.getBoundingClientRect();
      return { gap: Math.round(log.scrollHeight - log.scrollTop - log.clientHeight), scrolls: log.scrollHeight > log.clientHeight + 40, sideways: log.scrollWidth > log.clientWidth, lastInSight: !!last && last.bottom <= box.bottom + 1 && last.top >= box.top };
    });
  const whenOpened = await atTheEnd(reader);
  const tops = await reader.$$eval(`${LOG} [data-testid="thread"] > [data-testid="message"] [data-testid="message-body"]`, (all) => all.map((one) => one.getBoundingClientRect().top));
  const topToBottom = tops.length > 1 && tops.every((y, i) => i === 0 || y > tops[i - 1]);
  const lastSaid = await reader.$$eval(`${LOG} [data-testid="thread"] > [data-testid="message"] [data-testid="message-body"]`, (all) => all.at(-1)?.textContent ?? null);
  // Reading further up, what arrives waits below, counted, and the log stays where the reader is.
  await reader.$eval(LOG, (log) => log.scrollTo({ top: 0 }));
  await reader.waitForTimeout(300);
  await write(talker, ROOM, "Who is taking the bins out?");
  const jump = await reader.waitForSelector(`${ROOM} [data-testid="chat-jump"]`, { timeout: 10_000 }).then((one) => one.textContent(), () => null);
  const stayedUp = await reader.$eval(LOG, (log) => log.scrollTop < 40);
  await shot(reader, "room-jump-desk");
  await reader.click(`${ROOM} [data-testid="chat-jump"]`);
  await reader.waitForTimeout(1000);
  const jumped = await atTheEnd(reader);
  const afterJump = await keyboard(reader);
  report.checks.newestAtTheBottomAndPinned = {
    whenOpened,
    topToBottom,
    lastSaid,
    jump,
    stayedUp,
    jumped,
    afterJump,
    ok: whenOpened.scrolls && !whenOpened.sideways && whenOpened.gap <= 2 && whenOpened.lastInSight && topToBottom && lastSaid === "Line 16 of the shopping list." && /^1 new message$/.test(jump?.trim() ?? "") && stayedUp && jumped.gap <= 2 && jumped.lastInSight && !afterJump.body,
  };

  reach("theComposerStaysAtTheBottomAndGrows");
  const FIELD = `${ROOM} [data-testid="composer-field"]`;
  const measure = (page) =>
    page.evaluate(() => {
      const box = document.querySelector('[data-testid="room-page"] [data-testid="composer"] .gv-box').getBoundingClientRect();
      const field = document.querySelector('[data-testid="room-page"] [data-testid="composer-field"]');
      const send = document.querySelector('[data-testid="room-page"] [data-testid="composer-send"]').getBoundingClientRect();
      return { box: box.toJSON(), field: Math.round(field.getBoundingClientRect().height), cap: parseFloat(getComputedStyle(field).maxHeight), window: innerHeight, sendInside: send.left >= box.left && send.right <= box.right && send.top >= box.top && send.bottom <= box.bottom, sendSays: document.querySelector('[data-testid="room-page"] [data-testid="composer-send"]').getAttribute("aria-label") };
    });
  const oneLine = await measure(reader);
  await reader.click(FIELD);
  await reader.keyboard.type("One");
  for (const line of ["two", "three"]) {
    await reader.keyboard.press("Shift+Enter");
    await reader.keyboard.type(line);
  }
  const threeLines = await measure(reader);
  for (let n = 0; n < 20; n++) {
    await reader.keyboard.press("Shift+Enter");
    await reader.keyboard.type(`more ${n}`);
  }
  const many = await measure(reader);
  await reader.keyboard.press("Enter");
  await said(reader, "more 19", ROOM);
  await reader.waitForTimeout(200);
  const sentBack = await measure(reader);
  report.checks.theComposerStaysAtTheBottomAndGrows = {
    oneLine,
    threeLines,
    many,
    sentBack,
    ok:
      oneLine.window - oneLine.box.bottom < 48 && oneLine.sendInside && oneLine.sendSays === "Send" && oneLine.field < 52 &&
      threeLines.field > oneLine.field + 30 && Math.abs(threeLines.box.bottom - oneLine.box.bottom) < 2 &&
      many.field <= many.cap + 1 && many.field > threeLines.field && Math.abs(many.box.bottom - oneLine.box.bottom) < 2 && many.box.top > 200 &&
      Math.abs(sentBack.field - oneLine.field) < 2,
  };

  reach("messagesGroupByPerson");
  await write(reader, ROOM, "I'll take them.");
  await said(talker, "I'll take them.", ROOM);
  await talker.waitForTimeout(300);
  const groups = await talker.$$eval(`${LOG} [data-testid="thread"] > [data-testid="message"]`, (all) => all.slice(-5).map((one) => ({ body: one.querySelector('[data-testid="message-body"]')?.textContent?.slice(0, 40) ?? null, first: one.hasAttribute("data-first"), author: one.querySelector('[data-testid="message-author"]')?.textContent ?? null, avatar: one.querySelector('[data-testid="message-avatar"]')?.textContent ?? null })));
  const days = await talker.$$eval(`${LOG} [data-testid="chat-day"]`, (all) => all.map((one) => one.textContent));
  const [l15, l16, bins, nora1, nora2] = groups;
  report.checks.messagesGroupByPerson = {
    groups,
    days,
    ok: groups.length === 5 && [l15, l16, bins].every((one) => !one.first && one.author === null && one.avatar === null) && nora1.first && nora1.author === "Nora" && nora1.avatar === "N" && !nora2.first && nora2.author === null && days.at(-1) === "Today",
  };

  reach("theMessageMenuIsQuietUntilAsked");
  await reader.mouse.move(2, 2);
  await reader.waitForTimeout(200);
  const quietly = await reader.evaluate(() => {
    const one = [...document.querySelectorAll('[data-testid="room-page"] [data-testid="thread"] > [data-testid="message"][data-mine]')].at(-1);
    const tools = one.querySelector(":scope > .gv-tools");
    return { id: one.getAttribute("data-message-id"), tools: tools ? getComputedStyle(tools).opacity : null, says: one.innerText, menus: document.querySelectorAll('[data-testid="message-menu"]').length, wordsOnButtons: [...document.querySelectorAll('[data-testid="room-page"] [data-testid="chat-log"] button')].filter((b) => /^(Reply|Edit|Remove)$/.test(b.textContent.trim())).length };
  });
  const MINE = `${LOG} [data-message-id="${quietly.id}"]`;
  await reader.hover(MINE);
  await reader.waitForTimeout(150);
  const onHover = await reader.$eval(`${MINE} > .gv-tools`, (tools) => getComputedStyle(tools).opacity);
  await reader.click(`${MINE} > .gv-tools [data-testid="message-more"]`);
  await reader.waitForSelector(`${MINE} [data-testid="message-menu"]`, { timeout: 5_000 });
  await reader.waitForTimeout(100);
  const menu = await reader.$eval(`${MINE} [data-testid="message-menu"]`, (one) => {
    const box = one.getBoundingClientRect();
    return { role: one.getAttribute("role"), rows: [...one.querySelectorAll('[role="menuitem"]')].map((row) => row.textContent.trim()), inSight: box.top >= 0 && box.bottom <= innerHeight };
  });
  const menuKeyboard = (await keyboard(reader)).on;
  await shot(reader, "menu-desk");
  await reader.keyboard.press("Escape");
  await reader.waitForTimeout(150);
  const menuClosed = (await reader.locator('[data-testid="message-menu"]').count()) === 0;
  const menuBack = (await keyboard(reader)).on;
  const THEIRS = `${LOG} [data-testid="thread"] > [data-testid="message"]:not([data-mine])`;
  const theirsId = await reader.$$eval(THEIRS, (all) => all.at(-1)?.getAttribute("data-message-id"));
  await reader.hover(`${LOG} [data-message-id="${theirsId}"]`);
  await reader.click(`${LOG} [data-message-id="${theirsId}"] > .gv-tools [data-testid="message-more"]`);
  // The menu takes the keyboard a frame after it opens: wait, bounded, for it to stand open with the keyboard in it.
  // Pressed before then, End and the arrows went nowhere, the late focus put the keyboard on Reply, and Enter replied.
  const THEIR_MENU = `${LOG} [data-message-id="${theirsId}"] [data-testid="message-menu"]`;
  const inTheirMenu = (selector) => reader.waitForFunction((selector) => !!document.activeElement?.closest(selector), selector, { timeout: 5_000 }).then(() => true, () => false);
  const theirMenuHasTheKeyboard = await inTheirMenu(THEIR_MENU);
  const theirRows = await reader.$$eval(`${THEIR_MENU} [role="menuitem"]`, (all) => all.map((row) => row.textContent.trim()));
  // A row that leaves nothing behind to press (Copy text) gives the keyboard back to "⋯", never the page's body.
  await reader.keyboard.press("End");
  for (let press = 0; press < 4 && (await keyboard(reader)).on !== "message-copy"; press++) await reader.keyboard.press("ArrowUp");
  // Enter only on Copy text: on any other row it would judge that row, not Copy.
  const onCopy = (await keyboard(reader)).on === "message-copy";
  if (onCopy) await reader.keyboard.press("Enter");
  // The keyboard goes back to "⋯" a frame after the row: wait for it, bounded, rather than read at a fixed 200 ms.
  if (onCopy) await reader.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "message-more", null, { timeout: 3_000 }).catch(() => {});
  const afterCopy = { ...(await keyboard(reader)), theirMenuHasTheKeyboard, onCopy };
  report.checks.theMessageMenuIsQuietUntilAsked = {
    quietly,
    onHover,
    menu,
    menuKeyboard,
    menuClosed,
    menuBack,
    theirRows,
    afterCopy,
    ok: quietly.tools === "0" && !/\b(Reply|Edit|Remove)\b/.test(quietly.says) && quietly.menus === 0 && quietly.wordsOnButtons === 0 && onHover === "1" && menu.role === "menu" && ["Reply", "Edit", "Remove"].every((row) => menu.rows.includes(row)) && menu.inSight && menuKeyboard === "message-menu-reply" && menuClosed && menuBack === "message-more" && theirRows.includes("Reply") && !theirRows.includes("Edit") && !theirRows.includes("Remove") && afterCopy.theirMenuHasTheKeyboard && afterCopy.onCopy && !afterCopy.body && afterCopy.on === "message-more",
  };

  reach("aMentionOfMeStandsOut");
  await write(talker, ROOM, "@Nora the van keys are on the hook.");
  await said(reader, "the van keys are on the hook.", ROOM);
  await reader.mouse.move(2, 2);
  await reader.waitForTimeout(300);
  const mentionLook = (page) =>
    page.evaluate(() => {
      const one = [...document.querySelectorAll('[data-testid="room-page"] [data-testid="message"]')].find((m) => m.textContent.includes("the van keys are on the hook"));
      const mention = one?.querySelector('[data-testid="mention"]');
      return { mentionsMe: one?.hasAttribute("data-mentions-me") ?? false, row: one ? getComputedStyle(one).backgroundColor : null, mark: mention ? { says: mention.textContent, me: mention.hasAttribute("data-me"), background: getComputedStyle(mention).backgroundColor } : null };
    });
  const toNora = await mentionLook(reader);
  const toSam = await mentionLook(talker);
  const clear = (color) => !color || color === "rgba(0, 0, 0, 0)" || color === "transparent";
  await shot(reader, "mention-desk");
  report.checks.aMentionOfMeStandsOut = {
    toNora,
    toSam,
    ok: toNora.mentionsMe && toNora.mark?.me === true && toNora.mark.says === "@Nora" && !clear(toNora.row) && !clear(toNora.mark.background) && !toSam.mentionsMe && toSam.mark?.me === false && clear(toSam.mark.background) && clear(toSam.row),
  };
  await reader.close();
  await talker.close();

  reach("onAPhoneTheComposerSitsAboveTheKeyboard");
  const pocket = await opened("user-sam", "/~rooms/household", { width: 390, height: 844 });
  await pocket.waitForSelector(`${ROOM} [data-testid="composer-field"]`, { timeout: 30_000 });
  await pocket.waitForTimeout(800);
  const where = (page) =>
    page.evaluate(() => {
      const box = document.querySelector('[data-testid="room-page"] [data-testid="composer"] .gv-box').getBoundingClientRect();
      const dock = document.querySelector("[data-graview-one-face-dock]")?.getBoundingClientRect();
      const log = document.querySelector('[data-testid="room-page"] [data-testid="chat-log"]').getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { box: box.toJSON(), dock: dock && dock.width > 0 ? dock.toJSON() : null, log: log.toJSON(), window: innerHeight, reachable: !!hit?.closest('[data-testid="composer"]'), overflows: document.documentElement.scrollWidth > innerWidth + 1 };
    });
  const resting = await where(pocket);
  await pocket.click(FIELD);
  // The keyboard up: the window is what is left above it.
  await pocket.setViewportSize({ width: 390, height: 844 - 336 });
  await pocket.waitForTimeout(800);
  const typing = await where(pocket);
  const keyboardOn = (await keyboard(pocket)).on;
  await pocket.keyboard.type("From the bus.");
  await pocket.keyboard.press("Enter");
  const sentOnTheBus = await said(pocket, "From the bus.", ROOM);
  await pocket.waitForTimeout(300);
  const lastInSight = await pocket.$eval(LOG, (log) => {
    const last = [...log.querySelectorAll('[data-testid="message"]')].at(-1)?.getBoundingClientRect();
    return !!last && last.bottom <= log.getBoundingClientRect().bottom + 1;
  });
  await shot(pocket, "room-phone-keyboard");
  report.checks.onAPhoneTheComposerSitsAboveTheKeyboard = {
    resting,
    typing,
    keyboardOn,
    sentOnTheBus,
    lastInSight,
    ok: resting.reachable && !resting.overflows && (resting.dock === null || resting.box.bottom <= resting.dock.top) && resting.window - resting.box.bottom < 140 && typing.reachable && typing.box.bottom <= typing.window && typing.box.top > typing.window / 2 && typing.log.height > 120 && keyboardOn === "composer-field" && sentOnTheBus && lastInSight,
  };
  await pocket.close();

  reach("theKeyboardLeavesTheMessageBoxJustAboveIt");
  const thumb = await opened("user-sam", "/~rooms/household", { width: 390, height: 844 }, PHONE_KEYBOARD);
  await thumb.waitForSelector(FIELD, { timeout: 30_000 });
  await thumb.waitForTimeout(800);
  /*
   * The keyboard put away after sending: a press on the page, then the
   * keyboard off. For a few seconds after a send the composer puts a
   * keyboard fallen to the page's body back in the field (keepTheKeyboard,
   * packages/pages/src/chat.tsx), and a press is what ends that. Blurred
   * alone, the field took the keyboard back on the next frame, the keyboard
   * rose again, and the page was scrolled to its top under it: on a slow
   * runner that scroll came after the rise and was read as the box moving
   * 148 px, and on any runner the tap that followed found the keyboard
   * already up, so "again" measured the page's own refocus and not the tap.
   * The press ends the keeping at once, so a frame between it and the blur
   * takes nothing back. A keyboard put away with no press at all (a phone's
   * Done, a swipe down) within those seconds is not what this claim asks.
   */
  const putAway = async () => {
    await thumb.evaluate(() => document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true })));
    await takeKeyboardOff(thumb);
    const down = await thumb
      .waitForFunction(() => !window.__keyboard.up && !document.activeElement?.closest?.('[data-testid="composer"]'), undefined, { timeout: 10_000 })
      .then(() => true, () => false);
    await thumb.evaluate(() => scrollTo(0, 0));
    await thumb.waitForTimeout(800);
    // Still down once the page has had its frames: nothing took the keyboard back.
    return down && (await thumb.evaluate(() => !window.__keyboard.up && !document.activeElement?.closest?.('[data-testid="composer"]')));
  };
  // The tap on the field, and when it came: what is measured after is the keyboard the tap brought up.
  const tapTheField = async () => {
    const tapped = await thumb.evaluate(() => performance.now());
    await thumb.click(FIELD);
    await thumb.waitForTimeout(1_100);
    return tapped;
  };
  // What is seen once the keyboard is up: the box, the last message above it, and where the box stood each frame from the focus on.
  const aboveTheKeyboard = (page, tapped) =>
    page.evaluate((tapped) => {
      const seen = window.visualViewport;
      const top = seen.offsetTop;
      const bottom = seen.offsetTop + seen.height;
      const box = document.querySelector('[data-testid="room-page"] [data-testid="composer"] .gv-box').getBoundingClientRect();
      const last = [...document.querySelectorAll('[data-testid="room-page"] [data-testid="message"]')].at(-1)?.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const { at, atFocus, frames, scrolled } = window.__keyboard;
      const byTheTap = typeof at === "number" && at >= tapped;
      const moved = frames.length ? Math.max(...frames.map((stood) => Math.abs(stood - Math.round(atFocus)))) : null;
      const gap = Math.round(bottom - box.bottom);
      const log = document.querySelector('[data-testid="room-page"] [data-testid="chat-log"]');
      const logEnd = Math.round(log.scrollHeight - log.scrollTop - log.clientHeight);
      const lastAbove = !!last && last.top >= top - 1 && last.bottom <= box.top + 1 && box.top - last.bottom < 120;
      return {
        seen: { top, bottom: Math.round(bottom) },
        scrolled,
        box: { top: Math.round(box.top), bottom: Math.round(box.bottom) },
        last: last ? { top: Math.round(last.top), bottom: Math.round(last.bottom) } : null,
        atFocus: Math.round(atFocus),
        frames: frames.length,
        moved,
        gap,
        logEnd,
        reachable: !!hit?.closest('[data-testid="composer"]'),
        byTheTap,
        ok: byTheTap && box.bottom <= bottom + 1 && gap <= 48 && moved !== null && moved <= 48 && lastAbove && !!hit?.closest('[data-testid="composer"]'),
      };
    }, tapped);
  const downAtFirst = await putAway();
  const logEndAtRest = await thumb.$eval(LOG, (log) => Math.round(log.scrollHeight - log.scrollTop - log.clientHeight));
  const firstFocus = await aboveTheKeyboard(thumb, await tapTheField());
  await shot(thumb, "room-phone-keyboard-first-focus");
  await thumb.keyboard.type("Under the thumb.");
  await thumb.keyboard.press("Enter");
  const sentUnderTheThumb = await said(thumb, "Under the thumb.", ROOM);
  await thumb.waitForTimeout(600);
  const afterSending = await thumb.evaluate(() => {
    const seen = window.visualViewport;
    const box = document.querySelector('[data-testid="room-page"] [data-testid="composer"] .gv-box').getBoundingClientRect();
    const last = [...document.querySelectorAll('[data-testid="room-page"] [data-testid="message"]')].at(-1);
    const lastBox = last?.getBoundingClientRect();
    const bottom = seen.offsetTop + seen.height;
    return { gap: Math.round(bottom - box.bottom), lastSays: last?.querySelector('[data-testid="message-body"]')?.textContent ?? null, ok: box.bottom <= bottom + 1 && bottom - box.bottom <= 48 && !!lastBox && lastBox.top >= seen.offsetTop - 1 && lastBox.bottom <= box.top + 1 };
  });
  const downAfterSending = await putAway();
  const again = await aboveTheKeyboard(thumb, await tapTheField());
  await shot(thumb, "room-phone-keyboard-again");
  report.checks.theKeyboardLeavesTheMessageBoxJustAboveIt = {
    downAtFirst,
    logEndAtRest,
    firstFocus,
    sentUnderTheThumb,
    afterSending,
    downAfterSending,
    again,
    ok: downAtFirst && downAfterSending && firstFocus.ok && sentUnderTheThumb && afterSending.ok && /Under the thumb/.test(afterSending.lastSays ?? "") && again.ok,
  };
  await thumb.close();

  /* --------------------------------- the support panel: sent with context, a reply shown */
  reach("supportSendsWithContextAndShowsAReply");
  for (const [name, viewport] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (error) => errors.push(`support ${name}: ${error.message}`));
    await page.addInitScript(SUPPORT);
    await page.goto(`${at("todo")}/tasks/t-book?${DAY}&fresh=1&as=user-sam`, { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    // From the keyboard: Chat on the bar, then the support chat first in the Talk panel, then Enter.
    const conversations = page.locator('[data-testid="app-bar-end"]').getByRole("button", { name: "Chat", exact: true });
    await conversations.first().waitFor({ state: "visible", timeout: 10_000 });
    await conversations.first().focus();
    await page.keyboard.press("Enter");
    const row = page.locator('[data-testid="talk-panel"]').getByRole("button", { name: /Chat with Things support/ });
    await row.first().waitFor({ state: "visible", timeout: 10_000 });
    await row.first().focus();
    await page.keyboard.press("Enter");
    await page.waitForSelector('[data-testid="support-panel"]', { timeout: 15_000 });
    const focusedField = (await keyboard(page)).on === "support-field";
    const later = await page.textContent('[data-testid="support-later"]');
    await page.keyboard.type("How do I share a list with my partner?");
    await page.keyboard.press("Enter");
    const reply = await page.waitForSelector('[data-testid="support-message"][data-from="staff"]', { timeout: 10_000 }).then(() => true, () => false);
    const sent = await page.evaluate(() => window.__supportSent);
    const panelOverflows = await overflows(page);
    const panel = await page.locator('[data-testid="support-panel"]').boundingBox();
    await shot(page, `support-${name}`);
    await page.keyboard.press("Escape");
    const closed = (await page.locator('[data-testid="support-panel"]').count()) === 0;
    const back = await keyboard(page);
    const context = sent?.[0]?.context ?? {};
    report.checks[`supportSendsWithContextAndShowsAReply${name === "desk" ? "" : "OnAPhone"}`] = {
      focusedField,
      later,
      context,
      reply,
      panel,
      closed,
      back,
      ok: focusedField && /later|while/i.test(later ?? "") && sent?.length === 1 && context.app === "todo" && context.place === "/tasks/t-book" && context.record?.id === "t-book" && context.person?.id === "user-sam" && context.roles?.includes("member") && /^\d+\.\d+\.\d+/.test(context.version ?? "") && reply && !panelOverflows && panel !== null && panel.x >= 0 && panel.x + panel.width <= viewport.width + 1 && closed && !back.body,
    };
    await page.close();
  }

  /* --------------------------- with chat off, nothing of chat is drawn or routed */
  // Graview HQ feature:f-host-turns-chat-off: the host opens the store with chat off (`?chat=off` is Things' `chat: false`).
  reach("withChatOffNothingOfChatIsDrawnOrRouted");
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(`chat off: ${error.message}`));
    await page.addInitScript(SUPPORT);
    await page.addInitScript(() => {
      const watch = (window.__graviewWatch ??= {});
      const handed = watch.store;
      watch.store = (store) => {
        handed?.(store);
        (window.__chatStores ??= []).push(store);
      };
    });
    // First with chat on: Nora says something in the room and about the van, kept in this browser.
    await page.goto(`${at("todo")}/tasks/t-book?${DAY}&fresh=1&as=user-sam`, { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    await page.evaluate(() => {
      const store = window.__chatStores.findLast((one) => one.schema.kinds.includes("message"));
      const nora = { kind: "human", id: "user-nora", name: "Nora", roles: ["member"] };
      store.apply({ name: "post-message", args: { room: "household", body: "Bins go out tonight." } }, { author: nora });
      store.apply({ name: "post-message", args: { room: "task-talk", about: "t-book", body: "Saturday works for the van." } }, { author: nora });
    });
    const threadWhileOn = await said(page, "Saturday works for the van.", '[data-testid="record-thread"]');
    await page.waitForTimeout(1500);
    // Then the same store, opened with chat off.
    const offAt = (path) => `${at("todo")}${path}?${DAY}&remember=1&chat=off&as=user-sam`;
    await page.goto(offAt("/tasks/t-book"), { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    await page.waitForTimeout(1200);
    const store = await page.evaluate(() => {
      const one = window.__chatStores.findLast((kept) => kept.schema.kinds.includes("message"));
      return { held: one.graph.nodesOfKind("message").length, acts: one.allMutations().map((act) => act.name).filter((name) => /-message$/.test(name)), off: one.chat === false };
    });
    const record = await page.evaluate(() => ({ thread: document.querySelector('[data-testid="record-thread"]') !== null, said: document.body.textContent?.includes("Saturday works for the van.") ?? false, named: document.body.textContent?.includes("Book") ?? false }));
    await shot(page, "chat-off-record");
    // The person's menu: no Conversations, no room; the host's own support chat, which it gave, still there.
    await page.click('[data-testid="app-menu-open"]');
    const support = await page.locator('[data-testid="app-menu"] [data-menu-part="host"] [data-testid="app-menu-host-foot"]').getByRole("button", { name: "Chat with support" }).first().waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false);
    const menu = await page.evaluate(() => [...document.querySelectorAll('[data-testid="app-menu"] [data-testid="app-menu-item"], [data-testid="app-menu"] [data-testid="talk-open"]')].map((one) => one.textContent?.replace(/\s+/g, " ").trim() ?? ""));
    const menuTalk = menu.filter((one) => /^Chat$|^Conversations$|^Talk in /.test(one));
    // The menu was read: the support row is among its rows, the last of the host's part (Graview HQ feature:f-one-menu-as-drawn).
    const menuRead = menu.some((one) => /^Chat with support$/.test(one)) && (await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-testid="app-menu"] [data-menu-part="host"] :is(button, a)')];
      return rows.at(-1)?.textContent?.trim() === "Chat with support" && !document.querySelector('[data-testid="app-menu"] [data-menu-part="app"] [data-testid="app-menu-host-foot"]');
    }));
    await page.keyboard.press("Escape");
    const bellNotices = (await notices(page)).filter((one) => /Household|Comments|Nora/.test(one));
    // No talk on the city: no count on the van's building at Nearby.
    await toLevel(page, 1);
    const badges = await page.locator("[data-graview-talk]").count();
    // Not routed: Conversations and the room are no pages here.
    await page.goto(offAt("/~conversations"), { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    const conversations = await page.evaluate(() => ({ page: document.querySelector('[data-testid="conversations-page"]') !== null, said: /Saturday works for the van|Bins go out tonight/.test(document.body.textContent ?? "") }));
    await page.goto(offAt("/~rooms/household"), { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    const room = await page.evaluate(() => ({ page: document.querySelector('[data-testid="room-page"]') !== null, said: document.body.textContent?.includes("Bins go out tonight.") ?? false }));
    await shot(page, "chat-off-room");
    report.checks.withChatOffNothingOfChatIsDrawnOrRouted = {
      threadWhileOn,
      store,
      record,
      support,
      menuTalk,
      menuRead,
      bellNotices,
      badges,
      conversations,
      room,
      ok: threadWhileOn && store.held === 2 && store.off && store.acts.length === 0 && !record.thread && !record.said && record.named && support && menuRead && menuTalk.length === 0 && bellNotices.length === 0 && badges === 0 && !conversations.page && !conversations.said && !room.page && !room.said,
    };
    await page.close();
  }

  /* ------------------------- Talk, docked beside every face (Graview HQ feature:f-talk-to-the-app) */
  // Things opened with the host's standard rooms beside its own (`?talk=on` is Things' `talk: true`): a room to the owners among them.
  const TALK = "talk=on";
  const talkAt = (path, more = "") => `${at("todo")}${path}?${DAY}&fresh=1&${TALK}&as=user-sam${more}`;
  /* A Thinking slot the page is lent, so "Ask the AI" is a way here. */
  const LEND_AI = () => {
    window.__todoAi = { name: "stub", thinking: { model: "stub", think: async () => ({ text: JSON.stringify({ answer: "Two tasks are due today.", pick: [] }) }) } };
  };
  const panelBox = (page) => page.evaluate(() => {
    const panel = document.querySelector('[data-testid="talk-panel"]');
    if (!panel) return null;
    const r = panel.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), tag: panel.tagName.toLowerCase(), docked: panel.getAttribute("data-docked"), named: document.getElementById(panel.getAttribute("aria-labelledby") ?? "")?.textContent ?? null };
  });
  const focusIn = (page) => page.evaluate(() => ({ inPanel: document.querySelector('[data-testid="talk-panel"]')?.contains(document.activeElement) ?? false, on: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName.toLowerCase() ?? null, body: document.activeElement === document.body }));
  /* What of the face stands under the panel at this level: the page's own box and the level control. */
  const clearOfThePanel = (page) => page.evaluate(() => {
    const panel = document.querySelector('[data-testid="talk-panel"]')?.getBoundingClientRect();
    if (!panel) return { under: ["no panel"] };
    const under = [];
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && Number(style.opacity || 1) > 0.5 && r.right > 0 && r.left < window.innerWidth;
    };
    const sheet = document.querySelector("[data-graview-standing-on]");
    const pageBox = sheet && getComputedStyle(sheet).display !== "contents" ? sheet : document.querySelector("main, [data-graview-one-face-page]");
    // The page — as it stands at each level — and the control that moves a level: what the face lays out beside the panel. (A board or a district off the face's own edge was cut by the window's before; the panel stands where that edge was.)
    const parts = [pageBox, document.querySelector("[data-testid='altitude'] [data-graview-one-face-dock]")].filter(Boolean);
    for (const el of parts) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      const overlaps = r.right > panel.left + 1 && r.left < panel.right - 1 && r.bottom > panel.top + 1 && r.top < panel.bottom - 1;
      if (overlaps) under.push(el.getAttribute("data-graview-board") ?? el.getAttribute("data-testid") ?? el.className ?? el.tagName);
    }
    return { under };
  });

  reach("talkDocksBesideEveryFace");
  {
    const faces = {};
    for (const [name, viewport] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      const page = await browser.newPage({ viewport });
      page.on("pageerror", (error) => errors.push(`talk ${name}: ${error.message}`));
      await page.goto(talkAt("/tasks/t-book"), { waitUntil: "load", timeout: 90_000 });
      await ready(page);
      // Chat stands on the bar, between the search and the person's indicator, at a desk and on a phone (Graview HQ feature:f-chat-beside-the-indicator).
      const door = page.locator('[data-testid="app-bar-end"] [data-testid="talk-open"]');
      const offered = (await door.count()) === 1 && (await door.getAttribute("aria-label")) === "Chat" && (await barOrder(page)).ok;
      await openTalk(page);
      await page.waitForSelector('[data-testid="talk-panel"]', { timeout: 15_000 });
      await page.waitForTimeout(500);
      const opened = { box: await panelBox(page), focus: await focusIn(page) };
      const levels = {};
      for (const [level, word] of [[0, "page"], [1, "nearby"], [2, "map"]]) {
        // It opens at the Page: the city is fetched only once the face rises.
        if (level > 0) await toLevel(page, level);
        levels[word] = { box: await panelBox(page), ...(await clearOfThePanel(page)), overflows: await overflows(page) };
        await shot(page, `talk-${word}-${name}`);
      }
      await toLevel(page, 0);
      // The keyboard reaches everything in it, in order, and never leaves it on the page's body.
      await page.locator('[data-testid="talk-close"]').focus();
      const reached = [];
      for (let presses = 0; presses < 14; presses++) {
        await page.keyboard.press("Tab");
        const at0 = await focusIn(page);
        if (!at0.inPanel) break;
        reached.push(at0.on);
      }
      // A way this seat cannot use is not drawn, nor said under the field: no AI is lent here.
      const unusable = await page.evaluate(() => ({ ai: document.querySelector('[data-testid="talk-way-ai"]') !== null, why: document.querySelector('[data-testid="talk-why"]') !== null, said: /Not here/.test(document.querySelector('[data-testid="talk-composer"]')?.textContent ?? "") }));
      // Escape closes it, and the keyboard goes back to where it came from: Chat on the bar.
      await page.locator('[data-testid="talk-field"]').focus();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      const closed = { gone: (await page.locator('[data-testid="talk-panel"]').count()) === 0, focus: await keyboard(page), given: await page.evaluate(() => getComputedStyle(document.body).paddingRight) };
      faces[name] = { offered, opened, levels, reached, unusable, closed };
      await page.close();
    }
    const desk = faces.desk;
    const phone = faces.phone;
    const sideOk = desk.opened.box?.tag === "aside" && desk.opened.box.named === "Talk" && desk.opened.box.docked === "side" && desk.opened.box.x + desk.opened.box.width === 1440;
    const sheetOk = phone.opened.box?.docked === "sheet" && phone.opened.box.y + phone.opened.box.height === 844 && phone.opened.box.width === 390;
    const everyFace = (face) => ["page", "nearby", "map"].every((word) => face.levels[word].box !== null && face.levels[word].under.length === 0 && !face.levels[word].overflows);
    const keys = (face) => ["talk-filter-all", "talk-filter-requests", "talk-field"].every((one) => face.reached.includes(one));
    report.checks.talkDocksBesideEveryFace = {
      ...faces,
      ok: [desk, phone].every((face) => face.offered && face.opened.focus.inPanel && everyFace(face) && keys(face) && !face.unusable.ai && !face.unusable.why && !face.unusable.said && face.closed.gone && face.closed.focus.on === "talk-open" && face.closed.given === "0px") && sideOk && sheetOk,
    };
  }

  /*
   * A COMMENT SENT BY ENTER KEEPS THE KEYBOARD IN THE THREAD (Graview HQ
   * feature:f-thread-composer-keeps-the-keyboard): seen once on a runner,
   * Enter in "Comment on Book the van" left it on <body>. Where the
   * keyboard is, every frame for a second and more after Enter, on a desk
   * and on a phone — in the record's thread on each of them, never on
   * nothing — and the comment is said there.
   */
  reach("aCommentSentByEnterKeepsTheKeyboard");
  {
    const faces = {};
    for (const [name, viewport] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      const page = await browser.newPage({ viewport });
      page.on("pageerror", (error) => errors.push(`comment keeps the keyboard ${name}: ${error.message}`));
      await page.goto(talkAt("/tasks/t-keys"), { waitUntil: "load", timeout: 90_000 });
      await ready(page);
      const THREAD = '[data-testid="record-thread"][data-about="t-keys"]';
      await page.waitForSelector(`${THREAD} [data-testid="composer-field"]`, { timeout: 30_000 });
      const frames = await sendKeeping(page, THREAD, "Keys go back Sunday. @Book the van first.");
      faces[name] = { ...frames, said: await said(page, "Keys go back Sunday.", THREAD) };
      await page.close();
    }
    report.checks.aCommentSentByEnterKeepsTheKeyboard = {
      ...faces,
      ok: Object.values(faces).every((face) => face.said && face.count >= 10 && face.outFrames === 0 && face.last === "composer-field"),
    };
  }

  /*
   * A KEYBOARD PUT AWAY AFTER A SEND STAYS AWAY (Graview HQ
   * feature:f-composer-keeper-ends-on-put-away). On a phone, with its
   * keyboard up, a comment is sent by Enter, and a moment later the field
   * is let go with no press, as Done or a swipe down lets it go. The
   * composer, keeping the keyboard for the seconds after a send, put it
   * back and the keyboard rose again. Every frame for 1.2 seconds after,
   * the keyboard is on no field and the stand-in keyboard stays down.
   */
  reach("aKeyboardPutAwayAfterASendStaysAway");
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.addInitScript(PHONE_KEYBOARD);
    page.on("pageerror", (error) => errors.push(`keyboard put away: ${error.message}`));
    await page.goto(talkAt("/tasks/t-keys"), { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    const THREAD = '[data-testid="record-thread"][data-about="t-keys"]';
    await page.waitForSelector(`${THREAD} [data-testid="composer-field"]`, { timeout: 30_000 });
    /*
     * Heard in the page, so no round trip to the harness stands between
     * Enter and the put-away: 300 ms after Enter, well inside the seconds
     * the composer keeps the keyboard, the field is let go with no press.
     * The harness puts the keyboard away itself, so the watch is told, and
     * Enter is judged by what Enter did.
     */
    await page.evaluate(() => {
      window.__putAway = null;
      window.addEventListener(
        "keydown",
        (event) => {
          if (event.key !== "Enter") return;
          const enterAt = performance.now();
          setTimeout(() => {
            const upAtSend = window.__keyboard?.up === true;
            window.__graviewWatch?.leave?.();
            const sinceEnter = Math.round(performance.now() - enterAt);
            document.activeElement?.blur();
            const seen = [];
            const start = performance.now();
            const step = () => {
              seen.push({ field: document.activeElement?.getAttribute("data-testid") === "composer-field", up: window.__keyboard?.up === true });
              if (performance.now() - start < 1200) requestAnimationFrame(step);
              else window.__putAway = { upAtSend, sinceEnter, frames: seen };
            };
            requestAnimationFrame(step);
          }, 300);
        },
        { capture: true, once: true },
      );
    });
    await write(page, THREAD, "Keys are on the hook.");
    const { upAtSend, sinceEnter, frames } = await page.waitForFunction(() => window.__putAway, undefined, { timeout: 15_000 }).then((handle) => handle.jsonValue(), () => ({ upAtSend: false, sinceEnter: null, frames: [] }));
    const sent = await said(page, "Keys are on the hook.", THREAD);
    report.checks.aKeyboardPutAwayAfterASendStaysAway = {
      sent,
      upAtSend,
      sinceEnter,
      count: frames.length,
      backInTheField: frames.filter((one) => one.field).length,
      rose: frames.filter((one) => one.up).length,
      ok: sent && upAtSend && sinceEnter !== null && sinceEnter < 2000 && frames.length >= 10 && frames.every((one) => !one.field && !one.up),
    };
    await page.close();
  }

  reach("aThreadLightsWhatItTouchedOnTheMap");
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(`talk lit: ${error.message}`));
    await page.goto(talkAt("/tasks/t-book"), { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    const THREAD = '[data-testid="record-thread"][data-about="t-book"]';
    await page.waitForSelector(`${THREAD} [data-testid="composer-field"]`, { timeout: 30_000 });
    await write(page, THREAD, "Booked for Saturday. Then @Pay the deposit and @Hand back the keys.");
    await said(page, "Booked for Saturday.", THREAD);
    /*
     * The keyboard is in the field (`aCommentSentByEnterKeepsTheKeyboard`):
     * the move to the Map that follows is the harness's next act, and
     * wherever it puts the keyboard is its own, not Enter's — the watch is
     * told the keyboard moves on here, so it judges Enter by what Enter did.
     */
    await page.waitForFunction((scope) => document.querySelector(scope)?.contains(document.activeElement), THREAD, { timeout: 5_000 }).catch(() => undefined);
    await page.evaluate(() => window.__graviewWatch?.leave?.());
    await toLevel(page, 2);
    await openTalk(page);
    await page.waitForSelector('[data-testid="talk-conversation"][data-about="t-book"]', { timeout: 15_000 });
    // The face laid out beside the panel stays at the Map.
    await page.waitForTimeout(1200);
    const stayed = await page.evaluate(() => document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-altitude-now"));
    // The building that will dim, held before the thread is chosen: the same element is the one that fades.
    await page.evaluate(() => (window.__dimmed = document.querySelector('[data-testid="one-place-city"] .graview-building[data-graview-building="t-paint"]')));
    await page.click('[data-testid="talk-conversation"][data-about="t-book"]');
    const frames = await page.evaluate(() => new Promise((done) => {
      const seen = [];
      const start = performance.now();
      const step = () => {
        const el = document.querySelector('[data-testid="one-place-city"] .graview-building[data-graview-building="t-paint"]');
        seen.push({ same: el === window.__dimmed, opacity: Number(getComputedStyle(el).opacity) });
        if (performance.now() - start < 700) requestAnimationFrame(step);
        else done(seen);
      };
      requestAnimationFrame(step);
    }));
    await page.waitForTimeout(300);
    const lit = await page.evaluate(() => {
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--graview-accent").trim();
      const building = (id) => {
        const el = document.querySelector(`[data-testid="one-place-city"] .graview-building[data-graview-building="${id}"]`);
        return el ? { opacity: Number(getComputedStyle(el).opacity), roof: getComputedStyle(el.querySelector(".graview-iso-roof") ?? el.querySelector("polygon")).fill } : null;
      };
      return {
        light: Number(document.querySelector("[data-graview-talk-light]")?.getAttribute("data-graview-talk-light") ?? 0),
        touched: document.querySelector('[data-testid="talk-touched"]')?.textContent ?? null,
        accent,
        book: building("t-book"),
        deposit: building("t-deposit"),
        keys: building("t-keys"),
        paint: building("t-paint"),
        // How far the kit says anything recedes while something else is lit: what a building the thread did not touch keeps.
        dim: Number(getComputedStyle(document.documentElement).getPropertyValue("--graview-kit-dim").trim() || 0.12),
        badge: document.querySelector('[data-graview-talk="t-book"]')?.hasAttribute("data-lit") ?? false,
      };
    });
    await shot(page, "talk-map-lit-desk");
    // Back to the list: the same buildings come back, as they went.
    await page.click('[data-testid="talk-back"]');
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => ({ paint: Number(getComputedStyle(document.querySelector('[data-testid="one-place-city"] .graview-building[data-graview-building="t-paint"]')).opacity), light: Number(document.querySelector("[data-graview-talk-light]")?.getAttribute("data-graview-talk-light") ?? 0) }));
    const between = frames.filter((one) => one.opacity > 0.31 && one.opacity < 0.99).length;
    report.checks.aThreadLightsWhatItTouchedOnTheMap = {
      stayed,
      lit,
      frames: { count: frames.length, between, sameElement: frames.every((one) => one.same), first: frames[0]?.opacity, last: frames.at(-1)?.opacity },
      after,
      ok: stayed === "2.000" && lit.light === 3 && /Book the van/.test(lit.touched ?? "") && [lit.book, lit.deposit, lit.keys].every((one) => one && one.opacity > 0.99) && lit.paint && Math.abs(lit.paint.opacity - lit.dim) < 0.02 && lit.paint.opacity < 0.2 && lit.book.roof === lit.deposit.roof && lit.badge && frames.every((one) => one.same) && between > 0 && after.paint > 0.99 && after.light === 0,
    };
    await page.close();
  }

  /*
   * CHAT OPENED AT THE MAP KEEPS THE KEYBOARD IN ITS FIELD. Docked beside
   * the face, Chat narrows what the city has, and the city refits at the Map:
   * a camera move that starts and ends there. When it ended, the face put the
   * keyboard on the record's board, about 0.7 seconds after the person began
   * typing (Graview HQ feature:f-talk-field-keeps-the-keyboard-at-the-map).
   * Every frame for two seconds after Chat put the keyboard in its field, it
   * is still there, and nothing moves it.
   */
  reach("chatOpenedAtTheMapKeepsTheKeyboardInItsField");
  {
    const faces = {};
    for (const [name, viewport] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      const page = await browser.newPage({ viewport });
      page.on("pageerror", (error) => errors.push(`talk at the map ${name}: ${error.message}`));
      await page.goto(talkAt("/tasks/t-book"), { waitUntil: "load", timeout: 90_000 });
      await ready(page);
      await toLevel(page, 2);
      await page.waitForTimeout(800);
      // From the frame the keyboard is first in Chat's field: where it is on every frame for two seconds, and every move it makes.
      await page.evaluate(() => {
        window.__talkKept = new Promise((done) => {
          const name = (el) => (el === null || el === document.body ? "body" : el.getAttribute("data-testid") ?? el.getAttribute("data-graview-board") ?? el.tagName.toLowerCase());
          const started = performance.now();
          const frames = [];
          const moves = [];
          let from = null;
          const moved = (event) => {
            if (from !== null) moves.push({ at: Math.round(performance.now() - from), type: event.type, on: name(event.target), to: name(event.relatedTarget ?? null) });
          };
          document.addEventListener("focusin", moved, true);
          document.addEventListener("focusout", moved, true);
          const step = () => {
            const now = performance.now();
            const on = name(document.activeElement);
            if (from === null && on === "talk-field") from = now;
            if (from !== null) frames.push(on);
            if (from === null && now - started > 15_000) {
              done({ reached: false, frames, moves });
              return;
            }
            if (from !== null && now - from >= 2000) {
              document.removeEventListener("focusin", moved, true);
              document.removeEventListener("focusout", moved, true);
              done({ reached: true, frames, moves });
              return;
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      });
      await openTalk(page);
      const kept = await page.evaluate(() => window.__talkKept);
      const level = await page.evaluate(() => document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-altitude-now"));
      const away = kept.frames.filter((one) => one !== "talk-field");
      faces[name] = { reached: kept.reached, frames: kept.frames.length, away: [...new Set(away)], awayFrames: away.length, moves: kept.moves, level, ok: kept.reached && kept.frames.length > 20 && away.length === 0 && kept.moves.length === 0 && level === "2.000" };
      await shot(page, `talk-at-the-map-kept-${name}`);
      await page.close();
    }
    report.checks.chatOpenedAtTheMapKeepsTheKeyboardInItsField = { ...faces, ok: Object.values(faces).every((one) => one.ok) };
  }

  reach("theComposerKeepsTheWayAndOffersTheGuess");
  {
    const kept = {};
    for (const [name, viewport] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      const page = await browser.newPage({ viewport });
      page.on("pageerror", (error) => errors.push(`talk way ${name}: ${error.message}`));
      await page.addInitScript(LEND_AI);
      await page.goto(talkAt("/tasks"), { waitUntil: "load", timeout: 90_000 });
      await ready(page);
      // Nothing sent before in this browser: the composer opens on the first way a member may use.
      await page.evaluate(() => {
        for (const key of Object.keys(localStorage)) if (key.startsWith("graview:talk-way:")) localStorage.removeItem(key);
      });
      await openTalk(page);
      await page.waitForSelector('[data-testid="talk-field"]', { timeout: 15_000 });
      const pressed = () => page.$eval('[data-testid="talk-ways"]', (group) => group.querySelector('[aria-pressed="true"]')?.getAttribute("data-testid")?.replace("talk-way-", "") ?? null).catch(() => null);
      const suggested = () => page.evaluate(() => {
        const line = document.querySelector('[data-testid="talk-suggest"]');
        return line ? { way: line.getAttribute("data-way"), words: line.textContent } : null;
      });
      const opened = await pressed();
      const read = {};
      for (const [key, words] of [["question", "How many tasks are due today?"], ["report", "This button does nothing when I press it"], ["talk", "Bins go out tonight"]]) {
        // Typed a key at a time, as a person types: the way pressed is read after every key.
        await page.fill('[data-testid="talk-field"]', "");
        const asTyped = [];
        for (const letter of words) {
          await page.type('[data-testid="talk-field"]', letter);
          asTyped.push(await pressed());
        }
        await page.waitForTimeout(700);
        read[key] = { asTyped: [...new Set(asTyped)], pressed: await pressed(), suggested: await suggested() };
      }
      // One tap on the line takes what it offers.
      await page.fill('[data-testid="talk-field"]', "This button does nothing when I press it");
      await page.waitForTimeout(700);
      await shot(page, `talk-suggest-${name}`);
      await page.click('[data-testid="talk-suggest-take"]');
      const taken = { pressed: await pressed(), suggested: await suggested(), focus: (await focusIn(page)).on };
      await page.keyboard.press("Enter");
      await page.waitForTimeout(500);
      const sent = { said: await page.textContent('[data-testid="talk-said"]').catch(() => null), chosen: await page.getAttribute('[data-testid="talk-chosen"]', "data-key").catch(() => null) };
      // Opened again: on the way this person last sent by in this app.
      await page.reload({ waitUntil: "load" });
      await ready(page);
      await openTalk(page);
      await page.waitForSelector('[data-testid="talk-field"]', { timeout: 15_000 });
      const reopened = await pressed();
      kept[name] = { opened, read, taken, sent, reopened };
      await page.close();
    }
    const holds = (one) =>
      one.opened === "people" &&
      ["question", "report", "talk"].every((key) => one.read[key].asTyped.length === 1 && one.read[key].asTyped[0] === "people" && one.read[key].pressed === "people") &&
      one.read.question.suggested?.way === "ai" && /^Sounds like a question\. Ask the AI instead\?$/.test(one.read.question.suggested.words ?? "") &&
      one.read.report.suggested?.way === "owners" && one.read.talk.suggested === null &&
      one.taken.pressed === "owners" && one.taken.suggested === null && one.taken.focus === "talk-field" &&
      /owners/.test(one.sent.said ?? "") && one.sent.chosen === "owners" && one.reopened === "owners";
    report.checks.theComposerKeepsTheWayAndOffersTheGuess = { ...kept, ok: holds(kept.desk) && holds(kept.phone) };
  }

  /*
   * WHO READS WHAT IS SENT (Graview HQ feature:f-chat-rooms). Todo's page
   * says nothing of who comes by its link, so the framework's own rule
   * holds: the link's people read a room that names no readers. The room's
   * composer and Talk's both say so above the box, the field described by
   * it, before anything is typed; Talk says nothing where its words go to
   * the owners.
   */
  reach("theComposerSaysWhoReadsIt");
  {
    const READ = "People who open this app's link can read this, with your name.";
    const noticeOf = (page, composer) =>
      page.evaluate((composer) => {
        const form = document.querySelector(composer);
        const notice = form?.querySelector('[data-testid="composer-readers"]');
        const field = form?.querySelector("textarea");
        const box = form?.querySelector(".gv-box")?.getBoundingClientRect();
        const at = notice?.getBoundingClientRect();
        return { says: notice?.textContent ?? null, described: !!notice && (field?.getAttribute("aria-describedby") ?? "").split(" ").includes(notice.id), above: !!at && !!box && at.bottom <= box.top + 1, shown: !!at && at.height > 0 };
      }, composer);
    const room = await opened("user-sam", "/~rooms/household");
    await room.waitForSelector(`${ROOM} [data-testid="composer-field"]`, { timeout: 30_000 });
    const inTheRoom = await noticeOf(room, `${ROOM} [data-testid="composer"]`);
    await room.close();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(`talk readers: ${error.message}`));
    await page.addInitScript(LEND_AI);
    await page.goto(talkAt("/tasks"), { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    await openTalk(page);
    await page.waitForSelector('[data-testid="talk-field"]', { timeout: 15_000 });
    await page.click('[data-testid="talk-way-people"]');
    await page.waitForTimeout(300);
    const inTalk = await noticeOf(page, '[data-testid="talk-composer"]');
    await shot(page, "talk-says-who-reads");
    await page.click('[data-testid="talk-way-owners"]');
    await page.waitForTimeout(300);
    const toTheOwners = { ...(await noticeOf(page, '[data-testid="talk-composer"]')), drawn: (await page.$('[data-testid="talk-composer"] [data-testid="talk-field"]')) !== null, way: await page.getAttribute('[data-testid="talk-ways"]', "data-way").catch(() => null) };
    await page.close();
    const holds = (one) => one.says === READ && one.described && one.above && one.shown;
    report.checks.theComposerSaysWhoReadsIt = { inTheRoom, inTalk, toTheOwners, ok: holds(inTheRoom) && holds(inTalk) && toTheOwners.drawn && toTheOwners.way === "owners" && toTheOwners.says === null };
  }

  reach("aRecordListsTheThreadsThatTouchedIt");
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(`talk touched: ${error.message}`));
    await page.addInitScript(() => {
      const watch = (window.__graviewWatch ??= {});
      const handed = watch.store;
      watch.store = (store) => {
        handed?.(store);
        (window.__talkStores ??= []).push(store);
      };
    });
    await page.goto(talkAt("/tasks/t-deposit"), { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    // Said about the van, naming the deposit; and in the household room, naming nothing.
    await page.evaluate(() => {
      const store = window.__talkStores.findLast((one) => one.schema.kinds.includes("message"));
      const nora = { kind: "human", id: "user-nora", name: "Nora", roles: ["member"] };
      store.apply({ name: "post-message", args: { room: "task-talk", about: "t-book", body: "The van is booked once @Pay the deposit is done." } }, { author: nora });
      store.apply({ name: "post-message", args: { room: "household", body: "Bins go out tonight." } }, { author: nora });
    });
    const listed = await page.waitForSelector('[data-testid="record-touched-by"] [data-testid="touched-by"]', { timeout: 15_000 }).then(() => true, () => false);
    const rows = await page.$$eval('[data-testid="touched-by"]', (all) => all.map((one) => ({ conversation: one.getAttribute("data-conversation"), says: one.getAttribute("aria-label") })));
    const heading = await page.textContent('[data-testid="record-touched-by"] h2').catch(() => null);
    await page.locator('[data-testid="record-touched-by"]').scrollIntoViewIfNeeded().catch(() => undefined);
    await shot(page, "talk-record-touched-by-desk");
    await page.click('[data-testid="touched-by"]');
    await page.waitForSelector('[data-testid="talk-chosen"]', { timeout: 15_000 });
    await page.waitForTimeout(300);
    const opened = { chosen: await page.getAttribute('[data-testid="talk-chosen"]', "data-key"), lit: Number(await page.getAttribute("[data-graview-talk-light]", "data-graview-talk-light")), focus: await focusIn(page) };
    report.checks.aRecordListsTheThreadsThatTouchedIt = {
      listed,
      heading,
      rows,
      opened,
      ok: listed && heading === "Talked about elsewhere" && rows.length === 1 && rows[0].conversation === "task-talk@t-book" && /names it/.test(rows[0].says ?? "") && opened.chosen === "task-talk@t-book" && opened.lit === 2 && opened.focus.inPanel,
    };
    await page.close();
  }

  /* ------------- a record's thread grows with its page, which scrolls in one piece (Graview HQ feature:f-record-thread-scrolls-with-the-page) */
  reach("aRecordsThreadScrollsWithThePage");
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(`long thread: ${error.message}`));
    await page.addInitScript(() => {
      const watch = (window.__graviewWatch ??= {});
      const handed = watch.store;
      watch.store = (store) => {
        handed?.(store);
        (window.__chatStores ??= []).push(store);
      };
    });
    await page.goto(`${at("todo")}/tasks/t-boxes?${DAY}&fresh=1&as=user-nora`, { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    const LONG = '[data-testid="record-thread"][data-about="t-boxes"]';
    await page.waitForSelector(`${LONG} [data-testid="composer-field"]`, { timeout: 30_000 });
    // Far more said than a window holds, from two people so each message stands under its own name.
    await page.evaluate(() => {
      const store = window.__chatStores.findLast((one) => one.schema.kinds.includes("message"));
      for (let n = 1; n <= 30; n++) {
        const author = n % 2 ? { kind: "human", id: "user-nora", roles: ["keeper"] } : { kind: "human", id: "user-sam", roles: ["member"] };
        store.apply({ name: "post-message", args: { room: "task-talk", about: "t-boxes", body: `Box ${n}: books, then the kitchen.` } }, { author });
      }
    });
    const allSaid = await said(page, "Box 30: books, then the kitchen.", LONG);
    await page.waitForTimeout(500);
    // Every box from the thread down to its messages that scrolls on its own, and the whole page's scroll and the thread's.
    const measure = () =>
      page.$eval(LONG, (thread) => {
        const scrollers = [thread, ...thread.querySelectorAll("*")].filter((one) => /auto|scroll/.test(getComputedStyle(one).overflowY) && one.scrollHeight > one.clientHeight + 1).map((one) => ({ testid: one.getAttribute("data-testid"), className: one.className || null, scrollHeight: one.scrollHeight, clientHeight: one.clientHeight, overscroll: getComputedStyle(one).overscrollBehaviorY }));
        let pageScroll = 0;
        for (let at = thread.parentElement; at; at = at.parentElement) pageScroll += at.scrollTop;
        const inside = [...thread.querySelectorAll("*")].reduce((sum, one) => sum + one.scrollTop, 0);
        const log = thread.querySelector('[data-testid="chat-log"]');
        return { scrollers, pageScroll: Math.round(pageScroll), inside: Math.round(inside), thread: Math.round(thread.getBoundingClientRect().height), log: log ? { height: Math.round(log.getBoundingClientRect().height), scrollHeight: log.scrollHeight } : null, window: innerHeight };
      });
    // The middle of the thread under the pointer, with page above and below it to scroll to.
    await page.$eval(LONG, (thread) => thread.querySelectorAll('[data-testid="message"]')[15]?.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(400);
    const before = await measure();
    const middle = await page.$eval(LONG, (thread) => {
      const box = thread.querySelectorAll('[data-testid="message"]')[15].getBoundingClientRect();
      return { x: Math.round(box.left + 40), y: Math.round(box.top + box.height / 2) };
    });
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(600);
    const afterUp = await measure();
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(600);
    const afterDown = await measure();
    await shot(page, "thread-long-desk");
    report.checks.aRecordsThreadScrollsWithThePage = {
      allSaid,
      before,
      afterUp: { pageScroll: afterUp.pageScroll, inside: afterUp.inside },
      afterDown: { pageScroll: afterDown.pageScroll, inside: afterDown.inside },
      ok:
        allSaid &&
        before.scrollers.length === 0 &&
        before.log !== null &&
        before.log.height >= before.log.scrollHeight - 1 &&
        before.thread > before.window &&
        afterUp.pageScroll < before.pageScroll - 200 &&
        afterUp.inside === before.inside &&
        afterDown.pageScroll > afterUp.pageScroll + 200 &&
        afterDown.inside === before.inside,
    };
    await page.close();
  }

  /* ------------------- a resolved thread folds into one line at the foot of its room */
  reach("aResolvedThreadFoldsAtTheFoot");
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(`resolve: ${error.message}`));
    await page.goto(`${at("todo")}/~rooms/household?${DAY}&fresh=1&as=user-sam`, { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    const ROOM = '[data-testid="room-page"]';
    await page.waitForSelector(`${ROOM} [data-testid="composer-field"]`, { timeout: 30_000 });
    await write(page, ROOM, "Is the boiler fixed yet?");
    await said(page, "Is the boiler fixed yet?", ROOM);
    await write(page, ROOM, "Bins go out tonight.");
    await said(page, "Bins go out tonight.", ROOM);
    const boilerId = await page.$$eval(`${ROOM} [data-testid="thread"] > [data-testid="message"]`, (all) => all.find((one) => one.textContent?.includes("boiler"))?.getAttribute("data-message-id") ?? null);
    const MESSAGE = `${ROOM} [data-message-id="${boilerId}"]`;
    await fromMenu(page, MESSAGE, "message-resolve");
    const FOLD = `${ROOM} [data-testid="threads-resolved-toggle"]`;
    const folded = await page.waitForSelector(FOLD, { timeout: 10_000 }).then(() => true, () => false);
    await page.waitForTimeout(200);
    const afterResolve = await page.evaluate((id) => {
      const log = document.querySelector('[data-testid="room-page"] [data-testid="chat-log"]');
      const toggle = log?.querySelector('[data-testid="threads-resolved-toggle"]');
      const list = log?.querySelector(":scope > ol");
      return {
        says: toggle?.textContent?.trim() ?? null,
        expanded: toggle?.getAttribute("aria-expanded") ?? null,
        atTheFoot: list?.lastElementChild?.getAttribute("data-testid") ?? null,
        stillShown: [...(list?.querySelectorAll(':scope > [data-testid="thread"] > [data-testid="message"]') ?? [])].some((one) => one.getAttribute("data-message-id") === id),
        keyboardOn: document.activeElement?.getAttribute("data-testid") ?? null,
      };
    }, boilerId);
    // Opened in place from the keyboard: the keyboard is on the fold, and Enter opens it.
    await page.focus(FOLD);
    await page.keyboard.press("Enter");
    const opened = await page.waitForSelector(`${ROOM} [data-testid="threads-resolved-list"] [data-message-id="${boilerId}"]`, { timeout: 10_000 }).then(() => true, () => false);
    const inTheFold = await page.evaluate(() => ({
      expanded: document.querySelector('[data-testid="room-page"] [data-testid="threads-resolved-toggle"]')?.getAttribute("aria-expanded") ?? null,
      resolvedSays: document.querySelector('[data-testid="room-page"] [data-testid="threads-resolved-list"] [data-testid="thread-resolved-says"]')?.textContent ?? null,
    }));
    await shot(page, "resolved-desk");
    // Reopened from its menu in the fold, it stands among the open threads again and the fold is gone.
    await fromMenu(page, `${ROOM} [data-testid="threads-resolved-list"] [data-message-id="${boilerId}"]`, "message-reopen");
    const reopened = await page.waitForFunction((id) => document.querySelector('[data-testid="threads-resolved-toggle"]') === null && [...document.querySelectorAll('[data-testid="room-page"] [data-testid="chat-log"] > ol > [data-testid="thread"] > [data-testid="message"]')].some((one) => one.getAttribute("data-message-id") === id), boilerId, { timeout: 10_000 }).then(() => true, () => false);
    const afterReopen = await page.evaluate((id) => ({ body: document.activeElement === document.body, onTheMessage: document.activeElement?.getAttribute("data-message-id") === id }), boilerId);
    report.checks.aResolvedThreadFoldsAtTheFoot = {
      folded,
      afterResolve,
      opened,
      inTheFold,
      reopened,
      afterReopen,
      ok: folded && afterResolve.says === "1 resolved" && afterResolve.expanded === "false" && afterResolve.atTheFoot === "threads-resolved" && !afterResolve.stillShown && afterResolve.keyboardOn === "threads-resolved-toggle" && opened && inTheFold.expanded === "true" && /^Resolved by you/.test(inTheFold.resolvedSays ?? "") && reopened && !afterReopen.body && afterReopen.onTheMessage,
    };
    await page.close();
  }

  reach("withTalkOffNoTalkIsOffered");
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(`talk off: ${error.message}`));
    await page.addInitScript(SUPPORT);
    await page.goto(`${at("todo")}/tasks?${DAY}&fresh=1&chat=off&as=user-sam`, { waitUntil: "load", timeout: 90_000 });
    await ready(page);
    const page0 = await page.evaluate(() => ({ door: document.querySelectorAll('[data-testid="talk-open"]').length, badges: document.querySelectorAll('[data-testid="talk-badge"]').length, panel: document.querySelectorAll('[data-testid="talk-panel"]').length, light: document.querySelectorAll("[data-graview-talk-light]").length }));
    await toLevel(page, 2);
    const map = await page.evaluate(() => ({ door: document.querySelectorAll('[data-testid="talk-open"]').length, badges: document.querySelectorAll("[data-graview-talk]").length }));
    await page.click('[data-testid="app-menu-open"]');
    const support = await page.locator('[data-testid="app-menu"] [data-menu-part="host"] [data-testid="app-menu-host-foot"]').getByRole("button", { name: "Chat with support" }).first().waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false);
    await page.keyboard.press("Escape");
    report.checks.withTalkOffNoTalkIsOffered = { page: page0, map, support, ok: page0.door === 0 && page0.badges === 0 && page0.panel === 0 && page0.light === 0 && map.door === 0 && map.badges === 0 && support };
    await page.close();
  }

  /* ------------------------------------------ a seat without sight sees none of it */
  reach("aSeatWithoutSightSeesNone");
  gauntlet = await serving("gauntlet", portFor("gauntlet"), repoRoot);
  const KEEP = () => {
    const watch = (window.__graviewWatch ??= {});
    const handed = watch.store;
    watch.store = (store) => {
      handed?.(store);
      (window.__chatStores ??= []).push(store);
    };
  };
  // One browser's storage for both seats: the visitor opens what the chair's browser keeps.
  const shared = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const chair = await shared.newPage();
  chair.on("pageerror", (error) => errors.push(`chair: ${error.message}`));
  await chair.addInitScript(KEEP);
  await chair.goto(`${at("gauntlet")}/~rooms/program-team?as=u-4f1c9a&fresh=1`, { waitUntil: "load", timeout: 120_000 });
  await chair.waitForSelector('[data-testid="room-page"] [data-testid="composer-field"]', { timeout: 120_000 });
  await write(chair, '[data-testid="room-page"]', "Program locks on Friday.");
  const chairSaid = await said(chair, "Program locks on Friday.");
  // The staff a visitor cannot see, and what the chair said about them, kept in this browser for the visitor to open.
  const staff = await chair.evaluate(() => {
    const store = window.__chatStores.find((one) => one.schema.kinds.includes("message"));
    const member = store.graph.nodesOfKind("staff")[0];
    store.apply({ name: "post-message", args: { room: "staff-notes", about: member.id, body: "Covers the second room on Saturday." } }, { author: { kind: "human", id: "u-4f1c9a", roles: ["chair"] } });
    return { id: member.id, messages: store.graph.nodesOfKind("message").length };
  });
  await chair.waitForTimeout(1500);
  const visitor = await shared.newPage();
  visitor.on("pageerror", (error) => errors.push(`visitor: ${error.message}`));
  await visitor.addInitScript(KEEP);
  await visitor.goto(`${at("gauntlet")}/~rooms/program-team?as=u-anon-0&remember=1`, { waitUntil: "load", timeout: 120_000 });
  await visitor.waitForSelector('[data-testid="room-missing"], [data-testid="room-page"]', { timeout: 120_000 });
  const visitorRoom = await visitor.evaluate(() => ({ missing: document.querySelector('[data-testid="room-missing"]') !== null, said: document.body.textContent?.includes("Program locks on Friday") ?? false }));
  const visitorSees = await visitor.evaluate(() => {
    const store = window.__chatStores.find((one) => one.schema.kinds.includes("message"));
    const seen = store.seenBy({ kind: "human", id: "u-anon-0", roles: [] });
    return { messages: seen.graph.nodesOfKind("message").length, staff: seen.graph.nodesOfKind("staff").length, held: store.graph.nodesOfKind("message").length };
  });
  report.checks.aSeatWithoutSightSeesNone = {
    chairSaid,
    staff,
    visitorRoom,
    visitorSees,
    ok: chairSaid && staff.messages === 2 && visitorRoom.missing && !visitorRoom.said && visitorSees.held === 2 && visitorSees.messages === 0 && visitorSees.staff === 0,
  };
  await shared.close();

  /* --------------- an app with no people: its host's members, nobody, and the @ button (Graview HQ feature:f-at-offers-an-apps-members) */
  reach("anAtListsTheMembersAHostNames");
  membersHost = await serveMembersHost(repoRoot);
  const JOBS_FIELD = '[data-testid="room-page"] [data-testid="composer-field"]';
  const jobs = async (asked, { width = 1280, height = 800, touch = false, path = "/~rooms/everyone" } = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(`members ${path}: ${error.message}`));
    await page.goto(membersHost.url(path, asked), { waitUntil: "load", timeout: 90_000 });
    await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 60_000 });
    return page;
  };
  const offeredAtTheAt = async (page) => {
    await page.waitForSelector('[data-testid="mention-picker"]', { timeout: 10_000 }).catch(() => undefined);
    return page.$$eval('[data-testid="mention-option"]', (all) => all.map((one) => `${one.closest('[data-testid="mention-group"]')?.getAttribute("aria-label")}: ${one.firstElementChild?.textContent}`));
  };
  /* The list whole on the screen, the row's parts apart, and room left to write in. */
  const laidOut = (page, field) =>
    page.evaluate((selector) => {
      const box = (one) => one?.getBoundingClientRect();
      const area = document.querySelector(selector);
      const row = area.closest(".gv-box");
      const parts = [...row.querySelectorAll(":scope > button, :scope > textarea, :scope > span > button")].map(box).filter((one) => one.width > 0).sort((a, b) => a.left - b.left);
      const list = box(document.querySelector('[data-testid="mention-picker"]'));
      return {
        field: Math.round(box(area).width),
        button: { width: Math.round(box(row.querySelector('[data-testid="composer-mention"]')).width), height: Math.round(box(row.querySelector('[data-testid="composer-mention"]')).height) },
        apart: parts.every((one, at) => at === 0 || parts[at - 1].right <= one.left + 0.5),
        inside: parts[0].left >= 0 && parts.at(-1).right <= innerWidth,
        list: list ? list.left >= 0 && list.right <= innerWidth && list.top >= 0 && list.bottom <= innerHeight : null,
        sideways: document.documentElement.scrollWidth > innerWidth + 1,
      };
    }, field);
  {
    const page = await jobs({ people: "members" });
    await page.locator(JOBS_FIELD).click();
    await page.keyboard.type("@");
    const both = await offeredAtTheAt(page);
    await page.keyboard.type("no");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    const written = await page.locator(JOBS_FIELD).inputValue();
    await page.keyboard.type("the gate is fixed");
    await page.keyboard.press("Enter");
    await said(page, "the gate is fixed");
    // Away from the room, which would read it; then the member named sits down: what their bell says.
    await page.locator('[data-testid="app-bar"] a, nav a').filter({ hasText: /^Jobs$/ }).locator("visible=true").last().click();
    await page.waitForSelector('[data-testid="room-page"]', { state: "detached", timeout: 10_000 });
    await page.evaluate(() => window.__handle.setSeat(window.__seats.nora));
    let heard = [];
    for (let tries = 0; tries < 10 && !heard.some((one) => /mentioned you/.test(one)); tries++) {
      await page.waitForTimeout(500);
      heard = await notices(page);
    }
    await page.context().close();
    report.checks.anAtListsTheMembersAHostNames = { both, written, heard, ok: both.join() === "People: Sam,People: Nora Park" && written === "@Nora Park " && heard.some((one) => /Sam mentioned you in Everyone/.test(one)) };
  }

  reach("anAtWithNobodyToNameSaysSo");
  {
    const nobody = async (seat) => {
      const page = await jobs({ seat });
      await page.locator(JOBS_FIELD).click();
      await page.keyboard.type("@");
      const says = await page.locator('[data-testid="mention-nobody"]').textContent({ timeout: 10_000 });
      await shot(page, `mention-nobody-${seat}`);
      // Ordinary text goes on: nothing more is said, and Enter sends.
      await page.keyboard.type("5pm");
      const after = await page.locator('[data-testid="mention-picker"]').count();
      await page.keyboard.press("Enter");
      const sent = await said(page, "@5pm");
      await page.context().close();
      return { says, after, sent };
    };
    const member = await nobody("nora");
    const owner = await nobody("sam");
    report.checks.anAtWithNobodyToNameSaysSo = { member, owner, ok: member.says === "Nobody to name here yet." && /^Nobody to name here yet\. Give this app a list of its people or its agents/.test(owner.says) && [member, owner].every((one) => one.after === 0 && one.sent) };
  }

  reach("askingTheAiSaysNobodyNamedIsTold");
  {
    const page = await jobs({ people: "members", ai: "on" }, { path: "/jobs" });
    await openTalk(page);
    const field = page.locator('[data-testid="talk-field"]');
    const note = async () => ({ seen: await page.locator('[data-testid="mention-note"]').allTextContents(), heard: await page.locator('[data-testid="talk-composer"] [data-testid="mention-says"]').textContent() });
    await field.click();
    await page.keyboard.type("@");
    await offeredAtTheAt(page);
    const toPeople = await note();
    await page.locator('[data-testid="talk-way-ai"]').click();
    await offeredAtTheAt(page);
    const toAi = await note();
    // Back to people, named and sent from Talk: told there as from a room.
    await page.locator('[data-testid="talk-way-people"]').click();
    await page.keyboard.type("no");
    await page.keyboard.press("Enter");
    await page.keyboard.type("is the gate done?");
    await page.keyboard.press("Enter");
    const marked = await page.waitForSelector('[data-testid="talk-panel"] [data-testid="mention"]', { timeout: 10_000 }).then((one) => one.textContent(), () => null);
    await page.context().close();
    const words = "You are asking the AI, so nobody you name is told.";
    report.checks.askingTheAiSaysNobodyNamedIsTold = { toPeople, toAi, marked, ok: toPeople.seen.length === 0 && toPeople.heard === "" && toAi.seen.join() === words && toAi.heard === words && marked === "@Nora Park" };
  }

  reach("theAtButtonOpensTheListByMouseTouchAndKeyboard");
  {
    const WHO = "People: Sam,People: Nora Park,Agents: Desk";
    const ways = {};
    const pressed = async (way, where, field, press) => {
      const page = await jobs({ people: "team", ...(where.pictures ? { files: "on" } : {}) }, { ...where, touch: way === "touch" });
      if (where.talk) await openTalk(page);
      await page.waitForSelector(field, { timeout: 30_000 });
      const button = page.locator('[data-testid="composer-mention"]').first();
      // A host that takes pictures puts one more button in the row: there before the row is measured.
      if (where.pictures) await page.waitForSelector(".gv-attach", { timeout: 10_000 });
      const name = await button.getAttribute("aria-label");
      await press(page, button, field);
      const who = await offeredAtTheAt(page);
      const on = await page.evaluate((selector) => document.activeElement === document.querySelector(selector), field);
      const laid = await laidOut(page, field);
      if (way === "touch") await page.locator('[data-testid="mention-option"]').nth(1).tap();
      else if (way === "mouse") await page.locator('[data-testid="mention-option"]').nth(1).click();
      else {
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
      }
      await page.waitForTimeout(200);
      const written = await page.locator(field).inputValue();
      await page.context().close();
      const ok = name === "Mention somebody" && who.join() === WHO && on && written === "@Nora Park " && laid.apart && laid.inside && laid.list === true && !laid.sideways && laid.field >= 110;
      ways[`${way}${where.talk ? ", in Talk" : ""}${where.pictures ? ", beside a picture button" : ""} at ${where.width}`] = { name, who, on, laid, written, ok };
    };
    const TALK = '[data-testid="talk-field"]';
    const byKeyboard = async (page, button) => {
      await button.focus();
      await page.keyboard.press("Enter");
    };
    for (const width of [1280, 390, 320]) {
      const height = width === 1280 ? 800 : 700;
      const room = { width, height };
      const talk = { width, height, path: "/jobs", talk: true };
      if (width === 1280) {
        await pressed("mouse", room, JOBS_FIELD, (_page, button) => button.click());
        await pressed("keyboard", room, JOBS_FIELD, byKeyboard);
        await pressed("mouse", talk, TALK, (_page, button) => button.click());
        await pressed("keyboard", talk, TALK, byKeyboard);
      } else {
        await pressed("touch", room, JOBS_FIELD, (_page, button) => button.tap());
        await pressed("touch", talk, TALK, (_page, button) => button.tap());
        await pressed("touch", { ...room, pictures: true }, JOBS_FIELD, (_page, button) => button.tap());
        await pressed("touch", { ...talk, pictures: true }, TALK, (_page, button) => button.tap());
      }
    }
    report.checks.theAtButtonOpensTheListByMouseTouchAndKeyboard = { ways, ok: Object.values(ways).every((one) => one.ok) };
  }
  // Photographs, where asked for: the list and the line, a desk and a phone, light and dark, in a room and in Talk.
  if (SHOTS)
    for (const theme of ["light", "dark"])
      for (const width of [1280, 390, 320])
        for (const people of ["team", "none"])
          for (const talk of [false, true]) {
            const page = await jobs({ people, theme }, { width, height: 800, ...(talk ? { path: "/jobs" } : {}) });
            if (talk) await openTalk(page);
            await page.locator('[data-testid="composer-mention"]').first().click();
            await page.waitForTimeout(400);
            await shot(page, `at-${people}-${talk ? "talk" : "room"}-${width}-${theme}`);
            await page.context().close();
          }

  reach.done();
  report.pageErrors = errors;
  report.passed = Object.values(report.checks).every((check) => check.ok) && errors.length === 0;
} catch (error) {
  reach.done();
  if (!report.checks[reach.at()]) report.checks[reach.at()] = { ok: false, stopped: String(error) };
  report.stoppedAt = reach.at();
  report.error = String(error);
  report.pageErrors = errors;
  report.passed = false;
} finally {
  await browser?.close();
  todo?.stop();
  gauntlet?.stop();
  membersHost?.stop();
  stopServer();
  rmSync(DATA, { recursive: true, force: true });
}

writeFileSync(VERDICT, `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report.checks, null, 1)}\n\nwrote docs/rooms.json\n`);
process.exit(report.passed ? 0 : 1);
