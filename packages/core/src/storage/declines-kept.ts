import type { KeptDecline } from "../ops/tidying.js";
import type { Operation } from "../ops/types.js";
import { decodeKey, encodeKey, prefixRange, type Key, type KeyRange } from "./key.js";
import type { Pending } from "./kept.js";
import type { StoragePort } from "./port.js";

/*
 * THE DECLINES A CHECKPOINT KEPT, ON A PORT FILLED FROM IT (Graview HQ
 * feature:f-port-opens-from-checkpoint). Each by what it means, as
 * `Epoch.declines` holds it, and each meaning by the id of the op that said
 * it, so an op after the checkpoint that names that op — a stop lifted, the
 * only undo of an op the archive holds — is found by key. Lifted, a decline
 * moves aside under the lift's id and no longer holds the actor; the lift
 * undone, it moves back, as `declinesIn` reads a lift in the log.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();
const json = (value: unknown): Uint8Array => enc.encode(JSON.stringify(value));
const parsed = <T>(bytes: Uint8Array): T => JSON.parse(dec.decode(bytes)) as T;

/** A decline a checkpoint kept, by what it means: what an act is handed. */
export const declinedKey = (meaning: string): Key => encodeKey(["meta", "declined", meaning]);
export const EVERY_DECLINED: KeyRange = prefixRange(["meta", "declined"]);
/** Each meaning a kept decline says, by the id of its op. */
export const declinedIdKey = (id: string, meaning: string): Key => encodeKey(["meta", "declined-id", id, meaning]);
const declinedIdRange = (id: string): KeyRange => prefixRange(["meta", "declined-id", id]);
/** A kept decline lifted, by the lift's id and the meaning, holding the decline. */
const liftedKey = (lift: string, meaning: string): Key => encodeKey(["meta", "declined-lifted", lift, meaning]);
const liftedRange = (lift: string): KeyRange => prefixRange(["meta", "declined-lifted", lift]);

/** A kept decline written by the fill: under what it means, and found by its op's id. */
export function keepDecline(pending: Pending, meaning: string, decline: KeptDecline): void {
  pending.put(declinedKey(meaning), json(decline));
  pending.put(declinedIdKey(decline.id, meaning), new Uint8Array(0));
}

/** An op written after the checkpoint that lifts a kept decline, or undoes such a lift: the decline moved aside, or back. Nothing for any other op. */
export function keepForKeptDeclines(pending: Pending, op: Operation): void {
  if (op.undoes === undefined) return;
  // A lift: an undo of an op the archive holds, which only a kept decline's is.
  if (op.lineage?.liftedStop === true) {
    for (const [key] of pending.scan(declinedIdRange(op.undoes))) {
      const meaning = decodeKey(key)[3] as string;
      const value = pending.get(declinedKey(meaning));
      if (value === undefined) continue;
      pending.put(liftedKey(op.id, meaning), value);
      pending.delete(declinedKey(meaning));
    }
    return;
  }
  // A lift undone: what it lifted stands again.
  for (const [key, value] of pending.scan(liftedRange(op.undoes))) {
    pending.put(declinedKey(decodeKey(key)[3] as string), value);
    pending.delete(key);
  }
}

/** The declines a port filled from a checkpoint keeps of it and that stand, by what each means. */
export function keptDeclinesOf(port: StoragePort): Record<string, KeptDecline> | undefined {
  const out: Record<string, KeptDecline> = {};
  let any = false;
  for (const [key, value] of port.scan({ ...EVERY_DECLINED, limit: Number.MAX_SAFE_INTEGER })) {
    any = true;
    out[decodeKey(key)[2] as string] = parsed<KeptDecline>(value);
  }
  return any ? out : undefined;
}
