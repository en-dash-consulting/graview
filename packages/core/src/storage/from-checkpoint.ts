import { SNAPSHOT_ORDER_AT } from "./history-kept.js";
import type { AnyGraphNode } from "../graph/types.js";
import type { Epoch } from "../ops/log.js";
import type { KeptDecline } from "../ops/tidying.js";
import type { AnySchema } from "../schema/schema.js";
import { encodeKey, encodeNumber, EVERY_KEY, type Key } from "./key.js";
import { formatKey, HEAD_KEY, type StoragePort } from "./port.js";
import { boundBeforeKey, formatWrites, json, MODULES_KEY, parsed, Pending, writeCheckpointGone, writeCheckpointLink, writeCheckpointRecord, type KeptShape } from "./kept.js";
import { LOG_START_KEY, type LogStart } from "./log-horizon.js";
import { keepDecline } from "./declines-kept.js";

/*
 * A PORT FILLED FROM A CHECKPOINT AND THE OPS AFTER IT (Graview HQ
 * feature:f-port-opens-from-checkpoint). An app whose memory store was
 * compacted holds a checkpoint (`Epoch`: its graph, who made each record,
 * what each record taken out was, who wrote each field naming a record,
 * whom each seat was bound to, what people declined) and the tail of ops
 * after it; the ops before it are in the host's archive, and may have been
 * written under an older declaration, so they cannot be replayed. The port
 * is written from the checkpoint as a port that had replayed the log to it
 * and trimmed it there keeps it — every record, link and index entry, each
 * count, who made what, whom each seat is bound to, the modules on — its log
 * beginning at the checkpoint's seq; then the tail is committed as any ops
 * are (`commitOps`).
 *
 * In steps, each one `batch` of about `step` rows held to the head (0 until
 * the last), and where the fill is kept in the port's meta, so a call
 * stopped by its budget or by a failure goes on from there.
 */

/** What `PortStore.fillFromCheckpoint` is asked. */
export interface CheckpointFillAsk {
  /** The checkpoint the port is filled from: what `store.checkpoint()` made, as the host kept it. Handed again, the same, to each call. */
  readonly checkpoint: Epoch;
  /**
   * Fill from a checkpoint that does not keep everything a checkpoint keeps
   * (one written before it did, or handed over partly). Without it such a
   * checkpoint is refused, naming what it lacks. With it, the port knows
   * what a memory store opened on that checkpoint knows, and no more: a
   * string naming a record of a kind the app declares, and no record it
   * knows, is judged as a record of that kind taken out (as core's store
   * does, FR-199), and the fill says what is not carried (`gaps`, `said`).
   */
  readonly incomplete?: true;
  /** About the most rows one step writes, each step its own batch: a record or a link is never split across two. Default 1,000. */
  readonly step?: number;
  /** The most steps one call takes. Default 20; where the clock stands still in synchronous code (a Worker's), this bounds a call. */
  readonly steps?: number;
  /** The wall time, in milliseconds, after which this call starts no further step. Default 1,000. */
  readonly budgetMs?: number;
}

/** What a checkpoint keeps, by name, that a fill reads. */
export type CheckpointPart = "creators" | "removed" | "writers" | "bound" | "declines" | "far" | "published";

/** What a fill came to. */
export interface CheckpointFilled {
  /** Whether the port is filled: its head at the checkpoint's seq, ready for the tail (`commitOps`). */
  readonly done: boolean;
  /** The seq the port's log begins at once filled: the checkpoint's. */
  readonly horizon: number;
  /** The rows this call wrote. */
  readonly written: number;
  /** What the checkpoint did not keep, which the port does not know either (with `incomplete`). */
  readonly gaps: readonly CheckpointPart[];
  /** Said once, by the call that finished the fill, where there are gaps: what the port does not carry, in words. */
  readonly said?: string;
}

/** The parts a checkpoint keeps, each absent only where there was nothing to keep, once `whole` says so. */
export const CHECKPOINT_PARTS: readonly CheckpointPart[] = ["creators", "removed", "writers", "bound", "declines", "far", "published"];

/** Where a fill under way is kept: the checkpoint it fills from, the stage and how far into it. */
export const FILLING_KEY: Key = encodeKey(["meta", "filling"]);

/** What a port filled from a checkpoint keeps of it: its seq, and what it did not keep. */
export const CHECKPOINT_KEY: Key = encodeKey(["meta", "checkpoint"]);




/** What a port filled from a checkpoint keeps of it. */
export interface KeptCheckpoint {
  readonly seq: number;
  readonly gaps?: readonly CheckpointPart[];
}

const STAGES = ["removed", "nodes", "links", "bound", "declines", "finish"] as const;
type Stage = (typeof STAGES)[number];

interface Filling {
  /** The checkpoint, as `fingerprint` says it. */
  readonly f: string;
  readonly stage: Stage;
  /** How far into the stage. */
  readonly at: number;
}

/** The parts a port does not carry yet, whatever a checkpoint keeps of them: the changes from other apps, and what readers were served. */
export const NOT_CARRIED: readonly CheckpointPart[] = ["far", "published"];

/** What a checkpoint keeps of a part a port does not carry: anything at all. */
const keepsAny = (checkpoint: Epoch, part: CheckpointPart): boolean => {
  const value = checkpoint[part];
  return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && Object.keys(value).length > 0;
};

/** What a checkpoint does not keep (none once it says it is whole). */
export function missingOf(checkpoint: Epoch): CheckpointPart[] {
  if (checkpoint.whole === true) return [];
  return CHECKPOINT_PARTS.filter((part) => checkpoint[part] === undefined);
}

/**
 * What a port filled from a checkpoint would not know: each part the
 * checkpoint does not keep (`missingOf`), and each part it keeps something
 * of that a port does not carry (`NOT_CARRIED`), in `CHECKPOINT_PARTS`'s order.
 */
export function gapsOf(checkpoint: Epoch): CheckpointPart[] {
  const missing = new Set(missingOf(checkpoint));
  return CHECKPOINT_PARTS.filter((part) => missing.has(part) || (NOT_CARRIED.includes(part) && keepsAny(checkpoint, part)));
}

/** What a gap means for the port, in words. */
const GAP_WORDS: Record<CheckpointPart, string> = {
  creators: "who made each record, so a sight of a seat's own records shows none made before it",
  removed: "what each record taken out before it was, so a string naming a record the port does not know is judged as a record of the kind it begins with, taken out",
  writers: "who wrote each field naming a record, so such a field is served cleared to whoever wrote it",
  bound: "whom each seat was bound to before it, beyond the bindings its records hold",
  declines: "what people declined before it, so the app's own actor and agents are not held to those declines",
  far: "the changes from other apps before it",
  published: "what readers were served before it",
};

/** The gaps a port filled from a checkpoint says, in words. */
export function gapWords(seq: number, gaps: readonly CheckpointPart[]): string {
  return `This port was filled from a checkpoint at op ${seq} and does not know ${gaps.map((gap) => GAP_WORDS[gap]).join("; ")}.`;
}

/** A digest of the whole checkpoint, so one that differs in anything handed mid-fill is refused: two 32-bit FNV-1a runs over its JSON, with different seeds. */
function fingerprint(checkpoint: Epoch): string {
  // Each object's keys in order, so a checkpoint a host kept where keys are reordered (a JSON column) is the same one.
  const text = JSON.stringify(checkpoint, (_, value) => (value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, (value as Record<string, unknown>)[key]])) : value));
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ text.length;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ code, 0x5bd1e995) >>> 0;
  }
  return `${checkpoint.seq}:${text.length}:${a.toString(16)}:${b.toString(16)}`;
}

/** Why a checkpoint does not open under this declaration, in words, or undefined. */
export function checkpointRefusal(schema: AnySchema, checkpoint: Epoch, incomplete: boolean): string | undefined {
  if (!Number.isSafeInteger(checkpoint.seq) || checkpoint.seq < 0) return `A checkpoint's seq is a whole number, 0 or more; this one says ${JSON.stringify(checkpoint.seq)}.`;
  const missing = missingOf(checkpoint);
  if (missing.length > 0 && !incomplete) return `This checkpoint does not keep ${missing.join(", ")}, which a port filled from it would need; nothing was written. Make a checkpoint with this version of Graview (\`store.checkpoint()\`), or fill with \`incomplete: true\` to have the port know only what the checkpoint keeps.`;
  const uncarried = gapsOf(checkpoint).filter((part) => !missing.includes(part));
  if (uncarried.length > 0 && !incomplete) return `This checkpoint keeps ${uncarried.join(", ")}, which a port does not carry yet; nothing was written. Fill with \`incomplete: true\` to have the port know all the rest.`;
  const unknown = new Set<string>();
  for (const node of checkpoint.base.nodes) if (!schema.tryDefinition(node.kind)) unknown.add(node.kind);
  if (unknown.size > 0) return `This checkpoint holds records of ${[...unknown].map((kind) => `“${kind}”`).join(", ")}, which this app does not declare: it was made under another declaration. Migrate it first; nothing was written.`;
  const relations = new Set(schema.definitions.flatMap((definition) => Object.keys((definition as { readonly edges?: Record<string, unknown> }).edges ?? {})));
  const unlinked = new Set(checkpoint.base.edges.map((edge) => edge.kind).filter((kind) => !relations.has(kind)));
  if (unlinked.size > 0) return `This checkpoint holds links of ${[...unlinked].map((kind) => `“${kind}”`).join(", ")}, which no kind of this app declares: it was made under another declaration. Migrate it first; nothing was written.`;
  return undefined;
}

/** The strings a record holds that name a record of a kind the app declares (`kind:…`) and that the checkpoint does not hold: what a port filled without `removed` judges as records taken out. */
function unplacedIn(schema: AnySchema, node: AnyGraphNode, held: ReadonlySet<string>, out: Map<string, string>): void {
  const walk = (value: unknown): void => {
    if (typeof value === "string") {
      const colon = value.indexOf(":");
      if (colon <= 0 || held.has(value) || out.has(value)) return;
      const kind = value.slice(0, colon);
      if (schema.tryDefinition(kind)) out.set(value, kind);
    } else if (Array.isArray(value)) for (const one of value) walk(one);
    else if (value !== null && typeof value === "object")
      for (const key in value) {
        if (!Object.hasOwn(value, key)) continue;
        walk(key);
        walk((value as Record<string, unknown>)[key]);
      }
  };
  for (const field in node) if (Object.hasOwn(node, field) && field !== "id" && field !== "kind") walk((node as Record<string, unknown>)[field]);
}

export function fillingOf(port: Pick<StoragePort, "get">): Filling | undefined {
  const kept = port.get([FILLING_KEY])[0];
  return kept === undefined ? undefined : parsed<Filling>(kept);
}

export function keptCheckpointOf(port: Pick<StoragePort, "get">): KeptCheckpoint | undefined {
  const kept = port.get([CHECKPOINT_KEY])[0];
  return kept === undefined ? undefined : parsed<KeptCheckpoint>(kept);
}

/**
 * WHERE A FILL BEGINS: refused, before anything is written, on a port that
 * holds anything but this fill, or a checkpoint that does not open under
 * the declaration; else the formats, the declaration's shape and where the
 * fill stands, in one batch, on a fresh port.
 */
export function beginFill(port: StoragePort, schema: AnySchema, shape: KeptShape, checkpoint: Epoch, incomplete: boolean): Filling {
  const said = fingerprint(checkpoint);
  const filling = fillingOf(port);
  if (filling) {
    if (filling.f !== said) throw new RangeError("This port is being filled from another checkpoint: hand the same checkpoint to each call until it is filled.");
    return filling;
  }
  const first = [...port.scan({ ...EVERY_KEY, limit: 1 })];
  if (first.length > 0) throw new RangeError(port.get([CHECKPOINT_KEY])[0] !== undefined ? "This port is filled from a checkpoint already: commit the ops after it (`commitOps`)." : "This port holds an app already: a port is filled from a checkpoint only while it is empty.");
  const refused = checkpointRefusal(schema, checkpoint, incomplete);
  if (refused) throw new RangeError(refused);
  const pending = new Pending(port, shape);
  formatWrites(pending, shape.said);
  // The fingerprint's order is whole once the fill is: until then a fingerprint is refused.
  pending.delete(SNAPSHOT_ORDER_AT);
  // The log begins past 0, as a trimmed port's does, and every op written from here pins what S names: S in format 2.
  pending.put(formatKey("S"), encodeNumber(2));
  const begun: Filling = { f: said, stage: "removed", at: 0 };
  pending.put(FILLING_KEY, json(begun));
  port.batch(pending.writes(), { head: 0 });
  return begun;
}

/**
 * ONE STEP OF THE FILL: from where the last stopped, as many of the stage's
 * items as about `step` rows hold (one at least, never split), in one batch
 * held to head 0, with where the fill stands now. The last step writes the
 * head, where the log begins and what the port keeps of the checkpoint, so
 * a port is served only once filled. Answers the rows written and where it stands.
 */
export function fillStep(port: StoragePort, schema: AnySchema, shape: KeptShape, checkpoint: Epoch, filling: Filling, step: number): { readonly filling?: Filling; readonly written: number } {
  const pending = new Pending(port, shape);
  const touchedAt = Math.max(checkpoint.seq - 1, 0);
  const gaps = gapsOf(checkpoint);
  let { stage, at } = filling;
  const next = (): void => {
    stage = STAGES[STAGES.indexOf(stage) + 1]!;
    at = 0;
  };
  const full = (): boolean => pending.size >= step;
  if (stage === "removed") {
    // What each record taken out was, before the records that may name it, so each is kept as naming it; without `removed`, every string that names a record of a declared kind the checkpoint does not hold, as core's store judges it.
    if (checkpoint.removed !== undefined) {
      const removed = Object.entries(checkpoint.removed);
      while (at < removed.length && !full()) {
        const [id, kind] = removed[at++]!;
        writeCheckpointGone(pending, id, kind, checkpoint.creators?.[id]);
      }
      if (at >= removed.length) next();
    } else {
      const nodes = checkpoint.base.nodes as readonly AnyGraphNode[];
      const held = new Set(nodes.map((node) => node.id));
      while (at < nodes.length && !full()) {
        const found = new Map<string, string>();
        unplacedIn(schema, nodes[at++]!, held, found);
        for (const [id, kind] of found) writeCheckpointGone(pending, id, kind);
      }
      if (at >= nodes.length) next();
    }
  } else if (stage === "nodes") {
    const nodes = checkpoint.base.nodes as readonly AnyGraphNode[];
    while (at < nodes.length && !full()) {
      const node = nodes[at++]!;
      const maker = checkpoint.creators?.[node.id];
      const wrote = checkpoint.writers?.[node.id];
      writeCheckpointRecord(pending, node, { seq: touchedAt, ...(maker !== undefined ? { maker } : {}), ...(wrote ? { wrote } : {}) });
    }
    if (at >= nodes.length) next();
  } else if (stage === "links") {
    const edges = checkpoint.base.edges;
    while (at < edges.length && !full()) writeCheckpointLink(pending, edges[at++]!);
    if (at >= edges.length) next();
  } else if (stage === "bound") {
    // Each binding the graph no longer holds: one it holds is the people record's own (`$seat`), written with it.
    const held = new Set(checkpoint.base.nodes.flatMap((node) => (typeof (node as Record<string, unknown>)["$seat"] === "string" ? [(node as Record<string, unknown>)["$seat"] as string] : [])));
    const bound = Object.entries(checkpoint.bound ?? {});
    while (at < bound.length && !full()) {
      const [seat, id] = bound[at++]!;
      if (!held.has(seat)) pending.put(boundBeforeKey(seat), json(id));
    }
    if (at >= bound.length) next();
  } else if (stage === "declines") {
    const declines = Object.entries(checkpoint.declines ?? {}) as [string, KeptDecline][];
    while (at < declines.length && !full()) {
      const [meaning, decline] = declines[at++]!;
      keepDecline(pending, meaning, decline);
    }
    if (at >= declines.length) next();
  } else {
    // Where the log begins, as a trim at the checkpoint's seq leaves it, the modules on there, and the head: the port is served from here.
    const start: LogStart = { seq: checkpoint.seq, ...(checkpoint.at !== undefined ? { at: checkpoint.at } : {}) };
    if (checkpoint.seq > 0) pending.put(LOG_START_KEY, json(start));
    pending.put(MODULES_KEY, json(checkpoint.enabledModules ?? null));
    const kept: KeptCheckpoint = { seq: checkpoint.seq, ...(gaps.length > 0 ? { gaps } : {}) };
    pending.put(CHECKPOINT_KEY, json(kept));
    pending.delete(FILLING_KEY);
    if (checkpoint.seq > 0) pending.put(HEAD_KEY, encodeNumber(checkpoint.seq));
    pending.put(SNAPSHOT_ORDER_AT, encodeNumber(checkpoint.seq));
    const written = pending.size;
    port.batch(pending.writes(), { head: 0 });
    return { written };
  }
  const now: Filling = { f: filling.f, stage, at };
  pending.put(FILLING_KEY, json(now));
  const written = pending.size;
  port.batch(pending.writes(), { head: 0 });
  return { filling: now, written };
}
