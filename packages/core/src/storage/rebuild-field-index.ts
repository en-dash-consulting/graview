import type { AnySchema } from "../schema/schema.js";
import { bytesOf, fieldEntries, hexOf, Pending, SHAPE_KEY, text } from "./kept.js";
import { encodeNumber, type Key } from "./key.js";
import { INDEX_FORMATS, layout } from "./layouts.js";
import { formatKey, keptHead, type Write } from "./port.js";
import { PortStore, type PortStoreOptions } from "./port-store.js";
import type { Cursor } from "./windows.js";

/*
 * F BUILT AGAIN ALONE (docs/storage-port.md, D10). The fields F keeps are
 * the ones a `where` sight leads with and the ones a kind holds `unique`,
 * so a declaration that adds or drops one changes what F keeps, and
 * `openPortStore` refuses the port. Where that is all that changed (the
 * required fields, their choices and the people kinds as they were), F is
 * the only index it reaches: each field it kept and each it keeps now is
 * written again from the live records of its kind, read a page at a time
 * through the kind's seam (`scanKind`), with its counts, F's format and the
 * declaration it was written under, in one batch held to the head it read.
 * Every other index stands. A change to anything else still needs the port
 * built again from the log.
 */

/** What building F again did: the records read and the entries written; `rebuilt: false` where the port already keeps F as this declaration says. */
export interface FieldIndexRebuilt {
  readonly rebuilt: boolean;
  readonly records: number;
  readonly entries: number;
}

/** How many records a page of a kind reads. */
const PAGE = 1000;

/** The declaration's shape as kept: what F kept (kind, then its fields), and the rest, which the other kept indexes turn on. */
function split(said: string): { readonly rest: string; readonly kept: readonly (readonly [string, readonly string[]])[] } {
  const parts = JSON.parse(said) as unknown[];
  const last = parts.at(-1);
  if (Array.isArray(last) && last[0] === "F") return { rest: JSON.stringify(parts.slice(0, -1)), kept: last[1] as [string, string[]][] };
  return { rest: JSON.stringify(parts), kept: [] };
}

/**
 * BUILD F AGAIN, ALONE, for a port written under a declaration that kept
 * other fields in F than `options.app` does (or kept F in an earlier
 * format), and differed in nothing else the kept indexes read. Throws,
 * writing nothing, where it differed in more (build the port again from the
 * log), or where another writer moved the head while it read
 * (`StorageHeadMovedError`: ask again). Then `openPortStore` opens the port.
 */
export function rebuildFieldIndex<S extends AnySchema>(options: PortStoreOptions<S>): FieldIndexRebuilt {
  const { port } = options;
  const store = new PortStore<S>(options);
  const shape = store.shape;
  const keptBytes = port.get([SHAPE_KEY])[0];
  if (keptBytes === undefined) return { rebuilt: false, records: 0, entries: 0 };
  const was = split(text(keptBytes));
  if (text(keptBytes) === shape.said && port.formats()["F"] === INDEX_FORMATS.F) return { rebuilt: false, records: 0, entries: 0 };
  if (was.rest !== split(shape.said).rest) throw new RangeError("This port was written under a declaration whose required fields, choices or people kinds differ from this one's, not only the fields F keeps: build the port again from the app's log.");
  const head = keptHead(port);
  const writes: Write[] = [];
  // Each field F kept or keeps now, dropped whole with its counts.
  const kinds = (options.app.schema.kinds as readonly string[]).filter((kind) => shape.indexed(kind).length > 0);
  const fields = new Map<string, readonly string[]>([...was.kept, ...kinds.map((kind) => [kind, shape.indexed(kind)] as const)].map(([kind, list]) => [kind, [...new Set([...(was.kept.find((one) => one[0] === kind)?.[1] ?? []), ...list])]]));
  for (const [kind, list] of fields) for (const field of list) writes.push({ deleteRange: layout.F.ofField(kind, field) }, { deleteRange: layout.F.countsOfField(kind, field) });
  // Then written again from the live records of each kind it keeps a field of.
  const pending = new Pending(port, shape);
  const counts = new Map<string, { readonly key: Key; n: number }>();
  let records = 0;
  let entries = 0;
  for (const kind of kinds) {
    let after: Cursor | undefined;
    do {
      const page = store.scanKind(kind, { reason: "F built again for the fields it keeps", limit: PAGE, ...(after ? { after } : {}) });
      for (const record of store.load(page.items)) {
        if (!record) continue;
        records++;
        for (const one of fieldEntries(pending, record).values()) {
          writes.push({ put: one.key, value: new Uint8Array(0) });
          entries++;
          const at = hexOf(one.count);
          const count = counts.get(at);
          if (count) count.n++;
          else counts.set(at, { key: one.count, n: 1 });
        }
      }
      after = page.cursor;
    } while (after);
  }
  for (const { key, n } of counts.values()) writes.push({ put: key, value: encodeNumber(n) });
  writes.push({ put: formatKey("F"), value: encodeNumber(INDEX_FORMATS.F) }, { put: SHAPE_KEY, value: bytesOf(shape.said) });
  port.batch(writes, { head });
  return { rebuilt: true, records, entries };
}
