import { describeUniverse } from "./describe.js";
import { findEverywhere } from "./find.js";
import { route } from "./route.js";
import { isRefused, type Refused, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * THE UNIVERSE'S TOOLS, transport-free: their names, what they take, what
 * they say, and the handler each runs. Cloud mounts them on its connector and
 * the local hub on its /mcp, so an agent reads one surface on both. Each is
 * admitted before it reads anything; none acts.
 */

export interface UniverseToolResult {
  /** The answer in sentences, for an agent to read first. */
  readonly text: string;
  readonly structured: Readonly<Record<string, unknown>>;
  readonly isError?: true;
  /** For a refusal at a limit: when to try again. */
  readonly retryAfterMs?: number;
}

export interface UniverseTool<Call = unknown> {
  readonly name: "describe_universe" | "find_everywhere" | "route";
  readonly title: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
  readonly readOnly: true;
  run(args: Readonly<Record<string, unknown>>, call: Call): Promise<UniverseToolResult>;
}

const text = (value: unknown, most = 500): string | undefined => (typeof value === "string" && value.trim() !== "" ? value.trim().slice(0, most) : undefined);

const refusal = (refused: Refused): UniverseToolResult => ({ text: refused.refused, structured: { refused: refused.refused, ...(refused.retryAfterMs !== undefined ? { retryAfterMs: refused.retryAfterMs } : {}) }, isError: true, ...(refused.retryAfterMs !== undefined ? { retryAfterMs: refused.retryAfterMs } : {}) });

export interface UniverseToolsOptions {
  /** The host's note on text people wrote, said with every answer that carries any. */
  readonly untrusted?: string;
}

/** The three tools over a host; `seatOf` says who a call is from (the person, and the agent for them). */
export function universeTools<H, Call = unknown>(host: UniverseHost<H>, seatOf: (call: Call) => UniverseSeat<H>, options: UniverseToolsOptions = {}): readonly UniverseTool<Call>[] {
  const said = options.untrusted === undefined ? {} : { untrusted: options.untrusted };
  return [
    {
      name: "describe_universe",
      title: "Describe every app",
      description:
        "Every app this person keeps, at once: each one's kinds, fields and acts as they may see them, where apps overlap, where to start, and, for the most recent apps, how many records of each kind they see now. Pass `after` (the cursor it gave) for the facts of the rest, and `space` to keep to one space.",
      inputSchema: { type: "object", properties: { space: { type: "string", description: "Only this space's apps: `neumo`." }, after: { type: "string", description: "The cursor a previous describe_universe gave." } }, additionalProperties: false },
      readOnly: true,
      async run(args, call) {
        const answer = await describeUniverse(host, seatOf(call), { ...(text(args["space"], 80) ? { space: text(args["space"], 80)! } : {}), ...(text(args["after"], 4_000) ? { after: text(args["after"], 4_000)! } : {}) });
        return isRefused(answer) ? refusal(answer) : { text: answer.said, structured: answer as unknown as Record<string, unknown> };
      },
    },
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
  ];
}
