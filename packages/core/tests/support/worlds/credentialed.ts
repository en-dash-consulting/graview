import { z } from "zod";
import { ARCHIVED, createSchema, defineNode, type AnySchema, type Operation, type Policy, type Primitive, type Principal, type Sight } from "../../../src/index.js";
import { rng } from "../unseen-worlds.js";

/*
 * RANDOM WORLDS WHERE TWO CHATS OF ONE PERSON EACH COME IN ON A GRANT
 * (Graview HQ feature:f-principal-names-its-grant). An app is reached from
 * a grant that names it — the chat's own alone, or any grant — while the
 * grant is seen; every app is seen by a chat holding `chat-all` while its
 * own grant is seen; a grant is seen while it is live, its own, or any of
 * the person's. A history makes, revokes, runs out, sets aside, relinks and
 * removes grants and apps, and moves the clock; every surface each chat is
 * served is held to `credentialedHere`, an oracle written from the
 * sentences a sight says, never from the module that judges one.
 */

const ACCOUNT = defineNode("account", { fields: z.object({ title: z.string() }), people: true });
const APP = defineNode("app", { fields: z.object({ title: z.string(), status: z.string().optional() }) });
const GRANT = defineNode("agent-grant", {
  fields: z.object({ title: z.string(), endsAt: z.string().optional(), revokedAt: z.string().optional() }),
  edges: { namedApps: { to: ["app"], cardinality: "many" } },
});
export const CREDENTIALED_SCHEMA = createSchema([ACCOUNT, APP, GRANT]) as unknown as AnySchema;
export const CREDENTIALED_KINDS = ["account", "app", "agent-grant"] as const;

export const T0 = Date.parse("2026-12-18T12:00:00Z");
const QUARTER = 15 * 60_000;
const PERSON = "account:p";

export type Step = { readonly t: "op"; readonly op: Operation } | { readonly t: "tick"; readonly at: number } | { readonly t: "wall"; readonly at: number };

export interface CredentialedWorld {
  readonly seed: number;
  readonly sights: readonly Sight[];
  /** Whether the policy holds the grant as a credential: without it no credential counts. */
  readonly credentials: boolean;
  /** Two chats of one person, each on a credential of its own (now and then one that names no grant, or none). */
  readonly viewers: readonly [Principal, Principal];
  readonly steps: readonly Step[];
}

export const credentialedPolicy = (w: Pick<CredentialedWorld, "sights" | "credentials">): Policy => ({ grants: [{ roles: "*", mutations: "*" }], ...(w.credentials ? { credentials: ["agent-grant"] } : {}), sees: w.sights });

export const titleOf = (n: number) => `Zc${n}q`;

export function credentialedWorld(seed: number): CredentialedWorld {
  const r = rng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const some = <T>(xs: readonly T[]): T[] => xs.filter(() => r() < 0.5);
  const live = (): Pick<Sight, "where"> => ({ where: [{ field: "revokedAt", empty: true }, { field: "endsAt", after: pick(["now", "now+30m"]), ...(r() < 0.6 ? { ifEmpty: true } : {}) }] });
  const names = (from: readonly string[]) => (r() < 0.08 ? ["no-such-sight"] : some(from).length > 0 ? some(from) : [pick(from)]);
  const POOL: (() => Sight)[] = [
    () => ({ name: "own-live", roles: ["chat"], kinds: ["agent-grant"], credential: true, ...live() }),
    () => ({ name: "own-any", roles: ["chat"], kinds: ["agent-grant"], credential: true }),
    () => ({ name: "every-live", roles: ["chat"], kinds: ["agent-grant"], ...live() }),
    () => ({ roles: ["chat"], kinds: ["app"], reachedFrom: { kind: "agent-grant", relation: "namedApps", ...(r() < 0.7 ? { seenBy: names(["own-live", "own-any", "every-live"]) } : {}), ...(r() < 0.8 ? { credential: true as const } : {}) } }),
    () => ({ roles: ["chat"], kinds: ["app"], reachedFrom: { kind: "agent-grant", relation: "namedApps", credential: true }, unless: { field: "status", is: ["deleted"] } }),
    () => ({ roles: ["chat-all"], kinds: ["app"], whileCredential: { kind: "agent-grant", ...(r() < 0.75 ? { seenBy: names(["own-live", "own-any", "every-live"]) } : {}) } }),
    () => ({ roles: ["chat-all"], kinds: ["app"], whileCredential: { kind: r() < 0.9 ? "agent-grant" : "app", seenBy: ["own-live"] }, unless: { field: "status", is: ["deleted"] } }),
    () => ({ roles: ["chat-all"], kinds: ["agent-grant"], credential: true }),
  ];
  const chosen = some(POOL.map((_, at) => at));
  const sights = (chosen.length > 0 ? chosen : [pick(POOL.map((_, at) => at))]).map((at) => POOL[at]!());
  const roles = (): string[] => {
    const held = some(["chat", "chat-all"]);
    return held.length > 0 ? held : ["chat"];
  };
  const credentialOf = (own: string): { credential?: string } => {
    const roll = r();
    return roll < 0.08 ? {} : roll < 0.14 ? { credential: "app:n1" } : { credential: own };
  };
  const viewers: [Principal, Principal] = [
    { kind: "agent", id: PERSON, roles: roles(), ...credentialOf("agent-grant:g1") },
    { kind: "agent", id: PERSON, roles: roles(), ...credentialOf(r() < 0.1 ? "agent-grant:g1" : "agent-grant:g2") },
  ];
  const at = () => new Date(T0 + (Math.floor(r() * 25) - 8) * QUARTER).toISOString();
  const held = new Map<string, Record<string, unknown> & { id: string; kind: string }>();
  const edges = new Map<string, { id: string; kind: string; from: string; to: string }>();
  const steps: Step[] = [];
  let clock = T0;
  let seq = 0;
  let made = 0;
  const ofKind = (kind: string) => [...held.values()].filter((node) => node.kind === kind);
  // The grants the chats come in on are among the first made, more often than not.
  const grantIds = ["agent-grant:g1", "agent-grant:g2", "agent-grant:g3"];
  const total = 12 + Math.floor(r() * 26);
  for (let i = 0; i < total; i++) {
    const roll = r();
    if (roll < 0.14 && i > 0) {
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
    const ids = [...held.keys()];
    if (roll < 0.45 || ids.length < 2) {
      const free = grantIds.filter((id) => !held.has(id));
      const kind = r() < 0.5 ? "app" : "agent-grant";
      const id = kind === "agent-grant" && free.length > 0 && r() < 0.8 ? free[0]! : `${kind}:n${++made}`;
      const fields: Record<string, unknown> =
        kind === "app" ? { ...(r() < 0.3 ? { status: pick(["live", "deleted"]) } : {}) } : { ...(r() < 0.6 ? { endsAt: r() < 0.15 ? "" : at() } : {}), ...(r() < 0.25 ? { revokedAt: r() < 0.5 ? "" : at() } : {}) };
      const node = { id, kind, title: titleOf(++made), ...fields };
      prims.push({ op: "add-node", node });
      held.set(id, node);
    } else if (roll < 0.68) {
      const froms = ofKind("agent-grant");
      const tos = ofKind("app");
      if (froms.length === 0 || tos.length === 0) continue;
      const edge = { id: `edge:e${++made}`, kind: "namedApps", from: pick(froms).id, to: pick(tos).id };
      if ([...edges.values()].some((one) => one.from === edge.from && one.to === edge.to)) continue;
      prims.push({ op: "add-edge", edge });
      edges.set(edge.id, edge);
    } else if (roll < 0.74 && edges.size > 0) {
      const edge = pick([...edges.values()]);
      prims.push({ op: "remove-edge", edge });
      edges.delete(edge.id);
    } else if (roll < 0.93) {
      const node = held.get(pick(ids))!;
      const field = node.kind === "app" ? pick(["status", ARCHIVED]) : pick(["endsAt", "revokedAt", "revokedAt", ARCHIVED]);
      const value = field === ARCHIVED ? !(node[ARCHIVED] === true) : field === "endsAt" ? at() : field === "revokedAt" ? (r() < 0.4 ? "" : at()) : pick(["live", "deleted"]);
      prims.push({ op: "patch-node", id: node.id, before: { [field]: node[field] ?? "\u0000graview:unset" }, after: { [field]: value } });
      held.set(node.id, { ...node, [field]: value });
    } else {
      const node = held.get(pick(ids))!;
      for (const edge of [...edges.values()].filter((one) => one.from === node.id || one.to === node.id)) {
        prims.push({ op: "remove-edge", edge });
        edges.delete(edge.id);
      }
      prims.push({ op: "remove-node", node });
      held.delete(node.id);
    }
    steps.push({
      t: "op",
      op: { id: `op${seq + 1}`, seq, batch: `batch:${seq + 1}`, author: { kind: "human", id: PERSON }, intent: `step ${i}`, mutation: null, primitives: prims, inverse: [], reads: [], writes: [], at: new Date(clock).toISOString() } as Operation,
    });
    seq++;
  }
  return { seed, sights, credentials: r() < 0.92, viewers, steps };
}

export interface Held {
  readonly records: ReadonlyMap<string, Record<string, unknown> & { id: string; kind: string }>;
  readonly links: ReadonlyMap<string, { id: string; kind: string; from: string; to: string }>;
}

/*
 * THE RULE, SAID PLAINLY. A seat sees a record when some sight naming one
 * of its roles and the record's kind shows it; a sight shows a record when
 * every condition it says holds:
 *
 *   - `where` / `unless`: as a sight's tests read, the clock's included;
 *   - the seat's credential is live when it names a record that is here,
 *     not set aside, of a kind the policy holds as a credential;
 *   - `credential`: the record is the seat's live credential;
 *   - `reachedFrom`: some grant, not set aside, names the record by the
 *     relation and is seen by the seat (by `seenBy`, or by any sight) —
 *     with `credential`, only the seat's live credential counts;
 *   - `whileCredential`: the seat's live credential is of the kind and is
 *     seen by the seat (by `seenBy`, or by any sight).
 */
export function credentialedHere(w: Pick<CredentialedWorld, "sights" | "credentials">, viewer: Principal, held: Held, now: number): (id: string) => boolean {
  const { records, links } = held;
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
  const roles = viewer.roles ?? [];
  const forViewer = (sight: Sight, kind: string) => sight.kinds.includes(kind) && (sight.roles === "*" || sight.roles.some((role) => roles.includes(role)));
  const credential = (() => {
    const id = viewer.credential;
    const record = id === undefined ? undefined : records.get(id);
    return record && w.credentials && record.kind === "agent-grant" && record[ARCHIVED] !== true ? record : undefined;
  })();
  const shows = (sight: Sight, record: Record<string, unknown> & { id: string; kind: string }): boolean => {
    for (const t of list(sight.where)) if (test(t, record) !== true) return false;
    for (const t of list(sight.unless)) if (test(t, record) !== false) return false;
    if (sight.reachedFrom !== undefined) {
      const { kind, relation, seenBy, credential: own } = sight.reachedFrom;
      if (kind === record.kind) return false;
      const reaching = [...links.values()]
        .filter((link) => link.kind === relation && link.to === record.id)
        .map((link) => records.get(link.from))
        .filter((one) => one !== undefined && one.kind === kind && one[ARCHIVED] !== true && (!own || one.id === credential?.id));
      if (!reaching.some((one) => seenAs(one!.id, seenBy))) return false;
    }
    if (sight.credential && (credential === undefined || credential.id !== record.id)) return false;
    if (sight.whileCredential !== undefined && (credential === undefined || credential.kind !== sight.whileCredential.kind || !seenAs(credential.id, sight.whileCredential.seenBy))) return false;
    return true;
  };
  const seenAs = (id: string, by: readonly string[] | undefined): boolean => {
    const key = `${id}\u0000${by?.join(",") ?? "*"}`;
    const known = memo.get(key);
    if (known !== undefined) return known;
    // Nothing here asks of itself: an app is read through a grant, and a grant through nothing.
    const record = records.get(id);
    const answer = record !== undefined && w.sights.some((sight) => forViewer(sight, record.kind) && (by === undefined || (sight.name !== undefined && by.includes(sight.name))) && shows(sight, record));
    memo.set(key, answer);
    return answer;
  };
  return (id) => seenAs(id, undefined);
}
