/**
 * `@graview/core/serving` — WHAT ONLY A STORE THAT SERVES SEATS RUNS: both
 * of its pieces (`serving-part.ts`), each an entry of its own a host may
 * load alone, so a bundle keeps only the pieces it loads.
 *
 * - `@graview/core/serving/present`: a seat served the app as it is now
 *   (`servesPast`: a visitor by the app's link, the seat signed-out
 *   visitors share, a seat a host says `seesPast: false` of).
 * - `@graview/core/serving/busy`: a log that keeps a record as Busy
 *   (`Operation.keptBusy`).
 *
 * A page whose host served it its seat's ops already (`openRemote`) draws
 * what it was served and needs neither.
 *
 * Loaded by `@graview/ship`'s server entries (`@graview/ship`,
 * `@graview/ship/runtime`), by `@graview/core/storage` and by the hub's
 * runtime. A host that opens its own `Store` and serves seats from it
 * imports it once, or the pieces it serves through, where the store is
 * opened; a page that holds its whole store and seats such a seat in it
 * does too. Until a piece is loaded, such a store refuses to serve what
 * needs it (`ServingPartNotLoaded`, which names the piece).
 */
import "./serving-present.js";
import "./serving-busy.js";

export { ServingPartNotLoaded } from "./serving-part.js";
