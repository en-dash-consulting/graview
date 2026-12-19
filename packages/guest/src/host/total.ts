import { everyKindSeenWhole, isFrameworkKind, type AnySchema, type Store } from "@graview/core";

/*
 * WHETHER WHAT A VIEW IS HANDED IS WHAT EVERY MEMBER READS. Its own module:
 * a frame's host asks it as a worker view's does, and carries none of the
 * worker view's write rules for it.
 */

/**
 * Whether every member of the app sees every record and every field of it:
 * no sight is declared, or every kind is seen by everybody, whole. A sight
 * that keeps fields (`hide`, or a `fields` list) shows a kind in part, so a
 * kind only such a sight gives everybody is not seen whole: a view run for
 * a seat that sees those fields could write them where the others read.
 * Nor is it total where a kind links records of another app or is kept by
 * the host, which are read as the seat (`everyKindSeenWhole`), nor for a
 * view that reads a kind of the framework's own (a conversation), named in
 * `kinds`: those are told to the seats in them.
 */
export function sightIsTotal<S extends AnySchema>(store: Pick<Store<S>, "schema"> & { readonly policy?: Store<S>["policy"] | undefined }, kinds?: readonly string[]): boolean {
  return everyKindSeenWhole(store) && !(kinds ?? []).some((kind) => isFrameworkKind(store.schema.tryDefinition(kind)));
}

/** The kinds a view is handed records of: its own, and those it reads. */
export const kindsRead = (manifest: { readonly attach: string; readonly reads?: { readonly kinds?: readonly string[] } }): readonly string[] => [...(manifest.attach === "home" ? [] : [manifest.attach]), ...(manifest.reads?.kinds ?? [])];
