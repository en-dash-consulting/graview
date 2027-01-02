/**
 * WHAT A BUILD ADDS TO EVERY BYTE BUDGET, NOT ONLY THE ONES IT PUTS OVER
 * (Graview HQ lesson:builds-report-growth-not-only-overs).
 *
 * Batch 0.2.41 measured every face 14.9 KB over main where its builds'
 * reports added up to about 5 KB: a build that stayed under a ceiling said
 * nothing of what it grew, and the batch spent an hour attributing the
 * rest before its raises could be trusted. So a build measures every entry
 * a test holds to a byte ceiling, once on its base and once at the end,
 * and its report carries every row of the difference, a zero row too.
 *
 * Every entry here is measured by the function its test measures it with
 * (`bundleSize`, `measureHostedPage`, `measureComposerDoor`,
 * `measureComposerAlone`, `bundleWorker`), never a copy of it, and
 * `tests/a-builds-report-names-every-byte-budget.test.ts` fails when a test
 * holds a ceiling this list does not name.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUDGETS, bundleSize, HOSTED_BUDGET_NAMES } from "./bundle-budget.mjs";
import {
  FACE_DOORS,
  HOSTED_PAGE_BUDGET,
  HOSTED_PAGE_COMPILED_BUDGET,
  HOSTED_PAGE_COMPILED_ENTRY,
  COMPOSER_BUDGET,
  beforeDrawnLimit,
  measureComposerAlone,
  measureComposerDoor,
  measureHostedPage,
} from "./hosted-page.mjs";
import { bundleWorker, WORKER_BUDGET, WORKER_BUDGET_NAME } from "./import-cost.mjs";
import { limitOf } from "./sizes.mjs";

/** A limit, or none while a budget has no entry in `scripts/sizes.json` yet, so `write-sizes.mjs --add` can measure it to count one. */
const limitOrNone = (limit) => {
  try {
    return limit();
  } catch {
    return undefined;
  }
};

/** The hosted page before each face draws, as `a-hosted-page-keeps-to-its-budget.test.ts` names it. */
export const beforeFaceName = (face) => `a hosted page before its ${face} face draws`;
export const COMPOSER_DOOR_NAME = "the composer a hosted page fetches";
export const COMPOSER_ALONE_NAME = "the composer, bundled alone";

/** Every byte budget a test or `inspect-pack.mjs` holds, by the name its claim says. */
export const BUDGET_ENTRY_NAMES = [
  ...BUDGETS.map((budget) => budget.name),
  ...HOSTED_BUDGET_NAMES,
  ...Object.keys(FACE_DOORS).map(beforeFaceName),
  COMPOSER_DOOR_NAME,
  COMPOSER_ALONE_NAME,
  WORKER_BUDGET_NAME,
];

/*
 * One row: what the budget holds (`minified`, `gzipped` where it holds
 * gzip), and where known what a page loads up front and what it fetches
 * later. `holds` says which of those the ceiling is on.
 */
const row = (name, holds, size, { upFront, later, budget } = {}) => ({
  name,
  holds,
  minified: size.minified,
  gzipped: size.gzipped ?? null,
  upFront: upFront ? { minified: upFront.minified, gzipped: upFront.gzipped ?? null } : null,
  later: later ? { minified: later.minified, gzipped: later.gzipped ?? null } : null,
  budget: budget ? { minified: budget.minified ?? null, gzipped: budget.gzipped ?? null } : null,
});

/** Every entry of `BUDGET_ENTRY_NAMES`, measured from this checkout (the worker from `dist/`, so after `pnpm build`). */
export async function measureEveryBudget(repo, { log = () => {} } = {}) {
  const rows = [];
  for (const budget of BUDGETS) {
    log(budget.name);
    const size = await bundleSize(repo, budget.entry, "all", { split: budget.split ?? true });
    const first = (budget.load ?? "all") === "first";
    const later = { minified: size.minified - size.upFront.minified, gzipped: size.gzipped - size.upFront.gzipped };
    rows.push(row(budget.name, first ? "up front" : "in all", first ? size.upFront : size, { upFront: size.upFront, later, budget }));
  }

  log("the hosted pages");
  const [hosted, handed] = await Promise.all([measureHostedPage(repo), measureHostedPage(repo, HOSTED_PAGE_COMPILED_ENTRY)]);
  rows.push(row(HOSTED_BUDGET_NAMES[0], "up front", hosted.upFront, { upFront: hosted.upFront, later: hosted.whenAsked, budget: HOSTED_PAGE_BUDGET }));
  rows.push(row(HOSTED_BUDGET_NAMES[1], "up front", handed.upFront, { upFront: handed.upFront, later: handed.whenAsked, budget: HOSTED_PAGE_COMPILED_BUDGET }));
  for (const [face, one] of Object.entries(hosted.beforeDrawn)) {
    rows.push(row(beforeFaceName(face), "up front and the face", one, { upFront: hosted.upFront, later: { minified: one.fetched }, budget: limitOrNone(() => beforeDrawnLimit(face)) }));
  }

  log(COMPOSER_DOOR_NAME);
  const door = await measureComposerDoor(repo);
  rows.push(row(COMPOSER_DOOR_NAME, "behind its door", door.door, { upFront: door.upFront, later: door.door, budget: COMPOSER_BUDGET.door }));
  log(COMPOSER_ALONE_NAME);
  rows.push(row(COMPOSER_ALONE_NAME, "in all", await measureComposerAlone(repo), { budget: limitOrNone(() => limitOf(COMPOSER_ALONE_NAME)) }));

  log(WORKER_BUDGET_NAME);
  const dir = mkdtempSync(join(tmpdir(), "graview-budget-delta-"));
  try {
    const worker = await bundleWorker(dir);
    rows.push(row(WORKER_BUDGET_NAME, "one bundle, gzipped", { minified: worker.bytes, gzipped: worker.gzipped }, { budget: { gzipped: WORKER_BUDGET.gzipped } }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const missing = BUDGET_ENTRY_NAMES.filter((name) => !rows.some((one) => one.name === name));
  if (missing.length > 0) throw new Error(`measured no row for ${missing.join(", ")}`);
  return rows;
}

const bytes = (n) => (n === null || n === undefined ? "–" : n.toLocaleString("en-US"));
const signed = (n) => (n === null ? "–" : n === 0 ? "0" : `${n > 0 ? "+" : "−"}${Math.abs(n).toLocaleString("en-US")}`);
const minus = (now, base) => (now === null || now === undefined || base === null || base === undefined ? null : now - base);

/** Each entry's change from a base, every entry in either, in the order measured. */
export function budgetDeltas(base, now) {
  const byName = new Map(base.map((one) => [one.name, one]));
  const names = [...now.map((one) => one.name), ...base.map((one) => one.name).filter((name) => !now.some((one) => one.name === name))];
  return names.map((name) => {
    const was = byName.get(name) ?? null;
    const is = now.find((one) => one.name === name) ?? null;
    return {
      name,
      holds: (is ?? was).holds,
      was,
      is,
      minified: minus(is?.minified, was?.minified),
      gzipped: minus(is?.gzipped, was?.gzipped),
      upFront: minus(is?.upFront?.minified, was?.upFront?.minified),
      later: minus(is?.later?.minified, was?.later?.minified),
    };
  });
}

/** The deltas as a markdown table a build's report carries whole: every entry, a zero row too. */
export function deltaMarkdown(deltas, { base = "the base", now = "this branch" } = {}) {
  const lines = [
    `Every byte budget, ${now} against ${base} (bytes; \`node scripts/budget-delta.mjs\`):`,
    "",
    "| Budget entry | Holds | Minified Δ | Gzipped Δ | Up front Δ | Later Δ | Now, minified / budget |",
    "|---|---|--:|--:|--:|--:|--:|",
  ];
  for (const one of deltas) {
    const status = !one.was ? " (new)" : !one.is ? " (gone)" : "";
    // The size the budget holds: minified, or gzipped where it holds only that (Cloud's worker).
    const held = one.is?.budget && one.is.budget.minified === null ? "gzipped" : "minified";
    const budget = one.is?.budget ? `${bytes(one.is[held])} / ${bytes(one.is.budget[held])}${held === "gzipped" ? " gzipped" : ""}${one.is[held] > one.is.budget[held] ? " **over**" : ""}` : bytes(one.is?.minified);
    lines.push(`| ${one.name}${status} | ${one.holds} | ${signed(one.minified)} | ${signed(one.gzipped)} | ${signed(one.upFront)} | ${signed(one.later)} | ${budget} |`);
  }
  const grew = deltas.filter((one) => one.minified !== 0).length;
  lines.push("", `${grew} of ${deltas.length} entries changed (one new or gone counts). "Up front" is what a page loads before anything is turned on, "later" what it fetches when asked; a row the measure cannot split says –.`, "");
  return lines.join("\n");
}
