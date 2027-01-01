import "@graview/core/serving";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { search } from "@graview/core/search";
import { withComputed } from "@graview/core/blocks";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes.
 */

const PAT = "user:acct_123abc";
const OLIVE = "user:acct_olive9";
/** What no visitor seat is served. */
const MARK = /acct_(123abc|olive9)/;

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", {
  fields: z.object({ label: z.string(), note: z.string().optional(), summary: z.string().optional() }),
  edges: { assignee: { to: ["person"], cardinality: "one" } },
  computed: { assigneeName: { expr: "either(first(out('assignee')).label, '')" } },
  plural: "Tasks",
} as never);
const schema = createSchema([person, task] as never) as unknown as AnySchema;
const { defineMutation } = bindSchema(schema as never);
const makeTask = defineMutation("make-task", {
  title: "Make a task",
  creates: ["task"],
  input: z.object({ label: z.string(), who: nodeRef(["person"]) }),
  apply(ctx: any, args: any) {
    const id = ctx.freshId(args.label, "task");
    ctx.addNode({ id, kind: "task", label: args.label, note: args.who, summary: `Assigned to ${args.who}` });
    ctx.addEdge({ id: `${id}-assignee`, kind: "assignee", from: id, to: args.who });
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

const policyOf = (peopleShown: boolean): Policy =>
  ({
    roles: ["owner", "member"],
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["member"], mutations: ["make-task", "edit-task", "post-message"] },
    ],
    sees: [
      { roles: "*", kinds: ["task"] },
      { roles: peopleShown ? "*" : ["owner", "member"], kinds: ["person"] },
    ],
  }) as never;

const pat: Principal = { kind: "human", id: PAT, name: "Pat Member", roles: ["member"] };
const olive: Principal = { kind: "human", id: OLIVE, name: "Olive Owner", roles: ["owner"] };
const VISITORS: Record<string, Principal> = {
  link: { kind: "human", id: "user:acct_zed77", name: "Zed", roles: [], linkVisitor: true },
  shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  "link, with the past": { kind: "human", id: "user:acct_yan55", name: "Yan", roles: [], linkVisitor: true, seesPast: true },
};
const SEATS: Record<string, Principal> = { pat, olive, ...VISITORS };
const keyOf = (seat: string) => seat.replace(/\W+/g, "-");

const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, "content-type": "application/json" } });

type World = "records keyed by the account" | "records bound to the account" | "records moved to ids of their own";
const WORLDS: World[] = ["records keyed by the account", "records bound to the account", "records moved to ids of their own"];

/** A member's record as the world keys it. */
const recordOf = (world: World, account: string): string => (world === "records bound to the account" ? `person:${account === PAT ? "pat" : "olive"}` : account);

async function hosted(world: World, peopleShown = false) {
  const app = defineApp({ name: "seats", schema, mutations: [makeTask, editTask] as never, policy: policyOf(peopleShown), rooms: { household: { title: "Household" }, "task-talk": { title: "Comments", about: "task" } }, version: 1 } as never);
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
  await act("pat", [{ name: "make-task", args: { label: "Water the plants", who: recordOf(world, PAT) } }]);
  const taskId = (store.graph.nodesOfKind("task" as never) as unknown as { id: string }[])[0]!.id;
  await act("olive", [{ name: "edit-task", args: { id: taskId, label: "Water the plants today" } }]);
  await act("pat", [{ name: "post-message", args: { room: "household", body: "Hello @Olive Owner, I took the plants" } }]);
  await act("olive", [{ name: "post-message", args: { room: "task-talk", about: taskId, body: "Thanks @Pat Member" } }]);
  const thread = (store.graph.nodesOfKind("message" as never) as unknown as { id: string; room: string }[]).find((one) => one.room === "task-talk")!.id;
  await act("olive", [{ name: "graview:resolve-thread", args: { id: thread } }]);
  if (world === "records moved to ids of their own") {
    // Each member's record moved to a fresh id, whatever held the old one moved with it, the account bound to the new record and the old record taken out.
    const fresh: Record<string, string> = { [PAT]: "person:p-7f3a", [OLIVE]: "person:p-91c2" };
    const graph = store.graph as any;
    const moves: unknown[] = [];
    for (const [old, now] of Object.entries(fresh)) moves.push({ op: "add-node", node: { ...graph.getNode(old), id: now } });
    for (const edge of store.snapshot().edges as unknown as { id: string; from: string; to: string }[]) {
      if (!(edge.to in fresh) && !(edge.from in fresh)) continue;
      moves.push({ op: "remove-edge", edge }, { op: "add-edge", edge: { ...edge, id: `${edge.id}~m`, from: fresh[edge.from] ?? edge.from, to: fresh[edge.to] ?? edge.to } });
    }
    for (const node of store.snapshot().nodes as unknown as Record<string, unknown>[]) {
      if ((node.id as string) in fresh) continue;
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      for (const [field, value] of Object.entries(node)) if (typeof value === "string" && value in fresh && field !== "author") ((before[field] = value), (after[field] = fresh[value]));
      if (Object.keys(after).length) moves.push({ op: "patch-node", id: node.id, before, after });
    }
    store.applyPrimitives(moves as never, { author: hostSeat() } as never);
    store.applyPrimitives(Object.keys(fresh).map((old) => ({ op: "remove-node", node: graph.getNode(old) })) as never, { author: hostSeat() } as never);
    bindPerson(store, pat, fresh[PAT]!, { author: hostSeat() });
    bindPerson(store, olive, fresh[OLIVE]!, { author: hostSeat() });
    // A later change served to every seat as it happens.
    await act("olive", [{ name: "edit-task", args: { id: taskId, label: "Water the plants, please" } }]);
  }
  await settle();
  const read = async (path: string, who: string, init?: RequestInit) => (await handler.handle(at(path, who, init))).text();
  return { store, handler, heard, read, taskId };
}

/** What each door served each visitor seat, in each world. */
const served = new Map<string, string>();
const opened: { close(): Promise<void> }[] = [];
const DOORS = ["the socket", "/graview/state", "/graview/state?whole=1", "/graview/since", "/graview/export", "/graview/here", "seenBy: the snapshot", "seenBy: the log", "seenBy: search", "seenBy: computed values", "seenBy: messages"];

beforeAll(async () => {
  for (const world of WORLDS) {
    const { store, handler, heard, read, taskId } = await hosted(world);
    opened.push(handler);
    for (const [name, seat] of Object.entries(VISITORS)) {
      const key = (door: string) => `${world}\u0000${name}\u0000${door}`;
      served.set(key("the socket"), JSON.stringify(heard[name]));
      served.set(key("/graview/state"), await read("/graview/state", name));
      served.set(key("/graview/state?whole=1"), await read("/graview/state?whole=1", name));
      served.set(key("/graview/since"), await read("/graview/since?seq=-1", name));
      served.set(key("/graview/export"), await read("/graview/export", name));
      served.set(key("/graview/here"), await read("/graview/here?seq=-1", name, { method: "POST", body: JSON.stringify({ presence: { participant: `human:${keyOf(name)}:t9`, stop: "/", hue: 1, at: new Date().toISOString() }, seq: -1 }) }));
      const seen = store.seenBy(seat);
      served.set(key("seenBy: the snapshot"), JSON.stringify(seen.snapshot()));
      served.set(key("seenBy: the log"), JSON.stringify(seen.log.all()));
      served.set(key("seenBy: search"), JSON.stringify([search(seen as never, "123abc"), search(seen as never, "plants")]));
      const node = seen.graph.getNode(taskId as never);
      served.set(key("seenBy: computed values"), JSON.stringify(node ? withComputed(seen.schema as never, seen.graph as never, node as never) : null));
      served.set(key("seenBy: messages"), JSON.stringify(seen.graph.nodesOfKind("message" as never)));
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

  it("says who wrote each message apart to a visitor once the record it was written as is gone", async () => {
    const { store, read, handler } = await hosted("records moved to ids of their own", true);
    opened.push(handler);
    for (const [name, seat] of Object.entries(VISITORS)) {
      const state = JSON.parse(await read("/graview/state", name)) as { snapshot: { nodes: Record<string, unknown>[] } };
      const messages = [...state.snapshot.nodes.filter((node) => node.kind === "message"), ...(store.seenBy(seat).graph.nodesOfKind("message" as never) as unknown as Record<string, unknown>[])];
      expect(messages.length, name).toBeGreaterThan(0);
      expect(messages.map((one) => one.author).filter((author) => MARK.test(String(author))), name).toEqual([]);
    }
  });

  it("keeps a text that names a record taken out before anything was read", () => {
    const store = new Store<AnySchema>({ schema, mutations: [makeTask, editTask] as never, policy: policyOf(false), snapshot: { nodes: [{ id: PAT, kind: "person", label: "Pat Member" }], edges: [] } as never } as never);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:sweep", kind: "task", label: "Sweep", summary: `Assigned to ${PAT}.` } }] as never, { author: hostSeat() } as never);
    store.applyPrimitives([{ op: "remove-node", node: store.graph.getNode(PAT as never) }] as never, { author: hostSeat() } as never);
    for (const [name, seat] of Object.entries(VISITORS)) {
      const seen = store.seenBy(seat);
      expect(JSON.stringify([seen.snapshot(), seen.log.all()]), name).not.toMatch(MARK);
      expect((seen.graph.getNode("task:sweep" as never) as unknown as { label: string } | undefined)?.label, name).toBe("Sweep");
    }
  });

  it("judges a text again once a record it names is made", () => {
    const store = new Store<AnySchema>({ schema, mutations: [makeTask, editTask] as never, policy: policyOf(false) } as never);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:sweep", kind: "task", label: "Sweep", summary: `Ask ${PAT} first` } }] as never, { author: hostSeat() } as never);
    for (const seat of Object.values(VISITORS)) store.seenBy(seat).log.all();
    store.applyPrimitives([{ op: "add-node", node: { id: PAT, kind: "person", label: "Pat Member" } }] as never, { author: hostSeat() } as never);
    for (const [name, seat] of Object.entries(VISITORS)) expect(JSON.stringify([store.seenBy(seat).snapshot(), store.seenBy(seat).log.all()]), name).not.toMatch(MARK);
  });

  it("judges a text again once a record it names is made as others are taken out", () => {
    const store = new Store<AnySchema>({ schema, mutations: [makeTask, editTask] as never, policy: policyOf(false) } as never);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:one", kind: "task", label: "One" } }, { op: "add-node", node: { id: "task:two", kind: "task", label: "Two" } }, { op: "add-node", node: { id: "task:sweep", kind: "task", label: "Sweep", summary: `Ask ${PAT} first` } }] as never, { author: hostSeat() } as never);
    for (const seat of Object.values(VISITORS)) store.seenBy(seat).snapshot();
    const graph = store.graph as unknown as { getNode(id: string): unknown };
    store.applyPrimitives([{ op: "remove-node", node: graph.getNode("task:one") }, { op: "remove-node", node: graph.getNode("task:two") }, { op: "add-node", node: { id: PAT, kind: "person", label: "Pat Member" } }] as never, { author: hostSeat() } as never);
    for (const [name, seat] of Object.entries(VISITORS)) expect(JSON.stringify([store.seenBy(seat).snapshot(), store.seenBy(seat).log.all()]), name).not.toMatch(MARK);
  });

  it("still serves a visitor the task, with what it may be told of it", () => {
    const state = JSON.parse(served.get(`records keyed by the account\u0000link\u0000/graview/state`)!) as { snapshot: { nodes: { kind: string; label: string; summary?: string }[] } };
    const tasks = state.snapshot.nodes.filter((node) => node.kind === "task");
    expect(tasks.map((one) => one.label)).toEqual(["Water the plants today"]);
    expect(tasks[0]!.summary).toBeUndefined();
  });

  it("still serves a member the text as written", async () => {
    const { store, handler } = await hosted("records keyed by the account");
    opened.push(handler);
    const mine = store.seenBy(pat).graph.nodesOfKind("task" as never) as unknown as { summary?: string }[];
    expect(mine[0]!.summary).toBe(`Assigned to ${PAT}`);
  });
});
