// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store, type Principal } from "@graview/core";
import { memoryTold, tellingOf, type Telling } from "@graview/core/told";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider, useGraview, type AiDesk } from "@graview/react";
import type { HostAi } from "@graview/tools";
import { stubFast, stubThinking } from "@graview/tools/inline-ai";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

/* What the model is handed with each ask, as the quick ask hands it. */
const asks = vi.hoisted(() => [] as { readonly said: string; readonly examples?: readonly unknown[] }[]);
vi.mock("@graview/tools/inline-ai", async (original) => {
  const real = await original<typeof import("@graview/tools/inline-ai")>();
  return {
    ...real,
    answerHere: ((ai, ask) => {
      asks.push({ said: ask.said, ...(ask.examples ? { examples: ask.examples } : {}) });
      return real.answerHere(ai, ask);
    }) as typeof real.answerHere,
  };
});
/* A slow page: the telling's chunk takes far longer than the quick ask's 50 ms to arrive, each time a loader of it is first asked. */
const SLOW_MS = 300;
vi.mock("@graview/core/retry", async (original) => {
  const real = await original<typeof import("@graview/core/retry")>();
  return {
    ...real,
    retryingImport: <M,>(load: () => Promise<M>) => real.retryingImport(String(load).includes("told-ui") ? () => new Promise<void>((done) => setTimeout(done, SLOW_MS)).then(load) : load),
  };
});

import { QuickAskDoor, registerDefaultViews } from "../../src/index.js";
import { lendAiChunks } from "../../src/ai-chunks.js";
import { EVERY_AI_CHUNK } from "../../src/every-ai-chunk.js";
import { toldAhead } from "../../src/menu-told-door.js";
import { openQuickAsk } from "../../src/quick-ask-desk.js";

lendAiChunks(EVERY_AI_CHUNK);

/**
 * A SUGGESTION ASKED AFTER THE MENU READ THE TELLINGS GIVES THE MODEL ITS
 * EXAMPLES (Graview HQ feature:f-quick-ask-shares-the-menus-told-chunk).
 *
 * The quick ask waits no more than a moment for the telling's chunk, so a
 * cold ask is never held up by it. But a menu's suggestion is pressed only
 * after the menu has fetched that chunk to offer it, and the quick ask held
 * a loader of its own: on a slow page its own fetch lost the race, and the
 * words reached the model with no examples while the telling they made
 * named one. One loader for every door: once any has the chunk, all have it.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), status: z.enum(["todo", "done"]).optional() }), plural: "Tasks", label: (node: { label: string }) => node.label });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Finish it",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "done" });
  },
});
const ada: Principal = { kind: "human", id: "ada" };
const store = () => new Store({ schema, mutations: [finish], invariants: [], snapshot: { nodes: [{ id: "t1", kind: "task", label: "Pay the deposit" }] as never, edges: [] } });

let desk: AiDesk | undefined;
function HoldDesk() {
  desk = useGraview().aiDesk;
  return null;
}
let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});
const settle = () => act(async () => new Promise<void>((done) => setTimeout(done, 30)));
const until = async (ready: () => boolean) => {
  for (let tries = 0; tries < 60 && !ready(); tries++) await settle();
};

describe("a suggestion the menu offered", () => {
  it("is asked with the tellings that worked as its examples, though the chunk takes longer than the quick ask waits", async () => {
    const told = memoryTold();
    const worked: Telling = { ...tellingOf({ words: "finish the deposit", target: { on: "record", kind: "task", id: "t1" }, reading: { which: "itself", kind: "task", records: ["t1"] }, decided: { type: "act", act: "finish", records: 1 }, slot: "graph", outcome: "accepted" }, ada)!, rating: "up" };
    told.add(worked);
    const ai: HostAi = { fast: stubFast(), thinking: stubThinking(), told };
    const kept = store();
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () =>
      root.render(
        <GraviewProvider store={kept} views={registerDefaultViews(schema, createViews(schema))} initialView={EMPTY_VIEW} initialSelection={["t1"]} principal={ada} ai={ai}>
          <HoldDesk />
          <QuickAskDoor face="scene" on />
        </GraviewProvider>,
      ),
    );
    cleanup = async () => {
      await act(async () => root.unmount());
      host.remove();
    };
    // The menu read what worked here before, to offer it: the telling's chunk is fetched, and the suggestion is offered.
    const reading = Date.now();
    const offered = await act(async () => (await toldAhead(ai, kept as never, ada, "t1"))!);
    // The page is slow: the chunk took longer than the quick ask waits for it.
    expect(Date.now() - reading).toBeGreaterThanOrEqual(SLOW_MS - 10);
    expect(offered.map((one) => one.telling.id)).toEqual([worked.id]);
    // Its suggestion pressed: the card opens asking its words, as the menu opens it.
    await act(async () => openQuickAsk(desk!, { pointed: { on: "t1", about: ["t1"] }, asked: "finish the deposit", suggested: worked.id }));
    await until(() => asks.length > 0);
    expect(asks[0]?.said).toBe("finish the deposit");
    expect(asks[0]?.examples ?? []).toHaveLength(1);
  });
});
