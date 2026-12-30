/**
 * `@graview/core/storage`: the storage port, the key codec and core's key
 * layouts over it, the named seams and what a windowed read answers
 * (docs/larger-apps.md, section 0 and section 2; docs/storage-port.md for a
 * host that writes a port). On no page: a page holds windows, never a port
 * (D1). An app a host says is large is served through one by `openPortStore`
 * (0.4.0's tracer bullet); today's `Store` stays every app's default.
 */
export { compareKeys, decodeKey, decodeNumber, encodeKey, encodeNumber, EVERY_KEY, foldBytes, prefixRange, sameKey, stringPrefixRange } from "./key.js";
export type { Bytes, FoldedText, Key, KeyPart, KeyRange } from "./key.js";
export { checkedScan, checkedWrites, formatKey, formatsOf, HEAD_KEY, keptHead, holdExpect, StorageHeadMovedError } from "./port.js";
export type { BatchExpect, ScanRange, StoragePort, Write } from "./port.js";
export { memoryPort } from "./memory.js";
export { sqlitePort } from "./sqlite-port.js";
export type { SqlitePortDatabase, SqlitePortOptions } from "./sqlite-port.js";
export { INDEX_FORMATS, layout, LAYOUT_PREFIXES } from "./layouts.js";
export type { IndexedValue, IndexName, LinkDirection } from "./layouts.js";
export { cursorAfter, cursorKey, MOST_DRAW_PASSES, NeedRecords } from "./windows.js";
export type { Count, Cursor, EdgeRef, Need, Page, PagedAsk, SeamAsk, SeamReason, StorageSeams, WindowDeclaration } from "./windows.js";
export { BatchNamedRefused, ChangedSince, openPortStore, PortStore, ReadsPastItsWorkingSet } from "./port-store.js";
export type { CountedRows, Lead, NamedBatch, PortAct, PortGestureOptions, PortActAsked, PortActResult, PortRecordWindow, PortStoreOptions, PortWindow, RecordLinks, RecordPage, RecordWindowAsk, RecordWindowOptions, RecordWindowUpdate, SeatPage, SeatPageAsk, WindowUpdate } from "./port-store.js";
export { windowAskOf } from "./window-ask.js";
export type { RecordWindowCaughtUp, RecordWindowOpened, RecordWindowPage, RecordWindowTold, WindowAsk, WindowAskOptions, WindowCaughtUp, WindowConnectOptions, WindowLimits, WindowOpened, WindowPage, WindowRefused, WindowRefusalReason, WindowSocket, WindowTold } from "./window-ask.js";
export type { WindowFound, WindowHistory, WindowMayRun, WindowPreview } from "./window-ask.js";
export type { SeatPageGroup } from "./arranged-page.js";
export type { PortFindAsk, PortFound, PortHistoryArchive, PortHistoryAsk, PortHistoryPage } from "./port-find.js";
export { keepsSnapshotOrder, snapshotHashOf, snapshotHashStep, stepSnapshotOrder } from "./snapshot-hash.js";
export type { SnapshotHashCursor, SnapshotHashStep, SnapshotOrderStep } from "./snapshot-hash.js";
export type { PortMayRun, PortPreview, PreviewedLink, PreviewedRecord } from "./port-preview.js";
export { KEPT_INDEXES } from "./kept.js";
export type { LogHeldBy, LogTrimAsk, LogTrimmed } from "./log-horizon.js";
export type { CheckpointFillAsk, CheckpointFilled, CheckpointPart } from "./from-checkpoint.js";
export { rebuildFieldIndex } from "./rebuild-field-index.js";
export type { FieldIndexRebuilt } from "./rebuild-field-index.js";
export { FORMAT_PATHS, holdIndexesBuilt, indexesToRebuild, STEP_ROWS, STEP_WALL_MS, stepIndexRebuild } from "./format-steps.js";
export { PortNotReady } from "./not-ready.js";
export type { FormatPath, IndexRebuildStep, IndexSteps, SteppedStore } from "./format-steps.js";
export { comparePortShapes, portShapeOf } from "./port-shape.js";
export type { PortShapeChange, PortShapeCompared } from "./port-shape.js";
export { abandonPortMigration, applyPortMigration, beginPortMigration, MIGRATION_KEY, migrationIdOf, migrationProgressSeenBy, MigrationReplansSpent, MigrationUnderway, migrationUndoIdOf, portMigrationOf, stepPortMigration, lastPortMigration, undoPortMigration } from "./migration.js";
export type { MigrationDirection, MigrationEstimate, MigrationFinished, MigrationJob, MigrationPhase, MigrationPreview, MigrationProgress, MigrationProgressSeen, MigrationStage, PortMigrationApply, PortMigrationAsk, PortMigrationHooks, PortMigrationStepOptions, PortMigrationUndo } from "./migration.js";
export { rebuildFarEnds } from "./rebuild-far-ends.js";
export type { FarEndsRebuilt } from "./rebuild-far-ends.js";
