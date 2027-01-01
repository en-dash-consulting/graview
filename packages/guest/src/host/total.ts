import { isFrameworkKind, isLinkVisitor, isSharedSeat, isVisitorAuthor, type AnySchema, type Principal, type Store } from "@graview/core";
import { everyKindSeenWhole } from "@graview/core/view-host";

/*
 * WHETHER WHAT A VIEW IS HANDED IS WHAT EVERY MEMBER READS. Its own module:
 * a frame's host asks it as a worker view's does, and carries none of the
 * worker view's write rules for it.
 */

/**
 * Whether every member of the app sees every record and every field of it:
 * no sight is declared, or every kind is seen by everybody, whole. A sight
 * that keeps fields (`hide`, or a `fields` list) shows a kind in part, so a
 * kind only such a sight gives everybody is not seen whole. Nor is it
 * total where a kind links records of another app or is kept by the host, which are read as the seat (`everyKindSeenWhole`), nor for a
 * view that reads a kind of the framework's own (a conversation), named in
 * `kinds`: those are told to the seats in them.
 */
export function sightIsTotal<S extends AnySchema>(store: Pick<Store<S>, "schema"> & { readonly policy?: Store<S>["policy"] | undefined }, kinds?: readonly string[]): boolean {
  return everyKindSeenWhole(store) && !(kinds ?? []).some((kind) => isFrameworkKind(store.schema.tryDefinition(kind)));
}

/** The kinds a view is handed records of: its own, and those it reads. */
export const kindsRead = (manifest: { readonly attach: string; readonly reads?: { readonly kinds?: readonly string[] } }): readonly string[] => [...(manifest.attach === "home" ? [] : [manifest.attach]), ...(manifest.reads?.kinds ?? [])];

/**
 * WHERE WHAT A VIEW KEEPS IS KEPT: its values (`graview.mine`) and its
 * place in the address (`graview.here`). A view that names an act, a file it
 * accepts or a deck keeps its own where sight is total; everywhere else what
 * a view keeps is its seat's.
 */
export function keepsApart<S extends AnySchema>(store: Store<S>, manifest: { readonly attach: string; readonly reads?: { readonly kinds?: readonly string[] }; readonly acts?: readonly unknown[]; readonly accepts?: readonly unknown[]; readonly present?: boolean }): boolean {
  return ((manifest.acts?.length ?? 0) > 0 || (manifest.accepts?.length ?? 0) > 0 || manifest.present === true) && sightIsTotal(store, kindsRead(manifest));
}

/** The name a view's values are kept under, for the one viewer either way: its own, and for one that keeps them apart, that and `:apart`, no name another view can have. At most 69 characters, a view's name being at most 63. */
export const keptUnder = <S extends AnySchema>(store: Store<S>, manifest: { readonly name: string } & Parameters<typeof keepsApart>[1]): string => (keepsApart(store, manifest) ? `${manifest.name}:apart` : manifest.name);

/** Whether whoever is looking never joined the app, and is on no link that shows them more than anybody is shown. */
export const signedOut = (seat: Principal): boolean => (isSharedSeat(seat) || isVisitorAuthor(seat)) && !isLinkVisitor(seat);
