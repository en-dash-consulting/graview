import { bindSchema, createMemoryAdapter, createSchema, defineApp, defineNode, nodeRef, type Principal } from "@graview/core";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { fileHooks, HOOKS_PER_APP, hostApi, SEAT_HEADERS, serveStore, type ServedStore } from "../../src/index.js";
import { boundSaid } from "../../src/seat-headers.js";

/**
 * THE HOST API (Graview HQ feature:f-n8n-node). A served store answers an
 * automation client — the n8n node — in plain HTTP: the acts a seat may run
 * with their arguments as JSON Schema, its records found, an act run, and
 * webhooks the client makes for itself in the shape Cloud's hooks API has.
 * A hook is sent each new message, each record made and each record
 * changed, as its owner sees them, signed with the secret it was given once.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), status: z.enum(["open", "done"]) }), plural: "Tasks" });
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([task, note]);
const { defineMutation } = bindSchema(schema);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label, status: "open" } as never);
  },
});
const finish = defineMutation("finish", {
  title: "Mark it done",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "done" });
  },
});
const addNote = defineMutation("add-note", {
  creates: ["note"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label } as never);
  },
});
const app = defineApp({
  name: "chores",
  schema,
  mutations: [addTask, finish, addNote],
  rooms: { household: { title: "Household" } },
  // Everybody sees and runs the tasks; only staff see the notes or add one.
  policy: { grants: [{ roles: "*", mutations: ["add-task", "finish", "post-message"] }, { roles: ["staff"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task"] }, { roles: ["staff"], kinds: ["note"] }] },
  version: 1,
});
const seed = { nodes: [{ id: "task:milk", kind: "task", label: "Buy milk", status: "open" }], edges: [] };
const ana: Principal = { kind: "human", id: "ana", name: "Ana", roles: ["guest"] };
const ben: Principal = { kind: "human", id: "ben", name: "Ben", roles: ["staff"] };
const as = (seat: Principal) => ({ "content-type": "application/json", [SEAT_HEADERS.seat]: seat.id!, [SEAT_HEADERS.roles]: (seat.roles ?? []).join(","), [SEAT_HEADERS.name]: seat.name! });

interface Delivery {
  readonly headers: Record<string, string | string[] | undefined>;
  readonly raw: string;
  readonly body: Record<string, unknown>;
}

let served: ServedStore<typeof schema> | undefined;
let receiver: Server | undefined;
let dir: string | undefined;
afterEach(async () => {
  await served?.close();
  served = undefined;
  await new Promise((done) => (receiver ? receiver.close(() => done(undefined)) : done(undefined)));
  receiver = undefined;
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

/** A webhook receiver on this machine: every delivery kept, answered with the status asked. */
async function receive(status: () => number = () => 200): Promise<{ readonly url: string; readonly got: Delivery[] }> {
  const got: Delivery[] = [];
  receiver = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", () => {
      got.push({ headers: request.headers, raw, body: JSON.parse(raw) as Record<string, unknown> });
      response.writeHead(status()).end();
    });
  });
  await new Promise((listening) => receiver!.listen(0, "127.0.0.1", () => listening(undefined)));
  const address = receiver.address() as { port: number };
  return { url: `http://127.0.0.1:${address.port}/hook`, got };
}

const until = async (holds: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!holds() && Date.now() < end) await new Promise((settle) => setTimeout(settle, 10));
};

async function serve(options: Parameters<typeof hostApi>[0] = {}) {
  served = await serveStore({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true, hostApi: hostApi(options) });
  return served.url;
}

const call = (url: string, seat: Principal, path: string, init: RequestInit = {}) => fetch(`${url}${path}`, { ...init, headers: { ...as(seat), ...(init.headers ?? {}) } });

describe("the host API on a served store", () => {
  it("lists the acts a seat may run with their arguments as JSON Schema, and none it may not", async () => {
    const url = await serve();
    const anas = (await (await call(url, ana, "/api/apps/chores/acts")).json()) as { acts: { name: string; schema: { properties: Record<string, unknown>; required: string[] } }[] };
    const names = anas.acts.map((act) => act.name);
    expect(names).toContain("add-task");
    expect(names).toContain("post-message");
    expect(names).not.toContain("add-note");
    expect(anas.acts.find((act) => act.name === "add-task")!.schema).toMatchObject({ type: "object", properties: { label: { type: "string" } }, required: ["label"] });
    const bens = (await (await call(url, ben, "/api/apps/chores/acts")).json()) as { acts: { name: string }[] };
    expect(bens.acts.map((act) => act.name)).toContain("add-note");
  });

  it("finds records by kind, words and exact values, as the seat sees them", async () => {
    const url = await serve();
    await call(url, ben, "/api/apps/chores/acts/add-note", { method: "POST", body: JSON.stringify({ args: { label: "The door code" } }) });
    const tasks = (await (await call(url, ana, "/api/apps/chores/records?kind=task")).json()) as { records: { id: string; label: string; fields: Record<string, unknown> }[]; total: number };
    expect(tasks.records).toEqual([{ id: "task:milk", kind: "task", label: "Buy milk", fields: { label: "Buy milk", status: "open" } }]);
    const words = (await (await call(url, ana, `/api/apps/chores/records?text=milk`)).json()) as { records: { id: string }[] };
    expect(words.records.map((record) => record.id)).toEqual(["task:milk"]);
    const none = (await (await call(url, ana, `/api/apps/chores/records?where=${encodeURIComponent(JSON.stringify({ status: "done" }))}`)).json()) as { total: number };
    expect(none.total).toBe(0);
    // A note is staff's: Ana is never told it is there.
    const anasNotes = (await (await call(url, ana, "/api/apps/chores/records?kind=note")).json()) as { total: number };
    expect(anasNotes.total).toBe(0);
    const bensNotes = (await (await call(url, ben, "/api/apps/chores/records?kind=note")).json()) as { total: number };
    expect(bensNotes.total).toBe(1);
  });

  it("runs an act as the seat and answers the records it touched, or the refusal in its own words", async () => {
    const url = await serve();
    const done = await call(url, ana, "/api/apps/chores/acts/finish", { method: "POST", body: JSON.stringify({ args: { id: "task:milk" } }) });
    expect(done.status).toBe(200);
    expect(((await done.json()) as { records: { id: string; fields: { status: string } }[] }).records).toEqual([expect.objectContaining({ id: "task:milk", fields: expect.objectContaining({ status: "done" }) })]);
    const refused = await call(url, ana, "/api/apps/chores/acts/add-note", { method: "POST", body: JSON.stringify({ args: { label: "x" } }) });
    expect(refused.status).toBe(404);
    expect(await refused.json()).toMatchObject({ error: "not_found" });
  });

  it("makes, lists, reads and removes a seat's own hooks, shows the secret once, and holds a seat to ten on an app", async () => {
    const url = await serve();
    const made = await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: "http://127.0.0.1:9/hook", events: ["record.changed"] }) });
    expect(made.status).toBe(201);
    const hook = (await made.json()) as { id: string; secret: string; events: string[]; app: { id: string } };
    expect(hook.id).toMatch(/^whk_/);
    expect(hook.secret).toMatch(/^whsec_/);
    expect(hook).toMatchObject({ events: ["record.changed"], app: { id: "chores" } });
    const listed = (await (await call(url, ana, "/api/hooks")).json()) as { hooks: Record<string, unknown>[] };
    expect(listed.hooks.map((one) => one["id"])).toEqual([hook.id]);
    expect(listed.hooks[0]).not.toHaveProperty("secret");
    // Ben sees none of Ana's, and may not remove one.
    expect(((await (await call(url, ben, "/api/hooks")).json()) as { hooks: unknown[] }).hooks).toEqual([]);
    expect((await call(url, ben, `/api/hooks/${hook.id}`, { method: "DELETE" })).status).toBe(404);
    expect((await call(url, ana, `/api/hooks/${hook.id}`)).status).toBe(200);
    expect((await call(url, ana, `/api/hooks/${hook.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await call(url, ana, `/api/hooks/${hook.id}`)).status).toBe(404);

    for (let n = 0; n < HOOKS_PER_APP; n += 1) expect((await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: `http://127.0.0.1:9/${n}` }) })).status).toBe(201);
    const over = await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: "http://127.0.0.1:9/over" }) });
    expect(over.status).toBe(409);
    expect(await over.json()).toMatchObject({ error: "too_many_here" });
    expect(((await (await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: "ftp://example.com/x" }) })).json()) as { error: string }).error).toBe("invalid_url");
    expect(((await (await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: "http://127.0.0.1:9/x", events: ["record.deleted"] }) })).json()) as { error: string }).error).toBe("invalid_events");
    expect((await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "elsewhere", url: "http://127.0.0.1:9/x" }) })).status).toBe(404);
  });

  /**
   * Three writes, three hooks. Each event is sent on its own (signed, then
   * posted, then retried on its own schedule), so the sender promises no
   * order between them: the receiver is held to the set of events and to
   * each one's body, never to the order they arrived in.
   */
  async function sendsThreeHooks(options: Parameters<typeof hostApi>[0] = {}): Promise<Delivery[]> {
    const { url: at, got } = await receive();
    const url = await serve(options);
    const hook = (await (await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: at, events: ["message.created", "record.created", "record.changed"] }) })).json()) as { id: string; secret: string };

    await call(url, ben, "/api/apps/chores/acts/post-message", { method: "POST", body: JSON.stringify({ args: { room: "household", body: "Dinner at 7" } }) });
    await call(url, ben, "/api/apps/chores/acts/add-task", { method: "POST", body: JSON.stringify({ args: { label: "Book the van" } }) });
    await call(url, ben, "/api/apps/chores/acts/finish", { method: "POST", body: JSON.stringify({ args: { id: "task:milk" } }) });
    // A note is staff's: Ana's hook is never sent it.
    await call(url, ben, "/api/apps/chores/acts/add-note", { method: "POST", body: JSON.stringify({ args: { label: "The door code" } }) });
    await until(() => got.length >= 3);
    await new Promise((settle) => setTimeout(settle, 100));

    expect(got.map((one) => one.body["type"]).sort()).toEqual(["message.created", "record.changed", "record.created"]);
    const of = (type: string) => got.find((one) => one.body["type"] === type)!;
    expect(of("message.created").body["message"]).toMatchObject({ room: "household", body: "Dinner at 7", author: "ben" });
    expect(of("record.created").body["record"]).toMatchObject({ kind: "task", label: "Book the van" });
    expect(of("record.changed").body).toMatchObject({ record: { id: "task:milk", fields: { status: "done" } }, changed: ["status"], before: { status: "open" }, by: { id: "ben" } });
    for (const one of got) {
      expect(one.headers["graview-webhook"]).toBe(hook.id);
      expect(String(one.headers["graview-delivery"])).toMatch(/^whd_/);
      expect(one.body["id"]).toBe(one.headers["graview-delivery"]);
      const [t, v1] = String(one.headers["graview-signature"]).split(",").map((part) => part.split("=")[1]);
      expect(v1).toBe(createHmac("sha256", hook.secret).update(`${t}.${one.raw}`).digest("hex"));
    }
    return got;
  }

  it("sends a hook each new message, record made and record changed, signed with its secret, as its owner sees them", async () => {
    await sendsThreeHooks();
  });

  it("holds a receiver to the hooks it was sent, not the order they arrived in", async () => {
    // The first delivery is held back until the other two have landed: the
    // arrival a loaded machine can give, which an order-bound check failed on.
    let first: (() => void) | undefined;
    let sent = 0;
    const got = await sendsThreeHooks({
      fetch: async (url, init) => {
        if (++sent === 1) await new Promise<void>((go) => (first = go));
        const answer = await fetch(url, init);
        if (sent === 3) first?.();
        return answer;
      },
    });
    expect(got.map((one) => one.body["type"])).not.toEqual(["message.created", "record.created", "record.changed"]);
  });

  it("sends a hook made by a seat bounded by another's sight only what the bound reads", async () => {
    const { url: at, got } = await receive();
    const url = await serve();
    // Ben is staff, bounded by Ana's sight: his hook is sent no note, as Ana's is not.
    const within = { [SEAT_HEADERS.within]: boundSaid({ kind: "human", id: "ana", roles: ["guest"] }) };
    const made = await call(url, ben, "/api/hooks", { method: "POST", headers: within, body: JSON.stringify({ app: "chores", url: at, events: ["record.created"] }) });
    expect(made.status).toBe(201);

    await call(url, ben, "/api/apps/chores/acts/add-note", { method: "POST", body: JSON.stringify({ args: { label: "The door code" } }) });
    await call(url, ben, "/api/apps/chores/acts/add-task", { method: "POST", body: JSON.stringify({ args: { label: "Book the van" } }) });
    await until(() => got.length >= 1);
    await new Promise((settle) => setTimeout(settle, 100));

    expect(got.map((one) => (one.body["record"] as { kind: string }).kind)).toEqual(["task"]);
  });

  it("keeps the hooks of two seats of one account on different credentials apart, each listed to its own and judged as its own", async () => {
    const one = await receive();
    const url = await serve();
    const on = (credential: string) => ({ [SEAT_HEADERS.credential]: credential });
    const made = await call(url, ana, "/api/hooks", { method: "POST", headers: on("grant:a"), body: JSON.stringify({ app: "chores", url: one.url, events: ["record.created"] }) });
    expect(made.status).toBe(201);
    await call(url, ana, "/api/hooks", { method: "POST", headers: on("grant:b"), body: JSON.stringify({ app: "chores", url: one.url, events: ["record.created"] }) });
    const listed = async (credential: string) => ((await (await call(url, ana, "/api/hooks", { headers: on(credential) })).json()) as { hooks: unknown[] }).hooks.length;
    expect(await listed("grant:a")).toBe(1);
    expect(await listed("grant:b")).toBe(1);
    expect(((await (await call(url, ana, "/api/hooks")).json()) as { hooks: unknown[] }).hooks).toEqual([]);

    await call(url, ana, "/api/apps/chores/acts/add-task", { method: "POST", body: JSON.stringify({ args: { label: "Book the van" } }) });
    await until(() => one.got.length >= 2);
    await new Promise((settle) => setTimeout(settle, 100));
    // Two owners, two judgings: each hook is sent once.
    expect(one.got).toHaveLength(2);
  });

  it("tries a failed delivery again under the same delivery id, and sends a removed hook nothing", async () => {
    let answers = 0;
    const { url: at, got } = await receive(() => (++answers === 1 ? 500 : 200));
    const url = await serve({ retriesMs: [20, 20] });
    const hook = (await (await call(url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: at, events: ["record.changed"] }) })).json()) as { id: string };
    await call(url, ana, "/api/apps/chores/acts/finish", { method: "POST", body: JSON.stringify({ args: { id: "task:milk" } }) });
    await until(() => got.length >= 2);
    expect(got.length).toBe(2);
    expect(got[1]!.headers["graview-delivery"]).toBe(got[0]!.headers["graview-delivery"]);

    await call(url, ana, `/api/hooks/${hook.id}`, { method: "DELETE" });
    await call(url, ana, "/api/apps/chores/acts/add-task", { method: "POST", body: JSON.stringify({ args: { label: "x" } }) });
    await new Promise((settle) => setTimeout(settle, 100));
    expect(got.length).toBe(2);
  });

  it("keeps hooks in a file beside the store that only this machine's user reads, so a restart still sends them", async () => {
    dir = mkdtempSync(join(tmpdir(), "graview-hooks-"));
    const path = join(dir, "hooks.json");
    const { url: at, got } = await receive();
    served = await serveStore({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true, hostApi: hostApi({ hooks: fileHooks(path) }) });
    await call(served.url, ana, "/api/hooks", { method: "POST", body: JSON.stringify({ app: "chores", url: at, events: ["record.changed"] }) });
    expect(statSync(path).mode & 0o077).toBe(0);
    await served.close();
    served = await serveStore({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true, hostApi: hostApi({ hooks: fileHooks(path) }) });
    await call(served.url, ana, "/api/apps/chores/acts/finish", { method: "POST", body: JSON.stringify({ args: { id: "task:milk" } }) });
    await until(() => got.length >= 1);
    expect(got.map((one) => one.body["type"])).toEqual(["record.changed"]);
  });

  it("is not answered by a store whose host did not turn it on", async () => {
    served = await serveStore({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true });
    expect((await call(served.url, ana, "/api/hooks")).status).toBe(404);
  });

  it("takes a loopback run's key as a bearer token, and hands it to no route", async () => {
    served = await serveStore({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true, ownOrigin: true, key: "k".repeat(32), hostApi: hostApi() });
    expect((await call(served.url, ana, "/api/apps")).status).toBe(401);
    const keyed = await call(served.url, ana, "/api/apps", { headers: { authorization: `Bearer ${"k".repeat(32)}` } });
    expect(keyed.status).toBe(200);
    expect(await keyed.json()).toMatchObject({ apps: [{ id: "chores", name: "chores" }] });
    expect((await call(served.url, ana, "/api/apps", { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
  });
});
