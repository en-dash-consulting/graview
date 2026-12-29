#!/usr/bin/env node
/**
 * PAGES AND THE SCENE ARE ONE FACE, AND ONE CONTROL MOVES A LEVEL.
 *
 * Things' routed pages stand over the Scene's own city (`sceneUnderPages`),
 * and what Nick asked of it, looking at it, is held here by name, at a desk
 * and on a phone: no Scene/Pages switch and a person at the root sent to
 * the one face; one quiet control at the bottom left, Page · Nearby · City,
 * that says the level and goes to any; the same page moving through every
 * level, its lines exact every frame, never sheared, never overshooting;
 * the bar fixed and usable at every level; every view standing on its
 * district at the City, inside the window, clear of every district's
 * ground, buildings and name, every name readable; anything chosen at the
 * City landing at Nearby and staying, Back included; the ground letting go
 * of a choice and the camera free at the City; every view that shows
 * records drawing their lines; the history rising and sinking with the
 * scrub, the same element throughout; and a duplicate view found by
 * `graview check`, its edit removing it. And on a rich app — Deep Time at
 * its size, eleven kinds, 294 records, ten worker views — the City and
 * Nearby read clean: nothing said stands on anything else said, every
 * district names its kind, no word is cut off or wraps, the legend is
 * closed until its button opens it, and each view's board is that view.
 * There, too, a record opened in the city by a press or a link is lit where
 * it stands with its district in its order and nothing faded but what a
 * fresh load fades; a board's post crosses no name and runs under any board
 * it has to cross; a district's "⚠ n" opens that kind's problems alone; and
 * the page is drawn once, its elements, keyboard and typed word kept as the
 * one face arrives. And a pan let go of, at Nearby and the City, moves
 * nothing: every board and name stays where the last frame drew it; a zoom
 * let go of goes on from there, never back to where it began. And at
 * Nearby the home draws its city at a size its plots and boards are read
 * at — on Deep Time and on the Harbor, a fixture of the same shape on a
 * shallower map — every name in sight by its own
 * district's ground and every view's board on its own district. And during
 * a pinch that pans, a finger on a board or not, and a pan straight after a
 * zoom, every board and name stays fastened to its district frame by frame.
 *
 * Frame strips (desk and phone, light and dark), and the rich app's City
 * and Nearby at 1280 and 390 wide (`rich-*.png`), are written to
 * docs/one-face/ for a person to look at.
 *
 *   node scripts/verify-one-face.mjs [--engine=chromium|webkit]   (Chromium by default)
 *
 * Writes docs/one-face.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, devices } from "playwright";
import { launchEngine } from "./lib/engine.mjs";
import { chooseSteps, partPath } from "./lib/parts.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { serving } from "./lib/serve.mjs";
import { serveRich } from "./lib/one-face-rich-host.mjs";
import { settled } from "./lib/settled.mjs";
import { document as deepTime, seed as deepTimeSeed } from "./fixtures/one-face-rich/deep-time.mjs";
import { takeKeyboardOff } from "./lib/leave.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const engines = asked ? [asked] : ["chromium"];
/** Some claims alone, by the name of what they hold (`--only=nearbyZoom,panelWidth,rich`): for working on them; the chain runs them all. */
const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice("--only=".length).split(",");
const DESK = { width: 1440, height: 900 };
const PHONE = "Pixel 7";
const DAY = "today=2026-09-01";
const STRIPS = resolve(repoRoot, "docs/one-face");

const report = { at: new Date().toISOString(), engines, app: "apps/todo", checks: {} };
const errors = [];
const seen = { titleSplits: [], switch: [], button: [], node: [], lines: [], views: [], chosen: [], shear: [], duplicate: [], risen: [], sunk: [], scrubbed: [], takenBack: [], stand: [], cover: [], inside: [], names: [], ground: [], free: [], overshoot: [], bar: [], viewLines: [], resize: [], resizeLines: [], resizeKept: [], pinch: [], standsOut: [], noCityWords: [], connected: [], chosenRecord: [], crossing: [], offSight: [], pointsOut: [], shortcuts: [], keysTurnOff: [], zoomKeys: [], inField: [], shortcutsRun: [], folds: [], dragged: [], keptChoice: [], sliderRun: [], small: [], legend: [], richClear: [], richNamed: [], richWords: [], richLegend: [], richViews: [], richRecords: [], richNearbyViews: [], richPhoneLines: [], richNamesBeside: [], richHomeScale: [], richControls: [], richOwnDistrict: [], richLegible: [], richHomeNearby: [], richOneLevel: [], richSmooth: [], richFocusSeen: [], richProblems: [], richHand: [], richHomeViews: [], richPanelCrossings: [], richBoardsUnder: [], richHomeClear: [], richProblemsOfKind: [], richPosts: [], richPostsUnder: [], recordInPlace: [], oneRuleFades: [], noWordsAfterPress: [], drawnOnce: [], menuAcrossArrival: [], nearbyZoom: [], nearbyPan: [], nearbyBack: [], panelPinch: [], phoneCity: [], panelWidth: [], panelSpacing: [], viewInPanel: [], panStill: [], homeReadSize: [], homeReadBeside: [], pinchPan: [], nearbyReach: [] };

/* ------------------------------------------------------------------ */
/* In the page                                                         */
/* ------------------------------------------------------------------ */

const ready = async (page) => {
  await page.waitForSelector("[data-graview-one-place]", { timeout: 60_000 });
  await settled(page, { most: 600 });
  await still(page);
};
/**
 * Wait until nothing the face places is moving: every board, every
 * district's name, the page's box and the camera's zoom drawn the same for
 * `quiet` milliseconds of frames running. The face reaches a level, then
 * lays the city out again at the zoom it arrived at and carries each board
 * and name there over a moment (`SETTLE_MS`, one-place-city.tsx). On a CPU
 * four times slower that layout is a long task after the move, and the
 * carry ran past the fixed wait this harness gave it: measured locally at
 * 390×844, the boards were still on their way 810 ms after the City was
 * reached, against 960 ms given, and on GitHub's runner later still, where
 * what was read was a frame part way there — boards on each other and a
 * district or more from their own (aRichAppsCityAndNearbyHaveNothingStandingOnAnythingElse,
 * everyKindsBoardStandsOnItsOwnDistrictEvenWhereThePageCoversOne,
 * noBoardsPostCrossesADistrictsName). A picture read at rest is read once
 * it rests. Gives up after `timeout` and says so (false), so a face that
 * never rests is judged by what it drew then — and named: every wait is
 * kept (`rests`), and one that ran out is `theFaceComesToRestAfterEveryMove`'s
 * failure. Quiet is frames that ran: each gap between two frames counts
 * for no more than 50 ms of it, so a long task (the layout itself) is not
 * taken for rest and the frame after it, where a carry begins drawing the
 * old places, is still watched; a page whose every frame is long still
 * comes to rest, over more frames. A wait cut short by the page going
 * (`gone`) is kept and said, not counted as a rest.
 */
const rests = [];
async function still(page, { quiet = 300, timeout = 12_000 } = {}) {
  const result = await page.evaluate(
    ([quiet, timeout]) =>
      new Promise((done) => {
        const began = performance.now();
        let last = "";
        let calm = 0;
        let frames = 0;
        // Every frame the wait saw, so a rest says the pace it was drawn at (`ms` over `drawn`).
        let drawn = 0;
        let before = began;
        const box = (el) => {
          const r = el.getBoundingClientRect();
          return `${Math.round(r.left * 2)},${Math.round(r.top * 2)},${Math.round(r.width * 2)},${Math.round(r.height * 2)}`;
        };
        const tick = () => {
          const now = performance.now();
          const city = document.querySelector('[data-testid="one-place-city"]');
          const sheet = document.querySelector("[data-graview-one-place]");
          const parts = [city?.getAttribute("data-graview-camera-zoom") ?? "", city?.getAttribute("data-graview-altitude-now") ?? "", sheet ? box(sheet) : ""];
          for (const el of document.querySelectorAll("[data-graview-board], [data-graview-district-tag]")) parts.push(`${el.getAttribute("data-graview-board") ?? el.getAttribute("data-graview-district-tag")}:${box(el)}:${el.style.opacity}:${el.style.visibility}`);
          const said = parts.join("|");
          const gap = now - before;
          before = now;
          if (said !== last) {
            last = said;
            calm = 0;
            frames = 0;
          } else {
            frames++;
            calm += Math.min(gap, 50);
          }
          drawn++;
          if (frames >= 3 && calm >= quiet) return done({ ok: true, ms: Math.round(now - began), drawn });
          if (now - began > timeout) return done({ ok: false, ms: Math.round(now - began), drawn });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    [quiet, timeout],
  ).catch((error) => ({ ok: false, ms: 0, gone: String(error?.message ?? error).split("\n")[0] }));
  rests.push({ at: new URL(page.url()).pathname, ...result });
  return result.ok;
}
/** Until the page has drawn `count` frames and `ms` have gone by, whichever is later: a wait for something seen over frames, on a machine whose frames are slow. */
const framesPass = (page, count, ms) =>
  page.evaluate(
    ([count, ms]) =>
      new Promise((done) => {
        const began = performance.now();
        let drawn = 0;
        const tick = () => (++drawn >= count && performance.now() - began >= ms ? done(drawn) : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
        // A page that draws no frames at all (put away, its renderer gone) ends the wait by the clock: never a harness held for good.
        setTimeout(() => done(drawn), ms + 30_000);
      }),
    [count, ms],
  );
const levelOf = (page) => page.evaluate(() => Number(document.querySelector("[data-graview-one-place]")?.getAttribute("data-graview-one-place")));
/**
 * Wait until the face rests at a level: the sheet says it and nothing is moving.
 *
 * BY FRAMES AS WELL AS BY THE CLOCK. A move is clocked by the frames it is
 * drawn in, not the wall: a gap past 34 ms between two frames is taken out
 * of its clock (`A STALL IS NOT A LEAP`, one-place-city.tsx), so where every
 * frame is longer than that a move takes its 34 frames however long each
 * is. On the GPU leg —
 * WebGPU on SwiftShader, on a two-core runner — a desk's frame took long
 * enough that a level move ran past the 8 s this gave it, and every claim
 * after the wait read as a failure of its own (run 44868606084: 24 claims,
 * 14 of them this timeout at 1440×900, where the same claims held at the
 * phone's size on the same run). So the wait ends at `timeout` only once
 * the page has also drawn `frames` frames in it (240: four seconds of a
 * quick machine's, half the 8 s); and never past `ceiling`, so a face that never
 * arrives still fails. On a machine at 60 frames a second it is the wait it
 * was. Every wait is kept (`arrivals`), with its frames, for the pace.
 */
const arrivals = [];
async function restAt(page, level, timeout = 8_000, { frames = 240, ceiling = 60_000 } = {}) {
  // A page drawn anew under the wait (a navigation) ends the page's own promise: waited for again in the page that replaced it, as waitForFunction would.
  let arrived;
  for (let tries = 0; tries < 3 && (!arrived || arrived.gone); tries++) arrived = await inThePage();
  arrivals.push({ at: new URL(page.url()).pathname, level, ...arrived });
  if (!arrived.ok) throw new Error(`the face did not come to level ${level} in ${arrived.ms} ms and ${arrived.drawn} frames${arrived.gone ? ` (${arrived.gone})` : ""}`);
  // And until what it places there has come to rest (`still`): the layout the level is read again in follows the move.
  await still(page);

  function inThePage() {
    return page
    .evaluate(
      ([want, timeout, least, ceiling]) =>
        new Promise((done) => {
          const began = performance.now();
          let drawn = 0;
          const there = () => {
            const sheet = document.querySelector("[data-graview-one-place]");
            const city = document.querySelector('[data-testid="one-place-city"]');
            const now = Number(city?.getAttribute("data-graview-altitude-now") ?? (want === 0 ? 0 : -1));
            return Number(sheet?.getAttribute("data-graview-one-place")) === want && Math.abs(now - want) < 0.002;
          };
          const tick = () => {
            const spent = performance.now() - began;
            if (there()) return done({ ok: true, ms: Math.round(spent), drawn });
            if ((spent > timeout && drawn >= least) || spent > ceiling) return done({ ok: false, ms: Math.round(spent), drawn });
            drawn++;
            requestAnimationFrame(tick);
          };
          tick();
          // And the ceiling by the clock alone, should the page draw no frame to read it in.
          setTimeout(() => done({ ok: there(), ms: Math.round(performance.now() - began), drawn }), ceiling + 1_000);
        }),
      [level, timeout, frames, ceiling],
    )
    .catch((error) => ({ ok: false, ms: 0, drawn: 0, gone: String(error?.message ?? error).split("\n")[0] }));
  }
}

/**
 * THE RECORDER: from now, every animation frame, what that frame drew —
 * the page's element and its box and transform, each line's two ends with
 * the building and the page edge it should meet, and each board's box and
 * its face's transform. Registered after the face's own frame, so it reads
 * what the face wrote in the same frame. Each frame keeps both the time it
 * was read (`t`) and the time the frame is for (`frameAt`, which the face
 * moves by).
 */
function startRecording(page) {
  return page.evaluate(() => {
    const sheet = document.querySelector("[data-graview-one-place]");
    if (sheet && sheet.__oneFace === undefined) sheet.__oneFace = Math.random();
    const token = sheet?.__oneFace;
    const frames = [];
    window.__oneFaceFrames = frames;
    window.__oneFaceStop = false;
    const matrixOf = (el) => {
      const t = getComputedStyle(el).transform;
      if (!t || t === "none") return [1, 0, 0, 1, 0, 0];
      const m = new DOMMatrixReadOnly(t);
      return [m.a, m.b, m.c, m.d, m.e, m.f];
    };
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    };
    const tick = (frameAt) => {
      if (window.__oneFaceStop) return;
      requestAnimationFrame(tick);
      const now = document.querySelector("[data-graview-one-place]");
      if (!now) return;
      const city = document.querySelector('[data-testid="one-place-city"]');
      const lines = [...document.querySelectorAll("[data-graview-line]")]
        .filter((g) => getComputedStyle(g.ownerSVGElement ?? g).opacity !== "0")
        .map((g) => {
          const [fx, fy] = (g.getAttribute("data-graview-line-from") ?? "0,0").split(",").map(Number);
          const [tx, ty] = (g.getAttribute("data-graview-line-to") ?? "0,0").split(",").map(Number);
          const [bx, by] = (g.getAttribute("data-graview-line-bend") ?? "0,0").split(",").map(Number);
          const key = g.getAttribute("data-graview-line");
          const on = g.getAttribute("data-graview-line-on");
          const under = g.hasAttribute("data-graview-line-under");
          const building = on === "building" ? document.querySelector(`[data-graview-building="${CSS.escape(key)}"]`) : null;
          return { key, on, under, from: { x: fx, y: fy }, to: { x: tx, y: ty }, bend: { x: bx, y: by }, building: building ? rect(building) : null, opacity: Number(getComputedStyle(g.ownerSVGElement).opacity) };
        });
      const boards = [...document.querySelectorAll("[data-graview-board]")].map((b) => ({ key: b.getAttribute("data-graview-board"), path: b.getAttribute("data-graview-board-path"), box: rect(b), opacity: Number(b.style.opacity || 0), face: b.firstElementChild ? matrixOf(b.firstElementChild) : null, own: b.hasAttribute("aria-current") }));
      // Each district's name as this face draws it, and how much of it is seen.
      const names = [...document.querySelectorAll("[data-graview-district-tag]")].map((t) => ({ key: t.getAttribute("data-graview-district-tag"), box: rect(t), opacity: t.style.visibility === "hidden" ? 0 : Number(t.style.opacity || 1) * Number(getComputedStyle(t.parentElement).opacity) }));
      // Read while it is in the window's flow, the page is the window: the box it fills.
      const inFlow = getComputedStyle(now).display === "contents";
      const bar = document.querySelector('[data-testid="one-place-bar"]')?.getBoundingClientRect();
      // The control and the legend over it, and the timeline beside them: all of what stands at the foot.
      const dock = [document.querySelector("[data-graview-one-face-dock]"), document.querySelector("[data-graview-past-slot] > *")].filter(Boolean).map((el) => el.getBoundingClientRect());
      const control = dock.length ? dock.reduce((a, b) => new DOMRect(Math.min(a.left, b.left), Math.min(a.top, b.top), Math.max(a.right, b.right) - Math.min(a.left, b.left), Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top))) : null;
      frames.push({
        names,
        bar: bar ? { x: bar.left, y: bar.top, width: bar.width, height: bar.height } : null,
        control: control ? { x: control.left, y: control.top, width: control.width, height: control.height } : null,
        t: performance.now(),
        frameAt,
        same: now.__oneFace === token,
        level: Number(now.getAttribute("data-graview-one-place")),
        altitude: Number(city?.getAttribute("data-graview-altitude-now") ?? 0),
        box: inFlow ? { x: 0, y: 0, width: innerWidth, height: innerHeight } : rect(now),
        matrix: inFlow ? [1, 0, 0, 1, 0, 0] : matrixOf(now),
        lines,
        boards,
        url: location.pathname,
        // What the page is standing on: the page it shows, once the new address has drawn.
        standing: now.getAttribute("data-graview-standing-on"),
      });
    };
    requestAnimationFrame(tick);
  });
}
const stopRecording = (page) =>
  page.evaluate(() => {
    window.__oneFaceStop = true;
    return window.__oneFaceFrames ?? [];
  });

/*
 * No frame of the page's box moves more than this share of the whole way it
 * went — further than the move itself went in that frame. The box goes
 * between levels with the camera, and the altitude each frame was drawn at
 * says how far the move got: a step of the box counts when it is more than
 * twice the share of the move's way that frame took (the callers hold the
 * worst such step to a quarter). A runner draws a move in half a laptop's
 * frames (no GPU), and holds a long frame where the move takes a long step
 * with it: every eased step of the box was then twice the share, the
 * steepest 0.23-0.30 of the way against 0.25 — each one no more than the
 * altitude took. A box that leaps while the move barely moves, or moves
 * at all while it stands still, is a jump at any frame rate. And two jumps
 * a move could hide: one cut over in two frames, by `steepest`, the
 * largest share any step took, held under a half; and a box drawn for one
 * frame somewhere else and back, by `flash`, a step of more than a tenth
 * of the way (and 8 pixels) undone at once by at least half as much the
 * other way. The move itself is held too, or a cut would license the
 * box's: no frame takes the altitude more than a quarter of a level
 * (`altitudeLeap`) — an eased frame on a runner takes about a tenth, and
 * the face takes a stalled frame's time out of the move.
 */
function jumps(frames) {
  const travel = (key) => Math.max(...frames.map((f) => f.box[key])) - Math.min(...frames.map((f) => f.box[key]));
  const altitudes = frames.map((f) => f.altitude ?? 0);
  const climb = Math.max(...altitudes) - Math.min(...altitudes);
  let worst = 0;
  let at = -1;
  let steepest = 0;
  let flash = null;
  let altitudeLeap = null;
  for (let i = 1; i < altitudes.length; i++) if (altitudeLeap === null && Math.abs(altitudes[i] - altitudes[i - 1]) > 0.25) altitudeLeap = { at: i, from: altitudes[i - 1], to: altitudes[i] };
  // A side the box hardly travels along (its left edge, as it grows from a board to a page 700 pixels wide, moves 50) is measured against an eighth of its longest travel: 14 pixels there were a quarter of that side's way and a fiftieth of the box's.
  const longest = Math.max(...["x", "y", "width", "height"].map(travel));
  for (const key of ["x", "y", "width", "height"]) {
    if (travel(key) < 4) continue;
    const whole = Math.max(travel(key), longest / 8);
    for (let i = 1; i < frames.length; i++) {
      const out = frames[i].box[key] - frames[i - 1].box[key];
      const step = Math.abs(out) / whole;
      steepest = Math.max(steepest, step);
      const back = i + 1 < frames.length ? frames[i + 1].box[key] - frames[i].box[key] : 0;
      if (flash === null && step > 0.1 && Math.abs(out) > 8 && Math.sign(back) === -Math.sign(out) && Math.abs(back) >= Math.abs(out) / 2) flash = { key, at: i, out: Math.round(out), back: Math.round(back) };
      // How far the move went in this frame, as a share of all it went.
      const moved = climb > 0.001 ? Math.abs(altitudes[i] - altitudes[i - 1]) / climb : 0;
      if (step <= moved * 2) continue;
      if (step > worst) {
        worst = step;
        at = i;
      }
    }
  }
  return { worst: Number(worst.toFixed(3)), at, steepest: Number(steepest.toFixed(3)), flash, altitudeLeap };
}

/** Whether a transform moves and scales alike in both directions, and nothing else. */
const shearless = (m) => Math.abs(m[1]) < 1e-6 && Math.abs(m[2]) < 1e-6 && Math.abs(m[0] - m[3]) < 1e-6;

/** Every line in every frame: its building end on the building as painted, its page end on the page's edge. */
function lineMisses(frames, phone) {
  let worst = 0;
  let counted = 0;
  const examples = [];
  // The worst building end as it was drawn: which frame, the line's end and the building's box, read when a line misses.
  let worstAt = null;
  let worstBuilding = 0;
  for (const [index, frame] of frames.entries()) {
    for (const line of frame.lines) {
      if (line.opacity < 0.05) continue;
      if (line.building && !line.under) {
        const mid = { x: line.building.x + line.building.width / 2, y: line.building.y + line.building.height / 2 };
        const miss = Math.hypot(mid.x - line.to.x, mid.y - line.to.y);
        counted++;
        if (miss > worst) worst = miss;
        if (miss > worstBuilding) {
          worstBuilding = miss;
          worstAt = { key: line.key, frame: index, of: frames.length, ms: Math.round(frame.t - frames[0].t), to: [line.to.x, line.to.y].map(Math.round), building: [line.building.x, line.building.y, line.building.width, line.building.height].map(Math.round), opacity: line.opacity };
        }
        if (miss > 2 && examples.length < 4) examples.push({ key: line.key, end: "building", miss: Number(miss.toFixed(2)), altitude: frame.altitude });
      }
      // The page end: on the page's edge facing the city, as the page's box is in this frame.
      const edge = phone ? Math.abs(line.from.y - frame.box.y) : Math.abs(line.from.x - frame.box.x);
      counted++;
      if (edge > worst) worst = edge;
      if (edge > 2 && examples.length < 4) examples.push({ key: line.key, end: "page", miss: Number(edge.toFixed(2)), altitude: frame.altitude });
    }
  }
  return { worst: Number(worst.toFixed(2)), counted, examples, ...(worstBuilding > 2 ? { worstBuildingEnd: worstAt } : {}) };
}


/** Every point of every line, sampled along its curve in every frame: none inside the page, the bar or the control. */
function linesInside(frames) {
  const inside = (p, b, pad = 1) => b && p.x > b.x + pad && p.x < b.x + b.width - pad && p.y > b.y + pad && p.y < b.y + b.height - pad;
  let crossed = 0;
  let counted = 0;
  const examples = [];
  for (const frame of frames) {
    if (frame.altitude < 0.6 || frame.altitude > 1.4) continue;
    for (const line of frame.lines) {
      if (line.opacity < 0.05 || !line.bend) continue;
      counted++;
      for (let i = 1; i < 20; i++) {
        const t = i / 20;
        const p = { x: (1 - t) ** 2 * line.from.x + 2 * (1 - t) * t * line.bend.x + t * t * line.to.x, y: (1 - t) ** 2 * line.from.y + 2 * (1 - t) * t * line.bend.y + t * t * line.to.y };
        if (inside(p, frame.box) || inside(p, frame.bar) || inside(p, frame.control)) {
          crossed++;
          if (examples.length < 4) examples.push({ key: line.key, altitude: frame.altitude, at: p });
          break;
        }
      }
    }
  }
  return { counted, crossed, examples };
}

const press = async (page, selector) => {
  await page.locator(selector).first().click();
};

/* ------------------------------------------------------------------ */
/* What each claim drives                                             */
/* ------------------------------------------------------------------ */

async function noSwitch(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await page.locator('[data-testid="app-menu-open"]').first().click();
  const opened = await page.waitForSelector('[data-testid="app-menu"]:not([hidden])', { timeout: 5_000 }).then(() => true, () => false);
  await page.waitForTimeout(400);
  const menu = await page.evaluate(() => ({
    faces: document.querySelectorAll('[data-testid="app-faces"], [data-testid^="app-face-"]').length,
    sceneLink: [...document.querySelectorAll("a")].filter((a) => /in the scene/i.test(a.textContent ?? "") && a.offsetParent !== null).length,
    // No altitude control on the bar: the one at the foot is the way up.
    barUp: document.querySelectorAll('[data-testid="one-place-bar"] [data-testid*="altitude"], [data-testid="one-place-bar"] [data-testid="up"]').length,
  }));
  await page.keyboard.press("Escape");
  return { where, opened, ...menu, ok: opened && menu.faces === 0 && menu.sceneLink === 0 && menu.barUp === 0 };
}

async function rootIsTheOneFace(browser, where) {
  const context = await browser.newContext({ viewport: DESK });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${where.device} root: ${error.message}`));
  // The app's root is the one face, for a person and a driven browser alike: its home, at Page, with no Scene's own face anywhere.
  await page.goto(`${at("todo")}/?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await restAt(page, 0, 15_000).catch(() => {});
  const landed = { url: new URL(page.url()).pathname, level: await levelOf(page), shell: await page.locator(".graview-shell, [data-testid=\"lines-key\"]").count() };
  await context.close();
  return { where, ...landed, ok: landed.url === "/" && landed.level === 0 && landed.shell === 0 };
}

async function theButton(page, where, phone) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const read = () =>
    page.evaluate(() => {
      const box = document.querySelector('[data-testid="altitude"]');
      const group = box?.querySelector('[role="group"]');
      const stops = [0, 1, 2].map((n) => {
        const b = document.querySelector(`[data-testid="altitude-stop-${n}"]`);
        const r = b?.getBoundingClientRect();
        // The stop's own word, read without the keycap that stands over it while the legend is open (the legend says the keys).
        const cap = b?.querySelector("kbd");
        const words = b ? [...b.childNodes].filter((node) => node !== cap).map((node) => node.textContent).join("").trim() : null;
        return b ? { w: r.width, h: r.height, name: b.getAttribute("aria-label"), words, keycap: cap ? cap.textContent.trim() : null, pressed: b.getAttribute("aria-pressed") === "true" } : null;
      });
      const sheet = document.querySelector("[data-graview-one-place]").getBoundingClientRect();
      const r = group?.getBoundingClientRect();
      return {
        at: r ? { left: r.left, bottom: innerHeight - r.bottom, top: r.top, height: r.height } : null,
        stops,
        said: group?.getAttribute("aria-label") ?? null,
        key: Boolean(document.querySelector('[data-testid="altitude-key"]')),
        sheetTop: sheet.top,
        controlBottom: r?.bottom ?? null,
      };
    });
  const levels = [];
  levels.push({ level: 0, ...(await read()) });
  /*
   * The control covers none of the page: scrolled to its foot, no part a
   * person reads or presses (a leaf with words, a control, a picture) is
   * under the control — and the page keeps no empty band for it where
   * nothing would be under it (Nick, 2026-11-12: "extra space in the footer").
   */
  const foot = await page.evaluate(async () => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((done) => setTimeout(done, 300));
    const room = document.querySelector("[data-graview-altitude-room]");
    const parts = [document.querySelector("[data-graview-one-face-dock]"), document.querySelector("[data-graview-past-slot] > *")].filter(Boolean).map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const sheet = document.querySelector("[data-graview-one-place]");
    const covered = [...sheet.querySelectorAll("*")]
      .filter((el) => !room?.contains(el) && (el.matches("a[href], button, input, select, textarea, img, svg, video, canvas, [role=button], [role=link]") || (el.childElementCount === 0 && (el.textContent ?? "").trim().length > 0)))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && parts.some((p) => r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom);
      })
      .map((el) => `${el.tagName.toLowerCase()} “${(el.textContent ?? "").trim().slice(0, 30)}”`);
    const roomHeight = room ? room.getBoundingClientRect().height : null;
    /*
     * And no empty band: with the room taken away, the page scrolled to its
     * end again, something must stand under the control for there to be any
     * room at all — and never more room than the control's own height and air.
     */
    let neededWithout = null;
    if (room && roomHeight > 0) {
      const was = room.style.height;
      room.style.height = "0px";
      window.scrollTo(0, document.documentElement.scrollHeight);
      neededWithout = [...sheet.querySelectorAll("*")].some((el) => {
        if (room.contains(el) || !(el.matches("a[href], button, input, select, textarea, img, svg, video, canvas, [role=button], [role=link]") || (el.childElementCount === 0 && (el.textContent ?? "").trim().length > 0))) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && parts.some((p) => r.right > p.left - 8 && r.left < p.right + 8 && r.bottom > p.top - 8 && r.top < p.bottom);
      });
      room.style.height = was;
    }
    const most = Math.max(0, ...parts.map((p) => p.height)) + 40;
    return { room: Boolean(room), roomHeight, neededWithout, most, covered };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.keyboard.press("Alt+ArrowUp");
  await restAt(page, 1);
  levels.push({ level: 1, ...(await read()) });
  await page.keyboard.press("Alt+ArrowUp");
  await restAt(page, 2);
  levels.push({ level: 2, ...(await read()) });
  await page.keyboard.press("Alt+ArrowDown");
  await restAt(page, 1);
  await page.keyboard.press("Escape");
  await restAt(page, 0);
  // Named stops a person reads, the one here lit; a thumb's size on a phone, the bar's own size at a desk.
  const sized = (l) => l.stops.every((stop) => stop && Boolean(stop.name) && (phone ? stop.h >= 44 && stop.w >= 44 : stop.h <= 30));
  const lit = (l) => l.stops.map((stop) => stop?.pressed).join() === [0, 1, 2].map((n) => n === l.level).join();
  const words = (l) => l.stops.map((stop) => stop?.words).join("·") === "Page·Nearby·Map";
  // A keycap, where one stands over a stop, names that stop's own key.
  const caps = (l) => l.stops.every((stop, n) => stop?.keycap === null || stop?.keycap === String(n + 1));
  // At the bottom left — a phone's rides above the sheet at Nearby.
  const corner = (l) => l.at && l.at.left <= 24 && (l.at.bottom <= 24 || (phone && l.level === 1));
  const ok =
    levels.every((l) => corner(l) && sized(l) && lit(l) && words(l) && caps(l)) &&
    levels.every((l) => l.key) &&
    /1 of 3/.test(levels[0].said ?? "") && /3 of 3/.test(levels[2].said ?? "") &&
    foot.room && foot.covered.length === 0 && (foot.roomHeight === 0 || (foot.neededWithout === true && foot.roomHeight <= foot.most)) &&
    // A phone's sheet: the control rides above it, never over it.
    (!phone || (levels[1].controlBottom !== null && levels[1].controlBottom <= levels[1].sheetTop + 1)) &&
    (await levelOf(page)) === 0;
  return { where, levels, foot, ok };
}

async function sameNode(page, where, phone) {
  // A phone's sheet shows the top of a record's page, where no part names another record: its list's rows do.
  await page.goto(`${at("todo")}${phone ? "/tasks" : "/tasks/t-deposit"}?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await startRecording(page);
  for (const [button, level] of [["rise", 1], ["rise", 2], ["descend", 1], ["descend", 0]]) {
    await press(page, `[data-graview-${button}]`);
    await restAt(page, level);
  }
  const frames = await stopRecording(page);
  const moving = frames.filter((f, i) => i > 0 && JSON.stringify(f.box) !== JSON.stringify(frames[i - 1].box));
  const jump = jumps(frames);
  seen.lines.push({ where, ...lineMisses(frames, phone), ok: lineMisses(frames, phone).counted > 0 && lineMisses(frames, phone).worst <= 2 });
  const crossing = linesInside(frames);
  seen.crossing.push({ where, path: phone ? "/tasks" : "/tasks/t-deposit", ...crossing, ok: crossing.counted > 0 && crossing.crossed === 0 });
  const shear = frames.filter((f) => !shearless(f.matrix) || f.boards.some((b) => b.face && !shearless(b.face)));
  seen.shear.push({ where, frames: frames.length, sheared: shear.length, first: shear[0] ? { altitude: shear[0].altitude, matrix: shear[0].matrix } : null, reachedTheCity: frames.some((f) => f.altitude > 1.99), ok: shear.length === 0 && frames.some((f) => f.altitude > 1.99) });
  return { where, frames: frames.length, moved: moving.length, same: frames.every((f) => f.same), jump, ok: frames.length > 30 && frames.every((f) => f.same) && jump.worst <= 0.25 && jump.steepest < 0.5 && jump.flash === null && jump.altitudeLeap === null && moving.length > 20 };
}

/** Up to the city from a page, by the control. */
async function toCity(page, path) {
  await page.goto(`${at("todo")}${path}${path.includes("?") ? "&" : "?"}${DAY}`, { waitUntil: "load" });
  await ready(page);
  await press(page, '[data-testid="altitude-stop-2"]');
  await restAt(page, 2);
}

/*
 * THE VIEWS AT THE CITY: every place the bar offers stands; each view of
 * one kind stands by its district; none stands on a district's ground,
 * buildings or name, or on another view; all inside the window below the
 * bar and above the control; every kind's name in sight and readable.
 */
async function views(page, where) {
  await page.goto(`${at("todo")}/?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const offered = await page.evaluate(() => ["/", ...new Set([...document.querySelectorAll('nav[aria-label="The app’s places"] a[href], [data-testid="app-places"] a[href]')].map((a) => new URL(a.href, location.href).pathname).filter((path) => !path.startsWith("/scene")))]);
  await press(page, '[data-testid="altitude-stop-2"]');
  await restAt(page, 2);
  const seenNow = await page.evaluate(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    };
    const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
    const city = document.querySelector('[data-testid="one-place-city"]');
    // Each view, and where its post meets the ground: what it stands on.
    // A phone's City pans: a view placed where the bar or the control stands over it is put away until the City is panned to it, and stands all the same.
    const signs = [...document.querySelectorAll("[data-graview-board]")].filter((b) => !b.getAttribute("data-graview-board").startsWith("record:")).map((b) => ({ key: b.getAttribute("data-graview-board"), path: b.getAttribute("data-graview-board-path").split("?")[0], label: b.getAttribute("title"), box: rect(b), stem: (parseFloat(b.style.getPropertyValue("--graview-sign-post")) || 0), shown: Number(b.style.opacity) > 0.9 || (innerWidth <= 600 && b.hasAttribute("data-graview-under")) }));
    const tiles = [...city.querySelectorAll("[data-graview-plot] .graview-plot-tile")].map((tile) => ({ kind: tile.closest("[data-graview-plot]").getAttribute("data-graview-plot"), box: rect(tile) }));
    const buildings = [...city.querySelectorAll("[data-graview-building]")].map(rect);
    // Each district's name as this face says it (the Scene's own stand down under it): what stands on it is what a board's box meets.
    const boardBoxes = [...document.querySelectorAll("[data-graview-board]")].filter((b) => Number(b.style.opacity || 0) > 0.5).map((b) => ({ title: b.getAttribute("title"), box: rect(b) }));
    const names = [...document.querySelectorAll("[data-graview-district-tag]")].filter((tag) => getComputedStyle(tag).visibility !== "hidden").map((tag) => {
      const box = rect(tag);
      return { kind: tag.getAttribute("data-graview-district-tag"), box, covered: boardBoxes.filter((b) => overlap(b.box, box) > 2).map((b) => b.title), size: parseFloat(getComputedStyle(tag).fontSize) };
    });
    const bar = document.querySelector('[data-testid="one-place-bar"]').getBoundingClientRect().bottom;
    const control = document.querySelector('[data-testid="altitude"] [role="group"]').getBoundingClientRect().top;
    // What a view stands on: the district its kind is, the nearest tile to its foot.
    // From the view's foot to the nearest edge of each district's ground.
    const gap = (p, b) => Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.width)), Math.max(b.y - p.y, 0, p.y - (b.y + b.height)));
    const nearest = (box, stem = 0) => tiles.reduce((best, tile) => { const d = gap({ x: box.x + box.width / 2, y: box.y + box.height + stem }, tile.box); return !best || d < best.d ? { kind: tile.kind, d } : best; }, null);
    return {
      signs: signs.map((sign) => ({ ...sign, near: nearest(sign.box, sign.stem)?.kind ?? null })),
      // A district's ground is its diamond (its box's bare corners are the street): no view stands on it, on a building or on a name.
      covers: signs.flatMap((sign) => tiles.some((t) => { const cx = t.box.x + t.box.width / 2; const cy = t.box.y + t.box.height / 2; const near = (lo, hi, v) => Math.max(lo, Math.min(hi, v)); return Math.abs(near(sign.box.x, sign.box.x + sign.box.width, cx) - cx) / (t.box.width / 2) + Math.abs(near(sign.box.y, sign.box.y + sign.box.height, cy) - cy) / (t.box.height / 2) < 0.97; }) || [...buildings, ...names.map((n) => n.box)].some((box) => overlap(sign.box, box) > 4) ? [sign.label] : []),
      onEachOther: signs.flatMap((a, i) => signs.slice(i + 1).filter((b) => overlap(a.box, b.box) > 4).map((b) => `${a.label} × ${b.label}`)),
      outside: signs.filter((sign) => sign.box.y < bar || sign.box.y + sign.box.height > control || sign.box.x < 0 || sign.box.x + sign.box.width > innerWidth).map((sign) => sign.label),
      names,
    };
  });
  const paths = new Set(seenNow.signs.filter((sign) => sign.shown).map((sign) => sign.path));
  const missing = offered.filter((path) => !paths.has(path.split("?")[0]));
  // A kind's list stands by that kind's district.
  const kindOf = { "/tasks": "task", "/lists": "list", "/reasons": "reason", "/rules": "rule" };
  const astray = seenNow.signs.filter((sign) => kindOf[sign.path] && seenNow.signs && !(sign.near ?? "").endsWith(kindOf[sign.path])).map((sign) => `${sign.label} by ${sign.near}`);
  const checked = seenNow.signs.filter((sign) => kindOf[sign.path]).length;
  seen.stand.push({ where, checked, astray, ok: checked > 0 && astray.length === 0 });
  seen.cover.push({ where, covers: seenNow.covers, onEachOther: seenNow.onEachOther, ok: seenNow.covers.length === 0 && seenNow.onEachOther.length === 0 });
  // A phone's City pans rather than shrink its views' words past reading: there a view may stand past the window's edge.
  seen.inside.push({ where, outside: seenNow.outside, ok: seenNow.outside.length === 0 || !where.device.startsWith("desk") });
  // A phone's names are a size smaller, as the rest of its City is.
  seen.names.push({ where, names: seenNow.names.map((n) => ({ kind: n.kind, covered: n.covered, size: n.size })), ok: seenNow.names.length > 0 && seenNow.names.every((n) => n.covered.length === 0 && n.size >= (where.device.includes("desk") ? 11 : 9)) });
  return { where, offered, views: seenNow.signs.map((sign) => sign.label), missing, ok: offered.length >= 3 && missing.length === 0 };
}

/*
 * ANYTHING CHOSEN AT THE CITY LANDS NEARBY, AND STAYS: a view pressed, a
 * view walked to by the arrow keys and gone into by Enter or the control's
 * Nearby, a record's building pressed, and a Find result — each at
 * Nearby, the address its own, still there a second and a half later, the
 * same element all the way, starting from what was pressed. And Back.
 */
async function chosen(page, where) {
  const results = [];
  for (const how of ["press", "keys", "control", "building", "find"]) {
    await toCity(page, "/tasks/t-deposit");
    const target = await page.evaluate(() => {
      const b = [...document.querySelectorAll("[data-graview-board]")].find((one) => one.getAttribute("title") === "The week");
      const r = b?.getBoundingClientRect();
      return b ? { path: b.getAttribute("data-graview-board-path"), box: { x: r.left, y: r.top, width: r.width, height: r.height } } : null;
    });
    await startRecording(page);
    let goal = "/places/the-week";
    let from = target?.box ?? null;
    if (how === "press") await page.locator('[data-graview-board][title="The week"]').click();
    else if (how === "building") {
      const spot = await page.evaluate(() => {
        // Clear of every board and the post it stands on, and every district's name, which take a press of their own.
        const signs = [...document.querySelectorAll("[data-graview-board], [data-graview-district-tag]")].map((b) => { const r = b.getBoundingClientRect(); const post = parseFloat(b.style.getPropertyValue("--graview-sign-post")) || 0; return new DOMRect(r.left - 4, r.top, r.width + 8, r.height + post + 4); });
        for (const building of document.querySelectorAll("[data-graview-building]")) {
          const r = building.getBoundingClientRect();
          const p = { x: r.left + r.width / 2, y: r.top + r.height * 0.6 };
          if (r.width < 6 || p.y < 60 || p.y > innerHeight - 80 || signs.some((b) => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom)) continue;
          if (building.getAttribute("data-graview-building") === "t-deposit") continue;
          // The building a press there lands on is the front-most whose box holds the point, as the face finds it: this one.
          const front = [...document.querySelectorAll("[data-graview-building]")].filter((one) => { const q = one.getBoundingClientRect(); return p.x >= q.left && p.x <= q.right && p.y >= q.top && p.y <= q.bottom; }).sort((one, two) => two.getBoundingClientRect().bottom - one.getBoundingClientRect().bottom)[0];
          if (front !== building) continue;
          return { id: building.getAttribute("data-graview-building"), ...p };
        }
        return null;
      });
      if (!spot) {
        await stopRecording(page);
        results.push({ how, ok: false, error: "no building in sight to press" });
        continue;
      }
      goal = `/${encodeURIComponent(spot.id)}`;
      from = { x: spot.x - 1, y: spot.y - 1, width: 2, height: 2 };
      await page.mouse.click(spot.x, spot.y);
    } else if (how === "find") {
      goal = "/tasks/t-book";
      from = null;
      await askFind(page);
      await page.keyboard.type("Book the van");
      // Until Find offers it: on a CPU four times slower the words are typed and searched after a fixed 600 ms had gone, and Enter chose the search page itself.
      await page.waitForFunction(() => document.querySelector('[data-testid="find-hit"]')?.textContent?.includes("Book the van"), undefined, { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(150);
      // The first thing Find offers, chosen as a person would: the arrow onto it, and Enter.
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
    } else {
      let reached = false;
      // As a person walks the arrows toward it: the way it lies most, and the other way where that comes back to a view already passed.
      const passed = new Set();
      for (let step = 0; step < 24 && !reached && target; step++) {
        const here = await page.evaluate(() => document.activeElement?.getAttribute("title") ?? "");
        reached = here === "The week";
        if (reached) break;
        const again = passed.has(here);
        passed.add(here);
        const way = await page.evaluate(([goal, other]) => {
          const at = document.activeElement?.getBoundingClientRect();
          if (!at) return "ArrowLeft";
          const dx = goal.x + goal.width / 2 - (at.left + at.width / 2);
          const dy = goal.y + goal.height / 2 - (at.top + at.height / 2);
          const across = Math.abs(dx) > Math.abs(dy);
          return across !== other ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : dy > 0 ? "ArrowDown" : "ArrowUp";
        }, [target.box, again]);
        await page.keyboard.press(way);
      }
      if (!reached) {
        await stopRecording(page);
        results.push({ how, ok: false, error: "the arrow keys never reached The week" });
        continue;
      }
      if (how === "keys") await page.keyboard.press("Enter");
      else await press(page, '[data-testid="altitude-stop-1"]');
    }
    await page.waitForURL((url) => url.pathname.endsWith(goal), { timeout: 8_000 }).catch(() => {});
    await restAt(page, 1).catch(() => {});
    await page.waitForTimeout(1500);
    const frames = await stopRecording(page);
    /*
     * Find goes by its own page: the search, which starts the move down,
     * then the result, which the move carries on to. On a slow machine the
     * result is chosen while that move is still under way: judged from the
     * result alone, the move's last few frames were the whole of its way, and
     * an ordinary step of its tail a third of it. From the frame before
     * the move down began.
     */
    const left = frames.findIndex((f) => f.standing !== null && !f.standing.startsWith("t-deposit") && f.altitude < frames[0].altitude - 0.001);
    const after = how === "find" ? (left > 0 ? left - 1 : left) : frames.findIndex((f) => f.url.endsWith(goal) && f.standing !== null && !f.standing.startsWith("t-deposit"));
    const first = after >= 0 ? frames[after] : null;
    // From what was pressed: a building's page leaves from its board, which stands over the building on a post as tall as it needs — above the press, never off to one side.
    const start = first && from ? Math.hypot(first.box.x + first.box.width / 2 - (from.x + from.width / 2), how === "building" ? Math.max(0, first.box.y + first.box.height - (from.y + from.height)) : first.box.y + first.box.height - (from.y + from.height)) : null;
    const landed = { url: new URL(page.url()).pathname, level: await levelOf(page) };
    const levels = [...new Set(frames.slice(Math.max(0, after)).map((f) => f.level))];
    // Back, from there: the page before, at the level it was left at, and still there.
    await page.goBack();
    await page.waitForTimeout(1600);
    const back = { url: new URL(page.url()).pathname, level: await levelOf(page) };
    const jump = jumps(frames.slice(Math.max(0, after)));
    const ok = landed.url.endsWith(goal) && landed.level === 1 && !levels.includes(0) && levels.at(-1) === 1 && frames.every((f) => f.same) && (start === null || start <= 40) && jump.worst <= 0.25 && jump.steepest < 0.5 && jump.flash === null && jump.altitudeLeap === null && back.url.endsWith("/tasks/t-deposit") && back.level >= 1;
    // Each frame as drawn — milliseconds, altitude, the page's box — read when a move is not as it should be.
    const trail = ok ? undefined : frames.slice(Math.max(0, after)).map((f) => `${Math.round(f.t)}:${f.altitude.toFixed(3)}:${[f.box.x, f.box.y, f.box.width, f.box.height].map(Math.round).join(",")}`).join(" ");
    results.push({ how, landed, levels, start: start === null ? null : Number(start.toFixed(1)), same: frames.every((f) => f.same), jump, back, ok, ...(trail ? { trail } : {}) });
  }
  return { where, results, ok: results.every((one) => one.ok) };
}


/*
 * THE NEARBY PANEL, SIZED BY HAND: its inner edge dragged wider and by the
 * keyboard (the arrows, Home and End), the lines exact in every frame of
 * the drag, and the width it was given kept as the page goes up to the
 * City and back — the move starting and ending from it.
 */
async function resize(page, where, phone) {
  await page.goto(`${at("todo")}${phone ? "/tasks" : "/tasks/t-deposit"}?${DAY}`, { waitUntil: "load" });
  await page.evaluate(() => {
    try {
      localStorage.removeItem("graview.one-face.panel.desk");
      localStorage.removeItem("graview.one-face.panel.phone");
    } catch {}
  });
  await page.reload({ waitUntil: "load" });
  await ready(page);
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  const panelOf = () => page.evaluate(() => {
    const r = document.querySelector("[data-graview-one-place]").getBoundingClientRect();
    const edge = document.querySelector('[data-testid="one-place-panel-edge"]');
    return { x: r.left, y: r.top, width: r.width, height: r.height, now: Number(edge?.getAttribute("aria-valuenow")), min: Number(edge?.getAttribute("aria-valuemin")), max: Number(edge?.getAttribute("aria-valuemax")), role: edge?.getAttribute("role") };
  });
  const before = await panelOf();
  const edge = await page.locator('[data-testid="one-place-panel-edge"]').boundingBox();
  await startRecording(page);
  const from = { x: edge.x + edge.width / 2, y: edge.y + edge.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(phone ? from.x : from.x - i * 18, phone ? from.y - i * 14 : from.y, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const frames = await stopRecording(page);
  const dragged = await panelOf();
  const misses = lineMisses(frames, phone);
  seen.resizeLines.push({ where, ...misses, ok: misses.counted > 0 && misses.worst <= 2 });
  const crossing = linesInside(frames);
  seen.crossing.push({ where, path: "resizing", ...crossing, ok: crossing.counted > 0 && crossing.crossed === 0 });
  await page.locator('[data-testid="one-place-panel-edge"]').focus();
  await page.keyboard.press("End");
  await page.waitForTimeout(300);
  const atEnd = await panelOf();
  await page.keyboard.press("Home");
  await page.waitForTimeout(300);
  const atHome = await panelOf();
  await page.keyboard.press(phone ? "ArrowUp" : "ArrowLeft");
  await page.waitForTimeout(300);
  const stepped = await panelOf();
  // Up to the City and back: the panel comes back at the width it was given.
  await press(page, '[data-testid="altitude-stop-2"]');
  await restAt(page, 2);
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  const back = await panelOf();
  seen.resizeKept.push({ where, stepped: stepped.width, back: back.width, ok: Math.abs(back.width - stepped.width) <= 1 && Math.abs(back.height - stepped.height) <= 1 });
  const grew = phone ? dragged.height > before.height + 40 : dragged.width > before.width + 40;
  const ends = phone ? atEnd.height > atHome.height : atEnd.width > atHome.width;
  return { where, before: { width: before.width, height: before.height }, dragged: { width: dragged.width, height: dragged.height }, role: before.role, range: [before.min, before.max], ok: before.role === "separator" && grew && ends && (phone ? stepped.height > atHome.height : stepped.width > atHome.width) };
}


/*
 * A PINCH ON THE PAGE IS THE BROWSER'S OWN: on a phone, two fingers closing
 * on the page leave it the page — no level moved, nothing taken from the
 * browser's zoom — while beside the city the same pinch on the page moves
 * the camera up toward the City.
 */
async function pinch(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const cdp = await page.context().newCDPSession(page);
  const fingers = async (at, from, to) => {
    const points = (gap) => [{ x: at.x - gap, y: at.y }, { x: at.x + gap, y: at.y }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(from) });
    for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(from + ((to - from) * i) / 8) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  // Who took the moves: a listener after the face's own, reading whether the browser was told no.
  await page.evaluate(() => {
    window.__pinchTaken = 0;
    window.addEventListener("touchmove", (event) => {
      if (event.defaultPrevented) window.__pinchTaken += 1;
    }, { passive: true });
  });
  await fingers({ x: 200, y: 420 }, 120, 40);
  await page.waitForTimeout(900);
  const onPage = { level: await levelOf(page), taken: await page.evaluate(() => window.__pinchTaken), altitude: await page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-altitude-now") ?? 0)) };
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  const sheet = await page.evaluate(() => {
    const r = document.querySelector("[data-graview-one-place]").getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.55 };
  });
  const before = await page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]').getAttribute("data-graview-altitude-now")));
  let highest = before;
  const watching = page.evaluate(() => new Promise((done) => {
    let most = 0;
    const t0 = performance.now();
    const tick = () => {
      most = Math.max(most, Number(document.querySelector('[data-testid="one-place-city"]').getAttribute("data-graview-altitude-now")));
      if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
      else done(most);
    };
    requestAnimationFrame(tick);
  }));
  await fingers(sheet, 140, 30);
  highest = Math.max(highest, await watching);
  return { where, onPage, nearby: { before, highest }, ok: onPage.level === 0 && onPage.taken === 0 && onPage.altitude < 0.01 && highest > before + 0.2 };
}


/*
 * THE RECORD BESIDE THE CITY: at Nearby on a record's page, the record
 * stands out from what it is linked to — its own color and lifted — the
 * Scene draws no lines or words of its own from it into the city, and the
 * page's "Also connected" list says nothing the page already shows, in the
 * page's flow rather than over it.
 */
async function chosenRecord(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  await settled(page, { most: 500 });
  const read = await page.evaluate(() => {
    const city = document.querySelector('[data-testid="one-place-city"]');
    const roofOf = (building) => getComputedStyle(building.querySelector(".graview-iso-roof")).fill;
    const chosen = city.querySelector('[data-graview-building="t-deposit"]');
    const others = [...city.querySelectorAll("[data-graview-building]")].filter((b) => b !== chosen);
    // Lifted by its own translate, apart from the transform playback rises by.
    const lift = chosen ? parseFloat((getComputedStyle(chosen).translate || "0 0").split(" ")[1] ?? "0") || 0 : 0;
    const words = [...city.querySelectorAll(".graview-record-links, .graview-record-link-said")].filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== "none").length;
    const box = document.querySelector("[data-graview-connected-box]");
    const listed = [...(box?.querySelectorAll("[data-graview-record]") ?? [])].map((b) => b.getAttribute("data-graview-record"));
    const sheet = document.querySelector("[data-graview-one-place]");
    const shown = new Set([...sheet.querySelectorAll("[data-graview-pick], [data-graview-record], [data-record]")].filter((el) => !box?.contains(el)).map((el) => el.getAttribute("data-graview-pick") ?? el.getAttribute("data-graview-record") ?? el.getAttribute("data-record")));
    return { found: Boolean(chosen), roof: chosen ? roofOf(chosen) : null, sameRoof: others.filter((b) => roofOf(b) === (chosen ? roofOf(chosen) : "")).length, lift, words, listed, repeated: listed.filter((id) => shown.has(id)), sticky: box ? getComputedStyle(box).position : null };
  });
  // Lit by its color and outline where it stands, never lifted: a lit record changes no geometry.
  seen.standsOut.push({ where, ...read, ok: read.found && read.sameRoof === 0 && Math.abs(read.lift) < 0.5 });
  seen.noCityWords.push({ where, words: read.words, ok: read.words === 0 });
  seen.connected.push({ where, listed: read.listed, repeated: read.repeated, position: read.sticky, ok: read.repeated.length === 0 && read.sticky !== "sticky" && read.sticky !== "fixed" });
  return { where, ok: true };
}


/*
 * Book the van, beside the city: no line crosses the panel. Its list once stood out of sight and its line
 * pointed there from the city's edge; Nearby now stands back to take in what a record's page is connected to
 * (brief b-cloud-2026-11-13-connected-under-a-view), so the list is in sight and its line ends on it.
 */
async function offSight(page, where) {
  const size = page.viewportSize();
  await page.goto(`${at("todo")}/tasks/t-book?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await startRecording(page);
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  await page.waitForTimeout(400);
  const frames = await stopRecording(page);
  const crossing = linesInside(frames);
  const last = frames.at(-1)?.lines ?? [];
  const pointed = last.filter((line) => line.under).length;
  const inSight = last.filter((line) => !line.under && line.to.x >= 0 && line.to.y >= 0 && line.to.x <= size.width && line.to.y <= size.height).length;
  seen.crossing.push({ where, path: "/tasks/t-book", pointed, inSight, ...crossing, ok: crossing.counted > 0 && crossing.crossed === 0 && pointed === 0 && inSight > 0 });
  // In a window too small for Nearby to take it all in: the record's own building stays in the city's side, and a line points from its edge toward what is out of sight.
  await page.setViewportSize({ width: 610, height: 760 });
  await page.goto(`${at("todo")}/tasks/t-book?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  await settled(page, { most: 400 });
  const small = await page.evaluate(() => {
    const lines = [...document.querySelectorAll("[data-graview-line]")];
    const r = document.querySelector('[data-graview-building="t-book"]')?.getBoundingClientRect();
    const p = document.querySelector("[data-graview-one-place]")?.getBoundingClientRect();
    const clear = r && p && (r.right <= p.left + 2 || r.left >= p.right - 2 || r.bottom <= p.top + 2 || r.top >= p.bottom - 2);
    return { lines: lines.length, pointed: lines.filter((g) => g.hasAttribute("data-graview-line-under")).length, ownInSight: Boolean(r && clear && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) };
  });
  seen.pointsOut.push({ where, path: "/tasks/t-book at 610×760", ...small, ok: small.pointed > 0 && small.ownInSight });
  await page.setViewportSize(size);
  return { where, ok: true };
}


/*
 * THE LEVELS' OWN KEYS: 1, 2 and 3 go to Page, Nearby and City, [ and ]
 * down and up; each stop names its key, and the keys stand over the stops
 * while the Key is open. The browser's zoom chords are its own: none is
 * taken, and no level moves. In a field the keys type.
 */
async function shortcuts(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await page.locator("h1").last().click();
  const moves = [];
  for (const [key, want] of [["2", 1], ["3", 2], ["[", 1], ["]", 2], ["1", 0]]) {
    await page.keyboard.press(key);
    const reached = await restAt(page, want).then(() => true, () => false);
    moves.push({ key, want, reached });
  }
  const named = await page.evaluate(() => [0, 1, 2].map((n) => ({ title: document.querySelector(`[data-testid="altitude-stop-${n}"]`)?.getAttribute("title"), keys: document.querySelector(`[data-testid="altitude-stop-${n}"]`)?.getAttribute("aria-keyshortcuts") })));
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  // The legend is a button: opened here, unless it is open already.
  if ((await page.locator('[data-testid="altitude-key"]').first().getAttribute("aria-expanded")) !== "true") await press(page, '[data-testid="altitude-key"]');
  await page.waitForTimeout(200);
  const caps = await page.evaluate(() => ({ caps: [0, 1, 2].map((n) => document.querySelector(`[data-testid="altitude-keycap-${n}"]`)?.textContent ?? null), listed: document.querySelector('[data-testid="altitude-key-keys"]')?.textContent ?? "" }));
  seen.shortcuts.push({ where, moves, named, caps, ok: moves.every((m) => m.reached) && named.every((n, i) => n.keys?.split(" ").includes(String(i + 1))) && caps.caps.join() === "1,2,3" && /1 Page/.test(caps.listed) });
  // The keys can be turned off from the legend, and the line says so in words; turned back on, 3 goes to the city again.
  await press(page, '[data-testid="altitude-keys-turn"]');
  const offLine = await page.evaluate(() => document.querySelector('[data-testid="altitude-key-keys"]')?.textContent ?? "");
  await page.keyboard.press("3");
  await page.waitForTimeout(400);
  const stayedOff = (await levelOf(page)) === 1;
  await press(page, '[data-testid="altitude-keys-turn"]');
  const onLine = await page.evaluate(() => document.querySelector('[data-testid="altitude-key-keys"]')?.textContent ?? "");
  seen.keysTurnOff.push({ where, offLine, stayedOff, onLine, ok: /are off/.test(offLine) && /Turn on/.test(offLine) && stayedOff && /1 Page/.test(onLine) && /Turn off/.test(onLine) });
  // The browser's zoom chords: told to the page, none taken, and the level stays.
  const zoom = await page.evaluate(() => {
    const taken = [];
    for (const [key, mod] of [["=", "ctrlKey"], ["-", "ctrlKey"], ["0", "ctrlKey"], ["=", "metaKey"], ["-", "metaKey"]]) {
      const event = new KeyboardEvent("keydown", { key, [mod]: true, bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      if (event.defaultPrevented) taken.push(`${mod}+${key}`);
    }
    return taken;
  });
  await page.waitForTimeout(400);
  seen.zoomKeys.push({ where, taken: zoom, level: await levelOf(page), ok: zoom.length === 0 && (await levelOf(page)) === 1 });
  // In a field, the keys type.
  await askFind(page);
  await page.keyboard.type("123[]");
  await page.waitForTimeout(500);
  const typed = await page.evaluate(() => (document.activeElement instanceof HTMLInputElement ? document.activeElement.value : null));
  seen.inField.push({ where, typed, level: await levelOf(page), ok: typed === "123[]" && (await levelOf(page)) === 1 });
  return { where, ok: true };
}


/*
 * THE CONTROL PUT AWAY INTO A SLIDER: one press folds it into a slider that
 * names only the level you are at; dragged from Page to City the camera
 * follows the thumb through every altitude between and settles at a level;
 * and the choice is kept when the page is opened again.
 */
async function slider(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const areaOf = () => page.evaluate(() => {
    const r = document.querySelector('[data-testid="altitude"] [role="group"]').getBoundingClientRect();
    return { width: r.width, height: r.height, area: r.width * r.height };
  });
  const whole = await areaOf();
  await press(page, '[data-testid="altitude-size"]');
  await page.waitForTimeout(200);
  const mini = await areaOf();
  // The same control made shorter, not another widget: clearly narrower (at most 60% of the levels' width), and the same height.
  seen.small.push({ where, whole, mini, share: Number((mini.width / whole.width).toFixed(3)), ok: mini.width <= whole.width * 0.6 && Math.abs(mini.height - whole.height) <= 1 });
  const folded = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="altitude-slider"]');
    const r = el?.getBoundingClientRect();
    return el ? { role: el.getAttribute("role"), now: el.getAttribute("aria-valuenow"), text: el.getAttribute("aria-valuetext"), word: document.querySelector('[data-testid="altitude-word"]')?.textContent, stops: document.querySelectorAll('[data-testid^="altitude-stop-"]').length, height: r.height } : null;
  });
  seen.folds.push({ where, folded, ok: Boolean(folded) && folded.role === "slider" && folded.now === "0" && folded.text === "Page" && folded.word === "Page" && folded.stops === 0 });
  const thumb = await page.locator('[data-testid="altitude-thumb"]').boundingBox();
  const trackEnd = await page.evaluate(() => {
    const t = document.querySelector('[data-testid="altitude-thumb"]').parentElement.getBoundingClientRect();
    return { x: t.right, y: t.top + t.height / 2 };
  });
  const altitudes = [];
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(thumb.x + thumb.width / 2 + ((trackEnd.x - thumb.x - thumb.width / 2) * i) / 12, trackEnd.y);
    await page.waitForTimeout(60);
    altitudes.push(await page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-altitude-now") ?? 0)));
  }
  await page.mouse.up();
  const settled = await restAt(page, 2, 10_000).then(() => true, () => false);
  const between = altitudes.filter((a) => a > 0.15 && a < 1.85).length;
  const word = await page.evaluate(() => document.querySelector('[data-testid="altitude-word"]')?.textContent);
  seen.dragged.push({ where, altitudes: altitudes.map((a) => Number(a.toFixed(2))), between, settled, word, ok: between >= 3 && settled && word === "Map" });
  await page.reload({ waitUntil: "load" });
  await ready(page);
  const kept = await page.evaluate(() => Boolean(document.querySelector('[data-testid="altitude-slider"]')));
  await press(page, '[data-testid="altitude-size"]');
  seen.keptChoice.push({ where, kept, ok: kept });
  return { where, ok: true };
}


/*
 * THE LEGEND AND THE TOOLTIP, WHOLE OR PUT AWAY: in both states the
 * control's tooltip names the level and its keys on hover and on focus, and
 * is what a screen reader is told (`aria-describedby`); and the Key opens
 * the legend, keys and all.
 */
async function legend(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const states = [];
  for (const state of ["whole", "slider"]) {
    if (state === "slider") await press(page, '[data-testid="altitude-size"]');
    await page.waitForTimeout(200);
    const target = state === "whole" ? '[data-testid^="altitude-stop-"][aria-pressed="true"]' : '[data-testid="altitude-slider"]';
    await page.locator(target).hover();
    await page.waitForTimeout(700);
    const hovered = await page.evaluate((target) => {
      const el = document.querySelector(target);
      const tip = document.getElementById(el?.getAttribute("aria-describedby") ?? "");
      return { said: tip?.textContent ?? null, shown: tip ? Number(getComputedStyle(tip).opacity) : 0 };
    }, target);
    await page.mouse.move(700, 300);
    await page.locator(target).focus();
    await page.waitForTimeout(700);
    const focused = await page.evaluate((target) => {
      const tip = document.getElementById(document.querySelector(target)?.getAttribute("aria-describedby") ?? "");
      return tip ? Number(getComputedStyle(tip).opacity) : 0;
    }, target);
    await press(page, '[data-testid="altitude-key"]');
    await page.waitForTimeout(200);
    const legendText = await page.evaluate(() => document.querySelector('[data-testid="altitude-key-pane"]')?.textContent ?? "");
    await press(page, '[data-testid="altitude-key"]');
    states.push({ state, hovered, focused, legend: /1 Page/.test(legendText) && /View/.test(legendText) });
  }
  await press(page, '[data-testid="altitude-size"]');
  return { where, states, ok: states.every((one) => /\(\d\) · \[ and \] to move/.test(one.hovered.said ?? "") && one.hovered.shown > 0.9 && one.focused > 0.9 && one.legend) };
}

/*
 * THE CITY WITH NOTHING CHOSEN: a press on bare ground, or Escape, leaves
 * no view chosen and the city where it is; then a wheel with ctrl (a
 * trackpad's pinch) zooms the camera in and out toward the pointer, and
 * the level stays the city.
 */
async function freeCity(page, where) {
  await toCity(page, "/tasks");
  const ground = await page.evaluate(() => {
    for (let y = innerHeight - 120; y > 80; y -= 23)
      for (let x = innerWidth - 40; x > 40; x -= 31) {
        const top = document.elementFromPoint(x, y);
        if (top && top.closest('[data-testid="one-place-city"]') && !top.closest("[data-graview-plot], .graview-kind-card, button, a, [data-graview-building]")) return { x, y };
      }
    return null;
  });
  if (!ground) return { where, ok: false, error: "no bare ground in sight" };
  await page.mouse.click(ground.x, ground.y);
  await page.waitForTimeout(500);
  const afterPress = await page.evaluate(() => ({ level: Number(document.querySelector("[data-graview-one-place]").getAttribute("data-graview-one-place")), chosen: document.activeElement?.closest("[data-graview-board]")?.getAttribute("title") ?? null }));
  await page.locator('[data-graview-board][title="The week"]').focus();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const afterEscape = await page.evaluate(() => ({ level: Number(document.querySelector("[data-graview-one-place]").getAttribute("data-graview-one-place")), chosen: document.activeElement?.closest("[data-graview-board]")?.getAttribute("title") ?? null }));
  seen.ground.push({ where, afterPress, afterEscape, ok: afterPress.level === 2 && afterPress.chosen === null && afterEscape.level === 2 && afterEscape.chosen === null });
  const zoomOf = () => page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]').getAttribute("data-graview-camera-zoom")));
  const before = await zoomOf();
  await page.mouse.move(innerWidthOf(where) / 2, 450);
  const levels = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -60);
    await page.keyboard.up("Control");
    await page.waitForTimeout(60);
    levels.push(await levelOf(page));
  }
  await page.waitForTimeout(900);
  const closer = await zoomOf();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 60);
    await page.keyboard.up("Control");
    await page.waitForTimeout(60);
    levels.push(await levelOf(page));
  }
  await page.waitForTimeout(900);
  levels.push(await levelOf(page));
  return { where, before, closer, levels: [...new Set(levels)], ok: closer > before * 1.1 && levels.every((level) => level === 2) };
}
const innerWidthOf = (where) => (where.device.startsWith("desk") ? DESK.width : 412);

/*
 * NO MOVE BETWEEN LEVELS OVERSHOOTS: every frame of Page↔Nearby,
 * Nearby↔City and Page↔City, both ways, by the control and the keyboard,
 * the camera's zoom and the page's box move one way only — never past
 * where they stop and back.
 */
async function noOvershoot(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const moves = [];
  for (const [to, how] of [[1, "control"], [2, "control"], [1, "keys"], [0, "keys"], [2, "control"], [0, "control"]]) {
    await page.evaluate(() => {
      window.__zooms = [];
      window.__zoomStop = false;
      const tick = () => {
        if (window.__zoomStop) return;
        requestAnimationFrame(tick);
        const city = document.querySelector('[data-testid="one-place-city"]');
        const sheet = document.querySelector("[data-graview-one-place]");
        const r = sheet.getBoundingClientRect();
        // Only what is drawn: while the page fills the window the camera waits out of sight.
        const altitude = Number(city?.getAttribute("data-graview-altitude-now") ?? 0);
        window.__zooms.push({ zoom: altitude > 0.001 ? Number(city?.getAttribute("data-graview-camera-zoom") ?? 0) : 0, width: getComputedStyle(sheet).display === "contents" ? innerWidth : r.width });
      };
      requestAnimationFrame(tick);
    });
    const from = await levelOf(page);
    if (how === "keys") await page.keyboard.press(to > from ? "Alt+ArrowUp" : "Alt+ArrowDown");
    else await press(page, `[data-testid="altitude-stop-${to}"]`);
    const arrived = await restAt(page, to).then(() => true, () => false);
    await page.waitForTimeout(500);
    const frames = await page.evaluate(() => {
      window.__zoomStop = true;
      return window.__zooms;
    });
    const reversal = (values, tolerance) => {
      const moving = values.filter((v) => v > 0);
      if (moving.length < 3) return 0;
      const sign = Math.sign(moving.at(-1) - moving[0]);
      let worst = 0;
      let far = moving[0];
      for (const v of moving) {
        if (sign >= 0) far = Math.max(far, v);
        else far = Math.min(far, v);
        worst = Math.max(worst, Math.abs(far - v) > tolerance(far) ? Math.abs(far - v) : 0);
      }
      return worst;
    };
    const moved = frames.filter((f, i) => i > 0 && (f.zoom !== frames[i - 1].zoom || f.width !== frames[i - 1].width)).length;
    moves.push({ from, to, how, arrived, moved, frames: frames.length, zoomBack: Number(reversal(frames.map((f) => f.zoom), (v) => v * 0.005).toFixed(4)), widthBack: Number(reversal(frames.map((f) => f.width), () => 1).toFixed(2)) });
  }
  return { where, moves, ok: moves.every((move) => move.arrived && move.moved >= 5 && move.zoomBack === 0 && move.widthBack === 0) };
}

/** Find, as a person reaches it: the design's own box where it draws one, else Search in the one menu, which opens the bar's box with the keyboard in it. */
async function askFind(page) {
  const own = page.locator('[data-testid="one-place-bar"] [data-testid="nav-find"]:visible').first();
  if ((await own.count()) > 0) return own.click();
  await page.locator('[data-testid="one-place-bar"] [data-testid="app-menu-open"]:visible').first().click();
  await page.locator('[data-testid="app-menu"] [data-testid="app-menu-search-open"]:visible').first().click();
  // The bar's box, or on a list the list's own (the face's Find there narrows the list), with the keyboard in it.
  await page.waitForFunction(() => document.activeElement?.matches('[data-testid="find-box"], input[data-testid="nav-find"], [data-testid="app-find"] input'), null, { timeout: 10_000 });
}

/*
 * THE BAR STAYS, AND WORKS, AT EVERY LEVEL: at the page, beside the city,
 * at the city and half way between, each of its controls is in the window,
 * nothing stands over it, and Tab reaches it; and at the city the app menu
 * opens over the city and its History opens the timeline.
 */
async function bar(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const check = () =>
    page.evaluate(() => {
      const slot = document.querySelector('[data-testid="one-place-bar"]');
      const controls = [...slot.querySelectorAll('[data-testid="app-menu-open"], [data-testid="nav-find"], [data-testid="standing-link"], [data-testid="inbox-open"], button[aria-label*="Inbox"], [data-testid="profile-open"], button[aria-label*="your seat"]')].filter((el) => el.getBoundingClientRect().width > 0);
      return {
        top: slot.getBoundingClientRect().top,
        controls: controls.map((el) => {
          const r = el.getBoundingClientRect();
          const topAt = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { name: el.getAttribute("aria-label") ?? el.getAttribute("data-testid"), inside: r.top >= 0 && r.bottom <= innerHeight, clear: Boolean(topAt && (el === topAt || el.contains(topAt))), inert: Boolean(el.closest("[inert]")), tabbable: el.tabIndex >= 0 };
        }),
      };
    });
  const states = [];
  states.push({ at: "page", ...(await check()) });
  await press(page, '[data-testid="altitude-stop-1"]');
  await page.waitForTimeout(250);
  states.push({ at: "rising", ...(await check()) });
  await restAt(page, 1);
  states.push({ at: "nearby", ...(await check()) });
  await press(page, '[data-testid="altitude-stop-2"]');
  await page.waitForTimeout(250);
  states.push({ at: "rising to the city", ...(await check()) });
  await restAt(page, 2);
  states.push({ at: "city", ...(await check()) });
  await page.locator('[data-testid="one-place-bar"] [data-testid="app-menu-open"]').first().click();
  await page.locator('[data-testid="app-menu-history"]').click();
  const history = await page.waitForSelector('[data-testid="timeline"]', { timeout: 8_000 }).then(() => true, () => false);
  const level = await levelOf(page);
  const ok = states.every((state) => state.top === 0 && state.controls.some((c) => /menu/i.test(c.name ?? "")) && state.controls.every((c) => c.inside && c.clear && !c.inert && c.tabbable)) && history && level === 2;
  return { where, states, history, level, ok };
}

/*
 * EVERY VIEW THAT SHOWS RECORDS DRAWS ITS LINES: beside the city, each
 * defined view — a kind's list, the calendar's week and month, the board
 * of lists — draws a line to the building of each record it shows in
 * sight, whatever drew the record: a page's row, a lens's event or card.
 */
async function linesOfEveryView(page, where) {
  const results = [];
  for (const path of ["/tasks", "/places/the-week", "/places/the-month", "/places/the-lists", "/places/what-is-left"]) {
    await page.goto(`${at("todo")}${path}?${DAY}`, { waitUntil: "load" });
    await ready(page);
    await press(page, '[data-testid="altitude-stop-1"]');
    await restAt(page, 1);
    await settled(page, { most: 400 });
    const seenHere = await page.evaluate(() => {
      const sheet = document.querySelector("[data-graview-one-place]");
      const port = sheet.getBoundingClientRect();
      const shown = new Set();
      for (const part of sheet.querySelectorAll("[data-graview-pick], [data-graview-record], [data-record]")) {
        const id = part.getAttribute("data-graview-pick") ?? part.getAttribute("data-graview-record") ?? part.getAttribute("data-record");
        const r = part.getBoundingClientRect();
        const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        if (r.width < 1 || mid.x < port.left || mid.x > port.right || mid.y < port.top || mid.y > port.bottom) continue;
        if (part.closest("nav, header, [role=navigation], [role=banner]")) continue;
        if (document.querySelector(`[data-graview-building="${CSS.escape(id)}"]`)) shown.add(id);
      }
      const lines = new Set([...document.querySelectorAll("[data-graview-line]")].map((g) => g.getAttribute("data-graview-line")));
      return { shown: [...shown], lines: [...lines] };
    });
    const missing = seenHere.shown.filter((id) => !seenHere.lines.includes(id)).slice(0, 40 - 0);
    results.push({ path, shown: seenHere.shown.length, lines: seenHere.lines.length, missing: missing.slice(0, 8), // At most forty lines are drawn: past that, the forty drawn are the claim.
      ok: (path.endsWith("what-is-left") || seenHere.shown.length > 0) && (missing.length === 0 || (seenHere.lines.length >= 40 && seenHere.shown.length > 40)) });
  }
  return { where, results, ok: results.every((one) => one.ok) && results.some((one) => one.shown > 0) };
}

async function duplicate() {
  const { compileDocument } = await import(pathToFileURL(resolve(repoRoot, "packages/core/dist/check.js")).href);
  const { editDocument } = await import(pathToFileURL(resolve(repoRoot, "packages/core/dist/document/index.js")).href);
  const review = JSON.parse(readFileSync(resolve(repoRoot, "packages/core/tests/document/fixtures/review.gdd.json"), "utf8"));
  // Two views of one picture under two titles (format 2: each one of the app's views).
  const board = { id: "where-they-stand", title: "Where they stand", of: "root-cause", draws: "blocks", options: { blocks: [{ headline: "Every cause" }, { list: "all('root-cause')", as: "card" }] } };
  const twice = { ...review, views: { ...review.views, items: [...(review.views?.items ?? []), board, { ...board, id: "standing", title: "Standing" }] } };
  const found = compileDocument(twice, { today: () => "2026-10-15" }).findings.filter((f) => f.code === "check:view-duplicates-another");
  const standing = found.find((f) => f.message.includes('"Standing"'));
  const fixed = standing?.edits ? editDocument(twice, standing.edits) : null;
  const after = fixed?.ok ? compileDocument(fixed.document, { today: () => "2026-10-15" }).findings.filter((f) => f.code === "check:view-duplicates-another" && f.message.includes('"Standing"')) : null;
  return { found: found.map((f) => ({ severity: f.severity, message: f.message, edits: f.edits ?? null })), fixedLeaves: after?.length ?? null, ok: Boolean(standing?.message.includes('Keep "Where they stand"')) && after?.length === 0 };
}


/*
 * THE HISTORY, AT EVERY LEVEL. Two changes are made — a reason added, a
 * task dropped — the timeline opened from the app menu, and the city risen
 * to. Scrubbing back before both, the reason's building sinks into the
 * ground and the dropped task's rises out of it; forward again, the other
 * way; taken back part way through a sink, the same building rises again.
 * Every frame of it is read: which element each building is, and how tall
 * it stands. And the button still moves a level while the past is shown.
 */
const KEEP_THE_STORE = () => {
  const watch = (window.__graviewWatch ??= {});
  const handed = watch.store;
  watch.store = (store) => {
    handed?.(store);
    (window.__oneFaceStores ??= []).push(store);
  };
};
async function history(page, where) {
  await page.addInitScript(KEEP_THE_STORE);
  await page.goto(`${at("todo")}/tasks?${DAY}&fresh=1`, { waitUntil: "load" });
  await ready(page);
  await page.waitForFunction(() => (window.__oneFaceStores ?? []).some((store) => store.schema.kinds.includes("task")), undefined, { timeout: 30_000 });
  const reason = await page.evaluate(() => {
    const store = window.__oneFaceStores.find((one) => one.schema.kinds.includes("task"));
    const me = { kind: "human" };
    const made = store.apply({ name: "explain", args: { aboutId: "t-book", text: "The van books up a week ahead" } }, { author: me });
    store.apply({ name: "drop", args: { taskId: "t-deposit" } }, { author: me });
    return made.ops[0].writes.find((id) => id.startsWith("reason"));
  });
  await page.locator('[data-testid="app-menu-open"]').first().click();
  await page.locator('[data-testid="app-menu-history"]').click();
  await page.waitForSelector('[data-testid="timeline"]', { timeout: 20_000 });
  await press(page, '[data-graview-rise]');
  await restAt(page, 1);
  await press(page, '[data-graview-rise]');
  await restAt(page, 2);
  const ids = [reason, "t-deposit", "reason-deposit"];
  await page.evaluate((ids) => {
    window.__heights = [];
    window.__tokens = new WeakMap();
    let n = 0;
    /*
     * Each frame's heights read once the frame has been drawn (a task after
     * its frame callbacks), as it was painted: a rise or a sink is rewound
     * through a stall in a frame callback of its own (`stallsTakenOut`,
     * @graview/react's plots), registered after this recorder's, and read
     * before it the frame after a stall said a height never painted — full,
     * where the frame drew 0.55 (aBuildingTakenBackMidSinkRisesFromTheHeightItReached,
     * run 44960240131's first look).
     */
    const tick = () => {
      if (window.__heightsStop) return;
      requestAnimationFrame(tick);
      setTimeout(read, 0);
    };
    const read = () => {
      if (window.__heightsStop) return;
      const frame = { t: performance.now() };
      for (const id of ids) {
        const el = document.querySelector(`[data-graview-building="${CSS.escape(id)}"]`);
        if (!el) {
          frame[id] = null;
          continue;
        }
        if (!window.__tokens.has(el)) window.__tokens.set(el, ++n);
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform);
        frame[id] = { node: window.__tokens.get(el), height: Number(m.d.toFixed(3)), leaving: el.hasAttribute("data-graview-leaving") };
      }
      window.__heights.push(frame);
    };
    requestAnimationFrame(tick);
  }, ids);
  const scrub = (index) =>
    page.evaluate((index) => {
      const scrubber = document.querySelector('[data-testid="scrubber"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(scrubber, String(index));
      scrubber.dispatchEvent(new Event("input", { bubbles: true }));
      scrubber.dispatchEvent(new Event("change", { bubbles: true }));
    }, index);
  const last = await page.evaluate(() => Number(document.querySelector('[data-testid="scrubber"]').max));
  /*
   * Each scrub played out, for 700 ms and 30 frames: a rise and a sink go
   * through a stall rather than leap it (`stallsTakenOut`, @graview/react's
   * plots), so on the GPU leg's runner they took longer than 700 ms. A
   * building not yet full when the next scrub took it away had no full
   * frame to sink from, and its sink was not counted (run 44955541626).
   */
  await scrub(0);
  await framesPass(page, 30, 700);
  await scrub(last);
  await framesPass(page, 30, 700);
  // Back before the reason, and forward again before it has sunk: the same building rises from where it had got to.
  await scrub(0);
  // Half way down, by what is drawn rather than a clock: on a CPU four times slower 160 ms is before the sink has begun. From half way the rise back takes half the sink's time, long enough for frames of it to be drawn on a sparse runner.
  await page.waitForFunction((id) => {
    const el = document.querySelector(`[data-graview-building="${CSS.escape(id)}"]`);
    const t = el && getComputedStyle(el).transform;
    return Boolean(el?.hasAttribute("data-graview-leaving") && t && t !== "none" && new DOMMatrixReadOnly(t).d < 0.5);
  }, reason, { polling: "raf", timeout: 5_000 }).catch(() => {});
  await scrub(last);
  /*
   * And on, for 700 ms and for 30 frames, whichever is later: the same node
   * is judged on the frames before the last twenty (`kept` below), and on
   * the GPU leg's runner 700 ms was fewer than twenty frames, so the frames
   * of it going were cut off with them and the claim read none.
   */
  await framesPass(page, 30, 700);
  const frames = await page.evaluate(() => {
    window.__heightsStop = true;
    return window.__heights;
  });
  // The button moves a level with the past shown.
  await press(page, '[data-graview-descend]');
  const down = await restAt(page, 1).then(() => true, () => false);
  const stillPast = await page.evaluate(() => document.querySelector('[data-testid="timeline"]') !== null);
  const of = (id) => frames.map((frame) => frame[id]);
  const rises = (list) => {
    // Somewhere it stands low and then, the same element, all the way up.
    for (let i = 0; i < list.length; i++) {
      if (!list[i] || list[i].height > 0.9) continue;
      // While it is the same element: from low to all the way up.
      const rest = [];
      for (const one of list.slice(i)) {
        if (!one || one.node !== list[i].node) break;
        rest.push(one);
      }
      if (rest.some((one) => one.height >= 0.999)) return true;
    }
    return false;
  };
  const sinks = (list) => {
    for (let i = 0; i < list.length; i++) {
      if (!list[i] || list[i].height < 0.999 || !list[i + 1]?.leaving) continue;
      const rest = list.slice(i + 1).filter(Boolean);
      const until = rest.findIndex((one) => !one.leaving);
      const going = until < 0 ? rest : rest.slice(0, until);
      // Seen on its way down, not flat in a frame — an element moved among its village's blocks loses its sink — and low before it is gone.
      if (going.length > 2 && going.every((one) => one.node === list[i].node) && going.some((one) => one.height > 0.1 && one.height < 0.9) && going.some((one) => one.height < 0.5)) return true;
    }
    return false;
  };
  /*
   * Taken back part way down, it rises from the height it had reached: it
   * is seen on its way up, the same element, at a height above where it
   * was taken back and short of full, before it stands full — never full in
   * the frame it comes back or the one after. Measured on a
   * CPU four times slower before the face clocked a rise back from the
   * frame that draws it: 0.72, then 0.74, then full in the next frame, 28 ms
   * on — the rise's clock had run through the scrub's long task.
   */
  const risesFromWhereItGot = (list) => {
    for (let i = 1; i < list.length; i++) {
      const was = list[i - 1];
      if (!was?.leaving || !list[i] || list[i].leaving || list[i].node !== was.node) continue;
      const rest = [];
      for (const one of list.slice(i)) {
        if (!one || one.node !== was.node || one.leaving) break;
        rest.push(one);
      }
      const full = rest.findIndex((one) => one.height >= 0.98);
      // Up from where it was by a margin (0.05, against the 0.02 the first frame back drew in the measured fault), and short of full: a frame of the rise itself.
      const partWay = rest.slice(0, full < 0 ? rest.length : full).some((one) => one.height > was.height + 0.05);
      return { from: was.height, first: rest[0]?.height ?? null, framesToFull: full, ok: was.height < 0.9 && full > 0 && partWay };
    }
    return { from: null, ok: false };
  };
  const nodes = (list) => new Set(list.filter(Boolean).map((one) => one.node));
  const trail = (list) => list.map((one, i) => `${Math.round(frames[i].t)}:${one ? `${one.node}:${one.height.toFixed(2)}${one.leaving ? "L" : ""}` : "-"}`).join(" ");
  const came = of(reason);
  // Taken back mid-sink and forward again: the reason's node in the last frames is one it already had.
  const tail = came.filter(Boolean).at(-1);
  const kept = tail ? came.filter(Boolean).slice(0, -20).some((one) => one.node === tail.node && one.leaving) : false;
  return {
    where,
    frames: frames.length,
    madeRises: rises(came),
    droppedRisesGoingBack: rises(of("t-deposit")),
    madeSinksGoingBack: sinks(came),
    droppedSinks: sinks(of("t-deposit")),
    untouchedOneNode: nodes(of("reason-deposit")).size === 1 && of("reason-deposit").every((one) => one && one.height >= 0.999),
    takenBackMidSinkIsTheSameNode: kept,
    takenBack: risesFromWhereItGot(came),
    buttonMovesInThePast: down && stillPast,
    // Each building's frames as drawn — milliseconds, element, height, L while going — read when a sink is not seen.
    trails: { made: trail(came), dropped: trail(of("t-deposit")) },
    ok: false,
  };
}

/** A strip of frames across a move: the page, rising to the city and coming down into a board. */
async function strip(browser, options, name) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  const shots = [];
  const take = async (label) => shots.push({ label, png: (await page.screenshot()).toString("base64") });
  await take("the page");
  for (const [button, level] of [["rise", 1], ["rise", 2]]) {
    await press(page, `[data-graview-${button}]`);
    await page.waitForTimeout(200);
    await take(`rising to ${level}`);
    await restAt(page, level);
    await take(level === 1 ? "beside the city" : "the city");
  }
  // Into a view that stands clear: a phone's City puts one under the bar away until it is panned to, and which one that is depends on how many places the app has.
  const into = await page.evaluate(() => ["The week", "The month", "What is left", "The lists"].find((title) => { const board = document.querySelector(`[data-graview-board][title="${title}"]`); return board !== null && board.closest("[inert]") === null && !board.hasAttribute("data-graview-under"); }) ?? "The week");
  await page.locator(`[data-graview-board][title="${into}"]`).click();
  await page.waitForTimeout(200);
  await take(`into ${into}`);
  await restAt(page, 1);
  await take(`${into}, beside the city`);
  const html = `<html><body style="margin:0;background:#888;display:flex;gap:6px;padding:6px;font:13px sans-serif">${shots.map((s) => `<figure style="margin:0;display:flex;flex-direction:column;gap:4px;align-items:center"><img src="data:image/png;base64,${s.png}" style="height:${options.isMobile ? 520 : 300}px"><figcaption>${s.label}</figcaption></figure>`).join("")}</body></html>`;
  await context.close();
  // Laid side by side in a browser of its own: a sheet of pictures is no page of the app's for the watch to judge.
  const plain = await chromium.launch();
  const sheet = await plain.newPage();
  await sheet.setContent(html);
  await sheet.waitForTimeout(200);
  const out = resolve(STRIPS, `${name}.png`);
  await sheet.screenshot({ path: out, fullPage: true });
  await plain.close();
  return out;
}


/*
 * A RICH APP'S CITY AND NEARBY READ CLEAN (Graview HQ
 * feature:f-one-face-city-reads-clean). Deep Time at its size — eleven
 * kinds, 294 records, ten worker views (lib/one-face-rich-host.mjs) — dark,
 * at 1280 wide and at 390: at the City and at Nearby nothing this face
 * says stands on anything else it says (the views' boards, the districts'
 * names, the page's own board); every district at the City says its kind;
 * no name, title or line is cut off by its box or wraps out of it — one
 * too long is cut whole, with an ellipsis, and the whole of it is the
 * board's own name; the legend is closed on arrival, on every visit, and
 * opens from its button; and each view's board is drawn as that view — its
 * title and whose view it is, no two alike, none listing records as a list.
 */
const RICH_PLURALS = Object.fromEntries(Object.entries(deepTime.kinds).map(([kind, one]) => [kind, one.plural]));

/** What this face draws at rest, read in the page: boards, names, the panel, and what is cut or wrapped. */
const readRich = (page) =>
  page.evaluate(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    };
    const shown = (el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== "hidden" && Number(getComputedStyle(el).opacity) > 0.5 && Number(getComputedStyle(el.parentElement).opacity) > 0.5;
    const boards = [...document.querySelectorAll("[data-graview-board]")].filter((b) => Number(b.style.opacity || 0) > 0.9).map((b) => {
      const face = b.querySelector("[data-graview-board-face]");
      const title = face?.querySelector("[data-graview-board-title]");
      const says = face?.querySelector("[data-graview-board-says]");
      // Where its post meets the ground, and the smallest of its words as drawn on the screen.
      const box = rect(b);
      const post = parseFloat(b.style.getPropertyValue("--graview-sign-post")) || 0;
      const scale = face ? box.width / (face.offsetWidth || box.width) : 1;
      const smallest = face ? Math.min(...[...face.querySelectorAll("[data-graview-board-title], [data-graview-board-says], [data-graview-board-face] span:not([style*='border-radius'])")].filter((el) => el.textContent.trim()).map((el) => parseFloat(getComputedStyle(el).fontSize) * scale)) : Infinity;
      return { key: b.getAttribute("data-graview-board"), label: b.getAttribute("title"), aria: b.getAttribute("aria-label"), box, stem: { x: box.x + box.width / 2, y: box.y + box.height + post }, smallest, title: title?.textContent ?? null, says: says?.textContent ?? null, lines: face ? face.querySelectorAll("[data-graview-board-says] ~ div > div").length : 0, own: b.hasAttribute("aria-current") };
    });
    const tags = [...document.querySelectorAll("[data-graview-district-tag]")].filter(shown).map((t) => ({ kind: t.getAttribute("data-graview-district-tag"), text: t.textContent, box: rect(t) }));
    // A district's "+n", the buildings its plot has no room to show: drawn in the picture, and read as words beside a name.
    const rests = [...document.querySelectorAll('[data-testid="one-place-city"] .graview-village-rest')].filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== "hidden").map((el) => ({ kind: (el.closest("[data-graview-plot]")?.getAttribute("data-graview-plot") ?? "").replace(/^kind:/, ""), text: el.lastChild?.textContent ?? el.textContent, box: rect(el) })).filter((r) => r.box.x + r.box.width > 0 && r.box.x < innerWidth && r.box.y + r.box.height > 0 && r.box.y < innerHeight);
    const plots = [...document.querySelectorAll('[data-testid="one-place-city"] [data-graview-plot] .graview-plot-tile')].map((tile) => ({ kind: (tile.closest("[data-graview-plot]").getAttribute("data-graview-plot") ?? "").replace(/^kind:/, ""), box: rect(tile) }));
    // The Scene's own district names, where any is still drawn on this face.
    const plates = [...document.querySelectorAll('[data-testid="one-place-city"] .graview-kind-face')].filter((face) => getComputedStyle(face).visibility !== "hidden" && face.getAttribute("data-graview-nameplate") !== "none" && face.getBoundingClientRect().width > 0).map((face) => ({ kind: face.closest("[data-graview-view]")?.getAttribute("data-graview-view"), box: rect(face) }));
    /*
     * CUT OR WRAPPED: every piece of words this face draws at the City and
     * beside it — a name, a board's title, what it says it is, its lines,
     * the control's stops. Cut is wider than its box with no ellipsis, or
     * with one where the board's own name is not the whole of it; wrapped is
     * taller than one line.
     */
    const words = [
      ...[...document.querySelectorAll("[data-graview-district-tag]")].filter(shown).map((el) => ({ el, whole: el.getAttribute("title") })),
      ...[...document.querySelectorAll("[data-graview-board]")].filter((b) => Number(b.style.opacity || 0) > 0.9).flatMap((b) => [...b.querySelectorAll("[data-graview-board-title], [data-graview-board-says], [data-graview-board-face] span:not([style*='border-radius'])")].map((el) => ({ el, whole: el.matches("[data-graview-board-title]") ? b.getAttribute("title") : null }))),
      ...[...document.querySelectorAll('[data-testid="altitude"] button')].filter((el) => el.getBoundingClientRect().width > 0 && el.textContent.trim()).map((el) => ({ el, whole: null })),
    ];
    const problems = [];
    for (const { el, whole } of words) {
      const style = getComputedStyle(el);
      const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.3;
      const text = el.textContent.trim();
      if (!text) continue;
      const cut = el.scrollWidth > el.clientWidth + 1;
      const ellipsis = style.textOverflow === "ellipsis";
      if (cut && !ellipsis) problems.push({ text, why: "cut without an ellipsis" });
      else if (cut && whole !== null && whole !== text) problems.push({ text, why: `cut, and the board's name "${whole}" is not the whole of it` });
      else if (cut && whole === null && el.matches("[data-graview-district-tag]")) problems.push({ text, why: "a district's name cut" });
      /*
       * Wrapped: its words fall on more than one line — read off the lines
       * the browser drew its text on, and only its text. A range over the
       * whole element also gives the border box of each control inside it,
       * which a fingertip's 24 pixels make taller than its line: where the
       * typeface is short (DejaVu, a Linux runner's system-ui), the words sat
       * more than half their height below the box's top and read as a
       * second line ("EONS 4" at 390, drawn on one). Two pieces of text are
       * on one line when their middles are within half the shorter's height.
       */
      const texts = [];
      for (const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); walk.nextNode(); ) {
        const range = document.createRange();
        range.selectNodeContents(walk.currentNode);
        texts.push(...[...range.getClientRects()].filter((one) => one.width > 0 && one.height > 0));
      }
      const rows = texts.reduce((lines, one) => (lines.some((line) => Math.abs(line.middle - (one.top + one.height / 2)) < Math.min(line.height, one.height) / 2) ? lines : [...lines, { middle: one.top + one.height / 2, height: one.height }]), []);
      // A board's title takes two lines before it is cut; nothing else takes more than one.
      const most = el.matches("[data-graview-board-title]") ? 2 : 1;
      const clipped = el.matches("[data-graview-board-title]") && el.scrollHeight > el.clientHeight + 1;
      if (rows.length > most && !clipped) problems.push({ text, why: `wraps onto ${rows.length} lines (a ${line}px line)` });
      if (clipped && whole !== text) problems.push({ text, why: `cut, and the board's name "${whole}" is not the whole of it` });
    }
    const panelEl = document.querySelector("[data-graview-one-place]");
    const level = Number(panelEl?.getAttribute("data-graview-one-place"));
    const legend = Boolean(document.querySelector('[data-testid="altitude-key-pane"]'));
    const bar = document.querySelector('[data-testid="one-place-bar"]').getBoundingClientRect().bottom;
    // Each building in sight, and each line's building end: what Nearby is for.
    const buildings = [...document.querySelectorAll('[data-testid="one-place-city"] [data-graview-building]')].map((b) => ({ id: b.getAttribute("data-graview-building"), kind: (b.closest("[data-graview-plot]")?.getAttribute("data-graview-plot") ?? "").replace(/^kind:/, ""), box: rect(b) })).filter((b) => b.box.width > 2 && b.box.x + b.box.width > 0 && b.box.x < innerWidth && b.box.y + b.box.height > 0 && b.box.y < innerHeight);
    // A line gathered with others into a district counts once, by the one that draws the line they share, and ends on its district.
    const lines = [...document.querySelectorAll("[data-graview-line]")].filter((g) => Number(getComputedStyle(g.ownerSVGElement).opacity) > 0.5 && (g.getAttribute("data-graview-line-on") === "building" || g.hasAttribute("data-graview-line-count")) && !g.hasAttribute("data-graview-line-under")).map((g) => {
      const [x, y] = (g.getAttribute("data-graview-line-to") ?? "0,0").split(",").map(Number);
      return { key: g.getAttribute("data-graview-line"), to: { x, y }, into: g.hasAttribute("data-graview-line-count") ? (g.getAttribute("data-graview-line-gathered") ?? "").replace(/^kind:/, "") : null };
    });
    // A district's own controls — "open", its problems — where any is drawn: never under the bar, the page or the level control.
    const controls = [...document.querySelectorAll('[data-testid="one-place-city"] .graview-kind-open, [data-testid="one-place-city"] .graview-district-problems, [data-graview-district-open], [data-graview-district-problems]')].filter((el) => getComputedStyle(el).visibility !== "hidden" && Number(getComputedStyle(el).opacity) > 0.1 && el.getBoundingClientRect().width > 0).map((el) => ({ what: el.getAttribute("aria-label") ?? el.textContent, box: rect(el) }));
    const dock = document.querySelector("[data-graview-one-face-dock]");
    // Everything the keyboard reaches in the city's layers — the boards, the districts' names and their controls — is seen.
    const seenAll = (el) => { for (let at = el; at && at !== document.body; at = at.parentElement) { const style = getComputedStyle(at); if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) < 0.5) return false; } const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
    const unseenFocus = [...document.querySelectorAll('[data-testid="one-place-boards"] button, [data-testid="one-place-names"] button')].filter((el) => !el.closest("[inert]") && el.tabIndex >= 0 && !seenAll(el)).map((el) => el.getAttribute("aria-label") ?? el.textContent.trim());
    // The level control: how many of its levels look chosen — pressed, or lit by a focus ring — and whether a tooltip is up.
    const stops = [...document.querySelectorAll('[data-testid^="altitude-stop-"]')];
    const chosenLooking = stops.filter((el) => el.getAttribute("aria-pressed") === "true" || el.matches(":focus-visible")).map((el) => el.textContent.trim());
    const tipUp = [...document.querySelectorAll("[data-graview-one-face-tip][data-graview-shown]")].map((el) => el.textContent.trim()).filter(Boolean);
    const district = Object.fromEntries([...document.querySelectorAll('[data-testid="one-place-city"] [data-graview-plot] .graview-plot-tile')].map((tile) => [(tile.closest("[data-graview-plot]").getAttribute("data-graview-plot") ?? "").replace(/^kind:/, ""), rect(tile)]));
    // On a phone's City, which pans, the views put away under the bar or the control until panned to: they stand all the same.
    const under = [...document.querySelectorAll("[data-graview-board][data-graview-under]")].map((b) => b.getAttribute("data-graview-board"));
    const namesUnder = (innerWidth <= 600 || innerHeight <= 600) ? [...document.querySelectorAll("[data-graview-district-tag][data-graview-under]")].map((t) => ({ kind: t.getAttribute("data-graview-district-tag"), text: t.textContent })) : [];
    /*
     * EACH BOARD'S POST, from the foot of its card down to the ground: what
     * other board or district's name it runs across, and, where it does,
     * whether it is drawn under that board — the board, not the post, is
     * what is seen where they cross.
     */
    // Beside a page its own board is the page, laid over it clear: not a board standing in the city.
    const besidePage = Number(document.querySelector("[data-graview-one-place]")?.getAttribute("data-graview-one-place")) === 1;
    const standing = [...document.querySelectorAll("[data-graview-board]")].filter((b) => Number(b.style.opacity || 0) > 0.9 && !b.hasAttribute("data-graview-under") && !(besidePage && b.hasAttribute("aria-current")));
    const postCrossings = [];
    for (const b of standing) {
      const box = rect(b);
      const length = parseFloat(b.style.getPropertyValue("--graview-sign-post")) || 0;
      const post = { x: box.x + box.width / 2 - 1, y: box.y + box.height, width: 2, height: length };
      const across = (other) => Math.max(0, Math.min(post.x + post.width, other.x + other.width) - Math.max(post.x, other.x)) > 0 && Math.min(post.y + post.height, other.y + other.height) - Math.max(post.y, other.y) > 1;
      for (const o of standing) {
        if (o === b) continue;
        const other = rect(o);
        if (!across(other)) continue;
        const y = (Math.max(post.y, other.y) + Math.min(post.y + post.height, other.y + other.height)) / 2;
        // A crossing past the window's edge (a small window's City pans) is not seen, and the page cannot be asked what is drawn there.
        if (post.x + 1 < 0 || post.x + 1 >= innerWidth || y < 0 || y >= innerHeight) continue;
        // Both taking the pointer for the reading (a board put away or still arriving takes none): whichever is drawn on top is what is found there.
        const was = [b.style.pointerEvents, o.style.pointerEvents];
        b.style.pointerEvents = "auto";
        o.style.pointerEvents = "auto";
        // Of the two, whichever is drawn higher at that point: something else over both (a name, a ring) says nothing of their order.
        const stack = document.elementsFromPoint(post.x + 1, y).map((el) => el.closest("[data-graview-board]")).filter((one) => one === b || one === o);
        const seenThere = stack[0];
        b.style.pointerEvents = was[0];
        o.style.pointerEvents = was[1];
        postCrossings.push({ post: b.getAttribute("title"), across: `“${o.getAttribute("title")}”`, under: seenThere === o });
      }
      for (const t of tags) if (across(t.box)) postCrossings.push({ post: b.getAttribute("title"), across: `the ${t.kind} name`, under: null });
    }
    /*
     * EACH BOARD'S TITLE, LINE BY LINE AS DRAWN: every letter's box, read
     * off the page, gathered into the lines the browser put them on. A line
     * that starts with a letter straight after the last line's last letter,
     * no space between, split a word ("Research / ers", as DejaVu on a Linux
     * runner had it). The lines the title is cut after count too.
     */
    const titles = [];
    for (const b of document.querySelectorAll("[data-graview-board]")) {
      if (Number(b.style.opacity || 0) <= 0.9) continue;
      const el = b.querySelector("[data-graview-board-title]");
      if (!el) continue;
      // Every letter, in order, wherever it is drawn: a word cut on its line is a part of its own.
      const letters = [];
      for (const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); walk.nextNode(); ) for (let at = 0; at < walk.currentNode.textContent.length; at++) letters.push({ node: walk.currentNode, at, letter: walk.currentNode.textContent[at] });
      const text = letters.map((one) => one.letter).join("");
      const lines = [];
      let last = null;
      for (let i = 0; i < letters.length; i++) {
        // A zero-width space is a break the title offers, as a space is.
        if (/[\s\u200b]/.test(letters[i].letter)) continue;
        const range = document.createRange();
        range.setStart(letters[i].node, letters[i].at);
        range.setEnd(letters[i].node, letters[i].at + 1);
        const box = range.getClientRects()[0];
        if (!box || box.height === 0) continue;
        const middle = box.top + box.height / 2;
        // A break straight after a letter splits a word, but where the word breaks after its own hyphen, or in a script written without spaces, which breaks between characters.
        const between = (letter) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u.test(letter);
        const offered = last && (/[-\u2010]/.test(letters[i - 1].letter) || between(letters[i - 1].letter) || between(letters[i].letter));
        if (!last || Math.abs(middle - last.middle) >= box.height / 2) lines.push({ from: i, to: i + 1, splits: Boolean(last && last.to === i && !offered) });
        else lines.at(-1).to = i + 1;
        last = { middle, to: i + 1 };
      }
      titles.push({ title: b.getAttribute("title"), drawn: text, lines: lines.map((line) => text.slice(line.from, line.to)), split: lines.some((line) => line.splits) });
    }
    return { titles, boards, under, namesUnder, tags, rests, plots, plates, problems, buildings, lines, controls, unseenFocus, chosenLooking, tipUp, district, postCrossings, dock: dock ? rect(dock) : null, level, panel: level === 1 && panelEl ? rect(panelEl) : null, legend, bar, width: innerWidth, height: innerHeight };
  });

/** From one box to another, edge to edge: none where they meet. */
const gapBetween = (a, b) => Math.hypot(Math.max(b.x - (a.x + a.width), 0, a.x - (b.x + b.width)), Math.max(b.y - (a.y + a.height), 0, a.y - (b.y + b.height)));
/** How far from its own district a name may stand and still read as its: a name's height and a little air. */
const NAME_NEAR = 34;
/** Each district's name that stands further than that from its own district (Graview Cloud's Deep Time at 1280: "Plants" under the Tree of life's district). */
const namesAstray = (seenNow) => seenNow.tags.filter((t) => seenNow.district[t.kind] && gapBetween(t.box, seenNow.district[t.kind]) > NAME_NEAR).map((t) => `${t.kind} ${Math.round(gapBetween(t.box, seenNow.district[t.kind]))} px off`);
/*
 * THE HOME'S NEARBY CAMERA AT 0.2.1 (13ae2dfba, the batch merged to main), on
 * this fixture at each size: the home's Nearby city draws no smaller than
 * this, where 0.2.1's framing already fit.
 */
const HOME_NEARBY_ZOOM_AT_0_2_1 = { "1520×900": 0.9875, "1280×800": 0.984, "390×844": 1.2038, "844×390": 0.7785, "768×1024": 0.8534, "360×640": 0.6818 };
const overlapOf = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
/*
 * NO BOARD AND NO NAME LEAPS: across a move and once it has arrived, a
 * board or a district's name seen in two frames running moves no more than
 * the camera carries it — never one step of more than 30 pixels that is
 * a third of its whole way, made at well over the speed of the frames
 * either side of it (a camera moving fast on a slow machine takes long
 * steps, every one, over long frames).
 */
function signJumps(frames) {
  const leaps = [];
  for (const which of ["boards", "names"]) {
    const keys = new Set(frames.flatMap((f) => (f[which] ?? []).map((one) => one.key)));
    for (const key of keys) {
      // Two frames running in which it is seen: one put away and seen again elsewhere has not leapt.
      const all = frames.map((f, i) => ({ i, f, one: (f[which] ?? []).find((o) => o.key === key) }));
      const seenIn = all.filter(({ one }) => one && one.opacity > 0.5 && one.box.width > 0);
      if (seenIn.length < 2) continue;
      const xs = seenIn.map(({ one }) => one.box.x + one.box.width / 2);
      const ys = seenIn.map(({ one }) => one.box.y + one.box.height / 2);
      const travel = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      // Its steps, frame to frame: a leap is one far past how it moves in the frames round it, not a fast camera on a slow machine.
      // How fast it went between each two frames, in pixels a millisecond: a slow machine's frames come unevenly, and a step over a long frame is a long step.
      /*
       * Clocked by the frame, as the face moves by it (`frameAt`, the time
       * requestAnimationFrame hands both): not by when the recorder came to
       * run, after however long the face's own frame took. On a CPU four
       * times slower frames begin 17 and 33 ms apart by turns, and each
       * carried the camera as far as its time — while the recorder, after
       * the work, read them all about 24 ms apart, so a 33 ms frame's step
       * was judged twice as fast as the next and a board coming up as the
       * move went on "leapt" (kind:period at 1520×900, Nightly 44844431747,
       * and main's 44347666965). And a frame past 34 ms carries the move
       * only a frame's length on, as the face takes a stall out of its
       * clock: counted so here too.
       */
      const at = (one) => one.f.frameAt ?? one.f.t;
      const carried = (gap) => (gap > 34 ? 1000 / 60 : gap);
      const speeds = seenIn.slice(1).map((_, i) => Math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]) / Math.max(1, carried(at(seenIn[i + 1]) - at(seenIn[i]))));
      for (let i = 1; i < seenIn.length; i++) {
        if (seenIn[i].i !== seenIn[i - 1].i + 1) continue;
        const step = Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
        const neighbors = [speeds[i - 2], speeds[i]].filter((one) => one !== undefined);
        // Seen alone between frames it was not (coming up, put away): nothing to judge a step against. Going no faster than the frames either side of it, the camera carried it.
        if (neighbors.length === 0 || speeds[i - 1] <= Math.max(...neighbors) * 2.5 + 0.05) continue;
        const still = Math.abs(seenIn[i].f.altitude - seenIn[i - 1].f.altitude) < 0.001;
        if (step > 30 && step > travel / 3) leaps.push({ which, key, step: Math.round(step), altitude: Number(seenIn[i].f.altitude.toFixed(3)), still, from: [Math.round(xs[i - 1]), Math.round(ys[i - 1])], to: [Math.round(xs[i]), Math.round(ys[i])], frame: seenIn[i].i, of: frames.length });
      }
    }
  }
  return { leaps: leaps.slice(0, 8), frames: frames.length };
}

/** Every pair of things said that stand on each other, by name. */
function onEachOther(things) {
  const out = [];
  for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) if (overlapOf(things[i].box, things[j].box) > 2) out.push(`${things[i].name} × ${things[j].name}`);
  return out;
}
/*
 * WORDS NEVER TOUCH: a district's name with its count and its "⚠ n", and a
 * district's "+n", each a pixel clear of every other one and of every board
 * — two run together read as one line of words.
 */
const grown = (box, by) => ({ x: box.x - by, y: box.y - by, width: box.width + by * 2, height: box.height + by * 2 });
function touching(words, others) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) if (words[i].kind !== words[j].kind && overlapOf(grown(words[i].box, 1), words[j].box) > 0.5) out.push(`${words[i].name} × ${words[j].name}`);
    for (const other of others) if (overlapOf(grown(words[i].box, 1), other.box) > 0.5) out.push(`${words[i].name} × ${other.name}`);
  }
  return out;
}

async function rich(browser, device) {
  const phone = device.width <= 600;
  const where = { device: `${device.width}×${device.height}` };
  const context = await browser.newContext({ viewport: device, colorScheme: "dark", ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`rich ${where.device}: ${error.message}`));
  const result = { where };
  try {
    // A formation's page: the framework's own, its sites and its period linked, so lines run from it at Nearby.
    await page.goto(`${richHost.url}/formations/formation-3?theme=dark`, { waitUntil: "load" });
    await ready(page);
    const legendAt = [];
    const moved = [];
    for (const level of [1, 2]) {
      // By the keys, as a person moves a level: 2, then 3.
      await startRecording(page);
      await page.keyboard.press(String(level + 1));
      await restAt(page, level, 15_000);
      await page.waitForTimeout(700);
      moved.push({ to: level, ...signJumps(await stopRecording(page)) });
      const seenNow = await readRich(page);
      /*
       * INSIDE THE PANEL NO LINE CROSSES ANOTHER PART: each straight piece of
       * each line's path inside the page, against every part that names a
       * record there — a link, a row, a pill — but its own.
       */
      if (level === 1) result.panelCrossings = await page.evaluate(() => {
        const sheet = document.querySelector("[data-graview-one-place]");
        const panel = sheet?.getBoundingClientRect();
        if (!sheet || !panel) return null;
        const parts = [];
        const read = (root) => {
          for (const el of root.querySelectorAll("a[href], [data-graview-record], [data-record], [data-graview-pick]")) {
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1 || r.bottom < panel.top || r.top > panel.bottom) continue;
            parts.push({ el, id: el.getAttribute("data-graview-record") ?? el.getAttribute("data-record") ?? el.getAttribute("data-graview-pick") ?? el.getAttribute("href"), box: { x: r.left, y: r.top, width: r.width, height: r.height } });
          }
        };
        read(sheet);
        for (const host of sheet.querySelectorAll("[data-worker-view]")) if (host.shadowRoot) read(host.shadowRoot);
        const crossings = [];
        let pieces = 0;
        for (const g of document.querySelectorAll("[data-graview-line]")) {
          const key = g.getAttribute("data-graview-line");
          const [sx, sy] = (g.getAttribute("data-graview-line-start") ?? "NaN,NaN").split(",").map(Number);
          const points = [];
          for (const [, cmd, rest] of (g.querySelector("path")?.getAttribute("d") ?? "").matchAll(/([MLQ])([^MLQ]*)/g)) {
            if (cmd === "Q") break;
            const [x, y] = rest.trim().split(/[ ,]+/).map(Number);
            points.push({ cmd, x, y });
          }
          for (let i = 1; i < points.length; i++) {
            if (points[i].cmd !== "L") continue;
            pieces++;
            const a = points[i - 1];
            const b = points[i];
            for (const part of parts) {
              const o = part.box;
              // Its own part: the one it starts on.
              if (sx >= o.x - 1 && sx <= o.x + o.width + 1 && sy >= o.y - 1 && sy <= o.y + o.height + 1) continue;
              for (let t = 0; t <= 1; t += 0.02) {
                const x = a.x + (b.x - a.x) * t;
                const y = a.y + (b.y - a.y) * t;
                if (x > o.x + 1 && x < o.x + o.width - 1 && y > o.y + 1 && y < o.y + o.height - 1) {
                  crossings.push(`${key} across ${part.id}`);
                  break;
                }
              }
            }
          }
        }
        return { parts: parts.length, pieces, crossings: [...new Set(crossings)] };
      });
      await page.mouse.move(2, Math.round(device.height / 2));
      await page.waitForTimeout(200);
      await page.screenshot({ path: resolve(STRIPS, `rich-${device.width}-${level === 1 ? "nearby" : "city"}.png`) });
      legendAt.push(seenNow.legend);
      const tags = seenNow.tags.map((t) => ({ name: `the ${t.kind} name`, box: t.box }));
      // The views stand at Nearby as at the City (the page's own is the page there).
      const boards = seenNow.boards.filter((b) => level === 2 || !b.own).map((b) => ({ name: `“${b.label}”`, box: b.box }));
      const plates = seenNow.plates.map((p) => ({ name: `the Scene's ${p.kind} name`, box: p.box }));
      const words = [...seenNow.tags.map((t) => ({ kind: t.kind, name: `the ${t.kind} name`, box: t.box })), ...seenNow.rests.map((r) => ({ kind: r.kind, name: `the ${r.kind} ${r.text}`, box: r.box }))];
      // And no name on a district's "+n": a name butting against one reads as one run of words.
      const counts = seenNow.rests.map((one) => ({ name: `the ${one.kind} ${one.text}`, box: { x: one.box.x - 2, y: one.box.y - 2, width: one.box.width + 4, height: one.box.height + 4 } }));
      const clash = [...onEachOther([...tags, ...boards, ...plates]), ...touching(words, boards), ...counts.flatMap((count) => tags.filter((t) => overlapOf(t.box, count.box) > 2).map((t) => `${t.name} × ${count.name}`))];
      // At Nearby nothing this face says stands under the page beside the city.
      const underPanel = seenNow.panel ? [...tags, ...plates, ...boards].filter((t) => overlapOf(t.box, seenNow.panel) > 2).map((t) => t.name) : [];
      // A board beside its district, never on it: on no district's ground.
      // A district's ground is its diamond (the least of |dx|/half-width + |dy|/half-height over the board under 1); the bare corners of its box are street.
      const onDiamond = (box, tile) => { const cx = tile.x + tile.width / 2; const cy = tile.y + tile.height / 2; const near = (a, b, v) => Math.max(a, Math.min(b, v)); return Math.abs(near(box.x, box.x + box.width, cx) - cx) / (tile.width / 2) + Math.abs(near(box.y, box.y + box.height, cy) - cy) / (tile.height / 2) < 0.97; };
      const onGround = boards.flatMap((b) => seenNow.plots.filter((p) => onDiamond(b.box, p.box)).map((p) => `${b.name} on ${p.kind}`)).filter((said) => !seenNow.boards.some((one) => one.own && said.startsWith(`“${one.label}”`)));
      // What covers a building: a name, a board, a district's card.
      const covering = [...tags, ...boards, ...plates];
      const hidden = seenNow.buildings.filter((b) => (!seenNow.panel || overlapOf(b.box, seenNow.panel) < b.box.width * b.box.height * 0.5) && covering.some((c) => overlapOf(b.box, c.box) > b.box.width * b.box.height * 0.3)).map((b) => `${b.id} under ${covering.find((c) => overlapOf(b.box, c.box) > b.box.width * b.box.height * 0.3).name}`);
      // The city's side of the window: left of the panel on a desk, above the sheet on a phone.
      const citySide = (box) => !seenNow.panel || (seenNow.width <= 600 ? box.y + box.height < seenNow.panel.y : box.x + box.width < seenNow.panel.x);
      const kindsInSight = [...new Set(seenNow.buildings.filter((b) => citySide(b.box)).map((b) => b.kind))];
      const onItsDistrict = (line) => { const tile = line.into ? seenNow.district[line.into] : null; return Boolean(tile && line.to.x >= tile.x - 1 && line.to.x <= tile.x + tile.width + 1 && line.to.y >= tile.y - 1 && line.to.y <= tile.y + tile.height + 1); };
      const lineEnds = seenNow.lines.filter((line) => line.into ? !onItsDistrict(line) : !seenNow.buildings.some((b) => line.to.x >= b.box.x - 1 && line.to.x <= b.box.x + b.box.width + 1 && line.to.y >= b.box.y - 1 && line.to.y <= b.box.y + b.box.height + 1) || covering.some((c) => line.to.x > c.box.x && line.to.x < c.box.x + c.box.width && line.to.y > c.box.y && line.to.y < c.box.y + c.box.height)).map((line) => line.key);
      const keepOut = [{ name: "the bar", box: { x: 0, y: 0, width: seenNow.width, height: seenNow.bar } }, ...(seenNow.panel ? [{ name: "the page", box: seenNow.panel }] : []), ...(seenNow.dock ? [{ name: "the level control", box: seenNow.dock }] : [])];
      const controlsCovered = seenNow.controls.flatMap((c) => keepOut.filter((k) => overlapOf(c.box, k.box) > 1).map((k) => `${c.what} under ${k.name}`));
      const outside = [...tags, ...boards].filter((t) => t.box.x < 0 || t.box.x + t.box.width > seenNow.width || t.box.y < seenNow.bar || t.box.y + t.box.height > seenNow.height).map((t) => t.name);
      /*
       * A KIND'S BOARD STANDS ON ITS OWN DISTRICT: where its post meets the
       * ground is on that district's plate (its diamond, or its edge), and
       * nearer it than any other's. And what any board says is never drawn
       * smaller than 9 pixels.
       */
      const reach = (p, tile) => Math.abs(p.x - (tile.x + tile.width / 2)) / (tile.width / 2) + Math.abs(p.y - (tile.y + tile.height / 2)) / (tile.height / 2);
      const kindOfBoard = (key) => (key.startsWith("kind:") ? key.slice(5) : key.startsWith("place:") ? key.split(":")[1] : null);
      const astray = seenNow.boards.filter((b) => !b.own && kindOfBoard(b.key) && seenNow.district[kindOfBoard(b.key)]).flatMap((b) => {
        const own = reach(b.stem, seenNow.district[kindOfBoard(b.key)]);
        const nearer = Object.entries(seenNow.district).filter(([kind, tile]) => kind !== kindOfBoard(b.key) && reach(b.stem, tile) < own).map(([kind]) => kind);
        return own > 1.08 || nearer.length > 0 ? [`“${b.label}” stands at ${own.toFixed(2)} of its district${nearer.length ? `, nearer ${nearer.join(", ")}` : ""}`] : [];
      });
      const small = seenNow.boards.filter((b) => !b.own && b.smallest < 8.9).map((b) => `“${b.label}” ${b.smallest.toFixed(1)}px`);
      // The page beside the city covers a district (half of it or more): the case a board was found beside another district in.
      const underThePage = seenNow.panel ? Object.entries(seenNow.district).filter(([, tile]) => overlapOf(tile, seenNow.panel) >= tile.width * tile.height * 0.5).map(([kind]) => kind) : [];
      // A small window's City pans rather than shrink its words past reading: there it may run past the window's edge.
      const pans = level === 2 && (device.width <= 600 || device.height <= 600);
      result[level === 2 ? "city" : "nearby"] = { unseenFocus: seenNow.unseenFocus, clash, underPanel, outside: pans ? [] : outside, onGround, hidden, kindsInSight, lineEnds, lines: seenNow.lines.length, controlsCovered, astray, small, underThePage, chosenLooking: seenNow.chosenLooking, tipUp: seenNow.tipUp, problems: seenNow.problems, postCrossings: seenNow.postCrossings, titles: seenNow.titles };
      if (level === 1) {
        /*
         * Every view whose district is in sight beside the page stands there as
         * a board, as at the City; one whose district is past the window's
         * edge stands where its district is, out of sight with it.
         */
        const sheet = seenNow.width <= 600;
        const shownPart = { x: 0, y: seenNow.bar, width: seenNow.panel && !sheet ? seenNow.panel.x : seenNow.width, height: seenNow.panel && sheet ? (seenNow.dock ? seenNow.dock.y : seenNow.panel.y) - seenNow.bar : seenNow.height - seenNow.bar };
        // In sight with room over its back for a board: a district at the top edge of what is seen has none.
        const seenKinds = new Set(seenNow.plots.filter((p) => overlapOf(p.box, shownPart) >= p.box.width * p.box.height * 0.15 && p.box.y - 80 >= shownPart.y && p.box.x >= shownPart.x && p.box.x + p.box.width <= shownPart.x + shownPart.width).map((p) => p.kind));
        const views = seenNow.boards.filter((b) => b.key.startsWith("place:"));
        const owed = ["period:timeline", "species:tree-of-life", "site:dig-map", "event:extinctions"].filter((one) => seenKinds.has(one.split(":")[0]));
        const missing = owed.filter((one) => !views.some((b) => b.key === `place:${one}`));
        // A phone's sheet leaves the city a strip: there a view in sight is owed its board, and none has to be.
        // On a small window (a phone, or one on its side) a board stands only where it can be read: there none is owed.
        result.nearbyNames = { names: seenNow.tags.length, astray: namesAstray(seenNow), unnamed: seenKinds ? [...seenKinds].filter((kind) => !seenNow.tags.some((t) => t.kind === kind)) : [] };
        result.nearbyViews = { districtsInSight: [...seenKinds], owed, standing: views.map((b) => b.label), missing, ok: sheet || seenNow.height <= 600 || missing.length === 0 };
      }
      if (level === 2) {
        // Every district at the City says its kind, by its plural, inside the window.
        // On a small window's City, which pans, a name the bar or the control stands over is put away until panned to: it is said all the same.
        const named = seenNow.plots.map((plot) => ({ kind: plot.kind, said: seenNow.tags.find((t) => t.kind === plot.kind)?.text ?? seenNow.namesUnder.find((t) => t.kind === plot.kind)?.text ?? null })).map((one) => ({ ...one, ok: one.said !== null && one.said.toLowerCase().includes(String(RICH_PLURALS[one.kind] ?? one.kind).toLowerCase()) }));
        result.named = { districts: named.length, unnamed: named.filter((one) => !one.ok).map((one) => one.kind) };
        // Each view's board drawn as that view: its own title and whose view it is, no two alike, no record lines.
        // The app's views: the places it declared (its worker views here), not how the kinds connect.
        const views = seenNow.boards.filter((b) => b.key.startsWith("place:"));
        const read = views.map((b) => `${b.says} · ${b.title}`);
        result.views = {
          underThePansBar: seenNow.under.filter((key) => key.startsWith("place:")),
          boards: read,
          asThemselves: views.filter((b) => b.title === b.label && /^view · /i.test(b.says ?? "") && b.lines === 0).length,
          alike: read.filter((one, i) => read.indexOf(one) !== i),
        };
      }
    }
    /*
     * THE HOME BESIDE THE CITY: at Nearby on the home the city is framed in
     * the part the page leaves it, so no district stands behind the page.
     */
    await page.goto(`${richHost.url}/?theme=dark`, { waitUntil: "load" });
    await ready(page);
    await page.keyboard.press("2");
    await restAt(page, 1, 15_000);
    await settled(page, { most: 700 });
    await page.mouse.move(2, Math.round(device.height / 2));
    await page.screenshot({ path: resolve(STRIPS, `rich-${device.width}-home-nearby.png`) });
    const home = await readRich(page);
    result.homeNames = { names: home.tags.length, astray: namesAstray(home) };
    {
      const zoom = await page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-camera-zoom") ?? 0));
      const was = HOME_NEARBY_ZOOM_AT_0_2_1[where.device] ?? null;
      result.homeScale = { zoom, at021: was };
    }
    // What the home's views show: each record a part of the page or a view in it marks, by its kind (the fixture's ids are "<kind>-<n>").
    const homeKinds = await page.evaluate(() => {
      const sheet = document.querySelector("[data-graview-one-place]");
      const ids = [];
      const read = (root) => ids.push(...[...root.querySelectorAll("[data-record], [data-graview-record]")].map((el) => el.getAttribute("data-record") ?? el.getAttribute("data-graview-record")));
      if (sheet) {
        read(sheet);
        for (const host of sheet.querySelectorAll("[data-worker-view]")) if (host.shadowRoot) read(host.shadowRoot);
      }
      return [...new Set(ids.filter(Boolean).map((id) => id.replace(/-\d+$/, "")))];
    });
    {
      const tags = home.tags.map((t) => ({ name: `the ${t.kind} name`, box: t.box }));
      const boards = home.boards.map((b) => ({ name: `“${b.label}”`, box: b.box }));
      const counts = home.rests.map((one) => ({ name: `the count ${one.text}`, box: { x: one.box.x - 2, y: one.box.y - 2, width: one.box.width + 4, height: one.box.height + 4 } }));
      result.homeClear = { clash: [...onEachOther([...tags, ...boards]), ...counts.flatMap((count) => [...tags, ...boards].filter((t) => overlapOf(t.box, count.box) > 2).map((t) => `${t.name} × ${count.name}`))], names: tags.length };
    }
    // The city's side as the one face frames it: inside the window by 8 pixels, beside the panel on a desk, and on a phone above the sheet and the level control riding on it.
    const sideOf = home.panel ? (home.width <= 600 ? { x: 8, y: home.bar + 8, width: home.width - 16, height: Math.min(home.panel.y, home.dock ? home.dock.y : home.panel.y) - home.bar - 16 } : { x: 8, y: home.bar + 8, width: home.panel.x - 16, height: home.height - home.bar - 16 }) : null;
    const viewsKinds = homeKinds.filter((kind) => home.district[kind]);
    /*
     * The home reads at a size (Graview HQ feature:f-one-face-home-nearby-reads-at-size):
     * where its views' districts cannot all stand beside the page at that
     * size, as many as can do, and the rest are a pan away. Each district
     * one of its views shows stands on the city's side, or could not stand
     * there with those that do: together they would be wider or taller than
     * the side.
     */
    const onSide = (kind) => { const tile = home.district[kind]; const mid = { x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 }; return !(overlapOf(tile, home.panel) > tile.width * tile.height * 0.15 || mid.x < sideOf.x || mid.x > sideOf.x + sideOf.width || mid.y < sideOf.y || mid.y > sideOf.y + sideOf.height); };
    const framedKinds = sideOf ? viewsKinds.filter(onSide) : [];
    const tooMany = (kind) => { const all = [...framedKinds, kind].map((one) => home.district[one]); const width = Math.max(...all.map((t) => t.x + t.width)) - Math.min(...all.map((t) => t.x)); const height = Math.max(...all.map((t) => t.y + t.height)) - Math.min(...all.map((t) => t.y)); return width > sideOf.width - 33 || height > sideOf.height - 33; };
    result.homeViews = { kinds: viewsKinds, framed: framedKinds, behind: sideOf ? viewsKinds.filter((kind) => !onSide(kind) && !tooMany(kind)) : ["no panel"] };
    /*
     * WHERE THE WHOLE CITY CANNOT STAND BESIDE THE PAGE at Nearby's furthest
     * zoom (the city says so), the home holds when every district its views
     * show stands on the city's side, nothing said stands under the page, and
     * the city is as near the middle of its side as that lets it be: its
     * middle at the side's, or one of those districts at the side's edge.
     */
    const fits = await page.evaluate(() => document.querySelector('[data-testid="one-place-city"]')?.hasAttribute("data-graview-nearby-holds-the-city") ?? false);
    const tiles = Object.values(home.district);
    /*
     * On each axis the city does not fit whole: its middle at its side's, or
     * as near as it can be — moved the rest of the way, one of the views'
     * districts would leave the side.
     */
    const axis = (lo, size) => {
      if (!tiles.length || !sideOf) return false;
      const from = Math.min(...tiles.map((t) => t[lo]));
      const to = Math.max(...tiles.map((t) => t[lo] + t[size]));
      if (from >= sideOf[lo] - 1 && to <= sideOf[lo] + sideOf[size] + 1) return true;
      const delta = sideOf[lo] + sideOf[size] / 2 - (from + to) / 2;
      if (Math.abs(delta) < 8) return true;
      return framedKinds.some((kind) => { const t = home.district[kind]; return t[lo] + delta < sideOf[lo] - 1 || t[lo] + t[size] + delta > sideOf[lo] + sideOf[size] + 1; });
    };
    const centeredOn = { x: axis("x", "width"), y: axis("y", "height") };
    const centered = centeredOn.x && centeredOn.y;
    const underPage = home.panel ? [...home.tags.map((t) => ({ name: `the ${t.kind} name`, box: t.box })), ...home.boards.filter((b) => !b.own).map((b) => ({ name: `“${b.label}”`, box: b.box }))].filter((t) => overlapOf(t.box, home.panel) > 2).map((t) => t.name) : [];
    result.home = { ...result.home, fits, centered, centeredOn, side: sideOf, city: tiles.length ? { x: Math.min(...tiles.map((t) => t.x)), y: Math.min(...tiles.map((t) => t.y)), right: Math.max(...tiles.map((t) => t.x + t.width)), bottom: Math.max(...tiles.map((t) => t.y + t.height)) } : null, underPage };
    /* THE BOARDS UNDER THE LINES: the lines' layer paints over the boards' — higher, or the same and later in the document. */
    result.boardsUnderLines = await page.evaluate(() => {
      const lines = document.querySelector('[data-testid="one-place-lines"]');
      const boards = document.querySelector('[data-testid="one-place-boards"]');
      if (!lines || !boards) return { found: false, over: false };
      const z = (el) => Number(getComputedStyle(el).zIndex) || 0;
      const later = Boolean(boards.compareDocumentPosition(lines) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { found: true, lines: z(lines), boards: z(boards), linesLater: later, over: z(lines) > z(boards) || (z(lines) === z(boards) && later) };
    });
    // Where the part the page leaves the city is too small to take the whole city in at the camera's furthest (a narrow tablet, a small phone), the city cannot help standing partly behind the page: held where it can.
    const free = home.panel ? (home.width <= 600 ? { width: home.width, height: home.panel.y - home.bar } : { width: home.panel.x, height: home.height - home.bar }) : { width: home.width, height: home.height };
    result.home = { ...result.home, behind: home.panel ? Object.entries(home.district).filter(([, tile]) => overlapOf(tile, home.panel) > tile.width * tile.height * 0.15).map(([kind]) => kind) : [], districts: Object.keys(home.district).length, free };
    /*
     * AND THERE TOO NOTHING SAID STANDS ON ANYTHING ELSE: the home's Nearby,
     * where the city is framed in the part the page leaves it — on a phone a
     * strip over the sheet — each name with its count and its problems, each
     * "+n", and each board clear of the others.
     */
    {
      const homeBoards = home.boards.filter((b) => !b.own).map((b) => ({ name: `“${b.label}”`, box: b.box }));
      const homeTags = home.tags.map((t) => ({ name: `the ${t.kind} name`, box: t.box }));
      const homeWords = [...home.tags.map((t) => ({ kind: t.kind, name: `the ${t.kind} name`, box: t.box })), ...home.rests.map((r) => ({ kind: r.kind, name: `the ${r.kind} ${r.text}`, box: r.box }))];
      result.homeClash = [...onEachOther([...homeTags, ...homeBoards]), ...touching(homeWords, homeBoards)];
    }
    result.moved = moved;
    /*
     * A DISTRICT'S PROBLEMS OPEN FROM THE CITY AND FROM NEARBY, by a press
     * and by the keyboard: the specimens break a rule (a specimen with no
     * catalog number), and their district's "⚠ n" beside its name opens the
     * problems beside the city.
     */
    /*
     * A HAND ON A BOARD MOVES THE CITY: a drag that begins on a view's board
     * pans the city by as far as the hand goes (and opens nothing), by a
     * pointer at a desk and by a finger on a phone; a press that does not
     * move opens the view.
     */
    if (device.width === 1280 || device.width === 390) {
      result.handOnABoard = [];
      // At the City, and beside the page at Nearby, where the city is the hand's as well (f-one-face-explore-city-beside-panel).
      for (const level of [2, 1]) {
      await page.goto(`${richHost.url}/formations/formation-3?theme=dark`, { waitUntil: "load" });
      await ready(page);
      await page.keyboard.press(String(level + 1));
      await restAt(page, level, 15_000);
      await settled(page, { most: 700 });
      const pick = () =>
        page.evaluate((level) => {
          // Beside the page, only what stands over the city: never under the page.
          const sheet = document.querySelector("[data-graview-one-place]").getBoundingClientRect();
          const phone = innerWidth <= 600;
          const clear = (r) => r.width > 0 && r.left > 20 && r.right < innerWidth - 20 && r.top > 120 && r.bottom < innerHeight - 140 && (level === 2 || (phone ? r.bottom < sheet.top - 20 : r.right < sheet.left - 20));
          const shown = [...document.querySelectorAll("[data-graview-board]")].filter((b) => Number(b.style.opacity || 0) > 0.9 && !b.hasAttribute("aria-current") && !b.hasAttribute("data-graview-under") && b.getAttribute("data-graview-board") !== "home");
          const boards = shown.map((b) => ({ r: b.getBoundingClientRect(), path: b.getAttribute("data-graview-board-path"), key: b.getAttribute("data-graview-board") }));
          // Where no view stands in sight beside the page, a district's name: a drag begun there pans too.
          const names = [...document.querySelectorAll("[data-graview-district-open]")].filter((el) => getComputedStyle(el).visibility !== "hidden").map((b) => ({ r: b.getBoundingClientRect(), path: null, key: `name:${b.getAttribute("data-graview-district-open")}` }));
          const one = [...boards, ...names].find(({ r }) => clear(r));
          if (!one) return null;
          const tile = document.querySelector('[data-testid="one-place-city"] [data-graview-plot] .graview-plot-tile')?.getBoundingClientRect();
          return { key: one.key, path: one.path, x: one.r.left + one.r.width / 2, y: one.r.top + one.r.height / 2, tile: tile ? { x: tile.left, y: tile.top } : null };
        }, level);
      const before = await pick();
      const by = { x: 90, y: 40 };
      const touch = device.width <= 600;
      if (before) {
        if (!touch) {
          await page.mouse.move(before.x, before.y);
          await page.mouse.down();
          for (let i = 1; i <= 10; i++) await page.mouse.move(before.x + (by.x * i) / 10, before.y + (by.y * i) / 10);
          await page.mouse.up();
        } else {
          // A finger's drag, as the page hears it: pointer events of a touch, on the board it began on.
          await page.evaluate(({ key, x, y, by }) => {
            const el = key.startsWith("name:") ? document.querySelector(`[data-graview-district-open="${CSS.escape(key.slice(5))}"]`) : document.querySelector(`[data-graview-board="${CSS.escape(key)}"]`);
            const at = (type, dx, dy) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x + dx, clientY: y + dy }));
            at("pointerdown", 0, 0);
            for (let i = 1; i <= 10; i++) at("pointermove", (by.x * i) / 10, (by.y * i) / 10);
            at("pointerup", by.x, by.y);
            el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x + by.x, clientY: y + by.y }));
          }, { key: before.key, x: before.x, y: before.y, by });
        }
        await page.waitForTimeout(700);
      }
      const after = await page.evaluate(() => {
        const tile = document.querySelector('[data-testid="one-place-city"] [data-graview-plot] .graview-plot-tile')?.getBoundingClientRect();
        return { tile: tile ? { x: tile.left, y: tile.top } : null, url: location.pathname, level: Number(document.querySelector("[data-graview-one-place]")?.getAttribute("data-graview-one-place")) };
      });
      const panned = before?.tile && after.tile ? { x: Math.round(after.tile.x - before.tile.x), y: Math.round(after.tile.y - before.tile.y) } : null;
      // And a press that does not move: the view opens, beside the city.
      const press = await pick();
      if (press) {
        if (touch) await page.touchscreen.tap(press.x, press.y);
        else await page.mouse.click(press.x, press.y);
        await page.waitForTimeout(400);
        await restAt(page, 1, 15_000).catch(() => {});
      }
      const opened = { url: new URL(page.url()).pathname, level: await levelOf(page), wanted: press?.path ?? press?.key ?? null };
      // A district's name opens its kind's list: the address names the kind.
      const openedIt = Boolean(press) && (press.path ? opened.url.endsWith(press.path.split("?")[0]) : !opened.url.endsWith("/formations/formation-3") && opened.url.includes(press.key.slice("name:".length)));
      result.handOnABoard.push({ at: level === 2 ? "City" : "Nearby", how: touch ? "touch" : "pointer", from: before?.key ?? null, panned, by, stayed: after.url.endsWith("/formations/formation-3") && after.level === level, opened, ok: Boolean(before && panned && Math.abs(panned.x - by.x) <= 8 && Math.abs(panned.y - by.y) <= 8 && after.url.endsWith("/formations/formation-3") && after.level === level && openedIt && opened.level === 1) });
      }
    }
    /*
     * AFTER A HAND'S PAN AT NEARBY, TOO: the city dragged under the page and
     * the bar, nothing of its own — a district's controls, a board — stands
     * under the bar, the page or the level control.
     */
    if (device.width === 1280) {
      await page.goto(`${richHost.url}/formations/formation-3?theme=dark`, { waitUntil: "load" });
      await ready(page);
      await page.keyboard.press("2");
      await restAt(page, 1, 15_000);
      await settled(page, { most: 500 });
      await page.mouse.move(300, 420);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(300 + i * 40, 420 - i * 22);
      await page.mouse.up();
      await page.waitForTimeout(900);
      const panned = await readRich(page);
      const keep = [{ name: "the bar", box: { x: 0, y: 0, width: panned.width, height: panned.bar } }, ...(panned.panel ? [{ name: "the page", box: panned.panel }] : []), ...(panned.dock ? [{ name: "the level control", box: panned.dock }] : [])];
      const things = [...panned.controls.map((c) => ({ name: c.what, box: c.box })), ...panned.boards.filter((b) => !b.own).map((b) => ({ name: `“${b.label}”`, box: b.box }))];
      result.panned = things.flatMap((t) => keep.filter((k) => overlapOf(t.box, k.box) > 1).map((k) => `${t.name} under ${k.name}`));
    }
    if (device.width === 1280) {
      const opens = [];
      // And from the problems page itself, beside the city: the chip narrows the page it is on.
      for (const [from, how, start] of [[2, "pointer", "/specimens"], [2, "keyboard", "/specimens"], [1, "pointer", "/specimens"], [1, "keyboard", "/specimens"], [1, "pointer", "/problems"]]) {
        await page.goto(`${richHost.url}${start}?theme=dark`, { waitUntil: "load" });
        await ready(page);
        await page.keyboard.press(String(from + 1));
        await restAt(page, from, 15_000);
        await settled(page, { most: 500 });
        const chip = page.locator('[data-graview-district-problems="specimen"]');
        const there = await chip.isVisible().catch(() => false);
        if (there) {
          if (how === "pointer") await chip.click();
          else {
            await chip.focus();
            await page.keyboard.press("Enter");
          }
          /*
           * Until the problems page has drawn beside the city. From Nearby the
           * level does not change, so resting there said nothing: on a CPU four
           * times slower the page was read while its route still drew, and
           * said whose problems it lists as no one's (run 44339134933).
           */
          await page.waitForFunction(() => document.querySelector("[data-graview-one-place] [data-graview-problems-of]") !== null, undefined, { timeout: 15_000 }).catch(() => {});
          await restAt(page, 1, 15_000).catch(() => {});
        }
        // What the page beside the city lists: whose problems it says it is, and the kind of every record a problem there names.
        const listed = await page.evaluate(() => {
          const sheet = document.querySelector("[data-graview-one-place]");
          return {
            of: sheet?.querySelector("[data-graview-problems-of]")?.getAttribute("data-graview-problems-of") ?? null,
            // Each problem listed, and whether it names a specimen among the records it links.
            named: [...(sheet?.querySelectorAll("main [data-graview-problem]") ?? [])].map((one) => ([...one.querySelectorAll("a[href]")].some((a) => new URL(a.href).pathname.split("/").at(-2) === "specimens") ? "specimens" : "another kind")),
          };
        });
        const at = new URL(page.url());
        opens.push({ from: from === 2 ? "City" : "Nearby", how, start, there, url: at.pathname, kind: at.searchParams.get("kind"), level: await levelOf(page), ...listed });
      }
      result.problemsOpen = opens;
    }
    // A second visit, in the same browser: the legend still closed; the Key opens it; and once opened, the visit after finds it open.
    await page.goto(`${richHost.url}/formations/formation-3?theme=dark`, { waitUntil: "load" });
    await ready(page);
    await press(page, '[data-testid="altitude-stop-2"]');
    await restAt(page, 2, 15_000);
    const again = await page.evaluate(() => Boolean(document.querySelector('[data-testid="altitude-key-pane"]')));
    await press(page, '[data-testid="altitude-key"]');
    await page.waitForTimeout(200);
    const opened = await page.evaluate(() => ({ pane: Boolean(document.querySelector('[data-testid="altitude-key-pane"]')), expanded: document.querySelector('[data-testid="altitude-key"]')?.getAttribute("aria-expanded") }));
    await page.reload({ waitUntil: "load" });
    await ready(page);
    await press(page, '[data-testid="altitude-stop-2"]');
    await restAt(page, 2, 15_000);
    const keptOpen = await page.evaluate(() => Boolean(document.querySelector('[data-testid="altitude-key-pane"]')));
    result.legend = { firstVisit: legendAt, secondVisit: again, opened, keptOpen };
  } catch (error) {
    result.error = String(error?.message ?? error);
  }
  await context.close().catch(() => {});
  const city = result.city ?? { clash: ["not read"], underPanel: [], outside: [], problems: [] };
  const nearby = result.nearby ?? { clash: ["not read"], underPanel: [], outside: [], problems: [] };
  seen.richClear.push({ where, city: { clash: city.clash, outside: city.outside, onGround: city.onGround }, nearby: { clash: nearby.clash, underPanel: nearby.underPanel, outside: nearby.outside, onGround: nearby.onGround }, homeNearby: { clash: result.homeClash ?? null }, error: result.error, ok: !result.error && city.clash.length === 0 && city.outside.length === 0 && city.onGround.length === 0 && nearby.clash.length === 0 && nearby.underPanel.length === 0 && nearby.outside.length === 0 && nearby.onGround.length === 0 && Array.isArray(result.homeClash) && result.homeClash.length === 0 });
  // A desk's Nearby draws the formation page's lines: there are some to hold, and a run with none fails.
  const roomy = device.width >= 1000 && device.height > 600;
  seen.richRecords.push({ where, hidden: nearby.hidden, districtsInSight: nearby.kindsInSight, lines: nearby.lines, lineEndsNotOnABuilding: nearby.lineEnds, ok: !result.error && nearby.hidden?.length === 0 && (nearby.kindsInSight?.length ?? 0) >= 1 && (!roomy || nearby.lines > 0) && nearby.lineEnds?.length === 0 });
  seen.richNamesBeside.push({ where, home: result.homeNames, page: result.nearbyNames, ok: Boolean(result.homeNames && result.nearbyNames && result.homeNames.names > 0 && result.nearbyNames.names > 0 && result.homeNames.astray.length === 0 && result.nearbyNames.astray.length === 0) });
  seen.richHomeScale.push({ where, ...result.homeScale, ok: Boolean(result.homeScale && result.homeScale.at021 !== null && result.homeScale.zoom >= result.homeScale.at021 - 0.002) });
  seen.richNearbyViews.push({ where, ...result.nearbyViews, ok: Boolean(result.nearbyViews?.ok) });
  seen.richControls.push({ where, city: city.controlsCovered, nearby: nearby.controlsCovered, afterAPan: result.panned, ok: !result.error && city.controlsCovered?.length === 0 && nearby.controlsCovered?.length === 0 && (result.panned?.length ?? 0) === 0 });
  seen.richNamed.push({ where, ...result.named, ok: Boolean(result.named && result.named.districts === Object.keys(RICH_PLURALS).length && result.named.unnamed.length === 0) });
  seen.richWords.push({ where, city: city.problems, nearby: nearby.problems, ok: !result.error && city.problems.length === 0 && nearby.problems.length === 0 });
  // Every board's title at the Map and at Nearby breaks between words, never inside one: each title, the lines it was drawn on.
  const split = (titles) => (titles ?? []).filter((one) => one.split).map((one) => ({ title: one.title, lines: one.lines }));
  seen.titleSplits.push({ where, titles: { city: city.titles?.length ?? 0, nearby: nearby.titles?.length ?? 0 }, city: split(city.titles), nearby: split(nearby.titles), drawn: [...new Set([...(city.titles ?? []), ...(nearby.titles ?? [])].filter((one) => one.lines.length > 1).map((one) => one.lines.join(" / ")))], error: result.error, ok: !result.error && (city.titles?.length ?? 0) > 0 && split(city.titles).length === 0 && split(nearby.titles).length === 0 });
  seen.richLegend.push({ where, ...result.legend, ok: Boolean(result.legend && result.legend.firstVisit.every((open) => !open) && !result.legend.secondVisit && result.legend.opened.pane && result.legend.opened.expanded === "true" && result.legend.keptOpen) });
  seen.richSmooth.push({ where, moves: result.moved, ok: Boolean(result.moved?.length === 2 && result.moved.every((one) => one.leaps.length === 0)) });
  seen.richFocusSeen.push({ where, city: city.unseenFocus, nearby: nearby.unseenFocus, ok: !result.error && city.unseenFocus?.length === 0 && nearby.unseenFocus?.length === 0 });
  if (result.handOnABoard?.length === 2) for (const one of result.handOnABoard) seen.richHand.push({ where, ...one });
  else if (device.width === 1280 || device.width === 390) seen.richHand.push({ where, error: result.error, ok: false });
  if (result.problemsOpen) seen.richProblems.push({ where, opens: result.problemsOpen, ok: result.problemsOpen.every((one) => one.there && one.url.endsWith("/problems") && one.level === 1) });
  // The specimens' "⚠ n" opens the problems narrowed to specimens: the page says so, and every problem it lists names a specimen.
  if (result.problemsOpen) seen.richProblemsOfKind.push({ where, opens: result.problemsOpen.map(({ from, how, start, kind, of, named }) => ({ from, how, start, kind, of, named: [...new Set(named)] })), ok: result.problemsOpen.every((one) => one.there && one.kind === "specimen" && one.of === "specimen" && one.named.length > 0 && one.named.every((plural) => plural === "specimens")) });
  /*
   * A board's post never runs across a district's name, at the City and
   * beside a page. Across another board it runs only where no place by its
   * district stands clear of every board, name and ground (held by the
   * placement's own tests), and there the board is what is seen where they
   * cross: the post is drawn under it, never over its words.
   */
  const acrossNames = [...(city.postCrossings ?? []), ...(nearby.postCrossings ?? [])].filter((one) => one.under === null);
  seen.richPosts.push({ where, acrossNames, error: result.error, ok: !result.error && Array.isArray(city.postCrossings) && Array.isArray(nearby.postCrossings) && acrossNames.length === 0 });
  const crossingBoards = [...(city.postCrossings ?? []), ...(nearby.postCrossings ?? [])].filter((one) => one.under !== null);
  seen.richPostsUnder.push({ where, crossings: crossingBoards, error: result.error, ok: !result.error && crossingBoards.every((one) => one.under) });
  seen.richOwnDistrict.push({ where, city: city.astray, nearby: nearby.astray, pageCoversADistrict: nearby.underThePage, ok: !result.error && city.astray?.length === 0 && nearby.astray?.length === 0 && (where.device !== "1280×800" || (nearby.underThePage?.length ?? 0) > 0) });
  // On a small window (a phone, or one on its side) a board's words are never smaller than 9 pixels: the City pans rather than shrink them, and beside a page a board stands only where it can be read.
  const small = device.width <= 600 || device.height <= 600;
  seen.richLegible.push({ where, city: city.small, nearby: nearby.small, ok: !result.error && (!small || (city.small?.length === 0 && nearby.small?.length === 0)) });
  seen.richHomeClear.push({ where, ...result.homeClear, ok: Boolean(result.homeClear && result.homeClear.names > 0 && result.homeClear.clash.length === 0) });
  // A desk's Nearby draws lines from the formation's page: there are some to hold. A small window may draw none.
  seen.richPanelCrossings.push({ where, ...result.panelCrossings, error: result.error, ok: Boolean(result.panelCrossings && (device.width < 1000 || result.panelCrossings.pieces > 0) && result.panelCrossings.crossings.length === 0) });
  seen.richHomeViews.push({ where, ...result.homeViews, ok: Boolean(result.homeViews && result.homeViews.framed.length > 0 && result.homeViews.behind.length === 0) });
  seen.richBoardsUnder.push({ where, ...result.boardsUnderLines, ok: Boolean(result.boardsUnderLines?.over) });
  // Where the whole city stands beside the page, no district is behind it; where it cannot, the home's views' districts are on the city's side, nothing said is under the page, and the city is as near the middle as that allows.
  seen.richHomeNearby.push({ where, ...result.home, ok: Boolean(result.home && result.home.districts > 0 && (result.home.fits ? result.home.behind.length === 0 : (result.homeViews?.behind.length ?? 1) === 0 && result.home.underPage.length === 0 && result.home.centered)) });
  seen.richOneLevel.push({ where, nearby: { chosen: nearby.chosenLooking, tip: nearby.tipUp }, city: { chosen: city.chosenLooking, tip: city.tipUp }, ok: !result.error && nearby.chosenLooking?.length === 1 && city.chosenLooking?.length === 1 && nearby.tipUp?.length === 0 && city.tipUp?.length === 0 });
  seen.richViews.push({ where, ...result.views, ok: Boolean(result.views && result.views.boards.length + (device.width <= 600 || device.height <= 600 ? result.views.underThePansBar.length : 0) === 4 && result.views.asThemselves === result.views.boards.length && result.views.alike.length === 0) });
}

/*
 * A RECORD OPENED IN THE CITY IS LIT WHERE IT STANDS. Nick pressed a
 * record's building at Nearby: it was chosen, but its building moved to its
 * district's top corner, the others laid out again around it, the rest of
 * the city faded, and a line's words floated over the city — where loading
 * that record's page fresh lit it in place with nothing faded. Here a
 * species' page goes to Nearby, another species' building is pressed, and
 * then one of the records its page links to is pressed in the page beside
 * the city: each time the district's buildings stand where they stood (read
 * in the district's own ground, so a camera's move to a record out of sight
 * is not counted) — and for the press, with the building in sight, every
 * building of the district, the pressed one too, keeps its box on the
 * screen, x, y, width and height, within a pixel (the lit state changes no
 * geometry: it is a color and an outline, never a lift or a camera move) — what
 * is faded is what a fresh load of that page fades, no line's words stand
 * over the city, and the record opened is the one lit.
 */
/*
 * ON A PHONE, ONE RISER A DISTRICT, AND NO LINE ACROSS WORDS (Graview
 * Cloud's Deep Time, Cretaceous at Nearby on a 390 phone: each row's line
 * rose up the sheet's right edge on its own, ten verticals side by side,
 * and the first row's lines ran across "Connected · 59" and a group's
 * label). A period's page here has the same groups: a label over each row
 * of pills. Each line's straight pieces inside the sheet cross no words the
 * page draws (a heading, a label: text not part of a record's own pill),
 * and the lines into one district go up the sheet as one.
 */
async function richPhoneLines(browser, device) {
  const where = { device: `${device.width}×${device.height}` };
  const context = await browser.newContext({ viewport: device, colorScheme: "dark", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`rich phone lines ${where.device}: ${error.message}`));
  try {
    await page.goto(`${richHost.url}/periods/period-18?theme=dark`, { waitUntil: "load" });
    await ready(page);
    await page.keyboard.press("2");
    await restAt(page, 1, 15_000);
    await settled(page, { most: 900 });
    await page.screenshot({ path: resolve(STRIPS, `rich-${device.width}-period-nearby.png`) });
    const read = await page.evaluate(() => {
      const sheet = document.querySelector("[data-graview-one-place]");
      const panel = sheet?.getBoundingClientRect();
      if (!sheet || !panel) return null;
      const PARTS = "a[href], [data-graview-record], [data-record], [data-graview-pick], button";
      // Every line of words the page draws in sight, outside a record's own part: a heading, a group's label, a sentence.
      const words = [];
      const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim() || node.parentElement?.closest(PARTS)) continue;
        if (getComputedStyle(node.parentElement).visibility === "hidden") continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (r.width < 2 || r.height < 2 || r.bottom < panel.top || r.top > panel.bottom) continue;
          words.push({ text: node.textContent.trim().slice(0, 24), x: r.left, y: Math.max(r.top, panel.top), width: r.width, height: Math.min(r.bottom, panel.bottom) - Math.max(r.top, panel.top) });
        }
      }
      const across = [];
      const risers = {};
      let lines = 0;
      for (const g of document.querySelectorAll("[data-graview-line]")) {
        const key = g.getAttribute("data-graview-line");
        const points = [];
        for (const [, cmd, rest] of (g.querySelector("path")?.getAttribute("d") ?? "").matchAll(/([MLQ])([^MLQ]*)/g)) {
          if (cmd === "Q") break;
          const [x, y] = rest.trim().split(/[ ,]+/).map(Number);
          points.push({ cmd, x, y });
        }
        lines++;
        // The district it goes into: a gathered line's, or its record's kind (the fixture's ids are "<kind>-<n>").
        const kind = (g.getAttribute("data-graview-line-gathered") ?? "").replace(/^kind:/, "") || key.replace(/^kind:/, "").replace(/-\d+$/, "");
        for (let i = 1; i < points.length; i++) {
          if (points[i].cmd !== "L") continue;
          const a = points[i - 1];
          const b = points[i];
          // A riser: a piece that comes up to the sheet's top edge.
          if (Math.abs(b.y - panel.top) <= 2 && Math.abs(b.x - a.x) < 0.5 && a.y > b.y + 4) (risers[kind] ??= new Set()).add(Math.round(b.x * 2) / 2);
          for (const w of words) {
            for (let t = 0; t <= 1; t += 0.02) {
              const x = a.x + (b.x - a.x) * t;
              const y = a.y + (b.y - a.y) * t;
              if (x > w.x + 0.5 && x < w.x + w.width - 0.5 && y > w.y + 0.5 && y < w.y + w.height - 0.5) {
                across.push(`${key} across “${w.text}”`);
                break;
              }
            }
          }
        }
      }
      return { lines, words: words.length, across: [...new Set(across)], risers: Object.fromEntries(Object.entries(risers).map(([kind, xs]) => [kind, xs.size])) };
    });
    const many = read ? Object.entries(read.risers).filter(([, n]) => n > 1).map(([kind, n]) => `${kind}: ${n} risers`) : ["nothing read"];
    return { where, ...read, many, ok: Boolean(read && read.lines >= 4 && read.words > 0 && read.across.length === 0 && many.length === 0) };
  } catch (error) {
    return { where, ok: false, error: String(error?.message ?? error) };
  } finally {
    await context.close().catch(() => {});
  }
}

const RECORD_FROM = "species-1";
/** Every building of one district, where it stands on its own ground (its tile's corners as the frame), what of the city is faded, and the words over the city. */
const readDistrict = (page, kind) =>
  page.evaluate((kind) => {
    const city = document.querySelector('[data-testid="one-place-city"]');
    const tile = city?.querySelector(`[data-graview-plot="kind:${CSS.escape(kind)}"] .graview-plot-tile`);
    const corners = (tile?.getAttribute("points") ?? "").trim().split(/\s+/).map((pair) => pair.split(",").map(Number));
    // The diamond's top, right and left corners: the district's own two axes.
    const top = corners.reduce((a, b) => (b[1] < a[1] ? b : a), [0, Infinity]);
    const right = corners.reduce((a, b) => (b[0] > a[0] ? b : a), [-Infinity, 0]);
    const left = corners.reduce((a, b) => (b[0] < a[0] ? b : a), [Infinity, 0]);
    const u = [right[0] - top[0], right[1] - top[1]];
    const v = [left[0] - top[0], left[1] - top[1]];
    const det = u[0] * v[1] - u[1] * v[0] || 1;
    const onGround = (x, y) => {
      const dx = x - top[0];
      const dy = y - top[1];
      return [Math.round(((dx * v[1] - dy * v[0]) / det) * 1000) / 1000, Math.round(((u[0] * dy - u[1] * dx) / det) * 1000) / 1000];
    };
    const at = {};
    /*
     * And each one's box as its district has it: from the district's tile,
     * in pixels of the tile as it was first read — a camera that moves or
     * zooms moves the whole district, which is no re-layout.
     */
    const boxes = {};
    const plate = tile?.getBoundingClientRect();
    const unit = plate && plate.width > 0 ? plate.width : 1;
    for (const b of city?.querySelectorAll(`[data-graview-plot="kind:${CSS.escape(kind)}"] [data-graview-building]`) ?? []) {
      const r = b.getBoundingClientRect();
      boxes[b.getAttribute("data-graview-building")] = plate ? [(r.left - plate.left) / unit, (r.top - plate.top) / unit, r.width / unit, r.height / unit] : [r.left, r.top, r.width, r.height];
    }
    // Where every building stands on the screen, and the city's side of the window: whether a framing had anything to bring into sight.
    const panelBox = document.querySelector("[data-graview-one-place]")?.getBoundingClientRect();
    const onScreen = {};
    for (const b of city?.querySelectorAll("[data-graview-building]") ?? []) {
      const r = b.getBoundingClientRect();
      onScreen[b.getAttribute("data-graview-building")] = [r.left, r.top, r.width, r.height];
    }
    const side = { left: 0, top: document.querySelector('[data-testid="one-place-bar"]')?.getBoundingClientRect().bottom ?? 0, right: panelBox ? panelBox.left : innerWidth, bottom: innerHeight };
    const ends = [...document.querySelectorAll("[data-graview-line]")].map((g) => g.getAttribute("data-graview-line"));
    for (const b of city?.querySelectorAll(`[data-graview-plot="kind:${CSS.escape(kind)}"] [data-graview-building]`) ?? []) {
      // Where it meets the ground: its left face's lowest corner, as the plot draws it (a lift is a translate, not its points).
      const pts = (b.querySelector(".graview-iso-left")?.getAttribute("points") ?? "").trim().split(/\s+/).map((pair) => pair.split(",").map(Number));
      const foot = pts.reduce((a, p) => (p[1] > a[1] ? p : a), [0, -Infinity]);
      at[b.getAttribute("data-graview-building")] = onGround(foot[0], foot[1]);
    }
    let faded = 0;
    for (const b of city?.querySelectorAll("[data-graview-building]") ?? []) {
      let o = 1;
      for (let el = b; el && el !== city; el = el.parentElement) o *= Number(getComputedStyle(el).opacity);
      if (o < 0.95) faded++;
    }
    const words = [...document.querySelectorAll(".graview-record-link-said")].filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden").map((el) => el.textContent);
    const lit = [...(city?.querySelectorAll("[data-graview-building][data-graview-here]") ?? [])].map((b) => b.getAttribute("data-graview-building"));
    const chosenOnTheScene = [...(city?.querySelectorAll("[data-graview-building][data-graview-selected]") ?? [])].map((b) => b.getAttribute("data-graview-building"));
    return { at, boxes, unit, onScreen, side, ends, faded, words, lit, chosenOnTheScene, url: location.pathname, level: Number(document.querySelector("[data-graview-one-place]")?.getAttribute("data-graview-one-place")) };
  }, kind);
/** What of a district moved or changed its size within the district by more than a pixel of its tile as first read: x, y, width or height. */
const reshaped = (before, after, unit = 1) => Object.keys(before).filter((id) => after[id] && before[id].some((v, i) => Math.abs(after[id][i] - v) * unit > 1)).map((id) => `${id} ${before[id].map((v) => (v * unit).toFixed(1)).join(",")} → ${after[id].map((v) => (v * unit).toFixed(1)).join(",")}`);
/** Whether, before it was opened, the record's building, every record it is connected to and every building its page draws a line to stood in the city's side: then the camera had nothing to bring into sight. */
const neighborsOf = (id) => deepTimeSeed.edges.flatMap((edge) => (edge.from === id ? [edge.to] : edge.to === id ? [edge.from] : []));
const allInSight = (before, after, opened) => [opened, ...neighborsOf(opened), ...after.ends].every((id) => { const box = before.onScreen[id]; return box && box[0] >= before.side.left && box[1] >= before.side.top && box[0] + box[2] <= before.side.right && box[1] + box[3] <= before.side.bottom; });
/** Whether the camera moved: any building's box on the screen changed by more than a pixel. */
const cameraMoved = (before, after) => Object.keys(before.onScreen).some((id) => after.onScreen[id] && before.onScreen[id].some((v, i) => Math.abs(after.onScreen[id][i] - v) > 1));
/** What of a district moved, in its own ground's measure. */
const movedIn = (before, after) => Object.keys(before).filter((id) => after[id] && Math.hypot(after[id][0] - before[id][0], after[id][1] - before[id][1]) > 0.02);
/** The most buildings faded in any one frame from now until it is read: a fade that comes and goes is a fade. */
const watchFading = (page) =>
  page.evaluate(() => {
    window.__mostFaded = 0;
    window.__fadeWatch = true;
    const tick = () => {
      if (!window.__fadeWatch) return;
      const city = document.querySelector('[data-testid="one-place-city"]');
      let faded = 0;
      for (const b of city?.querySelectorAll("[data-graview-building]") ?? []) {
        // As seen: its own opacity and every one it is drawn inside.
        let o = 1;
        for (let el = b; el && el !== city; el = el.parentElement) o *= Number(getComputedStyle(el).opacity);
        if (o < 0.95) faded++;
      }
      window.__mostFaded = Math.max(window.__mostFaded, faded);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
const mostFaded = (page) => page.evaluate(() => ((window.__fadeWatch = false), window.__mostFaded));

async function recordInPlace(browser) {
  const where = { device: "1280×800", how: "pointer" };
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "dark" });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`record in place: ${error.message}`));
  const runs = [];
  try {
    const nearby = async (path) => {
      await page.goto(`${richHost.url}${path}?theme=dark`, { waitUntil: "load" });
      await ready(page);
      await page.keyboard.press("2");
      await restAt(page, 1, 15_000);
      await settled(page, { most: 700 });
    };
    await nearby(`/species/${RECORD_FROM}`);
    // A building of another species, pressed where it stands: one nothing else stands over, beside the page.
    const target = await page.evaluate((from) => {
      const panel = document.querySelector("[data-graview-one-place]").getBoundingClientRect();
      for (const b of document.querySelectorAll('[data-testid="one-place-city"] [data-graview-plot="kind:species"] [data-graview-building]')) {
        if (b.getAttribute("data-graview-building") === from) continue;
        const r = b.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height * 0.6;
        if (x < 20 || x > panel.left - 20 || y < 80 || y > innerHeight - 120) continue;
        if (document.elementFromPoint(x, y)?.closest('[data-testid="one-place-city"]')) return { id: b.getAttribute("data-graview-building"), x, y };
      }
      return null;
    }, RECORD_FROM);
    const before = await readDistrict(page, "species");
    if (target) {
      await watchFading(page);
      await page.mouse.click(target.x, target.y);
      await page.waitForTimeout(300);
      await restAt(page, 1, 15_000).catch(() => {});
      await page.waitForTimeout(900);
      const after = await readDistrict(page, "species");
      const most = await mostFaded(page);
      await nearby(`/species/${target.id}`);
      const fresh = await readDistrict(page, "species");
      const stays = allInSight(before, after, target.id);
      runs.push({ by: "a press on its building", opened: target.id, landed: after.url, moved: movedIn(before.at, after.at), inItsDistrict: reshaped(before.boxes, after.boxes, before.unit), everythingInSight: stays, cameraMoved: cameraMoved(before, after), lit: after.lit, chosenOnTheScene: after.chosenOnTheScene, faded: { afterThePress: after.faded, mostWhileItMoved: most, freshLoad: fresh.faded }, words: after.words, freshMoved: movedIn(after.at, fresh.at) });
    } else runs.push({ by: "a press on its building", error: "no building of another species to press" });
    // And a link in the page beside the city: one of the records the species' page links to.
    await nearby(`/species/${RECORD_FROM}`);
    const link = await page.evaluate(() => {
      const button = document.querySelector("[data-graview-connected-box] [data-graview-record]");
      return button ? button.getAttribute("data-graview-record") : null;
    });
    const linkKind = link ? await page.evaluate((id) => document.querySelector(`[data-graview-building="${CSS.escape(id)}"]`)?.closest("[data-graview-plot]")?.getAttribute("data-graview-plot")?.replace(/^kind:/, "") ?? null, link) : null;
    if (link && linkKind) {
      const beforeLink = await readDistrict(page, linkKind);
      await watchFading(page);
      await page.locator(`[data-graview-connected-box] [data-graview-record="${link}"]`).first().click();
      await page.waitForTimeout(300);
      await restAt(page, 1, 15_000).catch(() => {});
      await page.waitForTimeout(900);
      const after = await readDistrict(page, linkKind);
      const most = await mostFaded(page);
      const path = new URL(page.url()).pathname;
      await nearby(path);
      const fresh = await readDistrict(page, linkKind);
      runs.push({ by: "a link in the page", opened: link, landed: after.url, moved: movedIn(beforeLink.at, after.at), lit: after.lit, chosenOnTheScene: after.chosenOnTheScene, faded: { afterThePress: after.faded, mostWhileItMoved: most, freshLoad: fresh.faded }, words: after.words, freshMoved: movedIn(after.at, fresh.at) });
    } else runs.push({ by: "a link in the page", error: "no linked record with a building beside the page" });
  } catch (error) {
    runs.push({ error: String(error?.message ?? error) });
  }
  await context.close().catch(() => {});
  for (const run of runs) {
    const done = !run.error;
    // The camera may move to frame what the record is connected to (Nearby's framing); it stays only where all of that already stood in sight.
    seen.recordInPlace.push({ where, ...run, ok: done && run.landed.endsWith(`/${run.opened}`) && run.moved.length === 0 && (run.inItsDistrict ?? []).length === 0 && !(run.everythingInSight && run.cameraMoved) && run.freshMoved.length === 0 && run.lit.includes(run.opened) && run.chosenOnTheScene.length === 0 });
    seen.oneRuleFades.push({ where, by: run.by, faded: run.faded, error: run.error, ok: done && run.faded.afterThePress === run.faded.freshLoad && run.faded.mostWhileItMoved <= run.faded.freshLoad });
    seen.noWordsAfterPress.push({ where, by: run.by, words: run.words, error: run.error, ok: done && run.words.length === 0 });
  }
}

/*
 * THE PAGE IS DRAWN ONCE. With the one face on, its part is fetched as the
 * page first draws, and it arrived some 300 ms later: the page and its bar
 * drawn again as new elements, and a press, the keyboard and a word typed
 * in that time lost. Here its part is held back a while, as a slow network
 * would; meanwhile the keyboard goes into Find and a word is typed there,
 * which goes to what it finds; once the one face has come, that page's
 * main, the bar and Find are the same elements, the keyboard still in Find,
 * the word as typed, the page in the one face's sheet and the bar in its
 * slot.
 */
async function drawnOnce(browser) {
  const where = { device: "1280×800" };
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`drawn once: ${error.message}`));
  let held = 0;
  // The one face's part, told by what it draws: held back 2.5 s.
  await page.route("**/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes("data-graview-one-place") && body.includes("one-place-bar")) {
      held++;
      await new Promise((resolve) => setTimeout(resolve, 2_500));
    }
    await route.fulfill({ response, body });
  });
  const result = { where };
  try {
    await page.goto(`${richHost.url}/species/${RECORD_FROM}`, { waitUntil: "commit" });
    await page.waitForSelector("[data-graview-app-bar]", { timeout: 30_000 });
    const meanwhile = await page.evaluate(async () => {
      const arriving = document.documentElement.hasAttribute("data-graview-one-face-arriving") && !document.querySelector("[data-graview-one-place]");
      const bar = document.querySelector("[data-graview-app-bar]");
      if (bar) bar.__drawnOnce = 1;
      // Find, as a person reaches it: its box, or the button that opens it.
      let find = bar?.querySelector('[data-testid="app-find"] input, input[data-testid="nav-find"], input[type="search"]');
      if (!find || find.getClientRects().length === 0) {
        // Put away until asked for, as ⌘K asks (Graview HQ feature:f-one-menu-as-drawn).
        bar?.dispatchEvent(new CustomEvent("graview:open-find"));
        // Until the bar has drawn it over the row: a box still put away takes no keyboard.
        for (let wait = 0; wait < 40; wait++) {
          await new Promise((resolve) => setTimeout(resolve, 25));
          if (bar?.querySelector('[data-testid="app-find"] input, input[data-testid="nav-find"], input[type="search"]')?.getClientRects().length) break;
        }
        find = bar?.querySelector('[data-testid="app-find"] input, input[data-testid="nav-find"], input[type="search"]');
      }
      if (find) find.__drawnOnce = 1;
      find?.focus();
      return { arriving, find: Boolean(find), focused: document.activeElement === find };
    });
    if (meanwhile.find) await page.keyboard.type("fern", { delay: 20 });
    // A word in Find goes to what it finds: that page, drawn while the one face is still on its way, is the page that has to stay.
    await page.waitForTimeout(300);
    const stillArriving = await page.evaluate(() => {
      const main = document.querySelector("main");
      if (main) main.__drawnOnce = 1;
      return document.documentElement.hasAttribute("data-graview-one-face-arriving") && !document.querySelector("[data-graview-one-place]");
    });
    meanwhile.stillArriving = stillArriving;
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-graview-one-face-arriving") && document.querySelector("[data-graview-one-place]"), null, { timeout: 30_000 });
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => {
      const main = document.querySelector("main");
      const bar = document.querySelector("[data-graview-app-bar]");
      const active = document.activeElement;
      return {
        sameMain: main?.__drawnOnce === 1,
        sameBar: bar?.__drawnOnce === 1,
        keyboardInFind: active?.__drawnOnce === 1,
        typed: active instanceof HTMLInputElement ? active.value : null,
        inTheSheet: Boolean(main && document.querySelector("[data-graview-one-place]")?.contains(main)),
        barInTheSlot: Boolean(bar && document.querySelector('[data-testid="one-place-bar"]')?.contains(bar)),
        mains: document.querySelectorAll("main").length,
      };
    });
    Object.assign(result, { heldBack: held, meanwhile, after });
  } catch (error) {
    result.error = String(error?.message ?? error);
  }
  await context.close().catch(() => {});
  const a = result.after;
  seen.drawnOnce.push({ ...result, ok: Boolean(!result.error && result.heldBack > 0 && result.meanwhile?.arriving && result.meanwhile.stillArriving && result.meanwhile.find && a?.sameMain && a.sameBar && a.keyboardInFind && a.typed === "fern" && a.inTheSheet && a.barInTheSlot && a.mains === 1) });
}

/*
 * AN OPEN MENU STAYS OPEN AS THE ONE FACE ARRIVES. The page and its bar
 * move into the one face's sheet when its part comes, and a browser that
 * moves an element by taking it out of the page closed whatever stood open
 * in the top layer under it: the app menu, opened from the mark while the
 * part was on its way, was nowhere once it came, its mark still said open,
 * and the keyboard was on <body>, so the next press did nothing. Here the
 * part is held back until the menu is open; once it has come the menu is
 * open where its mark says, the keyboard still in it, and Escape puts it
 * away with the keyboard on the mark.
 */
async function menuOpenAcrossArrival(browser, engine) {
  const where = { engine, device: "1280×800" };
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`menu across the arrival: ${error.message}`));
  let held = 0;
  let letGo = () => {};
  const heldUntil = new Promise((resolve) => (letGo = resolve));
  // The one face's part, told by what it draws: held back until the menu is open.
  await page.route("**/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes("data-graview-one-place") && body.includes("one-place-bar")) {
      held++;
      await Promise.race([heldUntil, new Promise((resolve) => setTimeout(resolve, 30_000))]);
    }
    await route.fulfill({ response, body });
  });
  const state = () =>
    page.evaluate(() => {
      const shown = (one) => Boolean(one && one.getClientRects().length > 0 && getComputedStyle(one).visibility !== "hidden");
      const mark = [...document.querySelectorAll('[data-testid="app-menu-open"]')].find(shown) ?? null;
      const menus = [...document.querySelectorAll('[data-testid="app-menu"]')];
      const menu = menus.find(shown) ?? menus[0] ?? null;
      const active = document.activeElement;
      let open = false;
      try {
        open = Boolean(menu?.matches(":popover-open"));
      } catch {
        open = shown(menu);
      }
      return {
        arriving: document.documentElement.hasAttribute("data-graview-one-face-arriving") && !document.querySelector("[data-graview-one-place]"),
        expanded: mark?.getAttribute("aria-expanded") ?? null,
        open,
        shown: shown(menu),
        keyboardInMenu: Boolean(menu && active && menu.contains(active)),
        keyboardOnMark: Boolean(mark && active === mark),
        keyboardNowhere: active === null || active === document.body,
        // The fault is a browser's that moves by taking out and putting back: one with moveBefore never had it, and proves nothing here.
        movesByTakingOut: !("moveBefore" in Element.prototype),
        // Hung from the mark where the mark stands now, not where it stood before the move.
        hangsFromMark: (() => {
          const at = mark?.getBoundingClientRect();
          const box = menu && shown(menu) ? menu.getBoundingClientRect() : null;
          if (!at || !box) return false;
          const near = Math.abs(box.top - at.bottom) <= 24 || Math.abs(at.top - box.bottom) <= 24;
          return near && box.right >= at.left - 8 && box.left <= at.right + 8;
        })(),
      };
    });
  const result = { where };
  try {
    await page.goto(`${richHost.url}/species/${RECORD_FROM}`, { waitUntil: "commit" });
    const mark = page.locator('[data-testid="app-menu-open"]').locator("visible=true").first();
    await mark.waitFor({ state: "visible", timeout: 30_000 });
    await mark.click({ timeout: 10_000 });
    await page.locator('[data-testid="app-menu"]').locator("visible=true").first().waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
    result.meanwhile = await state();
    letGo();
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-graview-one-face-arriving") && document.querySelector("[data-graview-one-place]"), null, { timeout: 30_000 });
    // Two frames on, and the browser's own closing told (a toggle is a task of its own).
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 50)))));
    result.after = await state();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    result.putAway = await state();
  } catch (error) {
    result.error = String(error?.message ?? error);
  }
  letGo();
  result.heldBack = held;
  await context.close().catch(() => {});
  const { meanwhile: m, after: a, putAway: p } = result;
  seen.menuAcrossArrival.push({ ...result, ok: Boolean(!result.error && held > 0 && m?.arriving && m.expanded === "true" && m.shown && a?.expanded === "true" && a.open && a.shown && a.keyboardInMenu && a.hangsFromMark && p?.expanded === "false" && !p.shown && p.keyboardOnMark) });
}

/* ------------------------------------------------------------------ */
/* The city beside the panel, the panel's width, the panel's spacing    */
/* (Graview HQ f-one-face-explore-city-beside-panel, -wider-panel,      */
/* -panel-padding)                                                      */
/* ------------------------------------------------------------------ */

const cameraZoom = (page) => page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-camera-zoom") ?? 0));
const altitudeNow = (page) => page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-altitude-now") ?? 0));
const sheetBox = (page) =>
  page.evaluate(() => {
    const r = document.querySelector("[data-graview-one-place]").getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
  });
/** Where the city's first district stands on the window: it moves as the camera pans or zooms. */
const districtAt = (page) =>
  page.evaluate(() => {
    const tile = document.querySelector('[data-testid="one-place-city"] [data-graview-plot] .graview-plot-tile')?.getBoundingClientRect();
    return tile ? { x: Math.round(tile.left), y: Math.round(tile.top), width: Math.round(tile.width) } : null;
  });
const sameBox = (a, b, slack = 1.5) => Math.abs(a.x - b.x) <= slack && Math.abs(a.y - b.y) <= slack && Math.abs(a.width - b.width) <= slack && Math.abs(a.height - b.height) <= slack;
/** The ctrl key held through a few turns of the wheel: a trackpad's pinch, as the browser says one. */
async function ctrlWheel(page, at, deltaY, turns, read) {
  await page.mouse.move(at.x, at.y);
  const levels = [];
  for (let i = 0; i < turns; i++) {
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, deltaY);
    await page.keyboard.up("Control");
    await page.waitForTimeout(50);
    if (read) levels.push(await levelOf(page));
  }
  return levels;
}

/*
 * AT NEARBY THE CITY IS THE HAND'S: over the city beside the page a pinch
 * (ctrl and the wheel) zooms the camera in and out, a drag and a scroll pan
 * it, and the panel and the level stay where they are every frame, the
 * lines exact on their buildings; the level's control, and its key, bring
 * the camera back to Nearby's framing.
 */
async function nearbyByHand(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  await settled(page, { most: 400 });
  const box = await sheetBox(page);
  const city = { x: Math.round(box.x / 2), y: Math.round(box.y + box.height * 0.5) };
  const framed = { zoom: await cameraZoom(page), district: await districtAt(page) };

  // A scroll over the city pans it, and a drag on its ground does; the level stays.
  const before = await districtAt(page);
  await page.mouse.move(city.x, city.y);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(40, 80);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(600);
  const scrolled = await districtAt(page);
  const ground = await page.evaluate((box) => {
    for (let y = innerHeight - 160; y > 140; y -= 23)
      for (let x = 40; x < box.x - 40; x += 31) {
        const top = document.elementFromPoint(x, y);
        if (top && top.closest('[data-testid="one-place-city"]') && !top.closest("[data-graview-plot], .graview-kind-card, button, a, [data-graview-building]")) return { x, y };
      }
    return null;
  }, box);
  let dragged = null;
  if (ground) {
    const from = await districtAt(page);
    await page.mouse.move(ground.x, ground.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(ground.x + i * 6, ground.y + i * 4);
    await page.mouse.up();
    await page.waitForTimeout(600);
    const to = await districtAt(page);
    dragged = from && to ? { x: to.x - from.x, y: to.y - from.y } : null;
  }
  const panned = { scrolled: before && scrolled ? { x: scrolled.x - before.x, y: scrolled.y - before.y } : null, dragged, ground, level: await levelOf(page), box: await sheetBox(page), url: new URL(page.url()).pathname };
  const moved = (d) => d !== null && Math.hypot(d.x, d.y) > 20;
  seen.nearbyPan.push({ where, ...panned, ok: moved(panned.scrolled) && moved(panned.dragged) && panned.level === 1 && sameBox(panned.box, box) && panned.url.endsWith("/tasks/t-deposit") });

  // A pinch in and out over the city: the camera's zoom, every frame the page's box and the level as they were, every line on its building.
  await startRecording(page);
  const levels = [...(await ctrlWheel(page, city, -60, 8, true))];
  await page.waitForTimeout(900);
  const closer = await cameraZoom(page);
  levels.push(...(await ctrlWheel(page, city, 60, 4, true)));
  await page.waitForTimeout(900);
  const further = await cameraZoom(page);
  levels.push(await levelOf(page));
  const frames = await stopRecording(page);
  const boxMoved = frames.filter((f) => !sameBox(f.box, box)).length;
  const offLevel = frames.filter((f) => f.level !== 1 || Math.abs(f.altitude - 1) > 0.002).length;
  const misses = lineMisses(frames, false);
  const zoomed = { framed: framed.zoom, closer, further, levels: [...new Set(levels)], frames: frames.length, boxMoved, offLevel, lines: misses, altitude: await altitudeNow(page) };
  const zoomClaim = { where, ...zoomed, ok: closer > framed.zoom * 1.1 && further < closer && zoomed.levels.every((one) => one === 1) && boxMoved === 0 && offLevel === 0 && misses.counted > 0 && misses.worst <= 2 && Math.abs(zoomed.altitude - 1) < 0.002 };

  // Back to Nearby's framing: by the control, and again by its key.
  const back = [];
  for (const how of ["control", "key"]) {
    await ctrlWheel(page, city, -60, 5, false);
    await page.waitForTimeout(700);
    const away = await cameraZoom(page);
    if (how === "control") await press(page, '[data-testid="altitude-stop-1"]');
    else {
      await takeKeyboardOff(page);
      await page.keyboard.press("2");
    }
    await page.waitForTimeout(900);
    await restAt(page, 1).catch(() => {});
    const district = await districtAt(page);
    back.push({ how, away, zoom: await cameraZoom(page), district, level: await levelOf(page) });
  }
  seen.nearbyBack.push({ where, framed, back, ok: back.every((one) => one.level === 1 && Math.abs(one.away / framed.zoom - 1) > 0.08 && Math.abs(one.zoom / framed.zoom - 1) < 0.02 && one.district && framed.district && Math.abs(one.district.x - framed.district.x) <= 3 && Math.abs(one.district.y - framed.district.y) <= 16 && Math.abs(one.district.y - back[0].district.y) <= 1) });
  return zoomClaim;
}

/*
 * OVER THE PANEL A PINCH STEPS THE LEVEL: ctrl and the wheel over the page
 * beside the city scrub it, fingers together up to the City and apart down
 * to the page, settling at the level; a plain scroll there scrolls the page
 * and moves no level.
 */
async function panelByHand(page, where) {
  await page.goto(`${at("todo")}/tasks?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await page.keyboard.press("2");
  await restAt(page, 1);
  const box = await sheetBox(page);
  const over = { x: box.x + Math.round(box.width / 2), y: box.y + Math.round(box.height / 2) };
  await ctrlWheel(page, over, 60, 6, false);
  const up = await restAt(page, 2).then(() => true, () => false);
  await page.keyboard.press("2");
  await restAt(page, 1);
  await ctrlWheel(page, over, -60, 6, false);
  const down = await restAt(page, 0).then(() => true, () => false);
  await page.keyboard.press("2");
  await restAt(page, 1);
  const top = await page.evaluate(() => document.querySelector("[data-graview-one-place]").scrollTop);
  await page.mouse.move(over.x, over.y);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(700);
  const scroll = { from: top, to: await page.evaluate(() => document.querySelector("[data-graview-one-place]").scrollTop), level: await levelOf(page), altitude: await altitudeNow(page) };
  return { where, up, down, scroll, ok: up && down && scroll.to > scroll.from + 40 && scroll.level === 1 && Math.abs(scroll.altitude - 1) < 0.002 };
}

/*
 * ON A PHONE THE CITY ABOVE THE SHEET IS THE HAND'S TOO: two fingers apart
 * there zoom the camera and one finger's drag pans it, and the sheet and the
 * level stay where they are.
 */
async function phoneCityByHand(page, where) {
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await press(page, '[data-testid="altitude-stop-1"]');
  await restAt(page, 1);
  await settled(page, { most: 400 });
  const box = await sheetBox(page);
  const bar = await page.evaluate(() => Math.round(document.querySelector('[data-testid="one-place-bar"]').getBoundingClientRect().bottom));
  const dock = await page.evaluate(() => Math.round(document.querySelector("[data-graview-one-face-dock]")?.getBoundingClientRect().top ?? innerHeight));
  // Bare city between the bar and the control above the sheet.
  const spot = await page.evaluate(({ from, to }) => {
    for (let y = Math.round((from + to) / 2); y > from + 20; y -= 13)
      for (let x = 60; x < innerWidth - 60; x += 23) {
        const top = document.elementFromPoint(x, y);
        if (top && top.closest('[data-testid="one-place-city"]') && !top.closest("button, a, [data-graview-board], [data-graview-district-tag]")) return { x, y };
      }
    return null;
  }, { from: bar, to: Math.min(dock, box.y) });
  if (!spot) return { where, ok: false, error: "no bare city above the sheet" };
  const cdp = await page.context().newCDPSession(page);
  const zoom0 = await cameraZoom(page);
  const levels = [];
  const points = (gap) => [{ x: spot.x - gap, y: spot.y }, { x: spot.x + gap, y: spot.y }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(30) });
  for (let i = 1; i <= 10; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(30 + i * 9) });
    levels.push(await levelOf(page));
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(900);
  const zoomed = await cameraZoom(page);
  levels.push(await levelOf(page));
  const from = await districtAt(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: spot.x, y: spot.y }] });
  for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: spot.x + i * 8, y: spot.y + i * 3 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(800);
  const to = await districtAt(page);
  const panned = from && to ? { x: to.x - from.x, y: to.y - from.y } : null;
  const after = { level: await levelOf(page), altitude: await altitudeNow(page), box: await sheetBox(page) };
  return { where, spot, zoom0, zoomed, levels: [...new Set(levels)], panned, after, ok: zoomed > zoom0 * 1.1 && levels.every((one) => one === 1) && panned !== null && Math.hypot(panned.x, panned.y) > 20 && after.level === 1 && Math.abs(after.altitude - 1) < 0.002 && sameBox(after.box, box) };
}

/*
 * LETTING GO OF A PAN, NOTHING MOVES (Graview HQ
 * feature:f-one-face-pan-stops-still). At Nearby and at the City a hand pans
 * the city — a drag on its ground, a drag begun on a board, a scroll, a
 * finger on a phone — holds still a moment and lets go: from the last frame
 * the hand drew, for 600 ms after, every board's and every district name's
 * box on the screen, and the ground under them, stays where that frame drew
 * it, to the pixel, and none is put away; one the pan brought into sight
 * stands still from the frame it comes up in. They used to snap back to
 * where the pan began and slide over to where it was let go. Where one the
 * pan brought into sight has no clear room round what stood, the page says
 * the city was placed afresh, and everything goes on from where it was
 * drawn, never jumping. After each, at rest, no board or name stands on
 * another, and at the City every view has its board.
 *
 * AND A ZOOM LET GO OF GOES ON FROM WHERE IT WAS DRAWN. Ctrl and the wheel,
 * or two fingers apart, and let go: the city at its new zoom places its
 * boards and names again (a name is a size on the screen), and each goes
 * there from where the last frame of the zoom drew it — the first frame
 * after letting go draws it there, and no frame moves it more than a step
 * of the way. It used to jump back to where the zoom began.
 */
const STILL_MS = 600;
/*
 * And at least STILL_FRAMES frames after it, however long they take: what is
 * judged is frames, each a step of what was drawn, and a runner whose frames
 * came 220 ms apart after the hand let go (the GPU leg's desk, run
 * 44868606084) drew eight in 600 ms, so the claim read "too few frames" —
 * or a settle cut off part way, its whole way short and so each step a
 * bigger share of it. The window runs to the later of the two.
 */
const STILL_FRAMES = 16;
const afterRelease = (frames, released) => {
  const from = frames.filter((frame) => frame.t >= released);
  const until = Math.max(released + STILL_MS, from[STILL_FRAMES - 1]?.t ?? -Infinity);
  return from.filter((frame) => frame.t <= until);
};
function startStillRecording(page) {
  return page.evaluate(() => {
    const frames = [];
    window.__stillFrames = frames;
    window.__stillStop = false;
    // How far every wheel the page has handled since turned, in pixels (a busy page may join two into one): a gesture is let go of once the page has had all of it.
    window.__stillWheels = 0;
    if (!window.__stillWheelsCounted) {
      window.__stillWheelsCounted = true;
      addEventListener("wheel", (event) => (window.__stillWheels = (window.__stillWheels ?? 0) + Math.abs(event.deltaX) + Math.abs(event.deltaY)), { capture: true, passive: true });
    }
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    // What a person sees: drawn, not faded out, and on the window.
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      return el.style.visibility !== "hidden" && Number(el.style.opacity || 1) > 0.05 && r.width > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
    };
    const tick = () => {
      if (window.__stillStop) return;
      requestAnimationFrame(tick);
      const items = {};
      for (const el of document.querySelectorAll("[data-graview-board]")) if (shown(el)) items[`board ${el.getAttribute("data-graview-board")}`] = box(el);
      for (const el of document.querySelectorAll("[data-graview-district-tag]")) if (shown(el) && getComputedStyle(el.parentElement).opacity !== "0") items[`name ${el.getAttribute("data-graview-district-tag")}`] = box(el);
      const tile = document.querySelector('[data-testid="one-place-city"] [data-graview-plot] .graview-plot-tile');
      if (tile) items.ground = box(tile);
      frames.push({ t: performance.now(), items });
    };
    requestAnimationFrame(tick);
  });
}
const stopStillRecording = (page) =>
  page.evaluate(() => {
    window.__stillStop = true;
    return window.__stillFrames ?? [];
  });
const farthest = (a, b) => Math.max(...a.map((n, i) => Math.abs(n - b[i])));
/** From the last frame drawn before `released`, for STILL_MS and STILL_FRAMES after: how far each box went from where that frame drew it (one that came up after, from its first frame). */
function stillAfter(frames, released) {
  const last = frames.filter((frame) => frame.t < released).at(-1);
  if (!last) return { worst: Infinity, frames: 0, error: "no frame before the hand let go" };
  const after = afterRelease(frames, released);
  const first = { ...last.items };
  let worst = 0;
  let what = null;
  for (const frame of after)
    for (const [key, now] of Object.entries(frame.items)) {
      first[key] ??= now;
      const moved = farthest(now, first[key]);
      if (moved > worst) {
        worst = moved;
        what = { key, at: Math.round(frame.t - released), from: first[key].map(Math.round), to: now.map(Math.round) };
      }
    }
  const cameUp = Object.keys(first).filter((key) => !(key in last.items));
  const putAway = Object.keys(last.items).filter((key) => after.some((frame) => !(key in frame.items)));
  return { worst: Number(worst.toFixed(2)), worstAt: what, frames: after.length, boxes: Object.keys(last.items).length, cameUp, putAway };
}
/** From the last frame drawn before `released`: how far the first frame after moved each box, and the biggest share of its whole way after that one frame took. */
function goesOnAfter(frames, released) {
  const last = frames.filter((frame) => frame.t < released).at(-1);
  if (!last) return { firstStep: Infinity, frames: 0, error: "no frame before the hand let go" };
  const after = afterRelease(frames, released);
  let firstStep = 0;
  let firstAt = null;
  let leap = 0;
  let leapAt = null;
  for (const [key, was] of Object.entries(last.items)) {
    const path = [was, ...after.map((frame) => frame.items[key]).filter(Boolean)];
    if (path.length < 2) continue;
    const step = farthest(path[1], was);
    if (step > firstStep) {
      firstStep = step;
      firstAt = { key, from: was.map(Math.round), to: path[1].map(Math.round) };
    }
    const whole = farthest(path.at(-1), was);
    if (whole < 8) continue;
    for (let i = 1; i < path.length; i++) {
      const share = farthest(path[i], path[i - 1]) / whole;
      if (share > leap) {
        leap = share;
        // And the way it went, frame by frame from the last one the hand drew — milliseconds after the hand let go, then its box — read when a leap is too long.
        const way = [[last.t, was], ...after.filter((frame) => frame.items[key]).map((frame) => [frame.t, frame.items[key]])].map(([t, box]) => `${Math.round(t - released)}:${box.map(Math.round).join(",")}`).join(" ");
        leapAt = { key, whole: Math.round(whole), step: Math.round(farthest(path[i], path[i - 1])), way };
      }
    }
  }
  // How far the ground itself went in that first frame, read beside a first step: a board carried by ground still moving under it, or one that moved on its own.
  const groundStep = last.items.ground && after[0]?.items.ground ? Number(farthest(after[0].items.ground, last.items.ground).toFixed(2)) : null;
  return { firstStep: Number(firstStep.toFixed(2)), firstAt, groundStep, firstAfterMs: after[0] ? Math.round(after[0].t - released) : null, leap: Number(leap.toFixed(3)), leapAt, frames: after.length, boxes: Object.keys(last.items).length };
}
async function panStill(page, where, { level, phone }) {
  where = { ...where, level };
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await press(page, `[data-testid="altitude-stop-${level}"]`);
  await restAt(page, level, 15_000);
  await settled(page, { most: 700 });
  const bar = await page.evaluate(() => Math.round(document.querySelector('[data-testid="one-place-bar"]')?.getBoundingClientRect().bottom ?? 0));
  /** Bare ground of the city, clear of the page, the boards, the names and the control. */
  const bare = () =>
    page.evaluate((top) => {
      const sheet = document.querySelector("[data-graview-one-place]")?.getBoundingClientRect();
      const dock = document.querySelector("[data-graview-one-face-dock]")?.getBoundingClientRect();
      const right = sheet && sheet.left > 100 ? sheet.left - 40 : innerWidth - 40;
      const foot = Math.min(sheet && sheet.top > top + 100 ? sheet.top : innerHeight, dock ? dock.top : innerHeight) - 30;
      for (let y = Math.round((top + foot) / 2); y > top + 30; y -= 13)
        for (let x = 40; x < right; x += 23) {
          const el = document.elementFromPoint(x, y);
          if (el && el.closest('[data-testid="one-place-city"]') && !el.closest("[data-graview-plot], .graview-kind-card, button, a, [data-graview-building], [data-graview-board], [data-graview-district-tag]")) return { x, y };
        }
      return null;
    }, bar);
  /** Bare ground as near the middle of the city's side as there is: two fingers there zoom what is in sight, not the window's edge. */
  const bareInTheMiddle = () =>
    page.evaluate((top) => {
      const sheet = document.querySelector("[data-graview-one-place]")?.getBoundingClientRect();
      const dock = document.querySelector("[data-graview-one-face-dock]")?.getBoundingClientRect();
      const right = sheet && sheet.left > 100 ? sheet.left : innerWidth;
      const foot = Math.min(sheet && sheet.top > top + 100 ? sheet.top : innerHeight, dock ? dock.top : innerHeight);
      const middle = { x: right / 2, y: (top + foot) / 2 };
      const spots = [];
      for (let y = top + 50; y < foot - 50; y += 11) for (let x = 60; x < right - 60; x += 13) spots.push({ x, y });
      spots.sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y));
      for (const { x, y } of spots) {
        const el = document.elementFromPoint(x, y);
        if (el && el.closest('[data-testid="one-place-city"]') && !el.closest("[data-graview-plot], .graview-kind-card, button, a, [data-graview-building], [data-graview-board], [data-graview-district-tag]")) return { x, y };
      }
      return null;
    }, bar);
  const aBoard = () =>
    page.evaluate((top) => {
      for (const el of document.querySelectorAll("[data-graview-board]:not([aria-current])")) {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (r.width > 0 && el.style.visibility !== "hidden" && y > top + 20 && document.elementFromPoint(x, y)?.closest("[data-graview-board]") === el) return { x, y };
      }
      return null;
    }, bar);
  const overADistrict = () =>
    page.evaluate((top) => {
      for (const tile of document.querySelectorAll('[data-testid="one-place-city"] [data-graview-plot] .graview-plot-tile')) {
        const r = tile.getBoundingClientRect();
        for (const [fx, fy] of [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7]]) {
          const x = r.left + r.width * fx;
          const y = r.top + r.height * fy;
          if (y < top + 30 || x < 10 || x > innerWidth - 10 || y > innerHeight - 10) continue;
          const el = document.elementFromPoint(x, y);
          if (el?.closest("[data-graview-plot]") && !el.closest("button, a, [data-graview-building], [data-graview-board], [data-graview-district-tag]")) return { x, y };
        }
      }
      return null;
    }, bar);
  /*
   * When the hand let go, as the page has it: once it has handled all the
   * wheel the gesture turned (`wheels`, its pixels across and down) and
   * drawn two frames after the last.
   * The wheel's events reach the page's main thread when it gets to them,
   * and on a CPU slower still than GitHub's runner the last two of six were
   * handled after the 40 ms this gave them: the ground panned on after the
   * hand had let go, and a board with it, 80 px in a frame
   * (letGoOfAPanEveryBoardAndNameStaysWhereTheLastFrameDrewIt, "a scroll
   * over a district", run 44351512056; locally at GRAVIEW_SLOW=8).
   */
  const releasedAt = (wheels = 0) =>
    page.evaluate(
      (wheels) =>
        new Promise((done) => {
          const began = performance.now();
          const wait = () => {
            if ((window.__stillWheels ?? 0) >= wheels || performance.now() - began > 5_000) requestAnimationFrame(() => requestAnimationFrame(() => done(performance.now())));
            else requestAnimationFrame(wait);
          };
          wait();
        }),
      wheels,
    );
  const placedAfresh = () => page.evaluate(() => document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-placed-afresh-after-a-pan") ?? "0");
  const runs = [];
  const run = async (way, spot, gesture, zoom = false, least = zoom ? 3 : 4) => {
    if (!spot) {
      runs.push({ way, ok: false, error: "nowhere to begin it" });
      return;
    }
    let released;
    let frames;
    const afreshBefore = await placedAfresh();
    try {
      await startStillRecording(page);
      await page.waitForTimeout(120);
      released = await gesture(spot);
      await framesPass(page, STILL_FRAMES + 2, STILL_MS + 150);
      frames = await stopStillRecording(page);
    } catch (error) {
      runs.push({ way, zoom, spot, ok: false, error: String(error?.message ?? error) });
      return;
    }
    // The city placed afresh after the pan (a board come into sight had no clear room round what stood): said by the page, and then everything goes on from where it was drawn, never jumping.
    const afresh = !zoom && (await placedAfresh()) !== afreshBefore;
    const held = zoom || afresh ? goesOnAfter(frames, released) : stillAfter(frames, released);
    /*
     * And at rest after it: no board or name on another, and at the City
     * every view's board drawn. Read once the face rests (`still`): a zoom
     * let go of is placed for over frames, and on the GPU leg's desk the
     * boards were still on their way 600 ms after the hand let go, so two
     * read part way there stood on each other (run 44951817719).
     */
    await still(page);
    const after = await page.evaluate((city) => {
      const shown = (el) => el.style.visibility !== "hidden" && Number(el.style.opacity || 1) > 0.5 && !el.hasAttribute("data-graview-under");
      const boxes = [...document.querySelectorAll("[data-graview-board], [data-graview-district-tag]")].filter(shown).map((el) => ({ key: el.getAttribute("data-graview-board") ?? `name ${el.getAttribute("data-graview-district-tag")}`, r: el.getBoundingClientRect() }));
      const on = [];
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const [a, b] = [boxes[i].r, boxes[j].r];
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) on.push(`${boxes[i].key} × ${boxes[j].key}`);
        }
      // A view of one kind whose district is in sight, half of it at least: a district panned out of the window stands its views where it is seen, which is nowhere.
      const inSight = (kind) => {
        const tile = [...document.querySelectorAll('[data-testid="one-place-city"] [data-graview-plot]')].find((plot) => plot.getAttribute("data-graview-plot")?.endsWith(`:${kind}`) || plot.getAttribute("data-graview-plot") === kind)?.querySelector(".graview-plot-tile")?.getBoundingClientRect();
        if (!tile || tile.width === 0) return false;
        const w = Math.max(0, Math.min(tile.right, innerWidth) - Math.max(tile.left, 0));
        const h = Math.max(0, Math.min(tile.bottom, innerHeight) - Math.max(tile.top, 0));
        return w * h >= tile.width * tile.height * 0.5;
      };
      const kindOf = (key) => (key.startsWith("kind:") ? key.slice(5) : key.startsWith("place:") ? key.split(":")[1] : null);
      const missing = city ? [...document.querySelectorAll("[data-graview-board]:not([aria-current])")].filter((el) => !shown(el) && !el.hasAttribute("data-graview-under") && kindOf(el.getAttribute("data-graview-board")) && inSight(kindOf(el.getAttribute("data-graview-board")))).map((el) => el.getAttribute("data-graview-board")) : [];
      return { on, missing };
    }, level === 2);
    // How far the gesture took the ground, and what was measured: never a gesture that moved nothing, nor a window with nothing on it.
    const lastPan = frames.filter((frame) => frame.t < released).at(-1);
    const groundMoved = frames[0]?.items.ground && lastPan?.items.ground ? Math.round(farthest(lastPan.items.ground, frames[0].items.ground)) : 0;
    const measured = lastPan ? Object.keys(lastPan.items).filter((key) => key !== "ground").length : 0;
    // A step past a third of the way in one frame is a jump: an eased settle takes about a tenth, a stalled frame twice that.
    // A zoom's claim is about the boxes it places again: at least one is seen going there.
    const goesOn = held.firstStep <= 1 && held.leap <= 0.34 && (!zoom || held.leapAt !== null);
    const ok = held.frames > 10 && measured >= least && groundMoved >= (zoom ? 8 : 20) && after.on.length === 0 && after.missing.length === 0 && (zoom || afresh ? goesOn : held.worst <= 1 && held.putAway.length === 0);
    runs.push({ way, zoom, afresh, spot, groundMoved, measured, ...held, after, ok });
    // Each gesture begins at rest where the last left the city.
    await page.waitForTimeout(300);
  };
  if (phone) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await run("a finger's drag", await bare(), async (s) => {
      await touch("touchStart", [{ x: s.x, y: s.y }]);
      for (let i = 1; i <= 12; i++) {
        await touch("touchMove", [{ x: s.x + i * 7, y: s.y + i * 4 }]);
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(80);
      const t = await releasedAt();
      await touch("touchEnd", []);
      return t;
    });
    // Two fingers together, then apart: further out, and closer.
    const pinch = (by) => async (s) => {
      const points = (gap) => [{ x: s.x - gap, y: s.y }, { x: s.x + gap, y: s.y }];
      await touch("touchStart", points(60));
      for (let i = 1; i <= 5; i++) {
        await touch("touchMove", points(60 + i * by));
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(80);
      const t = await releasedAt();
      await touch("touchEnd", []);
      return t;
    };
    // The City is as far out as the camera goes: there two fingers only go closer.
    if (level === 1) await run("two fingers together", await bareInTheMiddle(), pinch(-5), true);
    // Closer beside the page, a phone's whole city side fades as its districts leave sight (unchanged here): closer is held at the City.
    if (level === 2) await run("two fingers apart", await bareInTheMiddle(), pinch(4), true);
  } else {
    const drag = (dx, dy) => async (s) => {
      await page.mouse.move(s.x, s.y);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) {
        await page.mouse.move(s.x + (i * dx) / 12, s.y + (i * dy) / 12);
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(80);
      const t = await releasedAt();
      await page.mouse.up();
      return t;
    };
    await run("a drag on the ground", await bare(), drag(96, 60));
    await run("a drag begun on a board", await aBoard(), drag(96, 60));
    // Toward the page beside the city: what goes under it is put away, and what stays in sight stays where it is.
    await run("a drag toward the page", await bare(), drag(220, 0), false, 2);
    await run("a scroll", await bare(), async (s) => {
      await page.mouse.move(s.x, s.y);
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(50, 50);
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(40);
      return releasedAt(6 * (50 + 50));
    });
    // Over a district the scroll is this face's own, not the Scene's: the same claim.
    await run("a scroll over a district", await overADistrict(), async (s) => {
      await page.mouse.move(s.x, s.y);
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(-30, -40);
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(40);
      return releasedAt(6 * (30 + 40));
    });
    const ctrlWheel = (deltaY) => async (s) => {
      await page.mouse.move(s.x, s.y);
      for (let i = 0; i < 2; i++) {
        await page.keyboard.down("Control");
        await page.mouse.wheel(0, deltaY);
        await page.keyboard.up("Control");
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(40);
      return releasedAt(2 * 40);
    };
    await run("ctrl and the wheel, closer", await bare(), ctrlWheel(-40), true);
    await run("ctrl and the wheel over a district, further", await overADistrict(), ctrlWheel(40), true);
  }
  return { where, runs };
}

/*
 * A DESK'S PANEL OPENS AT 55% OF THE WINDOW, held to 1192 pixels on a wide
 * monitor; a width dragged to is kept for this app in this browser and the
 * panel opens at it again after a reload.
 */
async function panelWidth(page, where) {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await page.keyboard.press("2");
  await restAt(page, 1);
  const wide = (await sheetBox(page)).width;
  await page.setViewportSize(DESK);
  await page.reload({ waitUntil: "load" });
  await ready(page);
  await page.keyboard.press("2");
  await restAt(page, 1);
  const opened = (await sheetBox(page)).width;
  const edge = await page.locator('[data-testid="one-place-panel-edge"]').boundingBox();
  await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(edge.x + edge.width / 2 + i * 18, edge.y + edge.height / 2);
  await page.mouse.up();
  await page.waitForTimeout(700);
  const dragged = (await sheetBox(page)).width;
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("graview.one-face.panel.")));
  await page.reload({ waitUntil: "load" });
  await ready(page);
  await page.keyboard.press("2");
  await restAt(page, 1);
  const kept = (await sheetBox(page)).width;
  return { where, wide, opened, wanted: Math.round(DESK.width * 0.55), dragged, kept, keys, ok: wide === 1192 && Math.abs(opened - Math.round(DESK.width * 0.55)) <= 1 && dragged < opened - 100 && Math.abs(kept - dragged) <= 1 && keys.length === 1 && keys[0].startsWith("graview.one-face.panel.desk.") };
}

/*
 * THE PAGE IN THE PANEL TAKES A PANEL'S SPACING: at Page the page's column
 * keeps a full page's 40 above and 20 at its sides and the frame says
 * `--graview-gutter: 20px`; beside the city the page says
 * `data-graview-in-panel`, its gutter is 16, and its column keeps 16 above
 * and less than 96 below.
 */
async function panelSpacing(page, where) {
  // A derived page, its column the frame's own (the todo example draws its pages in a design of its own): Deep Time's specimens.
  await page.goto(`${richHost.url}/specimens`, { waitUntil: "load" });
  await ready(page);
  await restAt(page, 0, 15_000);
  const read = () =>
    page.evaluate(() => {
      const sheet = document.querySelector("[data-graview-one-place]");
      const column = sheet.querySelector("[data-graview-page-main]");
      const style = column ? getComputedStyle(column) : null;
      return {
        inPanel: sheet.hasAttribute("data-graview-in-panel"),
        gutter: (style ?? getComputedStyle(sheet)).getPropertyValue("--graview-gutter").trim(),
        column: style ? { top: parseFloat(style.paddingTop), left: parseFloat(style.paddingLeft), right: parseFloat(style.paddingRight), bottom: parseFloat(style.paddingBottom) } : null,
      };
    });
  const full = await read();
  await page.keyboard.press("2");
  await restAt(page, 1, 15_000);
  const panel = await read();
  await page.keyboard.press("1");
  await restAt(page, 0, 15_000);
  const again = await read();
  const fullOk = (one) => !one.inPanel && one.gutter === "20px" && one.column && one.column.top === 40 && one.column.left === 20;
  return { where, full, panel, again, ok: fullOk(full) && fullOk(again) && panel.inPanel && panel.gutter === "16px" && panel.column && panel.column.top === 16 && panel.column.left === 16 && panel.column.right === 16 && panel.column.bottom < 96 };
}

/* And a worker view drawn as the page: its own root says it is in the panel at Nearby, and not at Page. */
async function viewRootInPanel(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`view in panel: ${error.message}`));
  const where = { device: "1280×800", app: "rich" };
  try {
    await page.goto(`${richHost.url}/sites/site-3`, { waitUntil: "load" });
    await ready(page);
    await page.waitForSelector("[data-worker-view][data-worker-view-drawn]", { timeout: 20_000 });
    const roots = () => page.evaluate(() => [...document.querySelectorAll("[data-graview-one-place] [data-worker-view]")].map((view) => view.shadowRoot?.querySelector("[data-graview-view-root]")?.hasAttribute("data-graview-in-panel") ?? null));
    const atPage = await roots();
    await page.keyboard.press("2");
    await restAt(page, 1, 15_000);
    await page.waitForTimeout(200);
    const atNearby = await roots();
    await page.keyboard.press("1");
    await restAt(page, 0, 15_000);
    await page.waitForTimeout(200);
    const back = await roots();
    return { where, atPage, atNearby, back, ok: atPage.length > 0 && atPage.every((one) => one === false) && atNearby.length > 0 && atNearby.every((one) => one === true) && back.every((one) => one === false) };
  } catch (error) {
    return { where, ok: false, error: String(error?.message ?? error) };
  } finally {
    await context.close().catch(() => {});
  }
}

/*
 * THE HOME AT NEARBY READS AT A SIZE (Graview HQ
 * feature:f-one-face-home-nearby-reads-at-size). On each rich app — Deep
 * Time, and the Harbor, the same shape on a shallower map, which the home
 * drew at the camera's furthest (and on a short window fitted whole there,
 * as Graview Cloud's retests found) — the home at Nearby, then the Map, on
 * the same window:
 *
 * - every district's plot is drawn at least `HOME_READS` times as wide as
 *   the Map draws it. A record's page beside the city draws its district
 *   at 1.6 times the Map's on a 1280 desk (2 on a phone) before it stands
 *   back for its links, a kind's list at 1.25: three quarters of a record
 *   page's. The home was framed whole at three fifths of it, and its
 *   boards' words could not be read.
 * - every district's name in sight stands within `NAME_NEAR` of its own
 *   district, and every view's board in sight stands on its own district,
 *   nearer it than any other.
 */
const HOME_READS = 1.2;
/** How far a box stands from a district's ground, its diamond: none where they meet. */
function gapToGround(box, tile) {
  const c = { x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 };
  const corners = [{ x: c.x, y: tile.y }, { x: tile.x + tile.width, y: c.y }, { x: c.x, y: tile.y + tile.height }, { x: tile.x, y: c.y }];
  const toGround = (p) => {
    if (Math.abs(p.x - c.x) / (tile.width / 2) + Math.abs(p.y - c.y) / (tile.height / 2) <= 1) return 0;
    let least = Infinity;
    for (let i = 0; i < 4; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
      least = Math.min(least, Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))));
    }
    return least;
  };
  // The ground's corners inside the box: they meet.
  if (corners.some((p) => p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height)) return 0;
  let least = Infinity;
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    for (const p of [{ x: box.x + f * box.width, y: box.y }, { x: box.x + f * box.width, y: box.y + box.height }, { x: box.x, y: box.y + f * box.height }, { x: box.x + box.width, y: box.y + f * box.height }]) least = Math.min(least, toGround(p));
  }
  return least;
}
async function homeReads(browser, device, app) {
  const phone = device.width <= 600;
  const where = { app, device: `${device.width}×${device.height}` };
  const context = await browser.newContext({ viewport: device, colorScheme: "dark", ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`home reads ${app} ${where.device}: ${error.message}`));
  try {
    await page.goto(`${richHost.url}/?theme=dark${app === "harbor" ? "&app=harbor" : ""}`, { waitUntil: "load" });
    await ready(page);
    await page.keyboard.press("2");
    await restAt(page, 1, 15_000);
    await settled(page, { most: 700 });
    await page.mouse.move(2, Math.round(device.height / 2));
    await page.screenshot({ path: resolve(STRIPS, `rich-${app}-${device.width}-home-nearby.png`) });
    const nearby = await readRich(page);
    const zoom = await page.evaluate(() => Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-camera-zoom") ?? 0));
    await page.keyboard.press("3");
    await restAt(page, 2, 15_000);
    await settled(page, { most: 500 });
    const map = await readRich(page);
    // Each district's plot beside the page against the Map's.
    const sizes = Object.entries(nearby.district).filter(([kind]) => map.district[kind]).map(([kind, tile]) => ({ kind, nearby: Math.round(tile.width), map: Math.round(map.district[kind].width), times: Number((tile.width / map.district[kind].width).toFixed(2)) }));
    const least = sizes.reduce((low, one) => (!low || one.times < low.times ? one : low), null);
    // In sight: on the city's side of the window, under the bar.
    const side = nearby.panel ? (phone ? { x: 0, y: nearby.bar, width: nearby.width, height: (nearby.dock ? nearby.dock.y : nearby.panel.y) - nearby.bar } : { x: 0, y: nearby.bar, width: nearby.panel.x, height: nearby.height - nearby.bar }) : { x: 0, y: nearby.bar, width: nearby.width, height: nearby.height - nearby.bar };
    const seenIn = (box) => overlapOf(box, side) > box.width * box.height * 0.5;
    // From its own district's ground — its diamond, not the box round it, whose corners are street (Cloud's "Fossil places", 40–60 pixels off the ground it names).
    const names = nearby.tags.filter((t) => seenIn(t.box) && nearby.district[t.kind]).flatMap((t) => {
      const off = gapToGround(t.box, nearby.district[t.kind]);
      return off > NAME_NEAR ? [`${t.kind} ${Math.round(off)} px off its ground`] : [];
    });
    const reach = (p, tile) => Math.abs(p.x - (tile.x + tile.width / 2)) / (tile.width / 2) + Math.abs(p.y - (tile.y + tile.height / 2)) / (tile.height / 2);
    const kindOfBoard = (key) => (key.startsWith("kind:") ? key.slice(5) : key.startsWith("place:") ? key.split(":")[1] : null);
    const boards = nearby.boards.filter((b) => !b.own && seenIn(b.box) && kindOfBoard(b.key) && nearby.district[kindOfBoard(b.key)]).flatMap((b) => {
      const own = reach(b.stem, nearby.district[kindOfBoard(b.key)]);
      const nearer = Object.entries(nearby.district).filter(([kind, tile]) => kind !== kindOfBoard(b.key) && reach(b.stem, tile) < own).map(([kind]) => kind);
      return own > 1.08 || nearer.length > 0 ? [`“${b.label}” stands at ${own.toFixed(2)} of its district${nearer.length ? `, nearer ${nearer.join(", ")}` : ""}`] : [];
    });
    return {
      where,
      zoom,
      least,
      sizes,
      // And, said for whoever reads the verdict, the districts in sight, wholly, that say no name: a name kept to its ground has fewer places to stand.
      names: { seen: nearby.tags.filter((t) => seenIn(t.box)).length, astray: names, unnamed: Object.entries(nearby.district).filter(([kind, tile]) => overlapOf(tile, side) >= tile.width * tile.height * 0.95 && !nearby.tags.some((t) => t.kind === kind)).map(([kind]) => kind) },
      boards: { seen: nearby.boards.filter((b) => !b.own && seenIn(b.box)).length, astray: boards },
    };
  } catch (error) {
    return { where, error: String(error?.message ?? error) };
  } finally {
    await context.close().catch(() => {});
  }
}

/*
 * A PINCH THAT PANS HOLDS EVERYTHING TO THE GROUND (Graview HQ
 * feature:f-one-face-pinch-and-pan-together-holds). On a phone, at Nearby
 * and the Map, two fingers that zoom and pan at once — apart, their middle
 * moving (and together, at Nearby); one finger on a board and one on the
 * ground beside it, apart and moving; and two fingers apart, let go of, and
 * one finger's pan straight after — every frame of the gesture, each
 * board's foot and each district's name stands where its district carried
 * it, by no more than `FASTENED` pixels from where the frame before had it
 * in its district's own frame. With a finger on a board the two were two
 * gestures, and the boards stood still while the ground went; a zoom's
 * placing ran on under the pan that followed it.
 */
const FASTENED = 1;
function startFastenedRecording(page) {
  return page.evaluate(() => {
    const frames = [];
    window.__fastFrames = frames;
    window.__fastStop = false;
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      return el.style.visibility !== "hidden" && Number(el.style.opacity || 1) > 0.5 && !el.hasAttribute("data-graview-under") && r.width > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
    };
    const kindOf = (key) => (key.startsWith("kind:") ? key.slice(5) : key.startsWith("place:") ? key.split(":")[1] : null);
    const tick = () => {
      if (window.__fastStop) return;
      requestAnimationFrame(tick);
      const tiles = {};
      for (const plot of document.querySelectorAll('[data-testid="one-place-city"] [data-graview-plot]')) {
        const tile = plot.querySelector(".graview-plot-tile")?.getBoundingClientRect();
        if (tile && tile.width > 0) tiles[(plot.getAttribute("data-graview-plot") ?? "").replace(/^kind:/, "")] = [tile.left, tile.top, tile.width, tile.height];
      }
      const points = {};
      // A board stands on its foot, the middle of its lower edge; a name hangs from the middle of its top.
      for (const el of document.querySelectorAll("[data-graview-board]")) {
        const kind = kindOf(el.getAttribute("data-graview-board") ?? "");
        if (!kind || !shown(el)) continue;
        const r = el.getBoundingClientRect();
        points[`board ${el.getAttribute("data-graview-board")}`] = { kind, at: [r.left + r.width / 2, r.bottom] };
      }
      for (const el of document.querySelectorAll("[data-graview-district-tag]")) {
        if (!shown(el) || getComputedStyle(el.parentElement).opacity === "0") continue;
        const r = el.getBoundingClientRect();
        const kind = el.getAttribute("data-graview-district-tag");
        points[`name ${kind}`] = { kind, at: [r.left + r.width / 2, r.top] };
      }
      frames.push({ t: performance.now(), tiles, points });
    };
    requestAnimationFrame(tick);
  });
}
const stopFastenedRecording = (page) =>
  page.evaluate(() => {
    window.__fastStop = true;
    return window.__fastFrames ?? [];
  });
/** Frame to frame, between `from` and `to`: how far each point went from where its district carried it. */
function fastened(frames, from, to) {
  const during = frames.filter((frame) => frame.t >= from && frame.t <= to);
  let worst = 0;
  let worstAt = null;
  let pairs = 0;
  let zoomed = 1;
  let groundMoved = 0;
  const astray = [];
  for (let i = 1; i < during.length; i++) {
    const [a, b] = [during[i - 1], during[i]];
    for (const [key, now] of Object.entries(b.points)) {
      const was = a.points[key];
      const t0 = a.tiles[now.kind];
      const t1 = b.tiles[now.kind];
      if (!was || !t0 || !t1) continue;
      pairs++;
      // Where its district carried it: the same place in the district's own frame.
      const u = (was.at[0] - t0[0]) / t0[2];
      const v = (was.at[1] - t0[1]) / t0[3];
      const off = Math.hypot(now.at[0] - (t1[0] + u * t1[2]), now.at[1] - (t1[1] + v * t1[3]));
      if (off > FASTENED && astray.length < 6) astray.push(`${key} ${off.toFixed(1)} px at ${Math.round(b.t - from)} ms: its district ${t0.map(Math.round)} → ${t1.map(Math.round)}, it ${was.at.map(Math.round)} → ${now.at.map(Math.round)}`);
      if (off > worst) {
        worst = off;
        worstAt = { key, frame: i, of: during.length, at: Math.round(b.t - from), off: Number(off.toFixed(1)) };
      }
    }
  }
  const first = during[0];
  const last = during.at(-1);
  if (first && last) {
    const kinds = Object.keys(first.tiles).filter((kind) => last.tiles[kind]);
    if (kinds.length) {
      const k = kinds[0];
      zoomed = last.tiles[k][2] / first.tiles[k][2];
      groundMoved = Math.round(Math.hypot(last.tiles[k][0] - first.tiles[k][0], last.tiles[k][1] - first.tiles[k][1]));
    }
  }
  return { worst: Number(worst.toFixed(2)), worstAt, astray, pairs, frames: during.length, zoomed: Number(zoomed.toFixed(3)), groundMoved };
}
async function pinchAndPan(page, where, { level }) {
  where = { ...where, level };
  await page.goto(`${at("todo")}/tasks/t-deposit?${DAY}`, { waitUntil: "load" });
  await ready(page);
  await press(page, `[data-testid="altitude-stop-${level}"]`);
  await restAt(page, level, 15_000);
  await settled(page, { most: 700 });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const now = () => page.evaluate(() => performance.now());
  /*
   * Bare ground near the middle of the city above the sheet, with room round
   * it for two fingers: clear of every board and name by a fingertip all
   * round, for a browser moves a touch that lands beside a control onto it.
   * That is what made this gesture come and go when it was first written:
   * one finger landed on a board, and the two were two gestures.
   */
  const bareOf = (gap) =>
    page.evaluate((gap) => {
      const top = document.querySelector('[data-testid="one-place-bar"]')?.getBoundingClientRect().bottom ?? 0;
      const sheet = document.querySelector("[data-graview-one-place]")?.getBoundingClientRect();
      const dock = document.querySelector("[data-graview-one-face-dock]")?.getBoundingClientRect();
      const foot = Math.min(sheet && sheet.top > top + 100 ? sheet.top : innerHeight, dock ? dock.top : innerHeight);
      const middle = { x: innerWidth / 2, y: (top + foot) / 2 };
      const spots = [];
      for (let y = top + 40; y < foot - 40; y += 7) for (let x = gap + 30; x < innerWidth - gap - 30; x += 9) spots.push({ x, y });
      spots.sort((a, b) => Math.hypot(a.x - middle.x, a.y - middle.y) - Math.hypot(b.x - middle.x, b.y - middle.y));
      const bareAt = (x, y) => {
        const el = document.elementFromPoint(x, y);
        return Boolean(el && el.closest('[data-testid="one-place-city"]') && !el.closest("button, a, [data-graview-board], [data-graview-district-tag]"));
      };
      const bare = (x, y) => [[0, 0], [-16, 0], [16, 0], [0, -16], [0, 16]].every(([dx, dy]) => bareAt(x + dx, y + dy));
      return spots.find(({ x, y }) => bare(x - gap, y) && bare(x + gap, y)) ?? null;
    }, gap);
  /** A board in sight above the sheet, and bare ground beside it: one finger on each. */
  const onABoard = () =>
    page.evaluate(() => {
      const top = document.querySelector('[data-testid="one-place-bar"]')?.getBoundingClientRect().bottom ?? 0;
      const bareAt = (x, y) => {
        const el = document.elementFromPoint(x, y);
        return Boolean(el && el.closest('[data-testid="one-place-city"]') && !el.closest("button, a, [data-graview-board], [data-graview-district-tag]"));
      };
      for (const el of document.querySelectorAll("[data-graview-board]:not([aria-current])")) {
        const r = el.getBoundingClientRect();
        const board = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        if (r.width === 0 || board.y < top + 20 || document.elementFromPoint(board.x, board.y)?.closest("[data-graview-board]") !== el) continue;
        for (const dx of [90, -90, 120, -120]) {
          const ground = { x: board.x + dx, y: board.y };
          if (ground.x > 20 && ground.x < innerWidth - 20 && [[0, 0], [-16, 0], [16, 0], [0, -16], [0, 16]].every(([ex, ey]) => bareAt(ground.x + ex, ground.y + ey))) return { board, ground };
        }
      }
      return null;
    });
  const runs = [];
  const gesture = async (way, spot, moves) => {
    if (!spot) {
      runs.push({ way, ok: false, error: "nowhere to begin it" });
      return;
    }
    await startFastenedRecording(page);
    await page.waitForTimeout(120);
    const from = await now();
    await moves(spot);
    const to = await now();
    await touch("touchEnd", []);
    await page.waitForTimeout(900);
    const frames = await stopFastenedRecording(page);
    const held = fastened(frames, from, to);
    // A gesture that zoomed and moved the ground, with boxes to measure, every frame.
    const ok = held.frames >= 8 && held.pairs >= 20 && Math.abs(held.zoomed - 1) > 0.04 && held.groundMoved >= 20 && held.worst <= FASTENED;
    runs.push({ way, spot, ...held, ok });
    // Back where the level frames it, for the next.
    await press(page, `[data-testid="altitude-stop-${level}"]`);
    await restAt(page, level, 15_000).catch(() => {});
    await settled(page, { most: 600 });
  };
  const two = (a, b) => [{ ...a, id: 1 }, { ...b, id: 2 }];
  const pair = (s, gap, dx, dy) => two({ x: s.x - gap + dx, y: s.y + dy }, { x: s.x + gap + dx, y: s.y + dy });
  // Two fingers apart, their middle moving: a zoom and a pan in one.
  await gesture("two fingers apart, their middle moving", await bareOf(40), async (s) => {
    await touch("touchStart", pair(s, 40, 0, 0));
    for (let i = 1; i <= 14; i++) {
      await touch("touchMove", pair(s, 40 + i * 3, i * 4, i * 2));
      await page.waitForTimeout(20);
    }
  });
  // Together while their middle moves the other way: further out and across. The Map is as far out as the camera goes: there two fingers only go closer.
  if (level === 1)
    await gesture("two fingers together, their middle moving", await bareOf(70), async (s) => {
      await touch("touchStart", pair(s, 70, 0, 0));
      for (let i = 1; i <= 14; i++) {
        await touch("touchMove", pair(s, 70 - i * 2, -i * 4, i * 2));
        await page.waitForTimeout(20);
      }
    });
  // One finger on a board and one on the ground beside it, apart and moving: one pinch, as two on the ground are.
  await gesture("one finger on a board, one beside it, apart and moving", await onABoard(), async ({ board, ground }) => {
    const away = { x: Math.sign(ground.x - board.x), y: 0 };
    const at = (i) => two({ x: board.x - away.x * i * 2 + i * 3, y: board.y + i * 2 }, { x: ground.x + away.x * i * 2 + i * 3, y: ground.y + i * 2 });
    await touch("touchStart", at(0));
    for (let i = 1; i <= 14; i++) {
      await touch("touchMove", at(i));
      await page.waitForTimeout(20);
    }
  });
  // Two fingers apart and let go of, and one finger's drag at once: a pan within a breath of a zoom.
  await gesture("a pinch let go of, and a pan straight after", await bareOf(40), async (s) => {
    await touch("touchStart", pair(s, 40, 0, 0));
    for (let i = 1; i <= 7; i++) {
      await touch("touchMove", pair(s, 40 + i * 4, 0, 0));
      await page.waitForTimeout(20);
    }
    await touch("touchEnd", []);
    await page.waitForTimeout(60);
    await touch("touchStart", [{ x: s.x, y: s.y, id: 3 }]);
    for (let i = 1; i <= 12; i++) {
      await touch("touchMove", [{ x: s.x + i * 6, y: s.y + i * 3, id: 3 }]);
      await page.waitForTimeout(20);
    }
  });
  return { where, runs, ok: runs.length > 0 && runs.every((one) => one.ok) };
}

/* ------------------------------------------------------------------ */
/* The run                                                             */
/* ------------------------------------------------------------------ */

let browser;
/** One gesture on a page of its own, what it answers kept in `list`. */
const gesture = (name, list, options, device, run) => ({
  name,
  keys: [Object.keys(seen).find((key) => seen[key] === list)],
  run: async (engine) => {
    const context = await browser.newContext(options(engine));
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(`${engine} ${device}: ${error.message}`));
    const where = { engine, device };
    try {
      list.push(await run(page, where));
    } catch (error) {
      list.push({ where, ok: false, error: String(error?.message ?? error) });
    }
    await context.close().catch(() => {});
  },
});
/*
 * AT NEARBY A HAND PANS EVERY DISTRICT OUT FROM UNDER THE PAGE (Graview HQ
 * feature:f-nearby-pans-past-the-flyout). The page beside the city stands
 * over it without taking room from it, and the camera reached as if the
 * whole window were the city's: closer than the city fits, a district under
 * the page could not be panned out from under it. On the rich app beside a
 * record's page, as Nearby frames it and closer by a pinch, each district in
 * turn is panned toward the middle of what the bar, the page and the level
 * control leave, and must stand there whole; and its name, where the face
 * draws it, whole in that part too, never cut by the window's edge.
 */
async function nearbyReach(browser, device, closer) {
  const phone = device.width <= 600;
  const where = { device: `${device.width}×${device.height}`, closer };
  const context = await browser.newContext({ viewport: device, colorScheme: "dark" });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`nearbyReach ${where.device}: ${error.message}`));
  const result = { where, stranded: [], cut: [], kinds: 0, unnamed: [], named: 0, zoom: null };
  try {
    await page.goto(`${richHost.url}/formations/formation-3?theme=dark`, { waitUntil: "load" });
    await ready(page);
    await page.keyboard.press("2");
    await restAt(page, 1, 15_000);
    // The city's side: under the bar, beside the page (above the sheet on a phone), above the level control.
    const side = await page.evaluate(() => {
      const panel = document.querySelector("[data-graview-one-place]").getBoundingClientRect();
      const bar = document.querySelector('[data-testid="one-place-bar"]').getBoundingClientRect().bottom;
      const dock = document.querySelector("[data-graview-one-face-dock]")?.getBoundingClientRect();
      const foot = innerWidth <= 600 ? Math.min(panel.top, dock ? dock.top : panel.top) : dock ? dock.top : innerHeight;
      return { x: 0, y: bar, right: innerWidth <= 600 ? innerWidth : panel.left, bottom: foot };
    });
    result.side = side;
    const read = () =>
      page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll("[data-graview-district-tag]")].map((el) => {
            const kind = el.getAttribute("data-graview-district-tag");
            const style = getComputedStyle(el);
            const name = el.getBoundingClientRect();
            const tile = document.querySelector(`[data-testid="one-place-city"] [data-graview-plot="kind:${kind}"] .graview-plot-tile`)?.getBoundingClientRect();
            const box = (r) => ({ x: Math.round(r.left), y: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) });
            return [kind, { name: box(name), drawn: style.visibility !== "hidden" && Number(style.opacity) > 0.5, tile: tile ? box(tile) : null }];
          }),
        ),
      );
    const inside = (b) => b.x >= side.x - 1 && b.y >= side.y - 1 && b.right <= side.right + 1 && b.bottom <= side.bottom + 1;
    // A district drawn larger than the side, closer, is brought in as far as it can be: across the side's middle on that axis.
    const along = (lo, hi, from, to) => (hi - lo > to - from ? lo <= (from + to) / 2 && hi >= (from + to) / 2 : lo >= from - 1 && hi <= to + 1);
    const reached = (b) => along(b.x, b.right, side.x, side.right) && along(b.y, b.bottom, side.y, side.bottom);
    const mid = { x: (side.x + side.right) / 2, y: (side.y + side.bottom) / 2 };
    const kinds = Object.keys(await read());
    result.kinds = kinds.length;
    /*
     * EVERY DISTRICT IN THE CITY'S SIDE SAYS ITS NAME THERE (Graview HQ
     * feature:f-nearby-names-every-district-in-view). As Nearby frames it and
     * closer, before any pan: each district with half its plate or more in
     * the part the page, the bar and the control leave has its name drawn,
     * whole inside that part. And a wheel's zoom over a district in that part
     * keeps the point under the pointer where it was.
     */
    await page.keyboard.press("2");
    await restAt(page, 1, 15_000);
    for (let turn = 0; turn < closer; turn++) {
      await page.mouse.move(mid.x, mid.y);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, -60);
      await page.keyboard.up("Control");
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(700);
    await settled(page, { most: 600 });
    const share = (t) => (Math.max(0, Math.min(t.right, side.right) - Math.max(t.x, side.x)) * Math.max(0, Math.min(t.bottom, side.bottom) - Math.max(t.y, side.y))) / Math.max(1, (t.right - t.x) * (t.bottom - t.y));
    const framed = await read();
    for (const [kind, one] of Object.entries(framed)) {
      if (!one.tile || share(one.tile) < 0.5) continue;
      if (one.drawn && inside(one.name)) result.named++;
      else result.unnamed.push({ kind, tile: one.tile, name: one.drawn ? one.name : null });
    }
    // The wheel's zoom about the pointer: over the district nearest the side's middle, closer as framed and back out where already closer, and the same point of it under the pointer after.
    const aim = Object.entries(framed)
      .filter(([, one]) => one.tile && share(one.tile) >= 0.5)
      .map(([kind, one]) => ({ kind, at: { x: (one.tile.x + one.tile.right) / 2, y: (one.tile.y + one.tile.bottom) / 2 }, tile: one.tile }))
      .sort((a, b) => Math.hypot(a.at.x - mid.x, a.at.y - mid.y) - Math.hypot(b.at.x - mid.x, b.at.y - mid.y))[0];
    if (aim) {
      const clampIn = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const pointer = { x: clampIn(aim.at.x + (aim.tile.right - aim.tile.x) / 5, side.x + 40, side.right - 40), y: clampIn(aim.at.y, side.y + 40, side.bottom - 40) };
      const fraction = (t) => ({ x: (pointer.x - t.x) / (t.right - t.x), y: (pointer.y - t.y) / (t.bottom - t.y) });
      const before = fraction(aim.tile);
      await page.mouse.move(pointer.x, pointer.y);
      await page.keyboard.down("Control");
      for (let notch = 0; notch < 3; notch++) {
        await page.mouse.wheel(0, closer > 0 ? 60 : -60);
        await page.waitForTimeout(40);
      }
      await page.keyboard.up("Control");
      await page.waitForTimeout(700);
      await settled(page, { most: 600 });
      const now = (await read())[aim.kind]?.tile;
      const grew = now ? (now.right - now.x) / (aim.tile.right - aim.tile.x) : 0;
      // Where the point that was under the pointer is now, in pixels.
      const drift = now ? Math.hypot(now.x + before.x * (now.right - now.x) - pointer.x, now.y + before.y * (now.bottom - now.y) - pointer.y) : Infinity;
      result.zoom = { kind: aim.kind, pointer, grew: Number(grew.toFixed(3)), drift: Number(drift.toFixed(1)), ok: Math.abs(Math.log(grew)) > 0.05 && drift <= 4 };
    }
    for (const kind of kinds) {
      // Back to Nearby's framing, and closer by a pinch where the claim asks it.
      await page.keyboard.press("2");
      await restAt(page, 1, 15_000);
      for (let turn = 0; turn < closer; turn++) {
        await page.mouse.move(mid.x, mid.y);
        await page.keyboard.down("Control");
        await page.mouse.wheel(0, -60);
        await page.keyboard.up("Control");
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(700);
      let now = (await read())[kind];
      for (let step = 0; step < 6 && now?.tile; step++) {
        const dx = mid.x - (now.tile.x + now.tile.right) / 2;
        const dy = mid.y - (now.tile.y + now.tile.bottom) / 2;
        if (Math.hypot(dx, dy) < 4) break;
        await page.mouse.move(Math.min(mid.x, side.right - 30), Math.min(mid.y, side.bottom - 30));
        await page.mouse.wheel(-dx, -dy);
        await page.waitForTimeout(600);
        now = (await read())[kind];
      }
      await settled(page, { most: 600 });
      now = (await read())[kind];
      if (!now?.tile || !reached(now.tile)) result.stranded.push({ kind, tile: now?.tile ?? null });
      if (now?.drawn && !inside(now.name)) result.cut.push({ kind, name: now.name });
    }
  } catch (error) {
    result.error = String(error?.message ?? error);
  }
  await context.close().catch(() => {});
  return { ...result, phone, ok: Boolean(!result.error && result.kinds > 0 && result.stranded.length === 0 && result.cut.length === 0) };
}
/** What `nearbyReach` read before any pan: every district in the city's side named whole there, and the wheel's zoom about the pointer. */
const namedInTheSide = (one) => ({ where: one.where, named: one.named, unnamed: one.unnamed, zoom: one.zoom, error: one.error, ok: Boolean(!one.error && one.named > 0 && one.unnamed?.length === 0 && one.zoom?.ok) });
const onDesk = (name, list, run) => gesture(`desk/${name}`, list, () => ({ viewport: DESK }), "desk 1440×900", run);
const onPhone = (name, list, run, more = {}) => ({ ...gesture(`phone/${name}`, list, (engine) => ({ ...devices[PHONE], ...(engine === "chromium" ? {} : { isMobile: false }) }), PHONE, run), ...more });
const CHROMIUM = { engines: ["chromium"] };
const sized = ({ width, height }) => `${width}x${height}`;
/*
 * THE STEPS, each on pages of its own, so the chain runs them in parts
 * (lib/parts.mjs): `--steps=phone,rich` takes those, `--not=…` the rest.
 * `keys` are the lists `--only` names a step by; a step with none runs only
 * when `--only` names nothing, and `engines` is where it runs at all.
 */
const steps = chooseSteps([
  onDesk("switch", seen.switch, (page, where) => noSwitch(page, where)),
  onDesk("button", seen.button, (page, where) => theButton(page, where, false)),
  onDesk("node", seen.node, (page, where) => sameNode(page, where, false)),
  onDesk("views", seen.views, (page, where) => views(page, where)),
  onDesk("chosen", seen.chosen, (page, where) => chosen(page, where)),
  onDesk("free", seen.free, (page, where) => freeCity(page, where)),
  onDesk("overshoot", seen.overshoot, (page, where) => noOvershoot(page, where)),
  onDesk("bar", seen.bar, (page, where) => bar(page, where)),
  onDesk("viewLines", seen.viewLines, (page, where) => linesOfEveryView(page, where)),
  onDesk("risen", seen.risen, (page, where) => history(page, where)),
  onDesk("resize", seen.resize, (page, where) => resize(page, where, false)),
  onDesk("chosenRecord", seen.chosenRecord, (page, where) => chosenRecord(page, where)),
  onDesk("offSight", seen.offSight, (page, where) => offSight(page, where)),
  onDesk("shortcutsRun", seen.shortcutsRun, (page, where) => shortcuts(page, where)),
  onDesk("sliderRun", seen.sliderRun, (page, where) => slider(page, where)),
  onDesk("legend", seen.legend, (page, where) => legend(page, where)),
  onDesk("nearbyZoom", seen.nearbyZoom, (page, where) => nearbyByHand(page, where)),
  onDesk("panelPinch", seen.panelPinch, (page, where) => panelByHand(page, where)),
  onDesk("panelWidth", seen.panelWidth, (page, where) => panelWidth(page, where)),
  onDesk("panelSpacing", seen.panelSpacing, (page, where) => panelSpacing(page, where)),
  onDesk("panStill/nearby", seen.panStill, (page, where) => panStill(page, where, { level: 1, phone: false })),
  onDesk("panStill/city", seen.panStill, (page, where) => panStill(page, where, { level: 2, phone: false })),
  onPhone("button", seen.button, (page, where) => theButton(page, where, true)),
  onPhone("node", seen.node, (page, where) => sameNode(page, where, true)),
  onPhone("views", seen.views, (page, where) => views(page, where)),
  onPhone("overshoot", seen.overshoot, (page, where) => noOvershoot(page, where)),
  onPhone("bar", seen.bar, (page, where) => bar(page, where)),
  onPhone("resize", seen.resize, (page, where) => resize(page, where, true)),
  onPhone("pinch", seen.pinch, (page, where) => pinch(page, where), CHROMIUM),
  onPhone("sliderRun", seen.sliderRun, (page, where) => slider(page, where)),
  onPhone("phoneCity", seen.phoneCity, (page, where) => phoneCityByHand(page, where), CHROMIUM),
  onPhone("panStill/nearby", seen.panStill, (page, where) => panStill(page, where, { level: 1, phone: true }), CHROMIUM),
  onPhone("panStill/city", seen.panStill, (page, where) => panStill(page, where, { level: 2, phone: true }), CHROMIUM),
  onPhone("pinchPan/nearby", seen.pinchPan, (page, where) => pinchAndPan(page, where, { level: 1 }), CHROMIUM),
  onPhone("pinchPan/city", seen.pinchPan, (page, where) => pinchAndPan(page, where, { level: 2 }), CHROMIUM),
  { name: "viewInPanel", keys: ["viewInPanel"], run: async () => seen.viewInPanel.push(await viewRootInPanel(browser)) },
  {
    name: "root",
    keys: ["switch"],
    run: async (engine) => seen.switch.push(await rootIsTheOneFace(browser, { engine, device: "desk 1440×900" }).catch((error) => ({ ok: false, error: String(error?.message ?? error) }))),
  },
  ...[{ width: 1520, height: 900 }, { width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 768, height: 1024 }, { width: 360, height: 640 }].map((device) => ({
    name: `rich/${sized(device)}`,
    keys: ["rich"],
    run: () => rich(browser, device),
  })),
  ...[{ width: 390, height: 844 }, { width: 412, height: 915 }].map((device) => ({
    name: `richPhoneLines/${sized(device)}`,
    keys: ["rich"],
    run: async () => seen.richPhoneLines.push(await richPhoneLines(browser, device)),
  })),
  ...["deep-time", "harbor"].flatMap((app) =>
    [{ width: 1520, height: 900 }, { width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 844, height: 390 }].map((device) => ({
      name: `homeReads/${app}/${sized(device)}`,
      keys: ["rich", "homeReads"],
      run: async () => {
        const read = await homeReads(browser, device, app);
        seen.homeReadSize.push({ where: read.where, zoom: read.zoom, least: read.least, error: read.error, ok: Boolean(!read.error && read.least && read.least.times >= HOME_READS) });
        seen.homeReadBeside.push({ where: read.where, names: read.names, boards: read.boards, error: read.error, ok: Boolean(!read.error && read.names.seen > 0 && read.names.astray.length === 0 && read.names.unnamed.length === 0 && read.boards.astray.length === 0) });
      },
    })),
  ),
  ...[{ width: 1440, height: 900 }, { width: 1100, height: 760 }, { width: 390, height: 844 }].flatMap((device) =>
    [0, 8].map((closer) => ({
      name: `rich/reach/${sized(device)}/${closer === 0 ? "framed" : "closer"}`,
      keys: ["rich", "nearbyReach"],
      ...CHROMIUM,
      run: async () => seen.nearbyReach.push(await nearbyReach(browser, device, closer)),
    })),
  ),
  { name: "recordInPlace", keys: ["rich"], ...CHROMIUM, run: () => recordInPlace(browser) },
  { name: "drawnOnce", keys: ["rich"], ...CHROMIUM, run: () => drawnOnce(browser) },
  { name: "menuAcrossArrival", keys: ["rich"], run: (engine) => menuOpenAcrossArrival(browser, engine) },
  ...["light", "dark"].map((scheme) => ({
    name: `strips/${scheme}`,
    ...CHROMIUM,
    run: async () => {
      const taken = [await strip(browser, { viewport: DESK, colorScheme: scheme }, `desk-${scheme}`), await strip(browser, { ...devices[PHONE], colorScheme: scheme }, `phone-${scheme}`)];
      report.strips = [...(report.strips ?? []), ...taken.map((path) => path.slice(repoRoot.length + 1))];
    },
  })),
  { name: "duplicate", once: true, run: async () => seen.duplicate.push(await duplicate().catch((error) => ({ ok: false, error: String(error?.message ?? error) }))) },
]);
const asksOf = (step) => !only || (step.keys ?? []).some((key) => only.includes(key));
/** A run of some of the steps: a claim none of them was about is left unmade, for the part that has its step to make. */
const partial = process.argv.some((arg) => arg.startsWith("--steps=") || arg.startsWith("--not="));
const todo = await serving("todo", portFor("todo"), repoRoot);
const richHost = await serveRich(repoRoot);
try {
  mkdirSync(STRIPS, { recursive: true });
  const timed = async (step, engine) => {
    const began = Date.now();
    await step.run(engine);
    const name = engine === "chromium" || engine === undefined ? step.name : `${step.name} (${engine})`;
    (report.stepSeconds ??= {})[name] = Math.round((Date.now() - began) / 100) / 10;
  };
  for (const engine of engines) {
    browser = await launchEngine(engine);
    for (const step of steps) if (!step.once && asksOf(step) && (!step.engines || step.engines.includes(engine))) await timed(step, engine);
    await browser.close();
    browser = undefined;
  }
  for (const step of steps) if (step.once && asksOf(step)) await timed(step);

  // One run of the history holds three claims.
  for (const run of seen.risen.splice(0)) {
    seen.risen.push({ ...run, ok: Boolean(run.madeRises && run.droppedRisesGoingBack) });
    seen.sunk.push({ where: run.where, ok: Boolean(run.droppedSinks && run.madeSinksGoingBack), droppedSinks: run.droppedSinks, madeSinksGoingBack: run.madeSinksGoingBack, ...(run.droppedSinks && run.madeSinksGoingBack ? {} : { trails: run.trails }), error: run.error });
    seen.scrubbed.push({ where: run.where, ok: Boolean(run.untouchedOneNode && run.takenBackMidSinkIsTheSameNode && run.buttonMovesInThePast), untouchedOneNode: run.untouchedOneNode, takenBackMidSinkIsTheSameNode: run.takenBackMidSinkIsTheSameNode, buttonMovesInThePast: run.buttonMovesInThePast, error: run.error });
    seen.takenBack.push({ where: run.where, ok: Boolean(run.takenBack?.ok), ...run.takenBack, ...(run.takenBack?.ok ? {} : { trail: run.trails?.made }), error: run.error });
  }
  const every = (list) => list.length > 0 && list.every((one) => one.ok);
  report.checks.theFaceOffersNoSwitch = { held: seen.switch, ok: every(seen.switch) };
  report.checks.oneControlAtTheBottomLeftSaysTheLevel = { held: seen.button, ok: every(seen.button) };
  report.checks.theSameNodeMovesThroughEveryLevel = { held: seen.node, ok: every(seen.node) };
  report.checks.lineEndsAreExactEveryFrame = { held: seen.lines, ok: every(seen.lines) };
  report.checks.levelMovesNeverOvershoot = { held: seen.overshoot, ok: every(seen.overshoot) };
  report.checks.theCityHasNoShear = { held: seen.shear, ok: every(seen.shear) };
  report.checks.theBarStaysOnScreenAndUsableAtEveryLevel = { held: seen.bar, ok: every(seen.bar) };
  report.checks.everyViewStandsAtTheCity = { held: seen.views, ok: every(seen.views) };
  report.checks.aViewStandsOnItsOwnDistrict = { held: seen.stand, ok: every(seen.stand) };
  report.checks.noViewCoversADistrictsBuildingsOrLabel = { held: seen.cover, ok: every(seen.cover) };
  report.checks.everyViewIsInsideTheWindowBelowTheBar = { held: seen.inside, ok: every(seen.inside) };
  report.checks.everyKindsNameIsReadableAtCity = { held: seen.names, ok: every(seen.names) };
  report.checks.choosingAnythingAtCityLandsAtNearbyAndStays = { held: seen.chosen, ok: every(seen.chosen) };
  report.checks.clickingTheGroundDeselectsAndStaysAtCity = { held: seen.ground, ok: every(seen.ground) };
  report.checks.zoomingWithNothingSelectedStaysInTheCity = { held: seen.free, ok: every(seen.free) };
  report.checks.everyViewThatShowsRecordsDrawsItsLines = { held: seen.viewLines, ok: every(seen.viewLines) };
  report.checks.aRecordMadeInTheRangeRisesAsTheScrubCrossesIt = { held: seen.risen, ok: every(seen.risen) };
  report.checks.aRemovedRecordComesDown = { held: seen.sunk, ok: every(seen.sunk) };
  report.checks.theSameNodeIsKeptWhileScrubbing = { held: seen.scrubbed, ok: every(seen.scrubbed) };
  report.checks.aBuildingTakenBackMidSinkRisesFromTheHeightItReached = { held: seen.takenBack, ok: every(seen.takenBack) };
  report.checks.theNearbyPanelResizesByDragAndKeyboard = { held: seen.resize, ok: every(seen.resize) };
  report.checks.linesStayExactWhileResizing = { held: seen.resizeLines, ok: every(seen.resizeLines) };
  report.checks.theChosenWidthIsKeptAcrossLevelMoves = { held: seen.resizeKept, ok: every(seen.resizeKept) };
  report.checks.aPinchOnThePageIsTheBrowsersOwnAndBesideTheCityMovesTheCamera = { held: seen.pinch, ok: every(seen.pinch) };
  report.checks.atNearbyTheSelectedRecordStandsOutFromItsRelated = { held: seen.standsOut, ok: every(seen.standsOut) };
  report.checks.atNearbyNoCitySideConnectionLabelsForTheSelectedRecord = { held: seen.noCityWords, ok: every(seen.noCityWords) };
  report.checks.connectedNeverRepeatsOrCoversThePage = { held: seen.connected, ok: every(seen.connected) };
  report.checks.noLineCrossesTheNearbyPanel = { held: seen.crossing, ok: every(seen.crossing) };
  report.checks.whereNearbyCannotTakeItAllInTheRecordStaysInSightAndALinePointsTowardTheRest = { held: seen.pointsOut, ok: every(seen.pointsOut) };
  report.checks.levelShortcutsMoveLevelsAndAreShown = { held: seen.shortcuts, ok: every(seen.shortcuts) };
  report.checks.theLevelKeysTurnOffAndTheLegendSaysSo = { held: seen.keysTurnOff, ok: every(seen.keysTurnOff) };
  report.checks.browserZoomKeysAreNotTaken = { held: seen.zoomKeys, ok: every(seen.zoomKeys) };
  report.checks.shortcutsDoNotFireInAField = { held: seen.inField, ok: every(seen.inField) };
  report.checks.theControlCollapsesToASliderNamingTheLevel = { held: seen.folds, ok: every(seen.folds) };
  report.checks.draggingTheSliderScrubsTheLevels = { held: seen.dragged, ok: every(seen.dragged) };
  report.checks.theCollapsedControlIsClearlySmallerAndTheSameHeight = { held: seen.small, ok: every(seen.small) };
  report.checks.theLegendAndTooltipsAreReachableInBothStates = { held: seen.legend, ok: every(seen.legend) };
  report.checks.theCollapsedChoiceIsKept = { held: seen.keptChoice, ok: every(seen.keptChoice) };
  report.checks.aDuplicateViewIsFound = { held: seen.duplicate, ok: every(seen.duplicate) };
  report.checks.aRichAppsCityAndNearbyHaveNothingStandingOnAnythingElse = { held: seen.richClear, ok: every(seen.richClear) };
  report.checks.everyDistrictAtTheCityNamesItsKind = { held: seen.richNamed, ok: every(seen.richNamed) };
  report.checks.noNameOrTitleIsCutOffOrWrapsAt1280Or390 = { held: seen.richWords, ok: every(seen.richWords) };
  report.checks.noBoardTitleSplitsAWord = { held: seen.titleSplits, ok: every(seen.titleSplits) };
  report.checks.theLegendIsClosedUntilOpenedAndOnceOpenedStaysOpenOnLaterVisits = { held: seen.richLegend, ok: every(seen.richLegend) };
  report.checks.noBoardOrDistrictNameLeapsBetweenFrames = { held: seen.richSmooth, ok: every(seen.richSmooth) };
  report.checks.everythingTheKeyboardReachesInTheCityIsSeen = { held: seen.richFocusSeen, ok: every(seen.richFocusSeen) };
  report.checks.aDistrictsProblemsOpenFromTheCityAndNearbyByPointerAndKeyboard = { held: seen.richProblems, ok: every(seen.richProblems) };
  report.checks.aDragBegunOnABoardPansTheCityAndAPressOpensTheView = { held: seen.richHand, ok: every(seen.richHand) };
  report.checks.eachViewsBoardIsDrawnAsThatViewAndNoTwoAlike = { held: seen.richViews, ok: every(seen.richViews) };
  report.checks.atNearbyEveryBuildingInSightIsSeenAndEveryLineEndsOnOne = { held: seen.richRecords, ok: every(seen.richRecords) };
  report.checks.onAPhoneTheLinesIntoOneDistrictRiseAsOneAndNoLineCrossesAHeadingOrALabel = { held: seen.richPhoneLines, ok: every(seen.richPhoneLines) };
  report.checks.atNearbyEachDistrictsNameStandsBesideItsOwnDistrictOnTheHomeAndARichPage = { held: seen.richNamesBeside, ok: every(seen.richNamesBeside) };
  report.checks.atNearbyTheHomesCityDrawsNoSmallerThanIn021 = { held: seen.richHomeScale, ok: every(seen.richHomeScale) };
  report.checks.atNearbyTheHomesPlotsAreDrawnLargeEnoughToRead = { held: seen.homeReadSize, ok: every(seen.homeReadSize) };
  report.checks.atNearbyOnARichHomeEveryNameAndViewInSightStandsBesideItsOwnDistrict = { held: seen.homeReadBeside, ok: every(seen.homeReadBeside) };
  report.checks.atNearbyEveryViewOfADistrictInSightHasABoard = { held: seen.richNearbyViews, ok: every(seen.richNearbyViews) };
  report.checks.noDistrictControlStandsUnderTheBarThePageOrTheLevelControl = { held: seen.richControls, ok: every(seen.richControls) };
  report.checks.everyKindsBoardStandsOnItsOwnDistrictEvenWhereThePageCoversOne = { held: seen.richOwnDistrict, ok: every(seen.richOwnDistrict) };
  report.checks.noBoardsWordsAreSmallerThanNinePixels = { held: seen.richLegible, ok: every(seen.richLegible) };
  report.checks.atNearbyTheHomeFramesTheWholeCityBesideThePageOrWhereItCannotItsViewsDistrictsAndAsNearTheMiddleAsThatAllows = { held: seen.richHomeNearby, ok: every(seen.richHomeNearby) };
  report.checks.atNearbyOnTheHomeTheDistrictsItsViewsShowStandOnTheCitysSideAsManyAsFitThereAtAReadableSize = { held: seen.richHomeViews, ok: every(seen.richHomeViews) };
  report.checks.atNearbyOnTheHomeNoNameOrBoardStandsOnAnotherOrOnADistrictsCount = { held: seen.richHomeClear, ok: every(seen.richHomeClear) };
  report.checks.atNearbyOnARichPageNoLineCrossesAnotherPartInThePanel = { held: seen.richPanelCrossings, ok: every(seen.richPanelCrossings) };
  report.checks.theBoardsStandUnderTheLines = { held: seen.richBoardsUnder, ok: every(seen.richBoardsUnder) };
  report.checks.theLevelControlShowsOneChosenLevelAfterTheKeys = { held: seen.richOneLevel, ok: every(seen.richOneLevel) };
  report.checks.aRecordOpenedInTheCityIsLitWhereItStandsInItsDistrictAndTheCameraStaysWhereEverythingItFramesIsInSight = { held: seen.recordInPlace, ok: every(seen.recordInPlace) };
  report.checks.whetherTheRestOfTheCityFadesIsOneRuleOnAFreshLoadAndAfterAPress = { held: seen.oneRuleFades, ok: every(seen.oneRuleFades) };
  report.checks.noLinksWordsFloatOverTheCityAfterARecordIsOpenedThere = { held: seen.noWordsAfterPress, ok: every(seen.noWordsAfterPress) };
  report.checks.thePageIsDrawnOnceAndItsElementsFocusAndTypedWordSurviveTheOneFacesArrival = { held: seen.drawnOnce, ok: every(seen.drawnOnce) };
  report.checks.anAppMenuOpenAsTheOneFaceArrivesStaysOpenWithTheKeyboardInItAndItsMarkSaysSo = { held: seen.menuAcrossArrival, ok: every(seen.menuAcrossArrival) };
  report.checks.noBoardsPostCrossesADistrictsName = { held: seen.richPosts, ok: every(seen.richPosts) };
  report.checks.aPostCrossesABoardOnlyUnderIt = { held: seen.richPostsUnder, ok: every(seen.richPostsUnder) };
  report.checks.aDistrictsWarningChipOpensTheProblemsOfThatKindAlone = { held: seen.richProblemsOfKind, ok: every(seen.richProblemsOfKind) };
  report.checks.atNearbyAPinchOverTheCityZoomsItAndThePanelAndTheLevelStay = { held: seen.nearbyZoom, ok: every(seen.nearbyZoom) };
  report.checks.atNearbyADragOrAScrollOverTheCityPansIt = { held: seen.nearbyPan, ok: every(seen.nearbyPan) };
  report.checks.atNearbyEveryDistrictPansWholeIntoWhatThePageLeaves = { held: seen.nearbyReach, ok: every(seen.nearbyReach) };
  report.checks.atNearbyEveryDistrictInTheCitysSideSaysItsNameThereAndAWheelZoomsAboutThePointer = { held: seen.nearbyReach.map(namedInTheSide), ok: seen.nearbyReach.length > 0 && seen.nearbyReach.every((one) => namedInTheSide(one).ok) };
  report.checks.atNearbyTheLevelControlAndItsKeyBringTheCameraBackToNearby = { held: seen.nearbyBack, ok: every(seen.nearbyBack) };
  report.checks.atNearbyAPinchOverThePanelStepsTheLevelAndAScrollScrollsThePage = { held: seen.panelPinch, ok: every(seen.panelPinch) };
  report.checks.onAPhoneTheCityAboveTheSheetTakesAPinchAndADrag = { held: seen.phoneCity, ok: every(seen.phoneCity) };
  report.checks.aDesksPanelOpensAt55PercentHeldTo1192AndKeepsTheWidthDragged = { held: seen.panelWidth, ok: every(seen.panelWidth) };
  report.checks.thePageInThePanelTakesAPanelsGutterAndSaysSo = { held: seen.panelSpacing, ok: every(seen.panelSpacing) };
  report.checks.aViewsRootSaysItIsInThePanelAtNearbyAndNotOnAFullPage = { held: seen.viewInPanel, ok: every(seen.viewInPanel) };
  // One run at each level holds two claims: the pans', and the zooms'.
  const ofRuns = (zoom) => seen.panStill.map((one) => ({ ...one, runs: (one.runs ?? []).filter((run) => run.zoom === zoom), ok: !one.error && (one.runs ?? []).some((run) => run.zoom === zoom) && (one.runs ?? []).filter((run) => run.zoom === zoom).every((run) => run.ok) }));
  const pans = ofRuns(false);
  const zooms = ofRuns(true);
  report.checks.duringAPinchThatPansEveryBoardAndNameStaysFastenedToItsDistrictEveryFrame = { held: seen.pinchPan, ok: every(seen.pinchPan) };
  report.checks.letGoOfAPanEveryBoardAndNameStaysWhereTheLastFrameDrewIt = { held: pans, ok: every(pans) };
  report.checks.letGoOfAZoomEveryBoardAndNameGoesOnFromWhereTheLastFrameDrewIt = { held: zooms, ok: every(zooms) };
  // Every wait for the face to rest (`still`) came to an end, and how long the longest took.
  const unrested = rests.filter((one) => !one.ok);
  report.checks.theFaceComesToRestAfterEveryMove = { waits: rests.length, longest: Math.max(0, ...rests.map((one) => one.ms)), neverRested: unrested, ok: (rests.length > 0 || Boolean(only)) && unrested.length === 0 };
  // How long each move to a level took, and in how many frames: the pace the page was drawn at, read when a wait for a level ran out.
  const slowest = [...arrivals].sort((a, b) => b.ms - a.ms).slice(0, 5);
  report.pace = { arrivals: arrivals.length, missed: arrivals.filter((one) => !one.ok).slice(0, 12), slowest, msPerFrame: Number((arrivals.reduce((sum, one) => sum + one.ms, 0) / Math.max(1, arrivals.reduce((sum, one) => sum + one.drawn, 0))).toFixed(1)) };
  report.checks.noPageThrew = { errors, ok: errors.length === 0 };
  // A run of some claims alone (`--only=nearbyZoom,panelWidth`, while working on them) says only those.
  if (only) for (const [name, check] of Object.entries(report.checks)) if (name !== "noPageThrew" && Array.isArray(check.held) && check.held.length === 0) delete report.checks[name];
  // A part of the steps makes the claims its steps are about, and says which it had nothing to judge: the whole verdict asks that some part made each (mergeParts).
  if (partial && !only) {
    report.unmade = Object.entries(report.checks)
      .filter(([name, check]) => (Array.isArray(check.held) && check.held.length === 0) || (name === "theFaceComesToRestAfterEveryMove" && check.waits === 0))
      .map(([name]) => name);
    for (const name of report.unmade) delete report.checks[name];
  }
  // A run of some claims alone is never the verdict: it says what it ran, and does not pass.
  report.passed = !only && Object.values(report.checks).every((check) => check.ok);
  if (only) report.only = only;
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
  todo.stop();
  richHost.stop();
}

// A part writes beside the whole verdict, which the chain makes from the parts (lib/parts.mjs).
const out = partPath(resolve(repoRoot, "docs/one-face.json"));
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error}\n`);
process.stdout.write(`wrote ${out.slice(repoRoot.length + 1)}\n`);
process.exit(report.passed ? 0 : 1);
