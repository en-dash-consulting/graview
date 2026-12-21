/**
 * `@graview/core/storage`: the storage port, the key codec and core's key
 * layouts over it, the named seams and what a windowed read answers
 * (docs/larger-apps.md, section 0 and section 2; docs/storage-port.md for a
 * host that writes a port). On no page: a page holds windows, never a port
 * (D1). Nothing in the store reads through it yet.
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
