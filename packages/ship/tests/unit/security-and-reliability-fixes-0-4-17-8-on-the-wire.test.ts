import { createSchema, defineApp, defineNode, Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";

/*
 * Security and reliability fixes (0.4.17), on the wire.
 */

const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([task]);
const TALK = ["post-message", "edit-message", "remove-message", "keep-ai-turn", "share-conversation", "settle-ai-turn", "graview:resolve-thread", "graview:archive-thread"];
const policy: Policy = {
  roles: ["owner", "member"],
  grants: [
    { roles: ["owner"], mutations: "*" },
    { roles: ["member"], mutations: TALK },
  ],
};

const ACCOUNT = "acct-pat-7731";
const TAG = "pattag01";
const pat: Principal = { kind: "human", id: ACCOUNT, name: "Pat Member", roles: ["member"] };
const patsAi: Principal = { kind: "agent", id: "agent:graview-ai", name: "Graview AI", roles: ["member"], onBehalfOf: pat };
const olive: Principal = { kind: "human", id: "acct-olive-1", name: "Olive Owner", roles: ["owner"] };
const SEATS: Record<string, Principal> = {
  pat,
  olive,
  link: { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true },
  shared: { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  noPast: { kind: "human", id: "acct-nopast", name: "Nell", roles: [], seesPast: false },
};
const STRANGERS = ["link", "shared", "noPast"] as const;

const settle = async () => {
  for (let tries = 0; tries < 40; tries++) await new Promise((done) => setTimeout(done, 1));
};
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://room.example${path}`, { ...init, headers: { authorization: who, ...(init.body ? { "content-type": "application/json" } : {}) } });

async function hosted() {
  const app = defineApp({ name: "talk", schema, mutations: [], policy, version: 1, rooms: { household: { title: "Household" } } } as never);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: [{ id: "t0", kind: "task", label: "Seeded" }], edges: [] } as never, authorsApartKey: "app-secret" } as never);
  const handler = await createStoreHandler({ app: app as never, store: store as never, seatOf: (request: Request) => SEATS[request.headers.get("authorization") ?? ""]! } as never);
  const open = async (who: string) => {
    const heard: LiveServerMessage[] = [];
    const connection = await handler.connect(at(LIVE_PATH, who), { send: (text: string) => heard.push(JSON.parse(text) as LiveServerMessage) });
    if (connection instanceof Response) throw new Error(`Refused ${who}: ${connection.status}`);
    connection.receive(JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }));
    await settle();
    return { heard, connection };
  };
  const sockets = Object.fromEntries(await Promise.all(STRANGERS.map(async (who) => [who, await open(who)] as const)));
  const pats = await open("pat");
  let cid = 0;
  const call = async (calls: unknown[]) => {
    pats.connection.receive(JSON.stringify({ t: "call", cid: `c${++cid}`, calls, batch: `batch:${TAG}:${cid}` }));
    await settle();
  };
  const messages = () => store.graph.nodesOfKind("message" as never) as unknown as Record<string, unknown>[];
  const said = (body: string) => messages().find((one) => one["body"] === body)!;
  await call([{ name: "post-message", args: { room: "household", body: "Hello from Pat" } }]);
  await call([{ name: "post-message", args: { room: "household", body: "Second thread by Pat" } }]);
  await call([{ name: "graview:resolve-thread", args: { id: said("Hello from Pat")["id"] } }]);
  await call([{ name: "graview:archive-thread", args: { id: said("Second thread by Pat")["id"] } }]);
  store.apply({ name: "post-message", args: { room: "household", body: "Pat's agent says hello" } } as never, { author: patsAi });
  store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "Pat asks the AI", answer: "The AI answers", door: "menu", interaction: "int-pat-1", batches: [`batch:${TAG}:3`], entry: JSON.stringify({ by: { id: ACCOUNT }, tag: TAG }) } } as never, { author: patsAi });
  await call([{ name: "share-conversation", args: { id: said("Pat asks the AI")["id"], with: "everyone" } }]);
  await settle();
  const read = async (path: string, who: string, init?: RequestInit) => {
    const response = await handler.handle(at(path, who, init));
    expect(response.status).toBeLessThan(300);
    return response.text();
  };
  const doors = async (who: string): Promise<Record<string, string>> => ({
    "the socket's welcome": JSON.stringify(sockets[who]?.heard.filter((one) => one.t === "welcome") ?? []),
    "the socket's ops": JSON.stringify(sockets[who]?.heard.filter((one) => one.t === "ops") ?? []),
    "/graview/state": await read("/graview/state", who),
    "/graview/state?whole=1": await read("/graview/state?whole=1", who),
    "/graview/since": await read("/graview/since?seq=-1", who),
    "/graview/export": await read("/graview/export", who),
    // The changes a poll is answered with; who is here is the presence's.
    "/graview/here": JSON.stringify((JSON.parse(await read("/graview/here", who, { method: "POST", body: JSON.stringify({ presence: { participant: `human:${who}:poll`, hue: 2, stop: "/" }, seq: -1 }) })) as { ops: unknown }).ops),
  });
  return { store, handler, open, doors };
}

describe("security and reliability fixes, on the wire", () => {
  for (const who of STRANGERS) {
    it(`serves ${who} no member's account or client tag on a room's messages, at every door`, async () => {
      const { doors, handler } = await hosted();
      const served = await doors(who);
      expect(served["/graview/state"]).toContain("Hello from Pat");
      expect(served["/graview/state"]).toContain("Pat Member");
      for (const [door, text] of Object.entries(served)) {
        expect(text, door).not.toContain(ACCOUNT);
        expect(text, door).not.toContain(TAG);
      }
      await handler.close();
    });

    it(`serves ${who} no member's account after the log is compacted`, async () => {
      const { store, handler, open } = await hosted();
      const compacting = store as unknown as { checkpoint(options: object): unknown; compact(checkpoint: unknown): unknown };
      compacting.compact(compacting.checkpoint({ seq: Math.max(1, store.log.length - 2), keepDays: 0, keepOps: 0 }));
      const late = await open(who);
      for (const text of [JSON.stringify(late.heard.filter((one) => one.t !== "presence")), await (await handler.handle(at("/graview/state", who))).text(), await (await handler.handle(at("/graview/export", who))).text()]) {
        expect(text).toContain("Hello from Pat");
        expect(text).not.toContain(ACCOUNT);
        expect(text).not.toContain(TAG);
      }
      await handler.close();
    });
  }

  it("serves the owner the ids as kept", async () => {
    const { handler } = await hosted();
    const text = await (await handler.handle(at("/graview/state", "olive"))).text();
    expect(text).toContain(ACCOUNT);
    expect(text).toContain(`batch:${TAG}:3`);
    await handler.close();
  });
});
