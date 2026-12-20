/*
 * WHAT A PAGE HOLDS, AS ONE SHORT DIGEST (Graview HQ
 * feature:f-page-keeps-its-copy, feature:f-reconnect-sends-missed-ops).
 *
 * A page's cursor says which ops it was sent, not what it holds: a record
 * can leave its seat's sight with no op it is served, and a page that polled
 * past that moment, or lost the whole state its socket was about to send,
 * still holds it. So a page that asks for only the ops since says what it
 * holds too — the ids of its records, the names of their fields and the
 * links between them, never a value — and the server sends ops only when
 * that is exactly what it served the seat at that cursor. Values are left
 * out on purpose: a long text the page still holds back reads as a preview,
 * and when each record was made and touched is stamped on each side alike.
 * Both sides compute it here, so they agree.
 */
import { isTouchedField, sha256Hex } from "@graview/core";
import type { GraphSnapshot } from "./snapshot.js";

/** The digest of what a snapshot holds: its records' ids and field names, and the links between records it holds. 16 hex characters. */
export function heldDigestOf(snapshot: GraphSnapshot, leaveOut: (kind: string) => boolean = () => false): string {
  const ids = new Set<string>();
  const records: string[] = [];
  for (const node of snapshot.nodes) {
    if (leaveOut(node.kind)) continue;
    ids.add(node.id);
    const fields = Object.keys(node)
      .filter((field) => !isTouchedField(field) && (node as Record<string, unknown>)[field] !== undefined)
      .sort();
    records.push(`${node.id}\u0001${fields.join("\u0002")}`);
  }
  const links: string[] = [];
  for (const edge of snapshot.edges) if (ids.has(edge.from) && ids.has(edge.to)) links.push(`${edge.kind}\u0001${edge.from}\u0001${edge.to}`);
  return sha256Hex(`${records.sort().join("\u0000")}\u0003${links.sort().join("\u0000")}`).slice(0, 16);
}
