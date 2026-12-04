import { aiChunk } from "./ai-chunks.js";
import type { AiDesk } from "@graview/react/provider";
import { retryingImport } from "@graview/core/retry";

/** The keeper, fetched once whoever asks first. */
const keeper = /* @__PURE__ */ retryingImport(aiChunk("aiKeeper"));

/**
 * HANDS THE APP'S AI DESK THE WAY IT KEEPS WHAT IS SAID TO THE AI IN THE
 * GRAPH (`AiDesk.keepWith`): called by every face that draws the AI — its
 * menu, its quick ask, "Better UI", the seat, Activity — and fetched only
 * when the desk first needs it.
 */
export function keepTalk(desk: AiDesk): void {
  desk.keepWith(() => keeper().then((module) => module.AI_KEEPER));
}
