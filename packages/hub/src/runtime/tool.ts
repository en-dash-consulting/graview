import type { Refused } from "./types.js";

/*
 * ONE UNIVERSE TOOL'S SHAPE, transport-free, and what every one of them
 * shares: reading a text argument and saying a refusal. Apart from the
 * tools themselves, so a host that mounts one carries none of the others.
 */

export interface UniverseToolResult {
  /** The answer in sentences, for an agent to read first. */
  readonly text: string;
  readonly structured: Readonly<Record<string, unknown>>;
  readonly isError?: true;
  /** For a refusal at a limit: when to try again. */
  readonly retryAfterMs?: number;
}

/** What a tool is, said to an agent before it is run: its name, its words and what it takes. */
export interface UniverseToolDefinition {
  readonly name: "describe_universe" | "find_everywhere" | "route" | GraverseToolName;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
  /** True for a tool that changes nothing; the Graverse's tools that keep, plan, apply and undo are not. */
  readonly readOnly: boolean;
}

/** The Graverse app's tools (`./graverse-tools.js`): what a person keeps across apps, and plans that change several. */
export type GraverseToolName =
  | "graverse_kept"
  | "bookmark_record"
  | "make_collection"
  | "save_search"
  | "run_saved_search"
  | "link_records"
  | "forget_kept"
  | "plan_change"
  | "plan_merge"
  | "plan_bulk_edit"
  | "plan_move"
  | "apply_plan"
  | "undo_plan_part";

export interface UniverseTool<Call = unknown> extends UniverseToolDefinition {
  run(args: Readonly<Record<string, unknown>>, call: Call): Promise<UniverseToolResult>;
}

/** A text argument, trimmed and cut to `most`; absent when blank or not a string. */
export const text = (value: unknown, most = 500): string | undefined => (typeof value === "string" && value.trim() !== "" ? value.trim().slice(0, most) : undefined);

export const refusal = (refused: Refused): UniverseToolResult => ({ text: refused.refused, structured: { refused: refused.refused, ...(refused.retryAfterMs !== undefined ? { retryAfterMs: refused.retryAfterMs } : {}) }, isError: true, ...(refused.retryAfterMs !== undefined ? { retryAfterMs: refused.retryAfterMs } : {}) });
