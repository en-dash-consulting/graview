import { describe, expect, it } from "vitest";
import { advisoryVoterOf, signedOutSeat } from "../../src/mutations/vote-suggestion.js";
import { chainMade, chainOf, MOST_AGENTS, NO_SEAT, personKeyOf, unbounded, withValidProfile } from "../../src/permissions/policy.js";
import { rolesIn } from "../../src/permissions/conditions/held-in.js";
import type { Principal } from "../../src/permissions/types.js";
import { toldProgress } from "../../src/storage/migration-hold.js";
import { keptAuthor, keptKindsSeat } from "../../src/store/common.js";
import { nameOfAuthor } from "../../src/who.js";
import { visitorsApart } from "../../src/visitors-apart.js";
import { ownTold, tellingOf, agreedLessons, type Telling, type TellingDraft } from "../../src/told.js";
import { frictionEvent, frictionOf, ownFriction } from "../../src/friction.js";
import { toucherOf } from "../../src/graph/touched.js";

/*
 * A CHAIN OF AGENTS IS READ AT MOST SIXTEEN SEATS DEEP, EVERYWHERE. Each
 * check that reads whom a seat acts for reads it through `chainOf`,
 * `personOf`, `anyInChain` or `chainMade`: a chain deeper than
 * `MOST_AGENTS`, or one that comes back to a seat in it, is read as the
 * least it could be — nobody's member, nobody in particular, told nothing,
 * kept as too deep — and is never walked further. A person reached through
 * agents is that person, however many stand between.
 */
const ada: Principal = { kind: "human", id: "ada", roles: ["owner"] };
const through = (agents: number, person: Principal, extra: Partial<Principal> = {}): Principal => {
  let seat = person;
  for (let at = 0; at < agents; at += 1) seat = { kind: "agent", id: `helper-${at}`, ...extra, onBehalfOf: seat };
  return seat;
};
/** Two agents, each acting for the other. */
const circling = (): Principal => {
  const one = { kind: "agent", id: "one" } as { kind: "agent"; id: string; onBehalfOf?: Principal };
  const other: Principal = { kind: "agent", id: "other", onBehalfOf: one as Principal };
  one.onBehalfOf = other;
  return one as Principal;
};
const draft: TellingDraft = { words: "mark these done", target: { on: "record", kind: "list", id: "week" }, decided: { type: "act", act: "finish", records: 2 }, outcome: "accepted" };
const graph = { getNode: () => undefined, in: () => [], out: () => [] } as never;

describe("a chain of agents that comes back to itself", () => {
  it("is read as nobody's member, nobody in particular, and told nothing", () => {
    expect(rolesIn(circling(), "team:owls", [{ kind: "member", of: "of", person: "person" } as never], graph)).toEqual([]);
    expect(signedOutSeat(circling())).toBe(true);
    expect(advisoryVoterOf(circling())).toBeUndefined();
    expect(toldProgress(circling())).toBe(false);
    expect(unbounded(circling())).toBe(NO_SEAT);
    expect(keptKindsSeat(circling())).toBeUndefined();
    expect(personKeyOf(circling())).toBeUndefined();
    expect(toucherOf(circling() as never)).toBe("agent");
  });

  it("is kept as a chain still too deep, never walked further, and what it tells is kept for nobody", () => {
    expect(tellingOf(draft, circling())).toBeUndefined();
    const event = frictionEvent({ type: "search-miss", words: "invoices" } as never, circling());
    for (const made of [withValidProfile(circling()), keptAuthor(circling()), ...(event ? [event.by] : [])]) {
      expect(() => JSON.stringify(made)).not.toThrow();
      expect(chainOf(made as Principal)).toBeUndefined();
    }
  });

  it("is said by its first agent, for somebody", () => {
    expect(nameOfAuthor(circling(), { graph: { getNode: () => undefined }, schema: { tryDefinition: () => undefined } as never })).toMatch(/for somebody$/);
  });

  it("is served apart from a visitor's key like any other", () => {
    const op = { id: "op1", batch: "b1", at: "2026-12-29T00:00:00.000Z", author: circling(), mutation: { name: "x", args: {} }, primitives: [] } as never;
    expect(() => visitorsApart(ada, [op])).not.toThrow();
  });
});

describe("a chain of agents one deeper than MOST_AGENTS", () => {
  const deep = through(MOST_AGENTS, ada);
  it("is too deep, and made again too deep", () => {
    expect(chainOf(deep)).toBeUndefined();
    expect(chainOf(through(MOST_AGENTS - 1, ada))).toHaveLength(MOST_AGENTS);
    expect(chainOf(chainMade(deep, (one, below) => ({ ...one, ...(below ? { onBehalfOf: below } : {}) })))).toBeUndefined();
  });

  it("is told nothing of a change's progress, and is nobody in particular", () => {
    expect(toldProgress(through(1, ada))).toBe(true);
    expect(toldProgress(deep)).toBe(false);
    expect(signedOutSeat(deep)).toBe(true);
    expect(advisoryVoterOf(through(MOST_AGENTS, { kind: "visitor", id: "form:1" }))).toBeUndefined();
    expect(advisoryVoterOf(through(2, { kind: "visitor", id: "form:1" }))).toBe("form:1");
  });
});

describe("a person reached through several agents", () => {
  const telling = (by: Principal, id: string): Telling => tellingOf(draft, by, { id })!;
  it("is that person: their own tellings and events are theirs, and they are one person counted", () => {
    const anonymous = (person: Principal, agents: number) => {
      let seat = person;
      for (let at = 0; at < agents; at += 1) seat = { kind: "agent", onBehalfOf: seat };
      return seat;
    };
    const told = [telling(ada, "t1"), telling(through(3, ada), "t2"), telling({ kind: "human", id: "bo" }, "t3")];
    expect(ownTold(told, anonymous(ada, 2)).map((one) => one.id)).toEqual(["t1", "t2"]);
    expect(agreedLessons(told, { minPeople: 2 }).size).toBe(1);
    expect(agreedLessons([telling(ada, "t1"), telling(through(3, ada), "t2")], { minPeople: 2 }).size).toBe(0);
    const events = [frictionEvent({ type: "search-miss", words: "invoices" } as never, ada, { id: "e1" })!, frictionEvent({ type: "search-miss", words: "invoices" } as never, through(4, ada), { id: "e2" })!];
    expect(ownFriction(events, anonymous(ada, 2)).map((one) => one.id)).toEqual(["e1", "e2"]);
    expect(frictionOf(events, { minPeople: 1 }).people).toBe(1);
  });

  it("and past MOST_AGENTS is nobody: none of theirs, counted for no one", () => {
    const deep = through(MOST_AGENTS, ada);
    const told = [telling(ada, "t1"), { ...telling(ada, "t2"), by: deep }];
    expect(ownTold(told, deep)).toEqual([]);
    expect(ownTold(told, ada).map((one) => one.id)).toEqual(["t1"]);
    const event = { ...frictionEvent({ type: "search-miss", words: "invoices" } as never, ada, { id: "e1" })!, by: deep };
    expect(frictionOf([event], { minPeople: 1 }).people).toBe(0);
    expect(ownFriction([event], deep)).toEqual([]);
  });
});
