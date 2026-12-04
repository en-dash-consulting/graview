import { describeUniverse } from "./describe.js";
import { refusal, text, type UniverseTool, type UniverseToolDefinition } from "./tool.js";
import { isRefused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * DESCRIBE_UNIVERSE ALONE (Graview HQ feature:f-universe-facts-bounded-and-slim):
 * the tool's words and the tool, without find_everywhere or route. This is
 * `@graview/hub/runtime/describe`, so a host that mounts only describe, or
 * says only its words, carries none of find's or route's code.
 */

export { describeUniverse, overlapOf, startsOf, type DescribeOptions } from "./describe.js";
export type { UniverseTool, UniverseToolDefinition, UniverseToolResult } from "./tool.js";

/** The describe_universe tool as an agent is told of it: the one source of its name, its words and what it takes. */
export const DESCRIBE_UNIVERSE_TOOL: UniverseToolDefinition = {
  name: "describe_universe",
  title: "Describe every app",
  description:
    "Every app this person keeps, at once: each one's kinds, fields and acts as they may see them, where apps overlap, where to start, and, for the most recent apps, how many records of each kind they see now. Pass `after` (the cursor it gave) for the facts of the rest, and `space` to keep to one space.",
  inputSchema: { type: "object", properties: { space: { type: "string", description: "Only this space's apps: `neumo`." }, after: { type: "string", description: "The cursor a previous describe_universe gave." } }, additionalProperties: false },
  readOnly: true,
};

/** The describe_universe tool over a host; `seatOf` says who a call is from (the person, and the agent for them). */
export function describeUniverseTool<H, Call = unknown>(host: UniverseHost<H>, seatOf: (call: Call) => UniverseSeat<H>): UniverseTool<Call> {
  return {
    ...DESCRIBE_UNIVERSE_TOOL,
    async run(args, call) {
      const space = text(args["space"], 80);
      const after = text(args["after"], 4_000);
      const answer = await describeUniverse(host, seatOf(call), { ...(space ? { space } : {}), ...(after ? { after } : {}) });
      return isRefused(answer) ? refusal(answer) : { text: answer.said, structured: answer as unknown as Record<string, unknown> };
    },
  };
}
