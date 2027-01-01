/**
 * `@graview/core/serving` — WHAT ONLY A STORE THAT SERVES SEATS RUNS.
 *
 * A seat served the app as it is now (`servesPast`: a visitor by the
 * app's link, the seat signed-out visitors share, a seat a host says
 * `seesPast: false` of) and a log that keeps a record as Busy
 * (`Operation.keptBusy`) are served through what this fills in
 * (`SERVING`, `serving-part.ts`). A page whose host served it its seat's
 * ops already (`openRemote`) draws what it was served and never needs it.
 *
 * Loaded by `@graview/ship`'s server entries (`@graview/ship`,
 * `@graview/ship/runtime`), by `@graview/core/storage` and by the hub's
 * runtime. A host that opens its own `Store` and serves seats from it
 * imports it once, where the store is opened; a page that holds its whole
 * store and seats such a seat in it does too. Until it is loaded, such a
 * store refuses to serve those seats (`ServingPartNotLoaded`).
 */
import { SERVING } from "./serving-part.js";
import { busyAt, busyBase, busyLinkShown, busyMarksBehind, busyMarksIn, busyMarksOf, busyNode, busyOps, takesBackBusy } from "./ops/kept-busy.js";
import { presentOnly } from "./ops/present-only.js";
import { busyAll, busyApart, presentBase, presentNow, presentServed, someoneIn, talkApart } from "./seat-present.js";

SERVING.part = {
  presentNow,
  presentServed,
  presentBase,
  // A room's messages written by a change as the seat is served them, before it is served the present (`talkApart`).
  presentOnly: (ops, lens, latest, given) => presentOnly(lens.talk ? lens.talk.ops(ops, lens) : ops, lens, latest, given),
  talkApart,
  someoneIn,
  busyMarksOf: (store) => busyMarksOf(store as never),
  busyMarksIn,
  busyAll,
  busyApart,
  busyOps,
  busyBase,
  busyNode,
  busyLinkShown,
  busyAt,
  busyMarksBehind,
  takesBackBusy,
};

export { ServingPartNotLoaded } from "./serving-part.js";
