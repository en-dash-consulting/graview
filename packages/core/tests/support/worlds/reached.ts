import { z } from "zod";
import { ARCHIVED, createSchema, defineNode, type AnySchema, type Operation, type Policy, type Primitive, type Sight } from "../../../src/index.js";
import { rng } from "../unseen-worlds.js";

/*
 * RANDOM WORLDS WHOSE SIGHT IS READ THROUGH OTHER RECORDS, BY NAME (Graview
 * HQ feature:f-sights-say-a-control-plane). A workspace is seen while it is
 * open, or by everybody while it is public; an app follows its workspace —
 * by any sight, or only by the sights it names — and is reached from a
 * grant that names it, while the grant is seen, by any sight or by the ones
 * it names; a grant is seen while it is live, its maker's own, or reached
 * from an open ticket that opens it. A history makes, changes, links,
 * unlinks, sets aside and removes records, and moves the clock; every
 * surface is held to `reachedHere`, an oracle written from the sentences a
 * sight says, never from the module that judges one.
 */

const WORKSPACE = defineNode("workspace", { fields: z.object({ title: z.string(), open: z.boolean().optional(), public: z.boolean().optional() }) });
const APP = defineNode("app", { fields: z.object({ title: z.string(), workspace: z.string().optional(), status: z.string().optional() }) });
const GRANT = defineNode("grant", {
  fields: z.object({ title: z.string(), expiresAt: z.string().optional(), revokedAt: z.string().optional() }),
  edges: { grantFor: { to: ["app"], cardinality: "many" } },
});
const TICKET = defineNode("ticket", { fields: z.object({ title: z.string(), open: z.boolean().optional() }), edges: { opens: { to: ["grant"], cardinality: "many" } } });
export const REACHED_SCHEMA = createSchema([WORKSPACE, APP, GRANT, TICKET]) as unknown as AnySchema;
export const REACHED_KINDS = ["workspace", "app", "grant", "ticket"] as const;

export const T0 = Date.parse("2026-12-17T12:00:00Z");
const QUARTER = 15 * 60_000;
const ROLES = ["r1", "r2"];
const AUTHORS = ["u1", "u2", "u3"];

export type Step = { readonly t: "op"; readonly op: Operation } | { readonly t: "tick"; readonly at: number } | { readonly t: "wall"; readonly at: number };

export interface ReachedWorld {
  readonly seed: number;
  readonly sights: readonly Sight[];
  readonly viewer: { readonly kind: "human"; readonly id: string; readonly roles: readonly string[] };
  readonly steps: readonly Step[];
  /** The kinds a module the workspace has off keeps (Graview HQ feature:f-sight-sharp-edges-after-0-3-4): seen by no seat, and lending none sight. */
  readonly off: readonly string[];
}

export const reachedPolicy = (w: Pick<ReachedWorld, "sights">): Policy => ({ grants: [{ roles: "*", mutations: "*" }], sees: w.sights });

/** A module a kind for every kind but the one every sight is about, and the world's off: what a store is opened with. */
export const reachedModules = (w: Pick<ReachedWorld, "off">) => ({
  modules: Object.fromEntries(["workspace", "grant", "ticket"].map((kind) => [kind, { kinds: [kind] }])),
  enabledModules: ["workspace", "grant", "ticket"].filter((kind) => !w.off.includes(kind)),
});

/** A record as the world keeps it, its title a word no other record's title holds, so a search for it finds it alone. */
export const titleOf = (n: number) => `Zq${n}x`;

export function reachedWorld(seed: number): ReachedWorld {
  const r = rng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const some = <T>(xs: readonly T[]): T[] => xs.filter(() => r() < 0.5);
  const someOf = <T>(xs: readonly T[]): T[] => {
    const chosen = some(xs);
    return chosen.length > 0 ? chosen : [pick(xs)];
  };
  const roles = (): Sight["roles"] => (r() < 0.25 ? "*" : someOf(ROLES));
  // Names a sight may be read by: some the world has, now and then one it has not.
  const names = (from: readonly string[]) => (r() < 0.1 ? ["no-such-sight"] : someOf(from));
  const POOL: { readonly name?: string; readonly make: () => Omit<Sight, "roles" | "name"> }[] = [
    { name: "ws-open", make: () => ({ kinds: ["workspace"], where: { field: "open", is: [true] } }) },
    { name: "ws-public", make: () => ({ kinds: ["workspace"], where: { field: "public", is: [true] } }) },
    { name: "ws-own", make: () => ({ kinds: ["workspace"], own: true }) },
    { make: () => ({ kinds: ["app"], follows: "workspace" }) },
    { make: () => ({ kinds: ["app"], follows: { relation: "workspace", seenBy: names(["ws-open", "ws-public", "ws-own"]) } }) },
    { make: () => ({ kinds: ["app"], reachedFrom: { kind: "grant", relation: "grantFor", ...(r() < 0.7 ? { seenBy: names(["grant-live", "grant-own", "grant-ticket"]) } : {}) } }) },
    { make: () => ({ kinds: ["app"], reachedFrom: { kind: "grant", relation: "grantFor", seenBy: names(["grant-live", "grant-ticket"]) }, unless: { field: "status", is: ["deleted"] } }) },
    { make: () => ({ kinds: ["app"], follows: { relation: "workspace", seenBy: names(["ws-open", "ws-own"]) }, reachedFrom: { kind: "grant", relation: "grantFor" } }) },
    { name: "grant-live", make: () => ({ kinds: ["grant"], where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: pick(["now", "now+30m"]), ...(r() < 0.5 ? { ifEmpty: true } : {}) }] }) },
    { name: "grant-own", make: () => ({ kinds: ["grant"], own: true }) },
    { name: "grant-ticket", make: () => ({ kinds: ["grant"], reachedFrom: { kind: "ticket", relation: "opens", ...(r() < 0.6 ? { seenBy: ["ticket-open"] } : {}) } }) },
    { name: "ticket-open", make: () => ({ kinds: ["ticket"], where: { field: "open", is: [true] } }) },
    { make: () => ({ kinds: someOf([...REACHED_KINDS]) }) },
  ];
  // Each entry at most once, so a name is a sight's own.
  const chosen = some(POOL.map((_, at) => at));
  const sights: Sight[] = (chosen.length > 0 ? chosen : [pick(POOL.map((_, at) => at))]).map((at) => {
    const entry = POOL[at]!;
    return { roles: roles(), ...(entry.name ? { name: entry.name } : {}), ...entry.make() } as Sight;
  });
  const viewer = { kind: "human" as const, id: pick(AUTHORS), roles: some(ROLES) };

  const at = () => new Date(T0 + (Math.floor(r() * 25) - 8) * QUARTER).toISOString();
  const live = new Map<string, Record<string, unknown> & { id: string; kind: string }>();
  const edges = new Map<string, { id: string; kind: string; from: string; to: string }>();
  const steps: Step[] = [];
  let clock = T0;
  let seq = 0;
  let made = 0;
  const ofKind = (kind: string) => [...live.values()].filter((node) => node.kind === kind);
  const total = 10 + Math.floor(r() * 26);
  for (let i = 0; i < total; i++) {
    const roll = r();
    if (roll < 0.15 && i > 0) {
      // The clock: a quarter hour or a few, sometimes back (by a tick alone); landing on a grant's time exactly often.
      const forward = r() < 0.85;
      const by = (1 + Math.floor(r() * 6)) * QUARTER + (r() < 0.2 ? 1 : 0);
      if (forward && r() < 0.5) {
        clock += by;
        steps.push({ t: "wall", at: clock });
      } else {
        clock += forward ? by : -by;
        steps.push({ t: "tick", at: clock });
      }
      continue;
    }
    const prims: Primitive[] = [];
    const ids = [...live.keys()];
    if (roll < 0.45 || ids.length < 2) {
      const kind = pick(REACHED_KINDS);
      const id = `${kind}:n${++made}`;
      const workspace = ofKind("workspace");
      const fields: Record<string, unknown> =
        kind === "workspace"
          ? { ...(r() < 0.8 ? { open: r() < 0.5 } : {}), ...(r() < 0.6 ? { public: r() < 0.5 } : {}) }
          : kind === "app"
            ? { ...(workspace.length > 0 && r() < 0.85 ? { workspace: pick(workspace).id } : r() < 0.1 ? { workspace: "workspace:ghost" } : {}), ...(r() < 0.3 ? { status: pick(["live", "deleted"]) } : {}) }
            : kind === "grant"
              ? { ...(r() < 0.7 ? { expiresAt: r() < 0.15 ? "" : at() } : {}), ...(r() < 0.3 ? { revokedAt: r() < 0.5 ? "" : at() } : {}) }
              : { ...(r() < 0.8 ? { open: r() < 0.6 } : {}) };
      const node = { id, kind, title: titleOf(made), ...fields };
      prims.push({ op: "add-node", node });
      live.set(id, node);
    } else if (roll < 0.65) {
      // A link made: a grant for an app, a ticket opening a grant.
      const [kind, from, to] = r() < 0.65 ? (["grantFor", "grant", "app"] as const) : (["opens", "ticket", "grant"] as const);
      const froms = ofKind(from);
      const tos = ofKind(to);
      if (froms.length === 0 || tos.length === 0) continue;
      const edge = { id: `edge:e${++made}`, kind, from: pick(froms).id, to: pick(tos).id };
      // One link of a kind between two records.
      if ([...edges.values()].some((one) => one.kind === kind && one.from === edge.from && one.to === edge.to)) continue;
      prims.push({ op: "add-edge", edge });
      edges.set(edge.id, edge);
    } else if (roll < 0.72 && edges.size > 0) {
      const edge = pick([...edges.values()]);
      prims.push({ op: "remove-edge", edge });
      edges.delete(edge.id);
    } else if (roll < 0.92) {
      const node = live.get(pick(ids))!;
      const field =
        node.kind === "workspace" ? pick(["open", "public", "title"]) : node.kind === "app" ? pick(["workspace", "status", "title"]) : node.kind === "grant" ? pick(["expiresAt", "revokedAt", ARCHIVED, "title"]) : pick(["open", "title"]);
      const workspace = ofKind("workspace");
      const value =
        field === "open" || field === "public"
          ? r() < 0.5
          : field === ARCHIVED
            ? !(node[ARCHIVED] === true)
            : field === "expiresAt"
              ? at()
              : field === "revokedAt"
                ? r() < 0.5
                  ? ""
                  : at()
                : field === "status"
                  ? pick(["live", "deleted"])
                  : field === "workspace"
                    ? workspace.length > 0
                      ? pick(workspace).id
                      : ""
                    : `${node["title"]}`;
      if (field === "title") continue;
      prims.push({ op: "patch-node", id: node.id, before: { [field]: node[field] ?? "\u0000graview:unset" }, after: { [field]: value } });
      live.set(node.id, { ...node, [field]: value });
    } else {
      const node = live.get(pick(ids))!;
      // Its links go first, as a store's remove takes them.
      for (const edge of [...edges.values()].filter((one) => one.from === node.id || one.to === node.id)) {
        prims.push({ op: "remove-edge", edge });
        edges.delete(edge.id);
      }
      prims.push({ op: "remove-node", node });
      live.delete(node.id);
    }
    steps.push({
      t: "op",
      op: { id: `op${seq + 1}`, seq, batch: `batch:${seq + 1}`, author: { kind: "human", id: pick(AUTHORS) }, intent: `step ${i}`, mutation: null, primitives: prims, inverse: [], reads: [], writes: [], at: new Date(clock).toISOString() } as Operation,
    });
    seq++;
  }
  // Drawn apart, so a world draws the same sights and steps it always has: a third of them have a kind off.
  const o = rng(seed * 7919 + 13);
  const off = o() < 0.35 ? [["workspace", "grant", "ticket"][Math.floor(o() * 3)]!] : [];
  return { seed, sights, viewer, steps, off };
}

/** The world as it stands after some steps: each record, each link, who made each record. */
export interface Held {
  readonly records: ReadonlyMap<string, Record<string, unknown> & { id: string; kind: string }>;
  readonly links: ReadonlyMap<string, { id: string; kind: string; from: string; to: string }>;
  readonly creatorOf: ReadonlyMap<string, string>;
}

/*
 * THE RULE, SAID PLAINLY — from the sentences a sight says, never from the
 * module under test. A seat sees a record when some sight that names its
 * role and its kind shows it; a sight shows a record when:
 *
 *   - `own`: the seat made it;
 *   - `where`: every test holds, `unless`: no test holds (a test that
 *     cannot be judged keeps the record back either way); `after "now±n"`
 *     against the clock, an empty field as `ifEmpty` says;
 *   - `follows`: the record its field names exists, is of another kind,
 *     and is seen by the seat — by any sight, or, with `seenBy`, by one of
 *     the sights named so (a name no sight has shows nothing); a field
 *     that names nothing names nothing to follow;
 *   - `reachedFrom`: some record of the kind, not set aside, links to this
 *     one by the relation and is seen by the seat — by any sight, or by one
 *     of `seenBy`; a kind reached from itself reaches nothing;
 *   - and a record of a kind turned off is seen by no sight at all.
 */
export function reachedHere(w: Pick<ReachedWorld, "sights" | "viewer"> & Partial<Pick<ReachedWorld, "off">>, held: Held, now: number): (id: string) => boolean {
  const { records, links, creatorOf } = held;
  const memo = new Map<string, boolean>();
  const empty = (value: unknown) => value === undefined || value === null || value === "";
  const ms = (said: string): number => {
    const m = /^now(?:([+-])(\d+)(m|h|d))?$/.exec(said)!;
    return m[1] ? (m[1] === "-" ? -1 : 1) * Number(m[2]) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[m[3] as "m" | "h" | "d"] : 0;
  };
  const test = (t: Record<string, unknown>, record: Record<string, unknown>): boolean | undefined => {
    const value = record[t["field"] as string];
    if ("is" in t) return (t["is"] as unknown[]).includes(value);
    if ("empty" in t) return empty(value) === t["empty"];
    if (empty(value)) return t["ifEmpty"] === true;
    const instant = Date.parse(String(value));
    if (Number.isNaN(instant)) return undefined;
    return "after" in t ? instant > now + ms(t["after"] as string) : instant < now + ms(t["before"] as string);
  };
  const list = (tests: unknown): Record<string, unknown>[] => (tests === undefined ? [] : Array.isArray(tests) ? tests : [tests as Record<string, unknown>]);
  const forViewer = (sight: Sight, kind: string) => sight.kinds.includes(kind) && (sight.roles === "*" || sight.roles.some((role) => w.viewer.roles.includes(role)));
  const shows = (sight: Sight, record: Record<string, unknown> & { id: string; kind: string }): boolean => {
    if (sight.own && creatorOf.get(record.id) !== w.viewer.id) return false;
    for (const t of list(sight.where)) if (test(t, record) !== true) return false;
    for (const t of list(sight.unless)) if (test(t, record) !== false) return false;
    if (sight.follows !== undefined) {
      const relation = typeof sight.follows === "string" ? sight.follows : sight.follows.relation;
      const by = typeof sight.follows === "string" ? undefined : sight.follows.seenBy;
      const named = record[relation];
      if (typeof named === "string" && named !== "") {
        const other = records.get(named);
        if (!other || other.kind === record.kind || !seenAs(named, by)) return false;
      }
    }
    if (sight.reachedFrom !== undefined) {
      const { kind, relation, seenBy } = sight.reachedFrom;
      if (kind === record.kind) return false;
      const reaching = [...links.values()].filter((link) => link.kind === relation && link.to === record.id).map((link) => records.get(link.from)).filter((one) => one !== undefined && one.kind === kind && one[ARCHIVED] !== true);
      if (!reaching.some((one) => seenAs(one!.id, seenBy))) return false;
    }
    return true;
  };
  const seenAs = (id: string, by: readonly string[] | undefined): boolean => {
    const key = `${id}\u0000${by?.join(",") ?? "*"}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const record = records.get(id);
    // The kinds read one another in one direction only (app ← workspace, grant; grant ← ticket), so nothing here asks of itself.
    // A kind turned off is seen by nobody, here or read through from another record.
    const answer = record !== undefined && !(w.off ?? []).includes(record.kind) && w.sights.some((sight) => forViewer(sight, record.kind) && (by === undefined || (sight.name !== undefined && by.includes(sight.name))) && shows(sight, record));
    memo.set(key, answer);
    return answer;
  };
  return (id) => seenAs(id, undefined);
}
