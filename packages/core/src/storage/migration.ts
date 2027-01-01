import { losesData, migrationPlanner, MIGRATION_PARTS, type MigrationEnds, type MigrationFill, type MigrationKeeping, type MigrationPart, type MigrationPlan, type MigrationPlannerState, type MigrationStep } from "../document/migrate.js";
import { canonicalize } from "../document/canonical.js";
import type { GraviewDocument } from "../document/schema.js";
import type { GraviewApp } from "../app.js";
import { jsonBytes, limitsOf } from "../limits.js";
import type { AppLimitsTier } from "../limits-hook.js";
import { inverted } from "../ops/inverse.js";
import { invert, normalize, writesOf } from "../graph/primitives.js";
import type { Operation } from "../ops/types.js";
import { UndoBlockedError } from "../ops/undo.js";
import type { Primitive } from "../graph/primitives.js";
import type { GraphEdge } from "../graph/types.js";
import type { Principal } from "../permissions/types.js";
import type { TalkSwitch } from "../rooms/talk-shape.js";
import type { FileValue } from "../schema/files.js";
import { scopedGroups, sharedGroupsSaid, type ScopedValue, type SharedGroupOf, type SharedValueKeep } from "../unique.js";
import { indexesToRebuild, rebuildCursorKey, rebuildReadKey, STEP_ROWS, STEP_WALL_MS, stepShapeRebuild, type ShapeCursor } from "./format-steps.js";
import { bytesOf, decodeRecord, decodeTotals, json, parsed, Pending, rebuildUnderKey, SHAPE_KEY, text, WORDS_KEY, writeOp, type KeptShape } from "./kept.js";
import { historyResetOf, type HistoryReset } from "./history-kept.js";
import { compareKeys, decodeKey, encodeKey, encodeNumber, prefixRange, type Bytes, type Key, type KeyPart, type KeyRange } from "./key.js";
import { INDEX_FORMATS, layout } from "./layouts.js";
import { logStartOf } from "./log-start.js";
import { MIGRATED_KEY, MIGRATION_KEY, toldProgress, type Migrated, type MigrationPhase } from "./migration-hold.js";
import { PortNotReady } from "./not-ready.js";
import { formatKey, HEAD_KEY, keptHead, type StoragePort, type Write } from "./port.js";
import { PortStore } from "./port-store.js";
import { findTargetsIn } from "./suggestions-kept.js";

export { MIGRATION_KEY, type MigrationPhase } from "./migration-hold.js";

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
 * moments, and only a preview.
 *
 * APPLYING IT. Acknowledged (`applyPortMigration`), the change is planned
 * again from the job's own change, with writes held, into rows of its own
 * (`["job", "<id>/<round>"]`), so nothing written between the two plans is
 * missed. Where that plan loses data the preview did not, or counts other
 * than it, the job stops there: planned again, writes open, its new preview
 * to acknowledge. Otherwise it goes straight on to applying, writes still
 * held and reads now not ready (`migration-hold.ts`): each staged page, in
 * the plan's order, through the host's `rewritePrimitives` and its judge of
 * misfits, is committed as ops of `perOp.primitives` at most, one batch a
 * step, the job's cursor in it; op `migration:v<version>:<n>`, every one in
 * batch `migration:v<version>`, the last one's intent the plan's words.
 * Their index entries are written under the declaration after the change.
 * Then what the shape changed is built again (`indexing`: every part of the
 * kept indexes the two shapes say otherwise of, from every record), and one
 * batch flips the port: the new shape (`SHAPE_KEY`), the host's own meta
 * (`flipMeta`) and the hold let go, all or none. The job's rows go with it
 * where they are few, and a step at a time after it where they are many.
 * Every step is one batch held to the head it read: taken again after its
 * batch landed it reads the cursor it moved, and a step that throws wrote
 * nothing.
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

/** A job's keys, under its id. */
const jobKey = (id: string, ...rest: readonly KeyPart[]): Key => layout.job.entry(id, ...rest);
const jobRange = (id: string, ...rest: readonly KeyPart[]): KeyRange => prefixRange(["job", id, ...rest]);

/** The id of the migration that makes a version of the app: what its ops and their batch are named by. */
export const migrationIdOf = (version: number): string => `migration:v${version}`;

/** What a step is doing: planning, reading the records, the links, the values held within a relation, the groups of shared values, the files let go, and what the plan says; then committing the staged pages, building what the shape changed, flipping the port, and sweeping the job's rows away. An undo plans by reading the change's ops (`log`) and then each record they wrote (`since`). */
export type MigrationStage = "records" | "links" | "scopes" | "groups" | "files" | "said" | "log" | "since" | "pages" | "indexes" | "flip" | "sweep";

/** Which way a job changes the app: forward to a new declaration, or back from the last change it made (`undoPortMigration`). */
export type MigrationDirection = "forward" | "undo";

/** Where a port keeps when its changes were planned again with writes held: what `migrationReplans` counts, an hour back. */
const REPLANS_KEY: Key = encodeKey(["meta", "migration-replans"]);
const HOUR_MS = 3_600_000;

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
  /** Whether the app's writes are held: from the plan made again on acknowledgment to the flip. */
  readonly held: boolean;
  /** Who asked for the change, and when it began (ISO). */
  readonly author?: string;
  readonly began: string;
  /** The records read so far, and how many the app holds where the port keeps its totals. */
  readonly done: number;
  readonly of?: number;
  /** Once planned. */
  readonly preview?: MigrationPreview;
  /** While applying: the primitives committed so far, of `preview.estimate.primitives` (of `of`, for an undo). */
  readonly applied?: number;
  /** Forward, or an undo of the batch `undoes` names. */
  readonly direction: MigrationDirection;
  readonly undoes?: string;
  /** An undo refused before it wrote anything: why, in words a person reads (`MigrationProgress.refused`). */
  readonly refused?: string;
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
  /** Whether the app's writes are held. */
  readonly held: boolean;
  /** Once planned. */
  readonly preview?: MigrationPreview;
  /** Where the plan made again on acknowledgment lost data or counted other than the preview did: the job stopped, planned again with writes open, and `preview` is the new one to acknowledge. */
  readonly stopped?: true;
  /** Once flipped: the seqs its ops took (`from` up to, not including, `to`) and their batch. */
  readonly finished?: MigrationFinished;
  /** Once the job's rows and its marker are gone: nothing is left to step. */
  readonly swept?: true;
  /** Forward, or an undo of the batch `undoes` names. */
  readonly direction: MigrationDirection;
  readonly undoes?: string;
  /** An undo refused before it wrote anything (a record the change wrote has changed since, or the log does not hold the change whole): why, in words a person reads. The job is abandoned and writes are open again; step it until swept. */
  readonly refused?: string;
}

/** What a step is handed: how much it may read and for how long, and, once the change applies, what the host lends it. */
export interface PortMigrationStepOptions extends Partial<PortMigrationHooks> {
  readonly limit?: number;
  readonly wallMs?: number;
  readonly now?: () => number;
}

/** What a flipped migration wrote: its ops' seqs, `from` up to and not including `to`, and their batch. */
export interface MigrationFinished {
  readonly id: string;
  readonly version: number;
  readonly from: number;
  readonly to: number;
  readonly batch: string;
  /** For an undo: the batch it took back. */
  readonly undoes?: string;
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

/** What a host lends the steps that apply a change: the app as it opens after it, and its own hooks. Functions, so handed to every step, never kept. */
export interface PortMigrationHooks {
  /** The app after the change, as the host opens it once flipped (with the job's talk): the shape its index entries and the flip are written under. */
  readonly afterApp: Pick<GraviewApp, "schema" | "policy">;
  /** Each staged page's primitives as the host would have them committed (Graview Cloud's kept files and values): given the page, or the part of it a step's budget takes, in the plan's order, and the app after. Run again for a step taken again, so it answers the same for the same primitives. */
  readonly rewritePrimitives?: (primitives: readonly Primitive[], afterApp: Pick<GraviewApp, "schema" | "policy">) => readonly Primitive[];
  /** Judges a page before it is committed; throws to refuse it, and the step writes nothing. */
  readonly judgeMisfits?: (primitives: readonly Primitive[], afterApp: Pick<GraviewApp, "schema" | "policy">) => void;
  /** The host's own writes that land with the flip, in its batch (Graview Cloud's version, base and revisions), all or none with the new shape. */
  readonly flipMeta?: (finished: MigrationFinished) => readonly Write[];
  /** The host's tier: `perOp.primitives` bounds each op. */
  readonly limits?: AppLimitsTier;
  /** Told once a step when its ops begin the port's history afresh, as a change through the port tells `PortStoreOptions.onHistoryReset`: warned where it is not given, and one that throws stops no step. */
  readonly onHistoryReset?: (said: HistoryReset) => void;
}

/** What `applyPortMigration` is handed. */
export interface PortMigrationApply {
  /** The head the host read: the batch that holds writes is held to it. */
  readonly head: number;
  /** The app before the change, as the host has it open now, and after it, as for `PortMigrationHooks`: from this batch to the flip, a store opens under the one before alone. */
  readonly beforeApp: Pick<GraviewApp, "schema" | "policy">;
  readonly afterApp: Pick<GraviewApp, "schema" | "policy">;
  /** The host's tier: `migrationReplans` is how many times an hour a change may be planned again with writes held. */
  readonly limits?: AppLimitsTier;
  readonly now?: () => number;
}

/** A change was planned again with writes held as often as an hour allows. */
export class MigrationReplansSpent extends Error {
  constructor(
    readonly most: number,
    readonly retryAfter: number,
  ) {
    super(`This change was planned again with the app's writes held ${most} times in the last hour, as often as an hour allows. Plan its preview again with writes open (abandon it and begin it again), or acknowledge it again in ${Math.ceil(retryAfter / 60_000)} min.`);
    this.name = "MigrationReplansSpent";
  }
}

/** A migration is already running, and it is another one. */
export class MigrationUnderway extends Error {
  constructor(
    readonly running: string,
    readonly sweeping = false,
  ) {
    super(sweeping ? `The change ${running} is done, and its rows are still being swept away: step it to its end (\`stepPortMigration\`) before beginning another.` : `This app is already changing (${running}). Finish or abandon that change before beginning another.`);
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
  /** Applying: how many primitives of the staged page at `after` are committed. */
  readonly at?: number;
  /** The gathering of shared values: the group the last key it read was in. */
  readonly open?: { readonly side: Side; readonly at: string; readonly one: SharedGroupOf; readonly count: number };
  /** The value held within a relation whose links the pass is reading, and the last link it read. */
  readonly entry?: { readonly key: string; readonly side: Side; readonly value: ScopedValue; readonly linked: boolean; readonly after?: string };
  /** Building what the shape changed: the part it is in (`ShapeCursor`). */
  readonly part?: number;
  /** An undo: the seq of the next op of the change it reads, or takes back. */
  readonly seq?: number;
}

/** The marker, as the port keeps it. */
interface Marker {
  readonly id: string;
  readonly version: number;
  readonly phase: MigrationPhase;
  readonly stage: MigrationStage;
  /** Whether writes are held: from the plan made again on acknowledgment to the flip. */
  readonly held?: boolean;
  /** How many times the change was planned again on acknowledgment, and the rows of the plan this one makes: the id alone for the first, `<id>/<round>` after. */
  readonly round?: number;
  readonly space?: string;
  /** What the acknowledged preview said: whether it lost data, and its counts. */
  readonly shown?: { readonly loses: boolean; readonly counts: MigrationPlan["counts"]; readonly missingRequired: number; readonly rest: string };
  /** When the change was acknowledged (ISO): every op it commits is at it. */
  readonly appliedAt?: string;
  /** The shape the port was kept under when the change was acknowledged, and the one it flips to. */
  readonly beforeShape?: string;
  readonly afterShape?: string;
  /** What the declarations before and after name (`declarationPrint`). */
  readonly beforePrint?: string;
  readonly afterPrint?: string;
  /** Applying: the primitives committed, the ops written, and the seq of the first. */
  readonly applied?: number;
  readonly ops?: number;
  readonly firstSeq?: number;
  /** Every step the job has taken. */
  readonly taken?: number;
  readonly stopped?: true;
  readonly finished?: MigrationFinished;
  /** An undo: the batch it takes back and that batch's seqs, `from` up to and not including `to` (`lastPortMigration`). */
  readonly undoes?: { readonly batch: string; readonly from: number; readonly to: number };
  /** An undo planning: the records the change wrote that changed since; and, refused, why. */
  readonly changed?: number;
  /** An undo planning: the ops since the change. */
  readonly since?: number;
  readonly refused?: string;
  /** An undo: the primitives it commits, which applying counts toward. */
  readonly total?: number;
  /** An undo planning: the part of the plan each op of the change is of, as runs of seqs (`[part, from, to]`), or `mixed` where they do not keep to the parts; and then the runs it takes back, in order. */
  readonly parts?: { readonly runs: readonly (readonly number[])[]; readonly mixed: boolean };
  readonly runs?: readonly UndoRun[];
  /** An undo: the head its planning read every op up to. A write that passed its hold before the undo began and landed after refuses it, before anything is taken back. */
  readonly fence?: number;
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
  held: marker.held === true,
  ...(marker.author !== undefined ? { author: marker.author } : {}),
  began: marker.began,
  done: marker.records,
  ...(marker.of !== undefined ? { of: marker.of } : {}),
  ...(marker.preview ? { preview: marker.preview } : {}),
  ...(marker.applied !== undefined ? { applied: marker.applied } : {}),
  ...directionOf(marker),
});

/** Which way a marker's job goes, and for an undo, what it takes back and why it was refused. */
const directionOf = (marker: Marker): { readonly direction: MigrationDirection; readonly undoes?: string; readonly refused?: string } =>
  marker.undoes === undefined ? { direction: "forward" } : { direction: "undo", undoes: marker.undoes.batch, ...(marker.refused !== undefined ? { refused: marker.refused } : {}) };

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

/** How many records the app holds, where the port keeps its totals. */
const totalsOf = (port: StoragePort): number | undefined => ((port.formats()["N"] ?? 0) >= 2 ? decodeTotals(port.get([layout.N.totals()])[0]).records : undefined);

/** A store under an app with the job's talk, unopened: what the kept indexes read of it (`shape`) and what it names (`print`). */
const storeUnder = (port: StoragePort, app: PortMigrationHooks["afterApp"], talk: TalkSwitch | undefined) => new PortStore({ app: app as never, port, ...(talk !== undefined ? { talk } : {}) });

/** A short digest of what a preview says of shared values and files let go, beside its counts: a plan made again that says otherwise stops. */
function digestOf(plan: Pick<MigrationPlan, "shared" | "files">): string {
  const said = JSON.stringify([plan.shared, plan.files]);
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let i = 0; i < said.length; i++) {
    const c = said.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x85ebca6b) >>> 0;
  }
  return `${said.length}:${a.toString(16)}:${b.toString(16)}`;
}

/** What the last change that flipped a port left: its id, its ops' seqs and their batch. Where a flip's reply was lost, what its batch wrote. */
export function lastPortMigration(port: Pick<StoragePort, "get">): MigrationFinished | undefined {
  const kept = port.get([MIGRATED_KEY])[0];
  if (kept === undefined) return undefined;
  const { id, version, from, to, batch, undoes } = parsed<Migrated>(kept);
  return { id, version, from, to, batch, ...(undoes !== undefined ? { undoes } : {}) };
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
    // One flipped or abandoned is still sweeping its rows away: step it to its end before beginning another, or the same again.
    if (running.phase === "flipped" || running.phase === "abandoned") throw new MigrationUnderway(running.id, true);
    // The same change begun again is the job running; another change under the same version is refused, as another version is.
    const kept = port.get([jobKey(running.id, "change")])[0];
    if (running.id === id && kept !== undefined && canonicalize(parsed<KeptChange>(kept)) === canonicalize(change)) return jobOf(running);
    throw new MigrationUnderway(running.id);
  }
  // A version the app has had is never made again: its ops would take ids the log already holds.
  const last = lastPortMigration(port);
  if (last !== undefined && version <= last.version) throw new RangeError(`This app has been at version ${last.version} already: a change makes a version past it, ${last.version + 1} or later.`);
  holdIndexesWhole(port);
  const head = keptHead(port);
  const totals = totalsOf(port);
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

/** Every job's rows: one migration runs at a time, and what any round of it kept is under `job`. */
const EVERY_JOB_ROW: KeyRange = prefixRange(["job"]);

/** What a step deletes of the job's rows, at most `limit` of them read: all, and the marker, where that is all there are. */
function sweepWrites(port: Pick<StoragePort, "scan">, limit: number): { readonly writes: Write[]; readonly done: boolean; readonly read: number } {
  const page = [...port.scan({ ...EVERY_JOB_ROW, limit })];
  if (page.length < limit) return { writes: [{ deleteRange: EVERY_JOB_ROW }, { delete: MIGRATION_KEY }], done: true, read: page.length };
  return { writes: [{ deleteRange: { from: EVERY_JOB_ROW.from, to: past(page.at(-1)![0]) } }], done: false, read: page.length };
}

/**
 * ABANDON THE MIGRATION a port is running while it is planned or being
 * planned (planned again with writes held, too: they open again). Nothing
 * live was written, so nothing is put back. The marker and the job's rows
 * go in one batch where they are few; where they are many, the marker is
 * kept as abandoned, holding nothing, and the steps sweep the rest away. A
 * migration applying, or past it, is refused: it goes on to its end.
 * Answers whether there was one.
 */
export function abandonPortMigration(port: StoragePort): boolean {
  const marker = markerOf(port);
  if (!marker) return false;
  if (marker.phase === "abandoned") return true;
  if (marker.phase !== "planning" && marker.phase !== "planned") throw new RangeError(`The migration ${marker.id} is ${String(marker.phase)}: it goes on to the end, and cannot be abandoned now.`);
  const swept = sweepWrites(port, STEP_ROWS);
  const writes = swept.done ? swept.writes : [...swept.writes, { put: MIGRATION_KEY, value: json({ ...withoutHold(marker), phase: "abandoned", stage: "sweep" } satisfies Marker) }];
  port.batch(writes, { head: keptHead(port) });
  return true;
}

/** A marker that holds nothing: what the job read and planned, without what applying it kept. */
const withoutHold = (marker: Marker): Marker => {
  const { held: _held, ...rest } = marker;
  return rest;
};

/** How a seat is told how far a migration is: an owner by how many records of how many, everybody else, visitors included, only that the app is changing. */
export function migrationProgressSeenBy(progress: Pick<MigrationProgress, "phase" | "done" | "of"> & { readonly held?: boolean; readonly direction?: MigrationDirection; readonly refused?: string }, seat: Principal): MigrationProgressSeen {
  if (!toldProgress(seat)) return { phase: progress.phase, words: "The app is changing." };
  const { done, of } = progress;
  const far = (unit: string) => (of === undefined ? `${done} ${unit}` : `${Math.min(done, of)} of ${of} ${unit}`);
  const words =
    progress.direction === "undo"
      ? progress.phase === "applying"
        ? `Taking the change back: ${far("changes written")}.`
        : progress.phase === "indexing"
          ? "Taking the change back: building what it changed."
          : progress.phase === "flipped"
            ? "The change is taken back."
            : progress.phase === "abandoned"
              ? (progress.refused ?? "Taking the change back was abandoned.")
              : `Reading what taking the change back undoes, with the app's writes held: ${far("changes read")}.`
      :
    progress.phase === "planned"
      ? "The change is planned: its preview is ready."
      : progress.phase === "applying"
        ? `Applying the change: ${far("changes written")}.`
        : progress.phase === "indexing"
          ? "Applying the change: building what it changed."
          : progress.phase === "flipped"
            ? "The change is applied."
            : progress.phase === "abandoned"
              ? "The change was abandoned."
              : progress.held
                ? `Planning the change again, with the app's writes held: ${far("records read")}.`
                : `Planning the change: ${far("records read")}.`;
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
export function stepPortMigration(port: StoragePort, options: PortMigrationStepOptions = {}): MigrationProgress {
  const { limit = STEP_ROWS, wallMs = STEP_WALL_MS, now = Date.now } = options;
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`A step reads at least one entry, not ${String(limit)}.`);
  if (!(wallMs > 0)) throw new RangeError(`A step reads for some time, not ${String(wallMs)} ms.`);
  const was = markerOf(port);
  if (!was) throw new RangeError("This port is running no migration: begin one first (`beginPortMigration`).");
  if (was.phase === "planned") return progressOf(was, 0);
  if (was.phase === "applying" || was.phase === "indexing") return applyingStep(port, was, options, { limit, wallMs, now });
  if (was.phase === "planning" && was.undoes !== undefined) return undoPlanningStep(port, was, { limit, wallMs, now });
  if (was.phase === "flipped" || was.phase === "abandoned") {
    const swept = sweepWrites(port, limit);
    const marker: Marker = { ...was, taken: (was.taken ?? 0) + 1 };
    port.batch(swept.done ? swept.writes : [...swept.writes, { put: MIGRATION_KEY, value: json(marker) }], { head: keptHead(port) });
    return { ...progressOf(marker, swept.read), ...(swept.done ? { swept: true as const } : {}) };
  }
  holdIndexesWhole(port);
  const started = now();
  const head = keptHead(port);
  const step = new StepWrites(port);
  // The change is kept once, under the job's id; each round plans into rows of its own.
  const change = parsed<KeptChange>(step.get(jobKey(was.id, "change"))!);
  const id = was.space ?? was.id;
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
  let stopped = false;
  if (stage === "said" && ran === 0) {
    const all = (range: KeyRange) => step.scan(range, Number.MAX_SAFE_INTEGER);
    const groups = (s: Side) => sharedGroupsSaid(all(jobRange(id, "G", s)).map(([key, value]) => ({ ...parsed<SharedGroupOf>(value), ids: all(jobRange(id, "Gm", s, decodeKey(key)[4] as number)).map(([member]) => decodeKey(member)[5] as string) })));
    const files = all(jobRange(id, "Fl")).map(([, value]) => parsed<FileValue>(value));
    state = planner.state();
    const rest = planner.finish({ files, stood: groups("b"), comes: groups("a") });
    const spentMs = was.spentMs + (now() - started);
    const rows = was.rows + step.rows;
    preview = { ...rest, estimate: { records, links, primitives: planned, steps: was.steps + 1, planningMs: spentMs, heldMs: Math.round(spentMs + planned * (spentMs / Math.max(1, rows))) } };
    // Planned again under held writes: where it loses data the acknowledged preview did not, or counts otherwise, it stops and opens writes again.
    if (was.held && was.shown) stopped = losesData({ ...rest, primitives: [] }) !== was.shown.loses || JSON.stringify(rest.counts) !== JSON.stringify(was.shown.counts) || rest.missingRequired !== was.shown.missingRequired || digestOf(rest) !== was.shown.rest;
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
  // Planned again and the same: straight on to applying, writes held throughout.
  const applying = preview !== undefined && was.held === true && !stopped;
  const marker: Marker = {
    ...(stopped ? withoutHold(was) : was),
    phase: preview ? (applying ? "applying" : "planned") : "planning",
    stage: applying ? "pages" : stage,
    cursor: applying ? {} : cursor,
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
    taken: (was.taken ?? 0) + 1,
    ...(preview ? { preview } : {}),
    ...(applying ? { applied: 0, ops: 0 } : {}),
    ...(stopped ? { stopped: true as const } : {}),
  };
  step.set(MIGRATION_KEY, json(marker));
  port.batch(step.writes, { head });
  return progressOf(marker, step.rows);
}

const progressOf = (marker: Marker, read: number): MigrationProgress => {
  const applying = marker.phase === "applying" || marker.phase === "indexing";
  const done = applying ? (marker.applied ?? 0) : marker.records;
  const of = applying ? (marker.preview?.estimate.primitives ?? marker.total) : marker.of;
  return {
    id: marker.id,
    phase: marker.phase,
    stage: marker.stage,
    held: marker.held === true,
    done,
    ...(of !== undefined ? { of } : {}),
    read,
    ...(marker.preview ? { preview: marker.preview } : {}),
    ...(marker.stopped && marker.phase === "planned" ? { stopped: true as const } : {}),
    ...(marker.finished ? { finished: marker.finished } : {}),
    ...directionOf(marker),
  };
};

/**
 * THE CHANGE ACKNOWLEDGED: planned again from the job's own change, with
 * the app's writes held from this batch (held to `head`, the head the host
 * read) to the flip. Steps then plan it again into rows of its own; where
 * that plan loses data the acknowledged preview did not, or counts other
 * than it, the job stops planned with its new preview and writes open
 * (`MigrationProgress.stopped`); otherwise it goes straight on to applying.
 * Planned again at most `migrationReplans` times an hour
 * (`MigrationReplansSpent`): past that, the preview is planned again with
 * writes open. Acknowledged again while it runs, it answers the job.
 */
export function applyPortMigration(port: StoragePort, { head, beforeApp, afterApp, limits, now = Date.now }: PortMigrationApply): MigrationJob {
  const was = markerOf(port);
  if (!was) throw new RangeError("This port is running no migration: begin one first (`beginPortMigration`).");
  if (was.held === true || was.phase === "applying" || was.phase === "indexing" || was.phase === "flipped") return jobOf(was);
  if (was.phase !== "planned" || !was.preview) throw new RangeError(`The migration ${was.id} is ${String(was.phase)}: plan its preview before it is acknowledged.`);
  holdIndexesWhole(port);
  const at = now();
  const kept = port.get([REPLANS_KEY])[0];
  const recent = (kept === undefined ? [] : parsed<number[]>(kept)).filter((when) => at - when < HOUR_MS);
  const most = limitsOf(limits).migrationReplans;
  if (recent.length >= most) throw new MigrationReplansSpent(most, recent.length === 0 ? HOUR_MS : Math.max(1, Math.min(...recent) + HOUR_MS - at));
  const change = parsed<KeptChange>(port.get([jobKey(was.id, "change")])[0]!);
  const afterStore = storeUnder(port, afterApp, change.talk);
  const afterShape = afterStore.shape.said;
  const beforeStore = storeUnder(port, beforeApp, change.talk);
  const shapeKept = port.get([SHAPE_KEY])[0];
  // What the indexing phase builds again is read from the shape the port is kept under: one written before a shape was kept says nothing of it.
  if (shapeKept === undefined && keptHead(port) > 0) throw new RangeError("This port keeps no declaration it was written under: build the port again from the app's log.");
  if (shapeKept !== undefined && text(shapeKept) !== beforeStore.shape.said) throw new RangeError("The app before the change is not the one this port is kept under: hand the app as it is open now.");
  const round = (was.round ?? 0) + 1;
  const of = totalsOf(port);
  const marker: Marker = {
    id: was.id,
    version: was.version,
    phase: "planning",
    stage: "records",
    held: true,
    round,
    space: `${was.id}/${round}`,
    shown: { loses: losesData({ ...was.preview, primitives: [] }), counts: was.preview.counts, missingRequired: was.preview.missingRequired, rest: digestOf(was.preview) },
    appliedAt: new Date(at).toISOString(),
    ...(shapeKept !== undefined ? { beforeShape: text(shapeKept) } : {}),
    afterShape,
    beforePrint: beforeStore.print,
    afterPrint: afterStore.print,
    ...(was.author !== undefined ? { author: was.author } : {}),
    began: was.began,
    ...(of !== undefined ? { of } : {}),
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
    taken: was.taken ?? 0,
  };
  port.batch([{ put: MIGRATION_KEY, value: json(marker) }, { put: REPLANS_KEY, value: json([...recent, at]) }], { head });
  return jobOf(marker);
}

/** Who a migration's ops are written as: the system's migration (`isMigration`), for whoever asked for it where that is a person's id. */
function migrationAuthor(asked: string | undefined): Operation["author"] {
  if (asked !== undefined && /(^|:)migration$/.test(asked)) return { kind: "system", id: asked };
  return { kind: "system", id: "migration", ...(asked !== undefined ? { onBehalfOf: { kind: "human", id: asked } } : {}) };
}

/**
 * @internal WHAT THE SHAPE CHANGED, BUILT AGAIN IN STEPS: the indexing
 * phase's work, from the shape the port was kept under (`from`) to the one
 * it flips to (`to`, `portShapeOf(afterApp)`), through the steps that build
 * an index's format (`stepShapeRebuild`): every part of the kept indexes
 * the two shapes say otherwise of, cleared and written again from every
 * record and link the port holds, the ones the change did not write among
 * them. Reads stay not ready meanwhile, so nobody reads it half built.
 */
export function buildWhatTheShapeChanged(port: StoragePort, shapes: { readonly from: string | undefined; readonly to: KeptShape; readonly cursor: ShapeCursor }, budget: { readonly limit: number; readonly wallMs: number; readonly now: () => number }): { readonly writes: readonly Write[]; readonly read: number; readonly done: boolean; readonly cursor: ShapeCursor } {
  return stepShapeRebuild(port, shapes, budget);
}

/** The bytes an op takes beside its primitives (its id, author, intent and the plan's words): kept free of `perOp.bytes`. */
const OP_ROOM = 16 * 1024;
/** About how many rows one primitive writes and reads. */
const ROWS_A_PRIMITIVE = 8;

/** One step of applying a change, building what its shape changed, or flipping the port: one batch held to the head it read. */
function applyingStep(port: StoragePort, was: Marker, hooks: Partial<PortMigrationHooks>, { limit, wallMs, now }: { readonly limit: number; readonly wallMs: number; readonly now: () => number }): MigrationProgress {
  const { afterApp } = hooks;
  if (!afterApp) throw new RangeError(`The migration ${was.id} is applying: each of its steps is handed the app after the change (\`afterApp\`).`);
  const after = storeUnder(port, afterApp, talkOf(port, was));
  const shape = after.shape;
  if ((was.afterShape !== undefined && shape.said !== was.afterShape) || (was.afterPrint !== undefined && after.print !== was.afterPrint))
    throw new RangeError(was.undoes !== undefined ? `The app handed to this step is not the one ${was.undoes.batch} changed from: hand every step of its undo that app, the one the undo gives back.` : `The app handed to this step is not the one the migration ${was.id} was acknowledged with: hand every step the same app after the change.`);
  const started = now();
  const head = keptHead(port);
  const taken = (was.taken ?? 0) + 1;

  // An undo, at every step from applying to its flip: an op landed past what its planning read and its own ops (a writer that read the head before the hold). With nothing taken back yet, it is refused as any change since refuses it; after, no writer held to an earlier head can land, since the undo's ops moved it.
  if (was.undoes !== undefined && was.fence !== undefined && head !== was.fence + (was.ops ?? 0)) {
    // Not reached: an undo takes back at least one op (`undoPortMigration`), and its first moves the head past any writer held to an earlier one.
    if ((was.ops ?? 0) > 0) throw new RangeError(`The log of this app moved past the undo ${was.id} while it took the change back: nothing more is written.`);
    const marker: Marker = { ...withoutHold(was), phase: "abandoned", stage: "sweep", cursor: {}, refused: changedSinceWords(was.undoes.batch, 0, head - was.fence), taken };
    port.batch([{ put: MIGRATION_KEY, value: json(marker) }], { head });
    return progressOf(marker, 0);
  }

  if (was.phase === "indexing" && was.stage === "flip") {
    // THE FLIP: the new shape, the host's meta and the hold let go, in one batch; the job's rows with them where they are few.
    const finished: MigrationFinished = { id: was.id, version: was.version, from: was.firstSeq ?? head, to: head, batch: was.id, ...(was.undoes !== undefined ? { undoes: was.undoes.batch } : {}) };
    const meta = hooks.flipMeta?.(finished) ?? [];
    const swept = sweepWrites(port, limit);
    const marker: Marker = { ...withoutHold(was), phase: "flipped", stage: "sweep", cursor: {}, finished, taken };
    // T was built again under the words the app after reads, where they differ (`shapePartsBetween`): kept as built.
    const words: Write[] = shape.wordsSaid === undefined ? [] : [{ put: WORDS_KEY, value: bytesOf(shape.wordsSaid) }, { put: formatKey("T"), value: encodeNumber(INDEX_FORMATS.T) }, { delete: rebuildCursorKey("T") }, { delete: rebuildReadKey("T") }, { delete: rebuildUnderKey("T") }];
    port.batch([{ put: SHAPE_KEY, value: bytesOf(shape.said) }, ...words, { put: MIGRATED_KEY, value: json({ ...finished, ...(was.beforePrint !== undefined ? { beforePrint: was.beforePrint } : {}), ...(was.afterPrint !== undefined ? { afterPrint: was.afterPrint } : {}), ...(was.beforeShape !== undefined ? { beforeShape: was.beforeShape } : {}) } satisfies Migrated) }, ...meta, ...swept.writes, ...(swept.done ? [] : [{ put: MIGRATION_KEY, value: json(marker) }])], { head });
    return { ...progressOf(marker, swept.read), ...(swept.done ? { swept: true as const } : {}) };
  }

  if (was.phase === "indexing") {
    const cursor: ShapeCursor = { ...(was.cursor.part !== undefined ? { part: was.cursor.part } : {}), ...(was.cursor.after !== undefined ? { after: was.cursor.after } : {}), ...(was.cursor.at !== undefined ? { at: was.cursor.at } : {}) };
    const built = buildWhatTheShapeChanged(port, { from: was.beforeShape, to: shape, cursor }, { limit, wallMs, now });
    const marker: Marker = { ...was, ...(built.done ? { stage: "flip" as const, cursor: {} } : { cursor: built.cursor }), taken };
    port.batch([...built.writes, { put: MIGRATION_KEY, value: json(marker) }], { head });
    return progressOf(marker, built.read);
  }

  if (was.undoes !== undefined) return undoPagesStep(port, was, shape, { limit, wallMs, now, started, head, taken, onHistoryReset: hooks.onHistoryReset });

  // THE PAGES: each staged page, in the plan's order, committed as ops of at most `perOp.primitives`, their index entries under the shape after.
  const space = was.space ?? was.id;
  const perOp = Math.max(1, limitsOf(hooks.limits).perOp.primitives);
  const pending = new Pending(port, shape);
  const words = (was.preview?.words ?? []).join(" ") || `Change the app to version ${was.version}`;
  const author = migrationAuthor(was.author);
  const at = was.appliedAt ?? new Date(started).toISOString();
  const pages = jobRange(space, "page");
  let cursor = was.cursor;
  let applied = was.applied ?? 0;
  let ops = was.ops ?? 0;
  let firstSeq = was.firstSeq;
  let scanned = 0;
  let ended = false;
  // What a step reads and writes: the pages, the keys read, and the keys the ops write.
  const used = () => scanned + pending.read + pending.size;
  // Each staged page parsed once a step, however many parts of it the step commits.
  const parsedPages = new Map<string, Primitive[]>();
  const perOpBytes = Math.max(1, limitsOf(hooks.limits).perOp.bytes);
  for (let ran = 0; ran === 0 || (used() < limit && now() - started < wallMs); ran++) {
    // The page the cursor is in, and whether another comes after it.
    const two = [...port.scan({ from: cursor.after === undefined ? pages.from : unhex(cursor.after), to: pages.to, limit: 2 })];
    scanned += two.length;
    if (two.length === 0) {
      ended = true;
      break;
    }
    const [key, value] = two[0]!;
    const staged = parsedPages.get(hex(key)) ?? parsed<Primitive[]>(value);
    parsedPages.set(hex(key), staged);
    const from = cursor.after === hex(key) ? (cursor.at ?? 0) : 0;
    // About as many primitives as the rows left let a step write, each writing several (its record, its lists, its fields, the log).
    const raw = staged.slice(from, from + Math.max(1, Math.min(perOp, Math.floor((limit - used()) / ROWS_A_PRIMITIVE))));
    const last = two.length === 1 && from + raw.length >= staged.length;
    const primitives = hooks.rewritePrimitives ? hooks.rewritePrimitives(raw, afterApp) : raw;
    hooks.judgeMisfits?.(primitives, afterApp);
    // An op a part, each within `perOp`; the last part of the last page carries the plan's words, even where the host's rewrite left it nothing.
    const parts: (readonly Primitive[])[] = [];
    // Each within `perOp.primitives` and, held to its share of `perOp.bytes` with room for the op around it, its bytes.
    let part: Primitive[] = [];
    let bytes = 0;
    for (const primitive of primitives) {
      const size = jsonBytes(primitive) + 1;
      if (part.length > 0 && (part.length >= perOp || bytes + size > perOpBytes - OP_ROOM)) {
        parts.push(part);
        part = [];
        bytes = 0;
      }
      part.push(primitive);
      bytes += size;
    }
    if (part.length > 0) parts.push(part);
    if (last && parts.length === 0 && ops > 0) parts.push([]);
    parts.forEach((part, index) => {
      const seq = pending.number(HEAD_KEY);
      const final = last && index === parts.length - 1;
      const op: Operation = { id: `${was.id}:${ops}`, seq, batch: was.id, author, intent: final ? words : `Part ${ops + 1} of the change to version ${was.version}`, batchIntent: words, mutation: null, primitives: part, reads: [], writes: [], at };
      writeOp(pending, op);
      firstSeq ??= seq;
      ops++;
    });
    applied += raw.length;
    if (from + raw.length < staged.length) cursor = { after: hex(key), at: from + raw.length };
    else if (two.length === 2) cursor = { after: hex(two[1]![0]), at: 0 };
    else {
      ended = true;
      break;
    }
  }
  const marker: Marker = {
    ...was,
    ...(ended ? { phase: "indexing" as const, stage: "indexes" as const } : {}),
    cursor: ended ? {} : cursor,
    applied,
    ops,
    ...(firstSeq !== undefined ? { firstSeq } : {}),
    taken,
  };
  pending.put(MIGRATION_KEY, json(marker));
  port.batch(pending.writes(), { head });
  told(pending, hooks.onHistoryReset);
  return progressOf(marker, used());
}

/** Tells the host where a step's ops began the port's history afresh (`PortMigrationHooks.onHistoryReset`), once a step. */
// Said as the port store says it (`PortStore.historyReset`): warned where the host gave no callback, and a callback that throws stops nothing, since the step is written already.
function told(pending: Pending, onHistoryReset: PortMigrationHooks["onHistoryReset"]): void {
  const reset = historyResetOf(pending);
  if (!reset) return;
  if (!onHistoryReset) {
    console.warn("history depth reset by an older Graview", { fromSeq: reset.fromSeq, toSeq: reset.toSeq });
    return;
  }
  try {
    onHistoryReset(reset);
  } catch (error) {
    console.error("onHistoryReset threw; the migration step was written all the same", error);
  }
}

/**
 * @internal THE PRIMITIVES A JOB HAS STAGED, in the plan's order: each
 * part's pages in the order they were planned. A page at a time, from past
 * `after` (the key the last page was read at).
 */
export function stagedMigrationPages(port: Pick<StoragePort, "scan">, id: string, { after, limit = STEP_ROWS }: { readonly after?: Key; readonly limit?: number } = {}): { readonly key: Key; readonly part: MigrationPart; readonly primitives: readonly Primitive[] }[] {
  const range = jobRange(id, "page");
  return [...port.scan({ from: after === undefined ? range.from : past(after), to: range.to, limit })].map(([key, value]) => ({ key, part: MIGRATION_PARTS[decodeKey(key)[3] as number]!, primitives: parsed<Primitive[]>(value) }));
}

/*
 * A CHANGE TAKEN BACK AS A JOB (design section 3, rulings 8.2 and 9): the
 * last change that flipped the port, undone through the same phases with
 * the two declarations the other way round, for an app nobody wrote to
 * since. Its ops are the change's own, read from the log (`from` up to
 * `to`, as `lastPortMigration` says them), each turned round (`inverted`)
 * and committed as one undo op under `undoes`; then what the shape changed
 * is built again toward the declaration before, and one batch flips the
 * port back. Writes are held from the moment it begins, so what it reads
 * stays what it takes back.
 *
 * IN AN ORDER THAT GIVES BACK THE ORDER BEFORE. The change's ops each hold
 * one part of its plan, in the plan's order (patches, links taken out,
 * records taken out, records made again, links made): the undo takes the
 * parts back last first, and within each, the ops and their primitives
 * newest first, but for the records and links the change took out, which
 * it puts back in the order they were taken out, so they keep among
 * themselves the order they were listed in. Where the ops do not keep to
 * the parts (a host's rewrite mixed them), every op is taken back newest
 * first.
 *
 * REFUSED BEFORE IT WRITES ANYTHING LIVE. Planning reads every op of the
 * change, and then every op since it (from `to` to the head): a record any
 * op since wrote (a `KeptRecord.seq` from `to` on, one taken out or made
 * since, either end of a link made or taken out since) has changed since,
 * and taking the change back over it would leave the app neither the one
 * before nor the one after (a record of a kind the declaration before has
 * not, a value it does not take, a record the change wrote half of each).
 * Any such record refuses the undo: the job is abandoned, writes open
 * again, and its words say how many records changed and offer a new change
 * back instead (ruling 8.2). So the undo is for a change taken back before
 * the app is used again; past that, a change back. A change any op of
 * which is behind the log's horizon is refused when it is asked, in the
 * horizon's words.
 */

/** What `undoPortMigration` is handed: the batch to take back, who asks, and the two apps the change was made between. */
export interface PortMigrationUndo {
  /** The batch the change's ops are in (`lastPortMigration(port).batch`). */
  readonly batch: string;
  /** Who asked: the author the undo's ops are written as. */
  readonly author?: string;
  /** The app before the change, which the undo gives back; and after it, as the host has it open now. */
  readonly beforeApp: Pick<GraviewApp, "schema" | "policy">;
  readonly afterApp: Pick<GraviewApp, "schema" | "policy">;
  /** The host's talk, as the change was made with it. */
  readonly talk?: TalkSwitch;
  /** The host's tier: an undo is counted among the plans made with writes held (`migrationReplans`). */
  readonly limits?: AppLimitsTier;
  readonly now?: () => number;
}

/** The id of the job that takes a change back, and of its batch: the change's batch, then `:undo`. */
export const migrationUndoIdOf = (batch: string): string => `${batch}:undo`;

/** What an undo job keeps under its id beside the marker: the host's talk, which the shapes it opens the apps by are read with. */
interface KeptUndo {
  readonly talk?: TalkSwitch;
}

/** The talk a job's apps are opened with: the change's, or the undo's. */
function talkOf(port: StoragePort, marker: Marker): TalkSwitch | undefined {
  if (marker.undoes !== undefined) return parsed<KeptUndo>(port.get([jobKey(marker.id, "undo")])[0]!).talk;
  return parsed<KeptChange>(port.get([jobKey(marker.id, "change")])[0]!).talk;
}

/** Refuses a plan made with writes held past the hour's count, and answers the count with this one. */
function replanned(port: StoragePort, limits: AppLimitsTier | undefined, at: number): number[] {
  const kept = port.get([REPLANS_KEY])[0];
  const recent = (kept === undefined ? [] : parsed<number[]>(kept)).filter((when) => at - when < HOUR_MS);
  const most = limitsOf(limits).migrationReplans;
  if (recent.length >= most) throw new MigrationReplansSpent(most, recent.length === 0 ? HOUR_MS : Math.max(1, Math.min(...recent) + HOUR_MS - at));
  return [...recent, at];
}

/**
 * TAKE BACK THE LAST CHANGE THAT FLIPPED A PORT, as a job: writes its
 * marker, with the app's writes held from this batch to its flip, and
 * answers it; `stepPortMigration` then runs it, handed `afterApp` = the app
 * the undo gives back (`beforeApp` here) at every step that applies it.
 * Asked again while it runs, it answers the job. Refused, writing nothing,
 * where another job runs (`MigrationUnderway`), where `batch` is not the
 * last change that flipped the port or was taken back already, where the
 * apps are not the ones the change was made between, where any op of the
 * change is behind the log's horizon (`UndoBlockedError`, in the horizon's
 * words), or past the hour's plans with writes held
 * (`MigrationReplansSpent`, which counts undos with them).
 */
export function undoPortMigration(port: StoragePort, ask: PortMigrationUndo): MigrationJob {
  const { batch, author, beforeApp, afterApp, talk, limits, now = Date.now } = ask;
  const id = migrationUndoIdOf(batch);
  const running = markerOf(port);
  if (running) {
    if (running.phase === "flipped" || running.phase === "abandoned") throw new MigrationUnderway(running.id, true);
    if (running.undoes?.batch === batch) return jobOf(running);
    throw new MigrationUnderway(running.id);
  }
  const last = lastPortMigration(port);
  if (last?.undoes === batch) throw new RangeError(`The change ${batch} is already taken back. To make it again, begin it again as a new change, at version ${last.version + 1} or later: a version the app has had is never made again.`);
  if (last === undefined || last.batch !== batch || last.undoes !== undefined) throw new RangeError(`The change ${batch} is not the last change made to this app's declaration, so it is not taken back on its own: make a new change back instead.`);
  // A change that wrote no record changed only what the app declares: a change back is the way to take it back, with nothing of the log to put back and nothing to hold the log to.
  if (last.to === last.from) throw new RangeError(`The change ${batch} wrote no record, so there is nothing of it to take back: make a new change back to the declaration before instead.`);
  holdIndexesWhole(port);
  const migrated = parsed<Migrated>(port.get([MIGRATED_KEY])[0]!);
  const beforeStore = storeUnder(port, beforeApp, talk);
  const afterStore = storeUnder(port, afterApp, talk);
  const shapeKept = port.get([SHAPE_KEY])[0];
  // The apps the change was made between, by what each names and the shape each keeps: the flip kept both.
  if (migrated.beforeShape === undefined || migrated.beforePrint === undefined || migrated.afterPrint === undefined) throw new RangeError(`The change ${batch} was made by an earlier version of Graview, which kept no record of the declaration it changed from, so it is not taken back on its own: make a new change back instead.`);
  if (shapeKept === undefined || text(shapeKept) !== afterStore.shape.said || migrated.afterPrint !== afterStore.print || migrated.beforePrint !== beforeStore.print || migrated.beforeShape !== beforeStore.shape.said)
    throw new RangeError(`The apps handed are not the ones the change ${batch} was made between: hand the app as it was before it, and as it is open now.`);
  // Behind the horizon, the change's ops are the host's archive's and no longer the port's: refused as any undo there is.
  const start = logStartOf(port);
  if (start.seq > last.from) throw new UndoBlockedError({ ok: false, ops: [], blockedBy: [], includeBatches: [], reason: "missing", code: "not-after-horizon", message: `Cannot undo batch ${batch}: it is not after the undo horizon at op ${start.seq}${start.at ? ` (${start.at})` : ""}. What was done before the horizon is archived, and undo does not reach behind it.` });
  const at = now();
  const replans = replanned(port, limits, at);
  const marker: Marker = {
    id,
    version: last.version,
    phase: "planning",
    stage: "log",
    held: true,
    space: id,
    undoes: { batch, from: last.from, to: last.to },
    appliedAt: new Date(at).toISOString(),
    beforeShape: text(shapeKept),
    afterShape: beforeStore.shape.said,
    beforePrint: afterStore.print,
    afterPrint: beforeStore.print,
    ...(author !== undefined ? { author } : {}),
    began: new Date(at).toISOString(),
    of: last.to - last.from,
    cursor: { seq: last.from },
    page: 0,
    file: 0,
    group: 0,
    records: 0,
    links: 0,
    primitives: 0,
    changed: 0,
    total: 0,
    steps: 0,
    rows: 0,
    spentMs: 0,
  };
  port.batch([{ deleteRange: jobRange(id) }, { put: jobKey(id, "undo"), value: json({ ...(talk !== undefined ? { talk } : {}) } satisfies KeptUndo) }, { put: MIGRATION_KEY, value: json(marker) }, { put: REPLANS_KEY, value: json(replans) }], { head: keptHead(port) });
  return jobOf(marker);
}

/** Which part of a plan an op's primitives are of, in the plan's order (`MIGRATION_PARTS`): patches, links taken out, records taken out, records made again, links made. */
const PART_OF: Readonly<Record<Primitive["op"], number>> = { "patch-node": 0, "splice-text": 0, "remove-edge": 1, "remove-node": 2, "add-node": 3, "add-edge": 4 };

/** The parts an undo puts back in the order they were taken out: records and links the change took out, which keep their order among themselves. */
const PUT_BACK_IN_ORDER = new Set([1, 2]);

/** A run of the change's ops an undo takes back together: `from` to `to` (inclusive), oldest first where `forward`. */
type UndoRun = readonly [from: number, to: number, forward: boolean];

/** The words an undo is refused in where records changed since the change (ruling 8.2). */
const changedSinceWords = (batch: string, changed: number, since: number): string =>
  `This change (${batch}) cannot be taken back: ${changed > 0 ? `${changed === 1 ? "1 record has" : `${changed} records have`} changed` : `${since === 1 ? "1 change has" : `${since} changes have`} been made to the app`} since it was made, and taking it back now would leave the app neither as it was before the change nor as it is. Nothing was changed. Make a new change back to the declaration before instead.`;

const notWhole = (batch: string, from: number, to: number): string => `This change (${batch}) cannot be taken back: the log does not hold its ops whole from op ${from} to op ${to}. Nothing was changed. Make a new change back to the declaration before instead.`;

/**
 * ONE STEP OF PLANNING AN UNDO, writes held: the change's ops read from the
 * log in seq order, each one's part of the plan noted (`runs`); then every
 * op since the change, each record it wrote counted once (`c`). At the end,
 * refused (abandoned, writes open, nothing live written) where any was;
 * else straight on to applying, in the order the parts say.
 */
function undoPlanningStep(port: StoragePort, was: Marker, { limit, wallMs, now }: { readonly limit: number; readonly wallMs: number; readonly now: () => number }): MigrationProgress {
  const started = now();
  const head = keptHead(port);
  const step = new StepWrites(port);
  const space = was.space ?? was.id;
  const { batch, from, to } = was.undoes!;
  let stage = was.stage;
  let cursor: Cursor = was.cursor;
  let records = was.records;
  let changed = was.changed ?? 0;
  let total = was.total ?? 0;
  let since = was.since ?? 0;
  // The part each op of the change is of, in seq order: where they rise, the parts' runs; where they fall, none.
  let parts = was.parts ?? { runs: [] as number[][], mixed: false };
  let refused: string | undefined;
  const budget = () => limit - step.rows;
  const timeLeft = () => now() - started < wallMs;
  const ask = () => Math.max(1, Math.min(STEP_PAGE, budget()));
  for (let ran = 0; stage !== "said" && refused === undefined && (ran === 0 || (budget() > 0 && timeLeft())); ran++) {
    const next = cursor.seq ?? (stage === "log" ? from : to);
    const end = stage === "log" ? to : head;
    if (next >= end) {
      if (stage === "log") stage = "since";
      else stage = "said";
      cursor = {};
      continue;
    }
    const page = step.scan(layout.log.between(next, Math.min(end, next + ask())), ask());
    let seq = next;
    for (const [, value] of page) {
      const op = parsed<Operation>(value);
      if (op.seq !== seq || (stage === "log" && op.batch !== batch)) break;
      if (stage === "log") {
        const of = new Set(op.primitives.map((primitive) => PART_OF[primitive.op]));
        const last = parts.runs.at(-1);
        if (of.size > 1 || (of.size === 1 && last !== undefined && [...of][0]! < last[0]!)) parts = { runs: [], mixed: true };
        else if (!parts.mixed) {
          // An op of no primitives keeps to the part before it.
          const part = of.size === 1 ? [...of][0]! : (last?.[0] ?? 0);
          parts = { runs: last !== undefined && last[0] === part ? [...parts.runs.slice(0, -1), [part, last[1]!, seq]] : [...parts.runs, [part, seq, seq]], mixed: false };
        }
        total += op.primitives.length;
        records++;
      } else {
        // Any op since refuses: a suggestion, a vote or a module turned on since is the app's too. Each record it wrote, counted once.
        since++;
        for (const id of new Set([...op.primitives.flatMap(writesOf), ...(op.writes ?? [])])) {
          if (step.get(jobKey(space, "c", id)) !== undefined) continue;
          step.set(jobKey(space, "c", id), EMPTY);
          changed++;
        }
      }
      seq++;
    }
    if (seq === next || (page.length > 0 && seq < next + page.length)) refused = notWhole(batch, from, to);
    cursor = { seq };
  }
  if (refused === undefined && stage === "said" && since > 0) refused = changedSinceWords(batch, changed, since);
  const taken = (was.taken ?? 0) + 1;
  const common = { records, changed, since, total, parts, steps: was.steps + 1, rows: was.rows + step.rows, spentMs: was.spentMs + (now() - started), taken };
  let marker: Marker;
  if (refused !== undefined) {
    // Refused: nothing live was written. The job is abandoned and holds nothing; its rows are swept by the steps after.
    marker = { ...withoutHold(was), ...common, phase: "abandoned", stage: "sweep", cursor: {}, refused };
  } else if (stage === "said") {
    // Nothing changed since: straight on to taking it back, part by part, writes still held.
    const runs: UndoRun[] = parts.mixed ? [[from, to - 1, false]] : [...parts.runs].reverse().map(([part, lo, hi]) => [lo!, hi!, PUT_BACK_IN_ORDER.has(part!)] as const);
    marker = { ...was, ...common, phase: "applying", stage: "pages", cursor: {}, runs, fence: head, applied: 0, ops: 0 };
  } else marker = { ...was, ...common, stage, cursor };
  step.set(MIGRATION_KEY, json(marker));
  port.batch(step.writes, { head });
  return progressOf(marker, step.rows);
}

/** Where an undo is in its runs: the run, and the next seq of it to take back; none past the last. */
function undoAt(runs: readonly UndoRun[], cursor: Cursor): { readonly run: number; readonly seq: number } | undefined {
  const run = cursor.part ?? 0;
  const one = runs[run];
  if (one === undefined) return undefined;
  return { run, seq: cursor.seq ?? (one[2] ? one[0] : one[1]) };
}

/** The place after `at` in the runs. */
function undoAfter(runs: readonly UndoRun[], at: { readonly run: number; readonly seq: number }): Cursor {
  const [from, to, forward] = runs[at.run]!;
  const seq = forward ? at.seq + 1 : at.seq - 1;
  return seq < from || seq > to ? { part: at.run + 1 } : { part: at.run, seq };
}

/**
 * ONE STEP OF TAKING A CHANGE BACK: the change's ops read from the log in
 * the order the runs say, from where the last step stopped, each turned
 * round and committed as one undo op (`undoes` it), their index entries
 * under the shape the undo gives back, at least one a step and more while
 * about `limit` rows and `wallMs` allow. The ops are the change's own, so
 * they pass through no host rewrite and no judge of misfits: what they put
 * back was there. One batch held to the head, the job's cursor in it.
 */
function undoPagesStep(port: StoragePort, was: Marker, shape: KeptShape, { limit, wallMs, now, started, head, taken, onHistoryReset }: { readonly limit: number; readonly wallMs: number; readonly now: () => number; readonly started: number; readonly head: number; readonly taken: number; readonly onHistoryReset: PortMigrationHooks["onHistoryReset"] }): MigrationProgress {
  const runs = was.runs ?? [];
  const pending = new Pending(port, shape);
  // The op each undo takes back, as the store's own undo finds it: what it was kept under for declines is read from it.
  const targets = new Map<string, Operation>();
  findTargetsIn(pending, (id) => targets.get(id));
  const author = migrationAuthor(was.author);
  const at = was.appliedAt ?? new Date(started).toISOString();
  let cursor = was.cursor;
  let applied = was.applied ?? 0;
  let ops = was.ops ?? 0;
  let firstSeq = was.firstSeq;
  let read = 0;
  const used = () => read + pending.read + pending.size;
  for (let ran = 0, place = undoAt(runs, cursor); place !== undefined && (ran === 0 || (used() < limit && now() - started < wallMs)); ran++, place = undoAt(runs, cursor)) {
    const kept = port.get([layout.log.entry(place.seq)])[0];
    read++;
    const target = kept === undefined ? undefined : parsed<Operation>(kept);
    if (target === undefined || target.seq !== place.seq || target.batch !== was.undoes!.batch) throw new RangeError(`The log no longer holds op ${place.seq} of ${was.undoes!.batch}, which this undo takes back: it was trimmed while the undo ran.`);
    targets.set(target.id, target);
    // Each primitive turned round: newest first, but for what the change took out, put back in the order it went.
    const forward = runs[place.run]![2];
    const primitives = forward ? target.primitives.map(normalize).map(invert) : inverted(target.primitives);
    const op: Operation = {
      id: `${was.id}:${ops}`,
      seq: pending.number(HEAD_KEY),
      batch: was.id,
      author,
      intent: `Undo: ${target.intent}`,
      batchIntent: `Undo: ${target.batchIntent ?? target.intent}`,
      mutation: null,
      primitives,
      reads: target.reads,
      writes: target.writes,
      at,
      undoes: target.id,
    };
    writeOp(pending, op);
    firstSeq ??= op.seq;
    ops++;
    applied += primitives.length;
    cursor = undoAfter(runs, place);
  }
  const ended = undoAt(runs, cursor) === undefined;
  const marker: Marker = {
    ...was,
    ...(ended ? { phase: "indexing" as const, stage: "indexes" as const, cursor: {} } : { cursor }),
    applied,
    ops,
    ...(firstSeq !== undefined ? { firstSeq } : {}),
    taken,
  };
  pending.put(MIGRATION_KEY, json(marker));
  port.batch(pending.writes(), { head });
  told(pending, onHistoryReset);
  return progressOf(marker, used());
}
