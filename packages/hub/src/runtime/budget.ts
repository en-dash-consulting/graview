import type { AnySchema, Principal, Store } from "@graview/core";
import type { AppQuestion, More, QuestionBudget } from "./types.js";

/*
 * WHAT EVERY QUESTION IN AN APP KEEPS TO: its budget held to the most a far
 * end allows, the work done against it, and the seat's view of the store.
 * Shared by the whole in-app end and the facts-only entry, and reaching
 * nothing of either.
 */

/** A budget kept as work is done: records looked at, and time. */
export class Spent {
  private readonly started: number;
  looked = 0;
  constructor(
    private readonly budget: QuestionBudget,
    private readonly now: () => number,
  ) {
    this.started = now();
  }
  get over(): boolean {
    return (this.budget.records !== undefined && this.looked >= this.budget.records) || (this.budget.ms !== undefined && this.now() - this.started >= this.budget.ms);
  }
}

/** What a find that stopped at its budget did not get to: the kinds it never reached, and those it read only in part. */
export function stoppedShort(kinds: readonly string[], partly: readonly string[]): More {
  const parts: string[] = [];
  if (kinds.length > 0) parts.push(`${kinds.length} ${kinds.length === 1 ? "kind" : "kinds"} of records not looked through`);
  if (partly.length > 0) parts.push(`${partly.join(", ")} read only in part (counts and hits are from the records read)`);
  return { ...(kinds.length > 0 ? { kinds: [...kinds] } : {}), ...(partly.length > 0 ? { partly: [...partly] } : {}), said: `Stopped at its budget: ${parts.join("; ")}.` };
}

/** The most records one `linked` question reads by `refs`: the rest are said as not read. */
export const MOST_READ = 100;

/** The most one question may ask of an app, whatever its sender says: the far end holds itself to these. */
export const MOST = { ms: 10_000, records: 500_000, limit: 200, most: 10_000 } as const;
const bounded = (value: unknown, most: number, otherwise: number): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(value, most) : otherwise);

/** A question held to `MOST`: its budget, its limit and its most, as a sender may not widen them. */
export function held<Q extends AppQuestion>(question: Q): Q {
  if (typeof question !== "object" || question === null) throw new Error("A question is an object with a `q`.");
  const budget = (question.budget ?? {}) as QuestionBudget;
  const out: Record<string, unknown> = { ...question, budget: { ms: bounded(budget.ms, MOST.ms, MOST.ms), records: bounded(budget.records, MOST.records, MOST.records) } };
  if ("limit" in question) out["limit"] = bounded(question.limit, MOST.limit, 25);
  if ("most" in question) out["most"] = bounded(question.most, MOST.most, 3);
  if ("kinds" in question && question.kinds !== undefined && !(Array.isArray(question.kinds) && question.kinds.every((k) => typeof k === "string"))) throw new Error("A question's kinds are names.");
  return out as Q;
}

/** The kinds this seat sees at all: the app's kinds its policy keeps none of, in declaration order. */
export function seenKinds(store: Store<AnySchema>, principal: Principal): string[] {
  const kept = store.kindsKeptFrom(principal);
  const off = store.modules.disabledKinds;
  return (store.schema.kinds as readonly string[]).filter((kind) => !kept.has(kind) && !off.has(kind));
}

/** A seat's view of the store: the whole store for the system seat. */
export const viewOf = (store: Store<AnySchema>, principal: Principal): Store<AnySchema> => (principal.kind === "system" && !principal.onBehalfOf ? store : store.seenBy(principal));
