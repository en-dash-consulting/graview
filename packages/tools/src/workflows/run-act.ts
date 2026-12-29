import { pluralOf, type AnyGraphNode, type AnySchema, type MutationCall, type Operation, type Principal, type Store } from "@graview/core";
import { isHostAct } from "@graview/core/host";
import { farReferenceOf, isFarReference, keyedId, recordsOver, workflowKey, workflowValue, type ActStep } from "@graview/core/workflows";
import { refusalSentence } from "./refusal.js";
import type { StepContext, StepRunner } from "./types.js";

/*
 * RUN AN ACT (Roadmap f-job-step-types, f-job-idempotency): once, or once
 * per record `over` picks as the run's author sees them — the record the
 * act's subject when the step does not say it, and what `{ expr }` values
 * read.
 *
 * A KEY MAKES A RERUN AN UPDATE. A step that says `key` makes each record
 * under an id worked out from the workflow's name and the key
 * (`<prefix>:wf.<workflow>.<key>`), asked for as a client asks for one
 * (f-1-0-client-ids), so the store itself refuses a second record of the
 * same key. A rerun finds the record it made last time by that id — or, for
 * an act that makes its own ids, by the key kept on the lineage of the op
 * that made it — and changes only what differs, through the kind's edit;
 * nothing differing is nothing new. A record a person removed since is not
 * made again: the run holds it back and says so. Without `key`, a call
 * that would change nothing is not made.
 *
 * OVER A KIND THE HOST KEEPS (Graview HQ feature:f-host-backed-kinds): the
 * records are those the host said changed, as the run's seat read them
 * (`StepContext.hostRecords`), never a sweep of the kind; and an act that is
 * the host's own goes to the host (`StepContext.changeHost`).
 */

/** The record an earlier run of this workflow made under a key, by the key on the lineage of the op that made it. */
function madeUnderKey(store: Store<AnySchema>, author: string | undefined, key: string): string | undefined {
  for (const op of [...store.log.all()].reverse()) {
    if (op.author.id !== author || (op.lineage as { key?: unknown } | undefined)?.key !== key) continue;
    const added = op.primitives.find((primitive) => primitive.op === "add-node");
    if (added && added.op === "add-node") return added.node.id;
  }
  return undefined;
}

/** Whether the log ever held a record under this id. */
const everMade = (store: Store<AnySchema>, id: string): boolean => store.log.all().some((op: Operation) => op.primitives.some((primitive) => primitive.op === "add-node" && primitive.node.id === id));

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The fields a would-be record sets that a record already standing holds otherwise. */
function differing(store: Store<AnySchema>, made: Readonly<Record<string, unknown>>, standing: AnyGraphNode): Record<string, unknown> {
  const definition = store.schema.tryDefinition(standing.kind as string) as { fields?: { shape?: Record<string, unknown> } } | undefined;
  const fields = Object.keys(definition?.fields?.shape ?? {});
  const out: Record<string, unknown> = {};
  for (const field of fields) if (field in made && !same(made[field], (standing as Record<string, unknown>)[field])) out[field] = made[field];
  return out;
}

/** The first record a call would make, as a preview says it, and the id the act minted. */
function wouldMake(store: Store<AnySchema>, call: MutationCall, author: Principal, at: number): { node?: AnyGraphNode; minted?: string } {
  // At the run's instant, as the change it asks for is made: what it would stamp is what it will.
  const preview = store.previewAll([call], { author, at });
  const added = preview.primitives.find((primitive) => primitive.op === "add-node");
  return { ...(added && added.op === "add-node" ? { node: added.node as AnyGraphNode } : {}), ...(preview.minted?.[0] ? { minted: preview.minted[0] } : {}) };
}

/** One call, keyed: made under its key's id, or the record made last time changed to fit. */
function keyed(call: MutationCall, key: string, context: StepContext, basis: string): void {
  const store = context.store;
  const author = context.principal as Principal;
  let made: ReturnType<typeof wouldMake>;
  try {
    made = wouldMake(store, call, author, context.now);
  } catch {
    // Refused as it stands: the door says why, in the store's words.
    context.change({ calls: [call], basis, key });
    return;
  }
  if (!made.node) {
    // An act that makes nothing: run it only where it would change something.
    if (!store.wouldChange(call, author)) return;
    context.change({ calls: [call], basis, key });
    return;
  }
  const prefix = (made.minted ?? made.node.id).includes(":") ? (made.minted ?? made.node.id).split(":")[0]! : undefined;
  const id = prefix ? keyedId(prefix, context.workflow.name, key) : undefined;
  const standingId = (id && store.graph.getNode(id) ? id : undefined) ?? madeUnderKey(store, context.principal.id, key);
  const standing = standingId ? (store.graph.getNode(standingId) as AnyGraphNode | undefined) : undefined;
  if (standing) {
    const changes = differing(store, made.node as Record<string, unknown>, standing);
    if (Object.keys(changes).length === 0) return;
    const edit = `edit-${standing.kind as string}`;
    let takes = false;
    try {
      const writes = (store.mutation(edit) as { writes?: readonly string[] }).writes ?? [];
      takes = Object.keys(changes).every((field) => writes.includes(field));
    } catch {
      takes = false;
    }
    if (!takes) return context.holdBack(`“${key}” was made by an earlier run and now differs in ${Object.keys(changes).join(", ")}, which no edit of its kind changes.`);
    context.change({ calls: [{ name: edit, args: { id: standing.id, ...changes } }], basis: `${basis} (again, for “${key}”)`, key });
    return;
  }
  if ((id && everMade(store, id)) || (standingId && !standing)) return context.holdBack(`What it made for “${key}” was removed since; it is not made again.`);
  // Under the key's id where the act takes one asked for; else under its own, the key kept on the lineage.
  const asked = id ? { ...call, args: { ...call.args, id } } : call;
  let takesId = id !== undefined;
  if (takesId) {
    try {
      store.previewAll([asked], { author, at: context.now });
    } catch {
      takesId = false;
    }
  }
  context.change({ calls: [takesId ? asked : call], basis, key });
}

/*
 * AN ACT OF ANOTHER APP (`@self/graview-public/set-ticket-status`, Roadmap
 * f-workflow-steps-in-another-app): run through the host's `FarApps`, once
 * or once per record `over` picks here, its arguments read on that record;
 * never written into that app's store from here. The step's `key` goes to
 * that app on the lineage, for its host to make a rerun an update.
 */
async function runFarAct(step: ActStep, context: StepContext): Promise<void> {
  const ref = farReferenceOf(step.act);
  if (!ref) return context.skipped(`“${step.act}” names no act of another app.`);
  const app = await context.otherApp(ref.address);
  if ("refused" in app) return context.skipped(refusalSentence(app.refused));
  const where = app.shape.name ? `${app.shape.name} (${ref.address})` : ref.address;
  if (!Object.hasOwn(app.shape.acts, ref.name)) return context.skipped(`${where} has no act “${ref.name}”.`);
  const store = context.store;
  const now = { at: new Date(context.now).toISOString(), today: context.today };
  for (const record of recordsOf(step, context, now)) {
    const args: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(step.args ?? {})) args[name] = workflowValue(value, record, context.seen, now);
    const basis = `“${context.workflow.title}”${record ? ` for ${String((record as Record<string, unknown>)["name"] ?? (record as Record<string, unknown>)["title"] ?? record.id)}` : ""}`;
    const key = step.key !== undefined ? workflowKey(step.key, { ...(record ?? {}), ...args }) : undefined;
    await context.changeFar({ address: ref.address, app, act: ref.name, args, basis, ...(key !== undefined ? { key } : {}), ...(record !== undefined ? { source: lastWrote(store, record.id) } : {}) });
  }
}

/** The records a step runs over: none (once, on no record), those `over` picks here, or those the host said changed. */
function recordsOf(step: ActStep, context: StepContext, now: { readonly at: string; readonly today: string }): (AnyGraphNode | undefined)[] {
  const store = context.store;
  if (!step.over) return [undefined];
  const over = step.over;
  const kept = (store.schema.tryDefinition(over.kind) as { readonly host?: string } | undefined)?.host !== undefined;
  const records = kept
    ? (context.hostRecords(over.kind) ?? []).filter((record) => {
        if (over.where === undefined) return true;
        try {
          return workflowValue({ expr: over.where }, record, context.seen, now) === true;
        } catch {
          return false;
        }
      })
    : // Read as the run's seat sees them: a value it works out says nothing its seat may not see.
      recordsOver(store, over, context.principal as Principal).map((id) => context.seen.graph.getNode(id) as AnyGraphNode | undefined);
  const picked = over.limit === undefined || !kept ? records : records.slice(0, over.limit);
  if (picked.length === 0) context.note(`Step ${context.index + 1}: no ${pluralOf(store.schema, over.kind).toLowerCase()} to run over.`);
  return picked;
}

/** The last op that wrote a record (made, changed or removed it), by id; behind the horizon, the horizon. */
function lastWrote(store: Store<AnySchema>, id: string): string {
  const ops = store.log.all();
  for (let at = ops.length - 1; at >= 0; at--) {
    const op = ops[at]!;
    if (op.primitives.some((one) => (one.op === "add-node" || one.op === "remove-node" ? one.node.id === id : "id" in one && (one as { readonly id?: unknown }).id === id))) return op.id;
  }
  return `horizon:${store.log.horizon}`;
}

export const runActStep: StepRunner<ActStep> = {
  key: "act",
  async run(step, context) {
    if (isFarReference(step.act)) return runFarAct(step, context);
    const store = context.store;
    const now = { at: new Date(context.now).toISOString(), today: context.today };
    let subjectArg: string | undefined;
    try {
      subjectArg = (store.mutation(step.act) as { subject?: { arg: string } }).subject?.arg;
    } catch {
      return context.skipped(`the app has no act “${step.act}”.`);
    }
    const toHost = isHostAct(store, { name: step.act, args: {} });
    const hostKind = (store.declaredAct(step.act) as { readonly hostKind?: string } | undefined)?.hostKind;
    for (const record of recordsOf(step, context, now)) {
      const args: Record<string, unknown> = {};
      for (const [name, value] of Object.entries(step.args ?? {})) args[name] = workflowValue(value, record, context.seen, now);
      // The record is the act's subject where the act is on its kind: a host's record is never handed to an act on a kind kept here.
      const fromHost = record !== undefined && (store.schema.tryDefinition(record.kind as string) as { readonly host?: string } | undefined)?.host !== undefined;
      const ownKind = toHost ? fromHost && record?.kind === hostKind : !fromHost;
      if (record && subjectArg && args[subjectArg] === undefined && ownKind) args[subjectArg] = record.id;
      const call: MutationCall = { name: step.act, args };
      const basis = `“${context.workflow.title}”${record ? ` for ${String((record as Record<string, unknown>)["name"] ?? record.id)}` : ""}`;
      if (toHost) await context.changeHost({ call, basis });
      else if (step.key !== undefined) keyed(call, workflowKey(step.key, { ...(record ?? {}), ...args }), context, basis);
      else {
        let changes = true;
        try {
          changes = store.wouldChange(call, context.principal as Principal);
        } catch {
          changes = true;
        }
        if (changes) context.change({ calls: [call], basis });
      }
    }
  },
};
