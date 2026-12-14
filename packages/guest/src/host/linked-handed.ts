import { linkedKeyOf, linkedRefsOf, linkedRelations, type AnySchema, type LinkedReader } from "@graview/core";
import type { GuestEdge, GuestLinked } from "../protocol.js";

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
 * THE FAR RECORDS A VIEW'S RECORDS LINK, BY THE RELATIONS TO OTHER APPS IT
 * READS: an edge from each record to each far record its link keeps, and
 * each far record as the viewer's reader says it — the record, or that it
 * is denied or not read. Without a reader, every one is not read.
 */
export function linkedHanded(schema: AnySchema, records: readonly unknown[], read: ReadonlySet<string>, reader: LinkedReader | undefined): { readonly edges: readonly GuestEdge[]; readonly linked: Readonly<Record<string, GuestLinked>> } {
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
          linked[key] =
            "record" in answer
              ? {
                  address: ref.address,
                  kind: ref.kind,
                  id: ref.id,
                  label: answer.record.label,
                  ...(answer.record.describe ? { describe: answer.record.describe } : {}),
                  fields: answer.record.fields,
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
