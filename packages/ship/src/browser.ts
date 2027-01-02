/**
 * The browser entry: everything in `@graview/ship` that does not need a
 * filesystem. An app bundled for the page imports from here, so a bundler
 * never meets `node:fs` through the file adapter.
 */
export {
  BROWSER_DATABASE,
  browserStartsFresh,
  createBrowserAdapter,
  forgetFreshParam,
  freshHref,
  PRINCIPAL_KEY,
  rememberedPrincipal,
} from "./browser-adapter.js";
export type { BrowserAdapter, BrowserAdapterOptions, StorageLike } from "./browser-adapter.js";
export type { IDBFactoryLike } from "./indexed-entries.js";
export { migrateSnapshot, pendingMigrations } from "./migrations.js";
export { migrateProfilePeople, profilePeopleCount, profilePeopleRenames, renameProfilePeople } from "./profile-people.js";
export type { ProfilePeopleCount, ProfilePeopleMeta, ProfilePeopleOptions, ProfilePeopleRun, StoredParts } from "./profile-people.js";
export { countSteps, primitivesFor, sayStep, saySteps, stepsMigration } from "./steps.js";
export type { MigrationStep, StepCount } from "./steps.js";
export type { MigrationRun } from "./migrations.js";
export { openStore } from "./open-store.js";
export type { Compaction, OpenStoreOptions, OpenedStore } from "./open-store.js";
export { applyToSnapshot } from "./snapshot.js";
export type { GraphSnapshot } from "./snapshot.js";
export { assertBundle, exportBundle } from "./export.js";
export type { AppBundle, ExportOptions } from "./export.js";
export type { StoredMeta } from "./meta.js";
export { health } from "./health.js";
export type { HealthReport } from "./health.js";
export { openRemote, RemoteRefusedError, seatHeaders } from "./remote.js";
// Where a page keeps its copy of the app, to open on it and ask only for what changed (Graview HQ feature:f-page-keeps-its-copy).
export { copiesIn, copyKeyOf, KEPT_COPIES_DB, keptCopies, type KeptCopies } from "./kept-copy.js";
export { heldDigestOf, type HeldBack } from "./held-digest.js";
// Notify me (Roadmap f-notify-subscriptions): the asking seat's subscriptions on a served store.
export { remoteSubscriptions, SUBSCRIPTIONS_PATH } from "./remote-subscriptions.js";
export type { RemoteSubscriptionsOptions } from "./remote-subscriptions.js";
// The friction log (Roadmap f-friction-log): the door's client, and a browser's storage for a page that holds its own store.
export { FRICTION_PATH, remoteFriction } from "./remote-friction.js";
export type { RemoteFriction, RemoteFrictionOptions } from "./remote-friction.js";
export { browserFriction } from "./browser-friction.js";
// The views a person tidies from the place menu (Roadmap f-place-menu-views): `keptViews` over a served store.
export { remoteViews, VIEWS_PATH } from "./remote-views.js";
export type { RemoteViewsOptions, ViewsPost } from "./remote-views.js";
// A visitor form sent from inside a view, over a served store: a page's `forms` (HQ feature:f-frame-view-window-open-form-file).
export { FORMS_PATH, remoteForms } from "./remote-forms.js";
export type { RemoteFormsOptions } from "./remote-forms.js";
// The host's files at an address, for a page's `files` (FR-163): what the dev door answers.
export { filesAt } from "./files-at.js";
// "Register with local hub" (FR-242): a row of the one menu's This app, asking the page's own server's door.
export { localHubAction, REGISTER_WITH_LOCAL_HUB, REMOVE_FROM_LOCAL_HUB } from "./hub-action.js";
export { LINKED_DOOR_PATH, linkedRecordsAt } from "./linked-door.js";
export type { LocalHubAction, LocalHubActionOptions } from "./hub-action.js";
export { SEAT_HEADERS, SERVE_KEY, servedAddress } from "./seat-headers.js";
export { createBroadcastPresence, presenceChannelName } from "./presence.js";
export type { BroadcastPresenceOptions, ChannelLike } from "./presence.js";
export type { LiveSocketLike, RemoteBackoff, RemoteConflict, RemoteCounters, RemoteOptions, RemoteRefusal, RemoteState, RemoteStatus, RemoteStore } from "./remote.js";
export type { RemoteTyping } from "./remote-typing.js";
export { conflictSentence, LIVE_PATH, LIVE_SUBPROTOCOL, LIVE_WIRE, REFUSAL_REASONS } from "./live.js";
export { cursorAt, seqAt, type Cursor } from "./cursor.js";
export type { LiveClientMessage, LiveServerMessage, RefusalReason, WireRefusal } from "./live.js";
// What a page that holds windows says and is told over the live wire (Graview HQ feature:f-page-opens-on-windows): types and constants alone.
export { MOST_WID, WINDOWS_WIRE } from "./live/windows-wire.js";
export type { WindowAsked, WindowClosedReason, WindowedClientMessage, WindowedServerMessage, WindowHeld, WindowQuestion, WindowSaid } from "./live/windows-wire.js";
// A page that opens a very large app a piece at a time, on windows (Graview HQ feature:f-page-opens-on-windows): the socket and the cache a page reads.
export { openWindowed, WindowedAskRefused, WindowedRefusal } from "./windowed/open-windowed.js";
export type { WindowedAcked, WindowedAnswer, WindowedCall, WindowedLimits, WindowedOptions, WindowedRemote, WindowedStatus } from "./windowed/open-windowed.js";
export { WindowCache, windowKeyOf } from "./windowed/cache.js";
export type { CacheChange, WindowCacheOptions, WindowHandle, WindowLink, WindowState } from "./windowed/cache.js";
// A page's reads read its window cache (Graview HQ feature:f-page-opens-on-windows, piece 8): the source `useKind`, `useRecord` and `useCount` read, and the store a page on windows acts through.
export { cacheWindows, NARROWED_NOT_YET, WholeReadRefused, WindowedStore, windowedStore } from "./windowed/source.js";
export type { CacheWindowsLimits, MayAsk } from "./windowed/source.js";
export {
  assertPhotoFits,
  photosUsed,
  storageBytes,
  PhotoTooLarge,
  PHOTO_BUDGET_BYTES,
  PHOTO_MAX_BYTES,
} from "./photos.js";
export type { PhotoBudget, PhotoField } from "./photos.js";
