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
import { quotedIn, quotesSeen, seatNamed, seatsApart, seatsMet } from "./ops/ids-in-text.js";
import { recordsOf, type Judged, type Records } from "./permissions/sight.js";
import { busyApart, presentBase, presentNow, presentServed, someoneIn, talkApart } from "./seat-present.js";

SERVING.present = {
  presentNow,
  presentServed,
  presentBase,
  // A room's messages written by a change as the seat is served them, before it is served the present (`talkApart`).
  presentOnly: (ops, lens, latest, given) => presentOnly(lens.talk ? lens.talk.ops(ops, lens) : ops, lens, latest, given),
  // The log's records are one object, read up to date as the store is judged (`recordsOf`).
  talkApart: (store, principal, person, records?: Records) => {
    const held = () => (records ??= recordsOf((store as Judged).log));
    return talkApart(principal, (author) => someoneIn(store, author), person, (store as { readonly schema?: { tryDefinition(kind: string): unknown } }).schema, (value) => typeof value === "string" && value.includes(":") && seatNamed(store as Judged, held(), value), (text, said) => seatsApart(store as Judged, held(), text, principal, said), () => seatsMet(store as Judged, held()));
  },
  busyApart,
  quotes: quotesSeen,
  quoted: quotedIn,
};

export { ServingPartNotLoaded } from "./serving-part.js";
