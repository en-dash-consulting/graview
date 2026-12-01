import "@graview/core/field-sight";
import { isArchived, isoToday, kindPath, labelOf, recordPath, touchedOf, type AnySchema, type GraviewApp, type LinkedViewer, type Principal, type Store, type Why } from "@graview/core";
import { argumentsNeverShown, mutationToolSchema } from "@graview/core/json-schema";
import { readLinkedRecord } from "@graview/core/linked";
import { conditionWords, fold, fragmentOf, search } from "@graview/core/search";
import { mayRunEach, type MayRunAsk } from "@graview/core/seat";
import { actsOf, routable, shapeOf, shapeSeenBy, type ActSummary, type AppShape, type KindSummary } from "./shape.js";
import { shortHash } from "./hash.js";
import type { AppAnswerTo, AppCloud, AppFacts, AppFound, AppMayRun, AppQuestion, AppRouteCandidates, FoundSummary, InAppHit, LinkedAnswer, More, QuestionBudget, RouteAct } from "./types.js";
import { dayNamed, dayOfValue, labelLine, MOST_TRIED, namingWords, RECORD_FLOOR, scoreAct, scoreRecord, wordsOf, workOf } from "./words.js";

/*
 * THE IN-APP END (Graview HQ feature:f-universe-catalog-and-find): one
 * question answered as one seat, where the store is: a local `serve`, the
 * hub's own process, a Cloud app room. It imports none of the fan-out, the
 * merge or the cursor, so a room carries only this.
 *
 * EVERYTHING IT SAYS IS READ THROUGH THE SEAT'S VIEW (`store.seenBy`), or
 * through core's search as that seat: no id, label, count, sketch, linked
 * row or point comes from a record or a field the seat does not see. A
 * property test holds that, question by question, against a world where the
 * hidden value differs.
 *
 * Every question carries its own budget. Past it the answer says what it has
 * and `more`, so an app room never holds its writes for a long answer.
 */

export interface InAppOptions {
  /** The app's today, YYYY-MM-DD; its own clock's when unsaid. */
  readonly today?: string;
  /** Whether the store is the app's live one or only its seed. */
  readonly store?: "live" | "seed-only";
  /** The clock a budget is kept by; `Date.now` when unsaid. */
  readonly now?: () => number;
}

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;

/** A budget kept as work is done: records looked at, and time. */
class Spent {
  private readonly started: number;
  looked = 0;
  constructor(
    private readonly budget: QuestionBudget,
    private readonly now: () => number,
  ) {
    this.started = now();
  }
  get over(): boolean {
    return (this.budget.records !== undefined && this.looked >= this.budget.records) || (this.budget.ms !== undefined && this.now() - this.started >= this.budget.ms);
  }
  /** Whether `count` more records fit, with at least one step always taken. */
  fits(count: number, first: boolean): boolean {
    if (first) return true;
    if (this.budget.records !== undefined && this.looked + count > this.budget.records) return false;
    return this.budget.ms === undefined || this.now() - this.started < this.budget.ms;
  }
}

const stopped = (kinds: readonly string[], noun: string): More => ({ kinds, said: `Stopped at its budget with ${kinds.length} ${kinds.length === 1 ? "kind" : "kinds"} of ${noun} not looked through.` });

const everyAct = new WeakMap<object, readonly ActSummary[]>();
/** Every act the app has, uncut: a shape keeps 120, and the rest are found here, when the app is opened. */
const actsHeld = (app: GraviewApp): readonly ActSummary[] => {
  let acts = everyAct.get(app);
  if (!acts) everyAct.set(app, (acts = actsOf(app)));
  return acts;
};

const shapes = new WeakMap<object, AppShape>();
const shapeHeld = (app: GraviewApp): AppShape => {
  let shape = shapes.get(app);
  if (!shape) shapes.set(app, (shape = shapeOf(app)));
  return shape;
};

/** The kinds this seat sees at all: the app's kinds its policy keeps none of, in declaration order. */
function seenKinds(store: Store<AnySchema>, principal: Principal): string[] {
  const kept = store.kindsKeptFrom(principal);
  const off = store.modules.disabledKinds;
  return (store.schema.kinds as readonly string[]).filter((kind) => !kept.has(kind) && !off.has(kind));
}

/** A seat's view of the store: the whole store for the system seat. */
const viewOf = (store: Store<AnySchema>, principal: Principal): Store<AnySchema> => (principal.kind === "system" && !principal.onBehalfOf ? store : store.seenBy(principal));

/**
 * ONE QUESTION, ANSWERED AS `principal` OVER `store`: its sights, its policy
 * and its rooms' read rules, as every other read of the app is. Pure and
 * synchronous, so a host may run it anywhere and a test may run it on two
 * worlds and compare.
 */
export function answerInApp<Q extends AppQuestion>(store: Store<AnySchema>, app: GraviewApp, principal: Principal, asked: Q, options: InAppOptions = {}): AppAnswerTo<Q> {
  const question = held(asked);
  const spent = new Spent(question.budget, options.now ?? Date.now);
  const today = options.today ?? isoToday(app.brand?.timeZone);
  switch (question.q) {
    case "facts":
      return facts(store, principal, spent, options) as AppAnswerTo<Q>;
    case "find":
      return find(store, principal, question, spent, today) as AppAnswerTo<Q>;
    case "route":
      return routeIn(store, app, principal, question, spent, today) as AppAnswerTo<Q>;
    case "may-run":
      return mayRunIn(store, principal, question.asks, question.budget) as AppAnswerTo<Q>;
    case "cloud":
      return cloud(store, principal, question.most, spent) as AppAnswerTo<Q>;
    case "linked":
      return linked(store, app, principal, question, spent) as AppAnswerTo<Q>;
    default:
      throw new Error(`No such question: ${String((question as { q?: unknown }).q)}`);
  }
}

/** The most one question may ask of an app, whatever its sender says: the far end holds itself to these. */
export const MOST = { ms: 10_000, records: 500_000, limit: 200, most: 10_000 } as const;
const bounded = (value: unknown, most: number, otherwise: number): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(value, most) : otherwise);

/** A question held to `MOST`: its budget, its limit and its most, as a sender may not widen them. */
function held<Q extends AppQuestion>(question: Q): Q {
  if (typeof question !== "object" || question === null) throw new Error("A question is an object with a `q`.");
  const budget = (question.budget ?? {}) as QuestionBudget;
  const out: Record<string, unknown> = { ...question, budget: { ms: bounded(budget.ms, MOST.ms, MOST.ms), records: bounded(budget.records, MOST.records, MOST.records) } };
  if ("limit" in question) out["limit"] = bounded(question.limit, MOST.limit, 25);
  if ("most" in question) out["most"] = bounded(question.most, MOST.most, 3);
  if ("kinds" in question && question.kinds !== undefined && !(Array.isArray(question.kinds) && question.kinds.every((k) => typeof k === "string"))) throw new Error("A question's kinds are names.");
  return out as Q;
}

/* ── facts ────────────────────────────────────────────────────────────── */

const SKETCH = 64;
const sketchSeeds = Array.from({ length: SKETCH }, (_, i) => `${i}:`);

/** MinHash over a set of labels, folded: two sets' agreement estimates how many labels they share. */
export function sketchOf(labels: Iterable<string>): number[] {
  const out = Array.from({ length: SKETCH }, () => 0xffffffff);
  for (const label of labels) {
    const folded = fold(label).trim();
    if (!folded) continue;
    for (let i = 0; i < SKETCH; i++) {
      const hash = parseInt(shortHash(sketchSeeds[i] + folded), 16);
      if (hash < out[i]!) out[i] = hash;
    }
  }
  return out;
}

/** The share of two sketches that agree: about the Jaccard of their label sets. */
export function sketchAgreement(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let same = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i] && a[i] !== 0xffffffff) same++;
  return same / a.length;
}

function facts(store: Store<AnySchema>, principal: Principal, spent: Spent, options: InAppOptions): AppFacts {
  const view = viewOf(store, principal);
  const kinds = seenKinds(store, principal);
  const counts: Record<string, number> = {};
  const labels: string[] = [];
  let records = 0;
  let alone = 0;
  const left: string[] = [];
  kinds.forEach((kind, at) => {
    const nodes = view.graph.nodesOfKind(kind as never) as unknown as Node[];
    if (left.length > 0 || !spent.fits(nodes.length, at === 0)) {
      left.push(kind);
      return;
    }
    spent.looked += nodes.length;
    counts[kind] = nodes.length;
    const definition = view.schema.tryDefinition(kind);
    for (const node of nodes) {
      records++;
      labels.push(labelOf(definition, node));
      if (view.graph.neighbors(node.id).length === 0) alone++;
    }
  });
  // What changed last, of what this seat is told: its own log, newest first, as far back as one window.
  const changedByKind: Record<string, string> = {};
  let changed: string | undefined;
  const ops = view.log.all();
  for (let i = ops.length - 1, n = 0; i >= 0 && n < 512; i--, n++) {
    const op = ops[i]!;
    if ((op as { withheld?: boolean }).withheld) continue;
    changed ??= op.at;
    for (const id of op.writes) {
      const kind = (view.graph.getNode(id) as Node | undefined)?.kind;
      if (kind && kind in counts && !(kind in changedByKind)) changedByKind[kind] = op.at;
    }
  }
  return {
    seen: kinds,
    counts,
    ...(changed ? { changed } : {}),
    changedByKind,
    unlinked: records === 0 ? 0 : Math.round((alone / records) * 100) / 100,
    store: options.store ?? "live",
    sketch: sketchOf(labels),
    ...(left.length > 0 ? { more: stopped(left, "records") } : {}),
  };
}

/* ── find ─────────────────────────────────────────────────────────────── */

const SUMMARY_MOST = 500;
const SHORT_TEXT = 40;

/** Every field of a seen record that holds one of the words, beyond the one search named: the field, and the words around the match. */
function everyWhy(store: Store<AnySchema>, node: Node, label: string, first: Why, words: string): Why[] {
  const asked = fold(words).split(" ").filter(Boolean);
  if (asked.length === 0) return [first];
  const out = [first];
  const definition = store.schema.tryDefinition(node.kind) as { readonly fields: { readonly shape?: Record<string, unknown> }; readonly display?: { readonly hide?: readonly string[]; readonly labels?: Readonly<Record<string, string>> } } | undefined;
  const hidden = new Set(definition?.display?.hide ?? []);
  for (const key of Object.keys(definition?.fields.shape ?? {})) {
    if (key === first.field || key === "id" || key === "kind" || hidden.has(key)) continue;
    const value = node[key];
    // The field the name is made of is the name, already said.
    if (value === label) continue;
    const text = typeof value === "string" ? value : typeof value === "number" ? String(value) : Array.isArray(value) ? value.filter((one) => typeof one === "string").join(", ") : "";
    if (!text) continue;
    const tokens = fold(text).split(" ");
    if (!asked.some((word) => tokens.some((token) => token.startsWith(word)))) continue;
    out.push({ field: key, reading: definition?.display?.labels?.[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()), fragment: fragmentOf(text, asked), strength: "field" });
  }
  return out;
}

function summaryOf(view: Store<AnySchema>, ids: readonly string[]): FoundSummary {
  const nodes = ids.slice(0, SUMMARY_MOST).flatMap((id) => {
    const node = view.graph.getNode(id) as Node | undefined;
    return node ? [node] : [];
  });
  const values = new Map<string, { kind: string; field: string; reading: string; value: string; count: number }>();
  const ranges = new Map<string, { kind: string; field: string; reading: string; min: number | string; max: number | string }>();
  const linked = new Map<string, number>();
  for (const node of nodes) {
    const definition = view.schema.tryDefinition(node.kind) as { readonly fields: { readonly shape?: Record<string, unknown> }; readonly display?: { readonly hide?: readonly string[]; readonly labels?: Readonly<Record<string, string>> } } | undefined;
    const hidden = new Set(definition?.display?.hide ?? []);
    for (const key of Object.keys(definition?.fields.shape ?? {})) {
      if (key === "id" || key === "kind" || hidden.has(key)) continue;
      const value = node[key];
      const reading = definition?.display?.labels?.[key] ?? key;
      if (typeof value === "string" && value !== "" && value.length <= SHORT_TEXT && !/^\d{4}-\d{2}-\d{2}/.test(value)) {
        const at = `${node.kind}\u0000${key}\u0000${value}`;
        const one = values.get(at) ?? { kind: node.kind, field: key, reading, value, count: 0 };
        one.count++;
        values.set(at, one);
      }
      if (typeof value === "number" || (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))) {
        const at = `${node.kind}\u0000${key}`;
        const one = ranges.get(at);
        if (!one) ranges.set(at, { kind: node.kind, field: key, reading, min: value, max: value });
        else {
          if (value < one.min) one.min = value;
          if (value > one.max) one.max = value;
        }
      }
    }
    for (const near of view.graph.neighbors(node.id) as unknown as Node[]) if (near.id !== node.id) linked.set(near.id, (linked.get(near.id) ?? 0) + 1);
  }
  return {
    repeats: [...values.values()].filter((one) => one.count > 1).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)).slice(0, 12),
    ranges: [...ranges.values()].filter((one) => one.min !== one.max).slice(0, 12),
    linked: [...linked]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([id, from]) => {
        const node = view.graph.getNode(id) as Node;
        return { id, label: labelLine(labelOf(view.schema.tryDefinition(node.kind), node)), from };
      }),
  };
}

function find(store: Store<AnySchema>, principal: Principal, question: Extract<AppQuestion, { q: "find" }>, spent: Spent, today: string): AppFound {
  const view = viewOf(store, principal);
  const asked = (question.kinds ?? seenKinds(store, principal)).filter((kind) => seenKinds(store, principal).includes(kind));
  const kinds: string[] = [];
  const left: string[] = [];
  asked.forEach((kind, at) => {
    const count = view.graph.count(kind, { archived: "all" });
    if (left.length > 0 || !spent.fits(count, at === 0)) left.push(kind);
    else {
      spent.looked += count;
      kinds.push(kind);
    }
  });
  const query = [question.words, ...question.conditions.map((condition) => conditionWords({ key: condition.key, value: condition.value, ...(condition.op && condition.op !== "=" ? { op: condition.op } : {}) }))].filter(Boolean).join(" ");
  const result = kinds.length === 0 ? null : search(store, query, { principal, kinds, limit: question.limit, today, archived: "all", everyCondition: true });
  const hits: InAppHit[] = [];
  for (const hit of result?.hits ?? []) {
    if (hit.about !== "node") continue;
    const node = view.graph.getNode(hit.id) as Node | undefined;
    if (!node) continue;
    hits.push({
      id: hit.id,
      kind: hit.kind,
      label: labelLine(hit.label),
      why: everyWhy(view, node, hit.label, hit.why, result!.words),
      path: hit.address,
      ...(hit.near ? { near: true as const } : {}),
      ...(hit.archived ? { archived: true as const } : {}),
    });
  }
  return {
    total: result?.total ?? 0,
    byKind: { ...(result?.byKind ?? {}) },
    hits,
    summary: summaryOf(view, result?.matched ?? []),
    ...(left.length > 0 ? { more: stopped(left, "records") } : {}),
  };
}

/* ── route ────────────────────────────────────────────────────────────── */

/** The arguments an act takes, from its schema: all of them, and those it must have. */
function argumentsOf(schema: unknown): { readonly all: readonly string[]; readonly required: readonly string[] } {
  const s = (schema ?? {}) as { properties?: Record<string, unknown>; required?: readonly string[] };
  return { all: Object.keys(s.properties ?? {}), required: [...(s.required ?? [])] };
}

function routeIn(store: Store<AnySchema>, app: GraviewApp, principal: Principal, question: Extract<AppQuestion, { q: "route" }>, spent: Spent, today: string): AppRouteCandidates {
  const said = question.said;
  const view = viewOf(store, principal);
  const summary = routable(shapeSeenBy(shapeHeld(app), principal));
  // The person's own zone where the host knows it, else the app's: what "tomorrow" means and what day a record is on.
  const zone = question.zone ?? summary.zone;
  const day = dayNamed(said, question.zone || summary.zone ? isoToday(zone ?? undefined) : today);
  const words = namingWords(said);
  const kindOf = new Map<string, KindSummary>(summary.kinds.map((k) => [k.kind, k]));

  // Its records as this seat is served them; a label is people's text, one cut line wherever it is said.
  const scored: { node: Node; label: string; kind: KindSummary | undefined; onDayOf: string | null; score: number }[] = [];
  let more: More | undefined;
  for (const node of view.graph.allNodes() as unknown as Node[]) {
    if (isArchived(node)) continue;
    if (spent.over) {
      more = { said: "Stopped at its budget before every record was matched." };
      break;
    }
    spent.looked++;
    const kind = kindOf.get(node.kind);
    const dates = (kind?.dates ?? []).map((f) => dayOfValue(node[f], zone));
    const label = labelLine(labelOf(view.schema.tryDefinition(node.kind), node));
    const r = scoreRecord(label, kind, dates, words, day?.day ?? null);
    if (r.score < RECORD_FLOOR) continue;
    scored.push({ node, label, kind, onDayOf: dates.find((d) => d !== null && d === day?.day) ?? null, score: r.score });
  }
  scored.sort((x, y) => y.score - x.score);
  const best = scored.slice(0, question.most);

  // Its acts this seat may run (none for a seat that may not act), each with its subject and what it makes.
  const known = new Map(actsHeld(app).map((a) => [a.name, a]));
  const acts = question.readOnly
    ? []
    : store.permittedMutations(principal).flatMap((m) => {
        const s = known.get(m.name);
        // Its arguments as this seat is shown them: never one that writes a field its sight keeps from it.
        return s ? [{ summary: s, schema: mutationToolSchema(m as never).inputSchema, hidden: argumentsNeverShown(store.schema, store.policy, principal, m) }] : [];
      });
  const work = workOf(said);
  const kindsNamed = new Set(summary.kinds.filter((k) => wordsOf(`${k.noun} ${k.plural} ${k.kind}`).some((w) => words.has(w))).map((k) => k.kind));

  /** The acts that fit a record (or the app, with none), best first, with what route can fill, and the first the store says may run. */
  const actFor = (recordKind: string | null, recordId: string | null): { readonly act: RouteAct | null; readonly score: number } => {
    const ranked = acts
      .map((x) => ({ ...x, score: scoreAct(x.summary, said, work, recordKind, kindsNamed) }))
      .filter((x) => x.score > 0)
      .sort((p, q) => q.score - p.score)
      .slice(0, MOST_TRIED);
    const options: RouteAct[] = ranked.map((one) => {
      const { all: every, required: needed } = argumentsOf(one.schema);
      const all = every.filter((name) => !one.hidden.has(name));
      const required = needed.filter((name) => !one.hidden.has(name));
      const args: Record<string, unknown> = {};
      if (recordId && one.summary.arg && all.includes(one.summary.arg)) args[one.summary.arg] = recordId;
      // A record to make on the day said: its first date field the act takes.
      if (day && !recordId) {
        const made = one.summary.creates.map((k) => kindOf.get(k)).find(Boolean);
        const field = made?.dates.find((f) => all.includes(f));
        if (field) args[field] = day.day;
      }
      return { name: one.summary.name, title: one.summary.title, args, needs: required.filter((r) => !(r in args)), takes: all.filter((r) => !(r in args)) };
    });
    // Asked of the store whether this seat may run each, nothing run: a refusal by any rule is never offered.
    const judged = options.length === 0 ? [] : mayRunEach(store, principal, options.map((o): MayRunAsk => ({ act: o.name, args: o.args })));
    const act = options.find((_, i) => judged[i] !== undefined && judged[i]!.answer !== "refused") ?? null;
    return { act, score: ranked[0]?.score ?? 0 };
  };

  const records = best.map((r) => {
    const { act, score } = actFor(r.node.kind, r.node.id);
    return {
      id: r.node.id,
      kind: r.node.kind,
      noun: r.kind?.noun ?? r.node.kind,
      label: r.label,
      path: recordPath(view.schema, r.node.kind, r.node.id),
      ...(r.onDayOf ? { day: r.onDayOf } : {}),
      score: r.score + score / 2,
      act,
    };
  });
  const alone = actFor(null, null);
  return { ...(day ? { day } : {}), records, alone: { score: alone.score / 2, act: alone.act }, ...(more ? { more } : {}) };
}

/* ── may-run, cloud, linked ───────────────────────────────────────────── */

function mayRunIn(store: Store<AnySchema>, principal: Principal, asks: readonly MayRunAsk[], budget: QuestionBudget): AppMayRun {
  const most = Math.max(1, Math.min(asks.length, budget.records ?? asks.length));
  const answers = mayRunEach(store, principal, asks.slice(0, most));
  return { answers, ...(most < asks.length ? { more: { said: `Stopped at its budget: ${asks.length - most} of the acts asked were not judged.` } } : {}) };
}

function cloud(store: Store<AnySchema>, principal: Principal, most: number, spent: Spent): AppCloud {
  const view = viewOf(store, principal);
  const kinds = seenKinds(store, principal);
  const counted = kinds.map((kind) => ({ kind, count: view.graph.count(kind), path: kindPath(view.schema, kind) }));
  const index = new Map(kinds.map((kind, k) => [kind, k]));
  const all = kinds.flatMap((kind) => view.graph.nodesOfKind(kind as never) as unknown as Node[]);
  const stamp = (node: Node) => touchedOf(node).updatedAt ?? touchedOf(node).createdAt ?? "";
  const chosen = [...all].sort((a, b) => stamp(b).localeCompare(stamp(a)) || a.id.localeCompare(b.id)).slice(0, Math.max(0, most));
  const at = new Map(chosen.map((node, i) => [node.id, i]));
  const points: AppCloud["points"][number][] = [];
  let more: More | undefined;
  for (const node of chosen) {
    if (spent.over) {
      more = { said: `Stopped at its budget after ${points.length} records.` };
      break;
    }
    spent.looked++;
    const when = stamp(node);
    points.push({
      id: node.id,
      k: index.get(node.kind)!,
      label: labelLine(labelOf(view.schema.tryDefinition(node.kind), node), 80),
      ...(when ? { at: when } : {}),
      to: (view.graph.neighbors(node.id) as unknown as Node[]).flatMap((near) => (at.has(near.id) ? [at.get(near.id)!] : [])),
    });
  }
  return { kinds: counted, points, beyond: all.length - points.length, ...(more ? { more } : {}) };
}

function linked(store: Store<AnySchema>, app: GraviewApp, principal: Principal, question: Extract<AppQuestion, { q: "linked" }>, spent: Spent): LinkedAnswer {
  // Whoever the host hands: the person looking, an agent for them, or (on Cloud, for a room's rules) the linking app's owner.
  const viewer = principal as LinkedViewer;
  if (question.ref) return { record: readLinkedRecord(store, { address: question.address, kind: question.ref.kind, id: question.ref.id }, viewer, { app: app.name, href: recordPath(store.schema, question.ref.kind, question.ref.id) }) };
  if (!question.search) return {};
  const limit = Math.max(0, Math.min(question.search.limit, question.budget.records ?? question.search.limit));
  spent.looked += limit;
  // Only kinds this seat sees are looked in at all.
  const kinds = question.search.kinds.filter((kind) => seenKinds(store, principal).includes(kind));
  const seen = viewOf(store, principal);
  const words = question.search.query.trim().toLowerCase();
  const found: NonNullable<LinkedAnswer["found"]>[number][] = [];
  for (const kind of kinds) {
    for (const node of seen.graph.nodesOfKind(kind as never) as unknown as Node[]) {
      if (found.length >= limit) break;
      if (words && !labelOf(seen.schema.tryDefinition(kind), node).toLowerCase().includes(words)) continue;
      const record = readLinkedRecord(store, { address: question.address, kind, id: node.id }, viewer, { app: app.name, href: recordPath(store.schema, kind, node.id) });
      if (record) found.push(record);
    }
  }
  return { found };
}
