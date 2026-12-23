import { whoShown } from "../graph/touched.js";
import type { AnyGraphNode, GraphReader } from "../graph/types.js";
import type { AnySchema } from "../schema/schema.js";
import { fieldWords, nounOf } from "../schema/define-node.js";
import { valueWords } from "../schema/value-words.js";
import { humanizeValue } from "../schema/humanize.js";
import { evaluateExpr, NodeSet, type KindShape, type Value } from "./expr/evaluate.js";
import { parseExpr, type Expr } from "./expr/parse.js";
import type { FieldSpec } from "./schema.js";
import { repeatingDateAsRead } from "../repeat-words.js";
import { capitalized, EMPTY_GRAPH, formatMoney, formatValue, glanced, headlineSaid, namerOf, optionsSaid, type Money, type TemplatePart } from "./template.js";
import { parseTemplate } from "./template-parse.js";
import { fieldSpecOf } from "./field-spec.js";
import { linkedRefsOf, type LinkedRecordRef, type LinkedRelation } from "../schema/linked.js";
import { FIGURE_EMPHASES, FIGURE_FORMATS, groupRelationOf, LIST_AS, LIST_PAGE, MAX_LIST_LIMIT, VIEW_FIELD_FORMATS, VIEW_TONES, type FigureEmphasis, type FigureFormat, type ViewBlock, type ViewTone } from "./views.js";
import { capitalize } from "../capital.js";
import { filesOf, isImage, isVideo, previewOf, type FileValue } from "../schema/files.js";
import { fileSaid } from "../schema/file-fields.js";
import { momentAsRead, numberAsRead } from "../days.js";
import { fieldSays, typedHref, typedWords, workedOutAmount } from "../schema/field-words.js";
import type { TypedField } from "../schema/typed-fields.js";
import { amountOf } from "../schema/amount-mark.js";
import { sayAmount } from "./amount.js";
import { excerptOf, markdownWords } from "../excerpt-of.js";

/*
 * BLOCKS, RESOLVED — what a list of blocks says, worked out once, for every
 * surface that says it (FR-89).
 *
 * The faces draw blocks (`@graview/primitives`' SpecBlocks, SpecPlace); a
 * chat asks what a place shows without a browser (`describePlace`). Both
 * read THIS: a block's words, its figure, which records its list lists, in
 * which order and under which headings, what an empty list says, and what
 * could not be worked out. A face turns a resolved block into elements; the
 * describer turns it into sentences. There is no second reading of a block
 * to drift from the first.
 *
 * Nothing here is code: templates and the rule language under a step
 * budget. An expression that cannot be judged says "—" and is a problem; a
 * `when` that cannot be judged hides what it guards.
 */

type Parsed<T> = T | null;
type Tone = ViewTone | { readonly expr: Parsed<Expr> };

/**
 * A block, parsed: templates and expressions are read once, when the blocks
 * are registered — each with its KEY, what a face claims it by (`BlockSlots`):
 * the `key` the declaration gives it, or one derived from its sort and its
 * place among the blocks of that sort beside it (`list.2`, the second list;
 * `group.1.text.1`, the first text in the first group). Never from its
 * words, so a title said differently is the same block to a face.
 */
export type SpecBlock = UnkeyedSpec & { readonly key: string };
type UnkeyedSpec =
  | { readonly t: "title"; readonly parts: Parsed<readonly TemplatePart[]> }
  | { readonly t: "text" | "badge"; readonly parts: Parsed<readonly TemplatePart[]>; readonly tone?: Tone; /** A text's lines on a card or a row (FR-218); 0, whole. */ readonly lines?: number; /** Set in the brand's mono face. */ readonly mono?: true }
  | { readonly t: "field"; readonly field: string; readonly as?: (typeof VIEW_FIELD_FORMATS)[number]; readonly currency?: string; readonly label?: string; readonly mono?: true }
  /** A record's pictures or documents (FR-162): the first, small, or each of them. */
  | { readonly t: "image"; readonly field: string; readonly as: "thumb" | "gallery"; readonly label?: string }
  /** A figure's and a meter's label is a template, read like a headline (FR-99). */
  | { readonly t: "progress"; readonly value: Parsed<Expr>; readonly max: Parsed<Expr>; readonly label?: Parsed<readonly TemplatePart[]> }
  | { readonly t: "group"; readonly blocks: readonly SpecBlock[]; readonly direction: "row" | "column" }
  | { readonly t: "when"; readonly when: Parsed<Expr>; readonly show: readonly SpecBlock[] }
  | { readonly t: "divider" }
  | { readonly t: "figure" }
  | { readonly t: "headline"; readonly parts: Parsed<readonly TemplatePart[]> }
  | { readonly t: "number"; readonly value: Parsed<Expr>; readonly as?: FigureFormat; readonly currency?: string; readonly label?: Parsed<readonly TemplatePart[]>; readonly emphasis?: FigureEmphasis }
  | {
      readonly t: "list";
      /** The records, in their order: a `sort` by a key is part of the expression, `sort(<list>, <key>, <direction>)`. */
      readonly source: Parsed<Expr>;
      /** A sort by a choice field's declared order, done after the expression. */
      readonly choiceOrder?: string;
      readonly limit?: number;
      readonly group?: { readonly by: string; readonly headings: Readonly<Record<string, string>> };
      readonly empty?: string;
      readonly as: (typeof LIST_AS)[number];
    };

const safely = <T>(f: () => T): T | null => {
  try {
    return f();
  } catch {
    return null;
  }
};

const isTone = (value: unknown): value is ViewTone => typeof value === "string" && (VIEW_TONES as readonly string[]).includes(value);

function toneOf(tone: unknown): Tone | undefined {
  if (tone === undefined) return undefined;
  if (isTone(tone)) return tone;
  if (tone && typeof tone === "object" && typeof (tone as { expr?: unknown }).expr === "string") return { expr: safely(() => parseExpr((tone as { expr: string }).expr)) };
  // A tone outside the kit is the check's to refuse; drawn, it is quiet.
  return "neutral";
}

const MAX_DEPTH = 4;

/**
 * A LIST, PARSED (FR-81, FR-82). Its order by a key is the language's own
 * `sort(…)` around its source, so it is judged under the same budget as
 * every other expression; an order by a choice field's declared choices is
 * done after, from the declaration.
 */
function listOf(block: Record<string, unknown>): UnkeyedSpec {
  const source = typeof block["list"] === "string" ? safely(() => parseExpr(block["list"] as string)) : null;
  const sort = block["sort"];
  const by = typeof sort === "string" ? sort : sort && typeof sort === "object" && typeof (sort as { by?: unknown }).by === "string" ? (sort as { by: string }).by : undefined;
  const direction = sort && typeof sort === "object" ? (sort as { direction?: unknown }).direction : undefined;
  let ordered = source;
  let choiceOrder: string | undefined;
  if (source && by !== undefined) {
    if (direction === "choices") choiceOrder = by;
    else {
      const key = safely(() => parseExpr(by));
      ordered = key ? { t: "call", fn: "sort", args: [source, key, { t: "lit", value: direction === "desc" ? "desc" : "asc", at: 0 }], at: 0 } : null;
    }
  }
  const limit = typeof block["limit"] === "number" && Number.isInteger(block["limit"]) && block["limit"] >= 1 ? Math.min(block["limit"], MAX_LIST_LIMIT) : undefined;
  const group = block["group"];
  const groupBy = typeof group === "string" ? group : group && typeof group === "object" && typeof (group as { by?: unknown }).by === "string" ? (group as { by: string }).by : undefined;
  const headings = group && typeof group === "object" && (group as { headings?: unknown }).headings && typeof (group as { headings?: unknown }).headings === "object" ? (group as { headings: Record<string, unknown> }).headings : {};
  return {
    t: "list",
    source: ordered,
    ...(choiceOrder ? { choiceOrder } : {}),
    ...(limit ? { limit } : {}),
    ...(groupBy ? { group: { by: groupBy, headings: Object.fromEntries(Object.entries(headings).filter((entry): entry is [string, string] => typeof entry[1] === "string")) } } : {}),
    ...(typeof block["empty"] === "string" ? { empty: block["empty"] } : {}),
    as: block["as"] === "card" ? "card" : "row",
  };
}

/**
 * Parse a spec's blocks. A spec `graview check` passed parses cleanly; a
 * part that does not is said as "—", and a block outside the vocabulary is
 * not drawn at all. Each keeps its key (`SpecBlock`); a nested block's
 * derived key is said after its parent's, `within`.
 */
export function compileBlocks(blocks: readonly ViewBlock[] | readonly unknown[], depth = 1, within = ""): readonly SpecBlock[] {
  if (!Array.isArray(blocks) || depth > MAX_DEPTH) return [];
  const counted: Record<string, number> = {};
  return (blocks as readonly unknown[]).flatMap((raw): SpecBlock[] => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const block = raw as Record<string, unknown>;
    const template = (source: unknown) => (typeof source === "string" ? safely(() => parseTemplate(source)) : null);
    const expr = (source: unknown) => (typeof source === "string" ? safely(() => parseExpr(source)) : null);
    const tone = toneOf(block["tone"]);
    const label = typeof block["label"] === "string" ? block["label"] : undefined;
    const has = (key: string) => Object.hasOwn(block, key);
    const currency = typeof block["currency"] === "string" && /^[A-Z]{3}$/.test(block["currency"]) ? block["currency"] : undefined;
    // What the block is — a list first: its `group` is how it is grouped, not a group block.
    const t = has("list") ? "list" : has("headline") ? "headline" : typeof block["figure"] === "string" ? "number" : SORTS.find(has);
    if (!t) return [];
    // Its key: its own, or its sort and its place among its siblings of that sort — counted either way, so naming one never moves another's.
    const n = (counted[t] = (counted[t] ?? 0) + 1);
    const own = block["key"];
    const key = typeof own === "string" && own ? own : `${within}${t}.${n}`;
    const one = ((): UnkeyedSpec => {
      switch (t) {
        case "list":
          return listOf(block);
        case "number": {
          const as = (FIGURE_FORMATS as readonly unknown[]).includes(block["as"]) ? (block["as"] as FigureFormat) : undefined;
          const emphasis = (FIGURE_EMPHASES as readonly unknown[]).includes(block["emphasis"]) ? (block["emphasis"] as FigureEmphasis) : undefined;
          return { t, value: expr(block["figure"]), ...(as ? { as } : {}), ...(currency ? { currency } : {}), ...(label ? { label: template(label) } : {}), ...(emphasis ? { emphasis } : {}) };
        }
        case "headline":
        case "title":
          return { t, parts: template(block[t]) };
        case "text": {
          const lines = block["lines"];
          return { t, parts: template(block[t]), ...(tone ? { tone } : {}), ...(typeof lines === "number" && Number.isInteger(lines) && lines >= 0 ? { lines } : {}), ...(block["mono"] === true ? { mono: true as const } : {}) };
        }
        case "badge":
          return { t, parts: template(block[t]), ...(tone ? { tone } : {}) };
        case "field": {
          const as = (VIEW_FIELD_FORMATS as readonly unknown[]).includes(block["as"]) ? (block["as"] as (typeof VIEW_FIELD_FORMATS)[number]) : undefined;
          return { t, field: String(block["field"]), ...(as ? { as } : {}), ...(currency ? { currency } : {}), ...(label ? { label } : {}), ...(block["mono"] === true ? { mono: true as const } : {}) };
        }
        case "image":
          return { t, field: String(block["image"]), as: block["as"] === "gallery" ? "gallery" : "thumb", ...(label ? { label } : {}) };
        case "progress": {
          const p = (block["progress"] ?? {}) as { value?: unknown; max?: unknown };
          return { t, value: expr(p.value), max: expr(p.max), ...(label ? { label: template(label) } : {}) };
        }
        case "group":
          return { t, blocks: compileBlocks(block["group"] as readonly unknown[], depth + 1, `${key}.`), direction: block["direction"] === "row" ? "row" : "column" };
        case "when":
          return { t, when: expr(block["when"]), show: compileBlocks(block["show"] as readonly unknown[], depth + 1, `${key}.`) };
        default:
          return { t };
      }
    })();
    return [{ ...one, key } as SpecBlock];
  });
}

/** The sorts of block after a list, a headline and a figure that works a number out, in the order a block that says two is read. */
const SORTS = ["title", "text", "badge", "field", "image", "progress", "group", "when", "divider", "figure"] as const;

// ── resolving ───────────────────────────────────────────────────────────────

/** Everything blocks read to say what they say about one record — or none. */
export interface BlockContext {
  /** The record the blocks are about; null for blocks about no one record — the home, a blocks lens (FR-81). */
  readonly node: AnyGraphNode | null;
  /** The level a headline is said at here, and the first top-level one where it is the page's own heading (the home's h1). */
  readonly heading?: number;
  readonly firstHeading?: number | undefined;
  /** The steps each expression may take; more for blocks that sweep whole kinds. */
  readonly budget?: number;
  /** The graph the blocks read: for a seat, what that seat may see. Without it, a hop says "—". */
  readonly graph?: GraphReader;
  /** The declaration, for the order a choice field's choices are declared in. */
  readonly schema?: AnySchema;
  readonly kinds: ReadonlyMap<string, KindShape>;
  /** The kind's declared fields, in the document's words: which may be a link, which is a date. */
  readonly fields: Readonly<Record<string, FieldSpec>>;
  /** How the declaration says a field and its values (`display.labels`, `display.format`). */
  readonly definition?: Parameters<typeof valueWords>[0] | undefined;
  readonly today: string;
  /** The app's currency, locale and zone (`brand.currency`, `brand.locale`, `brand.timeZone`): what money is said in where a block names no currency (FR-100), and the clock an instant is said on. */
  readonly money?: Money | undefined;
  /** A card or a row: a Markdown field is said by its start, the syntax taken out (FR-180). */
  readonly glance?: boolean;
}

/** A block worked out: what a face draws and a describer says, under its block's key (`SpecBlock`). `problem` is what could not be worked out, in words. */
export type ResolvedBlock = (Unkeyed | ResolvedList) & { readonly key: string };
type Unkeyed =
  | { readonly t: "title"; readonly text: string; readonly problem?: string }
  /** `markdown`: the text is a Markdown field as written (FR-180), drawn as prose; said by a describer as its words. */
  | { readonly t: "text"; readonly text: string; readonly tone?: ViewTone; /** How many lines a card or a row shows (FR-218); 0, the text whole. */ readonly lines?: number; /** Set in the brand's mono face. */ readonly mono?: true; readonly markdown?: true; readonly runs?: readonly MetaRun[]; readonly problem?: string }
  | { readonly t: "badge"; readonly text: string; readonly tone: ViewTone; readonly problem?: string }
  /** `app`: another app's address (FR-171), drawn as the app the host's `resolveApp` names. */
  /** `labeled`: the block wrote its label, which a row says; a label of the field's own name a row leaves to its column. `mono`: set in the brand's mono face. */
  | { readonly t: "field"; readonly field: string; readonly label: string; readonly labeled?: true; readonly mono?: true; readonly text: string; readonly href?: string; readonly app?: string; readonly linked?: { readonly relation: LinkedRelation; readonly refs: readonly LinkedRecordRef[] }; readonly problem?: string }
  /** A record's files, as the block shows them: `text` names them, for whoever cannot see them. */
  | { readonly t: "image"; readonly field: string; readonly label: string; readonly as: "thumb" | "gallery"; readonly files: readonly FileValue[]; readonly text: string; readonly problem?: string }
  | { readonly t: "progress"; readonly label: string; readonly value?: number; readonly max?: number; readonly text: string; readonly problem?: string }
  | { readonly t: "group"; readonly direction: "row" | "column"; readonly blocks: readonly ResolvedBlock[] }
  /** A condition: what it shows, when it holds; nothing when it does not or cannot be judged. */
  | { readonly t: "when"; readonly shown: boolean; readonly blocks: readonly ResolvedBlock[]; readonly problem?: string }
  | { readonly t: "divider" }
  /** The kind's picture: drawn by a face, said by nothing. */
  | { readonly t: "figure" }
  | { readonly t: "headline"; readonly level: number; readonly text: string; readonly problem?: string }
  | { readonly t: "number"; readonly text: string; readonly label?: string; readonly emphasis?: FigureEmphasis; readonly problem?: string };

/**
 * ONE FACT OF A META LINE (`runs` on a resolved text block): a choice said
 * as a chip — `field` names it — or quiet words. Only a card's or a row's
 * line of facts joined by " · " has runs, and only when one of them is a
 * choice field named bare (`{severity} · {status} · disclosed {disclosed}`):
 * a face draws the choices as small badges and the rest as the words after
 * them, in the order written. `text` is still the whole line, as said.
 */
export interface MetaRun {
  readonly text: string;
  readonly field?: string;
}

/** A group of a list: a choice and its records, or a linked record (its id the value) and the records linked to it. */
export interface ListGroupOf {
  readonly value: string | null;
  readonly heading?: string;
  readonly members: readonly AnyGraphNode[];
}

/** A list worked out: its records in order, a few, under a heading per choice — read from the graph the context was handed. */
export interface ResolvedList {
  readonly t: "list";
  readonly as: "card" | "row";
  /** True when its source could not be judged: drawn as "—". */
  readonly failed: boolean;
  /** The records drawn first, in order: a page of them (`LIST_PAGE`), or fewer where the limit says. */
  readonly members: readonly AnyGraphNode[];
  /** The records after the first page, up to the limit: what "Show N more" draws. */
  readonly rest?: readonly AnyGraphNode[];
  /** The groups, in their declared order, when the list is grouped. A choice no record here takes has no heading at all. */
  readonly groups?: readonly ListGroupOf[];
  /** The groups over every record listed, the first page and the rest, for a face that shows them all. */
  readonly everyGroup?: readonly ListGroupOf[];
  /** The level a group's heading is drawn at. */
  readonly headingLevel: number;
  /** What it says when it lists nothing, when it says anything. */
  readonly empty?: string;
  /** How many more there were, said "and N more" when no limit was asked for. */
  readonly more: number;
  /** How many records the list's source named before the limit: a face that can go to them says "See all N". */
  readonly total?: number;
  readonly problem?: string;
}

const NOTHING = "—";
/** The allowance a card's template gets: a card is drawn many times a frame. */
const BUDGET = 500;

type Judged = { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly problem: string };

function judge(expr: Parsed<Expr>, ctx: BlockContext, said = false): Judged {
  if (!expr) return { ok: false, problem: "an expression that does not parse" };
  // Said on the page: who made or touched a record, by whatever route it is read, is the person, else somebody — never a seat's id; worked out with the value as read.
  const whos = new Set<string>();
  const sayWho = (who: string) => {
    const person = ctx.graph?.getNode(who);
    return person ? namerOf(ctx.schema)(person) : "someone";
  };
  try {
    const value = evaluateExpr(expr, { graph: ctx.graph ?? EMPTY_GRAPH, subject: ctx.node, kinds: ctx.kinds, today: ctx.today, budget: ctx.budget ?? BUDGET, ...(ctx.money?.timeZone ? { timeZone: ctx.money.timeZone } : {}), ...(said ? { onWho: (who: string) => void whos.add(who) } : {}) });
    return { ok: true, value: said ? whoShown(value, whos, sayWho) : value };
  } catch (e) {
    return { ok: false, problem: e instanceof Error ? e.message : String(e) };
  }
}

/** The labels a choice field's options were given (Roadmap f-option-labels), read off the definition's words for them: an option said only as its id spoken has none. */
function labelsOf(ctx: BlockContext, field: string): Readonly<Record<string, string>> {
  const format = ctx.definition?.display?.format?.[field];
  const options = ctx.fields[field]?.options ?? [];
  if (!format) return {};
  return Object.fromEntries(options.flatMap((option) => {
    const said = format(option);
    return said !== humanizeValue(option) ? [[option, said]] : [];
  }));
}

/** A template's words, each part judged as `renderTemplate` judges it — and what could not be, said. */
/**
 * A MARKDOWN FIELD NAMED BARE IN A TEMPLATE (FR-180) is never said with its
 * syntax showing: a text block that is the field and nothing else is drawn
 * as Markdown on a page (`markdown: true`, the text as written) and said by
 * its start in a card or a row; anywhere else — beside other words, in a
 * title or a badge — it is said as its words, the syntax taken out.
 */
const markdownNamed = (part: TemplatePart, ctx: BlockContext, value: Value): value is string =>
  !part.format && part.expr?.t === "ident" && typeof value === "string" && ctx.fields[part.expr.name]?.format === "markdown";

function say(parts: Parsed<readonly TemplatePart[]>, ctx: BlockContext, prose?: boolean): { readonly text: string; readonly problem?: string; readonly markdown?: true } {
  if (!parts) return { text: NOTHING, problem: "a template that does not parse" };
  let problem: string | undefined;
  let markdown: true | undefined;
  const text = parts
    .map((part) => {
      if (part.text !== undefined) return part.text;
      const judged = judge(part.expr ?? null, ctx, true);
      if (!judged.ok) {
        problem ??= `{${part.source ?? ""}}: ${judged.problem}`;
        return NOTHING;
      }
      if (markdownNamed(part, ctx, judged.value)) {
        if (ctx.glance) return excerptOf(judged.value, { markdown: true });
        if (prose && parts.length === 1) return (markdown = true), judged.value;
        return markdownWords(judged.value);
      }
      // `{at | glance}`: as a glance at the record says the field — a repeating date by its rule, a moment's zone only to a reader elsewhere (Roadmap f-compose-home-from-declaration).
      if (part.format === "glance" && part.expr?.t === "ident") {
        const field = part.expr.name;
        const labels = ctx.fields[field]?.type === "enum" ? labelsOf(ctx, field) : undefined;
        const repeated = typeof judged.value === "string" ? repeatingDateAsRead(judged.value, ctx.node?.[`${field}Repeat`], { today: ctx.today, locale: ctx.money?.locale }) : undefined;
        return capitalized(part, repeated ?? glanced(judged.value, labels, ctx.today, ctx.money));
      }
      // A choice named bare (`{status}`), in a badge, a title or a line, is said by its option's label (Roadmap f-option-labels), as a field block says it.
      const choice = !part.format && part.expr?.t === "ident" && ctx.fields[part.expr.name]?.type === "enum" ? part.expr.name : undefined;
      if (choice && (typeof judged.value === "string" || Array.isArray(judged.value))) return capitalized(part, optionsSaid(judged.value, labelsOf(ctx, choice), parts.length === 1));
      // A field named bare (`{price}`) is said as it declares: money as money.
      const amount = !part.format && part.expr?.t === "ident" && typeof judged.value === "number" ? amountAt(ctx, part.expr.name) : undefined;
      // A record is said by its kind's label, `{out('affects') | and}` as "src/files.ts and tsconfig.json", never its id.
      return capitalized(part, amount ? sayAmount(judged.value as number, amount) : formatValue(judged.value, part.format, ctx.today, part.formatArgs, ctx.money, namerOf(ctx.schema)));
    })
    .join("");
  return { text, ...(problem ? { problem } : {}), ...(markdown ? { markdown } : {}) };
}

/** What joins the facts of a meta line: the separator a describe line and a glance write. */
const META_JOIN = " · ";

/**
 * A CARD'S OR A ROW'S LINE OF FACTS, AS RUNS (`MetaRun`): the template cut
 * at each " · " it writes, each piece said on its own. A piece that is a
 * choice field named bare is a chip, said as its choice reads (`valueWords`:
 * "Supply chain", never "supply-chain"); a piece that says nothing is left
 * out. Nothing when no piece is a choice — the line stays a line.
 */
function metaRuns(parts: Parsed<readonly TemplatePart[]>, ctx: BlockContext): readonly MetaRun[] | undefined {
  if (!parts || !ctx.node) return undefined;
  const pieces: TemplatePart[][] = [[]];
  for (const part of parts) {
    if (part.text === undefined) {
      pieces[pieces.length - 1]!.push(part);
      continue;
    }
    const cut = part.text.split(META_JOIN);
    cut.forEach((text, at) => {
      if (at > 0) pieces.push([]);
      if (text !== "") pieces[pieces.length - 1]!.push({ text });
    });
  }
  if (pieces.length < 2) return undefined;
  const choiceOf = (piece: readonly TemplatePart[]): string | undefined => {
    const [only] = piece;
    if (piece.length !== 1 || !only || only.format || only.expr?.t !== "ident") return undefined;
    return ctx.fields[only.expr.name]?.type === "enum" ? only.expr.name : undefined;
  };
  let chips = 0;
  const runs = pieces.flatMap((piece): MetaRun[] => {
    const field = choiceOf(piece);
    if (field) {
      const value = Object.hasOwn(ctx.node!, field) ? ctx.node![field] : undefined;
      if (value === undefined || value === null || value === "") return [];
      chips++;
      return [{ text: valueWords(ctx.definition, field, value), field }];
    }
    const text = say(piece, ctx).text.trim();
    return text === "" || text === NOTHING ? [] : [{ text }];
  });
  return chips > 0 ? runs : undefined;
}

function toneWord(tone: Tone | undefined, ctx: BlockContext): ViewTone | undefined {
  if (tone === undefined) return undefined;
  if (typeof tone === "string") return tone;
  const judged = judge(tone.expr, ctx);
  return judged.ok && isTone(judged.value) ? judged.value : "neutral";
}

/** Only http(s) is ever a link; anything else — `javascript:`, `data:`, a typo — is shown as words. */
export function safeHref(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** What a block's field holds where it is a phone, a place, a duration or a time of day: the document's type, else the definition's mark. */
const typedOf = (ctx: BlockContext, key: string): TypedField | undefined => {
  const type = ctx.fields[key]?.type;
  return type === "phone" || type === "place" || type === "duration" || type === "time" ? type : fieldSays(ctx.definition, key);
};
/** What the record's field is said as, where its declaration says (`markAmount`): a field named bare, `{price}`, is said as money. */
const amountAt = (ctx: BlockContext, key: string) => amountOf((ctx.definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key]) ?? workedOutAmount(ctx.definition as never, key);

function fieldText(key: string, value: unknown, ctx: BlockContext, as: (typeof VIEW_FIELD_FORMATS)[number] | undefined, currency?: string): string {
  if (value === null || value === undefined || value === "") return NOTHING;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (as) return formatValue(value as Value, as, ctx.today, [], currency ? { ...ctx.money, currency } : ctx.money);
  const spec = ctx.fields[key];
  if (ctx.definition?.display?.format?.[key]) return valueWords(ctx.definition, key, value);
  // A phone, a place or a duration (a computed sum of durations too), said as one.
  const typed = typedWords(typedOf(ctx, key), value, ctx.money?.locale);
  if (typed !== undefined) return typed;
  if (spec?.type === "date") return formatValue(value as Value, "date", ctx.today, [], ctx.money);
  if (spec?.type === "datetime" && typeof value === "string") return momentAsRead(value, ctx.money?.locale, ctx.money?.timeZone);
  // A choice by its option's label; one that takes several (FR-233) by each option's, in one line.
  if (spec?.type === "enum" && (typeof value === "string" || Array.isArray(value))) return valueWords(ctx.definition, key, value);
  // A number said as its field declares it: money in the app's currency, a fraction as a percent.
  const amount = typeof value === "number" ? amountAt(ctx, key) : undefined;
  if (amount) return sayAmount(value as number, amount);
  if (typeof value === "number") return numberAsRead(value, ctx.money?.locale, {});
  const files = filesOf(value);
  if (files[0]) return files.map(fileSaid).join(", ");
  if (Array.isArray(value)) return value.map((one) => String(one)).join(", ");
  if (typeof value === "object") return NOTHING;
  return String(value);
}

/** A figure's words: a number in figures, money (in the currency it names, else the app's — FR-100) or a fraction as a percent. */
export function sayNumber(value: string | number | boolean, as: FigureFormat | undefined, currency: string | undefined, today: string, money?: Money): string {
  if (typeof value !== "number") return String(value);
  if (as === "money") return formatMoney(value, currency ? { ...money, currency } : money);
  if (as === "percent") return formatValue(value, as, today, [], money);
  return numberAsRead(value, money?.locale);
}

const withProblem = <T extends object>(block: T, problem: string | undefined): T => (problem ? { ...block, problem } : block);

/**
 * WHAT A GROUP HOLDS IS A SECTION OF THE VIEW, NOT ITS TOP. The first
 * headline of the home is the page's own heading; a headline inside a group
 * was the first of ITS blocks, so it was said at that level too — two
 * columns, each with "Where the problems are" at the top, were two more page
 * titles, each with the app's line under it. A headline in a group or a
 * condition is said at the level of the view's sections — the level its
 * other headlines take, under the page's heading — and never as the page's
 * heading. Not a level more per group: a row of columns is layout, and a
 * heading two groups in would skip the levels between it and the page's,
 * which a screen reader's outline of the page says.
 */
function nested(ctx: BlockContext): BlockContext {
  return ctx.firstHeading === undefined ? ctx : { ...ctx, firstHeading: undefined };
}

function resolveOne(block: SpecBlock, ctx: BlockContext, first: boolean): Unkeyed | ResolvedList {
  switch (block.t) {
    case "title": {
      const said = say(block.parts, ctx);
      return withProblem({ t: "title", text: said.text }, said.problem);
    }
    case "text": {
      const said = say(block.parts, ctx, true);
      const tone = toneWord(block.tone, ctx);
      const runs = ctx.glance && !said.problem ? metaRuns(block.parts, ctx) : undefined;
      return withProblem({ t: "text", text: said.text, ...(tone ? { tone } : {}), ...(block.lines !== undefined ? { lines: block.lines } : {}), ...(block.mono ? { mono: true as const } : {}), ...(said.markdown ? { markdown: said.markdown } : {}), ...(runs ? { runs } : {}) }, said.problem);
    }
    case "badge": {
      const said = say(block.parts, ctx);
      return withProblem({ t: "badge", text: said.text, tone: toneWord(block.tone, ctx) ?? "neutral" }, said.problem);
    }
    case "field": {
      const label = block.label ?? fieldWords(ctx.definition, block.field);
      // Whether the block wrote its label, which a row says (a row leaves a field's own name to its column), and its face.
      const own = { ...(block.label !== undefined ? { labeled: true as const } : {}), ...(block.mono ? { mono: true as const } : {}) };
      // About no one record, there is no field to show (the check says so).
      if (!ctx.node) return { t: "field", field: block.field, label, ...own, text: NOTHING, problem: `"${block.field}" names a field, and these blocks are about no one record` };
      // A computed field is worked out like any expression, under the same budget (FR-83); else an OWN field only: a name on the prototype is not a field of the record.
      // A record in another app (FR-171): drawn with its own card, read as the viewer — never what the link keeps.
      const relation = block.as === undefined ? ctx.kinds.get(ctx.node.kind)?.linked?.get(block.field) : undefined;
      if (relation) {
        const refs = linkedRefsOf(Object.hasOwn(ctx.node, block.field) ? ctx.node[block.field] : undefined, relation);
        return { t: "field", field: block.field, label, ...own, text: refs.length > 0 ? "linked record" : NOTHING, ...(refs.length > 0 ? { linked: { relation, refs } } : {}) };
      }
      const worked = ctx.kinds.get(ctx.node.kind)?.computed?.has(block.field);
      let raw: unknown;
      let problem: string | undefined;
      if (worked) {
        const judged = judge({ t: "ident", name: block.field, at: 0 }, ctx);
        if (!judged.ok) problem = judged.problem;
        else raw = judged.value !== null && typeof judged.value === "object" ? formatValue(judged.value, undefined, ctx.today, [], ctx.money, namerOf(ctx.schema)) : judged.value;
      } else raw = Object.hasOwn(ctx.node, block.field) ? ctx.node[block.field] : undefined;
      // A web address, a phone (`tel:`) and a place (the reader's maps app) are links.
      const href = block.as !== undefined ? undefined : ctx.fields[block.field]?.type === "url" ? safeHref(raw) : typedHref(typedOf(ctx, block.field), raw);
      const text = safely(() => fieldText(block.field, raw, ctx, block.as, block.currency)) ?? NOTHING;
      const app = ctx.fields[block.field]?.type === "app-link" && block.as === undefined && typeof raw === "string" ? raw : undefined;
      return withProblem({ t: "field", field: block.field, label, ...own, text, ...(href ? { href } : {}), ...(app ? { app } : {}) }, problem);
    }
    case "image": {
      // About no one record there are no files: the check says so of the home's blocks.
      const all = filesOf(ctx.node && Object.hasOwn(ctx.node, block.field) ? ctx.node[block.field] : null);
      const files = block.as === "gallery" ? all : [all.find((file) => isImage(file) || isVideo(file)) ?? all.find((file) => previewOf(file) !== undefined)].filter((file): file is FileValue => file !== undefined);
      return { t: "image", field: block.field, label: block.label ?? fieldWords(ctx.definition, block.field), as: block.as, files, text: files.map(fileSaid).join(", ") || NOTHING };
    }
    case "progress": {
      const value = judge(block.value, ctx);
      const max = judge(block.max, ctx);
      const said = block.label ? say(block.label, ctx) : { text: "Progress" };
      // A meter's label opening on a count in words starts with a capital, as a headline does.
      const label = block.label ? headlineSaid(block.label, said.text) : said.text;
      const problem = !value.ok ? value.problem : !max.ok ? max.problem : said.problem;
      if (!(value.ok && max.ok && typeof value.value === "number" && typeof max.value === "number" && Number.isFinite(value.value) && Number.isFinite(max.value) && max.value > 0)) {
        return withProblem({ t: "progress", label, text: NOTHING }, problem);
      }
      return withProblem({ t: "progress", label, value: value.value, max: max.value, text: `${formatValue(value.value, undefined, ctx.today)} of ${formatValue(max.value, undefined, ctx.today)}` }, problem);
    }
    case "group":
      return { t: "group", direction: block.direction, blocks: resolveBlocks(block.blocks, nested(ctx)) };
    case "when": {
      // A condition that cannot be judged hides what it guards, like a rule's `when`.
      const judged = judge(block.when, ctx);
      const shown = judged.ok && judged.value === true;
      // A headline in turn (`resolveBlocks`) keeps the page's heading for its own; any other is a level down.
      return withProblem({ t: "when", shown, blocks: shown ? resolveBlocks(block.show, first ? ctx : nested(ctx)) : [] }, judged.ok ? undefined : judged.problem);
    }
    case "divider":
      return { t: "divider" };
    case "figure":
      return { t: "figure" };
    case "headline": {
      const said = say(block.parts, ctx);
      const level = Math.min(6, Math.max(1, (first ? ctx.firstHeading : undefined) ?? ctx.heading ?? 3));
      // Opening on a count in words, it starts as a sentence does: "Seventy-two indicators", not "seventy-two indicators".
      return withProblem({ t: "headline", level, text: block.parts ? headlineSaid(block.parts, said.text) : said.text }, said.problem);
    }
    case "number": {
      const judged = judge(block.value, ctx);
      const text = !judged.ok || judged.value === null || typeof judged.value === "object" ? NOTHING : sayNumber(judged.value, block.as, block.currency, ctx.today, ctx.money);
      const said = block.label ? say(block.label, ctx) : undefined;
      // And so does a figure's: "Seventy-two indicators", not "seventy-two indicators".
      return withProblem({ t: "number", text, ...(said && block.label ? { label: headlineSaid(block.label, said.text) } : {}), ...(block.emphasis ? { emphasis: block.emphasis } : {}) }, judged.ok ? said?.problem : judged.problem);
    }
    case "list":
      return resolveList(block, ctx);
  }
}

/** Blocks worked out for one record — or for none. Pure: everything they read is in `ctx`. */
export function resolveBlocks(blocks: readonly SpecBlock[], ctx: BlockContext): readonly ResolvedBlock[] {
  const first = blocks.findIndex((block) => block.t === "headline");
  /*
   * HEADLINES IN TURN (Roadmap f-first-home-leads-with-jobs-not-zeros):
   * with no headline of their own, blocks that open with conditions each
   * showing one — a composed home's "the first job waiting, else what it
   * holds, else what to add first" — give the page's heading to the first of
   * those that holds. Only at the top: a condition after any other block is
   * a section's.
   */
  let open = first === -1 && ctx.firstHeading !== undefined;
  return blocks.map((block, i) => {
    const inTurn = open && block.t === "when" && block.show.some((one) => one.t === "headline");
    const resolved = resolveOne(block, ctx, i === first || inTurn);
    if (!inTurn || (resolved as { readonly shown?: boolean }).shown === true) open = false;
    return { ...resolved, key: block.key } as ResolvedBlock;
  });
}

/**
 * WHETHER A RECORD'S ROW NAMES IT. A row is a link to its record, and a link
 * needs a name: a row declared as `{severity} · {status}` alone drew a list
 * of facts with no record named in it, while `describe_place` said each
 * record's title. Its blocks name it when they show a title or a headline,
 * or words that hold its whole name (`{name} for {fills.name}`); a row that
 * does not is drawn with the record's name first, and said so.
 */
export function blocksName(resolved: readonly ResolvedBlock[], label: string): boolean {
  const name = label.trim().toLowerCase();
  return resolved.some((block) => {
    switch (block.t) {
      case "title":
      case "headline":
        return block.text.trim() !== "";
      case "text":
      case "badge":
        return name !== "" && block.text.toLowerCase().includes(name);
      case "group":
        return blocksName(block.blocks, label);
      case "when":
        return block.shown && blocksName(block.blocks, label);
      default:
        return false;
    }
  });
}

/** What a record's blocks said, once worked out: what a view drawn around them must not say again (FR-141). */
export interface BlocksSaid {
  /** The record's fields a shown block says: a `field` block's, and every name a shown template or figure reads. */
  readonly fields: ReadonlySet<string>;
  /** The records a shown list lists. */
  readonly records: ReadonlySet<string>;
  /** The words of the first block, when it is a title: the heading the author wrote. */
  readonly title?: string;
}

/**
 * WHAT THE BLOCKS ALREADY SAY (FR-141). A kind's declared page heads the
 * record the scene draws in focus, and the record's own card said it all
 * again under it: the goal the page said, the four topics the page listed,
 * as fields and as chips. Read here from the blocks as they were resolved —
 * only what is shown counts, so a `when` that does not hold says nothing —
 * so whoever draws around them leaves out what they said.
 */
/** The functions whose second argument is read once per member of the set before it (`perMember` in `expr/analyze.ts`). */
const PER_MEMBER = new Set(["every", "some", "sum", "min", "max", "sort"]);

export function whatBlocksSay(blocks: readonly SpecBlock[], resolved: readonly ResolvedBlock[]): BlocksSaid {
  const fields = new Set<string>();
  const records = new Set<string>();
  // The subject's own names an expression reads: not those inside a `where`, nor those read per member of a set.
  const reads = (expr: Parsed<Expr> | undefined): void => {
    if (!expr) return;
    switch (expr.t) {
      case "ident":
        // `$subject` is the record itself, `$arg` the call's (`expr/subject.ts`): neither a field.
        if (!expr.name.startsWith("$")) fields.add(expr.name);
        return;
      case "list":
        expr.items.forEach(reads);
        return;
      case "member":
        if (expr.object.t === "ident" && expr.object.name === "$subject") fields.add(expr.name);
        return reads(expr.object);
      case "unary":
        return reads(expr.operand);
      case "binary":
        reads(expr.left);
        return reads(expr.right);
      case "where":
        return reads(expr.set);
      case "call":
        expr.args.forEach((arg, i) => {
          if (!(i === 1 && PER_MEMBER.has(expr.fn))) reads(arg);
        });
        return;
      default:
        return;
    }
  };
  const readsParts = (parts: Parsed<readonly TemplatePart[]> | undefined) => {
    for (const part of parts ?? []) reads(part.expr);
  };
  const walk = (specs: readonly SpecBlock[], drawn: readonly ResolvedBlock[]) => {
    specs.forEach((block, i) => {
      const one = drawn[i];
      if (!one) return;
      switch (block.t) {
        case "field":
        case "image":
          fields.add(block.field);
          return;
        case "title":
        case "text":
        case "badge":
        case "headline":
          readsParts(block.parts);
          return;
        case "number":
          reads(block.value);
          readsParts(block.label);
          return;
        case "progress":
          reads(block.value);
          reads(block.max);
          return;
        case "group":
          if (one.t === "group") walk(block.blocks, one.blocks);
          return;
        case "when":
          if (one.t === "when" && one.shown) walk(block.show, one.blocks);
          return;
        case "list":
          if (one.t === "list") for (const member of one.members) records.add(member.id);
          return;
        default:
          return;
      }
    });
  };
  walk(blocks, resolved);
  const first = resolved[0];
  return { fields, records, ...(blocks[0]?.t === "title" && first?.t === "title" ? { title: first.text } : {}) };
}

/**
 * A LIST OF RECORDS: the records its expression names — the kinds swept,
 * or a walk from the record (`out('includes')`, `in('answers')`) — in their
 * order, a few, grouped by a choice in its declared order. Read from the
 * graph the context is handed, which for a seat is what that seat may see
 * (FR-55): a record it may not see is not listed, not counted, and opens no
 * group of its own.
 */
function resolveList(block: Extract<SpecBlock, { t: "list" }>, ctx: BlockContext): ResolvedList {
  const headingLevel = Math.min(6, (ctx.heading ?? 3) + 1);
  const judged = judge(block.source, ctx);
  if (!judged.ok) return { t: "list", as: block.as, failed: true, members: [], headingLevel, more: 0, problem: judged.problem };
  const value = judged.value;
  let nodes: readonly AnyGraphNode[] = value instanceof NodeSet ? value.nodes : value !== null && typeof value === "object" && !Array.isArray(value) ? [value as AnyGraphNode] : [];
  if (block.choiceOrder && ctx.schema) nodes = inChoiceOrder(nodes, block.choiceOrder, ctx.schema);
  const all = nodes.length;
  /* Up to the limit, a page drawn first and the rest held for "Show N more"; past the limit, said as how many more there were. */
  const listed = nodes.slice(0, block.limit ?? MAX_LIST_LIMIT);
  const first = listed.slice(0, LIST_PAGE);
  const rest = listed.slice(LIST_PAGE);
  const more = (block.limit === undefined ? all : listed.length) - first.length;
  const grouped = (some: readonly AnyGraphNode[]) => (block.group && ctx.schema && some.length > 0 ? groupsOf(some, block.group, ctx.schema, ctx.graph) : undefined);
  const groups = grouped(first);
  const everyGroup = rest.length > 0 ? grouped(listed) : undefined;
  return {
    t: "list",
    as: block.as,
    failed: false,
    members: first,
    ...(rest.length > 0 ? { rest } : {}),
    ...(groups ? { groups } : {}),
    ...(everyGroup ? { everyGroup } : {}),
    headingLevel,
    ...(first.length === 0 && block.empty ? { empty: block.empty } : {}),
    more,
    total: all,
  };
}

/** A choice field's choices on a kind, in the order they are declared; empty when it is not one. */
function choicesOf(schema: AnySchema, kind: string, field: string): readonly string[] {
  const shape = (schema.tryDefinition(kind) as { fields?: { shape?: Record<string, unknown> } } | undefined)?.fields?.shape;
  const spec = shape && Object.hasOwn(shape, field) ? fieldSpecOf(shape[field]) : undefined;
  return spec?.type === "enum" ? (spec.options ?? []) : [];
}

const valueOf = (node: AnyGraphNode, field: string): unknown => (Object.hasOwn(node, field) ? node[field] : undefined);

/** Records in the order a choice field's choices are declared; a value among none of them last, in the order given. */
function inChoiceOrder(nodes: readonly AnyGraphNode[], field: string, schema: AnySchema): readonly AnyGraphNode[] {
  const rank = (node: AnyGraphNode) => {
    const at = choicesOf(schema, node.kind, field).indexOf(String(valueOf(node, field)));
    return at < 0 ? Number.MAX_SAFE_INTEGER : at;
  };
  return nodes.map((node, i) => ({ node, i, rank: rank(node) })).sort((a, b) => a.rank - b.rank || a.i - b.i).map((one) => one.node);
}

/**
 * The records under a heading per choice, in the declared order; a choice
 * with no record here has no heading at all, so a heading never says that
 * something the reader cannot see exists. A value among no choice goes
 * last, unheaded.
 */
function groupsOf(nodes: readonly AnyGraphNode[], group: { readonly by: string; readonly headings: Readonly<Record<string, string>> }, schema: AnySchema, graph?: GraphReader): readonly ListGroupOf[] {
  const relation = nodes.some((node) => choicesOf(schema, node.kind, group.by).length > 0) ? undefined : groupRelationOf(group.by);
  if (relation && graph) return linkedGroupsOf(nodes, relation, group.headings, schema, graph);
  const order: string[] = [];
  for (const node of nodes) for (const choice of choicesOf(schema, node.kind, group.by)) if (!order.includes(choice)) order.push(choice);
  const out: { value: string | null; heading?: string; members: AnyGraphNode[] }[] = [];
  for (const choice of order) {
    const members = nodes.filter((node) => valueOf(node, group.by) === choice);
    if (members.length === 0) continue;
    const definition = schema.tryDefinition(members[0]!.kind) as Parameters<typeof valueWords>[0];
    out.push({ value: choice, heading: group.headings[choice] ?? capitalize(valueWords(definition, group.by, choice)), members });
  }
  const rest = nodes.filter((node) => !order.includes(String(valueOf(node, group.by))));
  if (rest.length > 0) out.push({ value: null, members: rest });
  return out;
}

/**
 * THE RECORDS UNDER A HEADING PER LINKED RECORD (2026-10-15): songs by the
 * genre each is in, the genre's name the heading, in the order of those
 * names. A record linked to two is under both; one linked to none goes
 * last, under "No genre". Unsaid which way, a relation the listed kind
 * declares is walked out from it, and any other in to it.
 */
function linkedGroupsOf(nodes: readonly AnyGraphNode[], relation: { readonly edge: string; readonly way?: "out" | "in" }, headings: Readonly<Record<string, string>>, schema: AnySchema, graph: GraphReader): readonly ListGroupOf[] {
  const way = (node: AnyGraphNode) => relation.way ?? (Object.hasOwn((schema.tryDefinition(node.kind)?.edges ?? {}) as object, relation.edge) ? "out" : "in");
  const far = new Map<string, { node: AnyGraphNode; members: AnyGraphNode[] }>();
  const none: AnyGraphNode[] = [];
  const namer = namerOf(schema);
  let farKind: string | undefined;
  for (const node of nodes) {
    const linked = (way(node) === "out" ? graph.out(node.id, relation.edge) : graph.in(node.id, relation.edge)) as readonly AnyGraphNode[];
    if (linked.length === 0) none.push(node);
    for (const end of linked) {
      farKind ??= end.kind;
      const held = far.get(end.id) ?? { node: end, members: [] };
      held.members.push(node);
      far.set(end.id, held);
    }
  }
  const out: ListGroupOf[] = [...far.values()]
    .map(({ node, members }) => ({ value: node.id, heading: headings[node.id] ?? namer(node), members }))
    .sort((a, b) => a.heading.localeCompare(b.heading, undefined, { numeric: true }));
  // What is at the far end, from the declaration where nothing listed is linked yet.
  if (!farKind && nodes[0] && way(nodes[0]) === "out") farKind = ((schema.tryDefinition(nodes[0].kind)?.edges ?? {}) as Record<string, { readonly to?: readonly string[] }>)[relation.edge]?.to?.[0];
  const nounOfFar = farKind && farKind !== "*" ? nounOf(schema.tryDefinition(farKind), farKind) : undefined;
  if (none.length > 0) out.push({ value: null, ...(nounOfFar ? { heading: `No ${nounOfFar}` } : {}), members: none });
  return out;
}

/** Whether a block takes more than one line: a list, a headline or a figure, or a group or condition holding one. */
export function isTallBlock(block: SpecBlock): boolean {
  if (block.t === "list" || block.t === "headline" || block.t === "number" || (block.t === "image" && block.as === "gallery")) return true;
  if (block.t === "group") return block.blocks.some(isTallBlock);
  if (block.t === "when") return block.show.some(isTallBlock);
  return false;
}

/** A kind's declared fields in the document's words, read from its schema. */
export function fieldSpecsOf(schema: AnySchema, kind: string): Readonly<Record<string, FieldSpec>> {
  const shape = (schema.tryDefinition(kind) as { fields?: { shape?: Record<string, unknown> } } | undefined)?.fields?.shape ?? {};
  const read: Record<string, FieldSpec> = {};
  for (const [key, field] of Object.entries(shape)) {
    const spec = fieldSpecOf(field);
    if (spec) read[key] = spec;
  }
  return read;
}
