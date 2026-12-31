import type { AnyGraphNode, GraphEdge } from "../graph/types.js";
import { canonicalLink, canonicalRecord } from "../integrity.js";
import { Sha256, type Sha256State } from "../sha256.js";
import { decodeKey, decodeNumber, encodeKey, encodeNumber, prefixRange, type Bytes, type Key, type KeyRange } from "./key.js";
import { SNAPSHOT_ORDER_AT, snapshotOrderKeys, snapshotOrderWholeAt, snapshotOrderWholeIn } from "./history-kept.js";
import { decodeRecord, parsed } from "./kept.js";
import { INDEX_FORMATS, layout } from "./layouts.js";
import { formatKey, keptHead, type StoragePort, type Write } from "./port.js";

/*
 * A PORT'S FINGERPRINT (Graview HQ feature:f-port-snapshot-hash): core's
 * `snapshotHash` of the graph a port holds, taken a page at a time, so a
 * host replaying an app from its backup into a scratch port, in whatever
 * steps, compares the two by one string, and the same graph hashes the
 * same whichever build of Graview wrote it and however it was filled.
 *
 * The hash is of the canonical form `snapshotHash` reads
 * (`{"edges":[…],"nodes":[…]}`, `integrity.ts`): every link by where it
 * stands, then every record by its id, each in JavaScript's order of the
 * text, the four stamps of when and by whom left out. The port keeps that
 * order as Z (`layout.Z`), written with every change from the first, so a
 * step reads a page of Z and the records it names, and feeds them to a
 * SHA-256 taken in parts whose state the cursor carries. A port written
 * before it kept Z builds it first, in steps (`stepSnapshotOrder`).
 *
 * The fingerprint reads every record and link whoever holds them: it is the
 * host's, for its own checks, and never a seat's to ask for.
 */

/** Where a fingerprint taken in steps stands: plain data a host keeps between them. */
export interface SnapshotHashCursor {
  /** The head it is taken at: a change after it and the hash starts again. */
  readonly asOf: number;
  /** The last Z key read, as hex; none before the first step. */
  readonly after?: string;
  /** Whether the records have begun (the links are done), and whether the array under way holds one already. */
  readonly nodes: boolean;
  readonly any: boolean;
  readonly sha: Sha256State;
}

/** One step of a fingerprint: where it stands, or the hash once every record and link was read. */
export type SnapshotHashStep =
  | { readonly done: false; readonly cursor: SnapshotHashCursor; readonly read: number }
  | { readonly done: true; readonly hash: string; readonly asOf: number; readonly read: number };

/** How many Z entries a step reads, unasked. */
const STEP_ENTRIES = 1024;

/* The key ranges a fingerprint and its order's build read a step of at a time: records, links (E) and the order itself (Z). */
const RECORD_KEYS: KeyRange = prefixRange(["records"]);
const LINK_KEYS: KeyRange = prefixRange(["E"]);
const ORDER_KEYS: KeyRange = prefixRange(["Z"]);

const fromHex = (hex: string): Key => Uint8Array.from((hex.match(/../g) ?? []).map((byte) => parseInt(byte, 16)));
const toHex = (key: Key): string => [...key].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** Whether the port keeps Z whole: written from its first change, or built since (`stepSnapshotOrder`). */
export function keepsSnapshotOrder(port: Pick<StoragePort, "get">): boolean {
  const head = keptHead(port);
  // Its format and every mark it is judged on, in one read. Whole only where every change since it was whole kept it: a change a build that keeps none wrote leaves it to be built again.
  const [format, ...marks] = port.get([formatKey("Z"), ...snapshotOrderKeys(head)]);
  return format !== undefined && decodeNumber(format) >= INDEX_FORMATS.Z && snapshotOrderWholeIn(head, marks);
}

/**
 * ONE STEP OF A PORT'S FINGERPRINT: about `entries` records and links read
 * from where `cursor` stopped (from the start, unasked), in key order.
 * Answers the cursor to hand the next step, or, once all are read, the
 * hash, which is `snapshotHash` of the graph the port holds at `asOf`.
 * Refused where the port keeps no Z yet, and where the head moved since the
 * cursor was made: a fingerprint is of one graph.
 */
export function snapshotHashStep(port: StoragePort, ask: { readonly cursor?: SnapshotHashCursor; readonly entries?: number } = {}): SnapshotHashStep {
  if (!keepsSnapshotOrder(port) && !holdsNothing(port)) throw new RangeError("This port was written before it kept the order a fingerprint reads the graph in: build it first (`stepSnapshotOrder`), a step at a time, then take the hash.");
  const head = keptHead(port);
  const given = ask.cursor;
  if (given !== undefined && given.asOf !== head) throw new RangeError(`The app changed since this fingerprint began, at seq ${given.asOf} (it is at ${head} now): begin it again.`);
  const sha = new Sha256(given?.sha);
  let nodes = given?.nodes ?? false;
  let any = given?.any ?? false;
  if (!given) sha.text('{"edges":[');
  const all = ORDER_KEYS;
  const range: KeyRange = given?.after !== undefined ? { from: Uint8Array.from([...fromHex(given.after), 0]), to: all.to } : all;
  const most = Math.max(1, Math.floor(ask.entries !== undefined && Number.isFinite(ask.entries) ? ask.entries : STEP_ENTRIES));
  const page = [...port.scan({ ...range, limit: most })];
  const ids = page.flatMap(([key]) => (decodeKey(key)[1] === 1 ? [idOf(key)] : []));
  const records = ids.length === 0 ? [] : port.get(ids.map((id) => layout.records.entry(id)));
  let record = 0;
  for (const [key, value] of page) {
    if (decodeKey(key)[1] === 0) {
      sha.text(`${any ? "," : ""}${canonicalLink(parsed<GraphEdge>(value))}`);
      any = true;
      continue;
    }
    if (!nodes) {
      sha.text('],"nodes":[');
      nodes = true;
      any = false;
    }
    const kept = records[record++];
    if (kept === undefined) throw new RangeError(`The port's order of its records names ${JSON.stringify(ids[record - 1])}, which it does not hold: build the order again (\`stepSnapshotOrder\`).`);
    sha.text(`${any ? "," : ""}${canonicalRecord(decodeRecord(kept).node as AnyGraphNode)}`);
    any = true;
  }
  const read = page.length + ids.length;
  if (page.length === most) return { done: false, cursor: { asOf: head, after: toHex(page.at(-1)![0]), nodes, any, sha: sha.state() }, read };
  if (!nodes) sha.text('],"nodes":[');
  sha.text("]}");
  return { done: true, hash: `sha256:${sha.hex()}`, asOf: head, read };
}

/** Whether a port holds no record and no link: its graph is empty, whatever it kept of Z. */
const holdsNothing = (port: StoragePort): boolean => [...port.scan({ ...RECORD_KEYS, limit: 1 })].length === 0 && [...port.scan({ ...LINK_KEYS, limit: 1 })].length === 0;

/** The id a record's Z key names. */
function idOf(key: Key): string {
  const units = decodeKey(key)[2] as Uint8Array;
  let id = "";
  for (let at = 0; at < units.length; at += 2) id += String.fromCharCode((units[at]! << 8) | units[at + 1]!);
  return id;
}

/** A port's fingerprint taken whole, step after step: what `snapshotHashStep` answers once it is done. */
export function snapshotHashOf(port: StoragePort, ask: { readonly entries?: number } = {}): string {
  let step = snapshotHashStep(port, ask);
  while (!step.done) step = snapshotHashStep(port, { ...ask, cursor: step.cursor });
  return step.hash;
}

/** Where building Z stands (`stepSnapshotOrder`): the records, then the links, from the last key read. */
const BUILDING_KEY = encodeKey(["meta", "z-build"]);

/** What one step of building Z did. */
export interface SnapshotOrderStep {
  readonly read: number;
  /** Whether Z is whole: a fingerprint may be taken. */
  readonly done: boolean;
}

/**
 * ONE STEP OF BUILDING Z ON A PORT WRITTEN BEFORE IT KEPT IT: about
 * `entries` records, then links, from where the last step stopped, put in
 * the order a fingerprint reads them, in one batch held to the head it read
 * at. Every change since this version writes Z for what it changes, so a
 * step reads only what stands, and once the last is read Z's format is
 * written and a fingerprint may be taken. A host takes steps between
 * requests; a step a change got ahead of is refused (`StorageHeadMovedError`)
 * and taken again.
 */
export function stepSnapshotOrder(port: StoragePort, ask: { readonly entries?: number } = {}): SnapshotOrderStep {
  if (keepsSnapshotOrder(port)) return { read: 0, done: true };
  const head = keptHead(port);
  const [kept] = port.get([BUILDING_KEY]);
  // Begun, or begun again where a change since was written without keeping it: what Z held is taken out, and every change from here keeps it.
  if (kept === undefined || !snapshotOrderWholeAt((keys) => port.get(keys), head)) {
    port.batch([{ deleteRange: ORDER_KEYS }, { delete: formatKey("Z") }, { put: SNAPSHOT_ORDER_AT, value: encodeNumber(head) }, { put: BUILDING_KEY, value: json({ stage: "records" }) }], { head });
    return { read: 0, done: false };
  }
  const at = kept === undefined ? { stage: "records" as const } : parsed<{ readonly stage: "records" | "links"; readonly after?: string }>(kept);
  const most = Math.max(1, Math.floor(ask.entries !== undefined && Number.isFinite(ask.entries) ? ask.entries : STEP_ENTRIES));
  const whole = at.stage === "records" ? RECORD_KEYS : LINK_KEYS;
  const range: KeyRange = at.after !== undefined ? { from: Uint8Array.from([...fromHex(at.after), 0]), to: whole.to } : whole;
  const page = [...port.scan({ ...range, limit: most })];
  const writes: Write[] = [];
  const empty = new Uint8Array(0);
  for (const [key, value] of page) {
    if (at.stage === "records") writes.push({ put: layout.Z.record(decodeKey(key)[1] as string), value: empty });
    else if (decodeKey(key)[3] === "out") writes.push({ put: zLinkKey(value), value });
  }
  const more = page.length === most;
  if (more) writes.push({ put: BUILDING_KEY, value: json({ stage: at.stage, after: toHex(page.at(-1)![0]) }) });
  else if (at.stage === "records") writes.push({ put: BUILDING_KEY, value: json({ stage: "links" }) });
  else writes.push({ delete: BUILDING_KEY }, { put: formatKey("Z"), value: encodeNumber(INDEX_FORMATS.Z) });
  port.batch(writes, { head });
  return { read: page.length, done: !more && at.stage === "links" };
}

const json = (value: unknown): Bytes => new TextEncoder().encode(JSON.stringify(value));
const zLinkKey = (value: Bytes): Key => {
  const edge = parsed<GraphEdge>(value);
  return layout.Z.link(`${edge.kind} ${edge.from} ${edge.to}`);
};
