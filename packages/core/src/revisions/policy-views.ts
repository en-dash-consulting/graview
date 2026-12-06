/*
 * THE VIEWS A POLICY REFUSES, AND THE VIEWS A CHANGE TO IT BREAKS (Graview
 * HQ feature:f-places-and-views-by-role).
 *
 * A view's manifest names the acts it calls and the kinds it reads. A
 * change to who may do and see what — the first sight, a grant taken away,
 * a role renamed — can leave a view calling an act its seats are refused or
 * reading a kind they are not shown, and the view says nothing until it is
 * drawn again. Judged here against the manifests the host keeps: each role
 * the view is drawn for (its `roles`, else every role the app declares) is
 * a seat that may run an act or not, and see a kind or not.
 *
 *   - `viewsRefusedByPolicy`: what the policy refuses a view now — an act
 *     no seat it is drawn for may call, a kind none of them is shown — as
 *     the problems a host lists beside `graview check`'s.
 *   - `viewsPolicyBreaks`: what a change to the policy took from each view,
 *     by name — an act a role it is drawn for could call before and cannot
 *     after, a kind it read and is not shown after — and in words, for the
 *     change's preview.
 *
 * Pure: two stores judge the before and the after; nothing is kept.
 */
import type { GraviewApp } from "../app.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { humanizeField, withArticle } from "../schema/define-node.js";
import { Store } from "../store.js";
import { declaredRolesOf, VISITOR_SEAT } from "../views/seen-by-role.js";
import type { HostView } from "../views/types.js";
import type { ViewProblem } from "./problems.js";

/** What one view loses to a change of the policy, for the roles it is drawn for. */
export interface ViewPolicyLoss {
  /** The view, by its manifest's name. */
  readonly view: string;
  readonly title?: string;
  /** Each act it calls that a role could call before and cannot after, with those roles. */
  readonly acts: readonly { readonly act: string; readonly roles: readonly string[] }[];
  /** Each kind it reads that a role was shown before and is not after, with those roles. */
  readonly kinds: readonly { readonly kind: string; readonly roles: readonly string[] }[];
}

/** What a change to the policy takes from the host's views: each one by name, and in words. */
export interface ViewPolicyBreaks {
  readonly views: readonly ViewPolicyLoss[];
  readonly said: readonly string[];
}

type Judged = Pick<GraviewApp<AnySchema>, "schema" | "mutations" | "policy" | "forms">;

/** A seat holding one role, as the policy judges it; a visitor as a seat nobody joined with. */
const seatOf = (role: string): Principal => (role === VISITOR_SEAT ? { kind: "visitor", id: "visitor~judged", roles: [VISITOR_SEAT] } : { kind: "human", id: `role~${role}`, roles: [role] });

/** The roles a view is drawn for, as seats: its own list, else every role the app declares. */
const rolesOfView = (app: Judged, view: HostView): readonly string[] => view.roles ?? declaredRolesOf(app);

const actsOf = (view: HostView): readonly string[] => [...new Set((view.acts ?? []).map((one) => (typeof one === "string" ? one : one.act)))];
const kindsOf = (view: HostView): readonly string[] => [...new Set([...(view.attach === "home" ? [] : [view.attach]), ...(view.reads?.kinds ?? [])])];

/** What each role may call and is shown, judged once per role. */
function judge(app: Judged) {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
  const acts = new Set(store.allMutations().map((mutation) => mutation.name));
  const memo = new Map<string, { readonly calls: ReadonlySet<string>; readonly kept: ReadonlySet<string> }>();
  const of = (role: string) => {
    let one = memo.get(role);
    if (!one) {
      const seat = seatOf(role);
      one = { calls: new Set(store.permittedMutations(seat).map((mutation) => mutation.name)), kept: store.kindsKeptFrom(seat) };
      memo.set(role, one);
    }
    return one;
  };
  const kinds = new Set(app.schema.kinds as readonly string[]);
  return {
    /** Whether a role may call an act the app has; an act it lacks is the manifest's fault, said by its own checks. */
    /** Whether the app has an act or a kind at all: only what it had is what a change can take. */
    has: (name: string, as: "act" | "kind") => (as === "act" ? acts.has(name) : kinds.has(name)),
    calls: (role: string, act: string) => !acts.has(act) || of(role).calls.has(act),
    /** Whether a role is shown a kind the app has. */
    sees: (role: string, kind: string) => !kinds.has(kind) || !of(role).kept.has(kind),
  };
}

const rolesWords = (roles: readonly string[]): string => {
  const said = roles.map((role) => (role === VISITOR_SEAT ? "a visitor" : withArticle(humanizeField(role).toLowerCase())));
  return said.length <= 1 ? (said[0] ?? "") : `${said.slice(0, -1).join(", ")} or ${said.at(-1)}`;
};

/** One refusal of a view, as the checker says it: what is refused and how to mend it. */
export interface ViewPolicyRefusal {
  readonly view: string;
  readonly at: string;
  readonly code: "view-act-refused" | "view-kind-unseen";
  readonly message: string;
  readonly fix: string;
}

/** What the policy refuses each view now, as `graview check` says it (`viewsRefusedByPolicy` says it as a host's problems). */
export function viewPolicyRefusals(app: Judged, views: readonly HostView[]): readonly ViewPolicyRefusal[] {
  if (!app.policy) return [];
  const judged = judge(app);
  const out: ViewPolicyRefusal[] = [];
  for (const view of views) {
    const roles = rolesOfView(app, view);
    if (roles.length === 0) continue;
    const called = `The view "${view.title ?? view.name}"`;
    for (const act of actsOf(view)) {
      if (roles.some((role) => judged.calls(role, act))) continue;
      out.push({ view: view.name, at: `acts.${act}`, code: "view-act-refused", message: `${called} calls "${act}", which the policy lets none of the seats it is drawn for (${rolesWords(roles)}) run, so every press of it is refused.`, fix: `Grant "${act}" to a role it is drawn for, or take the act out of the view.` });
    }
    for (const kind of kindsOf(view)) {
      if (roles.some((role) => judged.sees(role, kind))) continue;
      out.push({ view: view.name, at: `reads.${kind}`, code: "view-kind-unseen", message: `${called} reads ${kind}, which the policy shows none of the seats it is drawn for (${rolesWords(roles)}), so it is handed none.`, fix: `Add a sight of ${kind} for a role it is drawn for, or stop reading it.` });
    }
  }
  return out;
}

/**
 * WHAT THE POLICY REFUSES A VIEW NOW: each act it calls that no seat it is
 * drawn for may call, and each kind it reads none of them is shown — keyed
 * so a host files each fault once (`view-act-refused:<view>:<act>`,
 * `view-kind-unseen:<view>:<kind>`). An app with no policy refuses nothing.
 */
export function viewsRefusedByPolicy(app: Judged, views: readonly HostView[]): readonly ViewProblem[] {
  return viewPolicyRefusals(app, views).map((one) => ({ view: one.view, at: one.at, key: `${one.code}:${one.view}:${one.at.slice(one.at.indexOf(".") + 1)}`, says: `${one.message} ${one.fix}` }));
}

/**
 * WHAT A CHANGE TO THE POLICY TOOK FROM THE HOST'S VIEWS: for each view, by
 * name, the acts it calls that a role it is drawn for could call before and
 * cannot after, and the kinds it reads that such a role was shown before
 * and is not after. Said in words for the change's preview; a change that
 * takes nothing says nothing.
 */
export function viewsPolicyBreaks(before: Judged, after: Judged, views: readonly HostView[]): ViewPolicyBreaks {
  if (views.length === 0 || (!before.policy && !after.policy)) return { views: [], said: [] };
  const was = judge(before);
  const now = judge(after);
  const out: ViewPolicyLoss[] = [];
  const said: string[] = [];
  for (const view of views) {
    const roles = [...new Set([...rolesOfView(before, view), ...rolesOfView(after, view)])];
    const acts = actsOf(view).flatMap((act) => {
      if (!was.has(act, "act")) return [];
      const lost = roles.filter((role) => was.calls(role, act) && !now.calls(role, act));
      return lost.length > 0 ? [{ act, roles: lost }] : [];
    });
    const kinds = kindsOf(view).flatMap((kind) => {
      if (!was.has(kind, "kind")) return [];
      const lost = roles.filter((role) => was.sees(role, kind) && !now.sees(role, kind));
      return lost.length > 0 ? [{ kind, roles: lost }] : [];
    });
    if (acts.length === 0 && kinds.length === 0) continue;
    out.push({ view: view.name, ...(view.title !== undefined ? { title: view.title } : {}), acts, kinds });
    const parts = [
      ...acts.map((one) => `"${one.act}" for ${rolesWords(one.roles)}`),
      ...kinds.map((one) => `${one.kind} for ${rolesWords(one.roles)}`),
    ];
    said.push(`The view "${view.title ?? view.name}" loses ${parts.join(", ")}: ${acts.length > 0 ? "a press of what it lost is refused" : ""}${acts.length > 0 && kinds.length > 0 ? ", and " : ""}${kinds.length > 0 ? "it is handed none of what it lost" : ""}.`);
  }
  return { views: out, said };
}
