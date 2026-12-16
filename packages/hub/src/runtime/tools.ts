import { describeUniverseTool } from "./describe-tool.js";
import { graverseTools } from "./graverse-tools.js";
import { findEverywhere } from "./find.js";
import { route } from "./route.js";
import { refusal, text, type UniverseTool } from "./tool.js";
import { isRefused, type AppAddress, type UniverseHost, type UniverseSeat } from "./types.js";

export type { UniverseTool, UniverseToolDefinition, UniverseToolResult } from "./tool.js";

/*
 * THE UNIVERSE'S TOOLS, transport-free: their names, what they take, what
 * they say, and the handler each runs. Cloud mounts them on its connector and
 * the local hub on its /mcp, so an agent reads one surface on both. Each is
 * admitted before it reads anything; none of the three acts. With
 * `graverse`, the Graverse app's tools follow them (`./graverse-tools.js`):
 * what a person keeps across apps, and plans that change several, each act
 * landing in its own app through the host. describe_universe alone,
 * its words and its tool, is `./describe-tool.js` (`@graview/hub/runtime/describe`).
 */

export interface UniverseToolsOptions<Call = unknown> {
  /** The host's note on text people wrote, said with every answer that carries any. */
  readonly untrusted?: string;
  /** The Graverse app's tools too, where the host keeps one (`UniverseHost.graverse`). */
  readonly graverse?: boolean;
  /** The apps a Graverse call reaches, by address (`GraverseToolsOptions.within`); every app the host opens when unsaid. */
  readonly within?: (call: Call) => readonly AppAddress[] | undefined;
}

/** The three tools over a host (and the Graverse's, with `graverse`); `seatOf` says who a call is from (the person, and the agent for them). */
export function universeTools<H, Call = unknown>(host: UniverseHost<H>, seatOf: (call: Call) => UniverseSeat<H>, options: UniverseToolsOptions<Call> = {}): readonly UniverseTool<Call>[] {
  const said = options.untrusted === undefined ? {} : { untrusted: options.untrusted };
  return [
    describeUniverseTool(host, seatOf),
    {
      name: "find_everywhere",
      title: "Find in every app",
      description:
        "Find records across every app this person keeps, as they may see them: words, `kind:person`, conditions (`status=open`, `price>10`, `due<=2026-12-01`), and `app:` or `space:` to narrow. Answers grouped by app, every field that matched with the words around it, a summary, and the apps that were slow or refused, by name. Pass `cursor` (the `next` it gave) to ask the apps it had not reached.",
      inputSchema: { type: "object", properties: { query: { type: "string", description: "What to find." }, cursor: { type: "string", description: "The `next` a previous find_everywhere gave, for the same query." } }, required: ["query"], additionalProperties: false },
      readOnly: true,
      async run(args, call) {
        const query = text(args["query"]) ?? "";
        const answer = await findEverywhere(host, seatOf(call), query, { ...(text(args["cursor"], 4_000) ? { cursor: text(args["cursor"], 4_000)! } : {}), ...said });
        return isRefused(answer) ? refusal(answer) : { text: answer.said, structured: answer as unknown as Record<string, unknown> };
      },
    },
    {
      name: "route",
      title: "Which app, which record, which act",
      description:
        "Given what the person said without naming an app (\"change tomorrow's family dinner to pizza\"), name the app, the record and an act they may run, ranked, with a line why for each. Changes nothing: run the act in its app afterwards.",
      inputSchema: { type: "object", properties: { said: { type: "string", description: "The person's words, as they said them." } }, required: ["said"], additionalProperties: false },
      readOnly: true,
      async run(args, call) {
        const answer = await route(host, seatOf(call), text(args["said"]) ?? "", said);
        return isRefused(answer) ? refusal(answer) : { text: answer.lead, structured: answer as unknown as Record<string, unknown> };
      },
    },
    ...(options.graverse ? graverseTools(host, seatOf, { ...said, ...(options.within ? { within: options.within } : {}) }) : []),
  ];
}
