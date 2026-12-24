import { actingAs, grantReaches, isBounded, isLinkVisitor, isVisitorSeat, removedLensName, type AnySchema, type KeptViews, type KeptViewsMay, type DeclaredViewEdit, type Principal, type Store } from "@graview/core";
import { VIEWS_PATH } from "./remote-views.js";

/**
 * THE VIEWS A PERSON TIDIES, ON THE WIRE (Roadmap f-place-menu-views): one
 * route, `/graview/views`. `GET` answers what is hidden and recently
 * deleted, and what the asking seat may do (`may`); `POST { hide | show |
 * remove | restore: <name> }` does it to a script view the host keeps, and
 * `POST { declared: <set-view-hidden | set-view-export | remove-view> }` to a view the declaration says, where
 * the host writes the declaration. Each is answered with the state after
 * it, or refused with a sentence: 403 where the seat may not, 400 where the
 * body says nothing this route does.
 *
 * Nothing here reaches a `node:` builtin; `remoteViews`
 * (`./remote-views.ts`) is the client half.
 */
export { VIEWS_PATH } from "./remote-views.js";
export type { ViewsPost } from "./remote-views.js";

/** An answer of the route: a status and a body. */
export interface ViewsAnswer {
  readonly status: number;
  readonly body: unknown;
}

/**
 * WHETHER A SEAT KEEPS THE APP — what `graview serve` lets tidy views when
 * its host says nothing (`mayTidyViews`): where something is administered,
 * whoever administers it; with a policy and nothing administered, whoever
 * may do every act on every kind; with neither, whoever is here. The seat is
 * judged as the store judges it: an agent acting for a person by the roles
 * they share (`actingAs`), and a declared provider only where its `may`
 * leaves no act out.
 */
export function keepsTheApp(store: Store<AnySchema>, seat: Principal): boolean {
  // A seat bounded by another's sight keeps nothing (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(seat)) return false;
  // Nor somebody who never joined (a visitor, the seat signed-out visitors share, a person on the link who is not a member, or an agent for any), policy or none.
  if (isVisitorSeat(seat) || isLinkVisitor(seat)) return false;
  if (seat.kind === "agent" && seat.id !== undefined) {
    const declared = store.intelligence.find((provider) => provider.name === seat.id)?.may;
    if (declared) {
      const allowed = new Set(declared);
      if (!store.allMutations().every((mutation) => allowed.has(mutation.name))) return false;
    }
  }
  const administered = [...store.modules.administered.keys()];
  if (administered.length > 0) return administered.some((name) => store.mayAdminister(name, seat));
  const policy = store.policy;
  if (!policy) return true;
  const acting = actingAs(seat);
  return policy.grants.some((grant) => grant.mutations === "*" && !grant.self && !grant.ownEnd && !grant.heldIn && (grant.kinds === undefined || grant.kinds === "*") && grantReaches(grant, acting));
}

const isDeclaredEdit = (edit: unknown): edit is DeclaredViewEdit => {
  if (typeof edit !== "object" || edit === null) return false;
  const { op, title, of, hidden, export: exported } = edit as Record<string, unknown>;
  if (typeof title !== "string" || title === "" || (of !== undefined && typeof of !== "string")) return false;
  return (op === "set-view-hidden" && typeof hidden === "boolean") || (op === "set-view-export" && typeof exported === "boolean") || op === "remove-view";
};

const SAY = 'Say what to do with which view: { hide | show | remove | restore: "<its name>" }, or { declared: { op: "set-view-hidden" | "set-view-export" | "remove-view", title, of?, hidden?, export? } }.';

/**
 * WHAT OF THE VIEWS A SEAT IS TOLD OF, where it is not told of all: the
 * kinds it is told of views of, and the views it is told of by name. Unsaid,
 * every one.
 */
export interface ViewsSeen {
  readonly kind?: (kind: string) => boolean;
  readonly view?: (name: string) => boolean;
}

/** What is hidden and deleted as the asking seat is told it, or one action done for it. */
export async function answerViews(method: string, body: unknown, may: KeptViewsMay, views: KeptViews, seen: ViewsSeen = {}): Promise<ViewsAnswer> {
  const state = () => {
    const current = views.current();
    const told = { views: may.views, declared: may.declared && Boolean(views.declared) };
    const hidden = seen.view ? current.hidden.filter((name) => seen.view!(name)) : current.hidden;
    // What was deleted is listed to a seat that may put it back, of what it is told of.
    const removed = current.removed.filter((view) => (view.lens ? told.declared : told.views) && (view.kind === undefined || seen.kind?.(view.kind) !== false) && (view.lens === true || seen.view?.(view.name) !== false));
    return { ...current, hidden, removed, may: told };
  };
  if (method === "GET") return { status: 200, body: state() };
  if (method !== "POST") return { status: 405, body: { error: `${VIEWS_PATH} is read with GET and changed with POST.`, reason: "invalid" } };
  const asked = (body ?? {}) as Record<string, unknown>;
  const name = (key: string) => (typeof asked[key] === "string" && asked[key] !== "" ? (asked[key] as string) : undefined);
  try {
    if (asked["declared"] !== undefined) {
      if (!isDeclaredEdit(asked["declared"])) return { status: 400, body: { error: SAY, reason: "invalid" } };
      if (!views.declared) return { status: 403, body: { error: "This host does not change the app's declaration, so its lenses are not hidden or deleted here.", reason: "forbidden" } };
      if (!may.declared) return { status: 403, body: { error: "Only the app's owner hides or deletes a lens the app declares.", reason: "forbidden" } };
      await views.declared(asked["declared"]);
      return { status: 200, body: state() };
    }
    const restore = name("restore");
    if (restore !== undefined) {
      const lens = views.current().removed.find((one) => one.name === restore)?.lens;
      if (!(lens ? may.declared : may.views)) return { status: 403, body: { error: lens ? "Only the app's owner restores a lens the app declares." : "Only the app's owner or an editor restores a view.", reason: "forbidden" } };
      await views.restore(restore);
      return { status: 200, body: state() };
    }
    const hide = name("hide");
    const show = name("show");
    const remove = name("remove");
    if (hide === undefined && show === undefined && remove === undefined) return { status: 400, body: { error: SAY, reason: "invalid" } };
    if (!may.views) return { status: 403, body: { error: "Only the app's owner or an editor hides or deletes a view.", reason: "forbidden" } };
    // A deleted lens is kept under `lens:<title>`, beside the script views: a seat that may not restore it may not replace or clear it either.
    const target = (hide ?? show ?? remove)!;
    const lensNamed = target.startsWith(removedLensName("")) || views.current().removed.some((one) => one.name === target && one.lens);
    if (lensNamed && !may.declared) return { status: 403, body: { error: "Only the app's owner changes a lens the app declares.", reason: "forbidden" } };
    if (hide !== undefined) await views.hide(hide);
    else if (show !== undefined) await views.show(show);
    else {
      const about = asked["about"] as { title?: unknown; kind?: unknown } | undefined;
      await views.remove(remove!, typeof about?.title === "string" && typeof about.kind === "string" ? { title: about.title, kind: about.kind } : undefined);
    }
    return { status: 200, body: state() };
  } catch (error) {
    return { status: 400, body: { error: error instanceof Error ? error.message : String(error), reason: "invalid" } };
  }
}
