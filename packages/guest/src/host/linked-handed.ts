import { isHostRef, linkedKeyOf, linkedRefsOf, linkedRelations, linkedTargetOf, type AnySchema, type LinkedReader, type LinkedRecord, type LinkedRecordRef } from "@graview/core";
import type { GuestEdge, GuestLinked } from "../protocol.js";
import { fieldsListed, labelReads, listsFields, type ReadsFields } from "./reads-fields.js";

/*
 * THE RECORDS OF OTHER APPS A VIEW'S RECORDS LINK (HQ
 * feature:f-linked-records-in-views, feature:f-frame-views-get-linked-reader):
 * a script view's props and a frame view's host hand them alike. Its own
 * module, so the host's session (session.ts), which a worker guest's host
 * carries too, is handed it by the frame's host and carries none of it.
 */

/** A reader that has read nothing: what a view's values walk a link through when it was handed no reader for its own seat. */
export const NOT_READ: LinkedReader = () => ({ unread: true });

/** The most records of other apps one view is handed. */
const MOST_LINKED = 500;

/**
 * THE KIND A FAR RECORD'S FIELDS ARE LISTED UNDER in `reads.fields`: a
 * record the app's host keeps, by its kind here (`"app"`); another app's,
 * by its kind as a relation names it (`"@nick/org/person"`), never by a
 * kind of this app that shares its name.
 */
export const listedAs = (ref: Pick<LinkedRecordRef, "address" | "kind">): string => (isHostRef(ref) ? ref.kind : linkedTargetOf(ref));

/**
 * A FAR RECORD AS A VIEW THAT LISTS FIELDS READS IT (`reads.fields`,
 * under `listedAs`): of its fields, only those its kind lists — none where
 * it lists nothing for the kind, so the record is handed by its id alone.
 * A record the host keeps is named as the kind's own label names it, where
 * that label reads only fields listed (`labelReads`), else by its id;
 * another app's is named as its app names it only where the list says
 * `label`, its line only where it says `describe`, and by its id
 * otherwise. Whole where the view lists no fields at all.
 */
function asRead(schema: AnySchema, reads: ReadsFields | undefined, ref: LinkedRecordRef, record: LinkedRecord): Pick<LinkedRecord, "label" | "describe" | "fields"> {
  if (!listsFields(reads)) return record;
  const listed = fieldsListed(reads, listedAs(ref)) ?? new Set<string>();
  const fields = Object.fromEntries(Object.entries(record.fields ?? {}).filter(([field]) => listed.has(field)));
  if (!isHostRef(ref)) return { label: listed.has("label") ? record.label : ref.id, ...(listed.has("describe") && record.describe ? { describe: record.describe } : {}), fields };
  const definition = schema.tryDefinition(ref.kind as never) as { readonly label?: (node: never) => unknown } | undefined;
  const label = definition?.label;
  // Its own label, only where every field it reads is one listed: one that reads another, or cannot be told, would say what the view does not read.
  const labelRead = label ? labelReads(definition, ref.kind) : undefined;
  const labeled = label !== undefined && labelRead !== undefined && [...labelRead].every((field) => listed.has(field));
  let named: unknown = label ? undefined : listed.has("label") ? record.label : undefined;
  try {
    if (labeled) named = label({ ...fields, id: ref.id, kind: ref.kind } as never);
  } catch {
    named = undefined;
  }
  return { label: typeof named === "string" && named.trim() !== "" ? named : ref.id, ...(listed.has("describe") && record.describe ? { describe: record.describe } : {}), fields };
}

/**
 * THE FAR RECORDS A VIEW'S RECORDS LINK, BY THE RELATIONS TO OTHER APPS IT
 * READS: an edge from each record to each far record its link keeps, and
 * each far record as the viewer's reader says it — the record, as the view
 * reads it (`asRead`), or that it is denied or not read. Without a reader,
 * every one is not read.
 */
export function linkedHanded(schema: AnySchema, records: readonly unknown[], read: ReadonlySet<string>, reader: LinkedReader | undefined, reads?: ReadsFields): { readonly edges: readonly GuestEdge[]; readonly linked: Readonly<Record<string, GuestLinked>> } {
  const edges: GuestEdge[] = [];
  const linked: Record<string, GuestLinked> = {};
  if (read.size === 0) return { edges, linked };
  let count = 0;
  for (const one of records) {
    const record = one as { readonly id: string; readonly kind: string } & Record<string, unknown>;
    for (const [name, relation] of linkedRelations(schema.tryDefinition(record.kind as never))) {
      if (!read.has(name)) continue;
      for (const ref of linkedRefsOf(Object.hasOwn(record, name) ? record[name] : undefined, relation)) {
        const key = linkedKeyOf(ref);
        if (!Object.hasOwn(linked, key)) {
          if (count >= MOST_LINKED) continue;
          count++;
          const answer = reader ? reader(ref) : ({ unread: true } as const);
          const handed = "record" in answer ? asRead(schema, reads, ref, answer.record) : undefined;
          linked[key] =
            "record" in answer
              ? {
                  address: ref.address,
                  kind: ref.kind,
                  id: ref.id,
                  label: handed!.label,
                  ...(handed!.describe ? { describe: handed!.describe } : {}),
                  fields: handed!.fields,
                  ...(answer.record.app ? { app: answer.record.app } : {}),
                  ...(answer.record.href ? { href: answer.record.href } : {}),
                }
              : "denied" in answer
                ? { ...ref, denied: true }
                : { ...ref, unread: true };
        }
        edges.push({ kind: name, from: record.id, to: key });
      }
    }
  }
  return { edges, linked };
}
