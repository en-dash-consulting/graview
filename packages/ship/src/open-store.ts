import {
  attachFriction,
  assertReadable,
  formatStamp,
  Graph,
  LogHeadMovedError,
  isEmptyDiff,
  tickEachDay,
  tickEachSightFlip,
  OperationLog,
  seatMark,
  snapshotHash,
  Store,
  type AnySchema,
  type CompactOptions,
  type Epoch,
  type GraviewApp,
  type Operation,
  type PersistenceAdapter,
  type StoreOptions,
  type TouchedChange,
  type VerifyResult,
} from "@graview/core";
import { frictionSinkTo, type FrictionStore } from "@graview/core/friction";
import { rememberArchive } from "./export.js";
import { migrateSnapshot } from "./migrations.js";
import { profilePeopleOver, profilePeopleRenames, renameProfilePeople, type ProfilePeopleRun } from "./profile-people.js";
import type { StoredMeta } from "./meta.js";
import type { GraphSnapshot } from "./snapshot.js";

/**
 * ONE declaration plus ONE adapter is a running deployment.
 *
 * `openStore` is the lifecycle every deployment repeats and no app should
 * write: load what was stored, migrate it forward (the run recorded as
 * ordinary operations in the persisted log), fold it into a live store, and
 * keep the adapter current — every applied diff appends its operations and
 * rewrites the snapshot, so a crash loses nothing that was ever notified.
 */

export interface OpenStoreOptions<S extends AnySchema> {
  readonly app: GraviewApp<S>;
  readonly adapter: PersistenceAdapter<string> & {
    loadMeta?(scope: string): StoredMeta | null | Promise<StoredMeta | null>;
    saveMeta?(scope: string, meta: StoredMeta): void | Promise<void>;
    /**
     * A WRITE-AHEAD JOURNAL, for an adapter whose writes land later than
     * the apply (the browser adapter's IndexedDB): called synchronously
     * with every applied op, inside the apply, so an op is kept the moment
     * `store.apply` returns even when the page goes before the adapter's
     * own write commits. Throws when it cannot keep them, and the error is
     * reported through `onPersistError`.
     */
    journal?(scope: string, ops: readonly Operation[]): void;
    /**
     * What the journal holds, and the seq of the last op the stored
     * snapshot reflects (-1: none). On open, the ops the log does not have
     * are appended to it and the ops the snapshot does not reflect are
     * folded onto it — each once, by id and by seq.
     */
    loadJournal?(scope: string): Promise<{ readonly ops: readonly Operation[]; readonly through: number }>;
  };
  readonly scope?: string;
  /** First-run data when nothing is stored yet. */
  readonly seed?: GraphSnapshot;
  /**
   * The version of a stored graph that predates version metadata. Absent,
   * a metaless store is assumed CURRENT — the conservative reading, since
   * migrating data that is already new-shaped corrupts it.
   */
  readonly assumeVersion?: number;
  /** Told when a persistence write fails; absent, failures reach the console. */
  readonly onPersistError?: (error: unknown) => void;
  /**
   * WHERE WHAT SOMEBODY COULD NOT DO IS KEPT (Roadmap f-friction-log), for
   * a page that holds its own store: `browserFriction` over the page's
   * storage, or a host's own. What the page records through
   * `recordFriction` goes there, as whoever recorded it. Absent, nothing
   * is recorded.
   */
  readonly friction?: FrictionStore;
  /**
   * Discard what is stored for this scope and start from the seed. The
   * way back to the example for a demo that has been edited into a corner —
   * a graph you cannot leave teaches distrust. Everything stored is deleted
   * first, so the seed really is the first load again.
   */
  readonly fresh?: boolean;
  /**
   * Prove the stored graph against its log on open (FR-20). When the two
   * disagree, the graph is rebuilt from the log, saved, and the opened
   * store says so in `rebuilt`. A log that does not fold at all cannot be
   * rebuilt from, and the open throws rather than trusting either.
   */
  readonly verify?: boolean;
  /**
   * Overrides for the store. The declaration's own policy and modules are
   * applied before these, so an app that declares who may do what gets it
   * enforced by the store ship opens without saying so twice.
   */
  readonly storeOptions?: Partial<StoreOptions<S>>;
  /**
   * THE MODULES THIS WORKSPACE HAS ON (FR-12): the host's word, usually
   * what the workspace pays for. The store opens with the set its log last
   * said, and when this differs, turning the difference off or on is
   * written as an op authored `system · modules` — in the history like any
   * change — before the store is handed back. Absent, the log's word
   * stands, and every module when it never said one.
   */
  readonly enabledModules?: readonly string[];
  /**
   * THE DAY TURNING (FR-176). The opened store is ticked at each midnight
   * by the clock the rule language's `today()` reads (the app's
   * `brand.timeZone`, else UTC), so a rule that
   * reads the clock — "overdue" — is judged again with nothing changed and
   * its subscribers hear it, until `close()`. `false` leaves the ticking to
   * the host (`store.tick(now)`): one whose process sleeps through timers.
   */
  readonly tick?: boolean;
  /**
   * Ids of other apps' people as links here keep them, old to new: what
   * opening those apps said in `profilePeople.linked`. The host's to keep
   * and hand back; this store's own are renamed without it.
   */
  readonly profilePeople?: ReadonlyMap<string, string>;
}

/** Thirty-two random bytes, as hex: a secret drawn once for a store and kept with it. */
function freshSecret(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/*
 * ONE WRITER PER SCOPE. Nothing here locks: two opens of the same scope
 * would interleave sequence numbers and overwrite each other's snapshots.
 * A deployment owns its scope the way a process owns its port.
 */

export interface OpenedStore<S extends AnySchema> {
  readonly store: Store<S>;
  /** Operations the opening appended: the migration run, when one happened. */
  readonly migrated: readonly Operation[];
  /**
   * What giving profiles' people ids of their own changed as the store
   * opened (`migrateProfilePeople`), and what links from other apps to them
   * are renamed by, read from what the store keeps on every open: the
   * host's, never served to a seat. Absent when there is neither.
   */
  readonly profilePeople?: ProfilePeopleRun;
  /**
   * The epoch this opening began (FR-27), when it began one: the seed a new
   * scope starts from, the graph a migration run left (with the change in
   * a sentence), or what a store from before epochs held.
   */
  readonly epoch?: Epoch;
  /** What verifying on open found, when `verify` was asked for. */
  readonly verified?: VerifyResult;
  /**
   * The graph was rebuilt from the log because the stored one disagreed:
   * the hash it had (`from`), the hash it has now (`to`), and the op after
   * which the stored graph had drifted, when one could be named.
   */
  readonly rebuilt?: { readonly from: string; readonly to: string; readonly divergedAfter?: string };
  /** Resolves when every write accepted so far has settled on the adapter. */
  flush(): Promise<void>;
  /** Stops persisting, and ticking at each turn of the day. The store keeps working; nothing further is written. */
  close(): void;
  /**
   * COMPACTS THE LOG BEHIND AN UNDO HORIZON (FR-23). The checkpoint
   * `store.checkpoint(options)` makes (by default: keep the last 90 days
   * and the last 1000 ops, whichever keeps more) becomes the horizon; the
   * adapter archives the ops and epochs before it, then the store lets go
   * of them. The next open loads the checkpoint and the tail, undo stops at
   * the horizon and says so, and `exportBundle(app, store, { full: true })`
   * still carries everything. Settles after every write accepted before
   * it. Refused by an adapter that keeps no archive. `pins` are the seqs
   * the host serves somebody at (a published seq): the horizon stops at
   * the lowest, so the reader's past still folds from the log. `format: 1`
   * keeps the store readable by a build before snapshot format 2 (FR-31):
   * the horizon is held at the earliest seq readers are served behind it,
   * and `horizon` says where it stopped.
   */
  compact(options?: CompactOptions): Promise<Compaction>;
}

/** What `compact` did: where the log now begins, and how many ops it archived (0 when nothing was old enough). */
export interface Compaction {
  readonly horizon: number;
  readonly archived: number;
  /** The checkpoint that became the horizon, when one did. */
  readonly checkpoint?: Epoch;
  /**
   * THE RECORDS THE NEW CHECKPOINT HOLDS OTHERWISE THAN THE ONE BEFORE IT
   * (Graview HQ feature:f-large-apps-framework), so a host keeping a
   * checkpoint as a row a record rewrites only those: `upserted`, each
   * record written, made or linked or unlinked between the two horizons,
   * as `checkpoint.base` holds it; `removed`, each the old checkpoint held
   * and the new one does not. The old rows with these rewritten are the new
   * checkpoint. Before a first checkpoint every record it holds is upserted;
   * empty when nothing was old enough to archive. It speaks of the records
   * of `checkpoint.base` alone: what the checkpoint keeps beside them (who
   * made and wrote what, what was removed, what readers were served) is
   * the checkpoint's whole, to be kept whole.
   */
  readonly changed: { readonly upserted: readonly string[]; readonly removed: readonly string[] };
}

/**
 * What a checkpoint holds otherwise than the one before it, record by record
 * (`Compaction.changed`). A record or link both hold is the same one: a fold
 * hands on what it did not write, so only what was written, made or taken
 * out between them differs — and a record a changed link reaches is said
 * with it, so the rows its links are kept with are rewritten too.
 */
function changedBetween(before: GraphSnapshot | undefined, after: GraphSnapshot): Compaction["changed"] {
  const was = new Map((before?.nodes ?? []).map((node) => [node.id, node]));
  const now = new Map(after.nodes.map((node) => [node.id, node]));
  const upserted = new Set<string>();
  for (const node of after.nodes) if (was.get(node.id) !== node) upserted.add(node.id);
  const linked = new Set(before?.edges ?? []);
  const linksNow = new Set(after.edges);
  for (const edge of after.edges) if (!linked.has(edge)) for (const end of [edge.from, edge.to]) if (now.has(end)) upserted.add(end);
  for (const edge of before?.edges ?? []) if (!linksNow.has(edge)) for (const end of [edge.from, edge.to]) if (now.has(end)) upserted.add(end);
  return { upserted: after.nodes.flatMap((node) => (upserted.has(node.id) ? [node.id] : [])), removed: [...was.keys()].filter((id) => !now.has(id)) };
}

export async function openStore<S extends AnySchema>(
  options: OpenStoreOptions<S>,
): Promise<OpenedStore<S>> {
  const { app, adapter } = options;
  const scope = options.scope ?? app.name;

  if (options.fresh) await adapter.delete(scope);
  let stored = (await adapter.load(scope)) as GraphSnapshot | null;
  const loggedOps = (await adapter.loadLog?.(scope)) ?? [];
  const report = options.onPersistError ?? ((error: unknown) => console.error("graview ship: persistence failed", error));
  const replayed = await replayJournal(options, scope, stored, loggedOps, report);
  let persisted = replayed?.log ?? loggedOps;
  let epochs: Epoch[] = (await adapter.loadEpochs?.(scope)) ?? [];
  /*
   * A COMPACTED LOG BEGINS AT ITS HORIZON (FR-23): the adapter hands over
   * the checkpoint and the ops from its seq on, and nothing older is read.
   */
  const checkpoint = [...epochs].reverse().find((epoch) => epoch.horizon);
  const horizon = checkpoint?.seq ?? 0;
  let seq = horizon + persisted.length;

  const meta = (await adapter.loadMeta?.(scope)) ?? null;
  // The app's own secret its seats' marks are keyed by: kept with the meta, never served (`StoredMeta.idSecret`).
  const idSecret = meta?.idSecret ?? freshSecret();
  /*
   * A SNAPSHOT IN A NEWER FORMAT IS NOT FOLDED (FR-31). A rolled-back
   * framework meeting what its successor wrote says so — the host refolds
   * from the log or rolls forward — rather than reading a shape it does not
   * know and writing its misreading back.
   */
  if (stored !== null) assertReadable(meta);
  const target = app.version ?? 1;
  /*
   * THE LOG OUTRANKS THE META. A crash between writing the migrated
   * snapshot and stamping the version leaves new-shaped data under an old
   * stamp — and re-running a migration over already-migrated data is the
   * exact corruption migrations exist to prevent. The migration ops are in
   * the log before anything else is written, so the log knows the truth.
   * Read from the batch a migration names (`migration:<from>-><to>`), never
   * from its sentence: an op's intent is for a person, and no program
   * matches on it.
   */
  const migratedTo = persisted
    .filter((op) => op.author.kind === "system" && op.author.id === "ship:migration")
    .map((op) => Number(/^migration:\d+->(\d+)$/.exec(op.batch)?.[1] ?? 0))
    .reduce((highest, version) => Math.max(highest, version), 0);
  const storedVersion =
    stored === null
      ? target
      : // A migration run behind the horizon is archived; the checkpoint still says the version it stood at.
        Math.max(meta?.version ?? options.assumeVersion ?? target, migratedTo, checkpoint?.version ?? 0);

  /*
   * A PROFILE'S PERSON UNDER AN ID OF ITS OWN (`migrateProfilePeople`): what
   * a store kept by an earlier version holds is renamed before anything
   * folds it, and written back, and every meta written after carries the
   * run's mark. A store that cannot be written back is not opened: the
   * refusal says why, and a run stopped part way is finished by the next
   * open with the ids it gave (`profilePeopleRenames`).
   */
  const hasPeople = app.schema.definitions.some((one) => (one as { readonly people?: boolean }).people);
  const also = options.profilePeople && options.profilePeople.size > 0 ? options.profilePeople : undefined;
  const fresh = stored === null && persisted.length === 0;
  let people: Awaited<ReturnType<typeof profilePeopleOver<S>>> | undefined;
  let seeded: GraphSnapshot | undefined;
  let seededAs: Record<string, string> = {};
  if (fresh) {
    // A first open: nothing kept to rename or write back, and its seed renamed in hand where it holds any.
    if (options.seed && (hasPeople || also)) {
      const parts = { snapshot: options.seed, log: [], epochs: [] };
      const renames = profilePeopleRenames(app.schema, parts);
      seeded = renameProfilePeople(parts, renames, also).parts.snapshot ?? undefined;
      seededAs = Object.fromEntries([...renames].map(([from, { to }]) => [from, to]));
    }
  } else if (hasPeople || also) {
    people = await profilePeopleOver({ app, adapter, scope, version: storedVersion, ...(also ? { also } : {}) }, scope, meta as never, { snapshot: replayed?.snapshot ?? stored, log: persisted, epochs });
  }
  if (people) {
    persisted = [...people.parts.log];
    epochs = [...people.parts.epochs];
    stored = stored && (replayed?.snapshot ? people.renamed(stored) : (people.parts.snapshot ?? stored));
  }
  const peopleMark = people?.mark ?? (fresh && hasPeople ? { renamed: seededAs, done: true as const } : (meta as { profilePeople?: StoredMeta["profilePeople"] } | null)?.profilePeople);

  let snapshot: GraphSnapshot = seeded ?? (people?.parts.snapshot as GraphSnapshot | null | undefined) ?? replayed?.snapshot ?? stored ?? options.seed ?? { nodes: [], edges: [] };
  let migrated: readonly Operation[] = [];
  if (storedVersion < target) {
    const run = migrateSnapshot(app, snapshot, storedVersion);
    snapshot = run.snapshot;
    const head = seq;
    migrated = run.ops.map((op) => ({ ...op, seq: seq++ }));
    await adapter.appendOps?.(scope, migrated, { head });
  }

  /*
   * EACH DECLARATION VERSION BEGINS AN EPOCH (FR-27): a base graph and the
   * seq the log folds onto it from. A new scope begins one at its seed,
   * which was never an operation. A migration run begins one at the graph
   * it left, naming the change, so the log verifies from there and undo
   * does not reach back across it. A store from before epochs begins one
   * at what it holds — from empty, when its whole log folds to it, since
   * then the whole history is proof — and is verifiable from then on.
   * Recorded straight after the migration's ops, before the snapshot: a
   * crash between the two leaves a stale snapshot that verifying finds.
   */
  const at = new Date().toISOString();
  let epoch: Epoch | undefined;
  if (migrated.length > 0) {
    epoch = { seq, base: snapshot, version: target, change: migrated.map((op) => op.intent).join("; "), at };
  } else if (stored === null) {
    epoch = { seq, base: snapshot, version: target, at };
  } else if (epochs.length === 0 && adapter.saveEpochs) {
    /*
     * Adopted once, where it can be kept: folding the whole log and hashing
     * it is the cost of proving a store from before epochs, and an adapter
     * that cannot keep the result would pay it on every open — a page with
     * two thousand talks did, and the gauntlet took five times as long.
     */
    epoch = foldsFromEmpty(app.schema, persisted, stored)
      ? { seq: 0, base: { nodes: [], edges: [] }, version: storedVersion, at }
      : { seq, base: stored, version: storedVersion, at };
  }
  if (epoch) {
    epochs.push(epoch);
    await adapter.saveEpochs?.(scope, epochs);
  }

  /*
   * The store REOPENS WITH ITS HISTORY. The snapshot is the graph; the
   * persisted log (plus the migration run just appended) is how it got
   * there — and it is handed to the store as the live log rather than
   * folded, because the seed was never an operation. What was done in an
   * earlier session is therefore still attributed, still in the activity,
   * and still undoable, which is what "persistence is the op log" means.
   */
  const history: Operation[] = [...persisted, ...migrated];

  /*
   * Ids that cannot collide with an earlier session's. The store's default
   * counter restarts at op1 every open, and an undo names its target BY ID —
   * a second "op1" would make the log ambiguous about what was taken back.
   * A supplied `ids` still wins.
   */
  const taken = new Set(history.map((op) => op.id));
  // Counting the archived ops too (FR-23): their ids are not here to collide with, but they are taken.
  let n = horizon + history.length;
  const ids = () => {
    let id = `op${++n}`;
    while (taken.has(id)) id = `op${++n}`;
    taken.add(id);
    return id;
  };

  /* A starting set given here is the host's word too, and is recorded below rather than assumed. */
  const storeOptions: Partial<StoreOptions<S>> = { ...(options.storeOptions ?? {}) };
  delete (storeOptions as { enabledModules?: unknown }).enabledModules;
  /*
   * THE DAY ITS RULES ARE JUDGED ON is the host's clock, as `now` is below,
   * unless the host pinned one (W-186). Nothing said it: an agent at
   * `graview mcp` and a served store judged "a loan is back by its due date"
   * on no day at all, and saw nothing overdue that the pages listed nine of.
   * Read when asked, so a store open past midnight is judged on the new day.
   */
  const judged = storeOptions.invariantOptions;
  /*
   * AN APP THAT SAYS ITS ZONE IS JUDGED ON ITS OWN DAY (Roadmap
   * f-app-time-zone): the store reads the date in `brand.timeZone`, hands
   * it to every rule, and ticks at that midnight, wherever the server runs.
   */
  const pinned = Boolean(judged?.today || (judged?.context as { today?: unknown } | undefined)?.today);
  /*
   * AND ONE THAT SAYS NONE, ON UTC'S DAY: held as a zone rather than a pinned
   * day, so the store ticks at UTC's midnight and its subscribers hear the
   * day turn (a pinned day never turns, and a served app's overdue loans
   * waited for a restart). The host's own zone is kept as `timeZone` for
   * what is not a rule's day — a Google calendar event's zone — and the
   * rules read the day and instants on UTC's (`appTimeZone: null`,
   * `dayTimeZone`), as a document's own rules do on any host.
   */
  const timeZone = storeOptions.timeZone ?? app.brand?.timeZone ?? (pinned ? undefined : Intl.DateTimeFormat().resolvedOptions().timeZone);
  if (timeZone) (storeOptions as { timeZone?: string }).timeZone = timeZone;
  // The day and the rules' instants are the app's own, from its brand alone, as a page reads them: a zone a host passes is its clock, never the app's day.
  if (storeOptions.appTimeZone === undefined) (storeOptions as { appTimeZone?: string | null }).appTimeZone = app.brand?.timeZone ?? null;
  const store = new Store<S>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    invariants: app.invariants ?? [],
    ...(app.modules ? { modules: app.modules } : {}),
    ...(app.policy ? { policy: app.policy } : {}), ...(app.publishing ? { publishing: app.publishing } : {}), ...(app.tidying ? { tidying: app.tidying } : {}),
    /* The allowlist travels with the declaration, so a deployment enforces
       what the app said an agent was for without being asked to. */
    ...(app.intelligence ? { intelligence: app.intelligence } : {}),
    snapshot,
    log: history,
    epochs,
    ids,
    // A stored history is read back later, so its timestamps are real ones.
    now: () => new Date().toISOString(),
    seatMarks: (me: string) => seatMark(me, idSecret),
    ...storeOptions,
  });

  /*
   * A STORE OPENED TO VERIFY PROVES ITS GRAPH AGAINST ITS LOG (FR-20). A
   * drifted snapshot — a write that landed without its ops, an edit by hand
   * — is replaced by what the log folds to, which is the record, and the
   * opening says what it did. A log that does not fold is not a record to
   * rebuild from: nothing is replaced, and the open refuses.
   */
  const verified = options.verify ? store.verify() : undefined;
  let rebuilt: OpenedStore<S>["rebuilt"];
  if (verified && !verified.ok) {
    let folded: GraphSnapshot;
    try {
      const from = store.log.lastEpoch();
      folded = store.log.fold(app.schema, { validate: options.storeOptions?.validate ?? true, ...(from ? { from } : {}) }).snapshot();
    } catch {
      throw new Error(`graview ship: "${scope}" does not verify, and its log cannot be rebuilt from. ${verified.reason} Nothing was rebuilt.`);
    }
    store.graph.load(folded as never);
    rebuilt = {
      from: verified.actual,
      to: verified.expected,
      ...(verified.divergedAfter !== undefined ? { divergedAfter: verified.divergedAfter } : {}),
    };
  }

  /*
   * Write at open only when opening CHANGED something — a fresh scope, a
   * rebuild or a migration run. A store opens over records that no longer
   * fit and holds them exactly as stored (FR-28); writing them straight back
   * would only churn the file, and `store.findings()` is how a host hears
   * about them.
   */
  /*
   * Writes are SERIALIZED: a second diff's ops never land before the
   * first's snapshot, and a failure is reported rather than swallowed —
   * an app that thinks it persisted and did not is the worst quiet state.
   */
  /*
   * A WRITE AT OPEN THAT FAILS IS REPORTED as a later one is, and the store
   * opens on what it holds. WebKit keeps 5 MB of localStorage an origin
   * and counts each character twice, so a 2.8 MB seed did not fit: the
   * open threw, the page's top-level await rejected, and Safari drew an
   * empty page and said nothing anywhere.
   */
  try {
    if (stored === null || migrated.length > 0 || rebuilt || replayed?.folded) await adapter.save(scope, store.snapshot());
    // Stamped for the checkpoint it begins at: snapshot format 2 when that lies past what stood published, which a build before it would misread.
    await adapter.saveMeta?.(scope, { version: target, ...formatStamp(store.log.horizonEpoch()), ...(peopleMark ? { profilePeople: peopleMark } : {}), idSecret });
  } catch (error) {
    report(error);
  }
  let writing: Promise<void> = Promise.resolve();
  /*
   * WHAT A CHANGE TOUCHED IS WHAT IS SAVED (Graview HQ
   * feature:f-live-write-costs-what-it-touches): an adapter that can save
   * part of the graph (`saveTouched`) is handed the records and links each
   * change wrote and took out, not the whole graph again. The whole graph
   * is saved where that cannot be said: the first change after the open
   * (what is stored may not be what the store opened on), a change the
   * store did not say row by row, one that put a record back where it
   * stood among the rest, and the change after a save that failed.
   */
  let first = true;
  let failed = false;
  let order = store.graph.orderMoves;
  /*
   * Each change counted as it is told, and the count a whole save reached
   * when it read the graph: the graph it saved already holds every change
   * told by then, so their rows are not saved again on top of it.
   */
  let told = 0;
  let wholeThrough = 0;
  const unsubscribe = store.subscribe((diff, ops, touched) => {
    // The day turning (`store.tick`) changes no record: nothing to write.
    if (ops.length === 0 && isEmptyDiff(diff as never)) return;
    const reordered = store.graph.orderMoves !== order;
    order = store.graph.orderMoves;
    const change: TouchedChange | undefined = adapter.saveTouched && touched && !first && !reordered ? (touched as TouchedChange) : undefined;
    first = false;
    const number = ++told;
    const stamped = ops.map((op) => ({ ...op, seq: seq++ }));
    /*
     * KEPT BEFORE `apply` RETURNS. The adapter's own write lands on the
     * chain below, a transaction later in IndexedDB, and a page that
     * navigates first would lose the op: the journal is written now,
     * synchronously, and the next open replays what the write did not land.
     */
    try {
      adapter.journal?.(scope, stamped);
    } catch (error) {
      report(error);
    }
    writing = writing
      .then(async () => {
        /*
         * ONE WRITER (compare-and-set): the head this store last knew goes
         * with the ops, and an adapter that finds its log moved — another
         * process, another tab — refuses them with `LogHeadMovedError`,
         * reported, rather than interleave two histories. Nothing after it
         * is written: this store is no longer the scope's writer.
         */
        if (stamped.length > 0) await adapter.appendOps?.(scope, stamped, { head: stamped[0]!.seq });
        if (change && !failed) {
          if (number > wholeThrough) await adapter.saveTouched!(scope, change);
        } else {
          wholeThrough = told;
          await adapter.save(scope, store.snapshot());
        }
        failed = false;
        // What a change reached past the fan-out limit, judged once it is saved (docs/larger-apps.md, D13).
        sweepSoon();
      })
      .catch((error: unknown) => {
        failed = true;
        report(error);
      });
  });

  /*
   * WHAT IS STILL BEING CHECKED, JUDGED BETWEEN CHANGES (docs/larger-apps.md,
   * D13): a fan-out limit's worth at a time, each after the last, until
   * nothing is left, so a large change's dependents are judged soon without
   * one long pause.
   */
  let sweeping = false;
  let closed = false;
  function sweepSoon(): void {
    if (sweeping || !store.checking()) return;
    sweeping = true;
    setTimeout(() => {
      sweeping = false;
      if (closed || !store.checking()) return;
      store.sweep();
      sweepSoon();
    }, 0);
  }

  // The day turning judges the rules that read the clock again (FR-176).
  const stopDays = options.tick === false ? () => {} : tickEachDay(store);
  // And a sight that reads the clock moves at each instant it flips (Graview HQ feature:f-sights-say-a-control-plane).
  const stopSights = options.tick === false ? () => {} : tickEachSightFlip(store);
  const stopTicking = () => {
    stopDays();
    stopSights();
  };

  /* The host's word on modules, recorded where it changes the log's (FR-12). */
  const enabledModules = options.enabledModules ?? options.storeOptions?.enabledModules;
  if (enabledModules !== undefined) store.setEnabledModules(enabledModules);
  // A full export of this store reads what a normal open did not load (FR-23).
  const loadArchive = adapter.loadArchive?.bind(adapter);
  if (loadArchive) rememberArchive(store, () => loadArchive(scope));

  if (options.friction) attachFriction(store, frictionSinkTo(options.friction));

  return {
    store,
    migrated,
    ...(people && (people.run.count.records > 0 || people.run.linked.size > 0) ? { profilePeople: people.run } : {}),
    ...(epoch ? { epoch } : {}),
    ...(verified ? { verified } : {}),
    ...(rebuilt ? { rebuilt } : {}),
    flush: () => writing,
    close: () => {
      closed = true;
      unsubscribe();
      stopTicking();
    },
    compact: (compactOptions) => {
      /*
       * On the write chain, after every write accepted so far, and ARCHIVE
       * FIRST: the adapter moves what is behind the checkpoint before the
       * store lets go of it, so a failed write leaves a whole log on disk
       * and a whole log in memory, never an archive that is missing ops.
       */
      const done = writing.then(async (): Promise<Compaction> => {
        if (!adapter.compact || !adapter.loadArchive) {
          throw new Error(
            `The ${adapter.name} adapter keeps no archive, so its log cannot be compacted behind an undo horizon. ` +
              "It keeps no epochs either, and a checkpoint is one: compaction is for an adapter that keeps both, as the memory, file and SQL adapters do.",
          );
        }
        const made = store.checkpoint(compactOptions);
        if (!made) return { horizon: store.log.horizon, archived: 0, changed: { upserted: [], removed: [] } };
        const changed = changedBetween(store.log.horizonEpoch()?.base as GraphSnapshot | undefined, made.base as GraphSnapshot);
        /*
         * STAMPED SO AN OLDER BUILD REFUSES WHAT IT WOULD MISREAD (FR-31): a checkpoint past what stood published is
         * snapshot format 2, whose meta is written before the checkpoint lands, and one that is not, after — so a write
         * that fails between them leaves a store at most stamped newer than it is, never older.
         */
        const stamp = { version: target, ...formatStamp(made), ...(peopleMark ? { profilePeople: peopleMark } : {}), idSecret };
        const newer = stamp.formats.snapshot > 1;
        if (newer) await adapter.saveMeta?.(scope, stamp);
        await adapter.compact(scope, made);
        if (!newer) await adapter.saveMeta?.(scope, stamp);
        const archived = store.compact(made);
        return { horizon: store.log.horizon, archived: archived.ops.length, checkpoint: made, changed };
      });
      writing = done.then(
        () => undefined,
        () => undefined,
      );
      return done;
    },
  };
}

/**
 * WHAT THE JOURNAL KEPT AND THE ADAPTER'S WRITE DID NOT LAND (the page
 * left first) is put back, each op once: the ops the log does not hold,
 * by id, are appended to it, and the ops the stored snapshot does not
 * reflect, by seq, are folded onto it (onto the seed, for a scope whose
 * first snapshot never landed) as the log folds each. Answers nothing
 * when there was nothing to put back. An op that will not fold is
 * reported and left in the journal, and nothing is appended without the
 * graph it made.
 */
async function replayJournal<S extends AnySchema>(
  options: OpenStoreOptions<S>,
  scope: string,
  stored: GraphSnapshot | null,
  logged: readonly Operation[],
  report: (error: unknown) => void,
): Promise<{ readonly log: Operation[]; readonly snapshot?: GraphSnapshot; readonly folded: boolean } | undefined> {
  const { adapter, app } = options;
  const journal = await adapter.loadJournal?.(scope);
  if (!journal || journal.ops.length === 0) return undefined;
  const held = new Set(logged.map((op) => op.id));
  const unlogged = journal.ops.filter((op) => !held.has(op.id));
  const unfolded = journal.ops.filter((op) => op.seq > journal.through);
  if (unlogged.length === 0 && unfolded.length === 0) return undefined;
  let snapshot: GraphSnapshot | undefined;
  if (unfolded.length > 0) {
    try {
      const base = stored ?? options.seed ?? { nodes: [], edges: [] };
      const graph = Graph.from(app.schema, base as never, { validate: options.storeOptions?.validate ?? true });
      for (const op of unfolded) foldJournaled(graph, op);
      snapshot = graph.snapshot() as GraphSnapshot;
    } catch (error) {
      report(new Error(`graview ship: the ops "${scope}" kept in its journal would not fold onto what it stored, and were not put back: ${String((error as Error)?.message ?? error)}`));
      return undefined;
    }
  }
  if (unlogged.length > 0) {
    const sorted = [...unlogged].sort((a, b) => a.seq - b.seq);
    /*
     * Kept by a writer that lost (another tab appended first): its ops are
     * not this log's next ones, so nothing of the journal is put back, and
     * the store opens on what the log and the snapshot hold.
     */
    const lost = await adapter.appendOps?.(scope, sorted, { head: sorted[0]!.seq }).catch((error: unknown) => (error instanceof LogHeadMovedError ? (report(error), true) : Promise.reject(error)));
    if (lost) return undefined;
  }
  const log = [...logged, ...unlogged].sort((a, b) => a.seq - b.seq);
  return { log, ...(snapshot ? { snapshot } : {}), folded: snapshot !== undefined };
}

/** One op folded as `OperationLog.fold` lands each: an undo puts back what was there, and a write an older declaration accepted is held as written. */
function foldJournaled<S extends AnySchema>(graph: Graph<S>, op: Operation): void {
  if (op.undoes !== undefined) graph.applyPrimitives(op.primitives, { restoring: true });
  else {
    try {
      graph.applyPrimitives(op.primitives);
    } catch {
      graph.applyPrimitives(op.primitives, { restoring: true });
    }
  }
  // What it wrote says when, and who, as the store that made it said (`createdAt`, `updatedAt`).
  graph.touch(op);
}

/** Whether a log with no epochs folds from empty to exactly what is stored. */
function foldsFromEmpty(schema: AnySchema, ops: readonly Operation[], stored: GraphSnapshot): boolean {
  try {
    return snapshotHash(OperationLog.from(ops).fold(schema).snapshot()) === snapshotHash(stored);
  } catch {
    return false;
  }
}
