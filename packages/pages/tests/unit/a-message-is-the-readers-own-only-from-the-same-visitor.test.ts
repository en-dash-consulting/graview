import type { Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { saidByReader } from "../../src/asker-of-reader.js";

/*
 * A MESSAGE IS THE READER'S OWN ONLY FROM THE SAME VISITOR. Every signed-out
 * visitor is the one seat its host serves them as, so a message said from it
 * is said "You" only to the visitor who said it (`asker`).
 */
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const first: Principal = { ...seat, visitorKey: "first" };
const second: Principal = { ...seat, visitorKey: "second" };
const said = { author: "anonymous", asker: "visitor~first" };

describe("a message said from the seat signed-out visitors share", () => {
  it("is the reader's own only for the visitor who said it", () => {
    expect(saidByReader(said, first)).toBe(true);
    expect(saidByReader(said, second)).toBe(false);
    expect(saidByReader(said, seat)).toBe(false);
  });

  it("leaves a person signed in as they were", () => {
    expect(saidByReader({ author: "ann" }, { kind: "human", id: "ann", roles: [] })).toBe(true);
    expect(saidByReader({ author: "ann" }, { kind: "human", id: "bo", roles: [] })).toBe(false);
  });
});
