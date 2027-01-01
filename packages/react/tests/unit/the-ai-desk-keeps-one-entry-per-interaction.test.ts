import { describe, expect, it, vi } from "vitest";
import { interactionsServed, type AiInteraction } from "@graview/core/catalog";
import { createAiDesk, type AiKeeper } from "../../src/ai-desk.js";

/** A keeper that only serves the host's entries: nothing here is kept in a graph. */
const keeper = { interactionsServed } as unknown as AiKeeper;

/**
 * THE INLINE AI'S DESK (Roadmap f-activity-ai-entries): one entry per
 * interaction, newest first, whether the page made it or the host handed it
 * back; every entry made or changed handed to the host's `keep`, and the
 * host's own asked for once.
 */
const entry = (id: string, at: string, outcome: AiInteraction["outcome"] = "offered"): AiInteraction => ({
  id,
  at,
  by: { kind: "human", id: "u-1" },
  target: { on: "record", id: "t-1" },
  targetLabel: "Book the van",
  ask: { kind: "fill", said: "Fill in" },
  offered: [],
  outcome,
});

describe("the AI desk", () => {
  it("keeps one entry per interaction, newest first, and hands each change to the host", () => {
    const keep = vi.fn();
    const desk = createAiDesk(() => ({ keep }));
    desk.record(entry("a", "2026-10-16T10:00:00Z"));
    desk.record(entry("b", "2026-10-16T11:00:00Z"));
    desk.record(entry("a", "2026-10-16T10:00:00Z", "accepted"));
    expect(desk.get().entries.map((one) => [one.id, one.outcome])).toEqual([
      ["b", "offered"],
      ["a", "accepted"],
    ]);
    expect(keep).toHaveBeenCalledTimes(3);
  });

  it("asks the host for its entries once, and draws them beside the page's", async () => {
    const load = vi.fn(async () => [entry("stored", "2026-10-15T09:00:00Z", "dismissed")]);
    const desk = createAiDesk(() => ({ load }), () => ({ store: { seenBy: () => ({ graph: {} }), subscribe: () => () => undefined, mutation: () => undefined }, principal: { kind: "human", id: "u-1", roles: [] } }) as never);
    desk.keepWith(async () => keeper);
    desk.record(entry("here", "2026-10-16T09:00:00Z"));
    desk.load();
    desk.load();
    await new Promise((done) => setTimeout(done, 0));
    expect(load).toHaveBeenCalledTimes(1);
    expect(desk.get().entries.map((one) => one.id)).toEqual(["here", "stored"]);
  });

  it("draws a host's entries as the seat at the keyboard is served them", async () => {
    const seat = { kind: "human", id: "anonymous", roles: [], shared: true } as const;
    const first = { ...seat, visitorKey: "k-first" };
    const second = { ...seat, visitorKey: "k-second" };
    const hosted = [
      { ...entry("of-first", "2026-10-15T09:00:00Z"), by: first },
      { ...entry("of-second", "2026-10-15T10:00:00Z"), by: second },
      entry("of-member", "2026-10-15T11:00:00Z"),
    ];
    const drawn = async (principal: object) => {
      const desk = createAiDesk(() => ({ load: async () => hosted }), () => ({ store: { seenBy: () => ({ graph: {} }), subscribe: () => () => undefined, mutation: () => undefined }, principal }) as never);
      desk.keepWith(async () => keeper);
      desk.load();
      await new Promise((done) => setTimeout(done, 0));
      return desk.get().entries;
    };
    expect((await drawn(first)).map((one) => one.id)).toEqual(["of-first"]);
    expect((await drawn(second)).map((one) => one.id)).toEqual(["of-second"]);
    expect(await drawn(seat)).toEqual([]);
    const member = await drawn({ kind: "human", id: "u-1", roles: [] });
    expect(member.map((one) => one.id)).toEqual(["of-member", "of-second", "of-first"]);
    expect(JSON.stringify(member)).not.toContain("k-first");
  });

  it("draws none of a host's entries where nobody is known to be at the keyboard", async () => {
    const desk = createAiDesk(() => ({ load: async () => [entry("stored", "2026-10-15T09:00:00Z")] }));
    desk.keepWith(async () => keeper);
    desk.load();
    await new Promise((done) => setTimeout(done, 0));
    expect(desk.get().entries).toEqual([]);
  });

  it("keeps, once another visitor sits down, none of the last visitor's entries", () => {
    const seat = { kind: "human", id: "anonymous", roles: [], shared: true } as const;
    let principal: object = { ...seat, visitorKey: "k-first" };
    const desk = createAiDesk(() => ({ keep: () => undefined }), () => ({ store: { seenBy: () => ({ graph: {} }), subscribe: () => () => undefined, mutation: () => undefined }, principal }) as never);
    desk.record({ ...entry("mine", "2026-10-16T09:00:00Z"), by: principal as never });
    principal = { ...seat, visitorKey: "k-second" };
    desk.reseat();
    expect(desk.get().entries).toEqual([]);
  });

  it("holds the one ghost waiting, and lets it go", () => {
    const desk = createAiDesk(() => undefined);
    const listener = vi.fn();
    desk.subscribe(listener);
    desk.setGhost({ ghost: { interaction: "a", target: { on: "record", id: "t-1" }, basis: "Fill in", proposals: [] } });
    expect(desk.get().ghost?.ghost.interaction).toBe("a");
    desk.setGhost(null);
    expect(desk.get().ghost).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
