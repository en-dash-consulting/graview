import { bindSchema, createSchema, defineApp, defineNode, Store, type Policy, type Principal } from "@graview/core";
import { holdToLimits, jsonBytes } from "@graview/core/limits";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, historyFullFor, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";
import { hostApi } from "../../src/index.js";

/**
 * ONLY WHO MAY CHANGE THE APP IS TOLD HOW FULL ITS HISTORY IS (Graview HQ
 * feature:f-factory-agents-see-how-full). Once the log `graview serve`
 * keeps is three quarters of its limit, the answer to a change made by the
 * owner or an editor carries `historyFull`, the sentence `historyWords`
 * says, over HTTP and on the socket's ack. A viewer, a visitor, the seat
 * signed-out visitors share, a person on the link who is not a member and
 * a seat bounded by another's are never told it, and nobody is below three
 * quarters.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label });
  },
});
const rename = defineMutation("rename-note", {
  title: "Rename a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const policy: Policy = {
  roles: ["owner", "editor", "viewer"],
  grants: [
    { roles: ["owner", "editor"], mutations: "*" },
    // A viewer, a visitor and a person on the link may add a note, and change nothing else of the app.
    { roles: ["viewer"], mutations: ["add-note"] },
    { roles: "*", mutations: ["add-note"], visitors: true },
  ],
};
const app = defineApp({ name: "notes", schema, mutations: [add, rename], policy, version: 1 });
const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
const SEATS: Record<string, Principal> = {
  owner,
  editor: { kind: "human", id: "u:editor", roles: ["editor"] },
  viewer: { kind: "human", id: "u:viewer", roles: ["viewer"] },
  visitor: { kind: "visitor", id: "visitor:one" },
  shared: { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1" },
  link: { kind: "human", id: "u:link", roles: ["editor"], linkVisitor: true },
  bounded: { kind: "human", id: "u:owner", roles: ["owner"], boundBy: { kind: "human", id: "u:viewer", roles: ["viewer"] } },
};
const NEVER = ["viewer", "visitor", "shared", "link"] as const;

async function served(mayChangeTheApp?: (seat: Principal) => boolean) {
  const store = new Store({ schema, mutations: [add, rename], policy });
  // A history long enough that one more change moves it by well under a percent.
  for (let n = 0; n < 300; n++) store.apply({ name: "add-note", args: { label: `Note ${n}` } }, { author: owner });
  const handler = await createStoreHandler({ app, store, seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? SEATS.viewer!, ...(mayChangeTheApp ? { mayChangeTheApp } : {}), hostApi: hostApi() });
  const post = async (who: string, label: string) => {
    const response = await handler.handle(new Request("https://notes.example/graview/ops", { method: "POST", headers: { authorization: who, "content-type": "application/json" }, body: JSON.stringify({ calls: [{ name: "add-note", args: { label } }] }) }));
    expect(response.status).toBe(200);
    return (await response.json()) as { ops: unknown[]; historyFull?: string };
  };
  /** Holds the history to a limit it is `percent` of now. */
  const fill = (percent: number) => {
    const bytes = store.log.opsFrom(store.log.horizon).reduce((sum, op) => sum + jsonBytes(op), 0);
    holdToLimits(store, { tailBytes: Math.floor((bytes * 100) / percent) });
  };
  return { store, handler, post, fill };
}

describe("how full an app's history is, on the answer to a change through graview serve", () => {
  it("is told to the owner and an editor from three quarters of its limit", async () => {
    const { post, fill, store } = await served();
    await post("owner", "First");
    fill(50);
    expect((await post("owner", "x")).historyFull).toBeUndefined();
    fill(90);
    const told = await post("owner", "y");
    expect(told.historyFull).toMatch(/^This app's history is \d+ (bytes|KB) of its \d+ (bytes|KB) \(\d+%\)\. Write fewer, shorter changes until it is archived\.$/);
    expect(told.historyFull).toBe(historyFullFor(store as never, owner));
    expect((await post("editor", "z")).historyFull).toMatch(/^This app's history is/);
  });

  it("is never told to a viewer, a visitor, a shared seat or a person on the link, however full it is", async () => {
    const { post, fill } = await served();
    await post("owner", "First");
    fill(400);
    for (const who of NEVER) {
      const answer = await post(who, `By ${who}`);
      expect(answer.ops.length, who).toBeGreaterThan(0);
      expect(answer.historyFull, who).toBeUndefined();
      expect("historyFull" in answer, who).toBe(false);
    }
    // And the owner's answer just before or after theirs carries it still: nothing of it is kept for the next asker.
    expect((await post("owner", "Again")).historyFull).toMatch(/history is full/);
    expect((await post("viewer", "After")).historyFull).toBeUndefined();
  });

  it("is never told to a seat bounded by another's, nor where the host says the seat may not change the app", async () => {
    const { store, fill } = await served();
    store.apply({ name: "add-note", args: { label: "First" } }, { author: owner });
    fill(400);
    expect(historyFullFor(store as never, SEATS.bounded!)).toBeUndefined();
    expect(historyFullFor(store as never, SEATS.shared!, () => true)).toBeUndefined();
    expect(historyFullFor(store as never, SEATS.visitor!, () => true)).toBeUndefined();
    expect(historyFullFor(store as never, owner, () => false)).toBeUndefined();
    expect(historyFullFor(store as never, SEATS.viewer!, () => true)).toMatch(/history is full/);
  });

  it("is told to whom the host says may change the app, through createStoreHandler, and never to a visitor it names", async () => {
    const { post, fill } = await served((seat) => seat.id === "u:viewer" || seat.kind === "visitor");
    await post("owner", "First");
    fill(400);
    expect((await post("viewer", "By the viewer")).historyFull).toMatch(/history is full/);
    expect((await post("owner", "By the owner")).historyFull).toBeUndefined();
    expect((await post("visitor", "By a visitor")).historyFull).toBeUndefined();
  });

  it("rides the host API's act answer to the owner and not to a viewer", async () => {
    const { handler, post, fill } = await served();
    await post("owner", "First");
    fill(400);
    const act = async (who: string) => {
      const response = await handler.handle(new Request("https://notes.example/api/apps/notes/acts/add-note", { method: "POST", headers: { authorization: who, "content-type": "application/json" }, body: JSON.stringify({ args: { label: `Through the API by ${who}` } }) }));
      expect(response.status, who).toBe(200);
      return (await response.json()) as { ok: boolean; historyFull?: string };
    };
    expect((await act("owner")).historyFull).toMatch(/history is full/);
    for (const who of NEVER) expect("historyFull" in (await act(who)), who).toBe(false);
  });

  it("leaves the answer to a change that landed whole when the host's judgment throws", async () => {
    const { post, fill } = await served(() => {
      throw new Error("The host could not say.");
    });
    await post("owner", "First");
    fill(400);
    const answer = await post("owner", "Still landed");
    expect(answer.ops.length).toBeGreaterThan(0);
    expect(answer.historyFull).toBeUndefined();
  });

  it("is absent below three quarters for everybody", async () => {
    const { post, fill } = await served();
    await post("owner", "First");
    for (const who of ["owner", "editor", ...NEVER]) {
      // Each change moves it a little: held just short of three quarters of what it is now, before each.
      fill(74);
      expect((await post(who, `By ${who}`)).historyFull, who).toBeUndefined();
    }
  });

  it("rides the socket's ack to the owner and not to a viewer", async () => {
    const { handler, post, fill } = await served();
    await post("owner", "First");
    fill(400);
    const acks: Record<string, Extract<LiveServerMessage, { t: "ack" }>> = {};
    for (const who of ["owner", "viewer"]) {
      const heard: LiveServerMessage[] = [];
      const connection = await handler.connect(new Request(`https://notes.example${LIVE_PATH}`, { headers: { authorization: who } }), { send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) });
      if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
      await connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
      await connection.receive(JSON.stringify({ t: "call", cid: "c1", calls: [{ name: "add-note", args: { label: `Live ${who}` } }] }));
      for (let tries = 0; tries < 50 && !heard.some((message) => message.t === "ack"); tries++) await new Promise((settle) => setTimeout(settle, 1));
      acks[who] = heard.find((message) => message.t === "ack") as Extract<LiveServerMessage, { t: "ack" }>;
    }
    expect(acks.owner?.historyFull).toMatch(/history is full/);
    expect(acks.viewer).toBeDefined();
    expect(acks.viewer!.historyFull).toBeUndefined();
  });
});
