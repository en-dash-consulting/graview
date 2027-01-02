/**
 * The runtime entry: everything a SERVER needs that any JavaScript runtime
 * can run — a Cloudflare Worker or Durable Object, Deno, Bun, Node (FR-09).
 *
 * The root entry reaches `node:fs` (the file adapter) and `node:http`
 * (`serveStore`); the browser entry is what a page runs, the localStorage
 * adapter and tab-to-tab presence among it. This one is the store, its
 * migrations, the wire as a fetch handler, and the other end of the wire —
 * and a test holds it to reaching no `node:` builtin.
 */
// A server merges text typed together (Roadmap f-collab-text): the `type-text` act, a whole write as a splice, an undo per person.
import "@graview/core/typing";
export { createStoreHandler, HOST_DOOR_PATH, presenceSeenBy, SEAT_HEADERS, seatFromHeaders, UNIVERSE_PATH, WIRE, type UniverseAnswerer } from "./handler.js";
export { SERVE_KEY, servedAddress } from "./seat-headers.js";
export { visitorKeyOf } from "./visitor-key.js";
export { homeScreenAnswer } from "./home-screen.js";
// Records of another app, asked of an app's own server for its page (HQ feature:f-linked-records-in-views): the door's question, read from a sender, and the page's end.
export { HUB_LINKED_PATH, LINKED_DOOR_PATH, linkedQuestionOf, linkedRecordsAt } from "./linked-door.js";
export type { LinkedQuestion } from "./linked-door.js";
export type { AdapterStoreHandlerOptions, DeclarationChange, FormTaken, HeldStoreHandlerOptions, StoreHandler, StoreHandlerOptions } from "./handler.js";
// Notify me (Roadmap f-notify-subscriptions): the wire's route, and its client.
export { answerSubscriptions } from "./subscriptions.js";
export { remoteSubscriptions, SUBSCRIPTIONS_PATH } from "./remote-subscriptions.js";
export type { SubscriptionsAnswer, SubscriptionsPost } from "./subscriptions.js";
export type { RemoteSubscriptionsOptions } from "./remote-subscriptions.js";
// The friction log (Roadmap f-friction-log): the wire's door, and its client.
export { FRICTION_MAX_BYTES, FRICTION_PER_MINUTE, frictionDoor } from "./friction.js";
export type { FrictionAnswer, FrictionDoorOptions } from "./friction.js";
// The host API (Graview HQ feature:f-n8n-node): acts, records and webhooks for an automation client, on any runtime.
export { actsFor, DELIVERY_RETRIES_MS, DELIVERY_TIMEOUT_MS, eventsOf, findRecords, HOOK_EVENTS, HOOKS_PER_APP, HOOKS_PER_SEAT, hostApi, memoryHooks, payloadOf, signatureOf } from "./host-api.js";
export type { ApiRecord, CommitEvent, HookEvent, HookStore, HostApi, HostApiContext, HostApiOptions, StoredHook } from "./host-api.js";
export { drawnFrameViews, FRAME_VIEW_HEADERS, FRAME_VIEW_MAX_BYTES, FRAME_VIEWS_PAGE_POLICY, followRemovals, memoryFrameViews } from "./frame-views.js";
export type { FrameViewDoor, FrameViewSaid, FrameViewStore, KeptFrameView } from "./frame-views.js";
// What people tell Graview (Roadmap f-menu-learns): the wire's door.
export { TOLD_MAX_BYTES, TOLD_PATH, TOLD_PER_MINUTE, toldDoor } from "./told.js";
export type { ToldAnswer, ToldDoorOptions } from "./told.js";
export { FRICTION_PATH, remoteFriction } from "./remote-friction.js";
export type { RemoteFriction, RemoteFrictionOptions } from "./remote-friction.js";
// The views a person tidies from the place menu (Roadmap f-place-menu-views): the wire's route, and its client.
export { answerViews, keepsTheApp, VIEWS_PATH } from "./views.js";
export { historyFullFor } from "./history-full.js";
export type { ViewsAnswer, ViewsPost } from "./views.js";
export { remoteViews } from "./remote-views.js";
export type { RemoteViewsOptions } from "./remote-views.js";
export { FORMS_PATH, remoteForms } from "./remote-forms.js";
export type { RemoteFormsOptions } from "./remote-forms.js";
export { FIELDS_PATH, idsOf, idsQuery } from "./fields-path.js";
// What a page holds, as the digest it says when it asks only for the ops since (Graview HQ feature:f-page-keeps-its-copy).
export { heldDigestOf, type HeldBack } from "./held-digest.js";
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
export { GOOGLE_TOKEN_URL, holdKeptBusy, runConnections, sayReport } from "./connections.js";
export type { ConnectionStates, ConnectionStateStore, ConnectionTokenRequest, RunConnectionsOptions, RunningConnections } from "./connections.js";
export { openStore } from "./open-store.js";
export type { Compaction, OpenStoreOptions, OpenedStore } from "./open-store.js";
export { migrateSnapshot, pendingMigrations } from "./migrations.js";
export { migrateProfilePeople, profilePeopleCount, profilePeopleRenames, renameProfilePeople } from "./profile-people.js";
export type { ProfilePeopleCount, ProfilePeopleMeta, ProfilePeopleOptions, ProfilePeopleRun, StoredParts } from "./profile-people.js";
export type { MigrationRun } from "./migrations.js";
export { countSteps, primitivesFor, primitivesForSteps, sayStep, saySteps, stepsMigration } from "./steps.js";
export type { MigrationStep, StepCount } from "./steps.js";
export { applySteps, contentOperation, SEED_SYNC_AUTHOR, sayRefusals, seedRefusals, seedSteps } from "./sync-seed.js";
export type { SeedRefusal, SeedSyncOptions } from "./sync-seed.js";
export { applyToSnapshot } from "./snapshot.js";
export type { GraphSnapshot } from "./snapshot.js";
export { assertBundle, exportBundle } from "./export.js";
export type { AppBundle, ExportOptions } from "./export.js";
export type { StoredMeta } from "./meta.js";
export { health } from "./health.js";
export type { HealthReport } from "./health.js";
export { openRemote, RemoteRefusedError, seatHeaders } from "./remote.js";
export type { LiveSocketLike, RemoteBackoff, RemoteConflict, RemoteCounters, RemoteOptions, RemoteRefusal, RemoteState, RemoteStatus, RemoteStore } from "./remote.js";
export type { RemoteTyping } from "./remote-typing.js";
export { conflictSentence, LIVE_PATH, LIVE_SUBPROTOCOL, LIVE_WIRE, liveSubprotocol, REFUSAL_REASONS } from "./live.js";
export { cursorAt, seqAt, type Cursor } from "./cursor.js";
export type { HostRefusalReason, Limit, LimitAnswer, LimitAsked, LiveClientMessage, LiveConnection, LiveServerMessage, LiveSocket, RefusalReason, WireRefusal } from "./live.js";
