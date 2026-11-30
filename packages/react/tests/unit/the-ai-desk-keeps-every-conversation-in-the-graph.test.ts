import { describe, expect, it, vi } from "vitest";
import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import * as catalog from "@graview/core/catalog";
import type { AiInteraction } from "@graview/core/catalog";
import { ASKS_ROOM, messagesIn } from "@graview/core/rooms";
import { createAiDesk, type AiKeeper } from "../../src/ai-desk.js";
import { createSeatTalk } from "../../src/seat-talk.js";

/**
 * THE AI DESK KEEPS EVERY CONVERSATION IN THE GRAPH (Graview HQ
 * feature:f-conversations-in-the-graph): an interaction recorded is two
 * messages in the app's graph, written by its AI for the person — no
 * change of theirs to take back — and read back as the entries Activity
 * draws; the host's `keep` is asked only where the graph cannot keep it;
 * the seat's finished turns are kept the same way and read back when it
 * opens empty.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "chores", schema: createSchema([task]), mutations: [] });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: [] };
const keeper = async (): Promise<AiKeeper> => catalog as unknown as AiKeeper;
const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, ...(app.policy ? { policy: app.policy } : {}), snapshot: { nodes: [{ id: "t-1", kind: "task", label: "Book the van" }] as never, edges: [] } });
const entry = (id: string, over: Partial<AiInteraction> = {}): AiInteraction => ({
  id,
  at: "2026-11-29T10:00:00Z",
  by: { kind: "human", id: "user:sam" },
  target: { on: "record", id: "t-1" },
  targetLabel: "Book the van",
  ask: { kind: "ask", said: "Who books the van?" },
  offered: [],
  outcome: "offered",
  answer: "Nobody yet.",
  ...over,
});

describe("the AI desk, over an app's graph", () => {
  it("keeps an interaction as the person's message and the AI's, and draws it back from the graph", async () => {
    const store = open();
    const keep = vi.fn();
    const desk = createAiDesk(() => ({ keep }), () => ({ store, principal: sam, agent: "Graview" }));
    desk.keepWith(keeper);
    desk.record(entry("ai-1"));
    desk.record(entry("ai-1", { outcome: "dismissed" }));
    await desk.settled();
    const said = messagesIn(store.seenBy(sam).graph, ASKS_ROOM, "t-1");
    expect(said.map((one) => [one.authorKind, one.body])).toEqual([
      ["human", "Who books the van?"],
      ["agent", "Nobody yet."],
    ]);
    expect(said[1]).toMatchObject({ authorName: "Graview", outcome: "dismissed" });
    expect(keep).not.toHaveBeenCalled();
    // Written by the AI for Sam: none of it is a change of Sam's to take back.
    expect(store.batches().every((batch) => batch.author.kind === "agent")).toBe(true);
    desk.load();
    await desk.settled();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(desk.get().entries.map((one) => [one.id, one.outcome, one.thread !== undefined])).toEqual([["ai-1", "dismissed", true]]);
  });

  it("draws only the conversations of whoever sits down", async () => {
    const store = open();
    let who: Principal = sam;
    const desk = createAiDesk(() => undefined, () => ({ store, principal: who }));
    desk.keepWith(keeper);
    desk.record(entry("ai-1"));
    await desk.settled();
    desk.load();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(desk.get().entries.map((one) => one.id)).toEqual(["ai-1"]);
    who = { kind: "human", id: "user:nora", roles: [] };
    desk.reseat();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(desk.get().entries).toEqual([]);
  });

  it("reads back, after the page is gone, what a fresh page never recorded", async () => {
    const store = open();
    const first = createAiDesk(() => undefined, () => ({ store, principal: sam }));
    first.keepWith(keeper);
    first.record(entry("ai-1"));
    await first.settled();
    const again = createAiDesk(() => undefined, () => ({ store, principal: sam }));
    again.keepWith(keeper);
    again.load();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(again.get().entries.map((one) => one.id)).toEqual(["ai-1"]);
  });

  it("hands the host what the graph cannot keep: with no keeper, nobody signed in, or no framework acts", async () => {
    const store = open();
    const kept = vi.fn();
    const desk = createAiDesk(() => ({ keep: kept }), () => ({ store, principal: sam }));
    desk.record(entry("ai-1"));
    expect(kept).toHaveBeenCalledTimes(1);
    expect(messagesIn(store.graph, ASKS_ROOM, "t-1")).toHaveLength(0);
    const nobody = createAiDesk(() => ({ keep: kept }), () => ({ store, principal: { kind: "human" } }));
    nobody.keepWith(keeper);
    nobody.record(entry("ai-0"));
    await nobody.settled();
    expect(kept).toHaveBeenCalledTimes(2);
    expect(messagesIn(store.graph, ASKS_ROOM, "t-1")).toHaveLength(0);
    // A store opened without the framework's acts keeps nothing: the host's keep, as before.
    const bare = new Store<AnySchema>({ schema: createSchema([task]) as never, mutations: [] });
    const keep = vi.fn();
    const host = createAiDesk(() => ({ keep }), () => ({ store: bare, principal: sam }));
    host.keepWith(keeper);
    host.record(entry("ai-2"));
    expect(keep).toHaveBeenCalledTimes(1);
  });

  it("keeps the seat's finished turns as one conversation, and reads it back into a seat that opens empty", async () => {
    const store = open();
    const desk = createAiDesk(() => undefined, () => ({ store, principal: sam, agent: "Graview" }));
    desk.keepWith(keeper);
    const talk = createSeatTalk(null, { keep: (turn) => desk.keepSeatTurn(turn), restore: () => desk.seatTurns() });
    talk.finished("What is left to do?", "Book the van.", true);
    talk.finished("Who could do it?", "Sam could.", false);
    await desk.settled();
    const later = createSeatTalk(null, { restore: () => desk.seatTurns() });
    later.restore();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(later.get().turns).toEqual([
      { role: "person", text: "What is left to do?" },
      { role: "seat", text: "Book the van." },
      { role: "person", text: "Who could do it?" },
      { role: "seat", text: "Sam could." },
    ]);
    // A new conversation, started empty, is a thread of its own: the last one is what comes back.
    talk.finished("Start over", "Fine.", true);
    await desk.settled();
    expect(await desk.seatTurns()).toEqual([
      { role: "person", text: "Start over" },
      { role: "seat", text: "Fine." },
    ]);
  });
});
