// A host that serves seats judges a sight that hides a field (Roadmap f-field-sight): loaded here, so every store this server opens can.
import "@graview/core/field-sight";
import "@graview/core/publishing";
// And a vote on a suggestion (Roadmap f-suggestion-votes): the op a vote keeps is made where the log is.
import "@graview/core/tidying";
// And merges text typed together (Roadmap f-collab-text): a keystroke carried over the log, a whole write as a splice, an undo per person.
import "@graview/core/typing";
export { createFileAdapter, scopeDirectory } from "./file-adapter.js";
export type { FileAdapter } from "./file-adapter.js";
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
export { countSteps, primitivesFor, primitivesForSteps, sayStep, saySteps, stepsMigration } from "./steps.js";
export { applySteps, contentOperation, SEED_SYNC_AUTHOR, sayRefusals, seedRefusals, seedSteps } from "./sync-seed.js";
export type { SeedRefusal, SeedSyncOptions } from "./sync-seed.js";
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
export { filesAt } from "./files-at.js";
export { homeScreenAnswer } from "./home-screen.js";
export { createBroadcastPresence, presenceChannelName } from "./presence.js";
export type { BroadcastPresenceOptions, ChannelLike } from "./presence.js";
export type { LiveSocketLike, RemoteBackoff, RemoteConflict, RemoteCounters, RemoteOptions, RemoteRefusal, RemoteState, RemoteStatus, RemoteStore } from "./remote.js";
export type { RemoteTyping } from "./remote-typing.js";
export { conflictSentence, LIVE_PATH, LIVE_SUBPROTOCOL, LIVE_WIRE, liveSubprotocol, REFUSAL_REASONS } from "./live.js";
export { cursorAt, seqAt, type Cursor } from "./cursor.js";
export type { HostRefusalReason, Limit, LimitAnswer, LimitAsked, LiveClientMessage, LiveConnection, LiveServerMessage, LiveSocket, RefusalReason, WireRefusal } from "./live.js";
export { createStoreHandler, HOST_DOOR_PATH, presenceSeenBy, UNIVERSE_PATH, type UniverseAnswerer } from "./handler.js";
// Notify me (Roadmap f-notify-subscriptions): the wire's route, its client, and the file `graview serve` keeps them in.
export { answerSubscriptions } from "./subscriptions.js";
export { remoteSubscriptions, SUBSCRIPTIONS_PATH } from "./remote-subscriptions.js";
export type { SubscriptionsAnswer, SubscriptionsPost } from "./subscriptions.js";
export type { RemoteSubscriptionsOptions } from "./remote-subscriptions.js";
export { fileSubscriptions } from "./file-subscriptions.js";
// The friction log (Roadmap f-friction-log): the wire's door, its client, the file `graview serve` keeps it in, and a browser's storage.
export { FRICTION_MAX_BYTES, FRICTION_PER_MINUTE, frictionDoor } from "./friction.js";
export type { FrictionAnswer, FrictionDoorOptions } from "./friction.js";
export { FRICTION_PATH, remoteFriction } from "./remote-friction.js";
export type { RemoteFriction, RemoteFrictionOptions } from "./remote-friction.js";
export { fileFriction } from "./file-friction.js";
// The host API (Graview HQ feature:f-n8n-node): acts, records and webhooks for an automation client, and the file `graview serve` keeps hooks in.
export { actsFor, DELIVERY_RETRIES_MS, DELIVERY_TIMEOUT_MS, eventsOf, findRecords, HOOK_EVENTS, HOOKS_PER_APP, HOOKS_PER_SEAT, hostApi, memoryHooks, payloadOf, signatureOf } from "./host-api.js";
export type { ApiRecord, CommitEvent, HookEvent, HookStore, HostApi, HostApiContext, HostApiOptions, StoredHook } from "./host-api.js";
export { drawnFrameViews, FRAME_VIEW_HEADERS, FRAME_VIEW_MAX_BYTES, FRAME_VIEWS_PAGE_POLICY, followRemovals, memoryFrameViews } from "./frame-views.js";
export type { FrameViewDoor, FrameViewSaid, FrameViewStore, KeptFrameView } from "./frame-views.js";
export { fileHooks } from "./file-hooks.js";
// What people tell Graview (Roadmap f-menu-learns): the wire's door and `told.json` beside the store.
export { TOLD_MAX_BYTES, TOLD_PATH, TOLD_PER_MINUTE, toldDoor } from "./told.js";
export type { ToldAnswer, ToldDoorOptions } from "./told.js";
export { fileTold } from "./file-told.js";
// What people answered to the app's own suggestions about itself (Roadmap f-learned-suggestions): `learned.json` beside the store.
export { fileLearned } from "./file-learned.js";
export { browserFriction } from "./browser-friction.js";
// The views a person tidies from the place menu (Roadmap f-place-menu-views): the route's answer, its client, and the file `graview serve` keeps them in.
export { answerViews, keepsTheApp, VIEWS_PATH } from "./views.js";
export { historyFullFor } from "./history-full.js";
export type { ViewsAnswer, ViewsPost } from "./views.js";
export { remoteViews } from "./remote-views.js";
export type { RemoteViewsOptions } from "./remote-views.js";
export { FORMS_PATH, remoteForms } from "./remote-forms.js";
export type { RemoteFormsOptions } from "./remote-forms.js";
export { fileViews } from "./file-views.js";
export { fileFrameViews } from "./file-frame-views.js";
export { GOOGLE_TOKEN_URL, holdKeptBusy, runConnections, sayReport } from "./connections.js";
export type { ConnectionStates, ConnectionStateStore, ConnectionTokenRequest, RunConnectionsOptions, RunningConnections } from "./connections.js";
export { fileConnectionState, readEnvFile } from "./connections-file.js";
export type { AdapterStoreHandlerOptions, DeclarationChange, FormTaken, HeldStoreHandlerOptions, StoreHandler, StoreHandlerOptions } from "./handler.js";
// Long text that arrives after the first draw (Graview HQ feature:f-page-keeps-its-copy): the route a page fetches it from, and how its ids are said.
export { FIELDS_PATH, idsOf, idsQuery } from "./fields-path.js";
export { announcePresence, authoredBy, COPY_REACH, FIELDS_MOST, isClientBatch, keptOf, liveProtocol, opFormatOf, opsFor, presenceFrom, seatOfTab, serverBatchIds, visitorPresence, whoFor, wireRefusalOf } from "./live-protocol.js";
export type { BatchClaim, CopyDropped, KeptCopy, LivePeer, LiveProtocol, LiveProtocolOptions, LiveReceived, LiveSocketState, ServedSocket, WireAnswer, WireAsked } from "./live-protocol.js";
// The live wire over an app served through its port, on windows (Graview HQ feature:f-page-opens-on-windows, piece 6).
export { BUSY_CODE, portLiveProtocol } from "./live/port-protocol.js";
export type { PortLiveProtocol, PortLiveProtocolOptions, PortPeer, PortReceived, PortSocketState } from "./live/port-protocol.js";
export { MOST_WID, WINDOWS_WIRE } from "./live/windows-wire.js";
export type { WindowAsked, WindowClosedReason, WindowedClientMessage, WindowedServerMessage, WindowHeld, WindowQuestion, WindowSaid } from "./live/windows-wire.js";
export { openWindowed, WindowedAskRefused, WindowedRefusal } from "./windowed/open-windowed.js";
export type { WindowedAcked, WindowedAnswer, WindowedCall, WindowedLimits, WindowedOptions, WindowedRemote, WindowedStatus } from "./windowed/open-windowed.js";
export { WindowCache, windowKeyOf } from "./windowed/cache.js";
export type { CacheChange, WindowCacheOptions, WindowHandle, WindowLink, WindowState } from "./windowed/cache.js";
// A page's reads read its window cache (Graview HQ feature:f-page-opens-on-windows, piece 8): the source `useKind`, `useRecord` and `useCount` read, and the store a page on windows acts through.
export { cacheWindows, NARROWED_NOT_YET, WholeReadRefused, WindowedStore, windowedStore } from "./windowed/source.js";
export type { CacheWindowsLimits, MayAsk } from "./windowed/source.js";
export { MAX_BODY_BYTES, SEAT_HEADERS, seatFromHeaders, serveStore, WIRE } from "./serve.js";
export { SERVE_KEY, servedAddress } from "./seat-headers.js";
export { visitorKeyOf } from "./visitor-key.js";
export type { ServeOptions, ServedStore } from "./serve.js";
export { backendFrom, holdBackend, preview, serve, SERVE_USAGE, shots, connectionsFileOf, frictionFileOf, learnedFileOf, toldFileOf, subscriptionsFileOf, syncSeed } from "./cli.js";
export { heldBy, holdFileOf, holdStore, sayHeld } from "./store-hold.js";
// The local hub (FR-242), as an app's own server finds it and speaks to it; the hub itself is @graview/hub.
export { askLocalHub, checkoutOf, HUB_APPS_PATH, HUB_HEALTH_PATH, HUB_LOCK, hubLockFile, localHub, localHubDoor, NO_LOCAL_HUB, provenHub } from "./local-hub.js";
export type { LocalHubAnswer, LocalHubCheckout, LocalHubHolder } from "./local-hub.js";
export { HUB_LINKED_PATH, LINKED_DOOR_PATH, linkedQuestionOf, linkedRecordsAt } from "./linked-door.js";
export type { LinkedQuestion } from "./linked-door.js";
export { graviewHome } from "./door.js";
export { keyedAddress } from "./serve-preview.js";
export type { StoreHold, StoreHolder } from "./store-hold.js";
export type { PreviewPage } from "./cli.js";
export { OPENING_SCREEN_PATH, PREVIEW_APP_PATH, previewPrincipal, servePreview } from "./serve-preview.js";
export { OPENING_SCREEN_SETTLED, shootOpeningScreen } from "./shots.js";
export type { OpeningScreenOptions, ScreenMotion } from "./shots.js";
export { bundleAppForPage, findBundler, NO_BUNDLER } from "./preview-app.js";
export type { Preview, PreviewOptions, SplashPageRenderer } from "./serve-preview.js";
export type { StoreBackend } from "./cli.js";
export {
  assertPhotoFits,
  photosUsed,
  storageBytes,
  PhotoTooLarge,
  PHOTO_BUDGET_BYTES,
  PHOTO_MAX_BYTES,
} from "./photos.js";
export type { PhotoBudget, PhotoField } from "./photos.js";
