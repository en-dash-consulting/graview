import { type Author, type Operation, type Principal, type WireRefusal, isBounded, isSharedSeat, visitorAskerOf } from "@graview/core";

/*
 * BATCHES: the ids a client may name and the ones the server mints, and
 * whose a batch is. Moved whole from `../live-protocol.ts`, which exports
 * again what it exported.
 */

/**
 * THE SHAPE OF A BATCH A CLIENT NAMES: what a `Store` mints by default,
 * `batch:<tag>:<n>` for a change and `undo:<tag>:<n>` for a take-back,
 * the tag 1–24 lowercase letters and digits and `n` up to 12 digits. A
 * client names the batch its call lands in, so a call sent twice is
 * answered once (FR-49) — and anything else a client names is refused
 * `invalid`, so it cannot claim a batch the host mints for itself
 * (`setup`, `migration:v2`) before the host does.
 */
export const CLIENT_BATCH = /^(?:batch|undo):[0-9a-z]{1,24}:[0-9]{1,12}$/;

/** Whether a client may name this batch: `batch:<tag>:<n>` or `undo:<tag>:<n>`, as a `Store` mints them. */
export function isClientBatch(batch: unknown): batch is string {
  return typeof batch === "string" && CLIENT_BATCH.test(batch);
}

/** A tag for one minter, from the platform's random source. */
export const mintTag = (): string => globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 12);

/**
 * BATCH IDS NO CLIENT CAN NAME FIRST: `served:<kind>:<tag>:<n>`, outside
 * the shape `isClientBatch` accepts. Hand it to the host's own store —
 * `new Store({ batchIds: serverBatchIds() })`, or `openStore`'s
 * `storeOptions` — so what the host lands itself (an agent's RPC, a
 * migration, a seed) is in a batch no client could have claimed.
 * `createStoreHandler` mints its own this way, and `liveProtocol` mints
 * one for a call that names none.
 */
export function serverBatchIds(): (kind: "batch" | "undo") => string {
  const tag = mintTag();
  let count = 0;
  return (kind) => `served:${kind}:${tag}:${++count}`;
}

/**
 * THE SAME SEAT. An op is the asking seat's own when its author is the
 * same kind and id — and, for an agent, acts for the same person: Claude
 * for Ada is not Claude for Bo. On the seat signed-out visitors share, the
 * same visitor too.
 */
export function authoredBy(author: Author, seat: Principal): boolean {
  // A seat bounded by another's sight authors nothing, and is told no change as its own (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(seat)) return false;
  if (author.kind !== seat.kind || (author.id ?? "") !== (seat.id ?? "")) return false;
  // The seat every signed-out visitor shares is the same seat only for the same visitor its host names (`visitorKey`); naming none, it owns nothing.
  if (isSharedSeat(seat) || isSharedSeat(author)) {
    const visitor = visitorAskerOf(seat);
    if (visitor === undefined || !isSharedSeat(seat) || !isSharedSeat(author) || visitorAskerOf(author as Principal) !== visitor) return false;
  }
  return seat.kind !== "agent" || (author.onBehalfOf?.id ?? "") === (seat.onBehalfOf?.id ?? "");
}

/**
 * WHAT A BATCH A CHANGE NAMES IS: answered already (`answered`, the ops it
 * made), refused (`refusal`), or free to land in (neither).
 */
export type BatchClaim =
  | { readonly answered: readonly Operation[]; readonly refusal?: undefined }
  | { readonly refusal: WireRefusal; readonly answered?: undefined }
  | { readonly answered?: undefined; readonly refusal?: undefined };
