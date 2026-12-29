import { actingAs, cameByLink, isBounded, isSystem, isVisitorSeat } from "../permissions/policy.js";
import type { Policy, Principal } from "../permissions/types.js";
import { canonicalize } from "../document/canonical.js";
import { ownerRolesOfFolded } from "../rooms/kind.js";
import type { WorkflowSetter } from "../workflow-shape.js";

/*
 * WHO SET A WORKFLOW, AND WHAT THEY MAY SET: a workflow acts with no more
 * than whoever last set it may. An edit a host makes by a seat
 * (`EditOptions.by`) writes that seat on the workflow (`setBy`); the
 * checker, the edit and a run each ask `workflowSetterRefusal`. Apart from
 * the rest of the workflows, so an edit reaches it without them.
 */

/** The seat an edit was made by, as a workflow keeps it (`setBy`): the person an agent acts for, with the roles both hold; none for the host's own system. */
export function workflowSetterOf(by: Principal): WorkflowSetter | undefined {
  if (isSystem(by)) return undefined;
  const acting = actingAs(by);
  const name = by.onBehalfOf?.name ?? by.name;
  return { ...(acting.id !== undefined ? { id: acting.id } : {}), ...(name !== undefined ? { name } : {}), mark: freshMark(), roles: Array.isArray(acting.roles) ? [...acting.roles] : [] };
}

/** A mark nobody can work out from who set a workflow: sixteen random hex digits. */
function freshMark(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The roles that are the app's owners (`ownerRolesOfFolded`): `owner`, or where the policy names none, the roles that may change everything; everybody without a policy. Read alike off a document's policy and a compiled app's, the framework's rooms folded in. */
export const workflowOwnersOf = (policy: Policy | undefined): readonly string[] | "*" => ownerRolesOfFolded(policy);

/** Whether a seat is one of the app's owners (`workflowOwnersOf`), an agent judged by the roles it shares with the person it acts for: who is told why a run did not go ahead. */
export function isWorkflowOwner(seat: Principal, owners: readonly string[] | "*"): boolean {
  if (isSystem(seat) || cameByLink(seat) || isVisitorSeat(seat) || isBounded(seat)) return false;
  const held = actingAs(seat).roles;
  const roles = Array.isArray(held) ? held : [];
  return owners === "*" || roles.some((role) => owners.includes(role));
}

/**
 * WHETHER A SEAT MAY SET A WORKFLOW AS IT IS: the host's system may; the
 * app's owners (`workflowOwnersOf`) may; any other member may set one that
 * runs as a role they hold (`runsAs`), and none that runs as the app's own
 * actor or reaches another app. A seat that only looks, a visitor and a person on the link may
 * set none. Undefined where it may; else why not, in the words the app's
 * owner reads (a run says everybody else less, `WORKFLOW_SETTER_REFUSED`).
 * No seat at all is somebody who is no longer a member.
 */
export function workflowSetterRefusal(workflow: { readonly title: string; readonly runsAs?: string; readonly steps?: readonly unknown[] }, setter: Principal | undefined, owners: readonly string[] | "*"): string | undefined {
  if (setter === undefined) return `“${workflow.title}” was last set by somebody who is no longer a member of the app. Set it again to run it.`;
  if (isSystem(setter)) return undefined;
  const who = setter.onBehalfOf?.name ?? setter.name ?? "whoever last set it";
  if (cameByLink(setter) || isVisitorSeat(setter) || isBounded(setter)) return `“${workflow.title}” was set by ${who}, who is not a member who may change the app.`;
  if (isWorkflowOwner(setter, owners)) return undefined;
  // A role's name means what it does here only: in another app the same name may give more.
  if (reachesAnotherApp(workflow.steps)) return `“${workflow.title}” reaches another app, which only the app's owner may have a workflow do, and ${who} is not the owner. Have the owner set it.`;
  const held = actingAs(setter).roles;
  const roles = Array.isArray(held) ? held : [];
  if (workflow.runsAs !== undefined) return roles.includes(workflow.runsAs) ? undefined : `“${workflow.title}” runs as “${workflow.runsAs}”, a role ${who} does not hold: a workflow acts with no more than whoever set it may. Somebody who holds “${workflow.runsAs}” can set it again, or it can run as a role ${who} holds.`;
  return `“${workflow.title}” says no role to run as, so it runs as the app's own actor, which only the app's owner may set, and ${who} is not the owner. Say the role it runs as (runsAs), or have the owner set it.`;
}

/** Who set a workflow, as its own record says (`setBy`), judged as a seat holding the roles it held then. */
export const setterAsKept = (setBy: WorkflowSetter): Principal => ({ kind: "human", ...(setBy.id !== undefined ? { id: setBy.id } : {}), ...(setBy.name !== undefined ? { name: setBy.name } : {}), roles: [...(setBy.roles ?? [])] });

/** What a run that its setter may not make says to everybody but the app's owner. */
export const WORKFLOW_SETTER_REFUSED = "did not run: it cannot run as it is set. The app's owner can see why.";


type Doc = Record<string, unknown>;
const isDoc = (value: unknown): value is Doc => typeof value === "object" && value !== null && !Array.isArray(value);
const withoutSetter = (workflow: unknown): string => {
  if (!isDoc(workflow)) return canonicalize(workflow);
  // Pausing and resuming change when it runs, not what it does.
  const { setBy: _setBy, status: _status, ...rest } = workflow;
  return canonicalize(rest);
};

/** Every word a workflow says, in any of its strings: what it may name of the app. */
function wordsOf(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") {
    out.add(value);
    for (const word of value.split(/[^A-Za-z0-9_-]+/)) if (word) out.add(word);
  } else if (Array.isArray(value)) for (const one of value) wordsOf(one, out);
  else if (isDoc(value)) for (const [key, one] of Object.entries(value)) if (key !== "setBy") wordsOf(one, out);
  return out;
}

/**
 * WHAT A WORKFLOW RUNS ON, read loosely off a declaration and generously:
 * each kind it says by name anywhere, each act it says, and each act that
 * names one of those kinds or is named for one (`edit-<kind>`,
 * `archive-<kind>`), since a step calls those without saying them.
 */
export function actsNamedBy(workflow: unknown, document: Doc = {}, index: ActsByKind = actsByKind(document)): { readonly kinds: readonly string[]; readonly acts: readonly string[] } {
  const words = wordsOf(workflow);
  const kinds = Object.keys(isDoc(document["kinds"]) ? (document["kinds"] as Doc) : {}).filter((kind) => words.has(kind));
  const acts = isDoc(document["acts"]) ? (document["acts"] as Doc) : {};
  const named = new Set([...words].filter((word) => Object.hasOwn(acts, word)));
  for (const kind of kinds) for (const act of index.get(kind) ?? []) named.add(act);
  return { kinds, acts: [...named] };
}

/** The acts that name each kind of a document, or are named for one (`edit-<kind>`): read once for every workflow judged against it. */
export type ActsByKind = ReadonlyMap<string, readonly string[]>;
export function actsByKind(document: Doc): ActsByKind {
  const kinds = new Set(Object.keys(isDoc(document["kinds"]) ? (document["kinds"] as Doc) : {}));
  const longest = [...kinds].reduce((most, kind) => Math.max(most, kind.length), 0);
  const out = new Map<string, string[]>();
  const add = (kind: string, act: string) => {
    const list = out.get(kind);
    if (!list) out.set(kind, [act]);
    else if (list[list.length - 1] !== act) list.push(act);
  };
  for (const [act, spec] of Object.entries(isDoc(document["acts"]) ? (document["acts"] as Doc) : {})) {
    // Named for a kind: what follows any hyphen in its name, no longer than the longest kind's name.
    for (let at = act.indexOf("-", Math.max(0, act.length - longest - 1)); at >= 0; at = act.indexOf("-", at + 1)) {
      const tail = act.slice(at + 1);
      if (kinds.has(tail)) add(tail, act);
    }
    for (const word of wordsOf(spec)) if (kinds.has(word)) add(word, act);
  }
  return out;
}

/** Whether a change rewrote anything a workflow runs on: a kind or an act it reaches (`actsNamedBy`), the app's own facts, connections or publishing. */
function rewroteWhatItRunsOn(before: Doc, after: Doc, workflow: unknown, indexes?: readonly [ActsByKind, ActsByKind], said: Map<string, boolean> = new Map()): boolean {
  const part = (doc: Doc, key: string) => (isDoc(doc[key]) ? (doc[key] as Doc) : {});
  // Each part read once for every workflow judged against the same change.
  const differs = (key: string, name?: string) => {
    const at = name === undefined ? key : `${key}.${name}`;
    let out = said.get(at);
    if (out === undefined) said.set(at, (out = canonicalize((name === undefined ? before[key] : part(before, key)[name]) ?? null) !== canonicalize((name === undefined ? after[key] : part(after, key)[name]) ?? null)));
    return out;
  };
  if (differs("computed") || differs("connections") || differs("publishing")) return true;
  const reach = [actsNamedBy(workflow, before, indexes?.[0]), actsNamedBy(workflow, after, indexes?.[1])];
  return reach.some((one) => one.kinds.some((kind) => differs("kinds", kind)) || one.acts.some((act) => differs("acts", act)));
}

/** The roles that are a document's owners, read off its policy and roles. */
export function documentOwnersOf(document: Doc): readonly string[] | "*" {
  const policy = isDoc(document["policy"]) ? (document["policy"] as Doc) : undefined;
  if (!policy) return workflowOwnersOf(undefined);
  return workflowOwnersOf({ ...policy, grants: Array.isArray(policy["grants"]) ? policy["grants"] : [], ...(Array.isArray(policy["sees"]) ? {} : { sees: [] }), ...(Array.isArray(document["roles"]) ? { roles: document["roles"] } : {}) } as unknown as Policy);
}

/** One workflow a change by a seat leaves acting with more than that seat may: its name, and why, as `workflowSetterRefusal` says it. */
export interface WorkflowBeyondItsSetter {
  readonly name: string;
  readonly why: string;
}

/**
 * A DECLARATION A SEAT HANDS WHOLE, WITH WHO SET EACH WORKFLOW (`setBy`)
 * the host's word and never the declaration's: a workflow as it stood
 * before (`before`), but for who set it, keeps the setter it had; any other
 * is the seat's (`by`), or, unsaid or for the host's system, says none.
 * Beside it, each workflow the seat could not set as it now stands — one it
 * changed, or one whose kinds or acts the change rewrote — which a host
 * refuses the change for. `editDocument` holds its edits to the same.
 */
export function workflowsSetBy(before: Doc | undefined, after: Doc, by: Principal | undefined, ownersSaid?: readonly string[] | "*"): { readonly document: Doc; readonly beyond: readonly WorkflowBeyondItsSetter[] } {
  const was = isDoc(before?.["workflows"]) ? (before!["workflows"] as Doc) : {};
  const now = isDoc(after["workflows"]) ? (after["workflows"] as Doc) : undefined;
  if (!now) return { document: after, beyond: [] };
  const setter = by ? workflowSetterOf(by) : undefined;
  // Who may set it is judged by the app as it stood before the change: a change that makes its seat an owner does not make it one.
  const owners = ownersSaid ?? documentOwnersOf(before ?? {});
  const workflows: Doc = {};
  const beyond: WorkflowBeyondItsSetter[] = [];
  let indexes: readonly [ActsByKind, ActsByKind] | undefined;
  const differing = new Map<string, boolean>();
  for (const [name, workflow] of Object.entries(now)) {
    if (!isDoc(workflow)) {
      workflows[name] = workflow;
      continue;
    }
    const prior = was[name];
    // Resuming one that was paused sets it running again: judged as setting it, as pausing is not.
    const resumed = isDoc(prior) && prior["status"] === "paused" && workflow["status"] !== "paused";
    const same = prior !== undefined && !resumed && withoutSetter(prior) === withoutSetter(workflow);
    const { setBy: _said, ...own } = workflow;
    const kept = same && isDoc(prior) && prior["setBy"] !== undefined ? { ...own, setBy: prior["setBy"] } : same ? own : setter ? { ...own, setBy: setter } : own;
    workflows[name] = kept;
    if (!by || (same && !rewroteWhatItRunsOn(before ?? {}, after, own, (indexes ??= [actsByKind(before ?? {}), actsByKind(after)]), differing))) continue;
    const why = workflowSetterRefusal({ title: String(own["title"] ?? name), ...(typeof own["runsAs"] === "string" ? { runsAs: own["runsAs"] } : {}), ...(Array.isArray(own["steps"]) ? { steps: own["steps"] as unknown[] } : {}) }, by, owners);
    if (why) beyond.push({ name, why });
  }
  return { document: { ...after, workflows }, beyond };
}

/**
 * WHO IS SHOWN WHO SET EACH WORKFLOW (`setBy`): the app's owners
 * (`isWorkflowOwner`), who are told why a run of theirs did not go ahead,
 * and the host's own system, which runs the workflows by it. Nobody else —
 * not a member who may change every record, not a seat handed the
 * declaration whole for that, not a visitor — whatever else of the
 * declaration they are shown.
 */
export function seesWorkflowSetters(seat: Principal, owners: readonly string[] | "*"): boolean {
  return isSystem(seat) || isWorkflowOwner(seat, owners);
}

/**
 * THE DECLARATION WITHOUT WHO SET EACH WORKFLOW: every workflow as it is,
 * less its `setBy`. The same object where no workflow says one, so a host
 * can tell nothing changed. What every read of the declaration a seat is
 * handed goes through, unless `seesWorkflowSetters` says the seat is shown
 * it; a host that writes a seat's declaration back (`workflowsSetBy`)
 * keeps the setter each unchanged workflow had.
 */
export function withoutWorkflowSetters<D>(document: D): D {
  if (!isDoc(document) || !isDoc(document["workflows"])) return document;
  const workflows = document["workflows"] as Doc;
  if (!Object.values(workflows).some((workflow) => isDoc(workflow) && Object.hasOwn(workflow, "setBy"))) return document;
  const out: Doc = {};
  for (const [name, workflow] of Object.entries(workflows)) {
    if (!isDoc(workflow) || !Object.hasOwn(workflow, "setBy")) {
      out[name] = workflow;
      continue;
    }
    const { setBy: _setBy, ...rest } = workflow;
    out[name] = rest;
  }
  return { ...document, workflows: out } as D;
}

/** The declaration as `seat` is shown its workflows: whole for whoever `seesWorkflowSetters` names (or the host says, `sees`), else without who set each. */
export function workflowSettersSeenBy<D>(document: D, seat: Principal, sees?: boolean): D {
  return (sees ?? seesWorkflowSetters(seat, documentOwnersOf(isDoc(document) ? document : {}))) ? document : withoutWorkflowSetters(document);
}

/** Whether a workflow's steps name another app's kind or act (`@<address>/<name>`), in any of their words. */
export function reachesAnotherApp(steps: readonly unknown[] | undefined): boolean {
  return [...wordsOf(steps ?? [])].some((word) => word.startsWith("@"));
}
