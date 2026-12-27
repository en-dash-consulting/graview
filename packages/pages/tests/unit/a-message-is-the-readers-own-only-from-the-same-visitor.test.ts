import { visitorAskerOf, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { saidByReader } from "../../src/asker-of-reader.js";

/*
 * A MESSAGE IS THE READER'S OWN ONLY FROM THE SAME VISITOR. Every signed-out
 * visitor is the one seat its host serves them as, so a message said from it
 * is said "You" only to the visitor who said it (`asker`) — whether or not
 * the seat has an id of its own — and a visitor no other shares, with no
 * key, is their own by their id.
 */
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const first: Principal = { ...seat, visitorKey: "first" };
const second: Principal = { ...seat, visitorKey: "second" };
const said = { author: "anonymous", asker: visitorAskerOf(first)! };

describe("a message said from the seat signed-out visitors share", () => {
  it("is the reader's own only for the visitor who said it", () => {
    expect(saidByReader(said, first)).toBe(true);
    expect(saidByReader(said, second)).toBe(false);
    expect(saidByReader(said, seat)).toBe(false);
  });

  it("is the reader's own on a seat with no id of its own, said as its kind", () => {
    const idless: Principal = { kind: "human", roles: [], shared: true, visitorKey: "first" };
    const mine = { author: "human", asker: visitorAskerOf(idless)! };
    expect(saidByReader(mine, idless)).toBe(true);
    expect(saidByReader(mine, { kind: "human", roles: [], shared: true, visitorKey: "second" })).toBe(false);
    expect(saidByReader(mine, { kind: "human", roles: [], shared: true })).toBe(false);
  });

  it("leaves a person signed in as they were", () => {
    expect(saidByReader({ author: "ann" }, { kind: "human", id: "ann", roles: [] })).toBe(true);
    expect(saidByReader({ author: "ann" }, { kind: "human", id: "bo", roles: [] })).toBe(false);
  });
});

describe("a message said by a visitor no other shares, with no key", () => {
  const visitor: Principal = { kind: "visitor", id: "form:abc", roles: ["visitor"] };

  it("is their own by their id", () => {
    expect(saidByReader({ author: "form:abc", asker: visitorAskerOf(visitor)! }, visitor)).toBe(true);
    expect(saidByReader({ author: "form:abc", asker: visitorAskerOf(visitor)! }, { kind: "visitor", id: "form:xyz", roles: ["visitor"] })).toBe(false);
  });
});

describe("a message a visitor said in an earlier version, on a page handed the whole graph", () => {
  it("is still the reader's own only for the visitor who said it", () => {
    const earlier = { author: "anonymous", asker: "visitor~first" };
    expect(saidByReader(earlier, first)).toBe(true);
    expect(saidByReader(earlier, second)).toBe(false);
    expect(saidByReader(earlier, { kind: "human", id: "visitor~first", roles: [] })).toBe(false);
  });
});
