import { type AnySchema, type Graph, type Operation, type Primitive, type Principal, type Store, UNSET, applySplice, inverted, isTouchedField, readsPublished, readsSightClock, withInverse } from "@graview/core";
import type { GraphSnapshot } from "../snapshot.js";
import { DEFAULT_LIMITS, limitsHeldBy } from "@graview/core/limits";
import { sightKeyOf } from "@graview/core/seat";
import { seqAt } from "../cursor.js";
import { type HeldBack, heldBackOf, heldDigestOf, namesField } from "../held-digest.js";
import type { LiveServerMessage } from "../live.js";
import type { LiveProtocolOptions } from "./shape.js";
import type { Wire } from "./wire.js";

/*
 * CATCH-UP AND THE COPY A PAGE KEPT: what a page says it holds, the ops
 * written in the format its reader takes, and whether the ops since bring
 * a kept copy to what its seat is served now. Moved whole from
 * `../live-protocol.ts`; the closure's part is `copiesOf`, which
 * `liveProtocol` makes once.
 */

/**
 * WHAT A PAGE'S KEPT COPY IS OF, as it says it when it opens on it (Graview
 * HQ feature:f-page-keeps-its-copy): the seq of the last op it holds (read
 * from the cursor its server gave), the declaration version it was built on,
 * the key of what its seat was judged under (`sightKeyOf`, said with every
 * whole state and welcome), and the id of the op it ends with, when it says
 * it.
 */
export interface KeptCopy {
  readonly since: number;
  readonly doc?: number;
  readonly sight?: string;
  readonly last?: string;
  /** What the copy holds (`heldDigestOf`): it must be exactly what the seat was served at `since`. */
  readonly held?: string;
  /** The long texts the copy holds only the first words of, by record id. */
  readonly back?: HeldBack;
}

/**
 * WHY A KEPT COPY WAS DROPPED, said beside the whole state served in its
 * place: `horizon` (the ops after it are no longer kept, or it is of another
 * log), `doc` (another declaration version: a migration rewrites records),
 * `sight` (the seat is judged under something else now, or a record left or
 * entered its sight with no op it is served), `published` (the seat is
 * served what was published, which a publish moves).
 */
export type CopyDropped = "horizon" | "doc" | "sight" | "published";

/** The most ops since a copy's cursor it is weighed across, by default: past it, the whole state is sent without weighing (Graview HQ feature:f-page-keeps-its-copy). A host's tier says its own (`AppLimits.copyReach`). */
export const COPY_REACH = DEFAULT_LIMITS.copyReach;

/** The kept copy a request names (`?since=<cursor>&doc=<version>&sight=<key>&held=<digest>&back=<held back>&last=<op id>`), or undefined when it names none or names it badly. */
export function keptOf(url: URL | string): KeptCopy | undefined {
  const params = (typeof url === "string" ? new URL(url, "http://graview.invalid") : url).searchParams;
  const since = seqAt(params.get("since"));
  if (since === undefined) return undefined;
  const doc = Number(params.get("doc"));
  const sight = params.get("sight");
  const last = params.get("last");
  const held = params.get("held");
  const backSaid = params.get("back");
  let back: HeldBack | undefined;
  if (backSaid) {
    try {
      back = heldBackOf(JSON.parse(backSaid));
    } catch {
      back = undefined;
    }
    // Named badly: it holds nothing the server could check.
    if (!back) return { since, ...(Number.isInteger(doc) && doc > 0 ? { doc } : {}), ...(sight ? { sight: sight.slice(0, 64) } : {}) };
  }
  return { since, ...(Number.isInteger(doc) && doc > 0 ? { doc } : {}), ...(sight ? { sight: sight.slice(0, 64) } : {}), ...(last ? { last: last.slice(0, 128) } : {}), ...(held ? { held: held.slice(0, 64) } : {}), ...(back ? { back } : {}) };
}

/**
 * Whether two snapshots hold the same records, each with the same fields and
 * values, and the same links: what a page holds compared with what it is
 * served. When each record was made and touched is left out: a page's store
 * stamps those from the ops it folds, as the server's did, and a seat not
 * told them is told none on either side (`toldTouches`).
 */
export function sameSnapshot(a: GraphSnapshot, b: GraphSnapshot): boolean {
  if (a.nodes.length !== b.nodes.length || a.edges.length !== b.edges.length) return false;
  const nodes = (snapshot: GraphSnapshot): string[] => snapshot.nodes.map((node) => canonical(Object.fromEntries(Object.entries(node).filter(([field]) => !isTouchedField(field))))).sort();
  const edges = (snapshot: GraphSnapshot): string[] => snapshot.edges.map((edge) => canonical(edge)).sort();
  const same = (x: readonly string[], y: readonly string[]) => x.every((one, at) => one === y[at]);
  return same(nodes(a), nodes(b)) && same(edges(a), edges(b));
}

/** JSON with every object's keys in order: two values written alike whatever order their fields were set in. */
export function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value)
    .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
    .join(",")}}`;
}

/**
 * THE OPS AS A READER OF THIS FORMAT READS THEM. Format 2 (0.1.43) keeps no
 * inverse, and a reader that says it reads format 2 is sent ops as they
 * are kept. A reader that says nothing predates it and reads each op's
 * inverse off the op, so it is sent the inverse written out — the bytes
 * format 1 cost, and nothing it would misread.
 */
export function opsFor(opFormat: number | undefined, ops: readonly Operation[], store?: Store<AnySchema>): readonly Operation[] {
  const read = store && (opFormat ?? 1) < 3 ? wholeSplices(store, ops) : ops;
  return opFormat !== undefined && opFormat >= 2 ? read : read.map(withInverse);
}

/**
 * A SPLICE AS A READER BEFORE OP FORMAT 3 READS IT (Roadmap f-collab-text,
 * phase 3): a `patch-node` of the field's whole text before and after it,
 * as every op before typing together wrote one. A reader that did not say
 * it reads format 3 has never met a `splice-text` and would refuse it; it
 * is sent the same change whole and its copy folds to the same text. The
 * text each splice stood on is read by walking back from the field's value
 * now over the log's ops since — at a broadcast that is the op just
 * landed, in a catch-up as far as the oldest op asked about. An op that is
 * not in the store's log at its seq is sent as it is.
 */
export function wholeSplices(store: Store<AnySchema>, ops: readonly Operation[]): readonly Operation[] {
  const spliced = ops.filter((op) => op.primitives.some((one) => one.op === "splice-text"));
  if (spliced.length === 0) return ops;
  const key = (id: string, field: string) => `${id}\u0000${field}`;
  const texts = new Map<string, unknown>();
  for (const op of spliced) for (const one of op.primitives) if (one.op === "splice-text") texts.set(key(one.id, one.field), (store.graph.getNode(one.id) as Record<string, unknown> | undefined)?.[one.field]);
  const wanted = new Set(spliced.map((op) => op.seq));
  const first = Math.max(store.log.horizon, Math.min(...wanted));
  const log = store.log.all();
  /** Each wanted op's splices, by field, in order: the text before and after each. */
  const whole = new Map<number, Map<string, { before: unknown; after: unknown }[]>>();
  for (let seq = store.log.length - 1; seq >= first; seq--) {
    const op = log[seq - store.log.horizon]!;
    for (let at = op.primitives.length - 1; at >= 0; at--) {
      const one = op.primitives[at]!;
      if (one.op === "splice-text") {
        const field = key(one.id, one.field);
        if (!texts.has(field)) continue;
        const after = texts.get(field);
        let before: unknown;
        try {
          before = typeof after === "string" ? applySplice(after, { at: one.at, removed: one.inserted, inserted: one.removed }) : undefined;
        } catch {
          before = undefined;
        }
        texts.set(field, before);
        if (!wanted.has(seq)) continue;
        let byField = whole.get(seq);
        if (!byField) whole.set(seq, (byField = new Map()));
        byField.set(field, [{ before, after }, ...(byField.get(field) ?? [])]);
      } else if (one.op === "patch-node") {
        for (const field of Object.keys(one.after)) if (texts.has(key(one.id, field))) texts.set(key(one.id, field), one.before[field]);
      } else if (one.op === "add-node" || one.op === "remove-node") {
        for (const [field] of texts) if (field.startsWith(`${one.node.id}\u0000`)) texts.set(field, one.op === "add-node" ? undefined : (one.node as Record<string, unknown>)[field.slice(one.node.id.length + 1)]);
      }
    }
  }
  return ops.map((op) => {
    const byField = whole.get(op.seq);
    if (!byField || log[op.seq - store.log.horizon]?.id !== op.id) return op;
    const taken = new Map<string, number>();
    const primitives = op.primitives.map((one): Primitive => {
      if (one.op !== "splice-text") return one;
      const field = key(one.id, one.field);
      const at = taken.get(field) ?? 0;
      taken.set(field, at + 1);
      const said = byField.get(field)?.[at];
      if (!said || typeof said.after !== "string") return one;
      return { op: "patch-node", id: one.id, before: { [one.field]: typeof said.before === "string" ? said.before : UNSET }, after: { [one.field]: said.after } };
    });
    return { ...op, primitives };
  });
}

/** The op format a request says it reads: `?opFormat=<n>` on its URL; nothing when it says none. */
export function opFormatOf(url: URL | string): number | undefined {
  const said = Number((typeof url === "string" ? new URL(url, "http://graview.invalid") : url).searchParams.get("opFormat"));
  return Number.isInteger(said) && said > 0 ? said : undefined;
}

/** A live message as a socket of this op format reads it: its ops, and a welcome's log, bare or with their inverses, and its splices whole before format 3. */
export function readableBy(opFormat: number | undefined, message: LiveServerMessage, store?: Store<AnySchema>): LiveServerMessage {
  if (opFormat !== undefined && opFormat >= 3) return message;
  if (message.t === "welcome") {
    const state = message.state ? { state: { ...message.state, log: opsFor(opFormat, message.state.log, store) } } : {};
    return { ...message, ops: opsFor(opFormat, message.ops, store), ...state } as LiveServerMessage;
  }
  if (message.t === "ops" || message.t === "ack") return { ...message, ops: opsFor(opFormat, message.ops, store) } as LiveServerMessage;
  return message;
}

/** `liveProtocol`'s judge of a kept copy, over its store and wire: what it keeps of each copy weighed lives as long as the protocol. */
export function copiesOf<S extends AnySchema>({ options, store, wire }: { readonly options: LiveProtocolOptions<S>; readonly store: Store<S>; readonly wire: Wire<S> }) {
  /*
   * WHETHER THE OPS SINCE BRING A COPY TO WHAT THE SEAT IS SERVED NOW. A
   * page's cursor says which ops it was sent, not what it holds: a record
   * leaves a seat's sight by an op on a record it follows, by an op on itself
   * it is no longer served, or by the clock, and no op served takes it off
   * the page — a page that polled past that moment, or lost the whole state
   * its socket was about to send, still holds it. So the page says what it
   * holds (`held`, `heldDigestOf`), and it is weighed from the present,
   * never by folding the app's past: the ops it would be sent are taken
   * back off what the seat is served now, which is the one copy those ops
   * bring to it. The page holds exactly that copy, or it is sent the whole
   * state; and the ops folded back on it must give what the seat is served
   * now again, record by record, field by field and link by link. So
   * checking a copy costs about a whole open, whatever it says. More ops
   * since than `COPY_REACH`, the whole state, unweighed. Where the clock
   * moves sight, the whole state. Asked only once the key of what the seat
   * is judged under matched; an answer is kept while the log stands still.
   */
  /** The kinds the app keeps in its host: their records are sent again whole on every hello, and are no part of what a page holds. */
  const hostKept = (kind: string): boolean => (store.schema.definitions as readonly { readonly kind: string; readonly host?: string }[]).some((definition) => definition.kind === kind && definition.host !== undefined);
  /** What a copy at each cursor must be, per seat key, while the log stands still: the copy the ops since bring to now, its digest by what the page holds back, and — once one matched — whether those ops do bring it there. */
  const copiesWeighed = { at: "", weighed: new Map<string, { readonly before: GraphSnapshot; readonly ops: readonly Operation[]; brings?: boolean; readonly digests: Map<string, string> }>() };
  const copyHolds = (seat: Principal, since: number, held: string | undefined, back: HeldBack | undefined): boolean => {
    if (held === undefined) return false;
    if (wire.sighted(seat) && readsSightClock(store.policy)) return false;
    if (store.log.length - 1 - since > limitsHeldBy(store).copyReach) return false;
    // The log as it stands: its length and the op it ends with, so a log restored to the same length is weighed again.
    const standing = `${store.log.length}\u0000${store.log.length > store.log.horizon ? (store.log.opsFrom(store.log.length - 1)[0]?.id ?? "") : ""}`;
    if (copiesWeighed.at !== standing) {
      copiesWeighed.at = standing;
      copiesWeighed.weighed.clear();
    }
    try {
      const key = `${sightKeyOf(store, seat)}\u0000${since}`;
      const Graphs = store.graph.constructor as typeof Graph;
      let one = copiesWeighed.weighed.get(key);
      if (!one) {
        const ops = wire.since(seat, since);
        const graph = Graphs.from(store.schema, wire.seenFor(seat).snapshot() as never, { validate: false });
        for (const op of [...ops].reverse()) graph.applyPrimitives(inverted(op.primitives), { restoring: true } as never);
        one = { before: graph.snapshot() as GraphSnapshot, ops, digests: new Map() };
        if (copiesWeighed.weighed.size >= 16) copiesWeighed.weighed.clear();
        copiesWeighed.weighed.set(key, one);
      }
      const backKey = back === undefined ? "" : JSON.stringify(back);
      let digest = one.digests.get(backKey);
      if (digest === undefined) {
        digest = heldDigestOf(one.before, hostKept, namesField(back));
        if (one.digests.size >= 8) one.digests.clear();
        one.digests.set(backKey, digest);
      }
      if (digest !== held) return false;
      if (one.brings === undefined) {
        const again = Graphs.from(store.schema, one.before as never, { validate: false });
        for (const op of one.ops) again.applyPrimitives(op.primitives);
        one.brings = sameSnapshot(again.snapshot() as GraphSnapshot, wire.seenFor(seat).snapshot() as GraphSnapshot);
      }
      return one.brings;
    } catch {
      return false;
    }
  };
  /*
   * A COPY A PAGE KEPT, JUDGED BEFORE IT IS CAUGHT UP (Graview HQ
   * feature:f-page-keeps-its-copy, feature:f-reconnect-sends-missed-ops).
   * A page that held what its seat was served through `since` is sent only
   * the ops after it when, and only when, those ops bring it to exactly
   * what the seat is served now. Otherwise it is sent the whole state, and
   * told why (`CopyDropped`), so it drops what it held: a delta never shows
   * a seat anything the whole state would not.
   */
  const copyDropped = (seat: Principal, kept: KeptCopy): CopyDropped | undefined => {
    // A migration rewrites records with no op the seat is served: a copy is of one declaration only.
    if (kept.doc !== (options.version ?? 1)) return "doc";
    // A reader of an app that publishes is served what was published, which a publish moves without an op it is served.
    if (store.publishing?.mode === "on-publish" && (readsPublished(store.publishing, seat) || wire.servedSeq(seat) !== store.log.length)) return "published";
    const since = kept.since;
    if (!Number.isInteger(since) || since + 1 < store.log.horizon || since > store.log.length - 1) return "horizon";
    // The op the copy ends with is the one this log holds there, or the copy is of another log (one restored, or begun again).
    if (kept.last !== undefined && since >= store.log.horizon && store.log.opsFrom(since)[0]?.id !== kept.last) return "horizon";
    if (kept.sight !== sightKeyOf(store, seat)) return "sight";
    return copyHolds(seat, since, kept.held, kept.back) ? undefined : "sight";
  };
  return { copyHolds, copyDropped };
}
