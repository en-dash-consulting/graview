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
 * Pure: the policy and the sight judge the before and the after, as a
 * store with no records would (`seatJudgment`), with no store made; nothing
 * is kept.
 */
import type { GraviewApp } from "../app.js";
import { isBindingAct } from "../binding-served.js";
import { deriveMutations, derivedVia } from "../mutations/derive-edits.js";
import type { AnyMutationDefinition } from "../mutations/types.js";
import { actingAs, isSharedSeat, isSystem, permits, permittedMutations } from "../permissions/policy.js";
import { FIELD_SIGHT, partialSight, sightReaches } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import { isPlaceless } from "../rooms/kind.js";
import { isAiRoomAct } from "../rooms/shape.js";
import type { AnySchema } from "../schema/schema.js";
import { humanizeField, withArticle } from "../schema/define-node.js";
import { VISITOR_SEAT } from "../views/seen-by-role.js";
import { declaredRolesOf } from "../views/roles-list.js";
import { VISITOR_ROLE } from "../visitor-form-shape.js";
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
  /** Each form it sends whose act the visitor minted for an answer could run before and cannot after. */
  readonly forms?: readonly string[];
}

/** What a change to the policy takes from the host's views: each one by name, and in words. */
export interface ViewPolicyBreaks {
  readonly views: readonly ViewPolicyLoss[];
  readonly said: readonly string[];
}

type Judged = Pick<GraviewApp<AnySchema>, "schema" | "mutations" | "policy" | "forms">;

/** A seat holding one role, as the policy judges it; a visitor as the seat a host serves every signed-out visitor as (`Principal.shared`), naming the one visitor behind it as a host does (`visitorKey`). */
const seatOf = (role: string): Principal => (role === VISITOR_SEAT ? { kind: "human", id: "visitor~judged", roles: [VISITOR_SEAT], shared: true, visitorKey: "judged" } : { kind: "human", id: `role~${role}`, roles: [role] });

/** The visitor a host mints for each answer to a form (`formVisitor`), with the form's role, as the policy judges it. */
const formSeatOf = (role: string): Principal => ({ kind: "visitor", id: "form:judged", roles: [role] });

/** The forms a view sends (`forms` in its manifest), each run as a visitor minted for the answer, whoever presses. */
const formsOf = (view: HostView): readonly string[] => [...new Set(view.forms ?? [])];

/** The roles a view is drawn for, as seats: its own list, else every role the app declares. */
const rolesOfView = (app: Judged, view: HostView): readonly string[] => view.roles ?? declaredRolesOf(app);

const actsOf = (view: HostView): readonly string[] => [...new Set((view.acts ?? []).map((one) => (typeof one === "string" ? one : one.act)))];
const kindsOf = (view: HostView): readonly string[] => [...new Set([...(view.attach === "home" ? [] : [view.attach]), ...(view.reads?.kinds ?? [])])];

/**
 * WHAT A SEAT MAY CALL AND IS KEPT FROM, AS A STORE WITH NO RECORDS SAYS
 * IT (Graview HQ feature:f-composer-without-the-store): the acts an app
 * offers (`Store.allMutations`), those the policy offers a seat
 * (`Store.permittedMutations`) and the kinds its sight keeps from it
 * (`Store.kindsKeptFrom`), worked out from the policy and the sight alone.
 * The composer judges a change's views with it and carries no store; a
 * test holds it to the store's own answers.
 */
export function seatJudgment(app: Judged): {
  readonly acts: readonly AnyMutationDefinition<AnySchema>[];
  readonly offered: (seat: Principal) => readonly AnyMutationDefinition<AnySchema>[];
  readonly kept: (seat: Principal) => ReadonlySet<string>;
} {
  // The app's acts and those derived from its kinds, as a store registers them: a binding act is the framework's, never the app's.
  const declared = (app.mutations ?? []).filter((mutation) => !isBindingAct(mutation.name)) as AnyMutationDefinition<AnySchema>[];
  const registered = new Map<string, AnyMutationDefinition<AnySchema>>(declared.map((mutation) => [mutation.name, mutation]));
  for (const mutation of deriveMutations(app.schema, declared)) registered.set(mutation.name, mutation);
  const all = [...registered.values()];
  // What keeps a conversation with the AI is the page's AI desk's, offered as no act of the app's.
  const acts = all.filter((mutation) => !isAiRoomAct(mutation.name));
  // An act done as `$me` is not a seat's that has no record of its own, where a kind is the people: a seat judged by its role has none; nor, anywhere, the seat signed-out visitors share.
  const people = app.schema.definitions.some((definition) => definition.people);
  const offered = (seat: Principal) => {
    const policy = app.policy;
    const derived = acts.filter((mutation) => mutation.derived !== undefined && permits(policy, seat, mutation.name, mutation.derived.kind, derivedVia(app.schema, all, mutation), actingAs(seat).id).ok);
    return [...permittedMutations(policy, seat, acts.filter((mutation) => !mutation.derived)), ...derived].filter((mutation) => !(mutation.doneAsMe && (people || isSharedSeat(seat))));
  };
  const kept = (seat: Principal) => {
    const out = new Set<string>();
    // The framework's own kinds — a room's messages — are read in their room, on no list.
    for (const definition of app.schema.definitions) if (isPlaceless(definition)) out.add(definition.kind);
    const sights = app.policy?.sees ?? [];
    if (sights.length === 0 || isSystem(seat)) return out;
    // Who may make a kind sees it; a sight that shows only some fields shows nothing until field sight is loaded.
    const creatable = new Set(offered(seat).flatMap((mutation) => mutation.creates ?? []));
    const judged = FIELD_SIGHT.on === true;
    for (const kind of app.schema.kinds as readonly string[]) {
      const seeing = sights.some((sight) => sight.kinds.includes(kind) && sightReaches(app.policy, sight, seat, kind) && ((!sight.own && !sight.via && !sight.heldIn) || seat.id !== undefined) && (judged || !partialSight(sight)));
      if (!seeing && !creatable.has(kind)) out.add(kind);
    }
    return out;
  };
  return { acts, offered, kept };
}

/** How a form's visitor is kept apart from a role of the same name among those judged. */
const FORM_ROLE = "form\u0000";

/** What each role may call and is shown, judged once per role. */
function judge(app: Judged) {
  const seats = seatJudgment(app);
  const acts = new Set(seats.acts.map((mutation) => mutation.name));
  const memo = new Map<string, { readonly calls: ReadonlySet<string>; readonly kept: ReadonlySet<string> }>();
  const of = (role: string) => {
    let one = memo.get(role);
    if (!one) {
      const seat = role.startsWith(FORM_ROLE) ? formSeatOf(role.slice(FORM_ROLE.length)) : seatOf(role);
      one = { calls: new Set(seats.offered(seat).map((mutation) => mutation.name)), kept: seats.kept(seat) };
      memo.set(role, one);
    }
    return one;
  };
  const kinds = new Set(app.schema.kinds as readonly string[]);
  return {
    /** Whether a role may call an act the app has; an act it lacks is the manifest's fault, said by its own checks. */
    /** Whether the app has an act or a kind at all: only what it had is what a change can take. */
    has: (name: string, as: "act" | "kind") => (as === "act" ? acts.has(name) : kinds.has(name)),
    /** A form the app declares, as a view sends it: its act, and whether the visitor minted for an answer may run it. Undefined for a form the app does not declare, which the manifest's own checks say. */
    form: (name: string): { readonly act: string; readonly sends: boolean } | undefined => {
      const form = app.forms?.[name];
      if (!form) return undefined;
      return { act: form.act, sends: !acts.has(form.act) || of(`${FORM_ROLE}${form.role ?? VISITOR_ROLE}`).calls.has(form.act) };
    },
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
  readonly code: "view-act-refused" | "view-kind-unseen" | "view-form-refused";
  readonly message: string;
  readonly fix: string;
}

/** What the policy refuses each view now, as `graview check` says it (`viewsRefusedByPolicy` says it as a host's problems). */
export function viewPolicyRefusals(app: Judged, views: readonly HostView[]): readonly ViewPolicyRefusal[] {
  // With no policy every member may call every act, and a view drawn for visitors is refused every act it calls.
  if (!app.policy && !views.some((view) => view.roles?.includes(VISITOR_SEAT) || formsOf(view).length > 0)) return [];
  const judged = judge(app);
  const out: ViewPolicyRefusal[] = [];
  for (const view of views) {
    const roles = rolesOfView(app, view);
    const called = `The view "${view.title ?? view.name}"`;
    // A form it sends is run as the visitor minted for the answer, whoever it is drawn for.
    for (const name of formsOf(view)) {
      const form = judged.form(name);
      if (!form || form.sends) continue;
      out.push({ view: view.name, at: `forms.${name}`, code: "view-form-refused", message: `${called} sends the form "${name}", whose act "${form.act}" the policy lets no visitor minted for an answer run, so every answer is refused.`, fix: `Grant "${form.act}" to the form's role, or take the form out of the view.` });
    }
    if (roles.length === 0) continue;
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
 * `view-kind-unseen:<view>:<kind>`). An app with no policy refuses only a
 * view drawn for visitors the acts it calls.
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
    const forms = formsOf(view).filter((name) => was.form(name)?.sends === true && now.form(name)?.sends === false);
    if (acts.length === 0 && kinds.length === 0 && forms.length === 0) continue;
    out.push({ view: view.name, ...(view.title !== undefined ? { title: view.title } : {}), acts, kinds, ...(forms.length > 0 ? { forms } : {}) });
    const pressed = acts.length > 0 || forms.length > 0;
    const parts = [
      ...acts.map((one) => `"${one.act}" for ${rolesWords(one.roles)}`),
      ...forms.map((name) => `the form "${name}"`),
      ...kinds.map((one) => `${one.kind} for ${rolesWords(one.roles)}`),
    ];
    said.push(`The view "${view.title ?? view.name}" loses ${parts.join(", ")}: ${pressed ? "a press of what it lost is refused" : ""}${pressed && kinds.length > 0 ? ", and " : ""}${kinds.length > 0 ? "it is handed none of what it lost" : ""}.`);
  }
  return { views: out, said };
}
