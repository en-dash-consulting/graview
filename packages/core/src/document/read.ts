import { plainData } from "../own.js";
import { readByName, type ReadOptions } from "./compile.js";
import type { Finding } from "./findings.js";
import { judgeDocument } from "./judge.js";
import type { GraviewDocument } from "./schema.js";
import { viewItemShapeFindings } from "./view-items-shape.js";

/*
 * A DOCUMENT READ AND JUDGED WHOLE, in a module of its own: what `compile.ts`
 * reads a document with, and what only its author is told (`judge.ts`) and
 * the shape of its views (`views.items`), which the compile a page runs
 * leaves to the checker. Kept apart from the compile, which a page handed a
 * compiled app fetches whole when it must compile after all
 * (`appFromOrCompile`): what is written here is never in that fetch.
 */
/** A document read and judged, as plain data for whoever asked (Graview HQ feature:f-public-values-cross-workerd-rpc). */
export function readDocument(raw: unknown, options: ReadOptions = {}): { readonly document?: GraviewDocument; readonly findings: readonly Finding[] } {
  const read = readByName(raw, options);
  return read.document ? { findings: [...read.findings, ...judgeDocument(read.document), ...viewItemShapeFindings(read.document)], document: plainData(read.document) } : read;
}
