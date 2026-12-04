import { labelOf } from "@graview/core";
import { describe, expect, it } from "vitest";
import { describeUniverse } from "../../src/runtime/describe.js";
import { DESCRIBE_UNIVERSE_TOOL } from "../../src/runtime/describe-tool.js";
import { answerFacts, FACTS_MOST, sketchAgreement, sketchOf } from "../../src/runtime/facts.js";
import { answerInApp } from "../../src/runtime/in-app.js";
import { universeTools } from "../../src/runtime/tools.js";
import type { UniverseDescription } from "../../src/runtime/types.js";
import { held, host, person, seatOf } from "../support/universe.js";

/*
 * FACTS STOP ON TIME (Graview HQ feature:f-universe-facts-bounded-and-slim).
 * A room cannot cancel a facts call, so facts reads its budget inside a kind
 * as well as between kinds, reads no kind past `FACTS_MOST.recordsPerKind`,
 * hashes no more than `FACTS_MOST.labelsPerSketch` labels, and says in
 * `more` what it did not get to. A Cloud host's `lastUsed` is said with the
 * app as the host gave it.
 */

const roster = {
  format: "graview-document",
  formatVersion: 1,
  name: "Roster",
  kinds: {
    player: { noun: "player", plural: "players", label: "{name}", fields: { name: { type: "string", required: true } } },
    team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-player": { title: "Add a player", creates: "player" } },
};

const world = (players: number) =>
  held("@club/roster", roster, {
    nodes: [...Array.from({ length: players }, (_, i) => ({ id: `player:${i}`, kind: "player", name: `Player ${i}` })), { id: "team:red", kind: "team", name: "Red" }],
    edges: [],
  });

const system = { kind: "system" } as const;
const budget = { ms: 10_000, records: 500_000 };

describe("facts stop on time", () => {
  it("stops inside a single large kind once its time is spent, keeps the kind's count whole and says it stopped short", () => {
    const big = world(3_000);
    // Each look at the clock is ten milliseconds later: a hundred is spent after ten looks.
    let looks = 0;
    const now = () => 10 * looks++;
    const facts = answerFacts(big.store, system, { q: "facts", budget: { ms: 100 } }, { now });
    expect(facts.counts).toEqual({ player: 3_000 });
    expect(facts.more?.partly).toEqual(["player"]);
    expect(facts.more?.kinds).toEqual(["team"]);
    expect(facts.more?.said).toMatch(/^Stopped short at its budget: 1 kind of records not looked through; player read only in part/);
    // Far fewer records looked at than the kind holds, and never the whole first kind.
    expect(looks).toBeLessThan(20);
  });

  it("answers the same through answerInApp", () => {
    const big = world(3_000);
    let looks = 0;
    const fromInApp = answerInApp(big.store, big.app, system, { q: "facts", budget: { ms: 100 } }, { now: () => 10 * looks++ });
    looks = 0;
    const alone = answerFacts(big.store, system, { q: "facts", budget: { ms: 100 } }, { now: () => 10 * looks++ });
    expect(fromInApp).toEqual(alone);
  });

  it("reads no kind past its most, and sketches only the records it read", () => {
    const big = world(FACTS_MOST.recordsPerKind + 500);
    const facts = answerFacts(big.store, system, { q: "facts", budget });
    expect(facts.counts).toEqual({ player: FACTS_MOST.recordsPerKind + 500, team: 1 });
    expect(facts.more?.partly).toEqual(["player"]);
    expect(facts.more?.kinds).toBeUndefined();
    expect(facts.more?.said).toBe("Stopped short at 2,000 records of a kind: player read only in part (its count is whole; labels and links are from the records read).");
    const players = big.store.graph.nodesOfKind("player" as never) as unknown as { id: string; kind: string }[];
    const read = players.slice(0, FACTS_MOST.recordsPerKind).map((node) => labelOf(big.store.schema.tryDefinition("player"), node as never));
    expect(facts.sketch).toEqual(sketchOf([...read, "Red"]));
  });

  it("says nothing of stopping when it read everything", () => {
    const small = world(12);
    const facts = answerFacts(small.store, system, { q: "facts", budget });
    expect(facts.counts).toEqual({ player: 12, team: 1 });
    expect(facts.more).toBeUndefined();
  });

  it("hashes each folded label once and no more labels than a sketch's most, chosen by hash and not by order", () => {
    const labels = Array.from({ length: FACTS_MOST.labelsPerSketch * 4 }, (_, i) => `Label ${i}`);
    // Past its most, the same set in any order sketches the same: the labels kept are the set's own.
    expect(sketchOf(labels)).toEqual(sketchOf([...labels].reverse()));
    expect(sketchOf(labels, 10)).toEqual(sketchOf([...labels].reverse(), 10));
    // At most `most` labels count: a sketch of ten is not the whole set's.
    expect(sketchOf(labels, 10)).not.toEqual(sketchOf(labels));
    // A host may ask for more than the most, and is held to it.
    expect(sketchOf(labels, 1e9)).toEqual(sketchOf(labels));
    expect(sketchOf(["Ada", "ada", "ADA ", "Café"])).toEqual(sketchOf(["Ada", "Cafe"]));
  });

  it("still estimates how many labels two sets share", () => {
    const a = Array.from({ length: 1_000 }, (_, i) => `Person ${i}`);
    const b = Array.from({ length: 1_000 }, (_, i) => `Person ${i + 500}`);
    // 500 shared of 1,500: a Jaccard of a third.
    const agreement = sketchAgreement(sketchOf(a), sketchOf(b));
    expect(agreement).toBeGreaterThan(0.15);
    expect(agreement).toBeLessThan(0.55);
    expect(sketchAgreement(sketchOf(a), sketchOf([...a].reverse()))).toBe(1);
    expect(sketchAgreement(sketchOf(a), sketchOf(["Someone else entirely"]))).toBe(0);
  });

  it("still estimates it past a sketch's most, whatever order the labels come in", () => {
    const most = FACTS_MOST.labelsPerSketch;
    const a = Array.from({ length: most * 3 }, (_, i) => `Person ${i}`);
    const b = Array.from({ length: most * 3 }, (_, i) => `Person ${i + most * 1.5}`);
    // Half of each shared: a Jaccard of a third.
    const agreement = sketchAgreement(sketchOf(a), sketchOf([...b].reverse()));
    expect(agreement).toBeGreaterThan(0.15);
    expect(agreement).toBeLessThan(0.55);
  });

  it("answers the facts question only", () => {
    const small = world(1);
    expect(() => answerFacts(small.store, system, { q: "find", words: "x", conditions: [], limit: 5, budget } as never)).toThrow(/facts question only/);
  });
});

describe("the host's facts", () => {
  it("carry a Cloud app's last use through to describe_universe", async () => {
    const app = held("@club/roster", roster, { nodes: [], edges: [] }, {
      facts: { kind: "cloud", workspace: "club", workspaceName: "Club", role: "owner", archived: false, visibility: "private", via: "member", aiOff: false, lastUsed: "2026-12-01T09:30:00.000Z" },
    });
    const answer = (await describeUniverse(host([app]), seatOf())) as UniverseDescription;
    expect(answer.apps[0]!.host).toMatchObject({ kind: "cloud", lastUsed: "2026-12-01T09:30:00.000Z" });
  });
});

describe("describe_universe's words", () => {
  it("are one definition, the same in universeTools", () => {
    const tools = universeTools(host([]), () => ({ person }));
    const describeTool = tools.find((tool) => tool.name === "describe_universe")!;
    expect({ name: describeTool.name, title: describeTool.title, description: describeTool.description, inputSchema: describeTool.inputSchema, readOnly: describeTool.readOnly }).toEqual(DESCRIBE_UNIVERSE_TOOL);
  });
});
