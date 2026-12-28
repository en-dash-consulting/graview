import { migrationPlanner, MIGRATION_PARTS, type MigrationEnds, type MigrationFill, type MigrationKeeping, type MigrationPart, type MigrationPlan, type MigrationPlannerState, type MigrationStep } from "../document/migrate.js";
import { canonicalize } from "../document/canonical.js";
import type { GraviewDocument } from "../document/schema.js";
import type { Primitive } from "../graph/primitives.js";
import type { GraphEdge } from "../graph/types.js";
import { holdsOwner } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import type { TalkSwitch } from "../rooms/talk-shape.js";
import type { FileValue } from "../schema/files.js";
import { scopedGroups, sharedGroupsSaid, type ScopedValue, type SharedGroupOf, type SharedValueKeep } from "../unique.js";
import { indexesToRebuild, STEP_ROWS, STEP_WALL_MS } from "./format-steps.js";
import { decodeRecord, decodeTotals, json, parsed } from "./kept.js";
import { compareKeys, decodeKey, encodeKey, prefixRange, type Bytes, type Key, type KeyPart, type KeyRange } from "./key.js";
import { layout } from "./layouts.js";
import { PortNotReady } from "./not-ready.js";
import { keptHead, type StoragePort, type Write } from "./port.js";

/*
 * A CHANGE TO AN APP KEPT IN A STORAGE PORT, PLANNED IN STEPS (Cloud PS-9,
 * Graview HQ feature:f-port-migrations).
 *
 * `planMigration` reads the whole graph; a port holds more than one step
 * may read. So the same planner (`migrationPlanner`) is handed the port's
 * records a page at a time, and then its links, and what it keeps as they
 * come — its counts and sentences, the files records hold, the values a
 * unique field holds — is kept in the port beside the records, never in
 * the host's memory, so a host that loses its process goes on where the
 * last step stopped.
 *
 * THE JOB. `beginPortMigration` writes the job's marker at
 * `["meta", "migration"]` and the change it plans (both declarations, the
 * fills, the host's talk) under `["job", id]`; its id is the version the
 * change makes, `migration:v<version>`. Each `stepPortMigration` reads at
 * most `limit` entries (about a thousand) for at most `wallMs` (about a
 * second), and writes what it planned in one batch held to the head it
 * read, the marker's next cursor with it. A step that throws wrote
 * nothing; a step run again after its batch reads the cursor it moved.
 *
 * THE PASSES. The records, kind by kind in key order and within a kind in
 * rank order, those set aside (`Ka`) merged with the live ones (`K`) by
 * rank — a removed message is a live record of its kind; then every link,
 * from the end it is made from (`E`, `out`); then each value held within a
 * relation, grouped by its record's links; then the groups of records that
 * share a value, gathered; then the files no record holds any more; and
 * last, what the plan says (`finish`), written into the marker: the
 * preview. Each record's and link's primitives are staged under
 * `["job", id, "page", part, n]`, so read in key order they are the
 * plan's, part by part (`MIGRATION_PARTS`) and in the order the records
 * came. What one record adds is planned exactly as `planMigration` plans
 * it over the records in that order.
 *
 * A PREVIEW (the ruling of Dec 28). The planning holds no writes: the app
 * goes on while it runs, so the plan is of records read at different
 * moments, and only a preview. Holding writes, planning again under the
 * hold and applying the plan are the next steps' (`applying`), not these.
 *
 * WHAT A STEP DOES NOT PROMISE. One stepper at a time is what a host
 * runs, as for `stepIndexRebuild`: a step is held to the log's head, which
 * the job's own writes never move, so two steppers that read the same
 * marker each write a step from it, and the last to land wins its marker
 * while the other's accumulators stay beside it. A record whose rank or
 * whose being set aside changes between steps, with writes open, may be
 * read twice or not at all: the preview's counts are a preview's. And a
 * port another process commits to while a step reads refuses the step's
 * batch: a host whose app commits faster than a step reads takes its steps
 * where nothing else commits, as a Durable Object does. Reading is bounded
 * by `limit` between pages, and a page reads at most a few entries for
 * each it asks (a record's live and set-aside lists, the record, a link's
 * two ends); the last step reads every entry the plan names.
 */

/** Where a port keeps the migration it is running, if any. */
export const MIGRATION_KEY: Key = encodeKey(["meta", "migration"]);

/** A job's keys, under its id. */
const jobKey = (id: string, ...rest: readonly KeyPart[]): Key => encodeKey(["job", id, ...rest]);
const jobRange = (id: string, ...rest: readonly KeyPart[]): KeyRange => prefixRange(["job", id, ...rest]);

/** The id of the migration that makes a version of the app: what its ops and their batch are named by. */
export const migrationIdOf = (version: number): string => `migration:v${version}`;

/** Where a migration is: being planned, or planned and shown as a preview. */
export type MigrationPhase = "planning" | "planned";

/** What a planning step is reading: the records, the links, the values held within a relation, the groups of shared values, the files let go, and what the plan says. */
export type MigrationStage = "records" | "links" | "scopes" | "groups" | "files" | "said";

/** How long a migration would take, measured by planning it. */
export interface MigrationEstimate {
  /** The records the planning read, and the links. */
  readonly records: number;
  readonly links: number;
  /** The primitives it planned. */
  readonly primitives: number;
  /** The steps it took, and how long they ran in all. */
  readonly steps: number;
  readonly planningMs: number;
  /** About how long writes would be held to apply it: planning again under the hold, then writing each primitive at what each entry read cost. */
  readonly heldMs: number;
}

/** A migration planned with writes open: everything `planMigration` says but the primitives, which stay staged in the port, and how long it would take. */
export interface MigrationPreview extends Omit<MigrationPlan, "primitives"> {
  readonly estimate: MigrationEstimate;
}

/** A migration a port is running, as `portMigrationOf` says it. */
export interface MigrationJob {
  /** `migration:v<version>`. */
  readonly id: string;
  /** The version of the app the change makes. */
  readonly version: number;
  readonly phase: MigrationPhase;
  readonly stage: MigrationStage;
  /** Who asked for the change, and when it began (ISO). */
  readonly author?: string;
  readonly began: string;
  /** The records read so far, and how many the app holds where the port keeps its totals. */
  readonly done: number;
  readonly of?: number;
  /** Once planned. */
  readonly preview?: MigrationPreview;
}

/** What a step did, and where the migration is now. */
export interface MigrationProgress {
  readonly id: string;
  readonly phase: MigrationPhase;
  readonly stage: MigrationStage;
  /** How far along: for an app's owners alone (`migrationProgressSeenBy`). */
  readonly done: number;
  readonly of?: number;
  /** The entries this step read. */
  readonly read: number;
  /** Once planned. */
  readonly preview?: MigrationPreview;
}

/** A migration's progress as one seat is told it: owners how far along it is, everybody else only that the app is changing. */
export interface MigrationProgressSeen {
  readonly phase: MigrationPhase;
  readonly words: string;
  readonly done?: number;
  readonly of?: number;
}

/** What `beginPortMigration` is handed: the version the change makes, the declarations before and after, and what `planMigration` is handed beside them. */
export interface PortMigrationAsk {
  readonly version: number;
  readonly before: GraviewDocument;
  readonly after: GraviewDocument;
  readonly fills?: readonly MigrationFill[];
  readonly talk?: TalkSwitch;
  /** Who asked for it: the author the migration's ops are written as. */
  readonly author?: string;
  readonly now?: () => number;
}

/** A migration is already running, and it is another one. */
export class MigrationUnderway extends Error {
  constructor(readonly running: string) {
    super(`This app is already changing (${running}). Finish or abandon that change before beginning another.`);
    this.name = "MigrationUnderway";
  }
}

/** The change a job plans, written once when it begins. */
interface KeptChange {
  readonly before: GraviewDocument;
  readonly after: GraviewDocument;
  readonly fills?: readonly MigrationFill[];
  readonly talk?: TalkSwitch;
}

/** Where a pass stopped: the last key it read (as hex), and for the records, the kind it is in. */
interface Cursor {
  readonly kind?: string;
  readonly after?: string;
  /** The gathering of shared values: the group the last key it read was in. */
  readonly open?: { readonly side: Side; readonly at: string; readonly one: SharedGroupOf; readonly count: number };
  /** The value held within a relation whose links the pass is reading, and the last link it read. */
  readonly entry?: { readonly key: string; readonly side: Side; readonly value: ScopedValue; readonly linked: boolean; readonly after?: string };
}

/** The marker, as the port keeps it. */
interface Marker {
  readonly id: string;
  readonly version: number;
  readonly phase: MigrationPhase;
  readonly stage: MigrationStage;
  readonly author?: string;
  readonly began: string;
  readonly of?: number;
  readonly cursor: Cursor;
  /** What the planner has said so far. */
  readonly state?: MigrationPlannerState;
  /** The next staged page, the next file's place in the order files were first held, the next gathered group. */
  readonly page: number;
  readonly file: number;
  readonly group: number;
  readonly records: number;
  readonly links: number;
  readonly primitives: number;
  readonly steps: number;
  readonly rows: number;
  readonly spentMs: number;
  readonly preview?: MigrationPreview;
}

/** Which declaration's unique values: before the change (`stood`), or as it leaves them (`comes`). */
type Side = "b" | "a";

/** How many entries a step reads at a time, between looks at the clock. */
const STEP_PAGE = 100;
/** Every link from its ends (`layout.E`), read a page at a time, never whole. */
const EVERY_LINK_END: KeyRange = prefixRange(["E"]);

const hex = (key: Key): string => Array.from(key, (byte) => byte.toString(16).padStart(2, "0")).join("");
const unhex = (text: string): Key => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));
/** The first key past `key` in key order. */
const past = (key: Key): Key => Uint8Array.from([...key, 0]);

function markerOf(port: Pick<StoragePort, "get">): Marker | undefined {
  const kept = port.get([MIGRATION_KEY])[0];
  return kept === undefined ? undefined : parsed<Marker>(kept);
}

const jobOf = (marker: Marker): MigrationJob => ({
  id: marker.id,
  version: marker.version,
  phase: marker.phase,
  stage: marker.stage,
  ...(marker.author !== undefined ? { author: marker.author } : {}),
  began: marker.began,
  done: marker.records,
  ...(marker.of !== undefined ? { of: marker.of } : {}),
  ...(marker.preview ? { preview: marker.preview } : {}),
});

/** The migration a port is running, or none. */
export function portMigrationOf(port: Pick<StoragePort, "get">): MigrationJob | undefined {
  const marker = markerOf(port);
  return marker && jobOf(marker);
}

/** Refuses while an index is built again in steps: a record set aside is read from `Ka`, which a port in K's format before this version's does not keep whole yet. */
function holdIndexesWhole(port: StoragePort): void {
  const index = indexesToRebuild({ formats: () => port.formats() })[0];
  if (index !== undefined) throw new PortNotReady({ phase: `index ${index}`, done: 0, retryAfter: STEP_WALL_MS });
}

/**
 * BEGIN PLANNING A CHANGE TO THE APP over the records a port keeps: writes
 * the job's marker and the change, in one batch held to the head. Begun
 * again for the same version, it answers the job already running; for
 * another, it is refused (`MigrationUnderway`). Writes are not held: the
 * plan is a preview.
 */
export function beginPortMigration(port: StoragePort, ask: PortMigrationAsk): MigrationJob {
  const { version, before, after, fills, talk, author, now = Date.now } = ask;
  if (!Number.isInteger(version) || version < 1) throw new RangeError(`A migration makes a version of the app, a whole number from 1, not ${String(version)}.`);
  const id = migrationIdOf(version);
  const running = markerOf(port);
  const change: KeptChange = { before, after, ...(fills !== undefined ? { fills } : {}), ...(talk !== undefined ? { talk } : {}) };
  if (running) {
    // The same change begun again is the job running; another change under the same version is refused, as another version is.
    const kept = port.get([jobKey(running.id, "change")])[0];
    if (running.id === id && kept !== undefined && canonicalize(parsed<KeptChange>(kept)) === canonicalize(change)) return jobOf(running);
    throw new MigrationUnderway(running.id);
  }
  holdIndexesWhole(port);
  const head = keptHead(port);
  const totals = (port.formats()["N"] ?? 0) >= 2 ? decodeTotals(port.get([layout.N.totals()])[0]).records : undefined;
  const marker: Marker = {
    id,
    version,
    phase: "planning",
    stage: "records",
    ...(author !== undefined ? { author } : {}),
    began: new Date(now()).toISOString(),
    ...(totals !== undefined ? { of: totals } : {}),
    cursor: {},
    page: 0,
    file: 0,
    group: 0,
    records: 0,
    links: 0,
    primitives: 0,
    steps: 0,
    rows: 0,
    spentMs: 0,
  };
  // What an abandoned job of the same id left behind goes first.
  port.batch([{ deleteRange: jobRange(id) }, { put: jobKey(id, "change"), value: json(change) }, { put: MIGRATION_KEY, value: json(marker) }], { head });
  return jobOf(marker);
}

/**
 * ABANDON THE MIGRATION a port is running while it is planned or being
 * planned: the marker and everything the job kept go in one batch. Nothing
 * live was written, so nothing is put back. Answers whether there was one.
 */
export function abandonPortMigration(port: StoragePort): boolean {
  const marker = markerOf(port);
  if (!marker) return false;
  if (marker.phase !== "planning" && marker.phase !== "planned") throw new RangeError(`The migration ${marker.id} is ${String(marker.phase)}: it goes on to the end, and cannot be abandoned now.`);
  port.batch([{ delete: MIGRATION_KEY }, { deleteRange: jobRange(marker.id) }], { head: keptHead(port) });
  return true;
}

/** How a seat is told how far a migration is: an owner by how many records of how many, everybody else, visitors included, only that the app is changing. */
export function migrationProgressSeenBy(progress: Pick<MigrationProgress, "phase" | "done" | "of">, seat: Principal): MigrationProgressSeen {
  // Nobody in the chain an agent acts for is a visitor, a shared seat, a member on a link or a seat bounded by another's.
  let apart = false;
  for (let one: Principal | undefined = seat; one; one = one.onBehalfOf) if (one.kind === "visitor" || one.shared === true || one.linkVisitor === true || one.boundBy !== undefined) apart = true;
  const owner = holdsOwner(seat) && !apart;
  if (!owner) return { phase: progress.phase, words: "The app is changing." };
  const { done, of } = progress;
  const words = progress.phase === "planned" ? "The change is planned: its preview is ready." : `Planning the change: ${of === undefined ? `${done} records read` : `${Math.min(done, of)} of ${of} records read`}.`;
  return { phase: progress.phase, words, done, ...(of !== undefined ? { of } : {}) };
}

/** What one step writes, read through: a later read in the step sees an earlier write of it. */
class StepWrites {
  readonly writes: Write[] = [];
  private readonly put = new Map<string, Bytes>();
  rows = 0;
  constructor(private readonly port: StoragePort) {}
  drop(range: KeyRange): void {
    this.writes.push({ deleteRange: range });
    for (const one of [...this.put.keys()]) {
      const key = unhex(one);
      if (compareKeys(key, range.from) >= 0 && compareKeys(key, range.to) < 0) this.put.delete(one);
    }
  }
  set(key: Key, value: Bytes): void {
    this.writes.push({ put: key, value });
    this.put.set(hex(key), value);
  }
  get(key: Key): Bytes | undefined {
    const kept = this.put.get(hex(key));
    if (kept !== undefined) return kept;
    this.rows++;
    return this.port.get([key])[0];
  }
  scan(range: KeyRange, limit: number): (readonly [Key, Bytes])[] {
    const page = [...this.port.scan({ ...range, limit })];
    this.rows += page.length;
    return page;
  }
}

const EMPTY = new Uint8Array(0);

/** The planner's keeping in the port: under the job, read through what the step has written. */
function portKeeping(id: string, step: StepWrites, counters: { file: number }): MigrationKeeping {
  const side = (s: Side): SharedValueKeep => ({
    group: (at, one, record) => step.set(jobKey(id, "U", s, at, record), json(one)),
    scoped: (entry) => step.set(jobKey(id, "Us", s, entry.id, entry.field), json(entry)),
    link: (from, relation, to) => step.set(jobKey(id, "L", s, from, relation, to), EMPTY),
  });
  return {
    heldBefore(file) {
      const key = jobKey(id, "Fb", file.href);
      const kept = step.get(key);
      // The first held keeps its place in the order; the last held is its value, as a map set again keeps both.
      const at = kept === undefined ? counters.file++ : parsed<{ at: number }>(kept).at;
      step.set(key, json({ at, file }));
    },
    held(href) {
      step.set(jobKey(id, "Fh", href), EMPTY);
    },
    stood: side("b"),
    comes: side("a"),
  };
}

/** The first kind past `after` that `K` or `Ka` lists a record of, in key order; none past the last. */
function nextKind(step: StepWrites, after: string | undefined): string | undefined {
  const found: string[] = [];
  for (const name of ["K", "Ka"] as const) {
    const all = prefixRange([name]);
    const from = after === undefined ? all.from : prefixRange([name, after]).to;
    const first = step.scan({ from, to: all.to }, 1)[0];
    if (first) found.push(decodeKey(first[0])[1] as string);
  }
  return found.sort((a, b) => compareKeys(encodeKey([a]), encodeKey([b])))[0];
}

/** A kind's records past a cursor's key, live and set aside merged by rank: at most `limit`, and whether the kind has no more. */
function recordsOfKind(step: StepWrites, kind: string, after: Key | undefined, limit: number): { readonly ids: string[]; readonly last?: Key; readonly end: boolean } {
  // A cursor is the tail of a K or Ka key, [rank, id]: the same in both.
  const from = (name: string): Key => (after === undefined ? prefixRange([name, kind]).from : past(encodeKey([name, kind, ...decodeKey(after)])));
  const live = step.scan({ from: from("K"), to: prefixRange(["K", kind]).to }, limit);
  const aside = step.scan({ from: from("Ka"), to: prefixRange(["Ka", kind]).to }, limit);
  const tail = (key: Key) => encodeKey(decodeKey(key).slice(2));
  const merged = [...live, ...aside].map(([key]) => tail(key)).sort(compareKeys).slice(0, limit);
  const end = live.length < limit && aside.length < limit && live.length + aside.length <= limit;
  return { ids: merged.map((one) => decodeKey(one)[1] as string), ...(merged.length > 0 ? { last: merged.at(-1)! } : {}), end };
}

/**
 * ONE STEP OF A MIGRATION: from where the last step stopped, at most
 * `limit` entries read and for no longer than `wallMs` (it looks at `now`
 * between pages), what they add to the plan staged and kept, and the
 * marker moved on, in one batch held to the head the step read. Once the
 * plan is whole, its preview is written into the marker and the job is
 * `planned`; a step then reads and writes nothing more. Throws
 * `StorageHeadMovedError`, writing nothing, where another writer committed
 * while it read: take the step again.
 */
export function stepPortMigration(port: StoragePort, { limit = STEP_ROWS, wallMs = STEP_WALL_MS, now = Date.now }: { readonly limit?: number; readonly wallMs?: number; readonly now?: () => number } = {}): MigrationProgress {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`A step reads at least one entry, not ${String(limit)}.`);
  if (!(wallMs > 0)) throw new RangeError(`A step reads for some time, not ${String(wallMs)} ms.`);
  const was = markerOf(port);
  if (!was) throw new RangeError("This port is running no migration: begin one first (`beginPortMigration`).");
  if (was.phase === "planned") return progressOf(was, 0);
  holdIndexesWhole(port);
  const started = now();
  const head = keptHead(port);
  const step = new StepWrites(port);
  const id = was.id;
  const change = parsed<KeptChange>(step.get(jobKey(id, "change"))!);
  const counters = { file: was.file, group: was.group };
  const planner = migrationPlanner(change.before, change.after, { ...(change.fills ? { fills: change.fills } : {}), ...(change.talk !== undefined ? { talk: change.talk } : {}) }, { keeping: portKeeping(id, step, counters), ...(was.state ? { state: was.state } : {}) });
  const parts = new Map<MigrationPart, Primitive[]>(MIGRATION_PARTS.map((part) => [part, []]));
  const take = (planned: MigrationStep) => {
    for (const part of MIGRATION_PARTS) if (planned[part]) parts.get(part)!.push(...planned[part]);
  };
  // The facts of a link's ends and of the record a message is about, read once a step.
  const facts = new Map<string, { readonly kind: unknown; readonly room?: unknown } | undefined>();
  const ends: MigrationEnds = (end) => {
    if (!facts.has(end)) {
      const kept = step.get(layout.records.entry(end));
      const node = kept === undefined ? undefined : (decodeRecord(kept).node as unknown as Record<string, unknown>);
      facts.set(end, node === undefined ? undefined : { kind: node["kind"], ...(node["room"] !== undefined ? { room: node["room"] } : {}) });
    }
    return facts.get(end);
  };

  let stage = was.stage;
  let passBegun = was.stage;
  let cursor: Cursor = was.cursor;
  let { records, links } = was;
  let preview: MigrationPreview | undefined;
  const budget = () => limit - step.rows;
  const timeLeft = () => now() - started < wallMs;
  const ask = () => Math.max(1, Math.min(STEP_PAGE, budget()));
  // A range a pass reads in key order, from past its cursor.
  const pageOf = (range: KeyRange) => step.scan({ from: cursor.after === undefined ? range.from : past(unhex(cursor.after)), to: range.to }, ask());

  // A step reads at least one page, however short its budget, so every step moves the job on. A pass that reads what the one before it kept begins in a step of its own, once that is written.
  let ran = 0;
  const readsKept = (one: MigrationStage) => one !== "records" && one !== "links";
  while (stage !== "said" && (ran === 0 || (budget() > 0 && timeLeft() && !(readsKept(stage) && stage !== passBegun)))) {
    ran++;
    passBegun = stage;
    if (stage === "records") {
      const kind = cursor.kind ?? nextKind(step, undefined);
      if (kind === undefined) {
        stage = "links";
        cursor = {};
        continue;
      }
      const page = recordsOfKind(step, kind, cursor.after === undefined ? undefined : unhex(cursor.after), ask());
      for (const record of page.ids) {
        const kept = step.get(layout.records.entry(record));
        if (kept === undefined) continue;
        take(planner.node(decodeRecord(kept).node as unknown as Record<string, unknown>, ends));
        records++;
      }
      if (!page.end) cursor = { kind, after: hex(page.last!) };
      else {
        const next = nextKind(step, kind);
        if (next === undefined) {
          stage = "links";
          cursor = {};
        } else cursor = { kind: next };
      }
    } else if (stage === "links") {
      const asked = ask();
      const page = pageOf(EVERY_LINK_END);
      for (const [key, value] of page) {
        // Each link once, from the end it is made from.
        if (decodeKey(key)[3] !== "out") continue;
        take(planner.edge(parsed<GraphEdge>(value), ends));
        links++;
      }
      cursor = page.length > 0 ? { after: hex(page.at(-1)![0]) } : cursor;
      if (page.length < asked) {
        stage = "scopes";
        cursor = {};
      }
    } else if (stage === "scopes") {
      // Each value held within a relation joins a group for each record its record links to through it, now every link is in: its links read a page at a time.
      let entry = cursor.entry;
      if (entry === undefined) {
        const values = jobRange(id, "Us");
        const next = step.scan({ from: cursor.after === undefined ? values.from : past(unhex(cursor.after)), to: values.to }, 1)[0];
        if (next === undefined) {
          stage = "groups";
          cursor = {};
          continue;
        }
        entry = { key: hex(next[0]), side: decodeKey(next[0])[3] as Side, value: parsed<ScopedValue>(next[1]), linked: false };
      }
      const asked = ask();
      const linkRange = jobRange(id, "L", entry.side, entry.value.id, entry.value.relation);
      const page = step.scan({ from: entry.after === undefined ? linkRange.from : past(unhex(entry.after)), to: linkRange.to }, asked);
      for (const [link] of page) for (const { at, one } of scopedGroups(entry.value, [decodeKey(link)[6] as string])) step.set(jobKey(id, "U", entry.side, at, entry.value.id), json(one));
      const linked = entry.linked || page.length > 0;
      if (page.length < asked) {
        // A record that links to none through the relation is in the one scope of no link.
        if (!linked) for (const { at, one } of scopedGroups(entry.value, [])) step.set(jobKey(id, "U", entry.side, at, entry.value.id), json(one));
        cursor = { after: entry.key };
      } else cursor = { ...(cursor.after !== undefined ? { after: cursor.after } : {}), entry: { ...entry, linked, after: hex(page.at(-1)![0]) } };
    } else if (stage === "groups") {
      // The records under one group's key are side by side: a group is whole once the next key is another's. Its records are written as they come, and only its key and count are carried from step to step.
      const asked = ask();
      const page = pageOf(jobRange(id, "U"));
      let open = cursor.open;
      const close = () => {
        if (!open) return;
        if (open.count > 1) step.set(jobKey(id, "G", open.side, counters.group++), json(open.one));
        else step.drop(jobRange(id, "Gm", open.side, counters.group));
      };
      for (const [key, value] of page) {
        const tuple = decodeKey(key);
        const s = tuple[3] as Side;
        const at = tuple[4] as string;
        const record = tuple[5] as string;
        if (open && open.side === s && open.at === at) open = { ...open, count: open.count + 1 };
        else {
          close();
          open = { side: s, at, one: parsed<SharedGroupOf>(value), count: 1 };
        }
        step.set(jobKey(id, "Gm", s, counters.group, record), EMPTY);
      }
      if (page.length < asked) {
        close();
        stage = "files";
        cursor = {};
      } else cursor = { after: hex(page.at(-1)![0]), ...(open ? { open } : {}) };
    } else if (stage === "files") {
      // A file held before that no record holds after is let go, in the order files were first held.
      const asked = ask();
      const page = pageOf(jobRange(id, "Fb"));
      for (const [key, value] of page) {
        const href = decodeKey(key)[3] as string;
        if (step.get(jobKey(id, "Fh", href)) !== undefined) continue;
        const { at, file } = parsed<{ at: number; file: FileValue }>(value);
        step.set(jobKey(id, "Fl", at), json(file));
      }
      cursor = page.length > 0 ? { after: hex(page.at(-1)![0]) } : cursor;
      if (page.length < asked) {
        stage = "said";
        cursor = {};
      }
    }
  }

  // The plan's own words, once everything it says is gathered: as many entries as the plan names, read in this step whatever its budget.
  const planned = was.primitives + MIGRATION_PARTS.reduce((n, part) => n + parts.get(part)!.length, 0);
  let state: MigrationPlannerState;
  if (stage === "said" && ran === 0) {
    const all = (range: KeyRange) => step.scan(range, Number.MAX_SAFE_INTEGER);
    const groups = (s: Side) => sharedGroupsSaid(all(jobRange(id, "G", s)).map(([key, value]) => ({ ...parsed<SharedGroupOf>(value), ids: all(jobRange(id, "Gm", s, decodeKey(key)[4] as number)).map(([member]) => decodeKey(member)[5] as string) })));
    const files = all(jobRange(id, "Fl")).map(([, value]) => parsed<FileValue>(value));
    state = planner.state();
    const rest = planner.finish({ files, stood: groups("b"), comes: groups("a") });
    const spentMs = was.spentMs + (now() - started);
    const rows = was.rows + step.rows;
    preview = { ...rest, estimate: { records, links, primitives: planned, steps: was.steps + 1, planningMs: spentMs, heldMs: Math.round(spentMs + planned * (spentMs / Math.max(1, rows))) } };
  } else state = planner.state();

  // The step's primitives, one staged page a part, under the step's page number.
  let page = was.page;
  if (MIGRATION_PARTS.some((part) => parts.get(part)!.length > 0)) {
    MIGRATION_PARTS.forEach((part, at) => {
      const primitives = parts.get(part)!;
      // What another stepper staged under this page number, from the same marker, goes: the page holds this step's primitives alone.
      step.drop(jobRange(id, "page", at, page));
      if (primitives.length > 0) step.set(jobKey(id, "page", at, page), json(primitives));
    });
    page++;
  }
  const marker: Marker = {
    ...was,
    phase: preview ? "planned" : "planning",
    stage,
    cursor,
    state,
    page,
    file: counters.file,
    group: counters.group,
    records,
    links,
    primitives: planned,
    steps: was.steps + 1,
    rows: was.rows + step.rows,
    spentMs: was.spentMs + (now() - started),
    ...(preview ? { preview } : {}),
  };
  step.set(MIGRATION_KEY, json(marker));
  port.batch(step.writes, { head });
  return progressOf(marker, step.rows);
}

const progressOf = (marker: Marker, read: number): MigrationProgress => ({
  id: marker.id,
  phase: marker.phase,
  stage: marker.stage,
  done: marker.records,
  ...(marker.of !== undefined ? { of: marker.of } : {}),
  read,
  ...(marker.preview ? { preview: marker.preview } : {}),
});

/**
 * @internal THE PRIMITIVES A JOB HAS STAGED, in the plan's order: each
 * part's pages in the order they were planned. A page at a time, from past
 * `after` (the key the last page was read at).
 */
export function stagedMigrationPages(port: Pick<StoragePort, "scan">, id: string, { after, limit = STEP_ROWS }: { readonly after?: Key; readonly limit?: number } = {}): { readonly key: Key; readonly part: MigrationPart; readonly primitives: readonly Primitive[] }[] {
  const range = jobRange(id, "page");
  return [...port.scan({ from: after === undefined ? range.from : past(after), to: range.to, limit })].map(([key, value]) => ({ key, part: MIGRATION_PARTS[decodeKey(key)[3] as number]!, primitives: parsed<Primitive[]>(value) }));
}
