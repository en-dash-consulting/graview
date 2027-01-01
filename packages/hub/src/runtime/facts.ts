// What only a server serves a seat through (`@graview/core/serving`): every store this opens or serves can serve every seat.
import "@graview/core/serving";
import "@graview/core/field-sight";
import { labelOf, type AnySchema, type Principal, type Store } from "@graview/core";
import { COUNT_BUDGET, readSeen } from "@graview/core/count";
import { fold } from "@graview/core/search";
import { held, seenKinds, Spent, viewOf } from "./budget.js";
import type { AppFacts, AppQuestion, More } from "./types.js";

/*
 * FACTS, ALONE (Graview HQ feature:f-universe-facts-bounded-and-slim): what
 * one seat sees of one app now, the question describe_universe asks every
 * app. `@graview/hub/runtime/facts` is this and what it keeps to, so a room
 * that only answers facts carries none of find, route, may-run or linked.
 *
 * IT STOPS ON TIME. The room cannot cancel a call, so the budget is checked
 * inside a kind as well as between kinds, no kind is read past
 * `FACTS_MOST.recordsPerKind`, and a sketch hashes at most
 * `FACTS_MOST.labelsPerSketch` labels, each once, chosen by their hash. Whatever was left is said
 * in `more`: the kinds not looked through, and the kinds read only in part,
 * whose counts are still whole.
 */

/** The most facts reads, whatever its budget allows. */
export const FACTS_MOST = { recordsPerKind: 2_000, labelsPerSketch: 5_000 } as const;

export interface FactsOptions {
  /** Whether the store is the app's live one or only its seed. */
  readonly store?: "live" | "seed-only";
  /** The clock a budget is kept by; `Date.now` when unsaid. */
  readonly now?: () => number;
  /** Fewer records read per kind than `FACTS_MOST` allows; never more. */
  readonly recordsPerKind?: number;
  /** Fewer labels in a sketch than `FACTS_MOST` allows; never more. */
  readonly labelsPerSketch?: number;
  /** Fewer records counted per kind than the sighted count's budget (`COUNT_BUDGET`); never more. A count cut there is "at least" (`AppFacts.atLeast`). */
  readonly countBudget?: number;
}

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;

const capped = (value: number | undefined, most: number): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(Math.floor(value), most) : most);

/* ── the sketch ───────────────────────────────────────────────────────── */

const SKETCH = 64;
const UNSET = 0xffffffff;

/** FNV-1a over a text from a given basis, as an unsigned 32-bit number. */
function fnv(text: string, basis: number): number {
  let hash = basis;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Murmur3's finalizer: spreads every bit of a 32-bit number over the rest. */
function mix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * MinHash over a set of labels, folded: two sets' agreement estimates how
 * many labels they share. Each distinct label is hashed once and its 64
 * values derived from two hashes. Past `most` distinct labels, the ones kept
 * are those whose first hash is smallest, so the sample is the set's own and
 * not the order its records were read in: two apps holding the same records
 * keep the same labels.
 */
export function sketchOf(labels: Iterable<string>, most: number = FACTS_MOST.labelsPerSketch): number[] {
  const out = Array.from({ length: SKETCH }, () => UNSET);
  const limit = capped(most, FACTS_MOST.labelsPerSketch);
  const first = new Map<string, number>();
  for (const label of labels) {
    const folded = fold(label);
    if (folded && !first.has(folded)) first.set(folded, fnv(folded, 0x811c9dc5));
  }
  const kept = first.size <= limit ? [...first] : [...first].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1)).slice(0, limit);
  for (const [folded, a] of kept) {
    const b = fnv(folded, 0x9747b28c) | 1;
    for (let i = 0; i < SKETCH; i++) {
      const hash = mix((a + Math.imul(i, b)) >>> 0);
      if (hash < out[i]!) out[i] = hash;
    }
  }
  return out;
}

/** The share of two sketches that agree: about the Jaccard of their label sets. */
export function sketchAgreement(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let same = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i] && a[i] !== UNSET) same++;
  return same / a.length;
}

/* ── facts ────────────────────────────────────────────────────────────── */

const kindsSaid = (n: number): string => `${n} ${n === 1 ? "kind" : "kinds"}`;

/** What a facts answer did not get to, in words: the kinds not looked through, and those read only in part. */
function shortOf(left: readonly string[], partly: readonly string[], halted: boolean, perKind: number, atLeast: readonly string[] = []): More {
  const parts: string[] = [];
  if (left.length > 0) parts.push(`${kindsSaid(left.length)} of records not looked through`);
  const whole = partly.filter((kind) => !atLeast.includes(kind));
  if (whole.length > 0) parts.push(`${whole.join(", ")} read only in part (${whole.length === 1 ? "its count is" : "their counts are"} whole; labels and links are from the records read)`);
  if (atLeast.length > 0) parts.push(`${atLeast.join(", ")} counted to ${atLeast.length === 1 ? "its" : "their"} budget (at least the number given; labels and links are from the records read)`);
  return {
    ...(left.length > 0 ? { kinds: left } : {}),
    ...(partly.length > 0 ? { partly } : {}),
    said: `${halted ? "Stopped short at its budget" : whole.length > 0 ? `Stopped short at ${perKind.toLocaleString("en-US")} records of a kind` : "Stopped short at its count's budget"}: ${parts.join("; ")}.`,
  };
}

/** Facts as `principal` over `store`, kept to a budget already held. */
export function factsOf(store: Store<AnySchema>, principal: Principal, spent: Spent, options: FactsOptions = {}): AppFacts {
  const view = viewOf(store, principal);
  const kinds = seenKinds(store, principal);
  const perKind = capped(options.recordsPerKind, FACTS_MOST.recordsPerKind);
  // Keyed by kind: a kind named like an Object member is a name like any other.
  const counts = Object.create(null) as Record<string, number>;
  const labels: string[] = [];
  let records = 0;
  let alone = 0;
  let halted = false;
  const left: string[] = [];
  const partly: string[] = [];
  const atLeast: string[] = [];
  kinds.forEach((kind, at) => {
    // Past its budget, a kind is not opened at all; the first is always counted.
    if (halted || (at > 0 && spent.over)) {
      halted = true;
      left.push(kind);
      return;
    }
    // The sighted count (`readSeen`), led by the seat's sight, and the first records it read: a count cut at its budget is "at least" (`atLeast`).
    const seen = readSeen<Node>(store, principal, { kind }, { limit: perKind, budget: capped(options.countBudget, COUNT_BUDGET) });
    const nodes = seen.records;
    counts[kind] = seen.count;
    if (!seen.exact) atLeast.push(kind);
    const definition = view.schema.tryDefinition(kind);
    const reading = nodes.length;
    let read = 0;
    for (; read < reading; read++) {
      if (spent.over) {
        halted = true;
        break;
      }
      const node = nodes[read]!;
      spent.looked++;
      records++;
      labels.push(labelOf(definition, node));
      if (view.graph.neighbors(node.id).length === 0) alone++;
    }
    if (read < seen.count || !seen.exact) partly.push(kind);
  });
  // What changed last, of what this seat is told: its own log, newest first, as far back as one window.
  const changedByKind = Object.create(null) as Record<string, string>;
  let changed: string | undefined;
  const ops = view.log.all();
  for (let i = ops.length - 1, n = 0; i >= 0 && n < 512; i--, n++) {
    const op = ops[i]!;
    if ((op as { withheld?: boolean }).withheld) continue;
    changed ??= op.at;
    for (const id of op.writes) {
      const kind = (view.graph.getNode(id) as Node | undefined)?.kind;
      if (kind && Object.hasOwn(counts, kind) && !Object.hasOwn(changedByKind, kind)) changedByKind[kind] = op.at;
    }
  }
  return {
    seen: kinds,
    // Counted by name, handed out as plain data: an app room's answer crosses a Workers RPC call (Graview HQ feature:f-public-values-cross-workerd-rpc).
    counts: Object.fromEntries(Object.entries(counts)),
    ...(atLeast.length > 0 ? { atLeast } : {}),
    ...(changed ? { changed } : {}),
    changedByKind: Object.fromEntries(Object.entries(changedByKind)),
    unlinked: records === 0 ? 0 : Math.round((alone / records) * 100) / 100,
    store: options.store ?? "live",
    sketch: sketchOf(labels, options.labelsPerSketch),
    ...(left.length > 0 || partly.length > 0 ? { more: shortOf(left, partly, halted, perKind, atLeast) } : {}),
  };
}

/**
 * THE FACTS QUESTION, ANSWERED AS `principal` OVER `store`, as `answerInApp`
 * answers it: the budget held to what a far end allows, then kept to.
 */
export function answerFacts(store: Store<AnySchema>, principal: Principal, asked: Extract<AppQuestion, { q: "facts" }>, options: FactsOptions = {}): AppFacts {
  if (typeof asked !== "object" || asked === null || asked.q !== "facts") throw new Error("answerFacts answers the facts question only.");
  const question = held(asked);
  return factsOf(store, principal, new Spent(question.budget, options.now ?? Date.now), options);
}
