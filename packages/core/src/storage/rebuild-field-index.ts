import type { AnySchema } from "../schema/schema.js";
import { bytesOf, fieldEntries, hexOf, Pending, SHAPE_KEY, text } from "./kept.js";
import { decodeKey, encodeNumber, type Key } from "./key.js";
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
 * through the kind's seam (`scanKind`), with its counts, and from the
 * records of the kind set aside, as K lists them apart; F's format and the
 * declaration it was written under go in the same batch, held to the head
 * it read.
 * Every other index stands, and so does F's part for a kind whose fields
 * did not change. A change to anything else still needs the port built
 * again from the log.
 *
 * The batch holds every entry it writes: one for each value of each field
 * of each kind it builds, so building F for a kind of a million records
 * with one unique field holds a million keys in memory, and the port takes
 * them as one transaction. A field held within a relation reads each
 * record's links of the relation once more, for its entries by scope.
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
  // F's part is two long, its fields a list; a kind's is three (its name, whether it is the people, its required fields), so a kind named "F" is not it.
  if (Array.isArray(last) && last.length === 2 && last[0] === "F" && Array.isArray(last[1])) return { rest: JSON.stringify(parts.slice(0, -1)), kept: last[1] as [string, string[]][] };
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
  const head = keptHead(port);
  // Nothing written yet: nothing to build. Written with no declaration kept, by a version before it was kept: what it keeps cannot be told.
  if (keptBytes === undefined && head === 0) return { rebuilt: false, records: 0, entries: 0 };
  if (keptBytes === undefined) throw new RangeError("This port keeps no declaration it was written under: build the port again from the app's log.");
  const formats = port.formats();
  const format = formats["F"];
  if (format !== undefined && format > INDEX_FORMATS.F) throw new RangeError(`This port keeps F in format ${format}, which this version of Graview does not read (it reads ${INDEX_FORMATS.F}).`);
  const was = split(text(keptBytes));
  // A port whose K lists no record set aside (K in format 1) cannot find them to keep apart: F is kept as format 2 kept it, live records alone.
  const aside = (formats["K"] ?? INDEX_FORMATS.K) >= 2;
  const target = aside ? INDEX_FORMATS.F : 2;
  const current = format === target;
  if (text(keptBytes) === shape.said && current) return { rebuilt: false, records: 0, entries: 0 };
  if (was.rest !== split(shape.said).rest) throw new RangeError("This port was written under a declaration whose required fields, choices or people kinds differ from this one's, not only the fields F keeps: build the port again from the app's log.");
  const writes: Write[] = [];
  // The kinds whose fields in F change (every kind F keeps a field of, where F's format does): each field it kept or keeps now dropped whole with its counts, and those it keeps written again.
  const keptOf = (kind: string): readonly string[] => was.kept.find((one) => one[0] === kind)?.[1] ?? [];
  const same = (kind: string) => JSON.stringify([...keptOf(kind)].sort()) === JSON.stringify([...shape.indexed(kind)].sort());
  const touched = [...new Set([...was.kept.map(([kind]) => kind), ...(options.app.schema.kinds as readonly string[])])].filter((kind) => !current || !same(kind));
  for (const kind of touched) for (const field of new Set([...keptOf(kind), ...shape.indexed(kind)])) writes.push({ deleteRange: layout.F.ofField(kind, field) }, { deleteRange: layout.F.countsOfField(kind, field) }, { deleteRange: layout.F.asideOfField(kind, field) });
  const kinds = touched.filter((kind) => shape.indexed(kind).length > 0 && (options.app.schema.kinds as readonly string[]).includes(kind));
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
          if (!one.count) continue;
          const at = hexOf(one.count);
          const count = counts.get(at);
          if (count) count.n++;
          else counts.set(at, { key: one.count, n: 1 });
        }
      }
      after = page.cursor;
    } while (after);
    // And the records of the kind set aside, kept apart, from where K lists them.
    if (!aside) continue;
    for (let from = layout.K.asideOfKind(kind).from; ; ) {
      const listed = [...port.scan({ from, to: layout.K.asideOfKind(kind).to, limit: PAGE })];
      for (const [key] of listed) {
        const record = pending.record(decodeKey(key).at(-1) as string);
        if (!record) continue;
        records++;
        for (const one of fieldEntries(pending, record).values()) {
          writes.push({ put: one.key, value: new Uint8Array(0) });
          entries++;
        }
      }
      if (listed.length < PAGE) break;
      from = Uint8Array.from([...listed.at(-1)![0], 0]);
    }
  }
  for (const { key, n } of counts.values()) writes.push({ put: key, value: encodeNumber(n) });
  writes.push({ put: formatKey("F"), value: encodeNumber(target) }, { put: SHAPE_KEY, value: bytesOf(shape.said) });
  port.batch(writes, { head });
  return { rebuilt: true, records, entries };
}
