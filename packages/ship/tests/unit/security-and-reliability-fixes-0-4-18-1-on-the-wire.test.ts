import { bindSchema, createSchema, defineApp, defineNode, nodeRef, personaKind, Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes (0.4.18), on the wire.
 */

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const helper = personaKind({ people: "person" as never });
const schema = createSchema([person, task, helper] as never) as ReturnType<typeof createSchema>;
const { defineMutation } = bindSchema(schema);
const edit = defineMutation("edit", {
  title: "Edit a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const policy: Policy = {
  roles: ["owner", "member"],
  grants: [
    { roles: ["owner"], mutations: "*" },
    { roles: ["member"], mutations: ["edit", "graview:act-as", "graview:stop-acting-as"] },
  ],
};

const ACCOUNT = "acct-pat-7731";
const TAG = "pattag01";
const AGENT = "agent:pats-helper";
const pat: Principal = { kind: "human", id: ACCOUNT, name: "Pat Member", roles: ["member"] };
const patsAgent: Principal = { kind: "agent", id: AGENT, name: "Helper", roles: ["member"], onBehalfOf: pat };
const SEATS: Record<string, Principal> = {
  pat,
  olive: { kind: "human", id: "acct-olive-1", name: "Olive Owner", roles: ["owner"] },
  link: { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true },
  shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  noPast: { kind: "human", id: "acct-nopast", name: "Nell", roles: ["member"], seesPast: false },
};
const OTHERS = ["link", "shared", "noPast"] as const;

const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};
const at = (path: string, who: string) => new Request(`https://room.example${path}`, { headers: { authorization: who } });

async function hosted() {
  const app = defineApp({ name: "helpers", schema, mutations: [edit] as never, policy, version: 1 } as never);
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: {
      nodes: [
        { id: "person:pat", kind: "person", label: "Patricia" },
        { id: "t1", kind: "task", label: "One" },
        { id: "persona:helper", kind: "persona", name: "The Helper" },
      ],
      edges: [{ id: "own-helper", kind: "owner", from: "persona:helper", to: "person:pat" }],
    } as never,
    authorsApartKey: "app-secret",
  } as never);
  bindPerson(store, pat, "person:pat", { author: hostSeat() });
  const handler = await createStoreHandler({ app: app as never, store: store as never, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
  const heard: Record<string, LiveServerMessage[]> = {};
  for (const who of [...OTHERS, "pat"]) {
    const mine: LiveServerMessage[] = (heard[who] = []);
    const connection = await handler.connect(at(LIVE_PATH, who), { send: (text: string) => mine.push(JSON.parse(text) as LiveServerMessage) });
    if (connection instanceof Response) throw new Error(`Refused ${who}: ${connection.status}`);
    connection.receive(JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }));
    if (who === "pat") connection.receive(JSON.stringify({ t: "call", cid: "c1", calls: [{ name: "edit", args: { id: "t1", label: "One, by Pat" } }], batch: `batch:${TAG}:1` }));
  }
  await settle();
  store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: patsAgent });
  await settle();
  const read = async (path: string, who: string) => (await handler.handle(at(path, who))).text();
  return { handler, heard, read };
}

describe("security and reliability fixes, on the wire", () => {
  for (const who of OTHERS) {
    it(`serves ${who} who acts as a persona, and each change's batch, under no other seat's id`, async () => {
      const { handler, heard, read } = await hosted();
      const doors: Record<string, string> = {
        "the socket": JSON.stringify(heard[who]!.filter((one) => one.t !== "presence")),
        "/graview/state": await read("/graview/state", who),
        "/graview/since": await read("/graview/since?seq=-1", who),
        "/graview/export": await read("/graview/export", who),
      };
      expect(doors["/graview/state"]).toContain("The Helper");
      for (const [door, text] of Object.entries(doors)) {
        expect(text, door).not.toContain(AGENT);
        expect(text, door).not.toContain(TAG);
        expect(text, door).not.toContain(ACCOUNT);
      }
      await handler.close();
    });
  }

  it("serves the owner who acts as a persona as kept", async () => {
    const { handler, read } = await hosted();
    expect(await read("/graview/state", "olive")).toContain(AGENT);
    await handler.close();
  });
});
