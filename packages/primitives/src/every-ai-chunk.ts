import type { AiChunks } from "./ai-chunks.js";

/**
 * EVERY AI CHUNK, as a product's bundler splits each off (`ai-chunks.ts`):
 * what the Shell, `PagesApp` and the embed's `mount` lend. A page that
 * never names this carries none of them.
 */
export const EVERY_AI_CHUNK: AiChunks = {
  quickAsk: () => import("./quick-ask.js"),
  quickAskPlan: () => import("./quick-ask-plan.js"),
  inlineAiMenu: () => import("./inline-ai-menu.js"),
  draftFrame: () => import("./draft-frame.js"),
  sectionMenu: () => import("./section-menu.js"),
  severalAi: () => import("./several-ai.js"),
  hoverChips: () => import("./hover-chips.js"),
  aiKeeper: () => import("./ai-keeper.js"),
};
