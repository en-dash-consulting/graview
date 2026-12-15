import "@graview/core/field-sight";
import { isArchived, isoToday, kindPath, labelOf, listSeenBy, MOST_WALKED, pluralOf, recordPath, roomsOfferedIn, roomsOpenToPrincipal, touchedOf, withTalk, type AnySchema, type GraviewApp, type LinkedViewer, type Principal, type Store, type Why } from "@graview/core";
import { argumentsNeverShown, mutationToolSchema } from "@graview/core/json-schema";
import { findLinkedRecords, readLinkedRecord, walkLinkedRecord } from "@graview/core/linked";
import { conditionWords, fold, fragmentOf, search, squeeze } from "@graview/core/search";
import { mayRunEach, type MayRunAsk } from "@graview/core/seat";
import { actsOf, own, routable, shapeOf, shapeSeenBy, type ActSummary, type AppShape, type KindSummary } from "./shape.js";
import { held, MOST_READ, seenKinds, Spent, stoppedShort, viewOf } from "./budget.js";
import { factsOf, type FactsOptions } from "./facts.js";
import type { AppActs, AppAnswerTo, AppCloud, AppFound, AppMayRun, AppQuestion, AppRouteCandidates, FoundSummary, InAppHit, LinkedAnswer, More, QuestionBudget, RouteAct } from "./types.js";
import { dayNamed, dayOfValue, labelLine, MOST_TRIED, namingWords, RECORD_FLOOR, scoreAct, scoreRecord, wordsOf, workOf } from "./words.js";

/*
 * THE IN-APP END (Graview HQ feature:f-universe-catalog-and-find): one
 * question answered as one seat, where the store is: a local `serve`, the
 * hub's own process, a Cloud app room. It imports none of the fan-out, the
 * merge or the cursor, so a room carries only this. A room that answers
 * only facts imports `./facts.js` (`@graview/hub/runtime/facts`) alone.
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

export interface InAppOptions extends FactsOptions {
  /** The app's today, YYYY-MM-DD; its own clock's when unsaid. */
  readonly today?: string;
}

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;

const everyAct = new WeakMap<object, readonly ActSummary[]>();
/** Every act the app has, uncut: a shape keeps 120, and the rest are found here, when the app is opened. */
const actsHeld = (app: GraviewApp): readonly ActSummary[] => {
  let acts = everyAct.get(app);
  if (!acts) everyAct.set(app, (acts = actsOf(app)));
  return acts;
};

const shapes = new WeakMap<object, AppShape>();
/** The app's shape as its store holds it: with the rooms its host adds (`talk`), kept once per app and switch. */
const shapeHeld = (app: GraviewApp, store: Store<AnySchema>): AppShape => {
  const key = store.talk ? withTalk(app, store.talk) : app;
  let shape = shapes.get(key);
  if (!shape) shapes.set(key, (shape = shapeOf(app, store.talk ? { talk: store.talk } : {})));
  return shape;
};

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
      return factsOf(store, principal, spent, options) as AppAnswerTo<Q>;
    case "find":
      return find(store, principal, question, spent, today) as AppAnswerTo<Q>;
    case "route":
      return routeIn(store, app, principal, question, spent, today) as AppAnswerTo<Q>;
    case "may-run":
      return mayRunIn(store, principal, question.asks, question.budget) as AppAnswerTo<Q>;
    case "cloud":
      return cloud(store, app, principal, question.most, spent) as AppAnswerTo<Q>;
    case "linked":
      return linked(store, app, principal, question, spent) as AppAnswerTo<Q>;
    case "acts":
      return actsOffered(store, app, principal) as AppAnswerTo<Q>;
    default:
      throw new Error(`No such question: ${String((question as { q?: unknown }).q)}`);
  }
}

export { MOST } from "./budget.js";
export { sketchAgreement, sketchOf, type FactsOptions } from "./facts.js";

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
    out.push({ field: key, reading: own(definition?.display?.labels, key) ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()), fragment: fragmentOf(text, asked), strength: "field" });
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
      const reading = own(definition?.display?.labels, key) ?? key;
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

/** Whether a `kind:` value names this kind: its name, its noun or its plural, read as the hub's kept shape reads them (`kindShape`). */
function kindNamed(view: Store<AnySchema>, kind: string, value: string): boolean {
  const definition = view.schema.tryDefinition(kind) as { readonly noun?: string; readonly plural?: string } | undefined;
  const noun = definition?.noun ?? kind;
  const asked = squeeze(value);
  return [kind, noun, definition?.plural ?? `${noun}s`, pluralOf(view.schema, kind)].some((name) => squeeze(name) === asked);
}

function find(store: Store<AnySchema>, principal: Principal, question: Extract<AppQuestion, { q: "find" }>, spent: Spent, today: string): AppFound {
  // Searched as this seat is served the app, as its own page searches it.
  const view = viewOf(store, principal);
  const seen = seenKinds(store, principal);
  // `kind:` is judged here, against the app's own kinds, whether or not its host keeps a shape of it.
  const named = question.conditions.filter((condition) => condition.key === "kind" && (!condition.op || condition.op === "=")).map((condition) => condition.value);
  const kinds = (question.kinds ?? seen).filter((kind) => seen.includes(kind) && (named.length === 0 || named.some((value) => kindNamed(view, kind, value))));
  const conditions = question.conditions.filter((condition) => condition.key !== "kind");
  const query = [question.words, ...conditions.map((condition) => conditionWords({ key: condition.key, value: condition.value, ...(condition.op && condition.op !== "=" ? { op: condition.op } : {}) }))].filter(Boolean).join(" ");
  // The budget is kept record by record inside the search, so a kind of any size stops where its records or its time run out.
  const more = (): boolean => {
    if (spent.over) return false;
    spent.looked++;
    return true;
  };
  const result = kinds.length === 0 ? null : search(view, query, { principal, kinds, limit: question.limit, today, archived: "all", everyCondition: true, everyRecord: named.length > 0, more });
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
  const stopped = result?.stopped;
  return {
    total: result?.total ?? 0,
    byKind: { ...(result?.byKind ?? {}) },
    hits,
    summary: summaryOf(view, result?.matched ?? []),
    ...(stopped ? { more: stoppedShort(stopped.kinds, stopped.partly) } : {}),
  };
}

/* ── route ────────────────────────────────────────────────────────────── */

/** The fields an act says it writes on its record (`writes`, and what `sets` fixes), or undefined where it says none. */
function writtenBy(mutation: { readonly writes?: readonly string[]; readonly sets?: Readonly<Record<string, unknown>> }): readonly string[] | undefined {
  if (mutation.writes === undefined && mutation.sets === undefined) return undefined;
  return [...new Set([...(mutation.writes ?? []), ...Object.keys(mutation.sets ?? {})])];
}

/** The arguments an act takes, from its schema: all of them, and those it must have. */
function argumentsOf(schema: unknown): { readonly all: readonly string[]; readonly required: readonly string[] } {
  const s = (schema ?? {}) as { properties?: Record<string, unknown>; required?: readonly string[] };
  return { all: Object.keys(s.properties ?? {}), required: [...(s.required ?? [])] };
}

function routeIn(store: Store<AnySchema>, app: GraviewApp, principal: Principal, question: Extract<AppQuestion, { q: "route" }>, spent: Spent, today: string): AppRouteCandidates {
  const said = question.said;
  const view = viewOf(store, principal);
  const summary = routable(shapeSeenBy(shapeHeld(app, store), principal));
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
  const rooms = roomsOpenToPrincipal(store.schema, principal);
  const acts = question.readOnly
    ? []
    : store.permittedMutations(principal).flatMap((m) => {
        const s = known.get(m.name);
        // Its arguments as this seat is shown them: never one that writes a field its sight keeps from it, and a room only among those it may use (none: not offered).
        const schema = s ? roomsOfferedIn(m, mutationToolSchema(m as never).inputSchema, rooms) : undefined;
        return s && schema ? [{ summary: s, schema, hidden: argumentsNeverShown(store.schema, store.policy, principal, m), writes: writtenBy(m) }] : [];
      });
  // The fields this seat is served of each kind, from the shape trimmed to it: what "would change nothing" may be judged on.
  const shownFields = new Map(shapeSeenBy(shapeHeld(app, store), principal).kinds.map((k) => [k.kind, new Set(k.fields.map((f) => f.key))]));
  const hidesAny = new Map(shapeHeld(app, store).kinds.map((k) => [k.kind, k.fields.some((f) => !shownFields.get(k.kind)?.has(f.key))]));
  /**
   * WHETHER "WOULD CHANGE NOTHING" MAY BE SAID OF AN ACT ON A RECORD OF
   * `kind` FOR THIS SEAT (HQ feature:f-universe-host-carries-cross-app): only
   * where every field it writes is one the seat is served there. Where it
   * writes one kept from the seat, or does not say what it writes while the
   * kind keeps any field from the seat, it is judged as one that would
   * change something, so which act route offers never turns on a value the
   * seat may not read.
   */
  const judgedOnServed = (writes: readonly string[] | undefined, kind: string | null): boolean => {
    if (kind === null) return true;
    if (writes === undefined) return hidesAny.get(kind) !== true;
    const shown = shownFields.get(kind);
    return writes.every((field) => shown?.has(field) === true);
  };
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
      return { name: one.summary.name, title: one.summary.title, args, needs: required.filter((r) => !Object.hasOwn(args, r)), takes: all.filter((r) => !Object.hasOwn(args, r)) };
    });
    // Asked of the store whether this seat may run each, nothing run: a refusal by any rule is never offered.
    const judged = options.length === 0 ? [] : mayRunEach(store, principal, options.map((o): MayRunAsk => ({ act: o.name, args: o.args })));
    // One that would change something first; one that would change nothing (`unchanged`) only where no other may run — said only of fields the seat is served.
    const unchangedAt = (i: number) => judged[i]!.answer === "unchanged" && judgedOnServed(ranked[i]!.writes, recordKind);
    const may = (i: number, unchanged: boolean) => judged[i] !== undefined && judged[i]!.answer !== "refused" && unchangedAt(i) === unchanged;
    const act = options.find((_, i) => may(i, false)) ?? options.find((_, i) => may(i, true)) ?? null;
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

function cloud(store: Store<AnySchema>, app: GraviewApp, principal: Principal, most: number, spent: Spent): AppCloud {
  const view = viewOf(store, principal);
  const kinds = seenKinds(store, principal);
  // A kind's list said for roles this seat holds none of is not handed (Graview HQ feature:f-kind-list-roles-every-door): where its records open is.
  const counted = kinds.map((kind) => ({ kind, count: view.graph.count(kind), records: kindPath(view.schema, kind), ...(listSeenBy(app.pages, kind, principal) ? { path: kindPath(view.schema, kind) } : {}) }));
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
  if (question.walk) {
    // One step on, as the seat: nothing it may not see is reached, and a start it may not see reaches nothing.
    const walk = question.walk;
    if ((walk.direction !== "out" && walk.direction !== "in") || [walk.kind, walk.id, walk.relation].some((one) => typeof one !== "string")) return { found: [] };
    const reached = walkLinkedRecord(store, { from: { address: question.address, kind: walk.kind, id: walk.id }, direction: walk.direction, relation: walk.relation }, viewer, { app: app.name, href: (ref) => recordPath(store.schema, ref.kind, ref.id) });
    const most = Math.max(0, question.budget.records ?? MOST_WALKED);
    spent.looked += Math.min(most, reached?.length ?? 0);
    return { found: (reached ?? []).slice(0, most) };
  }
  if (question.refs) {
    // Many at once, each as the seat sees it, in the order asked: a link just set, a far change said to the apps that link it.
    const asked = (Array.isArray(question.refs) ? question.refs : []).filter((ref) => typeof ref === "object" && ref !== null && typeof ref.kind === "string" && typeof ref.id === "string");
    const most = Math.max(0, Math.min(asked.length, MOST_READ, question.budget.records ?? MOST_READ));
    spent.looked += most;
    const records = asked.slice(0, most).map((ref) => readLinkedRecord(store, { address: question.address, kind: ref.kind, id: ref.id }, viewer, { app: app.name, href: recordPath(store.schema, ref.kind, ref.id) }));
    return { records, ...(most < asked.length ? { more: { said: `Stopped at its budget: ${asked.length - most} of the records asked were not read.` } } : {}) };
  }
  if (!question.search) return {};
  const limit = Math.max(0, Math.min(question.search.limit, question.budget.records ?? question.search.limit));
  spent.looked += limit;
  // Only kinds this seat sees are looked in at all; found as the app's own search finds them as the seat, never an archived record.
  const kinds = (Array.isArray(question.search.kinds) ? question.search.kinds : []).filter((kind) => typeof kind === "string" && seenKinds(store, principal).includes(kind));
  const query = typeof question.search.query === "string" ? question.search.query.slice(0, 500) : "";
  return { found: findLinkedRecords(store, { address: question.address, kinds, query, limit }, viewer, { app: app.name, href: (ref) => recordPath(store.schema, ref.kind, ref.id) }) };
}

/**
 * THE APP'S ACTS AS THIS SEAT IS OFFERED THEM, with their input schemas
 * (`FarApp.shape`, `@graview/tools/workflows`' `farAppShapeOf`): its name, its
 * kinds, and each act the store lets the seat ask for, a room act naming only
 * the rooms the seat may use and left out where it may use none.
 */
function actsOffered(store: Store<AnySchema>, app: GraviewApp, principal: Principal): AppActs {
  const rooms = roomsOpenToPrincipal(store.schema, principal);
  const acts: Record<string, AppActs["acts"][string]> = {};
  for (const mutation of store.allMutations()) {
    const tool = mutationToolSchema(mutation as never);
    const input = roomsOfferedIn(mutation, tool.inputSchema, rooms);
    if (!input) continue;
    acts[tool.name] = { ...(tool.title ? { title: tool.title } : {}), description: tool.description, input };
  }
  return { ...(app.name ? { name: app.name } : {}), kinds: [...(store.schema.kinds as readonly string[])], acts };
}
