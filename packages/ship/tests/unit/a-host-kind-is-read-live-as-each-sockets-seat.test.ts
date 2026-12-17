import { describe, expect, it, vi } from "vitest";
import { compileDocument } from "@graview/core/check";
import type { AnySchema, GraviewApp } from "@graview/core";
import { createStoreHandler, HOST_DOOR_PATH, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";
import { ada, bo, compiledYours, FakeHost, record, SEATS, storeOf, yours } from "../support/host-kinds.js";

/*
 * A KIND THE HOST KEEPS IS READ LIVE AS EACH SOCKET'S SEAT (Graview HQ
 * feature:f-host-backed-kinds). Each socket is sent its own seat's window
 * after the welcome, never inside it; when the host says something changed,
 * every open socket reads it again as its own seat and is sent only what
 * changed by version; a host that is slow leaves the app's own records
 * served and names the kind it could not reach; and one of the host's acts
 * is acked with its record already read again for the seat that pressed.
 */

const at = (path: string, who: string) => new Request(`https://yours.example${path}`, { headers: { authorization: who } });
const settle = async () => {
  for (let tries = 0; tries < 30; tries++) await new Promise((done) => setTimeout(done, 1));
};

async function handlerWith(host: FakeHost) {
  const app = compiledYours();
  return createStoreHandler({ app, store: storeOf(app), seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? ada, kindHost: host, kindHostName: "Graview Cloud" });
}

async function socket(handler: Awaited<ReturnType<typeof handlerWith>>, who: string) {
  const heard: LiveServerMessage[] = [];
  const connection = await handler.connect(at(LIVE_PATH, who), { send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) });
  if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
  connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
  await settle();
  return { heard, connection, host: () => heard.filter((message): message is Extract<LiveServerMessage, { t: "host" }> => message.t === "host") };
}

describe("a kind the host keeps, on the live wire", () => {
  it("is sent each socket's own seat's window after its welcome, and never another seat's", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger", secret: "s1" })]);
    host.apps.set("bo", [record("b1", { name: "Bo's", secret: "s2" })]);
    const handler = await handlerWith(host);
    const forAda = await socket(handler, "ada");
    const forBo = await socket(handler, "bo");
    expect(forAda.heard[0]!.t).toBe("welcome");
    expect(forAda.host()).toEqual([{ t: "host", kind: "app", whole: true, records: [record("a1", { name: "Ledger", secret: "s1" })] }]);
    // Bo is a guest: the secret is cleared, and nothing of Ada's reaches him.
    expect(forBo.host()).toEqual([{ t: "host", kind: "app", whole: true, records: [record("b1", { name: "Bo's" })] }]);
    expect(JSON.stringify(forBo.heard)).not.toContain("Ledger");
    // The welcome carries none of the host's records.
    expect(JSON.stringify(forAda.heard[0])).not.toContain("Ledger");
  });

  it("reads again as each socket's seat when the host says something changed, and sends only what changed", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" }), record("a2", { name: "Garden" })]);
    host.apps.set("bo", [record("b1", { name: "Bo's" })]);
    const handler = await handlerWith(host);
    const forAda = await socket(handler, "ada");
    const forBo = await socket(handler, "bo");
    host.apps.set("ada", [record("a1", { name: "Books" }, "2"), record("a2", { name: "Garden" })]);
    await handler.hostChanged({ kind: "app" });
    expect(forAda.host().at(-1)).toEqual({ t: "host", kind: "app", records: [record("a1", { name: "Books" }, "2")] });
    // Nothing of Bo's changed: he is sent nothing.
    expect(forBo.host()).toHaveLength(1);
    // Records named, read again: one now gone for her.
    host.apps.set("ada", [record("a1", { name: "Books" }, "2")]);
    await handler.hostChanged({ kind: "app", ids: ["a2"], seat: ada });
    expect(forAda.host().at(-1)).toEqual({ t: "host", kind: "app", records: [], gone: ["a2"] });
    expect(host.asked.filter((one) => one.call === "read").map((one) => one.seat)).toEqual(["ada"]);
  });

  it("leaves the app's own records served when the host is slow, and names the kind it could not reach", async () => {
    const host = new FakeHost();
    host.slow = true;
    const handler = await handlerWith(host);
    handler.store.applyAll([{ name: "add-pin", args: { note: "hello" } }], { author: ada });
    const forAda = await socket(handler, "ada");
    const welcome = forAda.heard[0] as Extract<LiveServerMessage, { t: "welcome" }>;
    expect(JSON.stringify(welcome.state)).toContain("hello");
    await new Promise((done) => setTimeout(done, 120));
    expect(forAda.host()).toEqual([{ t: "host", kind: "app", records: [], unreached: "Couldn't reach Graview Cloud for your apps." }]);
  });

  it("acks one of the host's acts with its record already read again for the seat that pressed", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    host.answer = () => {
      host.apps.set("ada", [record("a1", { name: "Books" }, "2")]);
      return { ok: true, said: "Renamed Ledger to Books" };
    };
    const handler = await handlerWith(host);
    const forAda = await socket(handler, "ada");
    forAda.connection.receive(JSON.stringify({ t: "call", cid: "c1", batch: "batch:t:1", calls: [{ name: "rename-app", args: { id: "a1", name: "Books" } }] }));
    await settle();
    const after = forAda.heard.slice(forAda.heard.findIndex((message) => message.t === "host") + 1).map((message) => message.t);
    expect(after).toEqual(["host", "ack"]);
    expect(forAda.host().at(-1)).toEqual({ t: "host", kind: "app", records: [record("a1", { name: "Books" }, "2")] });
    const ack = forAda.heard.find((message) => message.t === "ack") as Extract<LiveServerMessage, { t: "ack" }>;
    expect(ack.ops[0]).toMatchObject({ intent: "Renamed Ledger to Books", primitives: [], hostActed: { kind: "app", act: "rename-app" } });
  });

  it("is answered to a page that polls, as its seat", async () => {
    const host = new FakeHost();
    host.apps.set("bo", [record("b1", { name: "Bo's", secret: "s2" })]);
    const handler = await handlerWith(host);
    const answered = (await (await handler.handle(at(HOST_DOOR_PATH, "bo"))).json()) as { parts: unknown };
    expect(answered.parts).toEqual([{ kind: "app", whole: true, records: [record("b1", { name: "Bo's" })] }]);
    void bo;
  });

  it("reads open sockets again every while, so a change the host did not tell arrives", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      const host = new FakeHost();
      host.rereadEveryMs = 60_000;
      host.apps.set("ada", [record("a1", { name: "Ledger" })]);
      const handler = await handlerWith(host);
      const forAda = await socket(handler, "ada");
      host.apps.set("ada", [record("a1", { name: "Books" }, "2")]);
      await vi.advanceTimersByTimeAsync(60_000);
      await settle();
      expect(forAda.host().at(-1)).toEqual({ t: "host", kind: "app", records: [record("a1", { name: "Books" }, "2")] });
      await handler.close();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a kind the host keeps, read again and acted on", () => {
  it("is sent whole again once the host is reached after it could not be, so the page stops saying so", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const handler = await handlerWith(host);
    const forAda = await socket(handler, "ada");
    host.slow = true;
    await handler.hostChanged({ kind: "app" });
    expect(forAda.host().at(-1)?.unreached).toBeDefined();
    host.slow = false;
    await handler.hostChanged({ kind: "app" });
    expect(forAda.host().at(-1)).toEqual({ t: "host", kind: "app", whole: true, records: [record("a1", { name: "Ledger" })] });
  });

  it("never puts back what a press changed with a read begun before it", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const handler = await handlerWith(host);
    const forAda = await socket(handler, "ada");
    // A read of the whole window that is slow to come back, as it stood when it was asked.
    const find = host.find.bind(host);
    host.find = async (seat) => {
      const asked = await find(seat);
      await new Promise((done) => setTimeout(done, 25));
      return asked;
    };
    host.answer = () => {
      host.apps.set("ada", [record("a1", { name: "Books" }, "2")]);
      return { ok: true };
    };
    const reading = handler.hostChanged({ kind: "app" });
    forAda.connection.receive(JSON.stringify({ t: "call", cid: "c1", batch: "batch:t:1", calls: [{ name: "rename-app", args: { id: "a1", name: "Books" } }] }));
    await reading;
    await new Promise((done) => setTimeout(done, 80));
    const lastOfA1 = forAda.host().flatMap((message) => message.records.filter((one) => one.id === "a1")).at(-1);
    expect(lastOfA1).toEqual(record("a1", { name: "Books" }, "2"));
  });

  it("asks the host once for a change sent again while the host is still answering it", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const act = host.act.bind(host);
    host.act = async (...args: Parameters<FakeHost["act"]>) => {
      await new Promise((done) => setTimeout(done, 25));
      return act(...args);
    };
    const handler = await handlerWith(host);
    const first = await socket(handler, "ada");
    const again = await socket(handler, "ada");
    const call = { t: "call", batch: "batch:t:2", calls: [{ name: "rename-app", args: { id: "a1", name: "Books" } }] };
    first.connection.receive(JSON.stringify({ ...call, cid: "c1" }));
    again.connection.receive(JSON.stringify({ ...call, cid: "c1" }));
    await new Promise((done) => setTimeout(done, 80));
    await settle();
    expect(host.asked.filter((one) => one.call.startsWith("act:"))).toHaveLength(1);
    expect(handler.store.log.all().filter((op) => op.hostActed !== undefined)).toHaveLength(1);
    expect(again.heard.some((message) => message.t === "ack")).toBe(true);
  });

  it("keeps a change whose host did not answer in time, to be sent again as it was, never refused for a second press", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const act = host.act.bind(host);
    host.act = async (...args: Parameters<FakeHost["act"]>) => {
      await new Promise((done) => setTimeout(done, 120));
      return act(...args);
    };
    const handler = await handlerWith(host);
    const forAda = await socket(handler, "ada");
    forAda.connection.receive(JSON.stringify({ t: "call", cid: "c1", batch: "batch:t:3", calls: [{ name: "rename-app", args: { id: "a1", name: "Books" } }] }));
    await new Promise((done) => setTimeout(done, 100));
    expect(forAda.heard.find((message) => message.t === "refused")).toMatchObject({ reason: "unavailable" });
    expect(handler.store.log.all().filter((op) => op.hostActed !== undefined)).toHaveLength(0);
  });

  it("sends a socket that says hello again its window whole", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const handler = await handlerWith(host);
    const forAda = await socket(handler, "ada");
    forAda.connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
    await settle();
    expect(forAda.host()).toHaveLength(2);
    expect(forAda.host().at(-1)).toEqual({ t: "host", kind: "app", whole: true, records: [record("a1", { name: "Ledger" })] });
  });
});

describe("a handler handed a host", () => {
  it("is refused for an app that keeps a kind there and was not compiled under the host's own mark for it, and the host is asked nothing", async () => {
    const host = new FakeHost();
    // An app that keeps no kind in its host needs none: it is served, and the host is never asked.
    const unmarked = compileDocument({ ...(yours as object), kinds: { pin: { fields: { note: { type: "string" } } } }, acts: {}, policy: undefined });
    if (!unmarked.ok) throw new Error(JSON.stringify(unmarked.findings));
    const app = unmarked.app as GraviewApp<AnySchema>;
    const plain = await createStoreHandler({ app, store: storeOf(app), seatOf: () => ada, kindHost: host });
    await socket(plain, "ada");
    expect((await (await plain.handle(at(HOST_DOOR_PATH, "ada"))).json()) as unknown).toEqual({ parts: [] });
    // The marked app's data, built again, is not marked either.
    const copy = { ...compiledYours() };
    await expect(createStoreHandler({ app: copy, store: storeOf(copy), seatOf: () => ada, kindHost: host })).rejects.toThrow(/mark/);
    expect(host.asked).toEqual([]);
  });
});
