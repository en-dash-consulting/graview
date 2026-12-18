import { describe, expect, it } from "vitest";
import { ARCHIVED, bindSchema, PUBLISH, createSchema, defineNode, logSeenBy, redact, seatKeyOf, seatLens, seenBy, seesId, Store, z, type AnySchema, type Operation, type Policy, type Principal, type Sight } from "../../src/index.js";
import { seesEveryRecord } from "../../src/seen.js";
import "../../src/publishing.js";

/**
 * A SIGHT READS THE CREDENTIAL THE SEAT CAME IN ON (Graview HQ
 * feature:f-principal-names-its-grant).
 *
 * Which principal a request is stays the host's: it hands the store the
 * one record the request was let in by (`Principal.credential`) — a chat's
 * grant, a token, a paired device — among the kinds the policy says a
 * credential may be (`Policy.credentials`). A sight then asks of that one
 * record: `credential: true` shows the seat its own credential and no
 * other record of the kind; `reachedFrom: { …, credential: true }` counts
 * only the credential as what reaches a record; and `whileCredential`
 * holds a sight only while the credential is seen. Two chats of one person
 * are two seats, each served what its own credential reaches, on every
 * surface; a seat that names no credential is shown nothing by any of it.
 */
const account = defineNode("account", { fields: z.object({ title: z.string() }), people: true });
const app = defineNode("app", { fields: z.object({ title: z.string(), status: z.string().optional() }) });
const grant = defineNode("agent-grant", {
  fields: z.object({ title: z.string(), revokedAt: z.string().optional(), endsAt: z.string().optional() }),
  edges: { namedApps: { to: ["app"], cardinality: "many" }, grantAccount: { to: ["account"], cardinality: "one" } },
});
const note = defineNode("note", { fields: z.object({ title: z.string() }), edges: { opens: { to: ["app"], cardinality: "many" } } });
const typed = createSchema([account, app, grant, note]);
const schema = typed as unknown as AnySchema;
const addNote = bindSchema(typed).defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ title: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.title, "note"), kind: "note", title: args.title });
  },
});

const T0 = Date.parse("2026-12-17T12:00:00Z");
const LIVE: Sight = { name: "chat-sees-its-live-grant", roles: ["chat"], kinds: ["agent-grant"], credential: true, where: [{ field: "revokedAt", empty: true }, { field: "endsAt", after: "now", ifEmpty: true }] };
const NAMED: Sight = { name: "named-apps", roles: ["chat"], kinds: ["app"], reachedFrom: { kind: "agent-grant", relation: "namedApps", seenBy: ["chat-sees-its-live-grant"], credential: true } };
const ALL: Sight = { name: "all-apps", roles: ["chat-all"], kinds: ["app"], whileCredential: { kind: "agent-grant", seenBy: ["chat-sees-its-live-grant"] } };
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], credentials: ["agent-grant"], sees: [LIVE, NAMED, ALL] };

const chat = (credential: string | undefined, roles: readonly string[] = ["chat"]): Principal => ({ kind: "agent", id: "account:nick", roles: [...roles], ...(credential !== undefined ? { credential } : {}) });
const A = chat("agent-grant:a");
const B = chat("agent-grant:b");
const EVERY = chat("agent-grant:all", ["chat", "chat-all"]);
const host: Principal = { kind: "system", id: "host" };

const op = (seq: number, primitives: Operation["primitives"]): Operation => ({
  id: `op${seq + 1}`,
  seq,
  batch: `batch:${seq + 1}`,
  author: { kind: "human", id: "account:nick" },
  intent: `step ${seq}`,
  mutation: null,
  primitives,
  inverse: [],
  reads: [],
  writes: [],
  at: "2026-12-17T12:00:00.000Z",
});

const node = (id: string, fields: Record<string, unknown> = {}) => ({ id, kind: id.split(":")[0]!, title: id, ...fields });
const link = (kind: string, from: string, to: string) => ({ id: `edge:${kind}:${from}:${to}`, kind, from, to });
const made = [
  op(0, [{ op: "add-node", node: node("account:nick") }]),
  op(1, [{ op: "add-node", node: node("app:1") }, { op: "add-node", node: node("app:2") }, { op: "add-node", node: node("app:3") }]),
  op(2, [{ op: "add-node", node: node("agent-grant:a") }, { op: "add-node", node: node("agent-grant:b") }, { op: "add-node", node: node("agent-grant:all", { endsAt: "2026-12-17T14:00:00.000Z" }) }]),
  op(3, [{ op: "add-edge", edge: link("namedApps", "agent-grant:a", "app:1") }, { op: "add-edge", edge: link("namedApps", "agent-grant:b", "app:2") }]),
  op(4, [{ op: "add-edge", edge: link("grantAccount", "agent-grant:a", "account:nick") }, { op: "add-edge", edge: link("grantAccount", "agent-grant:b", "account:nick") }, { op: "add-edge", edge: link("grantAccount", "agent-grant:all", "account:nick") }]),
];

function opened(sees: Policy = policy) {
  const clock = { wall: T0 };
  const store = new Store<AnySchema>({ schema, mutations: [addNote] as never, policy: sees, sightClock: () => clock.wall });
  store.receive(made);
  return { store, clock };
}

const fresh = (store: Store<AnySchema>, seat: Principal): Operation[] => redact(store.log.all(), seatLens(store, seat));
const holds = (store: Store<AnySchema>, seat: Principal) => seenBy(store, seat).graph.allNodes().map((one) => one.id).sort();
/** What the seat is served, on the graph, an id asked about and the log kept and served afresh, is what it should hold and nothing else. */
function served(store: Store<AnySchema>, seat: Principal, want: readonly string[], not: readonly string[]) {
  expect(holds(store, seat)).toEqual([...want].sort());
  for (const id of want) expect(seesId(store, seat)(id)).toBe(true);
  for (const id of not) expect(seesId(store, seat)(id)).toBe(false);
  const kept = logSeenBy(store, seat);
  expect(kept).toEqual(fresh(store, seat));
  for (const id of not) expect(JSON.stringify(kept)).not.toContain(`"${id}"`);
}

describe("a sight reads the credential the seat came in on", () => {
  it("shows each chat its own grant, and what that grant names, and none of what another grant of the person names", () => {
    const { store } = opened();
    served(store, A, ["agent-grant:a", "app:1"], ["agent-grant:b", "agent-grant:all", "app:2", "app:3"]);
    served(store, B, ["agent-grant:b", "app:2"], ["agent-grant:a", "agent-grant:all", "app:1", "app:3"]);
    expect(seesEveryRecord(store, A)("app")).toBe(false);
  });

  it("keeps what one chat was served apart from what another of the same person was, whichever is asked first", () => {
    const { store } = opened();
    expect(seatKeyOf(A)).not.toBe(seatKeyOf(B));
    expect(JSON.stringify(logSeenBy(store, A))).toContain('"app:1"');
    expect(JSON.stringify(logSeenBy(store, B))).not.toContain('"app:1"');
    expect(JSON.stringify(logSeenBy(store, A))).not.toContain('"app:2"');
    expect(holds(store, B)).not.toContain("app:1");
  });

  it("counts only the credential as what reaches a record, whatever sight shows the other grants", () => {
    const every: Sight = { name: "every-grant", roles: ["chat"], kinds: ["agent-grant"] };
    const reached: Sight = { roles: ["chat"], kinds: ["app"], reachedFrom: { kind: "agent-grant", relation: "namedApps", credential: true } };
    const { store } = opened({ grants: policy.grants, credentials: ["agent-grant"], sees: [every, reached] });
    served(store, A, ["agent-grant:a", "agent-grant:b", "agent-grant:all", "app:1"], ["app:2", "app:3"]);
  });

  it("shows nothing by any of it to a seat that names no credential, or one of a kind the policy does not hold as one, or one set aside", () => {
    const { store } = opened();
    served(store, chat(undefined, ["chat", "chat-all"]), [], ["agent-grant:a", "app:1", "app:2", "app:3"]);
    served(store, chat("app:1", ["chat", "chat-all"]), [], ["app:1", "app:2", "app:3"]);
    const loose = opened({ ...policy, credentials: [] }).store;
    served(loose, chat("agent-grant:a", ["chat", "chat-all"]), [], ["agent-grant:a", "app:1", "app:2", "app:3"]);
    const aside = opened().store;
    aside.applyPrimitives([{ op: "patch-node", id: "agent-grant:a", before: { [ARCHIVED]: "\u0000graview:unset" }, after: { [ARCHIVED]: true } }], { author: host });
    served(aside, A, [], ["agent-grant:a", "app:1"]);
  });

  it("holds a role's sight only while the credential is live: revoked, run out or removed, it is gone at once", () => {
    const revoked = opened().store;
    served(revoked, EVERY, ["agent-grant:all", "app:1", "app:2", "app:3"], ["agent-grant:a", "agent-grant:b"]);
    revoked.receive([op(5, [{ op: "patch-node", id: "agent-grant:all", before: { revokedAt: "\u0000graview:unset" }, after: { revokedAt: "2026-12-17T12:30:00.000Z" } }])]);
    served(revoked, EVERY, [], ["agent-grant:all", "app:1", "app:2", "app:3"]);

    const ran = opened();
    served(ran.store, EVERY, ["agent-grant:all", "app:1", "app:2", "app:3"], []);
    ran.clock.wall = Date.parse("2026-12-17T14:00:01Z");
    served(ran.store, EVERY, [], ["agent-grant:all", "app:1", "app:2", "app:3"]);

    const removed = opened().store;
    served(removed, EVERY, ["agent-grant:all", "app:1", "app:2", "app:3"], []);
    removed.receive([op(5, [{ op: "remove-edge", edge: link("grantAccount", "agent-grant:all", "account:nick") }, { op: "remove-node", node: node("agent-grant:all", { endsAt: "2026-12-17T14:00:00.000Z" }) }])]);
    served(removed, EVERY, [], ["app:1", "app:2", "app:3"]);
  });

  it("reads the credential of a chat bounded by its person's sight, and of an agent acting for a seat that names one", () => {
    const person: Principal = { kind: "human", id: "account:nick", roles: ["person"] };
    const personSight: Sight = { roles: ["person"], kinds: ["app", "agent-grant"] };
    const { store } = opened({ ...policy, sees: [...policy.sees!, personSight] });
    served(store, { ...A, boundBy: person }, ["agent-grant:a", "app:1"], ["agent-grant:b", "app:2"]);
    served(store, { kind: "agent", id: "claude", onBehalfOf: B }, ["agent-grant:b", "app:2"], ["agent-grant:a", "app:1"]);
    // Acting for a seat never reads wider than that seat's own: an agent's credential of its own is not read, and one acting for a seat that names none reads none.
    served(store, { kind: "agent", id: "claude", credential: "agent-grant:a", onBehalfOf: B }, ["agent-grant:b", "app:2"], ["agent-grant:a", "app:1"]);
    served(store, { kind: "agent", id: "claude", credential: "agent-grant:all", roles: ["chat", "chat-all"], onBehalfOf: { kind: "human", id: "account:nick", roles: ["chat", "chat-all"] } }, [], ["agent-grant:all", "app:3"]);
  });

  it("keeps the credential off the ops a credentialed seat writes", () => {
    const { store } = opened();
    store.apply({ name: "add-note", args: { title: "Hello" } }, { author: A });
    const last = store.log.all().at(-1)!;
    expect(JSON.stringify(last.author)).not.toContain("agent-grant:a");
  });

  it("keeps the credential off a publish a credentialed seat makes", () => {
    const store = new Store<AnySchema>({ schema, mutations: [addNote] as never, policy, publishing: { mode: "on-publish", working: ["chat"] } });
    store.receive(made);
    store.apply({ name: "add-note", args: { title: "Hello" } }, { author: A });
    store.apply({ name: PUBLISH, args: {} } as never, { author: A });
    const last = store.log.all().at(-1)!;
    expect(last.mutation).toMatchObject({ name: PUBLISH });
    expect(JSON.stringify(last.author)).not.toContain("agent-grant:a");
  });
});
