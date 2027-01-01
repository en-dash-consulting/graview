import "@graview/core/serving";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes.
 */

const OLIVE = "user:acct_olive9";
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

const pat: Principal = { kind: "human", id: "user:acct_123abc", name: "Pat Member", roles: ["member"] };
const olive: Principal = { kind: "human", id: OLIVE, name: "Olive Owner", roles: ["owner"] };
const VISITORS: Record<string, Principal> = {
  link: { kind: "human", id: "user:acct_zed77", name: "Zed", roles: [], linkVisitor: true },
  shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
};
const SEATS: Record<string, Principal> = { pat, olive, ...VISITORS };

const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, "content-type": "application/json" } });

const served = new Map<string, string>();
let handler: { close(): Promise<void> } | undefined;
const DOORS = ["the socket", "/graview/state", "/graview/since", "/graview/export"];

beforeAll(async () => {
  const app = defineApp({ name: "apart", schema, mutations: [makeTask, noteTask] as never, policy, rooms: { household: { title: "Household" } }, version: 1 } as never);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, authorsApartKey: "app-secret" } as never);
  const handled = await createStoreHandler({ app: app as never, store: store as never, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
  handler = handled;
  const heard: Record<string, LiveServerMessage[]> = {};
  for (const who of Object.keys(VISITORS)) {
    const mine: LiveServerMessage[] = (heard[who] = []);
    const connection = await handled.connect(at(LIVE_PATH, who), { send: (text: string) => mine.push(JSON.parse(text) as LiveServerMessage) });
    if (connection instanceof Response) throw new Error(`Refused ${who}: ${connection.status}`);
    connection.receive(JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }));
  }
  await settle();
  const act = async (who: string, calls: unknown[]) => {
    const response = await handled.handle(at("/graview/ops", who, { method: "POST", body: JSON.stringify({ seq: -1, calls }) }));
    if (!response.ok) throw new Error(`${who}: ${response.status} ${await response.text()}`);
  };
  await act("olive", [{ name: "make-task", args: { label: "Plan the week" } }]);
  await act("pat", [{ name: "make-task", args: { label: "Call acct_olive9" } }]);
  const id = (store.graph.nodesOfKind("task" as never) as unknown as { id: string; label: string }[]).find((one) => one.label.startsWith("Call"))!.id;
  await act("pat", [{ name: "note-task", args: { id, note: "Ask user:acct_olive9 first" } }]);
  await act("pat", [{ name: "post-message", args: { room: "household", body: "I asked acct_olive9" } }]);
  await settle();
  const read = async (path: string, who: string) => (await handled.handle(at(path, who))).text();
  for (const who of Object.keys(VISITORS)) {
    served.set(`${who}\u0000the socket`, JSON.stringify(heard[who]));
    served.set(`${who}\u0000/graview/state`, await read("/graview/state", who));
    served.set(`${who}\u0000/graview/since`, await read("/graview/since?seq=-1", who));
    served.set(`${who}\u0000/graview/export`, await read("/graview/export", who));
  }
}, 60_000);

afterAll(async () => {
  await handler?.close();
});

describe("security and reliability fixes", () => {
  for (const seat of Object.keys(VISITORS)) {
    for (const door of DOORS) {
      it(`${door} keeps for the ${seat} seat a task whose text names a member, said as somebody`, () => {
        const text = served.get(`${seat}\u0000${door}`)!;
        expect(text).toBeDefined();
        const found = /acct_olive9/.exec(text);
        expect(found ? text.slice(Math.max(0, found.index - 80), found.index + 20) : undefined).toBeUndefined();
        expect(text).toMatch(/Call someone~[0-9a-f]{24}/);
        expect(text).toMatch(/I asked someone~[0-9a-f]{24}/);
      });
    }
  }
});
