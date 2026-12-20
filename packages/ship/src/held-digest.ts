/*
 * WHAT A PAGE HOLDS, AS ONE SHORT DIGEST (Graview HQ
 * feature:f-page-keeps-its-copy, feature:f-reconnect-sends-missed-ops).
 *
 * A page's cursor says which ops it was sent, not what it holds: a record
 * can leave its seat's sight with no op it is served, and a page that polled
 * past that moment, or lost the whole state its socket was about to send,
 * still holds it. So a page that asks for only the ops since says what it
 * holds too — its records, every field's whole value and the links between
 * them, hashed — and the server sends ops only when that is exactly what it
 * served the seat at that cursor. A long text the page still holds back is
 * held as its first words: the page names those fields (`back`), and the
 * server reads just those as their first words (`textPreview`), every other
 * value whole. A page that names a field it holds whole, or misses one,
 * only makes the two differ, and is sent the whole state. When each record
 * was made and touched is left out: each side stamps it alike. Both sides
 * compute it here, so they agree.
 */
import { isTouchedField, sha256Hex, textPreview } from "@graview/core";
import type { GraphSnapshot } from "./snapshot.js";

/**
 * The digest of what a snapshot holds: its records, each field's whole value
 * and the links between records it holds. `cut(id, field)` names the fields
 * read as their first words (`textPreview`): on the server, the ones the page
 * said it holds back. A page holds those as their first words already, and
 * says so with `firstWords` as they stand. 16 hex characters.
 */
export function heldDigestOf(snapshot: GraphSnapshot, leaveOut: (kind: string) => boolean = () => false, cut: (id: string, field: string) => boolean = () => false, firstWords: (text: string) => string = textPreview): string {
  const ids = new Set<string>();
  const records: string[] = [];
  for (const node of snapshot.nodes) {
    if (leaveOut(node.kind)) continue;
    ids.add(node.id);
    const fields = Object.keys(node)
      .filter((field) => !isTouchedField(field) && (node as Record<string, unknown>)[field] !== undefined)
      .sort()
      .map((field) => {
        const value = (node as Record<string, unknown>)[field];
        const said = cut(node.id, field) ? (typeof value === "string" ? `\u0004${firstWords(value)}` : "\u0005") : value;
        return `${field}\u0001${canonical(said)}`;
      });
    records.push(`${node.id}\u0001${fields.join("\u0002")}`);
  }
  const links: string[] = [];
  for (const edge of snapshot.edges) if (ids.has(edge.from) && ids.has(edge.to)) links.push(canonical(edge));
  return sha256Hex(`${records.sort().join("\u0000")}\u0003${links.sort().join("\u0000")}`).slice(0, 16);
}

/** What a page holds back, as it says it: each record's id and the fields of it it holds as their first words. */
export type HeldBack = Readonly<Record<string, readonly string[]>>;

/** Whether `back` names this record's field. */
export function namesField(back: HeldBack | undefined): (id: string, field: string) => boolean {
  return (id, field) => back !== undefined && Object.hasOwn(back, id) && Array.isArray(back[id]) && back[id]!.includes(field);
}

/** A held-back set read from what a page sent, or undefined when it is not one. At most `most` fields. */
export function heldBackOf(value: unknown, most = 5000): HeldBack | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  let count = 0;
  for (const fields of Object.values(value)) {
    if (!Array.isArray(fields) || !fields.every((field) => typeof field === "string")) return undefined;
    count += fields.length;
  }
  return count <= most ? (value as HeldBack) : undefined;
}

/** JSON with every object's keys in order. */
function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value)
    .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
    .join(",")}}`;
}
