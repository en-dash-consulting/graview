/*
 * WHAT A STORE HOLDS BACK OF ITS LONG TEXT (`deferred.ts`): each field that
 * arrived as a preview, the preview it arrived as, and the seq from which a
 * whole value fetched for it is current. A field is held back while the
 * record holds that preview: an op that lands from the server with a whole
 * value takes it out (seen). A write made here waits for the whole text,
 * whatever it writes: what it was made from may have been the preview.
 */
import type { DeferredFields, FilledValues } from "./deferred.js";
import type { MutationCall } from "./mutations/types.js";

type Read = (id: string) => object | undefined;

interface Held {
  readonly preview: string;
  /** A whole value read at a seq before this one is stale for this field. */
  at: number;
}

export class HeldBackText {
  private readonly held = new Map<string, Map<string, Held>>();
  /** Every preview this store was ever sent, kept for its life: a preview read before the text arrived may be saved after it. */
  private readonly previews = new Set<string>();

  /** Whether anything was ever held back since the last `reset`. */
  get any(): boolean {
    return this.held.size > 0;
  }

  /** Whether this store was ever sent a preview: what it refuses holds for its life. */
  get ever(): boolean {
    return this.previews.size > 0;
  }

  /** Begins again on a snapshot: what it held back, current from `at`. */
  reset(deferred: DeferredFields | undefined, read: Read, at: number): void {
    this.held.clear();
    for (const [id, fields] of Object.entries(deferred ?? {})) {
      const node = read(id) as Record<string, unknown> | undefined;
      if (!node || !Array.isArray(fields)) continue;
      for (const field of fields) {
        const preview = node[field];
        // Only what was cut: a field a host named that ends otherwise was sent whole.
        if (typeof preview !== "string" || !preview.endsWith("…")) continue;
        let byField = this.held.get(id);
        if (!byField) this.held.set(id, (byField = new Map()));
        byField.set(field, { preview, at });
        this.previews.add(preview.slice(0, -1));
      }
    }
  }

  holds(read: Read, id: string, field: string): boolean {
    const held = this.held.get(id)?.get(field);
    return held !== undefined && (read(id) as Record<string, unknown> | undefined)?.[field] === held.preview;
  }

  /** The fields of one record still held back. */
  fieldsOf(read: Read, id: string): string[] {
    const byField = this.held.get(id);
    if (!byField) return [];
    const node = read(id) as Record<string, unknown> | undefined;
    if (!node) return [];
    return [...byField].filter(([field, held]) => node[field] === held.preview).map(([field]) => field);
  }

  /** Every record with a field still held back. */
  ids(read: Read): string[] {
    const out: string[] = [];
    for (const id of this.held.keys()) if (this.fieldsOf(read, id).length > 0) out.push(id);
    return out;
  }

  /** A change to the whole text arrived as a splice the preview cannot take: what is fetched must be read after it. */
  spliced(id: string, field: string, at: number): void {
    const held = this.held.get(id)?.get(field);
    if (held) held.at = Math.max(held.at, at);
  }

  /**
   * The whole values that may go in, as patches of the preview: only for a
   * field still held back, and only when read at `seq` or after the field
   * was last known to change. Each taken is no longer held back.
   */
  fill(read: Read, values: FilledValues, seq: number | undefined): { id: string; field: string; preview: string; value: unknown }[] {
    const out: { id: string; field: string; preview: string; value: unknown }[] = [];
    for (const [id, fields] of Object.entries(values ?? {})) {
      if (!fields || typeof fields !== "object") continue;
      for (const [field, value] of Object.entries(fields)) {
        const held = this.held.get(id)?.get(field);
        if (!held || !this.holds(read, id, field) || (seq !== undefined && seq < held.at) || value === undefined) continue;
        out.push({ id, field, preview: held.preview, value });
      }
    }
    for (const { id, field, preview, value } of out) {
      // A whole text that itself carries its preview's end and "…" (a word cut through, a "…" at the cut) cannot be told from it: that preview is no longer refused by its words.
      if (typeof value === "string" && carries(value, [preview.slice(0, -1)])) this.previews.delete(preview.slice(0, -1));
      const byField = this.held.get(id)!;
      byField.delete(field);
      if (byField.size === 0) this.held.delete(id);
    }
    return out;
  }

  /**
   * Why a call may not land here, or nothing: it carries a preview this
   * store holds back as though it were the value (an edit form saved before
   * its text arrived), or it types into a field still held back.
   */
  refusal(read: Read, calls: readonly MutationCall[], typing: string): string | undefined {
    if (this.previews.size === 0) return undefined;
    const previews = [...this.previews];
    for (const call of calls) {
      const args = (call?.args ?? {}) as Record<string, unknown>;
      if (call?.name === typing && typeof args.node === "string" && typeof args.field === "string" && this.holds(read, args.node, args.field)) return WAIT;
      if (carries(args, previews)) return WAIT;
    }
    return undefined;
  }
}

/** How much of a preview's end, before its "…", says a value was made from it. */
const TAIL = 40;

export const WAIT = "That text has not finished loading here yet. Try again in a moment.";

/**
 * A BACKSTOP, NOT THE GUARD: what draws an editor, a form, a view's field or
 * an ask never shows a preview to be edited (it waits for the whole text),
 * and this only catches a call that slipped through still carrying one.
 *
 * Whether a value carries one of the previews as text: the preview whole,
 * "…" and all, or its last words and the "…" it ends in, so a preview whose
 * start was edited is still known. The whole text never has its "…" there.
 */
function carries(value: unknown, previews: readonly string[], depth = 0): boolean {
  if (typeof value === "string") return value.includes("…") && previews.some((preview) => value.includes(`${preview.slice(-TAIL)}…`));
  if (depth > 6 || value === null || typeof value !== "object") return false;
  for (const one of Array.isArray(value) ? value : Object.values(value)) if (carries(one, previews, depth + 1)) return true;
  return false;
}
