import type { GraviewDocument } from "./schema.js";
import type { ViewItem } from "../view-items.js";

/*
 * VIEW SPECS — Tier 1 custom UI, as data (ADR 0004, docs/declaration-document.md).
 *
 *   "views": { "vendor": { "card": [ { "title": "{name}" }, { "badge": "{status}", "tone": … } ] } }
 *
 * A view spec is a short list of BLOCKS from a closed set, bound to the
 * record by the same templates and rule-language expressions the rest of the
 * document uses. There is no CSS, no HTML and no URL a block can carry: the
 * only link a view ever draws is a `url` FIELD's own value, and only when it
 * is http(s). The renderer (packages/client/src/views.tsx) styles blocks
 * with the theme's tokens and a fixed set of classes.
 *
 * The vocabulary is said here, and nothing that judges it: what a page
 * refuses itself — the depth and the size a drawing holds to — is
 * `view-limits.ts`, and what tells an author what to fix is
 * `view-check.ts`, the checker's (Graview HQ feature:f-view-checks-off-the-page).
 * Drawing it is FR-03's.
 */

export const VIEW_SLOTS = ["card", "row", "page"] as const;
export type ViewSlot = (typeof VIEW_SLOTS)[number];
export const VIEW_TONES = ["good", "warn", "bad", "neutral", "accent"] as const;
export type ViewTone = (typeof VIEW_TONES)[number];
export const VIEW_FIELD_FORMATS = ["money", "percent", "date", "time", "datetime", "relative", "count"] as const;
export type ViewFieldFormat = (typeof VIEW_FIELD_FORMATS)[number];
/** Groups and conditions nest; four deep is more than any card needs. */
export const MAX_VIEW_DEPTH = 4;
/**
 * HOW MANY BLOCKS A VIEW HOLDS: forty at its top, where a group or a
 * condition counts as one however much it holds — a home of four stat tiles
 * (a figure and a line each), four lines, five meters and three lists is
 * sixteen blocks, not the fifty-six its parts add up to, and was refused.
 * What a reader sees is the top's blocks; a group is one thing on the page.
 */
export const MAX_VIEW_BLOCKS = 40;
/**
 * And every block in it, counting the ones inside groups and conditions:
 * a ceiling against a view nobody could read or draw in time — each block
 * is worked out on every draw, a list's records each drawn by its own view.
 */
export const MAX_VIEW_BLOCKS_IN_ALL = 120;

export type ToneSpec = ViewTone | { readonly expr: string };

/** How a `figure` block says its number (FR-81). */
export const FIGURE_FORMATS = ["number", "money", "percent"] as const;
export type FigureFormat = (typeof FIGURE_FORMATS)[number];
/** How loudly a figure says its number: `large`, a stat tile's figure at the home's display size. */
export const FIGURE_EMPHASES = ["large"] as const;
export type FigureEmphasis = (typeof FIGURE_EMPHASES)[number];
/** How a `list` block draws each record it lists: with the kind's own card, or its own row (FR-81, FR-82). */
export const LIST_AS = ["card", "row"] as const;
/**
 * The most records one list holds; a `limit` says fewer. It draws
 * `LIST_PAGE` of them at first, and "Show N more" draws the next page.
 */
export const MAX_LIST_LIMIT = 1000;
/** How many records a list draws before it offers to show more (2026-10-15: 158 songs were split by name to fit 100). */
export const LIST_PAGE = 100;

/** A list's order: a key read from each record, ascending — or `{ by, direction }`, where "choices" is the order a choice field's choices are declared in. */
export type ListSort = string | { readonly by: string; readonly direction?: "asc" | "desc" | "choices" };
/**
 * A list's grouping: a choice field, with a heading per choice where its
 * value does not say it — or a relation (`"inGenre"`, or `"out('inGenre')"`
 * and `"in('writtenBy')"` to say which way), a heading per linked record.
 */
export type ListGroup = string | { readonly by: string; readonly headings?: Readonly<Record<string, string>> };

/** A list's group by a relation, read from how it is written: `inGenre`, `out('inGenre')` or `in('writtenBy')`. */
export function groupRelationOf(by: string): { readonly edge: string; readonly way?: "out" | "in" } | undefined {
  const walked = /^\s*(out|in)\(\s*['"]([A-Za-z][A-Za-z0-9_-]*)['"]\s*\)\s*$/.exec(by);
  if (walked) return { edge: walked[2]!, way: walked[1] as "out" | "in" };
  return /^[A-Za-z][A-Za-z0-9_-]*$/.test(by) ? { edge: by } : undefined;
}

/** A block of a view. Any block may say its `key`: what a face claims it by (`BlockSlots`), its own in its view. */
export type ViewBlock = OneBlock & { readonly key?: string };
type OneBlock =
  | { readonly title: string }
  | { readonly headline: string }
  | { readonly figure: string; readonly as?: FigureFormat; readonly currency?: string; readonly label?: string; readonly emphasis?: FigureEmphasis }
  | {
      readonly list: string;
      readonly sort?: ListSort;
      readonly limit?: number;
      readonly group?: ListGroup;
      readonly empty?: string;
      readonly as?: (typeof LIST_AS)[number];
    }
  /**
   * `lines`: how many lines a card or a row shows before it cuts the text short (FR-218); `0` shows it whole.
   * `mono`: set in the brand's mono face (`brand.typography.mono`), every figure one width: a path, a version, code.
   */
  | { readonly text: string; readonly tone?: ToneSpec; readonly lines?: number; readonly mono?: boolean }
  | { readonly badge: string; readonly tone?: ToneSpec }
  /** `label`: the words said before the value — on a row only where the block writes them, since a list's rows say one field in one column. `mono`: as a text block's. */
  | { readonly field: string; readonly as?: ViewFieldFormat; readonly currency?: string; readonly label?: string; readonly mono?: boolean }
  /** A record's pictures (FR-162): the first, small (`thumb`), or every one, each opening full size (`gallery`). */
  | { readonly image: string; readonly as?: "thumb" | "gallery"; readonly label?: string }
  | { readonly progress: { readonly value: string; readonly max: string }; readonly label?: string }
  | { readonly group: readonly ViewBlock[]; readonly direction?: "row" | "column" }
  | { readonly when: string; readonly show: readonly ViewBlock[] }
  | { readonly divider: true }
  | { readonly figure: true };

export type ViewSpecs = { readonly [slot in ViewSlot]?: readonly ViewBlock[] };

/**
 * THE HOME VIEW (FR-81): blocks about no one record, drawn as the home's
 * body on both faces. A document writes it as `views.home`, a list of
 * blocks — a kind's views are an object of slots, so a kind that happens to
 * be called `home` keeps its own — and a declaration as `home`.
 */
export type HomeView = readonly ViewBlock[];

/** Every kind's view specs, by kind: a document's `views`, and a declaration's `viewSpecs`. */
export type ViewSpecsByKind = Readonly<Record<string, ViewSpecs>>;

/** What each block may say besides the key that names it. */
export const BLOCK_KEYS: Readonly<Record<string, readonly string[]>> = {
  title: [],
  headline: [],
  list: ["sort", "limit", "group", "empty", "as"],
  text: ["tone", "lines", "mono"],
  badge: ["tone"],
  field: ["as", "currency", "label", "mono"],
  image: ["as", "label"],
  progress: ["label"],
  group: ["direction"],
  when: ["show"],
  divider: [],
  // `{"figure": true}` is the kind's picture; `{"figure": expr, …}` a number worked out (FR-81).
  figure: ["as", "currency", "label", "emphasis"],
};

/** Whether a field holds pictures or documents: an `image` or `file`, or a list of them (FR-162). */
export const holdsFiles = (spec: { readonly type: string; readonly of?: string } | undefined): boolean => /^(image|video|file)$/.test(spec?.of ?? spec?.type ?? "");

/** The view specs of a document that has been read, by kind; empty when it has none. The home view is no kind's: see `homeOf`. */
export function viewsOf(document: GraviewDocument): Readonly<Record<string, ViewSpecs>> {
  return Object.fromEntries(Object.entries(document.views ?? {}).filter(([, specs]) => !Array.isArray(specs))) as Readonly<Record<string, ViewSpecs>>;
}

/** A document's home view (`views.home`, a list of blocks), when it has one. */
export function homeOf(document: GraviewDocument): HomeView | undefined {
  const home = (document.views as Record<string, unknown> | undefined)?.["home"];
  return Array.isArray(home) ? (home as HomeView) : undefined;
}

/** A document's views (`views.items`, format 2), as it says them: none where it says none. */
export function itemsOfDocument(document: Pick<GraviewDocument, "views">): readonly ViewItem[] {
  const items = (document.views as Record<string, unknown> | undefined)?.["items"];
  return Array.isArray(items) ? (items.filter((item) => isObject(item)) as unknown as ViewItem[]) : [];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The most lines a text block may ask a card or a row for; past it the text is the page's to say whole. */
export const MAX_TEXT_LINES = 12;
