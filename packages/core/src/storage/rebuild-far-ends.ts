import type { AnySchema } from "../schema/schema.js";
import { INDEX_FORMATS } from "./layouts.js";
import { formatsOf, keptHead } from "./port.js";
import { openPortStore, type PortStoreOptions } from "./port-store.js";
import { stepIndexRebuild } from "./format-steps.js";

/*
 * E'S FAR ENDS BUILT AGAIN, IN STEPS (docs/storage-port.md, D10): E's path
 * from format 4 (`FORMAT_PATHS.E[4]`), taken by `stepIndexRebuild`, for a
 * host that builds E alone. Each people kind's record keeps its links a
 * second way, in the order of the records at their far ends
 * (`layout.E.far`), with their counts, and a seat's `own` and `via` lists
 * are read from them. A port written with E in format 4 opens, and those
 * lists are read from the records' links themselves (`keepsFarEnds`) until
 * its steps build every people kind's record's far ends again from its
 * links and write E's format 5. A writer that read before a step and
 * commits after it writes back where the steps stood as it read them
 * (`Pending.readingFarEnds`), so that step is taken again.
 */

/** How many records a step reads unless asked otherwise. */
const PAGE = 1000;

/** What one step did: the records it read, and whether every record has been. */
export interface FarEndsRebuilt {
  readonly done: boolean;
  readonly records: number;
}

/**
 * ONE STEP OF BUILDING E'S FAR ENDS AGAIN, for a port written with E in
 * format 4: up to `limit` records, whatever the clock says. Call it until
 * `done`; then E is in format 5, unless a writer in another process that
 * read before the last step committed after it and put format 4 back: a
 * host that writes from several processes asks again after their next
 * commits. A port that already keeps format 5, or holds nothing yet, is
 * `done` at once. Throws, writing nothing, on a port with E in a format
 * before 4 (build the port again from the app's log), on one
 * `openPortStore` refuses, and where another writer moved the head while it
 * read (`StorageHeadMovedError`: ask again).
 */
export function rebuildFarEnds<S extends AnySchema>(options: PortStoreOptions<S>, { limit = PAGE }: { readonly limit?: number } = {}): FarEndsRebuilt {
  const format = formatsOf(options.port)["E"];
  if (format === undefined && keptHead(options.port) === 0) return { done: true, records: 0 };
  if (format !== undefined && format >= INDEX_FORMATS.E) return { done: true, records: 0 };
  if (format === undefined || format < 4) throw new RangeError(`This port keeps E in format ${format ?? "none"}, which lacks more than its far ends: build the port again from the app's log.`);
  const step = stepIndexRebuild(openPortStore<S>(options), { limit: Math.max(1, Math.floor(limit)), wallMs: Number.POSITIVE_INFINITY, only: "E" });
  return { done: step.done, records: step.read };
}
