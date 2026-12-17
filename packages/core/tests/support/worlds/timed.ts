import { z } from "zod";
import { createSchema, defineNode, type AnySchema, type Operation, type Policy, type Primitive, type Sight } from "../../../src/index.js";
import { rng } from "../unseen-worlds.js";

/*
 * RANDOM WORLDS WHOSE SIGHT MOVES WITH THE CLOCK AND WITH OTHER RECORDS
 * (Graview HQ feature:f-sights-say-a-control-plane). A room is shown while
 * it is open or until it closes; a thread follows its room and a note its
 * thread, two hops; a grant is shown until it runs out or is revoked, or
 * from the day it starts. A history writes, points, removes and moves the
 * clock — sometimes by a tick, sometimes only by the wall clock running
 * on — and every surface is held to `seenHere`, an oracle written from the
 * sentences a sight says, never from the module that judges one.
 */

const ROOM = defineNode("room", { fields: z.object({ title: z.string(), open: z.boolean().optional(), closesAt: z.string().optional() }) });
const THREAD = defineNode("thread", { fields: z.object({ title: z.string(), room: z.string().optional() }) });
const NOTE = defineNode("note", { fields: z.object({ title: z.string(), thread: z.string().optional() }) });
const GRANT = defineNode("grant", { fields: z.object({ title: z.string(), expiresAt: z.string().optional(), revokedAt: z.string().optional(), startsOn: z.string().optional() }) });
export const TIMED_SCHEMA = createSchema([ROOM, THREAD, NOTE, GRANT]) as unknown as AnySchema;
export const TIMED_KINDS = ["room", "thread", "note", "grant"] as const;

/** Noon on the day this was written: every time in a world is a quarter hour from it, so a clock lands on a record's time exactly, often. */
export const T0 = Date.parse("2026-12-16T12:00:00Z");
const QUARTER = 15 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

const ROLES = ["r1", "r2"];
const AUTHORS = ["u1", "u2", "u3"];

/** A step of a world's history: ops that land, or the clock moved. */
export type Step =
  | { readonly t: "op"; readonly op: Operation }
  | { readonly t: "tick"; readonly at: number }
  /** The wall clock runs on, and nobody ticks: a store must judge on it as it is read. Never backward. */
  | { readonly t: "wall"; readonly at: number };

export interface TimedWorld {
  readonly seed: number;
  readonly sights: readonly Sight[];
  readonly viewer: { readonly kind: "human"; readonly id: string; readonly roles: readonly string[] };
  readonly steps: readonly Step[];
}

/** The policy a world is judged by: everyone may act. */
export const timedPolicy = (w: Pick<TimedWorld, "sights">): Policy => ({ grants: [{ roles: "*", mutations: "*" }], sees: w.sights });

export function timedWorld(seed: number): TimedWorld {
  const r = rng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const some = <T>(xs: readonly T[]): T[] => xs.filter(() => r() < 0.5);
  const roles = (): Sight["roles"] => (r() < 0.25 ? "*" : (() => {
    const chosen = some(ROLES);
    return chosen.length > 0 ? chosen : [pick(ROLES)];
  })());
  const ifEmpty = () => (r() < 0.5 ? { ifEmpty: true } : {});
  const POOL: (() => Omit<Sight, "roles">)[] = [
    () => ({ kinds: ["room"], where: { field: "open", is: [true] } }),
    () => ({ kinds: ["room"], where: { field: "closesAt", after: pick(["now", "now+30m", "now-1h"]), ...ifEmpty() } }),
    () => ({ kinds: ["room"], unless: { field: "closesAt", before: pick(["now", "now-1h"]), ...ifEmpty() } }),
    () => ({ kinds: ["room"], where: [{ field: "open", is: [true] }, { field: "closesAt", after: "now", ...ifEmpty() }] }),
    () => ({ kinds: ["thread"], follows: "room" }),
    () => ({ kinds: ["note"], follows: "thread" }),
    () => ({ kinds: ["thread", "note"], follows: pick(["room", "thread"]) }),
    () => ({ kinds: ["grant"], where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: pick(["now", "now+30m", "now-2h"]), ...ifEmpty() }] }),
    () => ({ kinds: ["grant"], unless: [{ field: "expiresAt", before: "now" }, { field: "revokedAt", empty: false }] }),
    () => ({ kinds: ["grant"], where: { field: "startsOn", before: pick(["today", "today+1d", "today-1d"]), ...ifEmpty() } }),
    () => ({ kinds: ["grant"], where: { field: "startsOn", after: "today" } }),
    () => ({ kinds: some([...TIMED_KINDS]).length > 0 ? some([...TIMED_KINDS]) : [pick(TIMED_KINDS)] }),
    () => ({ kinds: [pick(TIMED_KINDS)], own: true }),
  ];
  const sights: Sight[] = Array.from({ length: 1 + Math.floor(r() * 4) }, () => {
    const made = pick(POOL)();
    return { roles: roles(), ...made, kinds: made.kinds.length > 0 ? made.kinds : ["room"] } as Sight;
  });
  const viewer = { kind: "human" as const, id: pick(AUTHORS), roles: some(ROLES) };

  const at = () => new Date(T0 + (Math.floor(r() * 25) - 8) * QUARTER).toISOString();
  const day = () => new Date(T0 + (Math.floor(r() * 7) - 3) * DAY_MS).toISOString().slice(0, 10);
  const timeOrNot = () => (r() < 0.2 ? "" : r() < 0.05 ? "soon" : at());
  const live = new Map<string, Record<string, unknown> & { id: string; kind: string }>();
  const steps: Step[] = [];
  let clock = T0;
  let seq = 0;
  let made = 0;
  const ofKind = (kind: string) => [...live.values()].filter((node) => node.kind === kind);
  const anyOf = (kind: string) => {
    const there = ofKind(kind);
    return there.length > 0 && r() < 0.9 ? pick(there).id : r() < 0.5 ? `${kind}:ghost` : undefined;
  };
  const steps_ = 8 + Math.floor(r() * 24);
  for (let i = 0; i < steps_; i++) {
    const roll = r();
    if (roll < 0.22 && i > 0) {
      // The clock: a quarter hour or a few, a day, sometimes back (by a tick alone); landing on a record's time exactly often.
      const forward = r() < 0.85;
      const by = (r() < 0.15 ? DAY_MS : (1 + Math.floor(r() * 6)) * QUARTER) + (r() < 0.2 ? 1 : 0);
      if (forward && r() < 0.5) {
        clock += by;
        steps.push({ t: "wall", at: clock });
      } else {
        clock += forward ? by : -by;
        steps.push({ t: "tick", at: clock });
      }
      continue;
    }
    const author = pick(AUTHORS);
    const prims: Primitive[] = [];
    const kinds = [...live.keys()];
    if (roll < 0.55 || kinds.length < 2) {
      const kind = pick(TIMED_KINDS);
      const id = `${kind}:n${++made}`;
      const fields: Record<string, unknown> =
        kind === "room"
          ? { ...(r() < 0.8 ? { open: r() < 0.6 } : {}), ...(r() < 0.7 ? { closesAt: timeOrNot() } : {}) }
          : kind === "thread"
            ? (() => { const room = anyOf("room"); return room ? { room } : {}; })()
            : kind === "note"
              ? (() => { const thread = anyOf("thread"); return thread ? { thread } : {}; })()
              : { ...(r() < 0.7 ? { expiresAt: timeOrNot() } : {}), ...(r() < 0.3 ? { revokedAt: r() < 0.5 ? "" : at() } : {}), ...(r() < 0.5 ? { startsOn: r() < 0.1 ? "" : day() } : {}) };
      const node = { id, kind, title: `T${made}`, ...fields };
      prims.push({ op: "add-node", node });
      live.set(id, node);
    } else if (roll < 0.85) {
      const node = live.get(pick(kinds))!;
      const field =
        node.kind === "room" ? pick(["open", "closesAt", "title"]) : node.kind === "thread" ? pick(["room", "title"]) : node.kind === "note" ? pick(["thread", "title"]) : pick(["expiresAt", "revokedAt", "startsOn", "title"]);
      const value =
        field === "open" ? r() < 0.5 : field === "closesAt" || field === "expiresAt" ? timeOrNot() : field === "revokedAt" ? (r() < 0.5 ? "" : at()) : field === "startsOn" ? day() : field === "room" ? (anyOf("room") ?? "") : field === "thread" ? (anyOf("thread") ?? "") : `P${i}`;
      prims.push({ op: "patch-node", id: node.id, before: { [field]: node[field] ?? "\u0000graview:unset" }, after: { [field]: value } });
      live.set(node.id, { ...node, [field]: value });
    } else {
      const node = live.get(pick(kinds))!;
      prims.push({ op: "remove-node", node });
      live.delete(node.id);
    }
    steps.push({
      t: "op",
      op: { id: `op${seq + 1}`, seq, batch: `batch:${seq + 1}`, author: { kind: "human", id: author }, intent: `step ${i}`, mutation: null, primitives: prims, inverse: [], reads: [], writes: [], at: new Date(clock).toISOString() } as Operation,
    });
    seq++;
  }
  return { seed, sights, viewer, steps };
}

/*
 * THE RULE, SAID PLAINLY — from the sentences a sight says, never from the
 * module under test. A seat sees a record when some sight that names its
 * role and its kind shows it; a sight shows a record when:
 *
 *   - `own`: the seat made it;
 *   - `where`: every test holds, `unless`: no test holds — and a test that
 *     cannot be judged (a time that is no time) keeps the record back,
 *     either way;
 *   - `is`: the field holds one of the values; `empty`: it holds nothing,
 *     null or "" as the test says;
 *   - `after`/`before` "now±n": the field's instant is later/earlier than
 *     the clock moved by n; "today±n": its day is later/earlier than the
 *     clock's day (UTC) moved by n days; an empty field holds as `ifEmpty`
 *     says;
 *   - `follows`: the record its field names exists, is of another kind and
 *     is seen by the seat, by any sight; a field that names nothing names
 *     nothing to follow.
 */
export function seenHere(
  w: Pick<TimedWorld, "sights" | "viewer">,
  records: ReadonlyMap<string, Record<string, unknown> & { id: string; kind: string }>,
  creatorOf: ReadonlyMap<string, string>,
  now: number,
): (id: string) => boolean {
  const memo = new Map<string, boolean>();
  const asking = new Set<string>();
  const empty = (value: unknown) => value === undefined || value === null || value === "";
  const ms = (said: string): number | undefined => {
    const m = /^now(?:([+-])(\d+)(m|h|d))?$/.exec(said);
    if (!m) return undefined;
    if (!m[1]) return 0;
    return (m[1] === "-" ? -1 : 1) * Number(m[2]) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[m[3] as "m" | "h" | "d"];
  };
  const days = (said: string): number | undefined => {
    const m = /^today(?:([+-])(\d+)d)?$/.exec(said);
    if (!m) return undefined;
    return m[1] ? (m[1] === "-" ? -1 : 1) * Number(m[2]) : 0;
  };
  const utcDay = (instant: number) => new Date(instant).toISOString().slice(0, 10);
  const shift = (day: string, n: number) => utcDay(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000);
  /** true, false, or undefined: cannot be judged. */
  const test = (t: Record<string, unknown>, record: Record<string, unknown>): boolean | undefined => {
    const value = record[t["field"] as string];
    if ("is" in t) return (t["is"] as unknown[]).includes(value);
    if ("empty" in t) return empty(value) === t["empty"];
    const said = (t["after"] ?? t["before"]) as string;
    const later = "after" in t;
    if (empty(value)) return t["ifEmpty"] === true;
    const shiftMs = ms(said);
    if (shiftMs !== undefined) {
      const instant = Date.parse(String(value));
      if (Number.isNaN(instant)) return undefined;
      return later ? instant > now + shiftMs : instant < now + shiftMs;
    }
    const n = days(said)!;
    const text = String(value);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : Number.isNaN(Date.parse(text)) ? undefined : utcDay(Date.parse(text));
    if (day === undefined) return undefined;
    const mark = shift(utcDay(now), n);
    return later ? day > mark : day < mark;
  };
  const list = (tests: unknown): Record<string, unknown>[] => (tests === undefined ? [] : Array.isArray(tests) ? tests : [tests as Record<string, unknown>]);
  const shows = (sight: Sight, record: Record<string, unknown> & { id: string; kind: string }): boolean => {
    if (sight.own && creatorOf.get(record.id) !== w.viewer.id) return false;
    for (const t of list(sight.where)) if (test(t, record) !== true) return false;
    for (const t of list(sight.unless)) if (test(t, record) !== false) return false;
    if (sight.follows !== undefined) {
      const named = record[sight.follows as string];
      if (typeof named === "string" && named !== "") {
        const other = records.get(named);
        if (!other || other.kind === record.kind || !seen(named)) return false;
      }
    }
    return true;
  };
  const seen = (id: string): boolean => {
    const known = memo.get(id);
    if (known !== undefined) return known;
    const record = records.get(id);
    if (!record || asking.has(id)) return false;
    asking.add(id);
    const answer = w.sights.some((sight) => sight.kinds.includes(record.kind) && (sight.roles === "*" || sight.roles.some((role) => w.viewer.roles.includes(role))) && shows(sight, record));
    asking.delete(id);
    memo.set(id, answer);
    return answer;
  };
  return seen;
}
