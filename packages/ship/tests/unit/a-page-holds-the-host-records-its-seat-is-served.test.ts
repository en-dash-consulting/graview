import { hostWindowStateOf } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createStoreHandler, openRemote, type LiveSocketLike } from "../../src/runtime.js";
import { ada, compiledYours, FakeHost, record, storeOf } from "../support/host-kinds.js";

/*
 * A PAGE HOLDS THE HOST'S RECORDS ITS SEAT IS SERVED (Graview HQ
 * feature:f-host-backed-kinds), live: what the server sends after the
 * welcome is read on the page as the kind's records, a change the host
 * tells reaches it, a press of one of the host's acts goes to the server
 * and comes back read again, and a socket that drops leaves what it held
 * said as from before. The page never saves one of them.
 */

const tick = (ms = 5) => new Promise((done) => setTimeout(done, ms));

async function opened(host: FakeHost) {
  const app = compiledYours();
  const handler = await createStoreHandler({ app, store: storeOf(app), seatOf: () => ada, kindHost: host, kindHostName: "Graview Cloud" });
  const fetcher = ((url: string, init?: RequestInit) => handler.handle(new Request(url, init))) as typeof fetch;
  const fakes: (LiveSocketLike & { readyState: number })[] = [];
  const socket = (url: string): LiveSocketLike => {
    const fake: LiveSocketLike & { readyState: number } = {
      readyState: 0,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      send: (text) => void connected.then((connection) => connection.receive(text)),
      close(code = 1000, reason = "") {
        if (fake.readyState === 3) return;
        fake.readyState = 3;
        void connected.then((connection) => connection.close());
        setTimeout(() => fake.onclose?.({ code, reason }), 0);
      },
    };
    fakes.push(fake);
    const connected = handler
      .connect(new Request(url.replace(/^ws/, "http")), { send: (text) => setTimeout(() => fake.onmessage?.({ data: text }), 0), close: (code, reason) => fake.close(code, reason) })
      .then((connection) => {
        if (connection instanceof Response) throw new Error("refused");
        fake.readyState = 1;
        setTimeout(() => fake.onopen?.({}), 0);
        return connection;
      });
    return fake;
  };
  const remote = await openRemote({ app, url: "https://yours.example", principal: ada, fetch: fetcher, live: true, pollMs: 0, socket, backoff: () => 1000 });
  await tick(30);
  return { handler, remote, fakes };
}

describe("the host's records on a page served live", () => {
  it("are read as the kind's records, follow what the host tells, and are never saved", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const { handler, remote } = await opened(host);
    expect(remote.store.graph.nodesOfKind("app")).toEqual([{ id: "a1", kind: "app", name: "Ledger" }]);
    host.apps.set("ada", [record("a1", { name: "Ledger" }), record("a2", { name: "Garden" }, "1")]);
    await handler.hostChanged({ kind: "app" });
    await tick(20);
    expect(remote.store.graph.nodesOfKind("app" as never).map((node: { readonly id: string }) => node.id)).toEqual(["a1", "a2"]);
    expect(remote.store.graph.snapshot().nodes).toEqual([]);
    remote.close();
    await handler.close();
  });

  it("sends a press of one of the host's acts to the server, and reads its record again before the ack", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    host.answer = () => {
      host.apps.set("ada", [record("a1", { name: "Books" }, "2")]);
      return { ok: true, said: "Renamed Ledger to Books" };
    };
    const { handler, remote } = await opened(host);
    remote.store.apply({ name: "rename-app", args: { id: "a1", name: "Books" } });
    await remote.settled();
    await tick(20);
    expect(remote.store.graph.getNode("a1")).toEqual({ id: "a1", kind: "app", name: "Books" });
    expect(remote.store.log.all().map((op) => op.intent)).toEqual(["Renamed Ledger to Books"]);
    expect(host.asked.filter((one) => one.call.startsWith("act:"))).toHaveLength(1);
    // A refusal takes the line back.
    host.answer = () => ({ ok: false, refused: "You are the last owner." });
    const refused: string[] = [];
    remote.onRefusal((sentence) => refused.push(sentence));
    remote.store.apply({ name: "leave-app", args: { id: "a1" } });
    await remote.settled();
    await tick(20);
    expect(refused).toEqual(["You are the last owner."]);
    expect(remote.store.log.all()).toHaveLength(1);
    remote.close();
    await handler.close();
  });

  it("says what it holds is from before once the socket drops", async () => {
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const { handler, remote, fakes } = await opened(host);
    expect(hostWindowStateOf(remote.store.graph, "app")).toBeUndefined();
    fakes[0]!.close(1006, "gone");
    await tick(20);
    expect(hostWindowStateOf(remote.store.graph, "app")).toEqual({ stale: true });
    expect(remote.store.graph.count("app")).toBe(1);
    remote.close();
    await handler.close();
  });
});
