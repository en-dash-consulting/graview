import { actingAs, cameByLink, isBounded, isSystem } from "./permissions/policy.js";
import type { AnySchema } from "./schema/schema.js";
import { servesPast } from "./seat-past.js";
import { seatOf } from "./seat-of.js";
import type { Store } from "./store.js";

/**
 * THE STORE A SEAT'S DOWNLOAD SAYS WHO DID WHAT FROM: for the host's own
 * seat and the owner (by the roles it acts with), the store behind their view, so a download keeps who
 * made and changed each record, and each change's author, as the store
 * keeps them, and a restore finds each person again; for any other seat's
 * view, and for a store itself, none.
 */
export function keptAsWritten<S extends AnySchema>(view: Store<S>): Store<S> | undefined {
  const seat = seatOf(view);
  const who = seat?.principal;
  return who && (isSystem(who) || (actingAs(who).roles?.includes("owner") === true && !isBounded(who) && !cameByLink(who) && servesPast(who))) ? seat.store : undefined;
}
