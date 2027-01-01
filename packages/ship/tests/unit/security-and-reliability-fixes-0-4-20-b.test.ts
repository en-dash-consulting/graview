import "@graview/core/serving";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { search } from "@graview/core/search";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStoreHandler, LIVE_PATH, visitorPresence, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes.
 */

const PAT = "user:acct_123abc";
const OLIVE = "user:acct_olive9";
/** What no visitor seat is served. */
const MARK = /acct_|person:(pat|olive)|Nightly keeper/;

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", {
  fields: z.object({ label: z.string(), note: z.string().optional(), summary: z.string().optional(), made: z.string().optional(), makers: z.array(z.string()).optional(), by: z.object({ who: z.string() }).optional() }),
  edges: { assignee: { to: ["person"], cardinality: "one" } },
  plural: "Tasks",
} as never);
const schema = createSchema([person, task] as never) as unknown as AnySchema;
const { defineMutation } = bindSchema(schema as never);
const makeTask = defineMutation("make-task", {
  title: "Make a task",
  creates: ["task"],
  input: z.object({ label: z.string() }),
  apply(ctx: any, args: any) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label, made: ctx.by?.id, makers: [ctx.by?.id], by: { who: ctx.by?.id }, summary: `Made by ${ctx.by?.id}.` });
  },
} as never);
const noteTask = defineMutation("note-task", {
  title: "Note a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), note: z.string() }),
  apply(ctx: any, args: any) {
    ctx.patchNode(args.id, { note: args.note });
  },
} as never);
const editTask = defineMutation("edit-task", {
  title: "Edit a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx: any, args: any) {
    ctx.patchNode(args.id, { label: args.label });
  },
} as never);

const policy: Policy = {
  roles: ["owner", "member"],
  grants: [
    { roles: ["owner"], mutations: "*" },
    { roles: ["member"], mutations: ["make-task", "note-task", "edit-task", "post-message"] },
  ],
  sees: [
    { roles: "*", kinds: ["task"] },
    { roles: ["owner", "member"], kinds: ["person"] },
  ],
} as never;

const pat: Principal = { kind: "human", id: PAT, name: "Pat Member", roles: ["member"] };
const olive: Principal = { kind: "human", id: OLIVE, name: "Olive Owner", roles: ["owner"] };
const VISITORS: Record<string, Principal> = {
  link: { kind: "human", id: "user:acct_zed77", name: "Zed", roles: [], linkVisitor: true },
  shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  "link, with the past": { kind: "human", id: "user:acct_yan55", name: "Yan", roles: [], linkVisitor: true, seesPast: true },
};
const helper: Principal = { kind: "agent", id: "agent:helper7", name: "Helper", roles: ["member"] };
const SEATS: Record<string, Principal> = { pat, olive, helper, ...VISITORS };
const keyOf = (seat: string) => seat.replace(/\W+/g, "-");

const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, "content-type": "application/json" } });

type World = "records keyed by the account" | "records bound to the account";
const WORLDS: World[] = ["records keyed by the account", "records bound to the account"];
const recordOf = (world: World, account: string): string => (world === "records bound to the account" ? `person:${account === PAT ? "pat" : "olive"}` : account);

/** The seat's own name for itself is hers to see: everything else of an account is not. */
const ownName = (text: string, seat: Principal): string => (seat.id ? text.split(seat.id.replace(/^user:/, "")).join("") : text);

async function hosted(world: World) {
  const app = defineApp({ name: "apart", schema, mutations: [makeTask, noteTask, editTask] as never, policy, rooms: { household: { title: "Household" } }, version: 1 } as never);
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: { nodes: [{ id: recordOf(world, PAT), kind: "person", label: "Pat Member" }, { id: recordOf(world, OLIVE), kind: "person", label: "Olive Owner" }], edges: [] } as never,
    authorsApartKey: "app-secret",
    now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z`,
  } as never);
  if (world === "records bound to the account") {
    bindPerson(store, pat, recordOf(world, PAT), { author: hostSeat() });
    bindPerson(store, olive, recordOf(world, OLIVE), { author: hostSeat() });
  }
  const handler = await createStoreHandler({ app: app as never, store: store as never, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
  const heard: Record<string, LiveServerMessage[]> = {};
  for (const who of Object.keys(SEATS)) {
    const mine: LiveServerMessage[] = (heard[who] = []);
    const connection = await handler.connect(at(LIVE_PATH, who), { send: (text: string) => mine.push(JSON.parse(text) as LiveServerMessage) });
    if (connection instanceof Response) throw new Error(`Refused ${who}: ${connection.status}`);
    connection.receive(JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }));
  }
  await settle();
  const act = async (who: string, calls: unknown[]) => {
    const response = await handler.handle(at("/graview/ops", who, { method: "POST", body: JSON.stringify({ seq: -1, calls }) }));
    if (!response.ok) throw new Error(`${who}: ${response.status} ${await response.text()}`);
  };
  await act("pat", [{ name: "make-task", args: { label: "Water the plants" } }]);
  const taskId = (store.graph.nodesOfKind("task" as never) as unknown as { id: string }[])[0]!.id;
  await act("pat", [{ name: "note-task", args: { id: taskId, note: "Ask acct_olive9 first" } }]);
  await act("olive", [{ name: "edit-task", args: { id: taskId, label: "Water the plants today" } }]);
  await act("pat", [{ name: "post-message", args: { room: "household", body: "I asked acct_olive9, and user:acct_olive9 said yes" } }]);
  // Where a member and an agent stand, in words that quote a seat or a person's record.
  const stands = [
    { stop: `/tasks?for=acct_olive9`, over: `ask acct_olive9`, robot: { at: `${recordOf(world, OLIVE)} desk`, mode: "walk" }, deck: { view: "talk", slide: 0, build: 0, key: `for ${recordOf(world, OLIVE)}` } },
    { stop: `/people/${OLIVE}`, over: OLIVE, robot: { at: "acct_olive9", mode: "walk" }, deck: { view: "talk", slide: 0, build: 0, key: OLIVE } },
  ];
  for (const who of ["pat", "helper"])
    for (const [session, stand] of stands.entries())
      await handler.handle(at("/graview/here?seq=-1", who, { method: "POST", body: JSON.stringify({ presence: { participant: `x:x:p${session}`, ...stand, hue: 1, at: new Date().toISOString() }, seq: -1 }) }));
  // A figure the host puts on the map.
  handler.announce(visitorPresence({ kind: "system", id: "nightly", name: "Nightly keeper" } as never, { stop: "/" }));
  await settle();
  const read = async (path: string, who: string, init?: RequestInit) => (await handler.handle(at(path, who, init))).text();
  return { store, handler, heard, read, taskId };
}

const served = new Map<string, string>();
const opened: { close(): Promise<void> }[] = [];
const DOORS = ["the socket", "/graview/state", "/graview/state?whole=1", "/graview/since", "/graview/export", "/graview/here", "/graview/who", "seenBy: the snapshot", "seenBy: the log", "seenBy: search", "seenBy: messages"];
let members: { store: Store<AnySchema>; heard: Record<string, LiveServerMessage[]>; read: (path: string, who: string) => Promise<string> } | undefined;

beforeAll(async () => {
  for (const world of WORLDS) {
    const { store, handler, heard, read } = await hosted(world);
    opened.push(handler);
    if (world === "records bound to the account") members = { store, heard, read };
    for (const [name, seat] of Object.entries(VISITORS)) {
      const key = (door: string) => `${world}\u0000${name}\u0000${door}`;
      const keep = (door: string, text: string) => served.set(key(door), ownName(text, seat));
      keep("the socket", JSON.stringify(heard[name]));
      keep("/graview/state", await read("/graview/state", name));
      keep("/graview/state?whole=1", await read("/graview/state?whole=1", name));
      keep("/graview/since", await read("/graview/since?seq=-1", name));
      keep("/graview/export", await read("/graview/export", name));
      keep("/graview/here", await read("/graview/here?seq=-1", name, { method: "POST", body: JSON.stringify({ presence: { participant: `human:${keyOf(name)}:t9`, stop: "/", hue: 1, at: new Date().toISOString() }, seq: -1 }) }));
      keep("/graview/who", await read("/graview/who", name));
      const seen = store.seenBy(seat);
      keep("seenBy: the snapshot", JSON.stringify(seen.snapshot()));
      keep("seenBy: the log", JSON.stringify(seen.log.all()));
      keep("seenBy: search", JSON.stringify([search(seen as never, "olive9"), search(seen as never, "plants")]));
      keep("seenBy: messages", JSON.stringify(seen.graph.nodesOfKind("message" as never)));
    }
  }
}, 60_000);

afterAll(async () => {
  for (const handler of opened) await handler.close();
});

describe("security and reliability fixes", () => {
  for (const world of WORLDS) {
    for (const seat of Object.keys(VISITORS)) {
      for (const door of DOORS) {
        it(`with ${world}, ${door} serves the ${seat} seat only what it may be told`, () => {
          const text = served.get(`${world}\u0000${seat}\u0000${door}`);
          expect(text, "served").toBeDefined();
          const found = MARK.exec(text!);
          expect(found ? text!.slice(Math.max(0, found.index - 80), found.index + 20) : undefined).toBeUndefined();
        });
      }
    }
  }

  it("keeps a seat apart in an app that keeps nothing from anybody", () => {
    const store = new Store<AnySchema>({ schema, mutations: [makeTask, noteTask, editTask] as never } as never);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:sweep", kind: "task", label: "Sweep" } }] as never, { author: pat } as never);
    store.applyPrimitives([{ op: "patch-node", id: "task:sweep", before: {}, after: { note: "Ask acct_123abc", made: PAT } }] as never, { author: olive } as never);
    for (const [name, seat] of Object.entries(VISITORS)) {
      const seen = store.seenBy(seat);
      // What each change did: who made it is said as the rest of the log says it.
      expect(ownName(JSON.stringify([seen.snapshot(), seen.log.all().map((op) => op.primitives)]), seat), name).not.toMatch(MARK);
      expect((seen.graph.getNode("task:sweep" as never) as unknown as { label: string } | undefined)?.label, name).toBe("Sweep");
    }
    expect(store.seenBy(olive).graph.getNode("task:sweep" as never)).toMatchObject({ note: "Ask acct_123abc", made: PAT });
  });

  it("judges a text again once the seat it names first acts", () => {
    const store = new Store<AnySchema>({ schema, mutations: [makeTask, noteTask, editTask] as never, policy } as never);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:sweep", kind: "task", label: "Sweep", note: "Ask acct_newbie5 first" } }] as never, { author: olive } as never);
    for (const seat of Object.values(VISITORS)) store.seenBy(seat).log.all();
    store.applyPrimitives([{ op: "patch-node", id: "task:sweep", before: { label: "Sweep" }, after: { label: "Sweep up" } }] as never, { author: { kind: "human", id: "user:acct_newbie5" } } as never);
    for (const [name, seat] of Object.entries(VISITORS)) expect(ownName(JSON.stringify([store.seenBy(seat).snapshot(), store.seenBy(seat).log.all().map((op) => op.primitives)]), seat), name).not.toMatch(/acct_/);
  });

  it("judges a text again once the seat it names first makes a record", () => {
    const store = new Store<AnySchema>({ schema, mutations: [makeTask, noteTask, editTask] as never, policy } as never);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:sweep", kind: "task", label: "Sweep", note: "Ask acct_newbie5 first" } }] as never, { author: olive } as never);
    for (const seat of Object.values(VISITORS)) (store.seenBy(seat).snapshot(), store.seenBy(seat).log.all());
    store.applyPrimitives([{ op: "add-node", node: { id: "task:mop", kind: "task", label: "Mop" } }] as never, { author: { kind: "human", id: "user:acct_newbie5" } } as never);
    for (const [name, seat] of Object.entries(VISITORS)) expect(ownName(JSON.stringify([store.seenBy(seat).snapshot(), store.seenBy(seat).log.all().map((op) => op.primitives)]), seat), name).not.toMatch(/acct_/);
  });

  it("still serves a visitor the task and where somebody stands", () => {
    const state = JSON.parse(served.get(`records bound to the account\u0000link\u0000/graview/state`)!) as { snapshot: { nodes: { kind: string; label: string }[] } };
    expect(state.snapshot.nodes.filter((node) => node.kind === "task").map((one) => one.label)).toEqual(["Water the plants today"]);
    const who = JSON.parse(served.get(`records bound to the account\u0000link\u0000/graview/who`)!) as { who: { participant: string; kind: string; stop: string; over?: string | null }[] };
    // The agent and the host's figure, said apart, and the visitor itself.
    expect(who.who.map((one) => one.kind).sort()).toEqual(["agent", "agent", "human", "system"]);
    expect(who.who.filter((one) => one.kind === "agent").map(({ stop, over }) => ({ stop, over }))).toEqual([
      { stop: "", over: null },
      { stop: "", over: null },
    ]);
    expect(who.who.find((one) => one.kind === "system")?.participant).toMatch(/^system:someone~/);
  });

  it("still serves a member the text as written", async () => {
    const { store, read } = members!;
    const mine = store.seenBy(pat).graph.nodesOfKind("task" as never) as unknown as { note?: string; made?: string; summary?: string; makers?: string[] }[];
    expect(mine[0]!.note).toBe("Ask acct_olive9 first");
    expect(mine[0]!.made).toBe(PAT);
    expect(mine[0]!.summary).toBe(`Made by ${PAT}.`);
    expect(mine[0]).toMatchObject({ makers: [PAT], by: { who: PAT } });
    const who = JSON.parse(await read("/graview/who", "olive")) as { who: { over?: string; stop: string; name?: string }[] };
    expect(who.who.map((one) => one.over)).toContain("ask acct_olive9");
    expect(who.who.map((one) => one.name)).toContain("Nightly keeper");
  });
});
