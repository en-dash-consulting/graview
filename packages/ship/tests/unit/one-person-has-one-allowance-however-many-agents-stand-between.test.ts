import type { Principal } from "@graview/core";
import { memoryFriction } from "@graview/core/friction";
import { memoryTold, type TellingDraft } from "@graview/core/told";
import { describe, expect, it } from "vitest";
import { frictionDoor, toldDoor } from "../../src/index.js";

/*
 * ONE PERSON, ONE ALLOWANCE. What people tell Graview and what they could
 * not do are each kept a few at a minute per person, and a person reached
 * through agents is that person: the allowance is theirs, and so is what
 * they told.
 */
const ada: Principal = { kind: "human", id: "ada", roles: ["member"] };
const through = (agents: number, person: Principal): Principal => {
  let seat = person;
  for (let at = 0; at < agents; at += 1) seat = { kind: "agent", id: `helper-${at}`, onBehalfOf: seat };
  return seat;
};
const draft: TellingDraft = { words: "mark these done", target: { on: "record", kind: "list", id: "week" }, decided: { type: "act", act: "finish", records: 2 }, outcome: "previewed" };
const post = (body: unknown) => JSON.stringify(body);

describe("one person's allowance", () => {
  it("to tell Graview is the same one however many agents stand between", async () => {
    const door = toldDoor({ store: memoryTold(), perMinute: 1 });
    expect((await door("POST", "", post({ telling: draft }), ada)).status).toBe(201);
    expect((await door("POST", "", post({ telling: draft }), through(1, ada))).status).toBe(429);
    expect((await door("POST", "", post({ telling: draft }), through(2, ada))).status).toBe(429);
    expect((await door("POST", "", post({ telling: draft }), through(3, ada))).status).toBe(429);
  });

  it("to say what they could not do is the same one however many agents stand between", async () => {
    const door = frictionDoor({ store: memoryFriction(), perMinute: 1 });
    const event = { event: { type: "search-miss", words: "invoices" } };
    expect((await door("POST", post(event), through(2, ada))).status).not.toBe(429);
    expect((await door("POST", post(event), ada)).status).toBe(429);
    expect((await door("POST", post(event), through(1, ada))).status).toBe(429);
  });

  it("is not another person's: two people through agents each have their own", async () => {
    const door = toldDoor({ store: memoryTold(), perMinute: 1 });
    expect((await door("POST", "", post({ telling: draft }), through(2, ada))).status).toBe(201);
    expect((await door("POST", "", post({ telling: draft }), through(2, { kind: "human", id: "bo" }))).status).toBe(201);
  });

  it("keeps what a person told through agents theirs to change", async () => {
    const store = memoryTold();
    const door = toldDoor({ store });
    expect((await door("POST", "", post({ telling: { ...draft, id: "tl-1" } }), through(2, ada))).status).toBe(201);
    expect((await door("PATCH", "/tl-1", post({ change: { rating: "up" } }), ada)).status).toBe(200);
    expect((await door("PATCH", "/tl-1", post({ change: { rating: "down" } }), through(2, { kind: "human", id: "bo" }))).status).toBe(404);
  });

  it("keeps what a person with no id told through agents nobody's to change", async () => {
    const store = memoryTold();
    const door = toldDoor({ store });
    expect((await door("POST", "", post({ telling: { ...draft, id: "tl-2" } }), through(2, { kind: "human" }))).status).toBe(201);
    expect((await door("PATCH", "/tl-2", post({ change: { rating: "up" } }), through(1, { kind: "human" }))).status).toBe(404);
    expect((await door("DELETE", "/tl-2", "", { kind: "human" })).status).toBe(404);
  });
});
