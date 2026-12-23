import { describe, expect, it } from "vitest";
import { isPlain, MOST_ACT, plainCopy } from "../../src/host/plain.js";
import { createGuestHost } from "../../src/host/session.js";
import { plainValues } from "../../src/host/asks.js";
import type { HostMessage } from "../../src/protocol.js";
import { committee, fair } from "./fair.js";

/**
 * WHAT A VIEW SENDS IS COPIED AS PLAIN DATA BEFORE IT IS JUDGED, shown to
 * the person or sent on.
 */
const within = (ms: number, run: () => void) => {
  const began = performance.now();
  run();
  expect(performance.now() - began).toBeLessThan(ms);
};
const many = (deep: number) => {
  let one: unknown = "x";
  for (let at = 0; at < deep; at += 1) one = [one, one, one, one];
  return one;
};

describe("plain data", () => {
  it("is names, lists, words, numbers, yes or no, and nothing", () => {
    expect([{}, Object.create(null), structuredClone({ a: 1 })].map(isPlain)).toEqual([true, true, true]);
    expect([[], null, "x", new Uint8Array(1), Object("x"), new Map(), new Date(), new ArrayBuffer(1)].some(isPlain)).toBe(false);
    const said = { label: "Pies", days: ["sat", null], at: { x: 1, open: true }, none: undefined };
    expect(plainCopy(said, MOST_ACT)!.value).toEqual(said);
    expect(plainCopy({ at: new Date() }, MOST_ACT)).toBeUndefined();
    expect(plainCopy({ n: 1n }, MOST_ACT)).toBeUndefined();
    const named = plainCopy(JSON.parse('{"__proto__":{"admin":true}}'), MOST_ACT)!.value as Record<string, unknown>;
    expect(named["admin"]).toBeUndefined();
    expect(Object.keys(named)).toEqual(["__proto__"]);
  });

  it("is refused at once where it is anything else, or more than it may be", () => {
    const bytes = new Uint8Array(30_000_000);
    const text = Object("x".repeat(30_000_000));
    within(200, () => {
      for (const one of [bytes, text, many(19), { label: bytes }, { label: new Array(4_000_000_000) }]) expect([plainValues(one), plainCopy(one, MOST_ACT)]).toEqual([undefined, undefined]);
    });
  });

  it("holds the longest text a record keeps and as many acts as one change may be", () => {
    const most = Array.from({ length: 100 }, (_, at) => ({ id: `stall:${at}`, note: "x".repeat(100_000), tags: Array.from({ length: 500 }, (_each, tag) => `t${tag}`) }));
    expect(plainCopy(most, MOST_ACT)!.value).toEqual(most);
  });
});

describe("an act from a view", () => {
  const acts = () => {
    const store = fair();
    const sent: HostMessage[] = [];
    const confirmed: unknown[] = [];
    const host = createGuestHost({ store: store as never, principal: committee, view: "home", nonce: "n", send: (message) => void sent.push(message), input: () => ({ nodes: [{ id: "stall:pies" }] }), confirm: (calls) => (confirmed.push(calls), Promise.resolve(true)) });
    const act = (args: unknown) => {
      host.receive({ nonce: "n", type: "act", id: 1, name: "edit-stall", args });
      return sent.filter((one) => one.type === "answer").at(-1);
    };
    return { act, store, confirmed };
  };

  it("is refused where its arguments are no plain data or more than an act takes, before the person or the store is asked", () => {
    const { act, store, confirmed } = acts();
    const before = store.log.all().length;
    within(1_000, () => {
      for (const args of [new Uint8Array(5_000_000), new Array(3), [new Uint8Array(5_000_000)], { id: "stall:pies", prices: { href: "/graview/files/a.csv", name: "a", type: "text/csv", bytes: 1, also: many(20) } }]) expect(act(args)).toMatchObject({ ok: false, reason: "malformed" });
    });
    expect(confirmed).toEqual([]);
    expect(store.log.all()).toHaveLength(before);
  });

  it("is applied as it was sent where it is plain", async () => {
    const { act, store } = acts();
    act({ id: "stall:pies", site: "https://pies.example/new" });
    await new Promise((after) => setTimeout(after, 0));
    expect(store.graph.getNode("stall:pies")).toMatchObject({ site: "https://pies.example/new" });
  });
});
