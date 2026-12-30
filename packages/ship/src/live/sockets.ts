import { type AnySchema, type Principal, type Store, boundsMade, isBounded } from "@graview/core";
import { leftOut } from "@graview/core/seat";
import type { LiveServerMessage } from "../live.js";
import type { LivePeer, LiveSocketState } from "./shape.js";
import { readableBy } from "./copies.js";

/*
 * SAYING TO A SOCKET: a message sent, the seat a tab is, a push's sight
 * worked out once a seat, and a socket whose seat the host lost. Moved
 * whole from `../live-protocol.ts`, which exports again what it exported.
 */

export const sayTo = (peer: LivePeer, message: LiveServerMessage, store?: Store<AnySchema>): void => sayText(peer, JSON.stringify(readableBy(peer.opFormat, message, store)));

export const sayText = (peer: LivePeer, text: string): void => {
  try {
    peer.send(text);
  } catch {
    // A socket that cannot be written to is closing; its close is what forgets it.
  }
};

/**
 * ONE PUBLISH, SEEN ONCE PER SEAT. Fifty sockets of five seats are five
 * views, not fifty: each seat's key is resolved once and each run of ops
 * is redacted and written once per seat, then sent down every socket that
 * seat holds. Made for one `publish` or `tell` and thrown away after it.
 */
/** What a page holds: each record's id, with the names of the fields it came with where a sight keeps fields (else ""). */
export type Held = ReadonlyMap<string, string>;

export interface Sight {
  readonly seats: Map<string, Principal | undefined>;
  readonly texts: Map<string, string>;
  /** What weighing each seat's pages after a push read, once a seat (`settle`). */
  readonly weighs: Map<string, unknown>;
}

export const aSight = (): Sight => ({ seats: new Map(), texts: new Map(), weighs: new Map() });

/**
 * A SEAT, NOT ITS TAB: the principal without its session — and without the
 * session of the person an agent acts for. What a seat is served never
 * depends on which tab asks, so its key never does either: the key a
 * handler asks a host for (`seatKey`), and the one a sight is kept under.
 */
export function seatOfTab(seat: Principal): Principal {
  return boundsMade(seat, (one, below, bound) => {
    const { session: _session, onBehalfOf: _for, boundBy: _within, ...rest } = one;
    return { ...rest, ...(below ? { onBehalfOf: below } : {}), ...(bound ? { boundBy: bound } : {}) };
  });
}

/** Whether something a seat bounded by another's sight would see alone was left out of what it is served (`leftOut`): `{ leftOut: true }`, or nothing. */
export function leftOutOf(store: object, principal: Principal): { leftOut?: true } {
  return isBounded(principal) && leftOut(store as never, principal) ? { leftOut: true } : {};
}

/** What a socket's seat is, as a key a sight is kept under: a host's key, or the seat written out — one per seat, however many tabs hold it. */
export const seatKeyOf = (peer: Pick<LiveSocketState, "seat">): string => (typeof peer.seat === "string" ? `key:${peer.seat}` : `seat:${JSON.stringify(seatOfTab(peer.seat))}`);

/** What a socket whose seat the host lost is told, and the code it is closed with. */
export const SEAT_LOST = "The host no longer knows who this socket is: open it again, and it reads who you are from the new one.";

export const SEAT_LOST_CODE = 4000;

/** The host lost this socket's seat: told to open again, closed when it can be, and served nothing more. */
export const lost = (peer: LivePeer): void => {
  delete peer.cursor;
  sayTo(peer, { t: "error", reopen: true, sentence: SEAT_LOST });
  try {
    peer.close?.(SEAT_LOST_CODE, "Seat no longer known: open it again.");
  } catch {
    // Already closing.
  }
};
