import { ActRefusal } from "../refused.js";
import type { MutationCall } from "../mutations/types.js";
import type { Operation } from "../ops/types.js";
import { PermissionDeniedError, type Principal } from "../permissions/types.js";
import { hostActorOf } from "./by.js";
import type { AnySchema } from "../schema/schema.js";
import type { AppendOp, Store } from "../store.js";
import { hostNodeOf } from "./held.js";
import type { HostActBy } from "./types.js";
export { hostActorOf } from "./by.js";
import { servedHostRecord, withinDeadline, type HostBinding } from "./window.js";

/*
 * ONE OF THE HOST'S ACTS, ASKED AS THE SEAT (Graview HQ
 * feature:f-host-backed-kinds). Judged here in order, each before the host
 * is asked: who may run it (`by`, on the seat's kind of author, never on
 * what a client says it came through), the policy's grant, its arguments,
 * the record as the host answers it for this seat and as its sight serves
 * it, the act's condition over that record, and whether the host still
 * answers the act. Only then is the host asked; what it refuses is said as
 * it said it. What it did is one op of history (`hostActed`), with no
 * primitives: nothing of the host's record is kept here.
 */

/** The host said not now: try again after `retryAfterMs`. Said on the wire as `busy`. */
export class HostBusy extends Error {
  constructor(
    readonly sentence: string,
    readonly retryAfterMs: number,
  ) {
    super(sentence);
    this.name = "HostBusy";
  }
}

/**
 * THE HOST DID NOT ANSWER IN TIME, so whether it did the act is not known:
 * not a refusal, which would have the person press again under a new
 * request. The change is kept and sent again as it was, under the same
 * request id, which the host answers once.
 */
export class HostUnreached extends Error {
  constructor(readonly sentence: string) {
    super(sentence);
    this.name = "HostUnreached";
  }
}

/** What one of the host's acts did here: its op, the records the host said changed (to read again), and where to go. */
export interface HostActDone {
  readonly batch: string;
  readonly ops: readonly Operation[];
  readonly changed: readonly { readonly kind: string; readonly ids?: readonly string[] }[];
  readonly navigate?: string;
}

/** Whether a call is to one of the host's acts: those go to the host, never through `apply`. */
export function isHostAct(store: Store<AnySchema>, call: MutationCall): boolean {
  return (store.declaredAct(call.name) as { readonly host?: string } | undefined)?.host !== undefined;
}

const refuse = (sentence: string, reason: ConstructorParameters<typeof ActRefusal>[1] = "refused"): never => {
  throw new ActRefusal(sentence, reason);
};

/** ONE OF THE HOST'S ACTS, judged here and asked of the host as `seat`. Throws a refusal (`ActRefusal`, `PermissionDeniedError`) or `HostBusy`. */
export async function actOnHost(binding: HostBinding, store: Store<AnySchema>, seat: Principal, call: MutationCall, options: { readonly requestId: string; readonly via?: string; readonly batch?: string; readonly signal?: AbortSignal; readonly land?: (op: AppendOp, batch: string | undefined) => readonly Operation[] }): Promise<HostActDone> {
  const mutation = store.declaredAct(call.name) as (ReturnType<Store<AnySchema>["declaredAct"]> & { readonly host?: string; readonly hostKind?: string; readonly by?: readonly HostActBy[] }) | undefined;
  if (!mutation || mutation.host === undefined) return refuse(`"${call.name}" is not one of the host's acts`, "invalid");
  const title = mutation.title ?? mutation.name;
  const kind = mutation.hostKind;
  const bound = kind === undefined ? undefined : binding.kinds.get(kind);
  if (kind === undefined || !bound) return refuse(`"${title}" changes records that aren't kept here.`);

  // Who may run it, on the seat's kind of author: a person alone when the act says nothing.
  const by = mutation.by ?? ["person"];
  const actor = hostActorOf(seat);
  if (actor === undefined || !by.includes(actor)) {
    const sentence = actor === "agent" ? `Only a person can ${title.toLowerCase()}, on the app's own page.` : actor === "person" ? `Only an agent can ${title.toLowerCase()} here.` : `"${title}" can't be done from here.`;
    throw new PermissionDeniedError({ mutation: call.name, kind, message: sentence, wouldNeed: [] });
  }

  // The policy's grant, on the act's own kind: whose record it is, the host judges.
  const subjectArg = mutation.subject?.arg;
  const args: Record<string, unknown> = { ...(call.args ?? {}) };
  const id = subjectArg !== undefined && typeof args[subjectArg] === "string" ? (args[subjectArg] as string) : undefined;
  if (subjectArg !== undefined) delete args[subjectArg];
  const verdict = store.permits({ name: call.name, args }, seat);
  if (!verdict.ok) throw new PermissionDeniedError(verdict.refusal);

  // Its arguments, as the act takes them.
  const parsed = (mutation.input as { safeParse?(value: unknown): { success: boolean; error?: { issues?: readonly { message: string }[] } } }).safeParse?.({ ...(call.args ?? {}) });
  if (parsed && !parsed.success) refuse(`"${title}": ${parsed.error?.issues?.[0]?.message ?? "these arguments don't fit"}`, "invalid");
  if (subjectArg !== undefined && id === undefined) refuse(`"${title}" needs the record it is on.`, "invalid");

  // The record as the host answers it for this seat, and as its sight serves it: one the seat is not served is not there.
  if (id !== undefined) {
    let answered;
    try {
      answered = (await withinDeadline(binding, (signal) => binding.host.read(seat, kind, [id], signal), options.signal))[0];
    } catch {
      return refuse(`Couldn't reach ${binding.name}. Try again.`);
    }
    const served = answered && answered.id === id ? servedHostRecord(binding, store as never, seat, kind, answered) : undefined;
    if (!served) refuse("That record isn't there any more.", "missing");
    const condition = (mutation as { readonly condition?: { refusedBy(graph: unknown, subject: unknown, args: Record<string, unknown>): string | undefined } }).condition;
    if (condition) {
      const node = hostNodeOf(kind, served!);
      const graph = new Proxy(store.graph, {
        get(target, prop) {
          if (prop === "getNode") return (asked: string) => (asked === id ? node : target.getNode(asked));
          if (prop === "has") return (asked: string) => asked === id || target.has(asked);
          const value = Reflect.get(target, prop, target);
          return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        },
      });
      const no = condition.refusedBy(graph, node, { ...(call.args ?? {}) });
      if (no !== undefined) refuse(no);
    }
  }

  // An act the host no longer answers is a change in the host, said so; never asked.
  let answers: boolean;
  try {
    answers = binding.host.manifest().collections[bound.collection]?.acts.includes(mutation.host) === true;
  } catch {
    answers = false;
  }
  if (!answers) refuse(`This changed in ${binding.name}.`);

  let acted;
  try {
    acted = await withinDeadline(binding, (signal) => binding.host.act(seat, kind, mutation.host!, id ?? null, args, { requestId: options.requestId, signal }), options.signal);
  } catch {
    throw new HostUnreached(`Couldn't reach ${binding.name}. Trying again.`);
  }
  if (!acted || acted.ok !== true) {
    const refused = acted as { readonly refused?: unknown; readonly retryAfterMs?: unknown } | undefined;
    const sentence = typeof refused?.refused === "string" && refused.refused.length > 0 ? refused.refused : `${binding.name} said no.`;
    if (typeof refused?.retryAfterMs === "number" && Number.isFinite(refused.retryAfterMs) && refused.retryAfterMs > 0) throw new HostBusy(sentence, refused.retryAfterMs);
    return refuse(sentence);
  }

  const said = typeof acted.said === "string" && acted.said.trim().length > 0 ? acted.said.trim() : title;
  const op: AppendOp = { author: seat, intent: said, mutation: { name: call.name, args: { ...(call.args ?? {}) } }, primitives: [], hostActed: { kind, act: call.name, ids: id === undefined ? [] : [id] }, ...(options.via ? { via: options.via as never } : {}), ...(id !== undefined ? { described: [id] } : {}) };
  // Kept where the caller keeps what lands (a server holding its flush), else in the store.
  const ops = options.land ? options.land(op, options.batch) : store.append([op], options.batch ? { batch: options.batch } : {});
  const changed = (Array.isArray(acted.changed) ? acted.changed : []).filter((one) => binding.kinds.has(one?.kind)).map((one) => ({ kind: one.kind, ...(Array.isArray(one.ids) ? { ids: one.ids.filter((x: unknown): x is string => typeof x === "string") } : {}) }));
  // The record it was on is read again whatever the host said; an act on none reads its kind again.
  if (!changed.some((one) => one.kind === kind)) changed.push(id === undefined ? { kind } : { kind, ids: [id] });
  return { batch: ops[0]!.batch, ops, changed, ...(typeof acted.navigate === "string" ? { navigate: acted.navigate } : {}) };
}
