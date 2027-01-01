import type { AnyGraphNode, GraphReader } from "../graph/types.js";
import { computedValues } from "../document/computed-values.js";
import { isArchived } from "../graph/archived.js";
import { splicedRecord } from "../graph/primitives.js";
import { PermissionDeniedError } from "../permissions/types.js";
import type { AppendOp, ApplyOptions, PlannedChange, Store } from "../store.js";
import type { KeptBusy } from "../ops/types.js";
import type { DerivesDeclaration } from "../keep-linked.js";
import { labelOf, nounOf, pluralOf } from "../schema/define-node.js";
import { passSaid, recordSaid, refusedSaid } from "./guest-words.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import type { AnyMutationDefinition, MutationCall } from "../mutations/types.js";
import type { Principal } from "../permissions/types.js";
import { seesId } from "../seen.js";
import { relationActName } from "../mutations/derived-names.js";
import { NewerFormatError } from "../format-error.js";
import {
  EMPTY_SYNC_STATE,
  SYNC_STATE_FORMAT,
  systemAuthor,
  type ConflictPolicy,
  type DeletedConflict,
  type LinkResolver,
  type RemoteAck,
  type RemoteLink,
  type RemoteSystem,
  type RemoteWrite,
  type ResourceMapping,
  type SyncConflict,
  type SyncMapping,
  type SyncState,
  type ExistingRecord,
  type GuestsKept,
} from "./types.js";

/** A conflict the engine's policy settled, and the side it took. */
export type SettledConflict = SyncConflict & { readonly took: "ours" | "theirs" };

/**
 * What a run of the engine did, stated as facts rather than a count.
 *
 * Sync is the part of a system people trust least, usually correctly, and a
 * report saying "12 changes" tells you nothing about whether it did the right
 * thing with them.
 */
export interface SyncReport {
  readonly system: string;
  /** Inbound changes applied as ops with a system author. */
  readonly applied: readonly string[];
  /** Inbound changes that were our own write coming back. */
  readonly echoes: readonly string[];
  /**
   * Conflicts waiting for somebody to choose: every one held after this run,
   * not only the ones it found, so an invariant handed them keeps showing a
   * conflict a later pull did not mention again. Empty unless the policy is
   * `report`.
   */
  readonly conflicts: readonly SyncConflict[];
  /** Conflicts this run settled by the engine's policy, and which side it took. */
  readonly resolved: readonly SettledConflict[];
  /** Writes that reached the remote. */
  readonly pushed: readonly string[];
  /** Writes still waiting, because the remote could not be reached. */
  readonly queued: readonly string[];
  /**
   * The remote refused these, or the engine did for it (a record the remote
   * owns, deleted here), or this store refused a change coming in, and the
   * local state is unchanged. A refused delete is said once: the link goes
   * with it, so the next pass does not ask again.
   */
  readonly refused: readonly SyncRefusal[];
  /** Records the remote deleted: removed here through `removeInbound`, or, without one, kept here and no longer synced. */
  readonly gone: readonly string[];
  readonly offline: boolean;
  /**
   * What the transport did to the remote, or found there, said as
   * sentences: "Made 3 properties in Notion: Status, Due and Owner".
   * Absent when it said nothing new.
   */
  readonly said?: readonly string[];
  /**
   * THE SAME SENTENCES, EACH WITH THE KIND IT IS OF
   * (request:notion-said-names-its-source), in the order `said` has them,
   * so a host shows each beside its kind without reading the words: `kind`
   * is the kind of the resource the transport said it of — a Notion
   * connection's data source — and absent for a sentence of the whole
   * connection. Present exactly when `said` is.
   */
  readonly saidBy?: readonly SaidSentence[];
  /**
   * What the remote said when it could not be reached, in its transport's
   * words — a secret it refused, a database not shared — so a host says
   * why rather than only that. Absent when the run reached it.
   */
  readonly problem?: string;
  /**
   * WHOM THE PASS INVITED AND TOOK OFF (Roadmap
   * f-sync-guest-changes-in-history), record by record, for a connection
   * that keeps guests (`SyncOptions.guests`): only writes that reached the
   * remote — one it refused, or the connection held, invited nobody — and
   * the people the record reaches who were left out, and why. Absent when
   * no write said its guests.
   */
  readonly guests?: readonly GuestChange[];
  readonly state: SyncState;
}

/** One sentence of a report's `said`, with the kind it is of, when it is of one. */
export interface SaidSentence {
  readonly kind?: string;
  readonly sentence: string;
}

/** One record's guests as a pass sent them: addresses invited and taken off, sorted, and who was left out. */
export interface GuestChange {
  readonly localId: string;
  readonly invited: readonly string[];
  readonly removed: readonly string[];
  readonly leftOut?: readonly GuestLeftOut[];
}

/**
 * SOMEBODY THE RECORD REACHES WHO WAS NOT INVITED, and why: their Invite
 * me is off (`invite-off`), they have no address (`no-address`), or the
 * record reached is not one of the people the guests are (`not-a-person`).
 */
export interface GuestLeftOut {
  readonly address?: string;
  /** The record of the person (or the thing reached), by our id. */
  readonly person?: string;
  readonly why: "invite-off" | "no-address" | "not-a-person";
}

/**
 * THE GUESTS A CONNECTION KEEPS (Roadmap f-sync-guest-changes-in-history):
 * which of a mapping's fields or relations is the attendees, read as
 * addresses, so a pass can say whom it invited and took off, hold a record
 * over `max`, and keep what it last sent (`SyncState.guests`).
 */
export interface SyncGuests {
  /** Our field or relation kept as the attendees. */
  readonly field: string;
  /** The addresses a value of it says, in our representation: lowercased, once each. */
  addresses(value: unknown): readonly string[];
  /** The record of the person holding an address, when the app has one: said by their name. */
  whose?(address: string): string | undefined;
  /** The field of a person's addresses, so a seat that may not see it is not told them in the history. */
  readonly emails?: string;
  /** Who the record reaches and is not invited, and why. */
  leftOut?(localId: string): readonly GuestLeftOut[];
  /** The most guests one record invites: a write that invites somebody past it is held unsent, and said. */
  readonly max?: number;
  /** Whether the remote mails the guests a write invites, kept with what was sent. */
  readonly notify?: boolean;
}

/** One write's guests on the way out: every address it says, and what changed since both sides last agreed. */
interface Outgoing {
  readonly addresses: readonly string[];
  readonly invited: readonly string[];
  readonly removed: readonly string[];
}

/**
 * One change that did not land, and why. A change coming IN that this
 * store refused (a policy, an invariant, a host's own `admit`) also names
 * the remote record it was, since one new to us has no record here yet:
 * its `localId` is the id it would have had, or empty when the act names
 * none.
 */
export interface SyncRefusal {
  readonly localId: string;
  readonly error: string;
  /** For a change coming in: the remote resource and the record's id there. */
  readonly resource?: string;
  readonly id?: string;
}

export type { SyncConflict } from "./types.js";

/** Everything a mapping keeps in step, its fields and its relations: ours → theirs. */
const keptOf = (mapping: ResourceMapping): Readonly<Record<string, string>> => (mapping.edges ? { ...mapping.fields, ...mapping.edges } : mapping.fields);

/** A relation's value as both sides compare it: the remote ids it reaches, once each, sorted; none is `null`. */
export function edgeValue(ids: unknown): string[] | null {
  const list = Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === "string" && id !== ""))].sort() : typeof ids === "string" && ids !== "" ? [ids] : [];
  return list.length > 0 ? list : null;
}

/** Reads a node's mapped values, in OUR field names — each as both sides compare it, where the mapping says what people type is looser (`normalize`). */
function mappedValues(
  node: Record<string, unknown>,
  mapping: ResourceMapping,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const ours of Object.keys(mapping.fields)) {
    const normalize = mapping.normalize?.[ours];
    values[ours] = normalize ? normalize(node[ours]) : node[ours];
  }
  return values;
}

/**
 * Turns a remote record into our field names AND our representation.
 *
 * Both halves matter. A mapping that only renames ships a field full of
 * nonsense the first time the two systems disagree about what a time is.
 * `all` reads back the fields we only send too: what a push of ours agreed.
 */
function ourFields(
  remote: Readonly<Record<string, unknown>>,
  mapping: ResourceMapping,
  all = false,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [ours, theirs] of Object.entries(keptOf(mapping))) {
    if (!all && mapping.ours?.includes(ours)) continue;
    if (!(theirs in remote)) continue;
    const decode = mapping.decode?.[ours];
    const value = decode ? decode(remote[theirs]) : remote[theirs];
    values[ours] = mapping.edges && ours in mapping.edges ? edgeValue(value) : value;
  }
  return values;
}

function remoteFields(
  values: Record<string, unknown>,
  mapping: ResourceMapping,
  node: Record<string, unknown> = values,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [ours, theirs] of Object.entries(keptOf(mapping))) {
    if (!(ours in values)) continue;
    const encode = mapping.encode?.[ours];
    out[theirs] = encode ? encode(values[ours], node) : values[ours];
  }
  return out;
}

/** A value as a short hash. */
function shortHash(value: unknown): string {
  const text = JSON.stringify(value);
  let one = 0x811c9dc5;
  let two = 0x1000193;
  for (let at = 0; at < text.length; at++) {
    one = Math.imul(one ^ text.charCodeAt(at), 0x01000193) >>> 0;
    two = Math.imul(two ^ text.charCodeAt(text.length - 1 - at), 0x01000193) >>> 0;
  }
  return one.toString(36) + two.toString(36);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** A value as a form leaves it empty: "" and an empty list are no value, as nothing is. */
const blank = (value: unknown) => (value === "" || (Array.isArray(value) && value.length === 0) ? null : value);
/** What the history says of a record kept as Busy that was removed here: gone from this app only. */
const removedHereSaid = (label: string, system: string) => `Removed ${label} from this app only: it stays in ${system}`;
/** Where a conflict is held: by node and field, and a record deleted here by node alone. */
const heldKey = (localId: string, field = "") => `${localId}\u0000${field}`;
const keyOf = (conflict: SyncConflict) => heldKey(conflict.localId, conflict.field);

export interface SyncOptions<S extends AnySchema> {
  readonly store: Store<S>;
  readonly mapping: SyncMapping;
  readonly remote: RemoteSystem;
  /**
   * What a field both sides changed becomes. `report` (the default) holds
   * it — neither side is sent or taken until `resolve` says which stands;
   * `theirs` takes the remote's value through `applyInbound`, as any inbound
   * change lands; `ours` keeps ours and sends it in the same pass. A record
   * deleted here that the remote edited is one too: held under `report`,
   * made again under `theirs` (`createInbound`), deleted there under `ours`.
   * The report says each one it settled, and which side it took.
   */
  readonly conflicts?: ConflictPolicy;
  /**
   * The mutation that writes an inbound change. Required: an inbound change
   * must go through a mutation for the same reason a person's edit does — so
   * it lands in the log with an author, can be undone, and is judged by the
   * invariants. There is no second write path.
   */
  applyInbound(call: {
    readonly localId: string;
    readonly kind: string;
    readonly fields: Readonly<Record<string, unknown>>;
  }): { readonly name: string; readonly args: Record<string, unknown> };
  /**
   * The mutation that removes a record the remote deleted. Absent, the
   * record stays here and stops being synced — it is not sent back as new —
   * and the report says so (`gone`).
   */
  removeInbound?(call: { readonly localId: string; readonly kind: string }): { readonly name: string; readonly args: Record<string, unknown> } | null;
  /**
   * Called for a remote record we have never seen, and to make again one
   * deleted here when its conflict takes theirs. Return null to ignore it.
   */
  createInbound?(change: {
    readonly resource: string;
    readonly id: string;
    readonly fields: Readonly<Record<string, unknown>>;
  }): Made | null;
  /**
   * WHERE A RECORD A RELATION REACHES IS FOUND, by either id: every engine
   * of the app when its relations reach records another engine keeps
   * (`syncLinks`). Absent: this engine's own links.
   */
  readonly links?: LinkResolver;
  /** The act that links a record to another, for a relation the remote linked (`connect-<kind>-<edge>`). Required for a mapping with `edges`. */
  connectInbound?(call: { readonly localId: string; readonly kind: string; readonly edge: string; readonly to: string }): MutationCall | null;
  /** The act that unlinks them, for a link the remote took away (`disconnect-<kind>-<edge>`). Absent: the link stays here. */
  disconnectInbound?(call: { readonly localId: string; readonly kind: string; readonly edge: string; readonly to: string }): MutationCall | readonly MutationCall[] | null;
  /** The guests the connection keeps, when it keeps some (Roadmap f-sync-guest-changes-in-history). */
  readonly guests?: SyncGuests;
  /**
   * THE FIRST RUN SENDS NOTHING: the records that were here before this
   * engine's first pass — with no state kept, every one no link is for —
   * stay unsent, and the first pass says how many. One changed after it
   * goes, as one made after it does. `say` is the sentence for a count of
   * them; `send` sends them after all. A pass that only reads is not one.
   */
  readonly holdExisting?: { readonly send?: boolean; say(count: number): string };
  /**
   * A RECORD SET ASIDE WHOSE COUNTERPART IS DELETED THERE is kept here, with
   * nothing sent for it until it is brought back, when it is made there
   * again: the sentence for each, by its label. Absent: it is removed here,
   * as a live one is. One whose counterpart had left what the sync keeps when
   * it is brought back stays here, not in step while it is out (`left`). Read where the mapping says `aside: "keep"`.
   */
  readonly setAside?: { gone(label: string): string; left(label: string): string; again(label: string): string };
  /** The clock a pass and a sent guest list are stamped with; the runtime's when absent. */
  now?(): Date;
}

/** What one change coming in is, as the acts it lands through: a record made or its fields, and its links. */
/**
 * A RECORD MADE FROM THE REMOTE'S: the act that makes it, with its id among
 * the arguments where the connection minted one, and the acts that follow
 * it in the same batch (`then`) — what the making act does not take, as a
 * date's repeat, given to the record once it is there (FR-230).
 */
export interface Made {
  readonly name: string;
  readonly args: Record<string, unknown>;
  readonly then?: readonly MutationCall[];
}

/** The calls a record is made with: the making act, then what follows it. */
const madeCalls = (made: Made): MutationCall[] => [{ name: made.name, args: made.args }, ...(made.then ?? [])];

interface Inbound {
  readonly localId: string;
  readonly mapping: ResourceMapping;
  /** Our values, fields and relations, as `ourFields` reads them. */
  readonly values: Readonly<Record<string, unknown>>;
  /** The act that makes the record, when it is new here: its fields are in it, what follows it comes next, and its links are made in the same batch. */
  readonly create?: Made;
}

/**
 * ONE PLACE TO FIND A RECORD BY EITHER ID, over every engine added to it:
 * what an app's engines share when their relations reach each other's
 * records (one Notion connection per table, each table's relations to
 * another's pages). Read live, so a record another engine linked a moment
 * ago is found; an id is matched as written, then as Notion writes one
 * (hyphenated, lower case).
 */
export interface SharedLinks extends LinkResolver {
  /** Adds an engine whose links are looked in. */
  add(engine: { linkOf(localId: string): string | undefined; linkedTo(id: string): string | undefined }): void;
}

const hyphenated = (id: string): string | undefined => {
  const hex = id.replace(/-/g, "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(hex) ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` : undefined;
};

export function sharedLinks(): SharedLinks {
  const engines: { linkOf(localId: string): string | undefined; linkedTo(id: string): string | undefined }[] = [];
  const find = (id: string) => {
    for (const engine of engines) {
      const found = engine.linkedTo(id);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return {
    add: (engine) => void (engines.includes(engine) || engines.push(engine)),
    remoteId(localId) {
      for (const engine of engines) {
        const found = engine.linkOf(localId);
        if (found !== undefined) return found;
      }
      return undefined;
    },
    localId(id) {
      const other = hyphenated(id);
      return find(id) ?? (other && other !== id ? find(other) : undefined);
    },
  };
}

/**
 * Two-way sync, on top of the op log rather than beside it.
 *
 * The log gives this a foundation most sync layers lack. Every op already
 * carries who did it and what it wrote, so an inbound change arrives as an
 * ordinary op authored by the system, appears in the activity list beside a
 * person's edits, and is undone like anything else. And because we remember
 * the version the remote produced for each of OUR writes, an echo of our own
 * write is distinguishable from somebody else's change — which is the loop
 * that breaks naive two-way sync.
 *
 * A field both sides changed since they last agreed is decided by the policy
 * the engine was given, and by default it is not decided at all: it is held
 * and reported, and neither value moves until somebody chooses — the same
 * instinct that makes an invariant name its repairs rather than silently
 * applying one.
 */
export class SyncEngine<S extends AnySchema> {
  private state: SyncState;
  private readonly options: SyncOptions<S>;
  private readonly resolver: LinkResolver;
  private reverse?: { readonly links: SyncState["links"]; readonly byId: Map<string, string> };

  constructor(options: SyncOptions<S>, state: SyncState = EMPTY_SYNC_STATE) {
    this.options = options;
    this.resolver = options.links ?? { remoteId: (localId) => this.linkOf(localId), localId: (id) => this.linkedTo(id) };
    // A state a newer build wrote is not run on: its links may say what this build would misread (stability.md §2).
    const format = state.format ?? 1;
    if (!(format <= SYNC_STATE_FORMAT)) throw new NewerFormatError("sync state", format, SYNC_STATE_FORMAT);
    /*
     * LINKED AT THE VERSION THE GRAPH WAS MADE FROM. A graph projected from
     * the remote already holds what the remote holds; without a link, the
     * first run would send every record back as new.
     */
    this.state = { ...state, links: { ...this.seededLinks(), ...state.links } };
  }

  // What to keep between runs, stamped with the format this build writes.
  get snapshot(): SyncState {
    return { ...this.state, format: SYNC_STATE_FORMAT };
  }

  private get policy(): ConflictPolicy {
    return this.options.conflicts ?? "report";
  }

  private mappingFor(kindOrResource: string): ResourceMapping | undefined {
    return this.options.mapping.resources.find(
      (resource) =>
        resource.kind === kindOrResource || resource.resource === kindOrResource,
    );
  }

  /** The sentence a local act on a record the remote owns is refused with. */
  private because(mapping: ResourceMapping): string {
    return mapping.because ?? `${this.options.mapping.system} keeps these records; they are not changed here.`;
  }

  /**
   * Why a record of this kind is not written here, or undefined when it is.
   * The sentence a read-only resource declared, so a host can say it before
   * an act is even offered.
   */
  refuses(kind: string): string | undefined {
    const mapping = this.options.mapping.resources.find((resource) => resource.kind === kind);
    return mapping?.readonly ? this.because(mapping) : undefined;
  }

  /** The remote's id of a record this engine linked. */
  linkOf(localId: string): string | undefined {
    return this.state?.links[localId]?.id;
  }

  /** Our id of the remote's record, if this engine linked it. */
  linkedTo(id: string): string | undefined {
    const links = this.state?.links;
    if (!links) return undefined;
    if (this.reverse?.links !== links) this.reverse = { links, byId: new Map(Object.entries(links).map(([localId, link]) => [link.id, localId])) };
    return this.reverse.byId.get(id);
  }

  /** The record with the computed fields a connection sends, worked out over the store's graph (Roadmap f-keep-linked); a record or a set of them said by name. */
  private withWorkedOut(node: Record<string, unknown>, fields: readonly string[]): Record<string, unknown> {
    const { values } = computedValues(this.options.store.schema as AnySchema, this.options.store.graph as GraphReader, node as AnyGraphNode, { timeZone: (this.options.store as { readonly appTimeZone?: string | undefined }).appTimeZone });
    const said = (value: unknown): unknown => (Array.isArray(value) ? value.map(said) : value !== null && typeof value === "object" ? (value as { label?: unknown }).label : value);
    return { ...node, ...Object.fromEntries(fields.map((field) => [field, said(values[field])])) };
  }

  /**
   * A NODE'S VALUES AS THE REMOTE IS COMPARED WITH: its mapped fields, and
   * each mapped relation as the remote ids of the records it reaches — those
   * linked, and those held until they are — sorted. A record it reaches that
   * no engine has linked yet (made here, not sent) is not in it until it is.
   */
  private valuesOf(node: Record<string, unknown>, mapping: ResourceMapping): Record<string, unknown> {
    const values = mappedValues(mapping.computed?.length ? this.withWorkedOut(node, mapping.computed) : node, mapping);
    if (!mapping.edges) return values;
    const id = node["id"] as string;
    const held = this.state?.unresolved?.[id];
    for (const edge of Object.keys(mapping.edges)) {
      const reached = this.options.store.graph.out(id, edge, { archived: "all" }).map((target) => this.resolver.remoteId(target.id));
      values[edge] = edgeValue([...reached, ...(held?.[edge] ?? [])]);
    }
    return values;
  }

  /**
   * THE ACTS ONE CHANGE COMING IN LANDS THROUGH, in one batch: the record
   * made (`create`) or its fields edited (`applyInbound`), then each of its
   * relations brought to what the remote says — links it lost taken away
   * first, so a relation of one is never refused for holding two — and the
   * remote ids no engine has linked yet, to hold.
   */
  private inboundCalls(inbound: Inbound): { readonly calls: MutationCall[]; readonly held: Record<string, string[]> } {
    const { localId, mapping, values, create } = inbound;
    const edges = mapping.edges ?? {};
    const fields = Object.fromEntries(Object.entries(values).filter(([key]) => !(key in edges)));
    const calls: MutationCall[] = [];
    if (create) calls.push(...madeCalls(create));
    else if (Object.keys(fields).length > 0) calls.push(this.options.applyInbound({ localId, kind: mapping.kind, fields }));
    const held: Record<string, string[]> = {};
    const graph = this.options.store.graph;
    for (const edge of Object.keys(edges)) {
      if (!(edge in values)) continue;
      const wanted = edgeValue(values[edge]) ?? [];
      const reach: string[] = [];
      held[edge] = [];
      for (const id of wanted) {
        const target = this.resolver.localId(id);
        if (target === undefined) held[edge].push(id);
        // Linked, and gone here: its delete is on its way there, and the link with it.
        else if (graph.getNode(target)) reach.push(target);
      }
      const now = create ? [] : graph.out(localId, edge, { archived: "all" }).map((target) => target.id);
      const about = { localId, kind: mapping.kind, edge };
      // A link to a record the remote has never seen (made here, not sent yet) is not the remote's to take away.
      for (const to of now) {
        if (reach.includes(to) || this.resolver.remoteId(to) === undefined) continue;
        const call = this.options.disconnectInbound?.({ ...about, to });
        if (call) calls.push(...(Array.isArray(call) ? (call as readonly MutationCall[]) : [call as MutationCall]));
      }
      for (const to of reach) {
        if (now.includes(to)) continue;
        const call = this.options.connectInbound?.({ ...about, to });
        if (call) calls.push(call);
      }
    }
    return { calls, held };
  }

  /** Keeps what a landed change left to link, by our id and edge. */
  private hold(localId: string, held: Readonly<Record<string, readonly string[]>>): void {
    if (Object.keys(held).length === 0) return;
    const was = this.state.unresolved ?? {};
    const mine: Record<string, readonly string[]> = { ...was[localId], ...held };
    for (const edge of Object.keys(mine)) if (mine[edge]!.length === 0) delete mine[edge];
    const { [localId]: _was, ...rest } = was;
    const unresolved = Object.keys(mine).length > 0 ? { ...rest, [localId]: mine } : rest;
    const { unresolved: _before, ...state } = this.state;
    this.state = { ...state, ...(Object.keys(unresolved).length > 0 ? { unresolved } : {}) };
  }

  /**
   * LANDS ONE CHANGE COMING IN through its acts, authored by the remote's
   * system, and holds the links it could not make yet. Undefined when this
   * store refused it (said in `refused`, or thrown without it).
   */
  private landInbound(inbound: Inbound, intent: string, about: { readonly localId: string; readonly resource: string; readonly id: string }, refused?: SyncRefusal[], keptBusy?: KeptBusy): { readonly result?: ReturnType<Store<S>["apply"]> } | undefined {
    const { calls, held } = this.inboundCalls(inbound);
    if (calls.length === 0) {
      this.hold(inbound.localId, held);
      return {};
    }
    const result = this.land(calls, intent, about, refused, keptBusy);
    if (!result) return undefined;
    this.hold(inbound.localId, held);
    return { result };
  }

  /**
   * LINKS WHAT WAS HELD, now that its records are linked — by this engine
   * or another of the app's. Nothing is sent for it: the relation's value
   * already held those ids. A host running several engines calls this on
   * each after a pass, so the order they ran in does not matter; `run`
   * calls it too. Returns the records it linked.
   */
  resolveHeld(refused?: SyncRefusal[]): string[] {
    const unresolved = this.state.unresolved;
    if (!unresolved) return [];
    const graph = this.options.store.graph;
    const linked: string[] = [];
    for (const [localId, edges] of Object.entries(unresolved)) {
      const node = graph.getNode(localId) as Record<string, unknown> | undefined;
      const mapping = node ? this.mappingFor(node["kind"] as string) : undefined;
      if (!node || !mapping?.edges) {
        this.hold(localId, Object.fromEntries(Object.keys(edges).map((edge) => [edge, []])));
        continue;
      }
      const calls: MutationCall[] = [];
      const still: Record<string, string[]> = {};
      for (const [edge, ids] of Object.entries(edges)) {
        still[edge] = [];
        for (const id of ids) {
          const to = this.resolver.localId(id);
          if (to === undefined) {
            still[edge].push(id);
            continue;
          }
          if (!graph.getNode(to) || graph.out(localId, edge, { archived: "all" }).some((target) => target.id === to)) continue;
          const call = this.options.connectInbound?.({ localId, kind: mapping.kind, edge, to });
          if (call) calls.push(call);
        }
      }
      if (calls.length > 0 && !this.land(calls, `${this.options.mapping.system}: linked`, { localId, resource: mapping.resource, id: this.linkOf(localId) ?? "" }, refused)) continue;
      this.hold(localId, still);
      if (calls.length > 0) linked.push(localId);
    }
    return linked;
  }

  /** Every node that participates in the sync, by our id. */
  private participants(): Map<string, { node: Record<string, unknown>; mapping: ResourceMapping }> {
    const graph = this.options.store.graph as GraphReader<NodeOfSchema<S>>;
    const found = new Map<string, { node: Record<string, unknown>; mapping: ResourceMapping }>();
    for (const node of graph.allNodes() as Record<string, unknown>[]) {
      const mapping = this.mappingFor(node["kind"] as string);
      if (!mapping || mapping.kind !== node["kind"]) continue;
      if (mapping.match && !mapping.match(node)) continue;
      found.set(node["id"] as string, { node, mapping });
    }
    return found;
  }

  /** What a record holds of its own, whatever is mapped. */
  private ownOf(node: Record<string, unknown>): ExistingRecord {
    const fields: Record<string, string> = {};
    for (const [field, value] of Object.entries(node)) if (value !== undefined && value !== null && /^[a-z]/.test(field)) fields[field] = shortHash(value);
    const links: Record<string, string[]> = {};
    for (const edge of this.options.store.graph.outEdges(node["id"] as string)) (links[edge.kind] ??= []).push(edge.to);
    return { fields, ...(Object.keys(links).length > 0 ? { links } : {}) };
  }

  /** The records here before the first pass, kept once as they stand: read before the pull, so what it makes is not among them. Their count, when this pass is the first. */
  private keepExisting(): number | undefined {
    if (!this.options.holdExisting || this.options.holdExisting.send || this.state.existing || this.options.mapping.resources.every((resource) => resource.readonly)) return undefined;
    const existing: Record<string, ExistingRecord> = {};
    for (const node of this.options.store.graph.allNodes({ archived: "all" }) as unknown as Record<string, unknown>[]) {
      const id = node["id"] as string;
      const mapping = this.mappingFor(node["kind"] as string);
      if (!mapping || mapping.kind !== node["kind"] || mapping.readonly || this.state.links[id] || (mapping.match && !mapping.match(node))) continue;
      existing[id] = this.ownOf(node);
    }
    this.state = { ...this.state, existing };
    return Object.keys(existing).length;
  }

  /** Whether a record not linked was here before the first pass and has not changed since: each mapped field as it was, and no link it did not have. */
  private isExisting(node: Record<string, unknown>, mapping: ResourceMapping): boolean {
    const was = this.options.holdExisting && !this.options.holdExisting.send ? this.state.existing?.[node["id"] as string] : undefined;
    if (!was) return false;
    const now = this.ownOf(node);
    return (
      Object.keys(mapping.fields).every((field) => now.fields[field] === was.fields[field]) &&
      Object.keys(mapping.edges ?? {}).every((edge) => (now.links?.[edge] ?? []).every((to) => was.links?.[edge]?.includes(to)))
    );
  }

  /** Whether two values of ours say the same there. */
  private alike(mapping: ResourceMapping, field: string, one: unknown, other: unknown): boolean {
    const by = mapping.compare?.[field];
    return same(one, other) || (by !== undefined && same(by(one), by(other)));
  }

  /** Whether a record is set aside here and its mapping keeps the remote's as it is. */
  private isAside(localId: string, mapping: ResourceMapping | undefined): boolean {
    return mapping?.aside === "keep" && isArchived(this.options.store.graph.getNode(localId));
  }

  /** Our ids of the records set aside that have nothing there, as the last pass left them. */
  private alone(): Set<string> {
    return new Set(this.options.setAside ? (this.state.alone ?? []) : []);
  }

  /** A link for every participant whose mapping names its version field and that carries one. */
  private seededLinks(): Record<string, RemoteLink> {
    const links: Record<string, RemoteLink> = {};
    if (!this.options.mapping.resources.some((resource) => resource.version)) return links;
    /*
     * AS THE REMOTE MADE IT, not as it is now: a field somebody changed here
     * before the first run is agreed at the value it had before that change,
     * so the change is sent rather than taken for what the remote holds.
     */
    const before = new Map<string, Record<string, unknown>>();
    // And a record deleted here before then is linked as it was, so the delete is sent (or held against the remote's edit).
    const removed = new Map<string, Record<string, unknown>>();
    /*
     * Read newest first, so what is left is each field's value before the
     * earliest write: a splice says only part of a text, so the text before
     * it is worked back from the text after it (`texts`, every op's, the
     * remote's own included).
     */
    const texts = new Map<string, unknown>();
    const textOf = (id: string, field: string): unknown => {
      const key = `${id}\u0000${field}`;
      return texts.has(key) ? texts.get(key) : (this.options.store.graph.getNode(id) as Record<string, unknown> | undefined)?.[field];
    };
    const ops = this.options.store.log.all();
    for (let at = ops.length - 1; at >= 0; at--) {
      const op = ops[at]!;
      const remote = op.author.kind === "system" && op.author.id === this.options.mapping.system;
      for (let one = op.primitives.length - 1; one >= 0; one--) {
        const primitive = op.primitives[one]!;
        if (primitive.op === "remove-node") {
          const node = primitive.node as unknown as Record<string, unknown>;
          for (const [field, value] of Object.entries(node)) texts.set(`${primitive.node.id}\u0000${field}`, value);
          if (!remote) removed.set(node["id"] as string, node);
        }
        const fields: [string, unknown][] =
          primitive.op === "patch-node"
            ? Object.entries(primitive.before ?? {})
            : primitive.op === "splice-text"
              ? [[primitive.field, splicedRecord({ [primitive.field]: textOf(primitive.id, primitive.field) }, primitive, true)[primitive.field]]]
              : [];
        if (fields.length === 0) continue;
        const id = (primitive as { id: string }).id;
        for (const [field, value] of fields) texts.set(`${id}\u0000${field}`, value);
        if (remote) continue;
        before.set(id, { ...before.get(id), ...Object.fromEntries(fields) });
      }
    }
    const graph = this.options.store.graph;
    const participants = this.participants();
    for (const [localId, node] of removed) {
      if (graph.getNode(localId)) continue;
      const mapping = this.mappingFor(node["kind"] as string);
      if (mapping && mapping.kind === node["kind"] && (!mapping.match || mapping.match(node))) participants.set(localId, { node, mapping });
    }
    for (const [localId, { node: now, mapping }] of participants) {
      const node = { ...now, ...before.get(localId) };
      const version = mapping.version ? node[mapping.version] : undefined;
      if ((typeof version !== "string" && typeof version !== "number") || version === "") continue;
      const remoteId = mapping.remoteId ? node[mapping.remoteId] : undefined;
      links[localId] = {
        resource: mapping.resource,
        id: typeof remoteId === "string" && remoteId !== "" ? remoteId : localId,
        version: String(version),
        fields: mappedValues(node, mapping),
      };
    }
    return links;
  }

  /** The fields held in conflict, by node and field. */
  private held(): Map<string, SyncConflict> {
    return new Map((this.state.conflicts ?? []).map((conflict) => [keyOf(conflict), conflict]));
  }

  /**
   * A HELD FIELD SETTLED HERE — somebody took their value by an ordinary act
   * (the conflict invariant's repair is one) — is not held any longer: the
   * value both sides hold is agreed, and nothing is sent for it.
   */
  private release(): void {
    const conflicts = this.state.conflicts ?? [];
    if (conflicts.length === 0) return;
    const graph = this.options.store.graph as GraphReader<NodeOfSchema<S>>;
    let links = this.state.links;
    let changed = false;
    const still = new Map<string, SyncConflict>();
    for (const conflict of conflicts) {
      const node = graph.getNode(conflict.localId) as Record<string, unknown> | undefined;
      const link = links[conflict.localId];
      const mapping = link ? this.mappingFor(link.resource) : undefined;
      if (!link || !mapping) {
        still.set(keyOf(conflict), conflict);
        continue;
      }
      if (!node && !conflict.deleted) {
        /*
         * A RECORD HELD IN CONFLICT, DELETED HERE, is a delete of a record
         * the remote edited: the delete is held too, not sent past the edit.
         */
        const key = heldKey(conflict.localId);
        const was = still.get(key) as DeletedConflict | undefined;
        still.set(key, { localId: conflict.localId, deleted: true, base: link.fields, theirs: { ...link.fields, ...was?.theirs, [conflict.field]: conflict.theirs } });
        changed = true;
        continue;
      }
      if (node && conflict.deleted) {
        /*
         * BACK HERE (the delete taken back): what it holds against what the
         * remote made of it is held field by field, never sent over the edit.
         */
        const ours = this.valuesOf(node, mapping);
        for (const [field, theirs] of Object.entries(conflict.theirs)) {
          if (same(ours[field], theirs)) links = { ...links, [conflict.localId]: { ...links[conflict.localId]!, fields: { ...links[conflict.localId]!.fields, [field]: theirs } } };
          else still.set(heldKey(conflict.localId, field), { localId: conflict.localId, field, ours: ours[field], theirs, base: conflict.base[field] });
        }
        changed = true;
        continue;
      }
      if (!node || conflict.deleted || !same(this.valuesOf(node, mapping)[conflict.field], conflict.theirs)) {
        still.set(keyOf(conflict), conflict);
        continue;
      }
      links = { ...links, [conflict.localId]: { ...link, fields: { ...link.fields, [conflict.field]: conflict.theirs } } };
      changed = true;
    }
    if (!changed) return;
    const { conflicts: _was, ...rest } = this.state;
    this.state = { ...rest, links, ...(still.size > 0 ? { conflicts: [...still.values()] } : {}) };
  }

  /**
   * The local changes the remote has not seen.
   *
   * Derived by comparing what a node holds NOW against what we last agreed it
   * held — not by watching for edits. A change nobody was listening for still
   * gets sent, which matters because the alternative is a subscription that
   * has to be correct forever. A field held in conflict is not sent, and a
   * record the remote owns never is.
   */
  pending(): readonly RemoteWrite[] {
    this.release();
    const writes: RemoteWrite[] = [];
    const seen = new Set<string>();
    const held = this.held();
    const gone = new Set(this.state.gone ?? []);
    const alone = this.alone();
    for (const [localId, { node, mapping }] of this.participants()) {
      seen.add(localId);
      if (mapping.readonly || gone.has(localId)) continue;
      // Brought back with nothing there: new, whatever it was linked to.
      const link = alone.has(localId) ? undefined : this.state.links[localId];
      const values = this.valuesOf(node, mapping);
      if (!link) {
        if (this.isExisting(node, mapping)) continue;
        writes.push({
          resource: mapping.resource,
          localId,
          fields: remoteFields(values, mapping, node),
        });
        continue;
      }
      const free = Object.fromEntries(Object.entries(values).filter(([field]) => !held.has(heldKey(localId, field))));
      const changed = Object.keys(free).filter((field) => !this.alike(mapping, field, free[field], link.fields[field]));
      if (changed.length === 0) continue;
      writes.push({
        resource: mapping.resource,
        id: link.id,
        localId,
        fields: remoteFields(free, mapping, node),
        changed: changed.map((field) => keptOf(mapping)[field]!),
        ...(link.busy ? { busy: true as const, version: link.version } : {}),
      });
    }
    // Something we had linked and no longer have is a deletion, and saying so
    // is better than leaving an orphan on the remote forever. A record the
    // remote owns is not deleted there from here: `run` refuses it, once. A
    // delete held against the remote's edit waits for `resolve`.
    for (const [localId, link] of Object.entries(this.state.links)) {
      if (seen.has(localId) || this.mappingFor(link.resource)?.readonly || held.has(heldKey(localId)) || alone.has(localId) || this.isAside(localId, this.mappingFor(link.resource))) continue;
      // Kept as Busy: removed here, it is gone from this app only (`run` says so), and nothing is deleted there.
      if (link.removedHere || (link.busy && this.mappingFor(link.resource)?.busy)) continue;
      writes.push({ resource: link.resource, id: link.id, localId, deleted: true, ...(link.busy ? { busy: true as const } : {}) });
    }
    return writes;
  }

  /**
   * One pass: take what changed there, then send what changed here.
   *
   * Inbound first on purpose. Pushing first would send a value we are about to
   * be told is stale, and then the conflict we report would be one we caused.
   */
  async run(): Promise<SyncReport> {
    const applied: string[] = [];
    const echoes: string[] = [];
    const resolved: SettledConflict[] = [];
    const pushed: string[] = [];
    const refused: SyncRefusal[] = [];
    const gone: string[] = [];
    this.release();
    const held = this.held();
    const policy = this.policy;
    const alone = this.alone();
    const goneAside: SaidSentence[] = [];
    // Kept as Busy by this pull: what the connection last sent of their guests is not kept either.
    const busied = new Set<string>();
    // Aside and linked as the last pass left them, and brought back since: what became of them there is asked.
    const wasAside = new Set(this.options.setAside ? (this.state.aside ?? []) : []);
    const back = new Set([...wasAside].filter((id) => !alone.has(id) && this.state.links[id] && this.options.store.graph.getNode(id) && !isArchived(this.options.store.graph.getNode(id))));
    let pulled = false;
    // No longer among those kept here with nothing sent (`gone`).
    const returned = new Set<string>();
    const unsent = this.keepExisting();
    let offline = false;
    let problem: string | undefined;
    let said: readonly string[] | undefined;
    let saidBy: readonly SaidSentence[] | undefined;

    let links: Record<string, RemoteLink> = { ...this.state.links };
    let cursor = this.state.cursor;
    const skipped: Record<string, string> = { ...this.state.skipped };

    /*
     * A HELD FIELD ONLY THE REMOTE CHANGED is no conflict: ours is back at
     * the value both last agreed — a delete taken back leaves it there, or
     * somebody put it back — so theirs lands here, as their news would
     * have, and is agreed. Nothing is sent for it.
     */
    const landing = new Map<string, Record<string, unknown>>();
    for (const [key, conflict] of held) {
      const node = this.options.store.graph.getNode(conflict.localId) as Record<string, unknown> | undefined;
      const link = links[conflict.localId];
      const mapping = link && this.mappingFor(link.resource);
      if ("deleted" in conflict || !node || !mapping || !same(this.valuesOf(node, mapping)[conflict.field], conflict.base)) continue;
      landing.set(conflict.localId, { ...landing.get(conflict.localId), [conflict.field]: conflict.theirs });
      held.delete(key);
    }
    for (const [localId, fields] of landing) {
      const link = links[localId]!;
      if (!this.landInbound({ localId, mapping: this.mappingFor(link.resource)!, values: fields }, `${this.options.mapping.system}: ${Object.keys(fields).join(", ")}`, { localId, resource: link.resource, id: link.id }, refused)) continue;
      links[localId] = { ...link, fields: { ...link.fields, ...fields } };
      applied.push(localId);
    }

    // --------------------------------------------------------------- inbound
    try {
      const result = await (back.size > 0
        ? this.options.remote.pull(cursor, [...back].map((id) => ({ resource: links[id]!.resource, id: links[id]!.id })))
        : this.options.remote.pull(cursor));
      pulled = true;
      cursor = result.cursor;
      said = result.said;
      // Each sentence with its kind: the transport's resource, read through the mapping (request:notion-said-names-its-source).
      saidBy = result.said?.map((sentence, at) => {
        const resource = result.saidOf?.[at]?.sentence === sentence ? result.saidOf[at]!.resource : undefined;
        const kind = resource === undefined ? undefined : this.mappingFor(resource)?.kind;
        return { ...(kind ? { kind } : {}), sentence };
      });
      const byRemoteId = new Map(
        Object.entries(links).map(([localId, link]) => [`${link.resource}:${link.id}`, localId]),
      );

      for (const change of result.changes) {
        const mapping = this.mappingFor(change.resource);
        if (!mapping) continue;
        const localId = byRemoteId.get(`${change.resource}:${change.id}`);
        if (localId && this.options.setAside) {
          /*
           * A RECORD SET ASIDE HERE, its counterpart out of what the sync
           * keeps: still its counterpart. Deleted there: the record stays,
           * said once, and linked as it was, so one restored there before it
           * is brought back is the same record's again.
           */
          // Out of what the sync keeps as it was brought back, and in it again: in step again.
          const out = this.state.gone?.includes(localId) === true && !returned.has(localId);
          if (!change.deleted) {
            alone.delete(localId);
            returned.add(localId);
          } else if (alone.has(localId)) continue;
          else if (!mapping.readonly && this.isAside(localId, mapping)) {
            if (change.left) continue;
            alone.add(localId);
            returned.add(localId);
            // Its conflicts are nobody's to choose between any more.
            for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
            goneAside.push({ kind: mapping.kind, sentence: this.options.setAside.gone(this.labelOf(localId)) });
            continue;
          } else if (!mapping.readonly && back.has(localId)) {
            // Brought back, and gone there while it was aside: made there anew; one that only left is kept here, unlinked.
            for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
            if (!change.left) {
              alone.add(localId);
              returned.add(localId);
              continue;
            }
            gone.push(localId);
            goneAside.push({ kind: mapping.kind, sentence: this.options.setAside.left(this.labelOf(localId)) });
            continue;
          } else if (out) continue;
        }

        /*
         * OUR OWN WRITE, COMING BACK.
         *
         * The remote told us what version our push produced; a change carrying
         * that version is that push arriving as news. Applying it would be
         * harmless once and a loop when two systems do it to each other.
         */
        // One read now as busy only and agreed in whole, or the other way round, is news however its version reads.
        if (localId && links[localId]!.version === change.version && (change.busy === true) === (links[localId]!.busy === true)) {
          echoes.push(localId);
          continue;
        }

        if (!localId) {
          const remoteKey = `${change.resource}:${change.id}`;
          // A deletion of a record we never had is not news: a first full
          // pull lists every canceled event the remote remembers.
          if (change.deleted) {
            delete skipped[remoteKey];
            continue;
          }
          /*
           * REFUSED ONCE, AS IT STANDS. A record there this store would not
           * make (a blank row) is said once, then left until it changes
           * there: refused on every pass, it was the same line every 30 s.
           */
          if (skipped[remoteKey] === change.version) continue;
          const created = this.options.createInbound?.({
            resource: change.resource,
            id: change.id,
            fields: change.fields ?? {},
          });
          if (!created) continue;
          const values = ourFields(change.fields ?? {}, mapping);
          const madeAs = String(created.args["id"] ?? "");
          // Its links are made in the same batch, which needs the id it is made with; without one, they wait for the next pass.
          const landed = madeAs
            ? this.landInbound({ localId: madeAs, mapping, values, create: created }, `${this.options.mapping.system}: new ${change.resource}`, { localId: madeAs, resource: change.resource, id: change.id }, refused)?.result
            : this.land(madeCalls(created), `${this.options.mapping.system}: new ${change.resource}`, { localId: "", resource: change.resource, id: change.id }, refused);
          if (!landed) {
            skipped[remoteKey] = change.version;
            continue;
          }
          delete skipped[remoteKey];
          const madeId = String(created.args["id"] ?? landed.writes[0] ?? "");
          if (madeId) {
            applied.push(madeId);
            links[madeId] = {
              resource: change.resource,
              id: change.id,
              version: change.version,
              fields: values,
              ...(change.busy ? { busy: true as const } : {}),
            };
          }
          continue;
        }

        const link = links[localId]!;
        const node = this.options.store.graph.getNode(localId) as
          | Record<string, unknown>
          | undefined;

        /*
         * DELETED THERE. Removed here through the declared act when there is
         * one, as any inbound change lands; kept here otherwise, but no longer
         * linked or sent, so it is not made again there as new. Either way
         * its held fields are nobody's to choose between any more.
         */
        if (change.deleted) {
          const removal = node ? this.options.removeInbound?.({ localId, kind: mapping.kind }) : null;
          if (removal && !this.land(removal, `${this.options.mapping.system}: deleted ${change.resource}`, { localId, resource: change.resource, id: change.id }, refused)) continue;
          if (node) gone.push(localId);
          for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
          const { [localId]: _deleted, ...rest } = links;
          links = rest;
          continue;
        }
        if (!node) {
          /*
           * DELETED HERE, EDITED THERE. A record the remote owns is refused
           * below; one whose news changes nothing we agreed lets the delete
           * go; otherwise the delete and the edit are a conflict like any
           * other, and go where the policy says.
           */
          const record = { ...link.fields, ...ourFields(change.fields ?? {}, mapping) };
          if (change.busy) {
            // Kept as Busy there: what was agreed of it is what it now shows, and nothing held keeps more.
            for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
            busied.add(localId);
            links[localId] = { ...link, version: change.version, fields: record, busy: true };
            continue;
          }
          if (link.removedHere) {
            // Removed here while it was kept as Busy, and shared in whole there since: still gone from this app only, and what it shows is what is agreed.
            for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
            const { busy: _was, ...unmarked } = link;
            links[localId] = { ...unmarked, version: change.version, fields: record };
            continue;
          }
          if (mapping.readonly) continue;
          links[localId] = { ...link, version: change.version };
          if (Object.keys(record).every((field) => same(record[field], link.fields[field]))) continue;
          for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
          const conflict: DeletedConflict = { localId, deleted: true, theirs: record, base: link.fields };
          if (policy === "report") {
            held.set(heldKey(localId), conflict);
            continue;
          }
          resolved.push({ ...conflict, took: policy });
          if (policy === "theirs") {
            const made = this.restore(links, localId, record, refused);
            links = made.links;
            if (made.id) applied.push(made.id);
          }
          continue;
        }
        const theirs = ourFields(change.fields ?? {}, mapping);
        const ours = this.valuesOf(node, mapping);

        /*
         * Field by field: what lands, what both sides now agree on, and what
         * is contested — both changed since the version we last agreed on,
         * to different values. Contested goes where the policy says, and by
         * default nowhere: picking a winner quietly would be the sync layer
         * making a domain decision on nobody's behalf.
         */
        const lands: Record<string, unknown> = {};
        const agreed: Record<string, unknown> = {};
        /*
         * SHARED AS BUSY ONLY: what it shows lands over anything here, and
         * no conflict is held for it — a held side would keep what it no
         * longer shows.
         */
        if (change.busy) {
          for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
          busied.add(localId);
          for (const [field, value] of Object.entries(theirs)) {
            agreed[field] = value;
            if (!this.alike(mapping, field, value, ours[field])) lands[field] = value;
          }
        }
        for (const [field, value] of change.busy ? [] : Object.entries(theirs)) {
          const key = heldKey(localId, field);
          const base = link.fields[field];
          if (this.alike(mapping, field, value, ours[field])) {
            agreed[field] = value;
            held.delete(key);
            continue;
          }
          if (this.alike(mapping, field, value, base)) {
            // Only we changed it: ours goes out in this pass.
            held.delete(key);
            continue;
          }
          if (this.alike(mapping, field, ours[field], base) || mapping.readonly) {
            lands[field] = agreed[field] = value;
            held.delete(key);
            continue;
          }
          const conflict: SyncConflict = { localId, field, ours: ours[field], theirs: value, base };
          if (policy === "report") {
            held.set(key, conflict);
            continue;
          }
          held.delete(key);
          resolved.push({ ...conflict, took: policy });
          // Theirs lands as any inbound change does; ours is agreed against
          // what they hold now, so the push below sends it.
          if (policy === "theirs") lands[field] = value;
          agreed[field] = value;
        }

        if (Object.keys(lands).length > 0) {
          // Refused here, the link keeps what was last agreed, so the field is still news on the next change there.
          const intent = `${this.options.mapping.system}: ${Object.keys(lands).join(", ")}`;
          const about = { localId, resource: change.resource, id: change.id };
          // Kept as Busy from this change on, said on the change itself: the record, and what of it is kept as Busy.
          const keptBusy = change.busy ? this.keptBusyOf(localId, mapping) : undefined;
          const landed = this.landInbound({ localId, mapping, values: lands }, intent, about, refused, keptBusy);
          if (landed?.result) applied.push(localId);
          if (!landed && change.busy) {
            /*
             * KEPT AS BUSY, REFUSED WHOLE (a field the kind requires, a
             * title it keeps unique): each part lands alone, so what this
             * store takes is cleared and only what it refuses stays, said.
             * The record is kept as Busy either way.
             */
            let any = false;
            for (const [field, value] of Object.entries(lands)) {
              const one = this.landInbound({ localId, mapping, values: { [field]: value } }, `${this.options.mapping.system}: ${field}`, about, refused, keptBusy);
              any ||= one?.result !== undefined;
            }
            if (any) applied.push(localId);
          } else if (!landed) continue;
        }
        const { busy: _was, ...unmarked } = link;
        links[localId] = {
          ...unmarked,
          version: change.version,
          // What both sides hold is agreed now; a held field is not, so it
          // keeps its old base until somebody resolves it.
          fields: { ...link.fields, ...agreed },
          ...(change.busy ? { busy: true as const } : {}),
        };
      }
    } catch (error) {
      /*
       * OFFLINE degrades to local-only. Only the remote throws this far: a
       * change this store refused is caught where it lands, and said in
       * `refused`.
       *
       * Not an error: a household week that stops working on a train is worse
       * than one that syncs later. The cursor is untouched, so the next run
       * asks for the same window again.
       */
      offline = true;
      problem = error instanceof Error ? error.message : String(error);
    }

    const say = (sentence: string, kind?: string) => {
      saidBy = [{ ...(kind ? { kind } : {}), sentence }, ...(saidBy ?? said?.map((one) => ({ sentence: one })) ?? [])];
      said = [sentence, ...(said ?? [])];
    };
    if (unsent) say(this.options.holdExisting!.say(unsent));
    for (const one of goneAside) say(one.sentence, one.kind);
    // Deleted there while it was aside, and brought back or removed here since: linked to nothing.
    for (const localId of alone) {
      const node = this.options.store.graph.getNode(localId);
      if (isArchived(node)) continue;
      const { [localId]: _gone, ...rest } = links;
      links = rest;
      for (const key of [...held.keys()]) if (held.get(key)!.localId === localId) held.delete(key);
      if (!node) alone.delete(localId);
    }
    // What the inbound pass decided is what the outbound pass sends from.
    const { conflicts: _before, gone: _gone, skipped: _skipped, ...kept } = this.state;
    for (const id of this.state.gone ?? []) {
      if (this.options.store.graph.getNode(id) || !links[id]) continue;
      // Removed here while out of what the sync keeps: not the sync's to delete.
      const { [id]: _out, ...rest } = links;
      links = rest;
    }
    const unsynced = [...new Set([...(this.state.gone ?? []).filter((id) => !returned.has(id)), ...gone])].filter((id) => this.options.store.graph.getNode(id));
    this.state = { ...kept, links, ...(this.options.setAside ? { alone: [...alone] } : {}), ...this.heldState(held), ...(unsynced.length > 0 ? { gone: unsynced } : {}), ...(Object.keys(skipped).length > 0 ? { skipped } : {}) };
    // What a relation reached that was not linked yet, linked now that this pull may have made it.
    if (!offline) for (const id of this.resolveHeld(refused)) if (!applied.includes(id)) applied.push(id);

    /*
     * A RECORD THE REMOTE OWNS, DELETED HERE, is refused here and said once:
     * the link goes, so the next pass does not refuse it again, and the
     * remote's record comes back as new on a pull that carries it.
     */
    const participants = this.participants();
    for (const [localId, link] of Object.entries(links)) {
      const mapping = this.mappingFor(link.resource);
      if (participants.has(localId) || !mapping?.readonly || this.isAside(localId, mapping)) continue;
      refused.push({ localId, error: this.because(mapping) });
      const { [localId]: _gone, ...rest } = links;
      links = rest;
    }
    /*
     * A RECORD KEPT AS BUSY, REMOVED HERE: gone from this app only. Nothing
     * is sent, the link stays (so a change there does not bring it back as
     * new, and an undo of the removal brings back the same record), and the
     * history says so once, credited to the connection.
     */
    const removedHere: AppendOp[] = [];
    for (const [localId, link] of Object.entries(links)) {
      const mapping = this.mappingFor(link.resource);
      if (!mapping?.busy || (!link.busy && !link.removedHere)) continue;
      const there = this.options.store.graph.getNode(localId) !== undefined;
      if (there && link.removedHere) {
        const { removedHere: _was, ...still } = link;
        links = { ...links, [localId]: still };
        // Brought back after its event was shared in whole there: it reads as the event now does, and nothing of it is sent.
        if (!link.busy) {
          const ours = this.valuesOf(this.options.store.graph.getNode(localId) as never, mapping);
          const lands = Object.fromEntries(Object.entries(link.fields).filter(([field, value]) => !this.alike(mapping, field, value, ours[field])));
          if (Object.keys(lands).length > 0) {
            const landed = this.landInbound({ localId, mapping, values: lands }, `${this.options.mapping.system}: ${Object.keys(lands).join(", ")}`, { localId, resource: link.resource, id: link.id }, refused);
            if (landed?.result) applied.push(localId);
          }
        }
      } else if (link.busy && !there && !link.removedHere) {
        links = { ...links, [localId]: { ...link, removedHere: true } };
        const sentence = removedHereSaid(labelOf(this.options.store.schema.tryDefinition(mapping.kind) as never, { id: localId, kind: mapping.kind, ...link.fields } as never), this.options.mapping.name ?? this.options.mapping.system);
        say(sentence, mapping.kind);
        const name = this.options.mapping.name;
        removedHere.push({ author: { ...systemAuthor(this.options.mapping.system), ...(name ? { name } : {}) }, intent: sentence, primitives: [], reads: [], writes: [], described: [localId] });
      }
    }
    if (removedHere.length > 0) {
      try {
        this.options.store.append(removedHere);
      } catch {
        // Said in the report either way: only the history's line is lost.
      }
    }

    // -------------------------------------------------------------- outbound
    this.state = { ...this.state, links };
    /*
     * WHAT IS OWED IS WORKED OUT AGAIN, not replayed: a write queued while
     * offline is what `pending` says now, unless something since — a
     * conflict the pull just held, an edit taken back — says otherwise, and
     * then the queued one would send what nobody now holds. One write per
     * node: sending three versions of the same edit is how a remote's rate
     * limit is discovered.
     */
    const deduped = [...new Map(this.pending().map((write) => [write.localId, write])).values()];
    const at = (this.options.now?.() ?? new Date()).toISOString();
    const guests = this.options.guests;
    const guestsKept: Record<string, GuestsKept> = { ...this.state.guests };
    for (const id of busied) delete guestsKept[id];
    const outgoing = new Map<string, Outgoing>();
    const lines: AppendOp[] = [];
    const changes: GuestChange[] = [];
    if (guests) {
      for (const write of [...deduped]) {
        const out = this.outgoing(guests, write, links);
        if (!out) continue;
        /*
         * OVER THE CAP, HELD: a write that would invite somebody to a record
         * with more guests than the connection invites to one is not sent at
         * all, and said in words — once in the history, on every pass in the
         * report, for as long as it stands.
         */
        if (guests.max !== undefined && out.invited.length > 0 && out.addresses.length > guests.max) {
          const error = `${this.labelOf(write.localId)} has ${out.addresses.length} guests; this connection invites at most ${guests.max}`;
          refused.push({ localId: write.localId, error });
          deduped.splice(deduped.indexOf(write), 1);
          this.refusedLine(guests, write.localId, out, error, at, guestsKept, lines);
          continue;
        }
        outgoing.set(write.localId, out);
      }
    }
    let queued: RemoteWrite[] = deduped;

    if (!offline && deduped.length > 0) {
      try {
        const acks = await this.options.remote.push(deduped);
        for (const ack of acks) {
          if (ack.error) {
            refused.push({ localId: ack.localId, error: ack.error });
            // A write the remote refused invited nobody: said once in the history, never counted.
            const out = outgoing.get(ack.localId);
            if (guests && out) this.refusedLine(guests, ack.localId, out, ack.error, at, guestsKept, lines);
            // A refused delete is said once: we stop asking, rather than
            // being refused again on every pass for as long as we run.
            if (deduped.find((write) => write.localId === ack.localId)?.deleted) {
              const { [ack.localId]: _gone, ...rest } = links;
              links = rest;
            }
            continue;
          }
          pushed.push(ack.localId);
          if (alone.delete(ack.localId)) say(this.options.setAside!.again(this.labelOf(ack.localId)), String(this.options.store.graph.getNode(ack.localId)?.["kind"]));
          if (ack.held) refused.push({ localId: ack.localId, error: ack.held });
          const out = guests ? outgoing.get(ack.localId) : undefined;
          if (guests && out) {
            guestsKept[ack.localId] = { sent: { addresses: out.addresses, notified: guests.notify === true, at } };
            const leftOut = guests.leftOut?.(ack.localId) ?? [];
            if (out.invited.length > 0 || out.removed.length > 0 || leftOut.length > 0) changes.push({ localId: ack.localId, invited: out.invited, removed: out.removed, ...(leftOut.length > 0 ? { leftOut } : {}) });
            if (out.invited.length > 0 || out.removed.length > 0) lines.push(this.guestLine(guests, ack.localId, out, recordSaid(this.namesOf(guests, out.invited), this.namesOf(guests, out.removed), this.labelOf(ack.localId)), {}));
          } else if (deduped.find((write) => write.localId === ack.localId)?.deleted) delete guestsKept[ack.localId];
          links = this.linkAfterPush(links, ack, deduped);
        }
        // Anything the remote did not acknowledge at all stays queued rather
        // than being assumed delivered.
        const acked = new Set(acks.map((ack) => ack.localId));
        queued = deduped.filter((write) => !acked.has(write.localId));
      } catch (error) {
        offline = true;
        problem = error instanceof Error ? error.message : String(error);
      }
    }

    // A pass that sent what was here leaves nothing to hold, should the declaration stop saying so.
    if (this.options.holdExisting?.send && !offline && !this.state.existing && this.options.mapping.resources.some((resource) => !resource.readonly)) this.state = { ...this.state, existing: {} };
    this.sayGuests(lines, changes);
    for (const id of Object.keys(guestsKept)) if (!links[id] && !this.options.store.graph.getNode(id)) delete guestsKept[id];
    const lastPass = {
      at,
      offline,
      ...(problem ? { problem } : {}),
      applied: applied.length,
      pushed: pushed.length,
      queued: queued.length,
      conflicts: (this.state.conflicts ?? []).length,
      refused: refused.map(({ localId, error }) => ({ localId, error })),
      invited: changes.reduce((sum, change) => sum + change.invited.length, 0),
      removed: changes.reduce((sum, change) => sum + change.removed.length, 0),
    };
    this.state = {
      ...(cursor === undefined ? {} : { cursor }),
      links,
      outbox: queued,
      ...this.heldState(held),
      ...(this.state.gone ? { gone: this.state.gone } : {}),
      ...(this.state.unresolved ? { unresolved: this.state.unresolved } : {}),
      ...(this.state.skipped ? { skipped: this.state.skipped } : {}),
      ...(this.state.existing ? { existing: Object.fromEntries(Object.entries(this.state.existing).filter(([id]) => !links[id])) } : {}),
      ...(Object.keys(guestsKept).length > 0 ? { guests: guestsKept } : {}),
      ...this.aloneState(alone, links, pulled ? new Set() : back),
      lastPass,
    };

    return {
      system: this.options.mapping.system,
      applied,
      echoes,
      conflicts: this.state.conflicts ?? [],
      resolved,
      pushed,
      queued: queued.map((write) => write.localId),
      refused,
      gone,
      offline,
      ...(said && said.length > 0 ? { said, saidBy: saidBy ?? said.map((sentence) => ({ sentence })) } : {}),
      ...(problem ? { problem } : {}),
      ...(changes.length > 0 ? { guests: changes } : {}),
      state: this.snapshot,
    };
  }

  /** A write's guests on the way out, or undefined when it does not say them. */
  private outgoing(guests: SyncGuests, write: RemoteWrite, links: Readonly<Record<string, RemoteLink>>): Outgoing | undefined {
    if (write.deleted || !write.fields) return undefined;
    const mapping = this.mappingFor(write.resource);
    const theirs = mapping ? keptOf(mapping)[guests.field] : undefined;
    if (!mapping || theirs === undefined || !(theirs in write.fields)) return undefined;
    const sorted = (value: unknown) => [...new Set(guests.addresses(value))].sort();
    const addresses = sorted(ourFields({ [theirs]: write.fields[theirs] }, mapping, true)[guests.field]);
    const link = links[write.localId];
    const before = link ? sorted(link.fields[guests.field]) : [];
    return { addresses, invited: addresses.filter((one) => !before.includes(one)), removed: before.filter((one) => !addresses.includes(one)) };
  }

  /** A record's label, as its kind says it. */
  private labelOf(localId: string): string {
    const node = this.options.store.graph.getNode(localId) as ({ id: string; kind: string } & Record<string, unknown>) | undefined;
    return node ? labelOf(this.options.store.schema.tryDefinition(node.kind) as never, node) : localId;
  }

  /** Addresses as people say them: the name of the person holding each, once, else the address. */
  private namesOf(guests: SyncGuests, addresses: readonly string[]): string[] {
    return [...new Set(addresses.map((one) => {
      const person = guests.whose?.(one);
      return person === undefined ? one : this.labelOf(person);
    }))];
  }

  /**
   * ONE HISTORY LINE FOR WHAT WENT OUT, credited to the connection's system:
   * no primitives, no reads, no writes — it changed nothing here and stands
   * in no undo's way — and the records and fields its sentence read named
   * in `described`, so a seat that may not see them is served it withheld.
   */
  private guestLine(guests: SyncGuests, localId: string, out: Outgoing, intent: string, extra: { readonly refused?: true }): AppendOp {
    const people = [...out.invited, ...out.removed].map((one) => guests.whose?.(one)).filter((id): id is string => id !== undefined);
    const described = [...new Set([localId, `${localId}#${guests.field}`, ...people, ...(guests.emails ? people.map((id) => `${id}#${guests.emails}`) : [])])];
    const name = this.options.mapping.name;
    return { author: { ...systemAuthor(this.options.mapping.system), ...(name ? { name } : {}) }, intent, primitives: [], reads: [], writes: [], described, sentOut: { invited: out.invited.length, removed: out.removed.length, ...extra } };
  }

  /** A write with guests that did not go, said once while it stays the same write refused for the same reason. */
  private refusedLine(guests: SyncGuests, localId: string, out: Outgoing, error: string, at: string, kept: Record<string, GuestsKept>, lines: AppendOp[]): void {
    if (out.invited.length === 0 && out.removed.length === 0) return;
    const was = kept[localId]?.refused;
    if (was && was.error === error && same(was.addresses, out.addresses)) return;
    kept[localId] = { ...kept[localId], refused: { addresses: out.addresses, error, at } };
    lines.push(this.guestLine(guests, localId, out, refusedSaid(this.namesOf(guests, out.invited), this.namesOf(guests, out.removed), this.labelOf(localId), error), { refused: true }));
  }

  /**
   * THE PASS'S LINES, IN ONE BATCH: each record's own sentence, and over
   * several the pass's ("Invited 2 people to 3 events"). Appended after
   * the writes went, so a store that will not take them (one opened at a
   * past moment) loses only the words, never the pass.
   */
  private sayGuests(lines: readonly AppendOp[], changes: readonly GuestChange[]): void {
    if (lines.length === 0) return;
    let ops = lines;
    if (lines.length > 1) {
      const kind = (id: string) => String((this.options.store.graph.getNode(id) as { kind?: string } | undefined)?.kind ?? "");
      const first = changes[0]?.localId ?? "";
      const noun = nounOf(this.options.store.schema.tryDefinition(kind(first)) as never, kind(first) || "record");
      const plural = kind(first) ? pluralOf(this.options.store.schema, kind(first)) : "records";
      const invited = new Set(changes.flatMap((change) => this.namesOf(this.options.guests!, change.invited)));
      const removed = new Set(changes.flatMap((change) => this.namesOf(this.options.guests!, change.removed)));
      const sent = passSaid(invited.size, changes.filter((change) => change.invited.length > 0).length, removed.size, changes.filter((change) => change.removed.length > 0).length, noun, plural);
      const held = lines.filter((line) => line.sentOut?.refused).length;
      const notSent = held > 0 ? `${held} not sent` : "";
      const batchIntent = [sent, notSent].filter(Boolean).join("; ");
      ops = lines.map((line) => ({ ...line, batchIntent: batchIntent.charAt(0).toUpperCase() + batchIntent.slice(1) }));
    }
    try {
      this.options.store.append(ops);
    } catch {
      // The writes went: the words are the only thing lost.
    }
  }

  private heldState(held: Map<string, SyncConflict>): { conflicts?: readonly SyncConflict[] } {
    return held.size > 0 ? { conflicts: [...held.values()] } : {};
  }

  /** The records set aside that have nothing there: those known of, and every one no link is for. */
  private aloneState(alone: ReadonlySet<string>, links: Readonly<Record<string, RemoteLink>>, unasked: ReadonlySet<string>): Pick<SyncState, "alone" | "aside"> {
    if (!this.options.setAside) return {};
    const all = new Set(alone);
    const aside = new Set(unasked);
    for (const node of this.options.store.graph.allNodes({ archived: true }) as unknown as Record<string, unknown>[]) {
      const id = node["id"] as string;
      const mapping = this.mappingFor(node["kind"] as string);
      if (mapping?.aside === "keep" && mapping.kind === node["kind"] && !mapping.readonly && (!mapping.match || mapping.match(node))) (links[id] ? aside : all).add(id);
    }
    return { ...(all.size > 0 ? { alone: [...all] } : {}), ...(aside.size > 0 ? { aside: [...aside] } : {}) };
  }

  /** Records what the remote made of one of our writes. */
  private linkAfterPush(
    links: Record<string, RemoteLink>,
    ack: RemoteAck,
    writes: readonly RemoteWrite[],
  ): Record<string, RemoteLink> {
    const write = writes.find((candidate) => candidate.localId === ack.localId);
    if (!write) return links;
    if (write.deleted) {
      const { [ack.localId]: _gone, ...rest } = links;
      return rest;
    }
    const mapping = this.mappingFor(write.resource);
    if (!mapping) return links;
    return {
      ...links,
      [ack.localId]: {
        resource: write.resource,
        id: ack.id,
        // The version OUR write produced. This is the whole echo mechanism.
        version: ack.version,
        // Stored in OUR representation, because that is what the next run
        // compares against — comparing a decoded remote value with an encoded
        // local one reports a change on every single pass. A field the write
        // left out (held in conflict) keeps the base it had.
        fields: { ...links[ack.localId]?.fields, ...ourFields({ ...write.fields, ...ack.fields }, mapping, true) },
        ...(links[ack.localId]?.busy ? { busy: true as const } : {}),
      },
    };
  }

  /**
   * LANDS ONE CHANGE COMING IN, authored by the remote's system, or says
   * why this store refused it: a refused change is the store's answer, not
   * a remote that could not be reached, so it is said in `refused` and the
   * pass goes on.
   */
  private land(
    call: MutationCall | readonly MutationCall[],
    intent: string,
    about: { readonly localId: string; readonly resource: string; readonly id: string },
    refused?: SyncRefusal[],
    keptBusy?: KeptBusy,
  ): ReturnType<Store<S>["apply"]> | undefined {
    try {
      return this.options.store.applyAll(Array.isArray(call) ? call : [call as MutationCall], { author: systemAuthor(this.options.mapping.system), intent, ...(keptBusy ? { keptBusy } : {}) });
    } catch (error) {
      if (!refused) throw error;
      refused.push({ ...about, error: error instanceof Error ? error.message : String(error) });
      return undefined;
    }
  }

  /**
   * MAKES A RECORD DELETED HERE AGAIN with the remote's values, through
   * `createInbound` as any record new to us lands, and links what it made
   * where the old one was. Without `createInbound` the remote keeps its
   * record and this one stays deleted, unlinked: nothing is sent for it.
   */
  private restore(
    links: Record<string, RemoteLink>,
    localId: string,
    record: Readonly<Record<string, unknown>>,
    /** Where a pass says a refusal; without it (somebody choosing, in `resolve`), the refusal is thrown to them. */
    refused?: SyncRefusal[],
  ): { links: Record<string, RemoteLink>; id?: string } {
    const { [localId]: link, ...rest } = links;
    const mapping = link ? this.mappingFor(link.resource) : undefined;
    if (!link || !mapping) return { links: rest };
    const created = this.options.createInbound?.({ resource: link.resource, id: link.id, fields: remoteFields(record, mapping) });
    if (!created) return { links: rest };
    const madeAs = String(created.args["id"] ?? "");
    const about = { localId, resource: link.resource, id: link.id };
    const intent = `${this.options.mapping.system}: restored ${link.resource}`;
    const result = madeAs ? this.landInbound({ localId: madeAs, mapping, values: record, create: created }, intent, about, refused)?.result : this.land(madeCalls(created), intent, about, refused);
    if (!result) return { links };
    const id = String(created.args["id"] ?? result.writes[0] ?? "");
    return id ? { links: { ...rest, [id]: { ...link, fields: record } }, id } : { links: rest };
  }

  /**
   * Accepts one side of a conflict, and agrees the base so it stops being one.
   *
   * `theirs` writes their value through the ordinary inbound mutation, so it
   * lands in the log like any other change. `ours` changes nothing locally and
   * re-bases on their value, which makes the next run push ours. Either way
   * the field is no longer held.
   */
  resolve(conflict: SyncConflict, take: "ours" | "theirs"): void {
    this.release();
    const link = this.state.links[conflict.localId];
    if (!link) return;
    // One a later pull already settled, or that holds another value since, is not this one to choose: choosing it would agree on a value neither side holds.
    if (!same(this.held().get(keyOf(conflict))?.theirs, conflict.theirs)) return;
    const mapping = this.mappingFor(link.resource);
    if (!mapping) return;

    if (conflict.deleted) {
      /*
       * A RECORD DELETED HERE AND EDITED THERE: `ours` lets the delete go on
       * the next run; `theirs` makes the record again with the remote's
       * values, linked at the version that edit made.
       */
      const held = this.held();
      held.delete(keyOf(conflict));
      const links = take === "theirs" ? this.restore(this.state.links, conflict.localId, conflict.theirs).links : this.state.links;
      const { conflicts: _was, ...rest } = this.state;
      this.state = { ...rest, ...this.heldState(held), links };
      return;
    }

    if (take === "theirs") {
      this.landInbound({ localId: conflict.localId, mapping, values: { [conflict.field]: conflict.theirs } }, `${this.options.mapping.system}: took their "${conflict.field}"`, { localId: conflict.localId, resource: link.resource, id: link.id });
    }
    const held = this.held();
    held.delete(heldKey(conflict.localId, conflict.field));
    const { conflicts: _was, ...rest } = this.state;
    this.state = {
      ...rest,
      ...this.heldState(held),
      links: {
        ...this.state.links,
        [conflict.localId]: {
          ...link,
          fields: { ...link.fields, [conflict.field]: conflict.theirs },
        },
      },
    };
  }

  /**
   * REFUSES A LOCAL ACT ON A RECORD THE REMOTE OWNS, with the sentence its
   * resource declared — as an `ApplyOptions.admit`, so the change is put
   * back before anything is kept. The engine's own inbound changes pass.
   */
  admit(planned: PlannedChange): void {
    const graph = this.options.store.graph as GraphReader<NodeOfSchema<S>>;
    for (const op of planned.ops) {
      if (op.author.kind === "system" && op.author.id === this.options.mapping.system) continue;
      for (const primitive of op.primitives) {
        if (primitive.op === "add-edge" || primitive.op === "remove-edge") {
          // A link the remote keeps, made or taken away on a record it owns.
          const from = graph.getNode(primitive.edge.from) as Record<string, unknown> | undefined;
          const mapping = from ? this.options.mapping.resources.find((resource) => resource.kind === from["kind"]) : undefined;
          // A link kept as Busy there, on a record kept as Busy: not changed here, nor put back by an undo.
          const keptBusy = mapping?.busy && this.state.links[primitive.edge.from]?.busy && mapping.edges?.[primitive.edge.kind];
          if (keptBusy && !mapping.busy!.sends(keptBusy) && !(primitive.op === "remove-edge" && op.primitives.some((other) => other.op === "remove-node" && (other.node.id === primitive.edge.to || other.node.id === primitive.edge.from)))) {
            throw new PermissionDeniedError({ mutation: op.mutation?.name ?? "", kind: mapping.kind, message: mapping.busy!.because, wouldNeed: [] });
          }
          if (!mapping?.readonly || !mapping.edges || !(primitive.edge.kind in mapping.edges) || (mapping.match && !mapping.match(from!))) continue;
          // A record of ours removed takes its links with it, those the remote keeps too: that is the record's removal, not a change to the link.
          if (primitive.op === "remove-edge" && op.primitives.some((other) => other.op === "remove-node" && other.node.id === primitive.edge.to)) continue;
          throw new PermissionDeniedError({ mutation: op.mutation?.name ?? "", kind: mapping.kind, message: this.because(mapping), wouldNeed: [] });
        }
        const node = (
          primitive.op === "add-node" || primitive.op === "remove-node"
            ? primitive.node
            : primitive.op === "patch-node" || primitive.op === "splice-text"
              ? graph.getNode(primitive.id)
              : undefined
        ) as Record<string, unknown> | undefined;
        if (!node) continue;
        const mapping = this.options.mapping.resources.find((resource) => resource.kind === node["kind"]);
        /*
         * A RECORD KEPT AS BUSY: what it shows of the remote's record is all
         * this app has of it, so a change to anything but what it still
         * sends (its times) is refused — typed, or put back by an undo or a
         * Restore to here.
         */
        const busyLink = mapping?.busy ? this.state.links[String(node["id"])] : undefined;
        if (mapping?.busy && busyLink?.busy) {
          const busy = mapping.busy;
          const held = Object.entries(mapping.fields).filter(([, theirs]) => !busy.sends(theirs)).map(([ours]) => ours);
          const changes =
            primitive.op === "patch-node"
              ? held.some((ours) => ours in primitive.after && !same(blank(primitive.after[ours]), blank(primitive.before[ours])))
              : primitive.op === "splice-text"
                ? // Part of a text typed in: a change to it whatever it inserts.
                  held.includes(primitive.field) && primitive.removed !== primitive.inserted
                : primitive.op === "add-node"
                  ? // Brought back (an undo of its removal): only as it was last agreed, which is all this app has of it.
                    held.some((ours) => !this.alike(mapping, ours, blank(primitive.node[ours as keyof typeof primitive.node]), blank(busyLink.fields[ours])))
                  : false;
          if (changes) throw new PermissionDeniedError({ mutation: op.mutation?.name ?? "", kind: mapping.kind, message: busy.because, wouldNeed: [] });
        }
        // Judged as it was and as it would be: a patch that moves a record out of what `match` reads is still a write to it.
        const was = primitive.op === "patch-node" ? { ...node, ...primitive.before } : node;
        if (!mapping?.readonly || (mapping.match && !mapping.match(node) && !mapping.match(was))) continue;
        throw new PermissionDeniedError({
          mutation: op.mutation?.name ?? "",
          kind: mapping.kind,
          message: this.because(mapping),
          wouldNeed: [],
        });
      }
    }
  }

  /**
   * HOLDS THE STORE TO THE MAPPING: every act applied on it from now on is
   * judged by `admit`, so a record the remote owns cannot be changed here
   * by a person, an agent or a view, whoever calls `apply`. Returns the way
   * back.
   */
  guard(): () => void {
    const store = this.options.store;
    const { applyAll, undo, permits, permittedMutations } = store;
    const held = store as unknown as Record<string, unknown>;
    const replaced = (["applyAll", "undo", "permits", "permittedMutations"] as const).map((name) => [name, held[name], Object.prototype.hasOwnProperty.call(store, name)] as const);
    const admitted = (options: ApplyOptions): ApplyOptions => ({
      ...options,
      admit: (planned) => {
        this.admit(planned);
        options.admit?.(planned);
      },
    });
    // Let go, a guard passes everything through: one installed after it, and still standing, keeps what it holds.
    let active = true;
    const admittedWhile = (options: ApplyOptions): ApplyOptions => (active ? admitted(options) : options);
    const installed: Record<string, unknown> = {};
    store.applyAll = installed["applyAll"] = ((calls: readonly MutationCall[], options: ApplyOptions = {}) => applyAll.call(store, calls, admittedWhile(options))) as typeof store.applyAll;
    // Taking back the remote's own change to a record it owns is a write to it too (redo goes through here).
    store.undo = installed["undo"] = ((batchIds, options = {}) => undo.call(store, batchIds, admittedWhile(options))) as typeof store.undo;
    /*
     * THE OFFER SAYS WHAT THE ACT WOULD MEET. The store's own answer is what
     * every surface asks before it offers an act (the actions strip, the
     * seat's tools, a lens's press), so a record the remote owns is refused
     * there with the sentence `admit` gives, rather than offered and then
     * put back.
     */
    store.permits = installed["permits"] = ((call, principal) => {
      const verdict = permits.call(store, call, principal);
      if (!active) return verdict;
      // The remote's own system writes its records here, as `admit` lets it.
      const message = verdict.ok && !this.isOwnSystem(principal) ? this.owned(call, principal) : undefined;
      return message === undefined ? verdict : ({ ok: false, refusal: { mutation: call.name, message, wouldNeed: [] } } as typeof verdict);
    }) as typeof store.permits;
    store.permittedMutations = installed["permittedMutations"] = ((principal) =>
      permittedMutations.call(store, principal).filter((mutation) => !active || this.ownedKindOf(mutation) === undefined)) as typeof store.permittedMutations;
    return () => {
      active = false;
      // Put back only what is still this guard's own: one installed over it keeps standing, and passes through this one.
      for (const [name, was, own] of replaced) {
        if (held[name] !== installed[name]) continue;
        if (own) held[name] = was;
        else delete held[name];
      }
    };
  }

  /** What of a record kept as Busy is kept so: every field and link its mapping does not still send (its times are). */
  private keptBusyOf(localId: string, mapping: ResourceMapping): KeptBusy | undefined {
    const busy = mapping.busy;
    if (!busy) return undefined;
    const edges = Object.entries(mapping.edges ?? {}).filter(([, theirs]) => !busy.sends(theirs)).map(([ours]) => ours);
    const fields = Object.entries(mapping.fields).filter(([ours, theirs]) => !busy.sends(theirs) && !edges.includes(ours)).map(([ours]) => ours);
    // And what of each record that follows it takes from what is kept: kept so too, whatever this change writes of it.
    const followers = followersOfFields(this.options.store.schema as AnySchema, this.options.store.graph as unknown as GraphReader, localId, fields);
    return { id: localId, fields, ...(edges.length > 0 ? { edges } : {}), ...(followers.length > 0 ? { followers } : {}) };
  }

  /** Whether the asker is the remote's own system: the author every inbound change is applied as. */
  private isOwnSystem(principal?: Principal): boolean {
    return principal?.kind === "system" && principal.id === this.options.mapping.system;
  }

  /** The read-only mapping every record of this kind falls under, whatever its fields: one with no `match`. */
  private ownedMapping(kind: string): ResourceMapping | undefined {
    const mapping = this.options.mapping.resources.find((resource) => resource.kind === kind);
    return mapping?.readonly && !mapping.match ? mapping : undefined;
  }

  /**
   * THE KIND AN ACT CAN ONLY EVER WRITE when the remote owns every record of
   * it: the kind a derived edit rides, its subject's kinds, or every kind it
   * creates. Undefined when it could write something that is ours.
   */
  private ownedKindOf(mutation: AnyMutationDefinition): string | undefined {
    const subject = mutation.subject;
    const kinds: readonly string[] = mutation.derived
      ? [mutation.derived.kind]
      : subject
        ? subject.kinds === "*" ? [] : subject.kinds
        : mutation.creates ?? [];
    return kinds.length > 0 && kinds.every((kind) => this.ownedMapping(kind)) ? kinds[0] : undefined;
  }

  /** Why this call would be refused as a write to a record the remote owns — said only of a record the asker sees. */
  private owned(call: MutationCall, principal?: Principal): string | undefined {
    const store = this.options.store;
    let mutation: AnyMutationDefinition;
    try {
      mutation = store.mutation(call.name);
    } catch {
      return undefined;
    }
    const id = mutation.subject ? call.args[mutation.subject.arg] : undefined;
    if (typeof id === "string") {
      const node = store.graph.getNode(id) as Record<string, unknown> | undefined;
      if (!node || (principal && !seesId(store, principal)(id))) return undefined;
      const mapping = this.options.mapping.resources.find((resource) => resource.kind === node["kind"]);
      // Kept as Busy: an act that would change what it is, not when, is not offered.
      const busy = mapping?.busy && this.state.links[id]?.busy ? mapping.busy : undefined;
      if (busy && Object.entries(mapping!.fields).some(([ours, theirs]) => !busy.sends(theirs) && ours in call.args && !same(blank(call.args[ours]), blank(node[ours])))) return busy.because;
      // Nor is a link to or from it, among the remote's guests.
      if (busy && mapping!.edges && Object.entries(mapping!.edges).some(([edge, theirs]) => !busy.sends(theirs) && (call.name === relationActName("connect", node["kind"] as string, edge) || call.name === relationActName("disconnect", node["kind"] as string, edge)))) return busy.because;
      return mapping?.readonly && (!mapping.match || mapping.match(node)) ? this.because(mapping) : undefined;
    }
    const kind = this.ownedKindOf(mutation);
    return kind === undefined ? undefined : this.because(this.ownedMapping(kind) as ResourceMapping);
  }
}

/**
 * THE RECORDS THAT FOLLOW ONE (`derives`), AND WHAT OF EACH FOLLOWS THESE
 * FIELDS OF IT: each field a follower takes from one of `fields` as it is
 * (`back`), and each it works out any other way, which may read any of
 * them; and on, through what follows a follower. What a connection keeping
 * a record as Busy keeps so of the records that follow it
 * (`KeptBusy.followers`).
 */
function followersOfFields(schema: AnySchema, graph: GraphReader, id: string, fields: readonly string[]): { readonly id: string; readonly fields: readonly string[] }[] {
  const out = new Map<string, readonly string[]>();
  const visit = (sourceId: string, read: readonly string[]): void => {
    const source = graph.getNode(sourceId);
    if (!source || read.length === 0) return;
    for (const definition of schema.definitions) {
      const derives = (definition as { derives?: DerivesDeclaration }).derives;
      if (derives?.from !== source.kind) continue;
      const options = { archived: "all" as const };
      for (const derived of (derives.sourceEnd === "to" ? graph.in(source.id, derives.via, options) : graph.out(source.id, derives.via, options)).filter((node) => node.kind === definition.kind)) {
        if (out.has(derived.id) || derived.id === id) continue;
        // What it works out now, and each field it takes as it is, though it work out to nothing now.
        const taken = [...new Set([...Object.keys(derives.values(graph, source, derived)), ...Object.keys(derives.back)])].filter((field) => !Object.hasOwn(derives.back, field) || read.includes(derives.back[field]!));
        if (taken.length === 0) continue;
        out.set(derived.id, taken);
        visit(derived.id, taken);
      }
    }
  };
  visit(id, fields);
  return [...out].map(([one, taken]) => ({ id: one, fields: taken }));
}
