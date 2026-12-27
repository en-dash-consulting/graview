import { heldBehindOf } from "./ops/held-behind.js";
import { PERSON_SEAT } from "./graph/archived.js";
import { isUnset } from "./graph/primitives.js";
import { CREATED_BY, UPDATED_BY } from "./graph/touched.js";
import type { Operation } from "./ops/types.js";
import type { Judged } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import { seatsKept, takesBindingBack } from "./binding-served.js";
import { presentOf, seatOf } from "./seat-of.js";

/*
 * WHO MADE AND TOUCHED A RECORD, AS A READER IS TOLD THEM: the person a
 * seat is bound to, as the log says, kept apart from the seat's judging
 * (`seen.ts`) so a page that only says it carries none of that.
 */

/** An author whose record this reader may not see: somebody, as `WITHHELD_AUTHOR` is for a withheld op — never no id, which a page reads as the reader. */
export const SOMEONE = { id: "someone", name: "Someone" } as const;

/** Each seat the log ever bound to a person, and the last record it was bound to — kept though that record is removed since. */
const EVER_BOUND = new WeakMap<object, { horizon: number; length: number; readonly bound: Map<string, string> }>();

/**
 * WHOM A SEAT WAS BOUND TO, AS THE LOG SAYS (Roadmap
 * f-invite-binds-existing-person): every binding the log holds, followed
 * through an unbinding, but not through the record's removal or a second
 * record bound to the same seat — so what an author did is never said as
 * the account again once it was said as a record. Read once a growth.
 */
export function everBound(store: Judged): ReadonlyMap<string, string> {
  const own = boundInLog(store);
  // A moment of the past: what the present's log bound too, so nothing it says as a record is said as the account at an earlier seq.
  const present = presentOf(seatOf(store as never)?.store ?? store) as Judged | undefined;
  if (!present) return own;
  const now = boundInLog(present);
  if (now.size === 0) return own;
  const lengths = `${logLength(store)}:${logLength(present)}`;
  const held = PAST_BOUND.get(store);
  if (held && held.lengths === lengths) return held.bound;
  const bound = new Map([...now, ...own]);
  PAST_BOUND.set(store, { lengths, bound });
  return bound;
}

/** A past's bindings read with the present's, kept while neither log grew. */
const PAST_BOUND = new WeakMap<object, { readonly lengths: string; readonly bound: ReadonlyMap<string, string> }>();

const logLength = (store: Judged): number => {
  const log = store.log as { readonly length?: number; all(): readonly Operation[] };
  return log.length ?? log.all().length;
};

/** Each seat this store's own log bound to a person, as `everBound` reads it. */
function boundInLog(store: Judged): ReadonlyMap<string, string> {
  const log = store.log as { readonly horizon?: number; readonly length?: number; all(): readonly Operation[] };
  const horizon = log.horizon ?? 0;
  const length = log.length ?? log.all().length;
  let held = EVER_BOUND.get(log);
  if (held && held.horizon === horizon && held.length === length) return held.bound;
  // A compaction moves the horizon past ops already read: what they bound is kept, though the record is gone.
  if (held && held.length <= length && held.length >= horizon) held.horizon = horizon;
  else {
    held = { horizon, length: horizon, bound: new Map() };
    EVER_BOUND.set(log, held);
    // Behind a horizon, what the checkpoint kept of whom each seat was bound to, ended bindings too, and the graph's own bindings, stand for what the archive said.
    const kept = (store.log as { horizonEpoch?(): { readonly bound?: Readonly<Record<string, string>> } | undefined }).horizonEpoch?.()?.bound;
    for (const [seat, person] of Object.entries(kept ?? {})) held.bound.set(seat, person);
    for (const node of (store.graph as { allNodes?(): readonly { readonly id: string }[] }).allNodes?.() ?? []) {
      const seat = (node as Record<string, unknown>)[PERSON_SEAT];
      if (typeof seat === "string") held.bound.set(seat, node.id);
    }
  }
  const ops = log.all();
  const opOf = (id: string) => (log as { get?(id: string): Operation | undefined }).get?.(id);
  // Past any ops the log holds behind its horizon (`heldBehindOf`), which bind nobody.
  for (let at = held.length - horizon + heldBehindOf(log); at < ops.length; at++) {
    for (const primitive of ops[at]!.primitives) {
      if (primitive.op === "add-node") {
        const seat = (primitive.node as Record<string, unknown>)[PERSON_SEAT];
        if (typeof seat === "string") held.bound.set(seat, primitive.node.id);
      } else if (primitive.op === "patch-node" && Object.hasOwn(primitive.after, PERSON_SEAT)) {
        const seat = (primitive.after as Record<string, unknown>)[PERSON_SEAT];
        const was = (primitive.before as Record<string, unknown>)[PERSON_SEAT];
        if (typeof seat === "string" && !isUnset(seat)) held.bound.set(seat, primitive.id);
        // A binding taken back makes the seat nobody's again; one ended keeps what its seat did said as the person (Roadmap f-unbind-person).
        else if (typeof was === "string" && held.bound.get(was) === primitive.id && takesBindingBack(ops[at]!, opOf)) held.bound.delete(was);
      }
    }
  }
  held.length = length;
  return held.bound;
}

/** Whether the log ever bound a seat to a person: what a seat is served is judged from then on. */
export const anyBound = (store: Judged): boolean => store.graph.hasPersonSeats?.() === true || ((store.schema as { readonly definitions?: readonly { readonly people?: boolean }[] } | undefined)?.definitions ?? []).some((one) => one.people === true) && everBound(store).size > 0;

/**
 * WHO MADE OR TOUCHED A RECORD, AS WHAT LEAVES FOR A MODEL SAYS IT: the
 * person a seat is bound to for every reader, the host's own included,
 * since no account is said to a model (`touchesRebound`).
 */
export function touchesSaid(store: Judged): <N extends object>(node: N) => N {
  const rebound = touchesRebound(store, { kind: "system" }, store, () => false);
  // A seat bound to no person is nobody a model is told of: "someone", as an author nothing names is.
  const named = (value: unknown) => typeof value !== "string" || value === SOMEONE.id || (store.graph as { has?(id: string): boolean }).has?.(value) === true || ["human", "agent", "rule", "system", "visitor"].includes(value);
  return (node) => {
    const out = rebound(node) as Record<string, unknown>;
    const nobody = [CREATED_BY, UPDATED_BY].filter((field) => Object.hasOwn(out, field) && !named(out[field]));
    return (nobody.length > 0 ? { ...out, ...Object.fromEntries(nobody.map((field) => [field, SOMEONE.id])) } : out) as typeof node;
  };
}

/**
 * WHO MADE OR TOUCHED A RECORD, AS ONE READER IS TOLD THEM (Roadmap
 * f-invite-binds-existing-person): a seat bound to a person is that
 * person's record; an account's profile where the account is somebody's
 * record, or an account one of whose profiles is, is nobody it may be told
 * of, as an op's author is (`namedAuthors`); the reader's own seat is its
 * own. Read with the bindings `bindings` knows, the store's by default.
 */
export function touchesRebound(store: Judged, principal: Principal, bindings: Judged = store, keepsSeat: (seat: string) => boolean = seatsKept(principal)): <N extends object>(node: N) => N {
  const rebind = (seat: string): string | undefined => {
    if (keepsSeat(seat) || !anyBound(bindings)) return undefined;
    const bound = everBound(bindings);
    const person = bound.get(seat);
    if (person !== undefined) return person;
    const [account, profile] = seat.split("~");
    const nobody = profile !== undefined ? bound.has(account!) : [...bound.keys()].some((one) => one.startsWith(`${seat}~`));
    return nobody ? SOMEONE.id : undefined;
  };
  // The same record said the same way is the same object while nobody is bound or unbound, so a view read twice is equal by identity.
  const said = new WeakMap<object, { readonly at: unknown; readonly node: unknown }>();
  return (node) => {
    const at = (bindings as { readonly version?: unknown }).version ?? (bindings.log as { readonly length?: number }).length;
    const held = said.get(node);
    if (held && held.at === at) return held.node as typeof node;
    const record = node as Record<string, unknown>;
    const rebound = [CREATED_BY, UPDATED_BY].flatMap((field) => {
      const person = typeof record[field] === "string" ? rebind(record[field] as string) : undefined;
      return person === undefined || person === record[field] ? [] : [[field, person] as const];
    });
    const out = rebound.length > 0 ? { ...node, ...Object.fromEntries(rebound) } : node;
    said.set(node, { at, node: out });
    return out;
  };
}

/**
 * WHO MADE OR TOUCHED A RECORD, WHERE A VALUE WORKED OUT FROM IT SAYS IT:
 * a computed value that reads a record's maker (`createdBy`, a related
 * record's `updatedBy`) is said as `touchesSaid` says the field itself — a
 * person's record, or a word. Everything else a value holds is as it was.
 */
export function valuesSaid(store: Judged): <V>(values: V) => V {
  const touches = touchesSaid(store);
  const said = new Map<string, string>();
  for (const node of (store.graph as { allNodes?(): readonly Record<string, unknown>[] }).allNodes?.() ?? []) {
    const out = touches(node) as Record<string, unknown>;
    for (const field of [CREATED_BY, UPDATED_BY]) {
      const raw = node[field];
      if (typeof raw === "string" && out[field] !== raw && typeof out[field] === "string") said.set(raw, out[field] as string);
    }
  }
  const one = (value: unknown): unknown => (typeof value === "string" ? (said.get(value) ?? value) : Array.isArray(value) ? value.map(one) : value);
  return <V>(values: V): V => {
    if (said.size === 0 || values === null || typeof values !== "object") return values;
    return Object.fromEntries(Object.entries(values as Record<string, unknown>).map(([key, value]) => [key, one(value)])) as V;
  };
}
