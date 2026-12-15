import { roomsOfferedIn, roomsOpenToPrincipal, withTalk, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { argumentsNeverShown, mutationToolSchema } from "@graview/core/json-schema";
import { actsOf, type ActSummary } from "./shape.js";

/*
 * THE ACTS THE HUB'S ROUTE MAY OFFER A SEAT, in a module of their own: the
 * in-app end (`./runtime/in-app`) answers with them and exports
 * `answerInApp` alone.
 */

const everyAct = new WeakMap<object, readonly ActSummary[]>();
/** Every act the app has as its store holds it, with the rooms its host adds (`talk`), uncut: a shape keeps 120, and the rest are found here, when the app is opened. */
const actsHeld = (app: GraviewApp, store: Store<AnySchema>): readonly ActSummary[] => {
  const talked = store.talk ? withTalk(app, store.talk) : app;
  let acts = everyAct.get(talked);
  if (!acts) everyAct.set(talked, (acts = actsOf(talked)));
  return acts;
};

/** One act route may offer a seat: what it is, its arguments as that seat is shown them, and those it is never shown. */
export interface OfferedAct {
  readonly summary: ActSummary;
  readonly schema: Readonly<Record<string, unknown>>;
  readonly hidden: ReadonlySet<string>;
  /** The fields it says it writes on its record, or undefined where it says none. */
  readonly writes: readonly string[] | undefined;
}

/** The fields an act says it writes on its record (`writes`, and what `sets` fixes), or undefined where it says none. */
function writtenBy(mutation: { readonly writes?: readonly string[]; readonly sets?: Readonly<Record<string, unknown>> }): readonly string[] | undefined {
  if (mutation.writes === undefined && mutation.sets === undefined) return undefined;
  return [...new Set([...(mutation.writes ?? []), ...Object.keys(mutation.sets ?? {})])];
}

/**
 * The acts route may offer a seat over a store: those it may run, each with
 * its arguments as it is shown them — never one that writes a field its
 * sight keeps from it, a room only among those it may use, and no room act
 * at all where it may use none (`roomsOfferedIn`).
 */
export function actsOffered(store: Store<AnySchema>, app: GraviewApp, principal: Principal): readonly OfferedAct[] {
  const known = new Map(actsHeld(app, store).map((a) => [a.name, a]));
  const rooms = roomsOpenToPrincipal(store.schema, principal);
  return store.permittedMutations(principal).flatMap((m) => {
    const s = known.get(m.name);
    const schema = s ? roomsOfferedIn(m, mutationToolSchema(m as never).inputSchema, rooms) : undefined;
    return s && schema ? [{ summary: s, schema, hidden: argumentsNeverShown(store.schema, store.policy, principal, m), writes: writtenBy(m) }] : [];
  });
}
