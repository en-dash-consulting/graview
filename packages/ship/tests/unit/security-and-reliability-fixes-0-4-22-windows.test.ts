import { describe, expect, it } from "vitest";
import { Host, keeper, ledger, PORTS, reader } from "../support/windowed-ledger.js";

/*
 * Security and reliability fixes.
 */

function peerOf(host: Host, key: string) {
  return { ...host.protocol.open(key, "page"), said: [] as Record<string, unknown>[], closedWith: undefined as number | undefined, send(text: string) { this.said.push(JSON.parse(text)); }, close(code?: number) { this.closedWith = code; } };
}

describe.each(PORTS)("a page on windows, through %s", (_, makePort) => {
  it("resets a page for another seat before it opens a window, and makes nothing it sent before", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    host.seats.set("tab", keeper);
    const peer = peerOf(host, "tab");
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    host.seats.set("tab", reader);
    host.protocol.rebound([peer]);
    expect(peer.said.map((one) => one["t"])).toEqual(["welcome", "reset"]);
    const head = store.head;
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "a", batch: "batch:tab:1", calls: [{ name: "relabel", args: { id: "task-0000", label: "Sent before" } }] }));
    expect(peer.said.at(-1)).toMatchObject({ t: "refused", cid: "a", reason: "unavailable" });
    expect(store.head).toBe(head);
  });

  it("resets a page welcomed as one seat that acts as another, and makes nothing it sent before", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    host.seats.set("tab", keeper);
    const peer = peerOf(host, "tab");
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    host.seats.set("tab", reader);
    const head = store.head;
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "a", batch: "batch:tab:1", calls: [{ name: "relabel", args: { id: "task-0000", label: "Sent before" } }] }));
    expect(peer.said.slice(1).map((one) => [one["t"], one["cid"]])).toEqual([
      ["reset", undefined],
      ["refused", "a"],
    ]);
    expect(store.head).toBe(head);
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "b", batch: "batch:tab:2", calls: [{ name: "relabel", args: { id: "task-0000", label: "As the reader" } }] }));
    expect(peer.said.at(-1)).toMatchObject({ t: "ack", cid: "b" });
  });

  it("resets a page whose seat changed without waiting on it", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    host.seats.set("tab", keeper);
    const peer = peerOf(host, "tab");
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    await host.protocol.receive(peer, JSON.stringify({ t: "open", wid: "s", window: { window: "list", kind: "secret", limit: 10 } }));
    expect(peer.said.at(-1)).toMatchObject({ t: "window", wid: "s" });
    host.seats.set("tab", reader);
    const before = peer.said.length;
    store.applyAll([{ name: "relabel", args: { id: "secret-vault", label: "Changed" } }], { author: keeper });
    expect(peer.said.slice(before).map((one) => one["t"])).toEqual(["reset"]);
    const gone = peerOf(host, "gone");
    host.seats.set("gone", keeper);
    await host.protocol.receive(gone, JSON.stringify({ t: "hello", windows: 1 }));
    await host.protocol.receive(gone, JSON.stringify({ t: "open", wid: "s", window: { window: "list", kind: "secret", limit: 10 } }));
    host.seats.delete("gone");
    store.applyAll([{ name: "relabel", args: { id: "secret-payroll", label: "Changed" } }], { author: keeper });
    expect(gone.said.at(-1)).toMatchObject({ t: "error", reopen: true });
    expect(gone.closedWith).toBe(4000);
  });

  it("answers a page whose own act changes its seat, and then resets it", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    host.seats.set("tab", keeper);
    const peer = peerOf(host, "tab");
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    await host.protocol.receive(peer, JSON.stringify({ t: "open", wid: "t", window: { window: "list", kind: "task", limit: 5 } }));
    const head = store.head;
    const get = host.seats.get.bind(host.seats);
    host.seats.get = (key) => (key === "tab" && store.head !== head ? reader : get(key));
    const before = peer.said.length;
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "a", batch: "batch:tab:1", calls: [{ name: "relabel", args: { id: "task-0000", label: "Mine" } }] }));
    expect(peer.said.slice(before).map((one) => [one["t"], one["cid"]])).toEqual([
      ["ack", "a"],
      ["reset", undefined],
    ]);
    expect(store.recordOf("task-0000")?.node).toMatchObject({ label: "Mine" });
  });
});
