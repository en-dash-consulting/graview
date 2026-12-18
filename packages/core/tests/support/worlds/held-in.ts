import { z } from "zod";
import { createSchema, defineNode, type AnySchema, type Operation, type Policy, type Primitive, type Principal, type Sight } from "../../../src/index.js";
import { rng } from "../unseen-worlds.js";

/*
 * RANDOM WORLDS WHOSE SIGHT IS HELD IN MEMBERSHIPS (Graview HQ
 * feature:f-sights-say-a-control-plane). People belong to teams as a lead
 * or a member, by membership records somebody else writes; a team is
 * shown to its members, a doc to the members of the team it is in (or its
 * leads, or while it is open), a note while its doc is. A history makes,
 * changes, repoints, sets aside and removes memberships, docs and notes;
 * the seat is a person, an account bound to a person's record, or an
 * agent acting for a person. Every surface is held to `heldHere`, an
 * oracle written from the sentences a sight says, never from the module
 * that judges one.
 */

const PERSON = defineNode("person", { fields: z.object({ title: z.string() }), people: true });
const TEAM = defineNode("team", { fields: z.object({ title: z.string() }) });
const MEMBER = defineNode("member", {
  fields: z.object({ title: z.string(), role: z.string().optional() }),
  edges: { team: { to: ["team"], cardinality: "one" }, who: { to: ["person"], cardinality: "one" } },
});
const DOC = defineNode("doc", { fields: z.object({ title: z.string(), status: z.string().optional() }), edges: { inTeam: { to: ["team"], cardinality: "one" } } });
const NOTE = defineNode("note", { fields: z.object({ title: z.string() }), edges: { onDoc: { to: ["doc"], cardinality: "one" } } });
export const HELD_SCHEMA = createSchema([PERSON, TEAM, MEMBER, DOC, NOTE]) as unknown as AnySchema;
export const HELD_KINDS = ["person", "team", "member", "doc", "note"] as const;

/** Each relation a world draws: the kind it is of, and the kind it names. */
const RELATIONS: Readonly<Record<string, { readonly from: string; readonly to: string }>> = {
  team: { from: "member", to: "team" },
  who: { from: "member", to: "person" },
  inTeam: { from: "doc", to: "team" },
  onDoc: { from: "note", to: "doc" },
};

const ROLES = ["r1", "r2"];
const PEOPLE = ["person:p1", "person:p2", "person:p3"];
const ARCHIVED = "$archived";
const SEAT = "$seat";
const UNSET = "\u0000graview:unset";

export interface HeldWorld {
  readonly seed: number;
  readonly sights: readonly Sight[];
  /** The seat a world is read as. */
  readonly viewer: Principal;
  /** The account a world's records count as the seat's own: its id, or the person an agent acts for. */
  readonly account: string;
  readonly ops: readonly Operation[];
  /** The kinds a module the workspace has off keeps (Graview HQ feature:f-sight-sharp-edges-after-0-3-4): seen by no seat, holding no role and lending no sight. */
  readonly off: readonly string[];
}

/** A module a kind for each kind a world may turn off, and the world's off: what a store is opened with. */
export const heldModules = (w: Pick<HeldWorld, "off">) => ({
  modules: Object.fromEntries(["team", "member", "doc"].map((kind) => [kind, { kinds: [kind] }])),
  enabledModules: ["team", "member", "doc"].filter((kind) => !w.off.includes(kind)),
});

/** The policy a world is judged by: everyone may act, and members of a team hold its role. */
export const heldPolicy = (w: Pick<HeldWorld, "sights">): Policy => ({
  grants: [{ roles: "*", mutations: "*" }],
  sees: w.sights,
  memberships: [{ kind: "member", of: "team", person: "who", role: "role" }],
});

export function heldWorld(seed: number): HeldWorld {
  const r = rng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const some = <T>(xs: readonly T[]): T[] => xs.filter(() => r() < 0.5);
  const roles = (): Sight["roles"] =>
    r() < 0.25
      ? "*"
      : (() => {
          const chosen = some(ROLES);
          return chosen.length > 0 ? chosen : [pick(ROLES)];
        })();
  const as = () => (r() < 0.5 ? { as: some(["lead", "member", "guest"]).length > 0 ? some(["lead", "member"]) : ["lead"] } : {});
  const POOL: (() => Omit<Sight, "roles">)[] = [
    () => ({ kinds: ["team"], heldIn: { ...as() } }),
    () => ({ kinds: ["doc"], heldIn: { through: "inTeam", ...as() } }),
    () => ({ kinds: ["doc"], where: { field: "status", is: ["open"] }, heldIn: { through: "inTeam" } }),
    () => ({ kinds: ["member"], heldIn: { through: "team", ...as() } }),
    () => ({ kinds: ["note"], follows: "onDoc" }),
    () => ({ kinds: ["note"], heldIn: { through: "onDoc" } }),
    () => ({ kinds: ["doc"], own: true }),
    () => ({ kinds: [pick(HELD_KINDS)] }),
    () => ({ kinds: ["team", "doc"], heldIn: {} }),
  ];
  const sights: Sight[] = Array.from({ length: 1 + Math.floor(r() * 4) }, () => ({ roles: roles(), ...pick(POOL)() }) as Sight);
  // The seat: a person by their record's id, an account bound to a person's record, or an agent for a person.
  const person = pick(PEOPLE);
  const seatRoles = some(ROLES);
  const shape = r();
  const bound = shape < 0.3;
  const account = bound ? `user:${person.slice("person:".length)}` : person;
  const human: Principal = { kind: "human", id: account, roles: seatRoles };
  const viewer: Principal = shape > 0.8 ? { kind: "agent", id: "agent:helper", onBehalfOf: human } : human;

  const live = new Map<string, Record<string, unknown> & { id: string; kind: string }>();
  const edges: { from: string; kind: string; to: string }[] = [];
  const ops: Operation[] = [];
  let made = 0;
  const op = (primitives: Primitive[], author: string) => {
    const seq = ops.length;
    ops.push({ id: `op${seq + 1}`, seq, batch: `batch:${seq + 1}`, author: { kind: "human", id: author }, intent: `step ${seq}`, mutation: null, primitives, inverse: [], reads: [], writes: [], at: "2026-12-17T12:00:00.000Z" } as Operation);
  };
  // The people first, the seat's own record bound to its account where it is one.
  op(
    PEOPLE.map((id) => {
      const node = { id, kind: "person", title: id, ...(bound && id === person ? { [SEAT]: account } : {}) };
      live.set(id, node);
      return { op: "add-node", node };
    }),
    "system:host",
  );
  const ofKind = (kind: string) => [...live.values()].filter((node) => node.kind === kind);
  const link = (from: string, kind: string): Primitive[] => {
    const to = ofKind(RELATIONS[kind]!.to);
    if (to.length === 0 || r() < 0.08) return [];
    const edge = { from, kind, to: pick(to).id };
    edges.push(edge);
    return [{ op: "add-edge", edge }];
  };
  const steps = 10 + Math.floor(r() * 26);
  for (let i = 0; i < steps; i++) {
    const roll = r();
    const author = r() < 0.4 ? account : pick(["user:other", ...PEOPLE]);
    const prims: Primitive[] = [];
    if (roll < 0.5 || live.size < 6) {
      const kind = pick(["team", "member", "member", "doc", "note"]);
      const id = `${kind}:n${++made}`;
      const node = { id, kind, title: `T${made}`, ...(kind === "member" && r() < 0.9 ? { role: pick(["lead", "member", "guest"]) } : {}), ...(kind === "doc" && r() < 0.8 ? { status: pick(["open", "closed"]) } : {}) };
      prims.push({ op: "add-node", node });
      live.set(id, node);
      for (const [relation, ends] of Object.entries(RELATIONS)) if (ends.from === kind) prims.push(...link(id, relation));
    } else if (roll < 0.72) {
      // A field changed, or a record set aside or brought back.
      const node = pick([...live.values()].filter((one) => one.kind !== "person"));
      if (!node) continue;
      const field = node.kind === "member" ? pick(["role", ARCHIVED, "title"]) : node.kind === "doc" ? pick(["status", ARCHIVED, "title"]) : pick([ARCHIVED, "title"]);
      const value = field === "role" ? pick(["lead", "member", "guest", ""]) : field === "status" ? pick(["open", "closed"]) : field === ARCHIVED ? !(node[ARCHIVED] === true) : `P${i}`;
      prims.push({ op: "patch-node", id: node.id, before: { [field]: node[field] ?? UNSET }, after: { [field]: value } });
      live.set(node.id, { ...node, [field]: value });
    } else if (roll < 0.9) {
      // A relation repointed: what a membership names, or the team a doc is in.
      const from = pick([...live.values()].filter((one) => Object.values(RELATIONS).some((ends) => ends.from === one.kind)));
      if (!from) continue;
      const relation = pick(Object.entries(RELATIONS).filter(([, ends]) => ends.from === from.kind).map(([name]) => name));
      for (const edge of edges.filter((one) => one.from === from.id && one.kind === relation)) {
        prims.push({ op: "remove-edge", edge });
        edges.splice(edges.indexOf(edge), 1);
      }
      prims.push(...link(from.id, relation));
    } else {
      const node = pick([...live.values()].filter((one) => one.kind !== "person"));
      if (!node) continue;
      for (const edge of edges.filter((one) => one.from === node.id || one.to === node.id)) {
        prims.push({ op: "remove-edge", edge });
        edges.splice(edges.indexOf(edge), 1);
      }
      prims.push({ op: "remove-node", node });
      live.delete(node.id);
    }
    if (prims.length > 0) op(prims, author);
  }
  // Drawn apart, so a world draws the same sights and ops it always has: a third of them have a kind off.
  const o = rng(seed * 7919 + 29);
  const off = o() < 0.35 ? [["team", "member", "doc"][Math.floor(o() * 3)]!] : [];
  return { seed, sights, viewer, account, ops, off };
}

/** What a world holds at one step, as the oracle reads it: its records, its links and who made each record. */
export interface HeldState {
  readonly records: ReadonlyMap<string, Record<string, unknown> & { id: string; kind: string }>;
  readonly edges: readonly { readonly from: string; readonly kind: string; readonly to: string }[];
  readonly creatorOf: ReadonlyMap<string, string>;
}

/** Folds one op into a state, as a store would. */
export function foldHeld(state: { records: Map<string, Record<string, unknown> & { id: string; kind: string }>; edges: { from: string; kind: string; to: string }[]; creatorOf: Map<string, string> }, op: Operation): void {
  for (const primitive of op.primitives) {
    if (primitive.op === "add-node") {
      state.records.set(primitive.node.id, { ...(primitive.node as Record<string, unknown> & { id: string; kind: string }) });
      if (!state.creatorOf.has(primitive.node.id)) state.creatorOf.set(primitive.node.id, op.author.id!);
    } else if (primitive.op === "patch-node") {
      const next = { ...state.records.get(primitive.id)! };
      for (const [field, value] of Object.entries(primitive.after as Record<string, unknown>)) {
        if (value === UNSET) delete next[field];
        else next[field] = value;
      }
      state.records.set(primitive.id, next);
    } else if (primitive.op === "remove-node") state.records.delete(primitive.node.id);
    else if (primitive.op === "add-edge") state.edges.push({ from: primitive.edge.from, kind: primitive.edge.kind, to: primitive.edge.to });
    else if (primitive.op === "remove-edge") {
      const at = state.edges.findIndex((edge) => edge.from === primitive.edge.from && edge.kind === primitive.edge.kind && edge.to === primitive.edge.to);
      if (at >= 0) state.edges.splice(at, 1);
    }
  }
}

/*
 * THE RULE, SAID PLAINLY — from the sentences a sight says, never from the
 * module under test. A seat sees a record when some sight that names its
 * role and its kind shows it; a sight shows a record when:
 *
 *   - `own`: the seat's account made it;
 *   - `where`: its status is one of those named;
 *   - `follows`: its relation names at least one record, and every record
 *     it names is there, of another kind, and seen by the seat;
 *   - `heldIn`: the record judged is the record itself, or with `through`
 *     the one record its relation names (none or several: no record); some
 *     member record, not set aside, has a `team` link to it and exactly one
 *     `who` link, to the seat's own person — its account's id, or the
 *     person record bound to that account — and its role is one of `as`
 *     (any role, or none, without `as`);
 *   - and a record of a kind turned off is seen by no sight, holds no role,
 *     and no membership of one holds a role.
 *
 * The seat's roles are its own, or for an agent its person's.
 */
export function heldHere(w: Pick<HeldWorld, "sights" | "viewer" | "account"> & Partial<Pick<HeldWorld, "off">>, state: HeldState): (id: string) => boolean {
  const off = new Set(w.off ?? []);
  const memo = new Map<string, boolean>();
  const asking = new Set<string>();
  const seatRoles = (w.viewer.onBehalfOf ?? w.viewer).roles ?? [];
  const mine = (id: string) => id === w.account || state.records.get(id)?.[SEAT] === w.account;
  const out = (from: string, kind: string) => state.edges.filter((edge) => edge.from === from && edge.kind === kind).map((edge) => edge.to);
  const holds = (sight: Sight, record: { id: string }): boolean => {
    const heldIn = sight.heldIn!;
    let target = record.id;
    if (heldIn.through !== undefined) {
      const named = out(record.id, heldIn.through);
      if (named.length !== 1) return false;
      target = named[0]!;
    }
    // A record of a kind turned off holds no role, nor does a membership of one.
    if (off.has(state.records.get(target)?.kind ?? "")) return false;
    return [...state.records.values()].some((member) => {
      if (member.kind !== "member" || off.has("member") || member[ARCHIVED] === true) return false;
      if (!out(member.id, "team").includes(target)) return false;
      const who = out(member.id, "who");
      if (who.length !== 1 || !mine(who[0]!)) return false;
      const role = typeof member["role"] === "string" ? member["role"] : "";
      return heldIn.as === undefined || heldIn.as.includes(role);
    });
  };
  const shows = (sight: Sight, record: Record<string, unknown> & { id: string; kind: string }): boolean => {
    if (sight.own && state.creatorOf.get(record.id) !== w.account) return false;
    if (sight.where && !(sight.where as unknown as { is: unknown[] }).is.includes(record["status"])) return false;
    if (sight.follows !== undefined) {
      // This world says follows bare; one that names its sights (`seenBy`) is the reached-from world's.
      const named = out(record.id, typeof sight.follows === "string" ? sight.follows : sight.follows.relation);
      if (named.length === 0) return false;
      for (const id of named) {
        const other = state.records.get(id);
        if (!other || other.kind === record.kind || !seen(id)) return false;
      }
    }
    if (sight.heldIn !== undefined && !holds(sight, record)) return false;
    return true;
  };
  const seen = (id: string): boolean => {
    const known = memo.get(id);
    if (known !== undefined) return known;
    const record = state.records.get(id);
    if (!record || asking.has(id) || off.has(record.kind)) return false;
    asking.add(id);
    const answer = w.sights.some((sight) => sight.kinds.includes(record.kind) && (sight.roles === "*" || sight.roles.some((role) => seatRoles.includes(role))) && shows(sight, record));
    asking.delete(id);
    memo.set(id, answer);
    return answer;
  };
  return seen;
}
