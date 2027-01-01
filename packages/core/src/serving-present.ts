/**
 * `@graview/core/serving/present` — WHAT A STORE SERVES A SEAT SERVED THE APP
 * AS IT IS NOW THROUGH (`servesPast`: a visitor by the app's link, the seat
 * signed-out visitors share, a seat a host says `seesPast: false` of). One
 * piece of `@graview/core/serving` (`serving-part.ts`), loaded on its own
 * by a host that serves such seats and keeps nothing as Busy; until it is
 * loaded, a store refuses to serve those seats (`ServingPartNotLoaded`,
 * `piece: "present"`).
 */
import { SERVING } from "./serving-part.js";
import { presentOnly } from "./ops/present-only.js";
import { quotedIn, quotesSeen, seatNamed } from "./ops/ids-in-text.js";
import { recordsOf, type Judged } from "./permissions/sight.js";
import { busyApart, presentBase, presentNow, presentServed, someoneIn, talkApart } from "./seat-present.js";

SERVING.present = {
  presentNow,
  presentServed,
  presentBase,
  // A room's messages written by a change as the seat is served them, before it is served the present (`talkApart`).
  presentOnly: (ops, lens, latest, given) => presentOnly(lens.talk ? lens.talk.ops(ops, lens) : ops, lens, latest, given),
  talkApart: (store, principal, person) => talkApart(principal, (author) => someoneIn(store, author), person, (store as { readonly schema?: { tryDefinition(kind: string): unknown } }).schema, (value) => seatNamed(store as Judged, recordsOf((store as Judged).log), value)),
  busyApart,
  quotes: quotesSeen,
  quoted: quotedIn,
};

export { ServingPartNotLoaded } from "./serving-part.js";
