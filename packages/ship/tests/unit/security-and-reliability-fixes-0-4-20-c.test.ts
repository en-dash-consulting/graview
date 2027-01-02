import "@graview/core/serving";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { afterAll, describe, expect, it } from "vitest";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes (0.4.20).
 */

const PAT = "user:acct_123abc";
const MIA = "user:acct_mia42";
const AGENT = "agent:pats-helper-4411";
/** What no visitor seat is served: an account, the agent, or the agent's name as who made a change (a message keeps the name it was said with). */
const MARK = /acct_(123abc|mia42)|agent:pats|"name":"Quillwright"/;

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" } as never);
const schema = createSchema([person, task] as never) as unknown as AnySchema;
const { defineMutation } = bindSchema(schema as never);
const makeTask = defineMutation("make-task", {
  title: "Make a task",
  creates: ["task"],
  input: z.object({ label: z.string() }),
  apply(ctx: any, args: any) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label });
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
const patsAgent: Principal = { kind: "agent", id: AGENT, name: "Quillwright", roles: ["member"], onBehalfOf: pat };
const mia: Principal = { kind: "human", id: MIA, name: "Mia", roles: ["member"] };
const VISITORS: Record<string, Principal> = {
  "link, with the past": { kind: "human", id: "user:acct_yan55", name: "Yan", roles: [], linkVisitor: true, seesPast: true },
  "shared, with the past": { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one", seesPast: true },
};
const SEATS: Record<string, Principal> = { pat, patsAgent, mia, ...VISITORS };

const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, "content-type": "application/json" } });

const opened: { close(): Promise<void> }[] = [];
afterAll(async () => {
  for (const handler of opened) await handler.close();
});

async function hosted(peopleShown: boolean) {
  const app = defineApp({ name: "seats", schema, mutations: [makeTask, editTask] as never, policy: policyOf(peopleShown), rooms: { household: { title: "Household" } }, version: 1 } as never);
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: { nodes: [{ id: "person:pat", kind: "person", label: "Pat Member" }], edges: [] } as never,
    authorsApartKey: "app-secret",
    now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z`,
  } as never);
  bindPerson(store, pat, "person:pat", { author: hostSeat() });
  const handler = await createStoreHandler({ app: app as never, store: store as never, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
  opened.push(handler);
  const heard: Record<string, LiveServerMessage[]> = {};
  for (const who of Object.keys(VISITORS)) {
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
  await act("patsAgent", [{ name: "make-task", args: { label: "Water the plants" } }]);
  const taskId = (store.graph.nodesOfKind("task" as never) as unknown as { id: string }[])[0]!.id;
  await act("mia", [{ name: "edit-task", args: { id: taskId, label: "Water the plants today" } }]);
  await act("patsAgent", [{ name: "post-message", args: { room: "household", body: "I took the plants" } }]);
  await settle();
  const read = async (path: string, who: string, init?: RequestInit) => (await handler.handle(at(path, who, init))).text();
  return { store, heard, read };
}

describe("security and reliability fixes", () => {
  for (const peopleShown of [false, true]) {
    it(`serves a visitor served the past no account and no agent on any door${peopleShown ? ", where people are shown" : ""}`, async () => {
      const { store, heard, read } = await hosted(peopleShown);
      for (const [name, seat] of Object.entries(VISITORS)) {
        const doors: Record<string, string> = {
          "the socket": JSON.stringify(heard[name]),
          "/graview/state": await read("/graview/state", name),
          "/graview/state?whole=1": await read("/graview/state?whole=1", name),
          "/graview/since": await read("/graview/since?seq=-1", name),
          "/graview/export": await read("/graview/export", name),
          "/graview/here": await read("/graview/here?seq=-1", name, { method: "POST", body: JSON.stringify({ presence: { participant: "human:visitor:t9", stop: "/", hue: 1, at: new Date().toISOString() }, seq: -1 }) }),
          "seenBy: the log": JSON.stringify(store.seenBy(seat).log.all()),
          "seenBy: the snapshot": JSON.stringify(store.seenBy(seat).snapshot()),
        };
        for (const [door, text] of Object.entries(doors)) {
          const found = MARK.exec(text);
          expect(found ? text.slice(Math.max(0, found.index - 120), found.index + 30) : undefined, `${name}: ${door}`).toBeUndefined();
        }
        // Still served the past: the value since replaced is there.
        expect(doors["/graview/since"], name).toContain("Water the plants");
      }
    });
  }

  it("still serves a member the agent and whom it acted for", async () => {
    const { store } = await hosted(false);
    const op = store.seenBy(mia).log.all().find((one) => one.author.kind === "agent")!;
    expect(op.author.id).toBe(AGENT);
  });
});
