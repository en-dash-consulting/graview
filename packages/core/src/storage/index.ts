/**
 * `@graview/core/storage`: the storage port, the key codec and core's key
 * layouts over it, the named seams and what a windowed read answers
 * (docs/larger-apps.md, section 0 and section 2; docs/storage-port.md for a
 * host that writes a port), and the store a host serves an app through
 * (`openPortStore`): opened, paged, counted, acted and undone on. On no
 * page: a page holds windows, never a port (D1). The port's other parts are
 * each an entry of their own, so a host that only serves loads none of them
 * (Graview HQ feature:f-port-store-smaller-for-hosts): `/storage/windows`,
 * `/storage/history`, `/storage/preview`, `/storage/suggestions`,
 * `/storage/fill`, `/storage/trim`, `/storage/migrate` and
 * `/storage/rebuild`. What only some apps declare is a part the host hands
 * `openPortStore` (`parts`), each on an entry of its own: lists in their
 * declared arrangement (`/storage/arranged`) and values held unique within
 * a seat's sight or a relation (`/storage/unique-within`); without one,
 * what it serves is refused (`PortPartNotLoaded`). Today's `Store` stays
 * every app's default.
 */
// A host serves seats through its port: what only a server serves a seat through loads with it (`@graview/core/serving`).
import "../serving.js";
export { compareKeys, decodeKey, decodeNumber, encodeKey, encodeNumber, EVERY_KEY, foldBytes, prefixRange, sameKey, stringPrefixRange } from "./key.js";
export type { Bytes, FoldedText, Key, KeyPart, KeyRange } from "./key.js";
export { checkedScan, checkedWrites, formatKey, formatsOf, HEAD_KEY, keptHead, holdExpect, StorageHeadMovedError } from "./port.js";
export type { BatchExpect, ScanRange, StoragePort, Write } from "./port.js";
export { memoryPort } from "./memory.js";
export { sqlitePort } from "./sqlite-port.js";
export type { SqlitePortDatabase, SqlitePortOptions } from "./sqlite-port.js";
export { INDEX_FORMATS, layout, LAYOUT_PREFIXES } from "./layouts.js";
export type { IndexedValue, IndexName, LinkDirection } from "./layouts.js";
export { cursorAfter, cursorKey, MOST_DRAW_PASSES, NeedRecords } from "./seams.js";
export type { Count, Cursor, EdgeRef, Need, Page, PagedAsk, SeamAsk, SeamReason, StorageSeams, WindowDeclaration } from "./seams.js";
export { BatchNamedRefused, ChangedSince, openPortStore, PortStore, ReadsPastItsWorkingSet } from "./port-store.js";
export type { ArrangedListsPart, CountedRows, Lead, NamedBatch, PortAct, PortGestureOptions, PortActAsked, PortActResult, PortPart, PortStoreOptions, SeatPage, SeatPageAsk, UniqueWithinPart } from "./port-store.js";
export type { HistoryReset } from "./history-kept.js";
export type { SeatPageGroup } from "./arranged-page.js";
export { keepsSnapshotOrder, snapshotHashOf, snapshotHashStep, stepSnapshotOrder } from "./snapshot-hash.js";
export type { SnapshotHashCursor, SnapshotHashStep, SnapshotOrderStep } from "./snapshot-hash.js";
export { KEPT_INDEXES } from "./kept.js";
export { PortNotReady } from "./not-ready.js";
export { PortPartNotLoaded } from "./not-loaded.js";
