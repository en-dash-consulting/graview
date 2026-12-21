import { error, type Finding } from "./findings.js";
import type { GraviewDocument } from "./schema.js";
import { MAX_VIEW_BLOCKS, MAX_VIEW_BLOCKS_IN_ALL, MAX_VIEW_DEPTH, VIEW_SLOTS } from "./views.js";

/*
 * THE LIMITS A VIEW IS DRAWN WITHIN, refused where a page compiles its
 * document (Graview HQ feature:f-view-checks-off-the-page).
 *
 * Every block of a view is worked out on every draw, and a list's records
 * each drawn by its own view, so a view is held to a size a page can draw
 * in time: blocks nest at most `MAX_VIEW_DEPTH` deep, a view holds at most
 * `MAX_VIEW_BLOCKS` at its top and `MAX_VIEW_BLOCKS_IN_ALL` in all. The
 * page's compile (`compile.ts`) refuses a view past them, as the checked
 * compile does: a page draws only a view it can draw in time, whatever its
 * host kept.
 *
 * What a block says, names and is shaped as is the checker's
 * (`view-check.ts`, asked by `judge.ts`): a block outside the vocabulary is
 * not drawn, a tone outside the kit is drawn quiet, a list's limit is
 * clamped and an expression is judged under a step budget where it is
 * drawn (`blocks.ts`), so a page leaves those words to its host.
 *
 * The walk counts every block a drawing could reach — under a `group` (but
 * a list's, which is how it is grouped) and under a `show` — so a block
 * the checker calls malformed is never a way past the count.
 */

/** The codes the limits are said under: the checker's view check says the same, and a checked compile says each once. */
export const VIEW_LIMIT_CODES: readonly string[] = ["view-depth", "view-size"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A list of blocks nested past the limit, at its path. */
export const depthFinding = (path: string): Finding => error("view-depth", path, `blocks nest at most ${MAX_VIEW_DEPTH} deep`, "flatten a group or a condition");

/** A view past its size, at `at`: `count` blocks at its top, `all` in all. */
export function sizeFinding(at: string, what: string, fix: string, count: number, all: number): Finding | undefined {
  if (count > MAX_VIEW_BLOCKS) return error("view-size", at, `${what} has ${count} blocks at its top; a view has at most ${MAX_VIEW_BLOCKS} there, a group or a condition counting as one`, `${fix}, or gather some into a group`);
  if (all > MAX_VIEW_BLOCKS_IN_ALL) return error("view-size", at, `${what} has ${all} blocks counting the ones inside its groups and conditions; a view has at most ${MAX_VIEW_BLOCKS_IN_ALL} in all`, fix);
  return undefined;
}

/** One view's blocks: its depth said where it is passed, its size at `at`. */
function oneView(list: unknown, at: string, what: string, fix: string, findings: Finding[]): void {
  let count = 0;
  let all = 0;
  const walk = (blocks: unknown, path: string, depth: number): void => {
    if (!Array.isArray(blocks)) return;
    if (depth > MAX_VIEW_DEPTH) {
      findings.push(depthFinding(path));
      return;
    }
    blocks.forEach((raw: unknown, i) => {
      if (depth === 1) count++;
      all++;
      if (!isObject(raw)) return;
      if (!("list" in raw)) walk(raw["group"], `${path}.${i}.group`, depth + 1);
      walk(raw["show"], `${path}.${i}.show`, depth + 1);
    });
  };
  walk(list, at, 1);
  const size = sizeFinding(at, what, fix, count, all);
  if (size) findings.push(size);
}

/**
 * The limits every view of a document is held to — each kind's slots, the
 * home (`views.home`) and each view drawn from blocks (`views.items`) —
 * each at the path the checker says it at. A view drawn from blocks is
 * told as a warning, as the checker tells it.
 */
export function viewLimits(document: GraviewDocument): Finding[] {
  const findings: Finding[] = [];
  const views = document.views as unknown;
  if (!isObject(views)) return findings;
  for (const [kind, specs] of Object.entries(views)) {
    if (kind === "items" && Array.isArray(specs)) continue;
    if (kind === "home" && Array.isArray(specs)) {
      oneView(specs, "views.home", "the home", "show less", findings);
      continue;
    }
    if (!isObject(specs)) continue;
    for (const slot of VIEW_SLOTS) if (specs[slot] !== undefined) oneView(specs[slot], `views.${kind}.${slot}`, `this ${slot}`, "show less, or move detail to the page", findings);
  }
  const items = views["items"];
  if (Array.isArray(items)) {
    items.forEach((lens: unknown, index) => {
      if (!isObject(lens) || lens["draws"] !== "blocks" || !isObject(lens["options"]) || !("blocks" in lens["options"])) return;
      const found: Finding[] = [];
      oneView(lens["options"]["blocks"], `views.items.${index}.options.blocks`, `the view "${String(lens["title"] ?? lens["id"] ?? index)}"`, "show less", found);
      for (const finding of found) findings.push({ ...finding, severity: "warning" });
    });
  }
  return findings;
}
