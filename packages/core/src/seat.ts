/**
 * `@graview/core/seat` — WHAT THE SEAT AND THE SEEDING READ BEYOND A PAGE.
 *
 * An act's answer as the seat that asked may see it (`answerSeenBy`, FR-55),
 * every place an app has — where an ask can go, and what a host lists when
 * an app is opened (`placesOf`, `placesFrom`) — and the order things are
 * made in (`beginning`), which the seeding, the scene's empty ground and the
 * seat's plans read — and the archive behind the undo horizon as one seat
 * may see it (`archivedSeenBy`, FR-198), which a host answers
 * `HistoryHost.archived` with, and one chunk of an archive too large to hold,
 * as a seat from whom nothing else is kept may see it (`archiveWindowSeenBy`),
 * and the archive from an epoch a host keeps
 * when it keeps a plan's window of history (`archiveFrom`, FR-214) — and a
 * seat's views let go of after a run that made the seat up (`forgetSeatView`)
 * — and whether a seat may run an act on a record, answered by the store's
 * own judgment and nothing run (`mayRun`, `mayRunEach`).
 *
 * Apart from `@graview/core` because a bundler places a whole file in a
 * page's first chunk when the first chunk can reach it and any chunk uses
 * it (FR-179): the seat's tools, the seeding and the scene are fetched as
 * they are first asked or drawn, and a host lists places on its server. The
 * types (`AppPlace`, `Beginning`, `KindBeginning`) stay on `@graview/core`.
 */
export { answerSeenBy } from "./answer-seen.js";
export { archivedSeenBy, archiveFrom, archiveWindowSeenBy, type ArchivedSeen, type ArchivedSeenOptions, type ArchiveWindow } from "./archived-seen.js";
export { beginning } from "./beginning.js";
export { placesFrom, placesOf, viewPlaceOf } from "./app-places.js";
export { forgetSeatView } from "./seen.js";
// Ops of a store as one seat is served them, what a connection keeps as Busy as it read once kept so: for a host that serves a log it does not redact.
export { busyServedTo } from "./seen.js";
// Whether a seat bounded by another's sight was served less than the seat alone (Graview HQ feature:f-seat-bounded-by-another-seat): yes or no.
export { leftOut } from "./left-out.js";
// Whether a seat may run an act on a record, in the store's own judgment and without running it — a host's route tool, a server's menu.
export { mayRun, mayRunEach, type MayRunAnswer, type MayRunAsk, type MayRunRule } from "./may-run.js";
// The roles a seat holds in one record, read from the app's memberships as a sight held in a record reads them (Graview HQ feature:f-sights-say-a-control-plane).
export { heldServedTo, rolesHeld } from "./roles-held.js";
export type { ServedHeld } from "./served-touches.js";
// What a seat is judged under, as one short key the server and a page's kept copy agree on (Graview HQ feature:f-page-keeps-its-copy).
export { sightKeyOf, type SightKeyed } from "./sight-key.js";
/** Whether a seat is served the app as it was, or only as it is now (`Principal.seesPast`). */
export { servesPast } from "./seat-past.js";
