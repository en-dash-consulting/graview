import { spellingOf } from "../mutations/act-spelling.js";
import { argumentMeaning, writtenField } from "../ops/kept-call.js";
import { HELD_BEHIND } from "../ops/held-behind.js";
import { undoneIn, type OperationLog } from "../ops/log.js";
import { anyBound } from "../touches-said.js";
import type { MutationCall } from "../mutations/types.js";
import type { Operation } from "../ops/types.js";
import type { AnySchema } from "../schema/schema.js";
import type { Store } from "../store.js";
import { decodeKey, decodeNumber, encodeNumber } from "./key.js";
import { layout } from "./layouts.js";
import type { Pending } from "./kept.js";

/*
 * THE SUGGESTIONS A PORT KEEPS BY KEY (Graview HQ
 * feature:f-port-votes-and-suggestions). A suggestion lives in the log,
 * which an act on the port does not hold: its working set is records. So
 * each op that a suggestion's reading needs is kept under the suggestion as
 * it is written (`S`), and a vote, an accept or a decline reads those ops by
 * key and hands them to the store it runs on, which reads them as the
 * memory store reads its log: what waits, who may see it, the votes on it.
 * And since the app's own actor is held to what people declined, each op
 * that may say no to a change is kept under what the change names (`Sd`),
 * so whoever makes a suggestion on its own is held to them as in memory.
 */

const EMPTY = new Uint8Array(0);
const decoder = new TextDecoder();
/** The longest text a decline is kept under whole: a longer one is kept under its beginning, which reads a few more ops and misses none. */
const MOST_NAMED = 256;

/** The ops of each batch this group has written so far, while a suggestion's batch may hold others (a proposal asked beside an act). A gesture is committed in one group, as an act's always is: an import that replays a log through `commitOps` hands each gesture whole. */
const BATCHES = new WeakMap<Pending, Map<string, { readonly ops: Operation[]; readonly suggestions: string[] }>>();
/** The most texts one op is kept under for its declines: a change that names more is still found by the first, which every call of the same meaning names too. */
const MOST_NAMES = 64;

/** The suggestions an op already written is read for: its own, where it suggests, and those it answers. */
function readFor(pending: Pending, id: string): string[] {
  return pending.scan(layout.S.readForOp(id)).map(([key]) => decodeKey(key)[2] as string);
}

/** The suggestions these ops, already written, are read for. */
export function suggestionsOf(pending: Pending, ids: readonly string[]): Set<string> {
  const found = new Set<string>();
  for (const id of ids) for (const suggestion of readFor(pending, id)) found.add(suggestion);
  return found;
}

/** An op already written, by its id. */
export function opById(pending: Pending, id: string): Operation | undefined {
  const seq = pending.get(layout.S.seqOf(id));
  const value = seq === undefined ? undefined : pending.get(layout.log.entry(decodeNumber(seq)));
  return value === undefined ? undefined : (JSON.parse(decoder.decode(value)) as Operation);
}

/** Every string a value holds, cut to what a key is kept under; long text, given whole or kept as the field a splice wrote, as its hash too (`argumentMeaning`). */
function namedIn(value: unknown, into: Set<string>): Set<string> {
  if (typeof value === "string") for (const one of namesOfText(value)) into.add(one);
  else if (Array.isArray(value)) for (const one of value) namedIn(one, into);
  else if (value && typeof value === "object") for (const one of Object.values(value)) namedIn(one, into);
  return into;
}

/** What one text is kept under: itself, cut, and for long text its meaning as well; a text kept as `WRITTEN` by its meaning alone. */
function namesOfText(value: string): readonly string[] {
  const meant = argumentMeaning(value);
  if (meant === value) return [value.slice(0, MOST_NAMED)];
  return writtenField(value) !== undefined ? [String(meant)] : [String(meant), value.slice(0, MOST_NAMED)];
}

/** An act's name, as a text a decline is kept under, which no record is: a value that happens to read so only reads a few more ops. */
const actNamed = (name: string): string => `act ${spellingOf(name)}`;

/** What the calls of a change say, as a decline of it is kept under: each act's name, and every text its arguments hold. */
function callsNamed(op: Pick<Operation, "mutation" | "suggests">, into = new Set<string>()): Set<string> {
  for (const call of [...(op.mutation ? [op.mutation] : []), ...(op.suggests ?? [])]) {
    into.add(actNamed(call.name));
    namedIn(call.args, into);
  }
  return into;
}

/**
 * KEEP AN OP UNDER THE SUGGESTIONS IT IS READ FOR, as it is written: a
 * suggestion under itself, a vote under the one it is on, a change under
 * the one its lineage says it accepts, an op of a suggestion's own batch
 * under it, and an undo under every suggestion the op it takes back is kept
 * under — a decline, a vote withdrawn by undo, an accept taken back, and an
 * undo of any of those. A stop (a decline that says not to suggest that
 * kind again) also marks the suggestion it declined, whose ops every
 * suggestion's reading needs. And an op that may say no to a change — an
 * undo, with the op it takes back, and a person's op that makes or breaks
 * a link — under what that change names (`Sd`).
 */
export function keepForSuggestions(pending: Pending, op: Operation): void {
  const under = new Set<string>();
  if (op.suggests) under.add(op.id);
  if (op.vote) under.add(op.vote.suggestion);
  if (op.lineage?.suggestion !== undefined && !op.suggests) under.add(op.lineage.suggestion);
  // A suggestion's batch is taken back whole when it is declined: every op of it is read with it.
  let batches = BATCHES.get(pending);
  if (!batches) BATCHES.set(pending, (batches = new Map()));
  let batch = batches.get(op.batch);
  if (!batch) {
    const made = (batch = { ops: [], suggestions: [] });
    batches.set(op.batch, made);
    pending.putBackWith(() => batches.get(op.batch) === made && batches.delete(op.batch));
  }
  // What this group keeps of the batch and its ops in memory goes back with the keys where the change is refused (`Pending.try`).
  const kept = batch;
  const lengths = { ops: kept.ops.length, suggestions: kept.suggestions.length };
  pending.putBackWith(() => {
    kept.ops.length = lengths.ops;
    kept.suggestions.length = lengths.suggestions;
  });
  if (op.suggests) {
    batch.suggestions.push(op.id);
    for (const before of batch.ops) file(pending, before, op.id);
  }
  batch.ops.push(op);
  for (const suggestion of batch.suggestions) under.add(suggestion);
  if (op.undoes !== undefined) for (const suggestion of readFor(pending, op.undoes)) under.add(suggestion);
  for (const suggestion of under) file(pending, op, suggestion);
  // Found by its id later only where a suggestion or a decline may name it: an op of a suggestion's, and an undo, which an undo may take back in turn.
  if (under.size > 0 || op.undoes !== undefined) {
    pending.put(layout.S.seqOf(op.id), encodeNumber(op.seq));
    pin(pending, op.seq);
  }
  let written = WRITTEN.get(pending);
  if (!written) WRITTEN.set(pending, (written = new Map()));
  const was = written.get(op.id);
  written.set(op.id, op);
  pending.putBackWith(() => (was === undefined ? written.delete(op.id) : written.set(op.id, was)));
  if (op.undoes !== undefined) markStop(pending, op);
  keepSuggestionNamed(pending, op);
  keepForDeclines(pending, op);
}

/** The most undos of undos a stop is looked for beneath. */
const MOST_UNDONE = 64;

/**
 * A STOP MARKED WHILE IT STANDS: an undo that is a stop marks the suggestion
 * it declined (`Ss`); an undo of the stop lets it go, as the memory store
 * reads it (`declinesIn`: an undone stop stops nothing, and what it held
 * back waits again), and an undo of that marks it again. So the ops of a
 * stop taken back are no longer read with every suggestion's.
 */
function markStop(pending: Pending, op: Operation): void {
  let at: Operation | undefined = op;
  for (let depth = 0; at?.undoes !== undefined && depth < MOST_UNDONE; depth++) {
    if (at.lineage?.stopsKind === true && readFor(pending, at.undoes).includes(at.undoes)) {
      if (depth % 2 === 0) pending.put(layout.S.stop(at.undoes), EMPTY);
      else pending.delete(layout.S.stop(at.undoes));
      return;
    }
    at = targetOf(pending, at.undoes);
  }
}

/**
 * THE GESTURE AN IMPORT GOES ON WITH: where the ops handed begin part way
 * through a gesture an earlier call wrote (`commitOps` handed one gesture
 * across two calls), that gesture's ops so far, read back from the log
 * before `op`, so a suggestion among them files the ops after it, and one
 * after them files the ops before it, as one call would have.
 */
export function goOnWithGesture(pending: Pending, op: Operation): void {
  let batches = BATCHES.get(pending);
  if (batches?.has(op.batch)) return;
  const before: Operation[] = [];
  for (let seq = op.seq - 1; seq >= 0; seq--) {
    const value = pending.get(layout.log.entry(seq));
    const one = value === undefined ? undefined : (JSON.parse(decoder.decode(value)) as Operation);
    if (one?.batch !== op.batch) break;
    before.unshift(one);
  }
  if (before.length === 0) return;
  if (!batches) BATCHES.set(pending, (batches = new Map()));
  batches.set(op.batch, { ops: before, suggestions: before.filter((one) => one.suggests).map((one) => one.id) });
}

/** The ops this group has written so far, by id: an undo's target may be among them. */
const WRITTEN = new WeakMap<Pending, Map<string, Operation>>();

/** Where an undo written in this group finds an op it takes back that no suggestion keeps: the log from the undo horizon, as the undo itself read it. */
const TARGETS = new WeakMap<Pending, (id: string) => Operation | undefined>();

/** Says where this group's undos find the ops they take back (`TARGETS`). */
export function findTargetsIn(pending: Pending, find: (id: string) => Operation | undefined): void {
  TARGETS.set(pending, find);
}

/** The op an undo takes back: written in this group, kept by its id, or in the log from the undo horizon. */
function targetOf(pending: Pending, id: string): Operation | undefined {
  return WRITTEN.get(pending)?.get(id) ?? opById(pending, id) ?? TARGETS.get(pending)?.(id);
}

/** An op's seq that a key of S names, kept under `Sp` (format 2): a trim of the log keeps the op in place, so what names it still reads it by key. */
function pin(pending: Pending, seq: number): void {
  pending.put(layout.S.pinned(seq), EMPTY);
}

function file(pending: Pending, op: Operation, suggestion: string): void {
  pending.put(layout.S.entry(suggestion, op.seq), EMPTY);
  pin(pending, op.seq);
  pending.put(layout.S.readFor(op.id, suggestion), EMPTY);
}

/** What a decline or a suggestion is kept under of what its calls name: every act's name, and the first `MOST_NAMES` of the rest. */
function keptNames(named: ReadonlySet<string>): string[] {
  return [...[...named].filter((one) => one.startsWith("act ")), ...[...named].filter((one) => !one.startsWith("act ")).slice(0, MOST_NAMES)];
}

/** A suggestion kept under what its calls name, as the same calls asked again name it (`waitingLike`). */
function keepSuggestionNamed(pending: Pending, op: Operation): void {
  if (!op.suggests) return;
  for (const one of keptNames(callsNamed({ mutation: null, suggests: op.suggests }))) pending.put(layout.S.named(one, op.id), EMPTY);
}

/** The most suggestions `waitingLike` hands back: past them, none, and the change is proposed again rather than every one of them read. */
const MOST_LIKE = 32;

/**
 * THE SUGGESTIONS THAT MAY BE THESE CALLS ASKED AGAIN: those kept under
 * every text the calls name, read as keys, those that name a record before
 * an act's name, which more suggestions share. A suggestion
 * of the same calls is kept under the same texts; one that means the same
 * spelled otherwise may be missed, and is asked again as a new one, as
 * are the same calls when more than `MOST_LIKE` suggestions share their
 * texts.
 */
export function waitingLike(pending: Pending, calls: readonly MutationCall[]): Set<string> {
  const names = keptNames(callsNamed({ mutation: null, suggests: calls }));
  // The texts that are no act's name first: fewer suggestions name a record than an act.
  names.sort((a, b) => Number(a.startsWith("act ")) - Number(b.startsWith("act ")));
  let found: Set<string> | undefined;
  for (const one of names) {
    const under = new Set(pending.scan(layout.S.namedBy(one)).map(([key]) => decodeKey(key)[2] as string));
    found = found ? new Set([...found].filter((id) => under.has(id))) : under;
    if (found.size === 0) break;
  }
  return found && found.size <= MOST_LIKE ? found : new Set();
}

/** An op that may say no to a change, kept under what the change names, with the op it takes back (`declinesIn` reads both). */
function keepForDeclines(pending: Pending, op: Operation): void {
  const named = new Set<string>();
  const seqs = [op.seq];
  if (op.undoes !== undefined) {
    // What its target was kept under, for an undo of an undo; else what the target's calls say.
    const kept = pending.scan(layout.S.declineNamesOf(op.undoes)).map(([key]) => decodeKey(key)[2] as string);
    const target = targetOf(pending, op.undoes);
    if (target) seqs.push(target.seq);
    for (const one of kept) named.add(one);
    if (target) callsNamed(target, named);
  } else if (op.author.kind === "human") {
    for (const primitive of op.primitives) if (primitive.op === "add-edge" || primitive.op === "remove-edge") for (const end of [primitive.edge.from, primitive.edge.to]) named.add(end.slice(0, MOST_NAMED));
  }
  // Every act's name, whatever else is cut: a call declined alone is found by its act (`declinesIn` declines each call of a suggestion too).
  for (const one of keptNames(named)) {
    for (const seq of seqs) pending.put(layout.S.decline(one, seq), EMPTY);
    pending.put(layout.S.declineName(op.id, one), EMPTY);
  }
  if (named.size > 0) for (const seq of seqs) pin(pending, seq);
  // One whose texts were cut is kept under the cut too, so a change that names a text it lost still finds it (`declinesMaking`).
  if ([...named].filter((one) => !one.startsWith("act ")).length > MOST_NAMES) for (const seq of seqs) pending.put(layout.S.decline(CUT, seq), EMPTY);
}

/** What a decline whose texts were cut is kept under besides them: no act's name, nor a text a record says. */
const CUT = "\u0000cut";

/** Every string a value holds, each as the names it may be kept under. */
function namedTexts(value: unknown, into: (readonly string[])[]): (readonly string[])[] {
  if (typeof value === "string") into.push(namesOfText(value));
  else if (Array.isArray(value)) for (const one of value) namedTexts(one, into);
  else if (value && typeof value === "object") for (const one of Object.values(value)) namedTexts(one, into);
  return into;
}

/** The seqs kept under a text that may decline a change. */
const declineSeqs = (pending: Pending, named: string): Set<number> => new Set(pending.scan(layout.S.declinesOf(named)).map(([key]) => decodeKey(key)[2] as number));

/**
 * THE OPS THAT MAY DECLINE A CHANGE MADE ON ITS OWN, by seq: for each of its
 * calls, those kept under every text the call's arguments say, but for the
 * id of a record a call makes, which is minted afresh each time (a decline
 * of a call meaning the same says each of them: `meaningKey`), and every
 * one whose texts were cut; or, where the arguments
 * say no text, under its act's name. Not every decline of the act, which
 * grows with every undo a person makes of it.
 */
function declinesMaking(pending: Pending, calls: readonly MutationCall[]): Set<number> {
  const found = new Set<number>();
  for (const call of calls) {
    const args = (call.args ?? {}) as Record<string, unknown>;
    const { id: _id, ...rest } = args;
    // Each text by any name it is kept under: long text by its meaning, or cut as a decline kept before that was (`namesOfText`).
    const texts = [...namedTexts(rest, [])];
    if (texts.length === 0) {
      for (const seq of declineSeqs(pending, actNamed(call.name))) found.add(seq);
      continue;
    }
    let both: Set<number> | undefined;
    for (const names of texts) {
      const under = new Set(names.flatMap((one) => [...declineSeqs(pending, one)]));
      both = both ? new Set([...both].filter((seq) => under.has(seq))) : under;
      if (both.size === 0) break;
    }
    for (const seq of both ?? []) found.add(seq);
  }
  // Every decline whose texts were cut, whatever act it was of: a link a person broke is kept under no act, and a call of another act may mean the same.
  if (calls.length > 0) for (const seq of declineSeqs(pending, CUT)) found.add(seq);
  return found;
}

/**
 * THE OPS THESE SUGGESTIONS' READING NEEDS, oldest first: each one's own op
 * and every op kept under it, and those of every suggestion a stop
 * declined, read by key and none at or past `below` (the seq the store they
 * are handed to begins its own log at). With `declines`, also every op that
 * may say no to what their calls name.
 */
export function suggestionOps(pending: Pending, suggestions: Iterable<string>, below: number, options: { readonly declines?: boolean; readonly calls?: readonly MutationCall[]; readonly stops?: boolean; readonly most?: number; readonly beyond?: () => never } = {}): Operation[] {
  const asked = new Set(suggestions);
  const making = options.calls ?? [];
  if (asked.size === 0 && making.length === 0) return [];
  const named = new Set(asked);
  // What a stop held back is read with every suggestion's reading, and with what the app's own actor makes on its own.
  if (asked.size > 0 || options.stops) for (const [key] of pending.scan(layout.S.stops())) named.add(decodeKey(key)[1] as string);
  const seqs = new Set<number>();
  for (const suggestion of named) for (const [key] of pending.scan(layout.S.of(suggestion))) seqs.add(decodeKey(key)[2] as number);
  // What is read is held to the most one act may read (`actBytes`): past it, the act is refused rather than read further.
  let bytes = 0;
  const counted = new Set<number>();
  const read = (wanted: Iterable<number>): Operation[] => {
    const seqs = [...wanted].filter((seq) => seq < below).sort((a, b) => a - b);
    return pending.getMany(seqs.map((seq) => layout.log.entry(seq))).flatMap((value, at) => {
      if (value === undefined) return [];
      if (!counted.has(seqs[at]!)) {
        counted.add(seqs[at]!);
        bytes += value.length;
      }
      if (options.most !== undefined && bytes > options.most) options.beyond?.();
      return [JSON.parse(decoder.decode(value)) as Operation];
    });
  };
  if (!options.declines) return read(seqs);
  const calls = new Set<string>();
  for (const op of read(seqs)) if (op.suggests && asked.has(op.id)) callsNamed(op, calls);
  // A change made on its own, not answering a suggestion: what its calls name.
  const before = new Set(seqs);
  for (const one of calls) for (const [key] of pending.scan(layout.S.declinesOf(one))) seqs.add(decodeKey(key)[2] as number);
  // A change made on its own, not answering a suggestion: the declines that may be of its calls.
  if (making.length > 0) for (const seq of declinesMaking(pending, making)) seqs.add(seq);
  // A suggestion declined that way is read whole: what of it a person accepted first was not declined (`declinesIn`).
  const found = read([...seqs].filter((seq) => !before.has(seq)));
  for (const op of found) if (op.suggests && !named.has(op.id)) for (const [key] of pending.scan(layout.S.of(op.id))) seqs.add(decodeKey(key)[2] as number);
  return read(seqs);
}

/**
 * An op as a store that holds it behind its horizon is handed it: its links
 * made and broken (what a decline of a link reads), and none of what it
 * wrote to records, which the store's graph already is and no reader of who
 * wrote a field may take for the last word. A trim of the log keeps an op
 * S names behind its horizon in this form (`trimLog`), but a suggestion's
 * own: it is all any reader of it there takes. What one act may read
 * (`actBytes`) counts the bytes kept, so such an op counts fewer there.
 */
export function heldOp(op: Operation): Operation {
  // Nor what modules it turned on or what it published: the store reads those as the log last said them, which its own ops and the epoch say.
  const { inverse: _inverse, enabledModules: _modules, publishedThrough: _published, ...rest } = op;
  return { ...rest, primitives: op.primitives.filter((primitive) => primitive.op === "add-edge" || primitive.op === "remove-edge") };
}

const WALKS = ["out", "in", "outEdges", "inEdges", "neighbors"] as const;
const PORTS_SAY = ["personBoundTo", "hasPersonSeats"] as const;

/**
 * HAND A STORE THE OPS BEHIND ITS LOG'S HORIZON THAT A SUGGESTION'S READING
 * NEEDS: every read of its log — its ops, those from a seq, one by id, a
 * batch's, which are undone — finds them in their place before its own, as
 * a whole log holds them. Nothing folds them: the store's graph is the
 * working set's, as it was opened. A rehearsal of it (what a vote asks
 * before the app's own actor makes a suggestion that reached
 * `autoAcceptAt`, and what a permission asks of a seat whose person is not
 * made yet) copies the working set, which is no read of the whole app, and
 * is handed them too; what the rehearsal reads and walks is the act's own
 * read (`walked`), so one that read past the working set runs again.
 */
export function holdBehind(store: Store<AnySchema>, held: readonly Operation[], walked: (id: string) => void, options: { readonly rehearse?: boolean } = {}): void {
  // A proposal is rehearsed whatever the log holds behind its horizon: its calls judged on a copy of the working set (Graview HQ feature:f-port-suggestions-follow-ups).
  if (held.length === 0 && !options.rehearse) return;
  const ops = held.map(heldOp);
  if (ops.length > 0) hold(store.log, ops);
  const rehearse = store.rehearsal;
  (store as { rehearsal: Store<AnySchema>["rehearsal"] }).rehearsal = function (this: Store<AnySchema>) {
    const graph = this.graph as unknown as Record<string, unknown> & { tracking?: unknown };
    const tracking = graph.tracking;
    graph.tracking = undefined;
    let twin: Store<AnySchema>;
    try {
      twin = bare(this.log, () => rehearse.call(this));
      if (ops.length > 0) hold(twin.log, ops);
      // Who a seat is bound to is the port's to say, as on the store it copies.
      const said = twin.graph as unknown as Record<string, unknown>;
      for (const name of PORTS_SAY) if (Object.hasOwn(graph, name)) said[name] = graph[name];
      // Its rules judged once whole, and whom each seat was bound to read once, as the store it copies was: not the rehearsal's own reads.
      twin.violations();
      anyBound(twin as never);
    } finally {
      graph.tracking = tracking;
    }
    const copy = twin.graph as unknown as Record<string, unknown> & { tracking?: unknown };
    for (const name of WALKS) {
      const own = (copy[name] as (id: string, ...rest: unknown[]) => unknown).bind(copy);
      copy[name] = (id: string, ...rest: unknown[]) => (walked(id), own(id, ...rest));
    }
    // What it reads is what the act read.
    copy.tracking = tracking;
    return twin;
  };
}

/** The log's own reads, kept while it holds ops behind its horizon. */
const OWN = new WeakMap<OperationLog, { readonly ops: () => readonly Operation[] }>();

/** What `run` reads of the log as the log alone holds it: what a copy of it is made from. */
function bare<T>(log: OperationLog, run: () => T): T {
  const own = OWN.get(log);
  if (!own) return run();
  const all = log.all;
  Object.assign(log, { all: own.ops });
  try {
    return run();
  } finally {
    Object.assign(log, { all });
  }
}

function hold(log: OperationLog, ops: readonly Operation[]): void {
  const own = { get: log.get.bind(log), opsInBatch: log.opsInBatch.bind(log), opsFrom: log.opsFrom.bind(log), ops: (): readonly Operation[] => own.opsFrom(log.horizon) };
  OWN.set(log, own);
  const byId = new Map(ops.map((op) => [op.id, op]));
  // One array for as long as the log's own ops stand as they were: what a seat's served log is kept against.
  let joined: { readonly length: number; readonly last: Operation | undefined; readonly ops: readonly Operation[] } | undefined;
  const all = (): readonly Operation[] => {
    const mine = own.ops();
    if (joined?.length !== mine.length || joined.last !== mine.at(-1)) joined = { length: mine.length, last: mine.at(-1), ops: [...ops, ...mine] };
    return joined.ops;
  };
  Object.assign(log, {
    [HELD_BEHIND]: ops.length,
    all,
    opsFrom: (seq: number) => (seq <= log.horizon ? [...ops.filter((op) => op.seq >= seq), ...own.ops()] : own.opsFrom(seq)),
    get: (id: string) => own.get(id) ?? byId.get(id),
    opsInBatch: (batch: string) => [...ops.filter((op) => op.batch === batch), ...own.opsInBatch(batch)],
    undoneIds: () => undoneIn(all()),
  });
}
