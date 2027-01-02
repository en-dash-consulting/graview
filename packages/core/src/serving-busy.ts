/**
 * `@graview/core/serving/busy` — WHAT A STORE SERVES A LOG THAT KEEPS A
 * RECORD AS BUSY THROUGH (`Operation.keptBusy`), to every seat but the
 * owner and the host. One piece of `@graview/core/serving`
 * (`serving-part.ts`), loaded on its own by a host that keeps records as
 * Busy and serves no seat the app as it is now alone; until it is loaded, a
 * store whose log keeps anything so refuses to serve those seats, to take a
 * change back for one, or to be compacted (`ServingPartNotLoaded`,
 * `piece: "busy"`).
 */
import { SERVING } from "./serving-part.js";
import { busyAll, busyAt, busyBase, busyLinkShown, busyMarksBehind, busyMarksIn, busyMarksOf, busyMarksOver, busyMarksSaidNow, busyNode, busyOps, mergedMark, takesBackBusy } from "./ops/kept-busy.js";

SERVING.busy = {
  busyMarksOf: (store) => busyMarksOf(store as never),
  busyMarksIn,
  busyMarksOver,
  busyMarksSaidNow,
  mergedMark,
  busyAll,
  busyOps,
  busyBase,
  busyNode,
  busyLinkShown,
  busyAt,
  busyMarksBehind,
  takesBackBusy,
};

export { ServingPartNotLoaded } from "./serving-part.js";
