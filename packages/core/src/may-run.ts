import type { Principal } from "./permissions/types.js";
import type { AnySchema, NodeOfSchema } from "./schema/schema.js";
import type { Store } from "./store.js";
import type { AnyMutationDefinition, MutationCall } from "./mutations/types.js";
import { InvalidArguments } from "./mutations/invalid-arguments.js";
import { refusalOf } from "./refusal.js";
import { ActRefusal, type RefusalReason } from "./refused.js";
import { MissingRecordError } from "./graph/graph.js";
import { heldRefKinds } from "./mutations/node-ref.js";
import { wouldRefuse } from "./graph/would-refuse.js";
import { FIELD_SIGHT } from "./permissions/sight.js";
import { keptArguments } from "./mutations/kept-arguments.js";
import { isAutomated, tidyingRefusal } from "./ops/tidying.js";
import { isUnset, type Primitive } from "./graph/primitives.js";
import type { AnyGraphNode } from "./graph/types.js";
import { fieldInPassing, labelOf } from "./schema/define-node.js";

/*
 * MAY THIS SEAT RUN THIS ACT ON THIS RECORD? — answered without running it.
 *
 * A host that offers a seat only the acts it could run (a chat's route
 * tool, a menu built on a server) asked by rehearsing each act in a copy
 * of the store, which costs a copy per act and so was capped at a few.
 * Handed a whole call, `mayRun` asks the store what `apply` would say of it
 * (`Store.wouldApply`): the same steps `apply` takes, in its order, and
 * what the act would make judged by the graph's own checks of a write
 * (`wouldRefuse`) — so it cannot say otherwise than applying would, for
 * every seat, the app's own actor included. Nothing is written and no
 * store is copied, but for a seat whose profile's person is not made yet:
 * it is judged, as `apply` judges it, as that person, on the one copy the
 * store keeps for it while it stands.
 *
 * Handed part of a call — a record and no words yet — it says which
 * arguments are still to fill, by name, after judging all it can without
 * them: who may, what the seat may see, the arguments given as the act's
 * input reads them, and a document act's condition (`allowedWhen`) where it
 * reads no argument the caller left out. Any other rule is the act's to say once it
 * is handed everything.
 */

/** The rule that refused an act: who may (`policy`), the records a seat made (`own-records`), what the seat may see (`sight`), the act's own condition (`condition`), what it was handed (`arguments`), or the act itself (`act`: none by that name, or one that went wrong). */
export type MayRunRule = "policy" | "own-records" | "sight" | "condition" | "arguments" | "act";

export type MayRunAnswer =
  /** The act would run as asked. */
  | { readonly answer: "allowed" }
  /**
   * The act would run as asked and change nothing: what it sets already
   * holds on the record (Decline on a vendor already declined). Not a
   * refusal — `apply` takes it, and writes nothing but a time it stamps —
   * but nothing to offer as a change; `message` says what already holds.
   */
  | { readonly answer: "unchanged"; readonly message: string }
  /** The act may run once these arguments are given, by name; whether it then does is the act's to say. */
  | {
      readonly answer: "fill";
      /** The arguments it cannot run without, not given yet. */
      readonly toFill: readonly string[];
      /** Where it was handed all it needs and changes nothing with it: the arguments it may take, at least one of which it must be given. */
      readonly anyOf?: readonly string[];
    }
  /** It would be refused: by which rule, the reason a program branches on, the words a person reads, and the roles that could where the policy knows them. */
  | { readonly answer: "refused"; readonly rule: MayRunRule; readonly reason: RefusalReason; readonly message: string; readonly wouldNeed?: readonly string[] };

export interface MayRunAsk {
  /** The act's name, as the store spells it or as a caller does (`connect-threat-partOf`). */
  readonly act: string;
  /** The record the act is on: its subject argument. Absent for an act that makes one, or when the args name it; refused when the args name another. */
  readonly record?: string;
  /** The arguments known so far; a required one not given is named in `toFill`. */
  readonly args?: Readonly<Record<string, unknown>>;
}

const refused = (rule: MayRunRule, reason: RefusalReason, message: string, wouldNeed?: readonly string[]): MayRunAnswer => ({ answer: "refused", rule, reason, message, ...(wouldNeed && wouldNeed.length > 0 ? { wouldNeed } : {}) });

type FieldSchema = { safeParse(value: unknown): { success: boolean; data?: unknown; error?: { issues?: readonly { message?: string }[] } } };

/** The arguments given, read as the act's input reads each — its defaults filled — and those it cannot run without that are not given yet. */
function readGiven(mutation: AnyMutationDefinition<AnySchema>, given: Readonly<Record<string, unknown>>): { readonly args: Record<string, unknown>; readonly toFill: string[]; readonly wrong?: string } {
  const shape = (mutation.input as { shape?: Record<string, FieldSchema> }).shape ?? {};
  const args: Record<string, unknown> = { ...given };
  const toFill: string[] = [];
  for (const [name, schema] of Object.entries(shape)) {
    const read = schema.safeParse(given[name]);
    if (read.success) {
      if (read.data !== undefined) args[name] = read.data;
    } else if (given[name] === undefined) toFill.push(name);
    else return { args, toFill, wrong: `${name}: ${read.error?.issues?.[0]?.message ?? "not what this act takes"}` };
  }
  return { args, toFill };
}

/** The names an expression reads where an argument could stand: a bare name, and `$arg.<name>`. */
function namesRead(expr: unknown, names: Set<string> = new Set()): Set<string> {
  if (!expr || typeof expr !== "object") return names;
  const node = expr as { readonly t?: string; readonly name?: string; readonly object?: { readonly t?: string; readonly name?: string } };
  if (node.t === "ident" && node.name) names.add(node.name);
  if (node.t === "member" && node.object?.t === "ident" && node.object.name === "$arg" && node.name) names.add(node.name);
  for (const value of Object.values(node)) if (value && typeof value === "object") namesRead(value, names);
  return names;
}

/** A refusal `apply` would throw, said by the rule that made it. */
function saidBy(error: unknown): MayRunAnswer {
  const said = refusalOf(error);
  if (said.reason === "forbidden") return refused((error as { refusal?: { onlyWhatYouMade?: true } }).refusal?.onlyWhatYouMade ? "own-records" : "policy", "forbidden", said.sentence, said.wouldNeed);
  if (error instanceof ActRefusal) return refused(error.reason === "invalid" ? "arguments" : "condition", error.reason, said.sentence);
  if (error instanceof InvalidArguments) return refused("arguments", said.reason, said.sentence);
  if (error instanceof MissingRecordError) return refused("condition", said.reason, said.sentence);
  return refused("act", said.reason, said.sentence, said.wouldNeed);
}

/**
 * WHETHER `seat` MAY RUN `act` ON `record` (with `args` as far as they are
 * known), in the store's own judgment and without running it: allowed;
 * allowed and changing nothing (`unchanged`, in a sentence saying what
 * already holds); allowed once the arguments named are given; or refused,
 * saying by which rule and in the words that refused it. The store holds the declaration —
 * its acts, policy and sight — so it is the only thing to hand.
 */
export function mayRun<S extends AnySchema>(store: Store<S>, seat: Principal, ask: MayRunAsk): MayRunAnswer {
  // The store as `apply` would judge this seat on: with its profile's person made, where it is not yet.
  const judged = store.judgedAs(seat);
  let mutation: AnyMutationDefinition<S>;
  try {
    mutation = judged.mutation(ask.act);
  } catch (error) {
    return refused("act", "invalid", error instanceof Error ? error.message : String(error));
  }
  const subject = mutation.subject?.arg;
  const named = subject === undefined ? undefined : ask.args?.[subject];
  if (ask.record !== undefined && named !== undefined && named !== ask.record) return refused("arguments", "invalid", `“${mutation.title ?? mutation.name}” was handed two records to act on, ${ask.record} and ${String(named)}: name one.`);
  const given: Record<string, unknown> = { ...(ask.record !== undefined && subject !== undefined ? { [subject]: ask.record } : {}), ...ask.args };
  const read = readGiven(mutation as AnyMutationDefinition<AnySchema>, given);

  // A whole call: what `apply` would say of it.
  if (read.toFill.length > 0 || read.wrong !== undefined) return partly(judged, seat, mutation, given, read.wrong, read.toFill);
  let made: readonly Primitive[] | undefined;
  const refusal = store.wouldApply({ name: mutation.name, args: given }, seat, wouldRefuse, (primitives) => (made = primitives));
  if (refusal === undefined) {
    const record = subject !== undefined && typeof given[subject] === "string" ? judged.seenBy(seat).graph.getNode(given[subject] as string) : undefined;
    const nothing = made !== undefined && changesNothing(mutation, made, record?.id);
    return nothing ? { answer: "unchanged", message: unchangedSentence(judged, mutation, record as AnyGraphNode | undefined, made!) } : { answer: "allowed" };
  }
  // A record the call names that this seat is not served is the seat's sight, as `apply` asks it (`missingFor`); one the act's writes find gone is the record's state.
  if (refusal instanceof MissingRecordError && judged.missingFor({ name: mutation.name, args: given }, seat)) return refused("sight", "missing", refusal.message);
  /*
   * HANDED ALL IT NEEDS, AND CHANGING NOTHING WITH IT — the act's own word
   * that the call is not enough ("nothing to change"), not its input's
   * refusal of what it was given — while arguments it may take are left
   * out: one of those is what to give, where nothing else would refuse it.
   */
  const left = Object.keys((mutation.input as { shape?: object }).shape ?? {}).filter((name) => given[name] === undefined);
  if (!(refusal instanceof ActRefusal && refusal.reason === "invalid") || left.length === 0) return saidBy(refusal);
  const answer = partly(judged, seat, mutation, given, undefined, []);
  return answer.answer === "refused" ? saidBy(refusal) : { answer: "fill", toFill: [], anyOf: left };
}

/** Part of a call: who may, what the seat may see, what it was given, and a condition that reads no argument the caller left out. */
function partly<S extends AnySchema>(judged: Store<S>, seat: Principal, mutation: AnyMutationDefinition<S>, given: Record<string, unknown>, wrong: string | undefined, toFill: readonly string[]): MayRunAnswer {
  const subject = mutation.subject?.arg;
  const call: MutationCall = { name: mutation.name, args: given };
  const verdict = judged.permits(call, seat);
  if (!verdict.ok) return refused(verdict.refusal.onlyWhatYouMade ? "own-records" : "policy", "forbidden", verdict.refusal.message, verdict.refusal.wouldNeed);
  const missing = judged.missingFor(call, seat);
  if (missing) return refused("sight", "missing", missing.message);
  if (wrong !== undefined) return refused("arguments", "invalid", wrong);
  const on = subject !== undefined ? given[subject] : undefined;
  const record = typeof on === "string" ? (judged.seenBy(seat).graph.getNode(on) as NodeOfSchema<S> | undefined) : undefined;
  const kinds = mutation.subject?.kinds;
  if (record && kinds !== undefined && kinds !== "*" && !(kinds as readonly string[]).includes(record.kind)) return refused("arguments", "invalid", `"${mutation.title ?? mutation.name}" acts on ${kinds.join(" or ")}, not on ${record.kind}`);
  // Each record argument given, of a kind the act names for it.
  for (const [name, field] of Object.entries((mutation.input as { shape?: Record<string, unknown> }).shape ?? {})) {
    const named = name === subject ? undefined : heldRefKinds(field);
    if (!named || named.includes("*")) continue;
    for (const id of [given[name]].flat()) {
      const node = typeof id === "string" ? judged.seenBy(seat).graph.getNode(id) : undefined;
      if (node && !named.includes(node.kind)) return refused("arguments", "invalid", `"${mutation.title ?? mutation.name}" acts on ${named.join(" or ")}, not on ${node.kind}`);
    }
  }
  // An act that writes only fields the seat's sight keeps on this record is refused whatever it is handed: `apply` refuses each such write.
  const kept = record ? FIELD_SIGHT.keptFrom?.(judged as never, seat)?.(record) : undefined;
  const writes = mutation.writes ?? [];
  const makes = mutation as { readonly creates?: readonly unknown[]; readonly connects?: readonly unknown[]; readonly severs?: readonly unknown[] };
  if (kept && writes.length > 0 && writes.every((field) => kept(field)) && !makes.creates?.length && !makes.connects?.length && !makes.severs?.length) {
    return refused("arguments", "invalid", `"${mutation.title ?? mutation.name}" writes ${writes.map((field) => `"${field}"`).join(", ")}, which this seat is not shown on this record`);
  }
  /*
   * AN ACT THAT CANNOT RUN WITHOUT A FIELD THE SEAT IS NOT SHOWN (Graview
   * HQ feature:f-sights-say-a-control-plane): an argument it must be given
   * writes a field the seat's sight keeps, here or on the record it makes,
   * so no form could ask for it and `apply` refuses it whatever it is
   * handed. Refused now, so nothing offers it.
   */
  if (toFill.length > 0) {
    const keeps = keptArguments(judged as never, seat, mutation as never, record?.id);
    const needs = toFill.filter((name) => keeps.has(name));
    if (needs.length > 0) return refused("sight", "invalid", `"${mutation.title ?? mutation.name}" needs ${needs.map((name) => `"${name}"`).join(", ")}, which this seat is not shown`);
  }
  // The app's own actor changes no record a person said to leave alone, nor a kind the app never tidies: what `apply` holds it to, of the record the act changes.
  if (record && isAutomated(seat as never) && (writes.length > 0 || makes.connects?.length || makes.severs?.length)) {
    const no = tidyingRefusal(judged.schema, judged.graph as never, [{ op: "patch-node", id: record.id, after: {} } as never], seat.name ?? seat.id ?? "The app's own actor");
    if (no) return refused("policy", "forbidden", no);
  }
  const condition = mutation.condition;
  if (record && condition) {
    const reads = namesRead(condition.expr);
    // Judged only on what the caller gave: an argument left out, required, optional or with a default, may be given and change the answer.
    const taken = Object.keys((mutation.input as { shape?: object }).shape ?? {});
    if (record && !taken.some((name) => given[name] === undefined && reads.has(name))) {
      try {
        const no = condition.refusedBy(judged.seenBy(seat).graph as never, record, given);
        if (no !== undefined) return refused("condition", "refused", no);
      } catch (error) {
        return saidBy(error);
      }
    }
  }
  return { answer: "fill", toFill };
}

/** Whether two values a record holds are the same, a field taken off and one never set alike. */
function same(a: unknown, b: unknown): boolean {
  if (isUnset(a) && isUnset(b)) return true;
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The fields one primitive changes, or "more" where it does more than change fields of a record already there. */
function fieldsChanged(primitive: Primitive): { readonly id: string; readonly fields: readonly string[] } | "more" {
  if (primitive.op === "patch-node") return { id: primitive.id, fields: Object.keys(primitive.after).filter((key) => !same(primitive.after[key], primitive.before[key])) };
  if (primitive.op === "splice-text") return { id: primitive.id, fields: primitive.removed === primitive.inserted ? [] : [primitive.field] };
  return "more";
}

/**
 * WOULD THE CALL CHANGE NOTHING (HQ feature:f-act-would-change-nothing):
 * what it makes changes no value a record holds; or the act sets fixed
 * values (`sets`), they already hold on its record, and all it would do
 * besides is stamp the time it runs (`stamps`) there again.
 */
function changesNothing(mutation: { readonly sets?: Readonly<Record<string, unknown>>; readonly stamps?: readonly string[] }, made: readonly Primitive[], record: string | undefined): boolean {
  const changed = made.map(fieldsChanged);
  if (changed.every((one) => one !== "more" && one.fields.length === 0)) return true;
  const sets = Object.keys(mutation.sets ?? {});
  if (sets.length === 0 || record === undefined) return false;
  const stamps = new Set(mutation.stamps ?? []);
  // A stamp again is no change; a first stamp, on a field that held none, is one.
  const stampedBefore = (field: string) => made.some((one) => one.op === "patch-node" && one.id === record && !isUnset(one.before[field]) && one.before[field] !== null);
  return changed.every((one) => one !== "more" && (one.fields.length === 0 || (one.id === record && one.fields.every((field) => stamps.has(field) && !sets.includes(field) && stampedBefore(field)))));
}

/** A value already held, as a sentence says it: a choice as it is, yes or no, a number, or empty. */
function valueSaid(value: unknown): string {
  if (isUnset(value) || value === null || value === "") return "empty";
  if (value === true) return "yes";
  if (value === false) return "no";
  return typeof value === "string" || typeof value === "number" ? String(value) : JSON.stringify(value);
}

/** "Decline" would change nothing: Bloom & Co's status is already declined. */
function unchangedSentence<S extends AnySchema>(judged: Store<S>, mutation: AnyMutationDefinition<S>, record: AnyGraphNode | undefined, made: readonly Primitive[]): string {
  const title = `"${mutation.title ?? mutation.name}" would change nothing`;
  if (!record) return `${title}.`;
  const definition = judged.schema.tryDefinition(record.kind) as Parameters<typeof labelOf>[0] | undefined;
  const label = definition ? labelOf(definition, record as never) : record.id;
  // What it would set: its fixed values, else what it would write on the record.
  const fixed = Object.keys(mutation.sets ?? {});
  const written = fixed.length > 0 ? fixed : [...new Set(made.flatMap((one) => (one.op === "patch-node" && one.id === record.id ? Object.keys(one.after) : [])))];
  const held = written.map((field) => `${fieldInPassing(definition as never, field)} is already ${valueSaid((record as unknown as Record<string, unknown>)[field])}`);
  if (held.length === 0) return `${title} on ${label}.`;
  return `${title}: ${label}'s ${held.length === 1 ? held[0] : `${held.slice(0, -1).join(", ")} and ${held[held.length - 1]}`}.`;
}

/** `mayRun` of several acts for one seat — a route tool's whole list in one call. */
export function mayRunEach<S extends AnySchema>(store: Store<S>, seat: Principal, asks: readonly MayRunAsk[]): MayRunAnswer[] {
  return asks.map((ask) => mayRun(store, seat, ask));
}
