import "@graview/core/serving";
import { bindSchema, createMemoryAdapter, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes.
 */

const PAT = "user:acct_123abc";
const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string(), note: z.string().optional() }), plural: "Tasks" } as never);
const schema = createSchema([person, task] as never) as unknown as AnySchema;
const { defineMutation } = bindSchema(schema as never);
const makeTask = defineMutation("make-task", {
  title: "Make a task",
  creates: ["task"],
  input: z.object({ label: z.string() }),
  apply(ctx: any, args: any) {
    ctx.addNode({ id: ctx.freshId("task", "task"), kind: "task", label: args.label });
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

const policy: Policy = {
  roles: ["owner", "member"],
  grants: [
    { roles: ["owner"], mutations: "*" },
    { roles: ["member"], mutations: ["make-task", "note-task", "post-message"] },
  ],
  sees: [
    { roles: "*", kinds: ["task"] },
    { roles: ["owner", "member"], kinds: ["person"] },
  ],
} as never;
const app = defineApp({ name: "apart", schema, mutations: [makeTask, noteTask] as never, policy, rooms: { household: { title: "Household" } }, version: 1 } as never);

const pat: Principal = { kind: "human", id: PAT, name: "Pat Member", roles: ["member"] };
const olive: Principal = { kind: "human", id: "user:acct_olive9", name: "Olive Owner", roles: ["owner"] };
const VISITORS: Record<string, Principal> = {
  link: { kind: "human", id: "user:acct_zed77", name: "Zed", roles: [], linkVisitor: true },
  shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
};
const SEATS: Record<string, Principal> = { pat, olive, ...VISITORS };
const seatOf = (request: Request) => SEATS[request.headers.get("authorization") ?? ""]!;

const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, "content-type": "application/json" } });
type Handler = Awaited<ReturnType<typeof createStoreHandler>>;
const act = async (handler: Handler, who: string, calls: unknown[]) => {
  const response = await handler.handle(at("/graview/ops", who, { method: "POST", body: JSON.stringify({ seq: -1, calls }) }));
  if (!response.ok) throw new Error(`${who}: ${response.status} ${await response.text()}`);
};
/** Olive's words that quote Pat, in a task and in the room. */
const quote = async (handler: Handler) => {
  await act(handler, "olive", [{ name: "make-task", args: { label: "Call acct_123abc" } }]);
  const id = (handler.store.graph.nodesOfKind("task" as never) as unknown as { id: string; label: string }[]).find((one) => one.label.startsWith("Call"))!.id;
  await act(handler, "olive", [{ name: "note-task", args: { id, note: `Ask ${PAT} first` } }]);
  await act(handler, "olive", [{ name: "post-message", args: { room: "household", body: "I asked acct_123abc" } }]);
};

/** Each way a member is known to the room but has made no change the room's log holds. */
const WORLDS: Record<string, () => Promise<Handler>> = {
  "a room opened again from its checkpoint, the member not acting since": async () => {
    const adapter = createMemoryAdapter();
    const first = (await createStoreHandler({ app: app as never, adapter, seatOf } as never)) as Handler & { compact(options: object): Promise<unknown> };
    await act(first, "pat", [{ name: "make-task", args: { label: "Plan the week" } }]);
    await quote(first);
    await first.compact({ keepOps: 0, keepDays: 0 });
    await first.close();
    const again = await createStoreHandler({ app: app as never, adapter, seatOf } as never);
    expect(again.store.log.all().some((op) => op.author.id === PAT), "the member's changes are behind the checkpoint").toBe(false);
    return again;
  },
  "a member bound only through a person record": async () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, authorsApartKey: "app-secret", snapshot: { nodes: [{ id: "person:pat", kind: "person", label: "Pat", $seat: PAT }], edges: [] } } as never);
    const handler = await createStoreHandler({ app: app as never, store: store as never, seatOf } as never);
    await quote(handler);
    return handler;
  },
  "a member only in the host's list": async () => {
    const handler = await createStoreHandler({ app: app as never, adapter: createMemoryAdapter(), seatOf, people: [{ id: PAT, name: "Pat Member" }] } as never);
    await quote(handler);
    return handler;
  },
};

const served = new Map<string, string>();
const opened: Handler[] = [];
const DOORS = ["the socket", "/graview/state", "/graview/state?whole=1", "/graview/since", "/graview/export", "/graview/who"];

beforeAll(async () => {
  for (const [world, make] of Object.entries(WORLDS)) {
    const handler = await make();
    opened.push(handler);
    const heard: Record<string, LiveServerMessage[]> = {};
    for (const who of Object.keys(VISITORS)) {
      const mine: LiveServerMessage[] = (heard[who] = []);
      const connection = await handler.connect(at(LIVE_PATH, who), { send: (text: string) => mine.push(JSON.parse(text) as LiveServerMessage) });
      if (connection instanceof Response) throw new Error(`Refused ${who}: ${connection.status}`);
      connection.receive(JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }));
    }
    await settle();
    // One more change after the visitors joined, so the socket carries one too.
    await act(handler, "olive", [{ name: "post-message", args: { room: "household", body: `And ${PAT} again` } }]);
    // Where a member stands, in words that quote the other.
    await handler.handle(at("/graview/here?seq=-1", "olive", { method: "POST", body: JSON.stringify({ presence: { participant: "human:olive:p1", stop: `/people/${PAT}`, over: "ask acct_123abc", hue: 1, at: new Date().toISOString() }, seq: -1 }) }));
    await settle();
    const read = async (path: string, who: string) => (await handler.handle(at(path, who))).text();
    for (const who of Object.keys(VISITORS)) {
      const keep = (door: string, text: string) => served.set(`${world}\u0000${who}\u0000${door}`, text);
      keep("the socket", JSON.stringify(heard[who]));
      keep("/graview/state", await read("/graview/state", who));
      keep("/graview/state?whole=1", await read("/graview/state?whole=1", who));
      keep("/graview/since", await read("/graview/since?seq=-1", who));
      keep("/graview/export", await read("/graview/export", who));
      keep("/graview/who", await read("/graview/who", who));
    }
  }
}, 60_000);

afterAll(async () => {
  for (const handler of opened) await handler.close();
});

describe("security and reliability fixes", () => {
  for (const world of Object.keys(WORLDS))
    for (const seat of Object.keys(VISITORS))
      for (const door of DOORS) {
        it(`with ${world}, ${door} serves the ${seat} seat the member said as somebody`, () => {
          const text = served.get(`${world}\u0000${seat}\u0000${door}`)!;
          expect(text).toBeDefined();
          const found = /acct_123abc/.exec(text);
          expect(found ? text.slice(Math.max(0, found.index - 80), found.index + 20) : undefined).toBeUndefined();
          if (door.startsWith("/graview/state")) expect(text).toMatch(/Call someone~[0-9a-f]{24}/);
        });
      }

  it("still serves a member the words as written", async () => {
    for (const handler of opened) expect(await (await handler.handle(at("/graview/state", "olive"))).text()).toContain("Call acct_123abc");
  });
});
