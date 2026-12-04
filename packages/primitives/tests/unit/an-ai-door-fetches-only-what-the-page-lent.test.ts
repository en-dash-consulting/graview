import { describe, expect, it, vi } from "vitest";
import { aiChunk, aiChunksLent, LENDING_WAITS, lendAiChunks, type AiChunks } from "../../src/ai-chunks.js";
import { EVERY_AI_CHUNK } from "../../src/every-ai-chunk.js";

/*
 * AN AI DOOR FETCHES ONLY WHAT THE PAGE LENT (Graview HQ
 * feature:f-embed-smaller-offline-entry). The doors name no AI module
 * themselves, so a page built from `@graview/embed/offline` carries none;
 * what draws the AI — the Shell, `PagesApp`, the embed's `mount` — lends
 * every chunk.
 */
describe("the AI's chunks", () => {
  it("refuses a door that asked while nothing lent, once it has waited, so the place it is on still says it drew", async () => {
    vi.useFakeTimers();
    try {
      expect(aiChunksLent()).toBe(false);
      const asked = aiChunk("draftFrame")();
      const refused = expect(asked).rejects.toThrow(/not lent on this page.*lendAiChunks/);
      await vi.advanceTimersByTimeAsync(LENDING_WAITS + 1);
      await refused;
    } finally {
      vi.useRealTimers();
    }
  });

  it("answers a door that asked before anything was lent once a page lends, and not before", async () => {
    expect(aiChunksLent()).toBe(false);
    let answered: unknown;
    void aiChunk("sectionMenu")().then((module) => (answered = module));
    await new Promise((settle) => setTimeout(settle, 10));
    expect(answered).toBeUndefined();
    lendAiChunks({ sectionMenu: () => Promise.resolve({ lent: "first" }) } as unknown as AiChunks);
    expect(aiChunksLent()).toBe(true);
    await new Promise((settle) => setTimeout(settle, 0));
    expect(answered).toEqual({ lent: "first" });
  });

  it("fetches what is lent now, through a loader taken before the lending", async () => {
    const before = aiChunk("quickAsk");
    lendAiChunks({ quickAsk: () => Promise.resolve({ lent: "again" }) } as unknown as AiChunks);
    await expect(before()).resolves.toEqual({ lent: "again" });
  });

  it("lends a loader for every chunk a door asks for", () => {
    const names: (keyof AiChunks)[] = ["quickAsk", "quickAskPlan", "inlineAiMenu", "draftFrame", "sectionMenu", "severalAi", "hoverChips", "aiKeeper"];
    expect(Object.keys(EVERY_AI_CHUNK).sort()).toEqual([...names].sort());
    for (const name of names) expect(typeof EVERY_AI_CHUNK[name]).toBe("function");
  });
});
