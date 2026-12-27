import { hostLinkedRecords, isHostRef, isHostRelation, linkedReads, linkedRelations, readLinkedThrough, type AnySchema, type HostLinkedRecords, type LinkedRead, type LinkedReader, type LinkedReads, type LinkedRecords, type Principal, type Store } from "@graview/core";
import { useEffect, useMemo, useState } from "react";

/*
 * RECORDS IN ANOTHER APP, READ AS WHOEVER IS LOOKING (FR-171).
 *
 * Where the host hands the provider `linkedRecords` and the app has a
 * relation to another app's kind, the page reads far records through one
 * cache for this viewer: each asked of the host once, and the store told
 * to read again (`store.reread()`) as answers arrive — so a computed value,
 * a rule or a label that walks the link reads the far value once it is in,
 * and reads it as not read until then. Registered on the store's graph, so
 * every expression judged over it walks the link as this viewer. What draws
 * a linked record is `@graview/primitives`'s, fetched with the first one.
 */

/** Whether an app has a relation to another app's kind at all. */
const linksAnotherApp = (schema: AnySchema): boolean => schema.definitions.some((definition) => linkedRelations(definition).size > 0);

/** Whether an app links a record its host keeps (Graview HQ feature:f-host-backed-kinds). */
const linksTheHost = (schema: AnySchema): boolean => schema.definitions.some((definition) => [...linkedRelations(definition).values()].some(isHostRelation));

/**
 * THE READER OF LINKED RECORDS A PAGE DRAWS WITH: the host's `linkedRecords`,
 * and — where the app links a record its host keeps — those answered from
 * the seat's own window (`hostLinkedRecords`), never asked of the host's.
 */
export function useLinkedRecords<S extends AnySchema>(store: Store<S>, host: LinkedRecords | undefined): LinkedRecords | undefined {
  return useMemo(() => (linksTheHost(store.schema) ? hostLinkedRecords(store as never, host) : host), [store, host]);
}

/** A link to the host's records read as the window says it now, every time; the rest from the cache, as asked. */
function readingTheWindow(reads: LinkedReads, host: HostLinkedRecords): LinkedReads {
  const now = (ref: Parameters<LinkedReader>[0]): LinkedRead => {
    const found = host.answerNow(ref);
    return found === null ? { unread: true } : "denied" in found ? { denied: true } : { record: found };
  };
  const read = Object.assign((ref: Parameters<LinkedReader>[0]) => (isHostRef(ref) ? now(ref) : reads.read(ref)), reads.read.walk ? { walk: reads.read.walk } : {}) as LinkedReader;
  return { ...reads, read, ask: (ref) => (isHostRef(ref) ? Promise.resolve(host.answerNow(ref)) : reads.ask(ref)), answered: (ref) => (isHostRef(ref) ? host.answerNow(ref) : reads.answered(ref)) };
}

/** The key a seat's view answers with the store it is of (`@graview/core`'s `SEAT`). */
const SEAT = Symbol.for("@graview/core:seat");

/** The store a seat's view is of, or the store itself: what is told to read again, since a seat's view does only what the seat may. */
const storeItself = <S extends AnySchema>(store: Store<S>): Store<S> => (store as unknown as Record<symbol, { readonly store: Store<S> } | undefined>)[SEAT]?.store ?? store;

export function useLinkedReads<S extends AnySchema>(store: Store<S>, host: LinkedRecords | undefined, viewer: Principal): LinkedReads | undefined {
  const [made, setReads] = useState<LinkedReads | undefined>(undefined);
  // The host's window moves without the cache knowing: a reader made afresh for each revision of it, so a link drawn reads it again.
  const windowAt = (store.graph as { readonly heldFromHost?: { readonly revision: number } }).heldFromHost?.revision;
  const reads = useMemo(() => (made && host && "answerNow" in host ? readingTheWindow(made, host as HostLinkedRecords) : made), [made, host, windowAt]);
  const roles = (viewer.roles ?? []).join("\u0000");
  const behalf = viewer.onBehalfOf ? JSON.stringify(viewer.onBehalfOf) : "";
  // The seat bounding the viewer's sight (`Principal.boundBy`) goes with it: the far app is read as both see it.
  const within = viewer.boundBy ? JSON.stringify(viewer.boundBy) : "";
  useEffect(() => {
    if (!host || !linksAnotherApp(store.schema)) {
      setReads(undefined);
      return;
    }
    let live = true;
    let soon = false;
    const graph = store.graph;
    const own = storeItself(store);
    // Many answers in one turn are one reading again.
    const answered = () => {
      if (soon) return;
      soon = true;
      queueMicrotask(() => {
        soon = false;
        if (live) own.reread();
      });
    };
    // Who the viewer acts for goes with it, so the far app judges a delegated seat as the person it sits with.
    const made = linkedReads(host, { kind: viewer.kind, ...(viewer.id === undefined ? {} : { id: viewer.id }), ...(viewer.roles ? { roles: viewer.roles } : {}), ...(viewer.onBehalfOf ? { onBehalfOf: viewer.onBehalfOf } : {}), ...(viewer.boundBy ? { boundBy: viewer.boundBy } : {}), ...(viewer.credential !== undefined ? { credential: viewer.credential } : {}), ...(viewer.shared === true ? { shared: true as const } : {}), ...(viewer.linkVisitor === true ? { linkVisitor: true as const } : {}), ...(viewer.visitorKey !== undefined ? { visitorKey: viewer.visitorKey } : {}) }, answered);
    // What an expression walks reads the host's records from the window too, as it is when read.
    readLinkedThrough(graph, "answerNow" in host ? readingTheWindow(made, host as HostLinkedRecords).read : made.read);
    setReads(made);
    own.reread();
    return () => {
      live = false;
      readLinkedThrough(graph, undefined);
    };
  }, [store, host, viewer.kind, viewer.id, roles, behalf, within, viewer.credential, viewer.shared, viewer.linkVisitor, viewer.visitorKey]);
  return reads;
}
