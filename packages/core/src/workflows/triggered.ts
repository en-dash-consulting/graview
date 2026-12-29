import { shapesFor } from "../document/computed-values.js";
import { evaluateExpr, ExprEvalError } from "../document/expr/evaluate.js";
import { parseExpr } from "../document/expr/parse.js";
import type { AnyGraphNode } from "../graph/types.js";
import type { Operation } from "../ops/types.js";
import type { AnySchema } from "../schema/schema.js";
import type { Store } from "../store.js";
import { matchSubscriptions, type Subscription } from "../subscriptions.js";
import type { WorkflowTrigger } from "../workflow-shape.js";
import { workflowSeat } from "./resolve.js";

/*
 * WHAT A COMMIT STARTS (Roadmap f-jobs-declared): which of a workflow's
 * `made`, `changed` and `synced` triggers a commit — the ops one landed —
 * or a connection's finished pass fires, and the records each was fired
 * by. Read by the same matcher a person's subscriptions are
 * (`matchSubscriptions`), as the workflow's own author sees the app: a
 * change the workflow made itself never starts it again. A change another
 * workflow's run made does, and the trigger says whose (`by`), so the run
 * it starts carries the chain and a loop stops at the runner's limit.
 */

/**
 * What a commit is, to a workflow: the ops it landed, a connection's pass,
 * or the host saying records of a kind it keeps changed — what it hands the
 * room's `hostChanged`, the ids when it said them (Graview HQ
 * feature:f-host-backed-kinds).
 */
export type WorkflowCommit = { readonly ops: readonly Operation[] } | { readonly synced: string } | { readonly hostChanged: HostChange };

/**
 * WHAT THE HOST SAYS CHANGED: a kind it keeps, the records when it names
 * them, and — when one of its acts a workflow's run asked made the change —
 * that act's `requestId` (`workflow:<name>:<started>:…`) as `by`, so a run
 * it starts carries the chain and two workflows waking each other stop.
 */
export interface HostChange {
  readonly kind: string;
  readonly ids?: readonly string[];
  readonly by?: string;
}

/** The workflow whose run made an op: its name, and the run (`lineage.run`) when the op says it. */
export interface WorkflowOrigin {
  readonly workflow: string;
  readonly run?: string;
}

/** A trigger a commit fired, the records that fired it, and the workflow whose run made the ops that did, when one did. */
export interface FiredTrigger {
  readonly trigger: WorkflowTrigger;
  readonly records: readonly string[];
  /** Another workflow's run made the ops that fired it: hand it to the run (`WorkflowRunTrigger.by`), which carries the chain and stops past its limit. */
  readonly by?: WorkflowOrigin;
}

/**
 * Which workflow's run made an op: its `lineage.run` (`workflow:<name>:<started>`),
 * else its author (`workflow:<name>`, or `workflow:<name>~<mark>` for one run as a role, and `workflow:<name>~<setter's id>` as one was written before marks, whatever that id holds). Undefined for an op a person, a seat
 * or anything else made.
 */
export function workflowOrigin(op: Operation): WorkflowOrigin | undefined {
  const run = op.lineage?.run;
  const fromRun = typeof run === "string" ? /^workflow:([^:]+):/.exec(run) : null;
  if (fromRun) return { workflow: fromRun[1]!, run: run! };
  const fromAuthor = typeof op.author?.id === "string" ? /^workflow:([^:~]+)(?:~[\s\S]*)?$/.exec(op.author.id) : null;
  return fromAuthor ? { workflow: fromAuthor[1]! } : undefined;
}

/** The run a workflow's request to the host was made in: its id is `workflow:<name>:<started>`, and the request adds `:<step>:<n>`. */
const runOfRequest = (request: string): string => request.split(":").slice(0, -2).join(":");

/** The ids an op made or changed. */
const touched = (op: Operation): string[] => op.primitives.flatMap((primitive) => (primitive.op === "add-node" ? [primitive.node.id] : "id" in primitive && typeof primitive.id === "string" ? [primitive.id] : []));

const holds = (where: string | undefined, node: AnyGraphNode | undefined, store: Store<AnySchema>): boolean => {
  if (where === undefined) return true;
  if (!node) return false;
  try {
    const today = store.today();
    const value = evaluateExpr(parseExpr(where), { graph: store.graph as never, subject: node, kinds: shapesFor(store.schema), ...(today ? { today } : {}), ...(store.appTimeZone ? { timeZone: store.appTimeZone } : {}) });
    return value === true;
  } catch (error) {
    if (error instanceof ExprEvalError) return false;
    return false;
  }
};

/** The triggers of a workflow a commit fires, in the order declared. */
export function triggeredBy<S extends AnySchema>(workflow: { readonly name: string; readonly title: string; readonly when: readonly WorkflowTrigger[]; readonly runsAs?: string; readonly status?: string; readonly mark?: string }, commit: WorkflowCommit, given: Store<S>): FiredTrigger[] {
  const store = given as unknown as Store<AnySchema>;
  if ("synced" in commit) return workflow.when.filter((trigger) => "synced" in trigger && trigger.synced === commit.synced).map((trigger) => ({ trigger, records: [] }));
  if ("hostChanged" in commit) {
    // Only a kind the host keeps, and only a workflow that says the seat it reads them as: never the app's own actor, which would read them as the system.
    const kept = (store.schema.tryDefinition(commit.hostChanged.kind) as { readonly host?: string } | undefined)?.host !== undefined;
    if (!kept || workflow.runsAs === undefined) return [];
    const ids = [...new Set((commit.hostChanged.ids ?? []).filter((id): id is string => typeof id === "string" && id.length > 0))];
    // Records named, none of them readable: nothing changed to run over. Named none at all, the kind's whole window did.
    if (commit.hostChanged.ids !== undefined && ids.length === 0) return [];
    const asked = typeof commit.hostChanged.by === "string" ? /^workflow:([^:]+):(.+)$/.exec(commit.hostChanged.by) : null;
    // A run of its own asked the act: the host's change never starts it again. Another's carries the chain.
    if (asked?.[1] === workflow.name) return [];
    const by = asked ? { workflow: asked[1]!, run: runOfRequest(commit.hostChanged.by!) } : undefined;
    return workflow.when.filter((trigger) => "hostChanged" in trigger && trigger.hostChanged === commit.hostChanged.kind).map((trigger) => ({ trigger, records: ids, ...(by ? { by } : {}) }));
  }
  // The seat its run acts as, mark and all (`workflowSeat`): so a change its own run made is its own.
  const who = workflowSeat(workflow, workflow.mark !== undefined ? { mark: workflow.mark } : undefined);
  const fired: FiredTrigger[] = [];
  workflow.when.forEach((trigger, at) => {
    if (!("made" in trigger) && !("changed" in trigger)) return;
    const kind = "made" in trigger ? trigger.made : trigger.changed;
    const subscription: Subscription = { id: `workflow:${workflow.name}:${at}`, who, app: "", when: "made" in trigger ? { on: "created", kind } : { on: "changed", kind }, at: "" };
    const records = new Set<string>();
    for (const match of matchSubscriptions(given, commit.ops, [subscription])) {
      for (const record of match.records) {
        if (record.kind !== kind) continue;
        if ("made" in trigger ? record.change !== "created" : record.change !== "changed") continue;
        if ("changed" in trigger && trigger.fields?.length && !(record.fields ?? []).some((field) => trigger.fields!.includes(field.field))) continue;
        if (!holds(trigger.where, store.graph.getNode(record.id) as AnyGraphNode | undefined, store)) continue;
        records.add(record.id);
      }
    }
    if (records.size === 0) return;
    const by = commit.ops.filter((op) => touched(op).some((id) => records.has(id))).map(workflowOrigin).find((origin) => origin !== undefined && origin.workflow !== workflow.name);
    fired.push({ trigger, records: [...records], ...(by ? { by } : {}) });
  });
  return fired;
}
