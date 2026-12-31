import { anyInChain, cameByLink, isBounded, isSystem, NO_SEAT, seatsOf } from "./permissions/policy.js";
import type { Principal } from "./permissions/types.js";
import { recordsOf, type RecordedLog } from "./permissions/sight.js";

/**
 * WHAT A SEAT IS SERVED OF THE APP'S PAST: the one place that says it, for
 * every surface a seat reads the log through — the changes a page opens
 * with, a live connection, history, the archive, playback and a download.
 *
 * A member is served the past as its sight shows it. A seat that came by
 * the app's link (signed out, or signed in and not a member) is served the
 * app as it is now: no value since replaced, no record since removed, and
 * nobody's account in who made or changed what, but its own. A host says
 * otherwise for one seat with `Principal.seesPast`: `true` serves such a
 * seat the past as a member's sight would, `false` serves any seat the
 * present alone. A seat bounded by another's sight (`Principal.boundBy`) is
 * served the past only where every seat it is judged as is.
 */
export function servesPast(principal: Principal): boolean {
  if (isSystem(principal)) return true;
  if (!isBounded(principal)) return servesPastAlone(principal);
  // A bound that cannot be read (`NO_SEAT`) is judged as the least it could be: the present alone.
  return seatsOf(principal).every((seat) => seat !== NO_SEAT && (isSystem(seat) || servesPastAlone(seat)));
}

/** `servesPast` of one seat, its bounds aside. */
function servesPastAlone(principal: Principal): boolean {
  if (anyInChain(principal, (one) => one.seesPast === false)) return false;
  return !anyInChain(principal, (one) => (one.shared === true || one.linkVisitor === true) && one.seesPast !== true);
}

/**
 * WHETHER A RECORD SINCE REMOVED IS NONE OF THIS SEAT'S: for a seat that
 * came by the app's link, whatever its sights and whatever the host says
 * of the past. Its changes reach the seat in place, saying nothing.
 */
export function keepsRemoved(principal: Principal): boolean {
  // Served the present alone, it is served nothing of a record not there now already (`presentOnly`).
  if (isSystem(principal) || !servesPast(principal)) return false;
  // Bounded by such a seat's sight, as that seat is.
  return cameByLink(principal) || (isBounded(principal) && seatsOf(principal).some((seat) => !isSystem(seat) && cameByLink(seat)));
}

/**
 * A RECORD SINCE REMOVED, AS IT LAST STOOD: what the log's last removal of
 * it took, every field it held (`Records.lastOf`). Undefined where the log
 * holds no removal of it (one removed behind its horizon), or it was put
 * back since.
 */
export function lastStateOf(log: RecordedLog, id: string): ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined {
  return recordsOf(log).lastOf(id);
}

/** Whether the log holds the removal of any record not since put back. */
export function removalsHeld(log: RecordedLog): boolean {
  return recordsOf(log).removedAny();
}
