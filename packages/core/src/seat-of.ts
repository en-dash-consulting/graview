import type { Principal } from "./permissions/types.js";
import type { AnySchema } from "./schema/schema.js";
import type { Store } from "./store.js";

/*
 * WHOSE VIEW A STORE IS: the store behind a seat's view (`seenBy`) and the
 * seat, so what reads a store from outside it — the past (`pastOf`), the
 * suggestions (`@graview/core/tidying`) — reads the whole store and hands
 * the seat back only what it may see. Kept here, beside the views, and
 * answered by no key of the view's own: what a seat's view is handed to
 * reaches only what the view reads. A part fetched later imports this
 * alone, never the store nor the seat's view: a bundler puts a whole
 * module in every chunk that reaches it, and one fetched later that
 * reached `store.ts` would put the store in what a page that never draws
 * one loads first.
 */
const SEATS = new WeakMap<object, { readonly store: object; readonly principal: Principal }>();

/** The store a seat's view is of, and the seat; undefined for a store itself. */
export const seatOf = <S extends AnySchema>(store: Store<S>): { readonly store: Store<S>; readonly principal: Principal } | undefined =>
  SEATS.get(store) as { readonly store: Store<S>; readonly principal: Principal } | undefined;

/** Say whose view a seat's view is: the store it is of, and the seat. */
export const markSeat = (view: object, store: object, principal: Principal): void => void SEATS.set(view, Object.freeze({ store, principal }));

/*
 * WHAT A STORE OF THE PAST IS OF: the store whose moment it is (`pastOf`),
 * so what is judged from the whole log — whom a seat was ever bound to —
 * is judged from the present's, and a moment before a binding never says
 * the account a member is told as a record now. Read off the past by a
 * key it answers, as the seat is.
 */
export const PRESENT = Symbol.for("@graview/core:present");

/** The store a past is a moment of; undefined for a store that is no past. */
export const presentOf = (store: object): object | undefined => (store as Record<symbol, object | undefined>)[PRESENT];

/** Say what a past is a moment of: the present itself, never another past. */
export const markPresent = (past: object, store: object): void => void Object.defineProperty(past, PRESENT, { value: presentOf(store) ?? store, enumerable: false });
