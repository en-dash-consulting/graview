import { decodeTotals, rebuildReadKey } from "./kept.js";
import { decodeNumber } from "./key.js";
import { INDEX_FORMATS, layout, type IndexName } from "./layouts.js";
import type { PortStore } from "./port-store.js";
import { PortNotReady } from "./not-ready.js";

/*
 * WHICH FORMAT BEFORE THIS VERSION'S EACH KEPT INDEX STILL OPENS IN, AS THE
 * STORE A HOST SERVES THROUGH READS IT (docs/storage-port.md, D10): the
 * index, the format, and what its steps read to build what the new format
 * adds (`"records"`, a record at a time) or that only the log builds it
 * (`"log"`). What the store does meanwhile and the steps themselves are
 * `FORMAT_PATHS`' (`format-steps.ts`, on `@graview/core/storage/rebuild`),
 * which a host serving through its port does not load; a test holds the
 * two to one table
 * (`tests/every-kept-index-format-says-how-the-one-before-it-is-read.test.ts`).
 */
export const FORMATS_BEFORE: Readonly<Partial<Record<IndexName, Readonly<Record<number, "records" | "log">>>>> = Object.freeze({
  K: Object.freeze({ 1: "records" }),
  C: Object.freeze({ 1: "records" }),
  E: Object.freeze({ 4: "records" }),
  F: Object.freeze({ 2: "records" }),
  T: Object.freeze({ 1: "records" }),
  S: Object.freeze({ 1: "log" }),
  N: Object.freeze({ 1: "log" }),
} as const);

/** What a port written in `format` of `index` opens by, where it opens: its steps read the records, or only the log builds what it lacks. */
export function formatBefore(index: string, format: number): "records" | "log" | undefined {
  const formats = (FORMATS_BEFORE as Readonly<Record<string, Readonly<Record<number, "records" | "log">> | undefined>>)[index];
  return formats !== undefined && Object.hasOwn(formats, format) ? formats[format] : undefined;
}

/** How long a step reads, unless the host says, and how long a host refused while one goes on is asked to wait. */
export const STEP_WALL_MS = 1000;

/** What a store an index is built again on is read for: its port, its formats, and whether it keeps the app's totals. */
export type FormatsRead = Pick<PortStore, "port" | "formats" | "keepsTotals"> & { readonly wordsStale?: () => boolean };

/** The format an index is read in: T, written under other words than the declaration's reads (`PortStore.wordsStale`), as though it kept none. */
export function builtFormat(store: { readonly wordsStale?: () => boolean }, formats: Record<string, number>, index: IndexName): number | undefined {
  return index === "T" && formats["T"] === INDEX_FORMATS.T && store.wordsStale?.() === true ? INDEX_FORMATS.T - 1 : formats[index];
}

/** @internal That `index` is being built in steps, with how far along it is. */
export function notReady(store: FormatsRead, index: IndexName, formats: Record<string, number> = store.formats(), retryAfter = STEP_WALL_MS): PortNotReady {
  const readSoFar = store.port.get([rebuildReadKey(index)])[0];
  const fromRecords = formatBefore(index, builtFormat(store, formats, index) ?? 0) === "records";
  const of = fromRecords && store.keepsTotals() ? decodeTotals(store.port.get([layout.N.totals()])[0]).records : undefined;
  return new PortNotReady({ phase: `index ${index}`, done: readSoFar === undefined ? 0 : decodeNumber(readSoFar), ...(of === undefined ? {} : { of }), retryAfter });
}
