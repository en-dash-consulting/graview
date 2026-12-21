import { isPlaceless, isRoomAct } from "./rooms/kind.js";
import { isAiRoomAct } from "./rooms/shape.js";
import { refuseKeptTalkTaken } from "./rooms/held.js";
import { talkedParts, talkOptionsOf } from "./rooms/talk.js";
import { talkOfSchema } from "./rooms/kind.js";
import type { TalkOptions, TalkSwitch } from "./rooms/talk-shape.js";
import { judgedOnTouches } from "./graph/touched.js";
import { everBound, hidesFrom, readingOf, seatLens, seenBy, seesEveryRecord, seesId, SERVED_GRAPHS, toldTouches, type SeenOptions } from "./seen.js";
import { offersTouches, servedHeld, servedLike, servedTold, TOLD_TO, UNSEATED } from "./served-touches.js";
import { dayZoneFor, isoToday, localeFor } from "./days.js";
import type { IntelligenceProviderDeclaration } from "./app.js";
import { Graph, GraphError, MissingRecordError } from "./graph/graph.js";
import { resolveModules, type ModuleMap, type ModuleProjection } from "./modules.js";
import { diffSnapshots, diffTouched, EMPTY_DIFF, isEmptyDiff, type GraphDiff } from "./graph/diff.js";
import { isUnset, normalize, writesOf, type Primitive } from "./graph/primitives.js";
import { keptMaking, untouched } from "./graph/touched.js";
import { keepLinked, keepsLinked } from "./keep-linked.js";
import { bareOp, inverseOf } from "./ops/inverse.js";
import { LabelIndex, refusalFor, type RefCandidate, type RefResolution } from "./labels.js";
import { heldRefKinds, nodeRefArgs, type NodeRefArg } from "./mutations/node-ref.js";
import type { GraphSnapshot } from "./graph/types.js";
import { sameSnapshot, verifyFold, type VerifyResult } from "./integrity.js";
import { evaluate, judgedWithNow } from "./invariants/engine.js";
import type {
  EvaluateOptions,
  InvariantContext,
  InvariantDefinition,
  Violation,
} from "./invariants/types.js";
import { compileMutation, emptyRecordsLeftOut, mintPersonId, seatMark } from "./mutations/define-mutation.js";
import { wouldRun } from "./mutations/would-run.js";
import { actSpelledAs, nearestAct } from "./mutations/act-spelling.js";
import { InvalidArguments } from "./mutations/invalid-arguments.js";
import { deriveMutations, derivedVia, editMutationName, editVia, removeVia } from "./mutations/derive-edits.js";
import { repeatingFields, repeatMakes } from "./mutations/derive-repeats.js";
import type { ActingSeat, AnyMutationDefinition, MutationCall } from "./mutations/types.js";
import { uploadedHere } from "./schema/files.js";
import { namesMade, resolveMade } from "./mutations/made.js";
import { OperationLog, type Epoch, type KeptFar, type LogArchive } from "./ops/log.js";
import { byLets } from "./host/by.js";
import type { Author, Batch, HostActedOp, Operation, SentOut, Via } from "./ops/types.js";
import { lineageOf, type Lineage } from "./ops/lineage.js";
import { KEEP_LINK, keepLinkMutation, keepLinkVia } from "./mutations/keep-link.js";
import { BINDING, boundAtHorizon, isBindingAct } from "./binding-served.js";
import { isArchived, PERSON_SEAT, personSeatOf } from "./graph/archived.js";
import { ActRefusal } from "./refused.js";
import { advisoryVoterOf, signedOutSeat, SIGN_IN_TO_VOTE, VOTE_SUGGESTION, VOTING, voteSuggestionMutation, type AppTidying, type VotesOptions } from "./mutations/vote-suggestion.js";
import { TYPE_TEXT, TYPING, type TypingGap } from "./text/typing-hook.js";
import type { FieldRevision } from "./ops/revisions.js";
import { DECLINES, isAutomated, isTidyingActor, tidyingRefusal, type ActMeanings, type ServedStops } from "./ops/tidying.js";
import { nameOfAuthor } from "./who.js";
import { actingAs, actingSeat, asBoundTo, bindable, boundedRefusal, boundPersonOf, grantsTo, isBounded, isSystem, meIn, meOf, OFFERED, ownsId, permits, profileOf, rolesSaid, seatedIn, seatPersonOf, seatsOf, withValidProfile, permittedMutations, proposes, subjectKinds, type PolicyWords } from "./permissions/policy.js";
import { MOST_PROPOSED, PROPOSE_CHANGES, proposeChangesMutation } from "./mutations/propose-changes.js";
import { namesUnseen, redact } from "./ops/withheld.js";
import { writersBehind } from "./ops/writers.js";
import { nounOf, withArticle } from "./schema/define-node.js";
import { behind, FIELD_SIGHT, fieldsJudged, holdsOwner, mayKeepField, partialSight, readsSightClock, recordsOf, sees, servedToSeat, sightOptions, sightReaches, type SightClock } from "./permissions/sight.js";
import { nextFlipOf } from "./permissions/conditions/time.js";
import { PermissionDeniedError, type HeldIn, type Policy, type Principal, type Refusal } from "./permissions/types.js";
import { holdsIn } from "./permissions/conditions/held-in.js";
import { checkUndo, UndoBlockedError, undoneInverses, undoPrimitives, type UndoCheck } from "./ops/undo.js";
import type { AnySchema, NodeOfSchema } from "./schema/schema.js";
import { validateGraph, type GraphFinding } from "./validate-graph.js";
import { tellTheWatchOfAStore, tellTheWatchOfAnAuthor, tellTheWatchOfARefusal, tellTheWatchOfAnInputRefusal } from "./watched.js";
import { capitalize } from "./capital.js";
import { dayOf, type Tick } from "./clock.js";
import { pluralOf } from "./schema/define-node.js";
import { isHostRelation, linkedReaderOf, linkedRefsOf, linkedRelations, type LinkedRecordRef } from "./schema/linked.js";
import { onPublish, PUBLISH, PUBLISHING, type Publishing } from "./publish.js";
import { FORMATS } from "./format-error.js";
import { formatStamp } from "./formats.js";
import { HELD_BACK, holdBackIn, type DeferredFields, type FilledValues } from "./deferred.js";
import { HeldBackText, WAIT as HELD_WAIT } from "./held-back.js";
import { LIMITS, type AppLimitsTier } from "./limits-hook.js";


/**
 * A SEAT AS AN OP KEEPS IT: everything but the record it came in on
 * (`Principal.credential`, Graview HQ feature:f-principal-names-its-grant),
 * which is the host's to hand the store for this request alone and no
 * reader's to be told. The seat itself when it names none.
 */
/** An op with its author as an op keeps it (`keptAuthor`): what an op built elsewhere, judged as the seat whole, is written as. */
const keptAuthorOn = (op: Operation): Operation => {
  const author = keptAuthor(op.author);
  return author === op.author ? op : { ...op, author };
};

function keptAuthor<A extends Author>(author: A): A {
  const seat = author as A & { readonly credential?: unknown; readonly onBehalfOf?: Author };
  const person = seat.onBehalfOf === undefined ? undefined : keptAuthor(seat.onBehalfOf);
  if (seat.credential === undefined && person === seat.onBehalfOf) return author;
  const { credential: _credential, ...rest } = seat;
  return (person === undefined ? rest : { ...rest, onBehalfOf: person }) as A;
}

export interface StoreOptions<S extends AnySchema> {
  readonly schema: S;
  readonly mutations?: readonly AnyMutationDefinition<S>[];
  readonly invariants?: readonly InvariantDefinition<S>[];
  readonly snapshot?: GraphSnapshot<NodeOfSchema<S>>;
  /**
   * THE FIELDS OF `snapshot` THAT ARE PREVIEWS (Graview HQ
   * feature:f-page-keeps-its-copy): a host's `openDeferAbove` sent each
   * long text as its first words, and named them here. A read gives the
   * preview, `isDeferred` says so, and `fill` puts the whole value in.
   */
  readonly deferred?: DeferredFields;
  /**
   * A stored history. Alone, the graph is FOLDED from it. Together with
   * `snapshot`, the snapshot is the graph and the log is the history that
   * led to it — the shape a persisted deployment reopens in, where the
   * seed was never an operation and folding the log alone would lose it.
   * Either way the log is live: what was done before is still attributed,
   * still in the activity, and still undoable.
   *
   * REOPENING ON A SNAPSHOT NEVER FOLDS THE LOG (FR-18). The snapshot is
   * judged by this declaration (held as stored, FR-28; `findings()` says
   * what no longer fits) and the log is only history, so a log that names
   * a kind this declaration dropped opens: its ops stay attributed and
   * listed, and their primitives are not applied again. What touches them
   * afterwards is the declaration change's epoch: a migration that dropped
   * the kind begins one (`epochs`, with `change`), `verify()` folds from
   * it rather than from ops in the old words, and undo does not reach back
   * across it. A log alone, with no snapshot, IS folded (from its last
   * epoch), and a record of a dropped kind it makes is held as written,
   * with `findings()` naming it `kind-unknown` until a repair removes it.
   */
  readonly log?: readonly Operation[];
  /**
   * The epochs `log` folds from (FR-27): a base graph and the seq it starts
   * at, one for each declaration version the log spans. `verify()` folds
   * from the last one, and undo does not cross one that changed the
   * declaration. A store opened on a snapshot alone takes the snapshot as
   * its first epoch.
   */
  readonly epochs?: readonly Epoch[];
  /**
   * The seq `log` begins at, when it was compacted behind an undo horizon
   * and its checkpoint is not among `epochs` (FR-23): a client hydrating on
   * a snapshot is handed the tail and the horizon, not the base. Absent,
   * the log begins at its checkpoint's seq, or at 0.
   */
  readonly horizon?: number;
  /** Defaults to a monotonic counter so tests stay deterministic. */
  readonly ids?: () => string;
  /**
   * Mints a batch id: `kind` is `batch` for a change and `undo` for a
   * take-back. Defaults to `<kind>:<this store's tag>:<n>`, the tag drawn
   * fresh for each store, so two stores opened from the same log, two
   * browsers on one roster, never mint the same batch id. A server that
   * mints them its own way says so here.
   */
  readonly batchIds?: (kind: "batch" | "undo") => string;
  /**
   * The clock each op is stamped by, as an ISO string. Defaults to the
   * current time (FR-18); a test or a replay that needs a fixed one says so.
   */
  readonly now?: () => string;
  /**
   * THE WALL CLOCK THE SIGHT CLOCK FOLLOWS, in milliseconds since the epoch
   * (Graview HQ feature:f-sights-say-a-control-plane): what a sight that
   * reads the clock (`after`, `before`) is judged against once it passes
   * the next instant an answer flips (`Store.sightClock`). `Date.now` when
   * unsaid; a test or a replay that needs a fixed one says so.
   */
  readonly sightClock?: () => number;
  readonly validate?: boolean;
  readonly invariantOptions?: EvaluateOptions<S>;
  /**
   * THE APP'S TIME ZONE, `brand.timeZone` (Roadmap f-app-time-zone): the
   * day its rules, computed fields and templates read as today() is the
   * date there, and the day turns at its midnight (`tick`, `tickEachDay`).
   * Absent, the zone of the app the page draws (`sayIn`), else UTC.
   * `@graview/ship`'s `openStore` and `openRemote` pass the app's own.
   */
  readonly timeZone?: string;
  /**
   * THE ZONE THE APP DECLARES, `brand.timeZone`: the clock the rule
   * language reads an instant on — `date()`, a moment against a day — in
   * rules, jobs, workflows and subscriptions. Unsaid, `timeZone`; `null`
   * where the app declares none and `timeZone` is only the host's own clock
   * the day turns on (`openStore`), so its rules read instants on UTC's
   * calendar, as a document's own rules do.
   */
  readonly appTimeZone?: string | null;
  /**
   * Who may run what. Absent means permission is not a concern here.
   *
   * It lives on the STORE and nowhere else. The tool runtime calls the same
   * mutations a person does, so a check in a React component is not a
   * permission system — it is a suggestion, and the agent seat is the bypass.
   */
  readonly policy?: Policy;
  /**
   * WHEN EDITS REACH READERS (Roadmap f-publishing-lifecycle): absent or
   * `"live"`, as they are made; `"on-publish"`, when a publisher publishes
   * them, the `working` roles editing the head meanwhile. On the store, as
   * the policy is, so every surface that reads a seat's view is served it.
   */
  readonly publishing?: Publishing;
  /**
   * WHAT THE DECLARATION SAYS OF SUGGESTIONS (Roadmap f-suggestion-votes):
   * `autoAcceptAt`, the votes for a suggestion at which the app's own actor
   * makes it. On the store, as the policy is, so the server that keeps the
   * log is the one that makes it.
   */
  readonly tidying?: AppTidying;
  /**
   * WHAT THE HOST SAYS OF VOTES (Roadmap f-votes-shared-seat): a vote on a
   * suggestion from a shared or signed-out seat (`Principal.shared`, a
   * `visitor`) is refused, "Sign in to vote on this suggestion", unless
   * `advisory: "visitors"` keeps it as advisory — under the seat's
   * `visitorKey`, counted apart, never toward `autoAcceptAt`.
   */
  readonly votes?: VotesOptions;
  /**
   * The app's declared modules, and which are on for THIS installation.
   *
   * `enabledModules` absent means everything — a store that never heard of
   * modules behaves exactly as before. It is the set the store starts
   * from: a log that says otherwise (an op `setEnabledModules` wrote) has
   * the last word, because turning a module off or on is history (FR-12).
   */
  readonly modules?: ModuleMap;
  readonly enabledModules?: readonly string[];
  /**
   * CHAT, AS THE HOST SAYS (Graview HQ feature:f-host-turns-chat-off).
   * `false`: the store has none of the acts of the app's rooms
   * (`post-message`, `edit-message`, `remove-message`), and a face over it
   * offers and routes nothing of chat (`chatOn`). What was said is kept.
   * The conversations kept with the AI are not chat, and are kept still.
   * Unsaid, chat is on.
   */
  readonly chat?: boolean;
  /**
   * READ ONLY, AS THE HOST SAYS (Graview HQ feature:f-embed-read-only-mount):
   * `true` and no act is taken here, by anybody. `permits` refuses every
   * call (its refusal says `readOnly`, so a face draws nothing of it rather
   * than a struck act or a way in), `permittedMutations` is empty, so an
   * agent seat and a worker view are told of no act, and `apply`, `undo`,
   * `applyPrimitives`, `append` and `setEnabledModules` throw. What another
   * store sends (`receive`, `rebase`, `adopt`) still lands. Unsaid, the
   * store takes acts as its policy says.
   */
  readonly readOnly?: boolean;
  /**
   * TALK, AS THE HOST SUPPLIES IT (Graview HQ feature:f-talk-to-the-app).
   * `true` (or `{ rooms, visitors }`) folds the host's rooms into the app
   * this store opens — the standard set unless it names its own: a room for
   * everybody, a thread on any record, a room to the owners — beside the
   * app's own, with the acts and sights they need (`withTalk`). Open the
   * server's store and the page's with the same switch. `chat: false`
   * still turns every room off. Unsaid, only the app's own rooms.
   */
  readonly talk?: TalkSwitch;
  /**
   * WHICH STORED PICTURES A SEAT MAY ATTACH (Graview HQ
   * feature:f-chat-pictures): asked of each picture `post-message` or
   * `keep-ai-turn` is handed, by the href its host's upload answered, with
   * the seat acting. A host that stores files answers it from what it
   * stored. Unsaid, a seat attaches only a picture this page's own upload
   * answered this session (`uploadedHere`), so a server's store, which
   * uploads nothing, attaches none until its host says.
   */
  readonly mayAttach?: (href: string, seat: ActingSeat | undefined) => boolean;
  /**
   * THE MARK ON THE IDS A SEAT MINTS where it may not see every record of a
   * kind (FR-55), by the seat's id: a host's, `seatMark(me, secret)` under a
   * secret of the app's it keeps and never serves (`@graview/ship`'s
   * `openStore` keeps one with the store); a page's, the mark its host
   * handed its own seat. Unsaid, or saying nothing for a seat, the store
   * marks with a secret of its own, drawn when it opens.
   */
  readonly seatMarks?: (me: string) => string | undefined;
  /**
   * WHICH FAR RECORDS AN ACT MAY LINK, AS THE HOST SAYS (Graview HQ
   * feature:f-any-record-reference, feature:f-universe-host-per-writer-links):
   * asked of each record in another app a call writes into a relation to
   * another app — a relation to any record in any app above all — handed
   * the seat writing it, the record it is written on and the relation,
   * with the sentence it is refused in, or undefined where it may. It may
   * answer later (a promise: a host reading its database or the writer's
   * sight there): `applyChecked` (`@graview/core/linked`) awaits every
   * answer before the change is applied, and `apply` and `applyAll`, which
   * cannot wait, refuse a link whose answer is not in yet, unless handed
   * them (`ApplyOptions.links`, from `askLinks`). A preview lets one through.
   * A change made where nothing can wait — a workflow's step here, a
   * suggestion accepted, the app's own actor — is refused a link whose
   * answer is a promise: a host answers at once wherever it can (from what
   * it already knows of the writer), and with a promise only on a miss. A host that
   * knows where apps live answers it (an app kept in a shared repository
   * may not link one personal to this machine). Not asked of what another
   * store sends (`receive`), a host's own `append`, an undo, or
   * `applyPrimitives`. Unsaid, every well-formed record may be linked.
   */
  readonly refusesLinkTo?: (link: LinkWrite) => string | undefined | Promise<string | undefined>;
  /**
   * A PAGE'S STORE, WHOSE SERVER JUDGES A LINK TO THE HOST'S RECORDS (Graview
   * HQ feature:f-host-backed-kinds). A record of a kind this app's host keeps
   * is linked only where the host answered it for the seat writing it, asked
   * by the server that holds the host (`hostLinkAnswers`,
   * `@graview/core/host`): every other store refuses one it was not handed
   * the answer for. A page's own store, which judges what it offers before
   * the server judges again, lets it through: true there and nowhere else.
   * It is refused on a store made with `refusesLinkTo`, and where a store
   * is served to others or handed the host (a live protocol, `askLinks`'s
   * host judge, a workflow run's host).
   */
  readonly hostLinksJudgedByServer?: boolean;
  /**
   * The app's declared intelligence providers, so an AGENT is held to the
   * allowlist it was declared with.
   *
   * `may` was a promise made in the declaration, verified by `graview check`
   * — every name in it is a real act — and enforced by nothing. The tool
   * runtime honored it for proposals that went through the tool runtime; a
   * survey applied by the app's own code went through `store.apply`, where
   * there was no `may` at all, so an agent principal could run any act its
   * ROLES allowed whatever the declaration said it was for.
   *
   * The allowlist is a promise to the person who typed a key in — it may
   * describe the ground and may not touch the record — and a promise that
   * holds on one path and not another is not a promise. It lives on the
   * store for the same reason the policy does: every caller hits the same
   * wall in the same way, and an app should not have to remember.
   */
  readonly intelligence?: readonly IntelligenceProviderDeclaration[];
  /**
   * WHO ACTS WHEN A CHANGE NAMES NOBODY: the reader of this page, so what
   * they do is attributed to them in the log rather than to "a person".
   * An apply or an undo that names its author still says its own. Absent,
   * a person with no name.
   */
  readonly principal?: Author | Principal;
  /**
   * HOW OFTEN `pastOf` KEEPS A POINT TO FOLD FROM (Roadmap f-playback): every
   * this-many ops, in memory, as a seek passes it. Default 64.
   */
  readonly pastEvery?: number;
  /** A store of the past (`pastOf`, `@graview/core/past`): read, never changed. Set by `pastOf` itself. */
  readonly past?: PastPoint;
  /**
   * THE HOST'S TIER (Graview HQ feature:f-limits-as-data): any part of
   * `AppLimits` (`@graview/core/limits`, which must be loaded), over
   * `DEFAULT_LIMITS`. Given, a change over them is refused whole with a
   * `LimitError` — one op over `perOp`, or a write that would take the app
   * past `records` or `graphBytes` — and nothing of it is kept. Absent,
   * nothing is refused for its size.
   */
  readonly limits?: AppLimitsTier;
}

/**
 * WHERE A STORE OF THE PAST STANDS (Roadmap f-playback): the seq it was
 * folded to, when the last op before it was made, and the point it was
 * folded from — a kept checkpoint, an epoch or the horizon — with how many
 * ops that took.
 */
export interface PastPoint {
  /** The ops before this seq are in it; none after. */
  readonly seq: number;
  /** When the last op in it was made; absent at the very start. */
  readonly at?: string;
  /** The seq the fold began at. */
  readonly foldedFrom: number;
  /** How many ops it folded to get here. */
  readonly folded: number;
}

/**
 * THE DECLARATION A MOMENT WAS MADE UNDER, when a host knows it was another
 * one (Roadmap f-playback): what `pastOf` folds and judges the past with in
 * place of the store's own. Read only: a store of the past offers no act.
 */
export interface PastDeclaration {
  readonly schema: AnySchema;
  readonly invariants?: readonly InvariantDefinition<AnySchema>[];
  readonly policy?: Policy;
  readonly modules?: ModuleMap;
}

/** A change asked of a store of the past (Roadmap f-playback): the past is read, never changed. */
/** What a read-only store answers every call with (`StoreOptions.readOnly`). */
const readOnlyRefusal = (mutation: string): Refusal => ({ mutation, wouldNeed: [], message: "Nothing can be changed here.", readOnly: true });

export class PastError extends GraphError {
  constructor(at: PastPoint) {
    super(`This is the app as it stood${at.at ? ` at ${at.at}` : " at the start"}: the past is read, never changed`);
    this.name = "PastError";
  }
}

/** One record of another app a call writes into a relation to another app, as `StoreOptions.refusesLinkTo` is asked of it. */
export interface LinkWrite {
  /** The far record linked. */
  readonly ref: LinkedRecordRef;
  /** The seat writing the link, as the store judges it: for a workflow's act, its system author on behalf of a person. */
  readonly writer: Principal;
  /** Who the link is kept as written by (`linkWriterOf`): the person, for an agent or a workflow acting for one; undefined for a seat with no id. Its far records are read as them. */
  readonly by: string | undefined;
  /** The record the link is written on, here. */
  readonly record: { readonly kind: string; readonly id: string };
  /** The relation it is written into. */
  readonly relation: string;
}

/** Who wrote each link a checkpoint's records hold, link by link (`@graview/core/linked` fills it): kept beside the fields' writers, `<field>\u0000<value>`. */
export const LINK_WRITERS: { behind?: (store: Store<AnySchema>, nodes: readonly { readonly id: string; readonly kind: string }[]) => Record<string, Record<string, string>> } = ((globalThis as Record<symbol, object | undefined>)[Symbol.for("@graview/core:link-writers")] ??= {}) as never;

/** Where a store keeps, while it gathers a change's links or applies with the host's answers, those links or answers (`askLinks`, `@graview/core/linked`). Private to this module and the one that asks. */
export const LINK_STATE: unique symbol = Symbol("graview.store.links") as never;
/** What `LINK_STATE` holds: the links a rehearsal gathers, or the host's answers a change applies with. */
export interface LinkState {
  readonly gathered?: LinkWrite[];
  readonly answered?: LinkAnswers;
}

/** One link's key: who writes it, by which relation, to which far record — asked once per change, however many records it is written on (an id minted when the change lands may differ from its rehearsal's). */
export const linkWriteKey = (link: LinkWrite): string => JSON.stringify([link.writer.kind, link.writer.id ?? null, link.writer.onBehalfOf?.id ?? null, link.record.kind, link.relation, link.ref.address, link.ref.kind, link.ref.id]);

/** The sentence a link is refused in when its host's answer is not in yet: `apply` cannot wait for one, and a host hands its answers in (`ApplyOptions.links`, `askLinks`). */
const LINK_UNCHECKED = "it was not checked before the change";
/** Why a link to the host's records is refused where the host was not asked of it. */
const HOST_LINK_UNCHECKED = "it is a record this app's host keeps, and only the server that holds the host links one";

/**
 * WHERE A CHANGE FROM ANOTHER APP IS KEPT (`far:<key>`, Graview HQ
 * feature:f-far-act-made-once-everywhere): the batch a far act's door names
 * (`ApplyOptions[FAR_BATCH]`, `SuggestOptions[FAR_BATCH]`), so one key is
 * made once. A batch in that space is named only through this; a caller's
 * own `batch` is never one (`isFarBatch`).
 */
export const FAR_BATCH: unique symbol = Symbol("graview.store.far-batch") as never;

/** What a checkpoint keeps of the changes from other apps behind it (`Epoch.far`), where the module that keeps them is loaded (`@graview/core/linked`, wherever a far act's door is). */
export const FAR_KEPT: { behind?: (ops: readonly Operation[], carried: Readonly<Record<string, KeptFar>> | undefined) => Record<string, KeptFar> } = ((globalThis as Record<symbol, object | undefined>)[Symbol.for("@graview/core:far-kept")] ??= {}) as never;

/** Whether a batch is a change from another app's (`far:<key>`): kept apart from every batch a caller names. */
export const isFarBatch = (batch: unknown): batch is string => typeof batch === "string" && batch.startsWith("far:");

export interface ApplyOptions {
  /**
   * Who is acting. A principal is an author with roles, so the thing the log
   * blames is the thing the policy judged.
   */
  readonly author?: Author | Principal;
  /** Groups several mutations under one gesture or one agent turn. */
  readonly batch?: string;
  /** The batch a change from another app is kept in (`far:<key>`), named by its door alone (`FAR_BATCH`). */
  readonly [FAR_BATCH]?: string;
  /**
   * What the gesture was for. Recorded beside each op's own sentence, as
   * `batchIntent`, and read as the batch's intent; it no longer replaces
   * the sentence each act's `describe()` gave (FR-18). For an act with no
   * `describe`, it is the op's sentence too.
   */
  readonly intent?: string;
  /** What the change came through — `web`, `mcp:<client>`, `view:<name>`, `api`, `cli` — recorded on each op (FR-06). */
  readonly via?: Via;
  /**
   * WHAT THE CHANGE WAS BASED ON, AND HOW SURE ITS MAKER WAS (FR-172):
   * recorded on each op, checked first (`lineageOf`: a basis of 1–500
   * characters, a confidence from 0 to 1). A confidence below 1 from
   * anyone but a person makes what the change links provisional until a
   * person touches it.
   */
  readonly lineage?: Lineage;
  /**
   * A HOST'S LAST WORD, BY WHAT THE CHANGE WOULD DO. Asked once the calls
   * (or the undo) are compiled and applied, before anything is kept, with
   * the store's own plan of them: no second rehearsal on a copy. Whatever
   * it throws goes on up as it was thrown, and the graph, the log and the
   * subscribers are as if the change was never asked. Returning keeps it.
   */
  readonly admit?: (planned: PlannedChange) => void;
  /**
   * WHAT THE CALLER LAST READ (Roadmap f-collab-text): each field it writes,
   * at the revision it read it at, as a call over the wire says it. A whole
   * value written over a field typed together is merged three ways — what
   * the caller changed in the text it read, carried over what others typed
   * since — rather than written over theirs; a field it names no revision
   * of is diffed against its text now.
   */
  readonly base?: readonly FieldRevision[];
  /** The host's answers for the links the change writes, from `askLinks` (`@graview/core/linked`): what a host whose `refusesLinkTo` answers later applies with. */
  readonly links?: LinkAnswers;
}

/** The host's answers for the links one change writes (`askLinks`, `@graview/core/linked`), handed to `applyAll` as `ApplyOptions.links`. */
export type LinkAnswers = ReadonlyMap<string, string | undefined>;

/**
 * WHAT A CHANGE WOULD DO, before it is kept (`ApplyOptions.admit`): its
 * ops and their primitives, the records and links it adds, removes and
 * changes — a removed record's links counted among the links removed —
 * and how many the store would hold after it.
 */
export interface PlannedChange {
  readonly ops: readonly Operation[];
  readonly primitives: readonly Primitive[];
  readonly added: { readonly nodes: number; readonly edges: number };
  readonly removed: { readonly nodes: number; readonly edges: number };
  readonly changed: { readonly nodes: number };
  readonly nodesAfter: number;
  readonly edgesAfter: number;
}

export interface Preview<S extends AnySchema> {
  readonly diff: GraphDiff<NodeOfSchema<S>>;
  readonly primitives: readonly Primitive[];
  readonly reads: readonly string[];
  readonly writes: readonly string[];
  readonly intent: string;
  /** Violations the change would introduce that do not exist today. */
  readonly introduces: readonly Violation[];
  /** Violations it would resolve. */
  readonly resolves: readonly Violation[];
  readonly violationsAfter: readonly Violation[];
}

export interface ApplyResult<S extends AnySchema> extends Preview<S> {
  readonly ops: readonly Operation[];
  readonly batch: string;
  /**
   * The id each call's act minted first, by the call's index — the one an
   * `id` argument names (Roadmap f-1-0-client-ids) — where it minted one:
   * what a client sends with the call, so the server makes the same record.
   */
  readonly minted?: readonly (string | undefined)[];
}

/**
 * WHAT `previewAll` TAKES (FR-56): everything `applyAll` takes — the author
 * it is judged as, the channel, the batch, the gesture's intent and the
 * host's `admit` — and the context the rules are judged in.
 */
export interface PreviewOptions extends ApplyOptions {
  readonly context?: InvariantContext;
}

/**
 * A BATCH AS IT WOULD BE KEPT, AND NOT KEPT (FR-56): `applyAll`'s answer,
 * rehearsed. Its ops are the ones the log would hold — author, channel,
 * sentence, primitives, the seq each would take — save their ids,
 * `preview:<n>`, which the store never mints; `batch` is the one given, or
 * `preview`. `kept` says so to whoever is handed it.
 */
export interface BatchPreview<S extends AnySchema> extends ApplyResult<S> {
  readonly kept: false;
}

/** The batch a preview's ops are under when it was given none: no store mints it. */
export const PREVIEW_BATCH = "preview";

export type UndoPreview<S extends AnySchema> =
  | ({ readonly ok: true; readonly check: UndoCheck } & Preview<S>)
  | { readonly ok: false; readonly check: UndoCheck };

/**
 * An op a host built itself, for `Store.append` (FR-18): what it does, who
 * did it and why. Everything else is filled in as the store fills its own
 * ops, and kept when the host gave it. A whole `Operation` fits too; its
 * `seq` is renumbered to this log.
 */
export interface AppendOp {
  readonly primitives: readonly Primitive[];
  readonly author: Author;
  /** What was meant, in a sentence: what the activity and every undo say. */
  readonly intent: string;
  readonly id?: string;
  readonly batch?: string;
  readonly batchIntent?: string;
  readonly reads?: readonly string[];
  /** Defaults to the ids the primitives write. */
  readonly writes?: readonly string[];
  readonly mutation?: MutationCall | null;
  /** Defaults to the store's clock. */
  readonly at?: string;
  readonly undoes?: string;
  readonly via?: Via;
  /** What it was based on (FR-172), checked as `ApplyOptions.lineage` is. */
  readonly lineage?: Lineage;
  /** The records (and `<id>#<field>`) its sentence read, so a seat that may not see one is served it withheld (FR-55). */
  readonly described?: readonly string[];
  /** What a connection sent out (Roadmap f-sync-guest-changes-in-history): an op of history alone, never undone. */
  readonly sentOut?: SentOut;
  /** What one of the host's acts did (Graview HQ feature:f-host-backed-kinds): an op of history alone, never undone here. */
  readonly hostActed?: HostActedOp;
}

/** `{ [key]: value }` where the value is said, and nothing where it is not: an optional key left off rather than undefined. */
const given = <K extends string, V>(key: K, value: V | undefined) => (value === undefined ? {} : { [key]: value }) as { readonly [P in K]?: V };

/** A call's arguments written out the same however their keys were ordered: what says two calls ask the same. */
const canonicalArgs = (value: unknown): string =>
  JSON.stringify(value, (_, one: unknown) => (one && typeof one === "object" && !Array.isArray(one) ? Object.fromEntries(Object.keys(one).sort().map((key) => [key, (one as Record<string, unknown>)[key]])) : one)) ?? "";

/** A record an act adds, without what it said of when it was made and touched: the op that lands it says that (`touched.ts`). */
const madeBare = (primitive: Primitive): Primitive => (primitive.op === "add-node" ? { ...primitive, node: untouched(primitive.node) } : primitive);

/** What a host hands as an op, without what it says of when a record was made or touched, an add's or a removal's: the framework's own ops say that. */
const hostBare = (primitive: Primitive): Primitive => (primitive.op === "add-node" || primitive.op === "remove-node" ? { ...primitive, node: untouched(primitive.node) } : primitive);

const HUMAN: Author = { kind: "human" };
/** The host itself, which sees what it keeps: the principal a question is asked as when no seat is named. */
const SYSTEM: Principal = { kind: "system" };

/** Who turns a module off or on: the workspace itself, `system · modules` (FR-12). */
export const MODULES_AUTHOR: Author = { kind: "system", id: "modules", name: "Modules" };

/**
 * WHETHER UNDOING AN OP PUTS BACK EXACTLY WHAT IT TOOK (FR-28).
 *
 * An op that was not an act — a repair from `repairPlan`, a migration, a
 * host's own change through `applyPrimitives` — is undone by putting the
 * records back as they were, even a record that no longer fits: undoing a
 * repair means the misfit returns, and `validateGraph` says so again. The
 * undo of an ACT is itself a change within the declaration, and is held to
 * it like any write: one whose inverse the current declaration refuses is
 * refused, and says why.
 */
const putsBack = (op: Operation): boolean => op.mutation === null && op.undoes === undefined;

/**
 * A violation's identity across judgments: the rule, what it is about, and
 * what it says. A rule that says its line breaks once per record, so with
 * a line it is the rule and the record: the values the line found, which
 * an act that leaves the rule broken may change, are not who it is (FR-159).
 * `shaped` names those rules for a judgment that has no lines yet — the
 * words not fetched, or one that could not be worked out — so a problem is
 * the same problem before the words arrive and after (`shapedRules`).
 */
export function violationKey(v: Violation, shaped?: ReadonlySet<string>): string {
  return `${v.invariant}|${v.subjectId ?? ""}|${v.line || shaped?.has(v.invariant) ? v.label : v.message}`;
}

/** Every rule, as `violationKey` reads its `shaped`: a problem known by its rule, its record and its name. */
/** The derived acts that take a record out or fold it away: riding the making of a kind, they reach only what the principal made (W-201). */
const UNMAKING: ReadonlySet<string> = new Set(["remove", "archive", "unarchive", "merge"]);
const EVERY_RULE = { has: () => true } as unknown as ReadonlySet<string>;

/** The rules that have a shape, by name: what `violationKey` keys by the rule and the record. */
export const shapedRules = (rules: readonly Pick<InvariantDefinition, "name" | "shape">[]): ReadonlySet<string> => new Set(rules.filter((rule) => rule.shape).map((rule) => rule.name));

/**
 * WHAT A CHANGE BROKE AND MENDED: the problems after it that were not
 * before, and those before that are not after, each known by its
 * `violationKey` — a problem judged before the words arrived is the same
 * problem after.
 */
export function problemsMoved(rules: readonly Pick<InvariantDefinition, "name" | "shape">[], before: readonly Violation[], after: readonly Violation[]) {
  const shaped = shapedRules(rules);
  const key = (v: Violation) => violationKey(v, shaped);
  const was = new Set(before.map(key));
  const is = new Set(after.map(key));
  const introduces = after.filter((v) => !was.has(key(v)));
  const resolves = before.filter((v) => !is.has(key(v)));
  if (introduces.length === 0 || resolves.length === 0) return { introduces, resolves };
  /*
   * REWORDED IS NOT MENDED (the ninth walk, W-191). A rule that is a
   * function says its count in its message — "not opened for 22 days" —
   * so the day turning, or an act that leaves it broken, rewords it. The
   * same rule about the same record under the same name, said differently,
   * is the problem it was: paired off one for one, it is neither made nor
   * mended.
   */
  // Who a problem is when its words are set aside: its rule, its record and its name, as a rule with a line is known.
  const who = (v: Violation) => v.subjectId && violationKey(v, EVERY_RULE);
  // Each mended problem's who, until a reworded one is paired off with it (null).
  const left: (string | undefined | null)[] = resolves.map(who);
  return {
    introduces: introduces.filter((v) => {
      const at = who(v) ? left.indexOf(who(v)) : -1;
      return at < 0 || ((left[at] = null), false);
    }),
    resolves: resolves.filter((_, at) => left[at] !== null),
  };
}

/**
 * The unit of the framework an app holds: a graph, the log it folds from,
 * the mutations that may touch it and the invariants that judge it.
 *
 * Human and agent edits go through exactly the same path, which is why an
 * agent's work needs no bespoke observability layer — it produces the same
 * diff a human edit does, carrying the same attribution.
 */
/**
 * An op a store could not take: its primitives do not fit the graph (a node
 * it patches is not there, an edge to nowhere, a field the schema refuses).
 * Nothing it was handed has landed — the store is as it was — and `op` says
 * which one, with the graph's own error as `cause`.
 */
export class ReceiveError extends Error {
  constructor(
    readonly op: Operation,
    cause: unknown,
  ) {
    super(`Op "${op.id}" (${op.intent}) could not be applied: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "ReceiveError";
  }
}

/** What `Store.rebase` is handed. */
export interface Rebase {
  /** The server's ops, in its order, to land under whatever is pending. Ops the log already holds are skipped. */
  readonly confirmed: readonly Operation[];
  /** This store's batches still awaiting a verdict, oldest first: rolled back, then applied again on top. */
  readonly pending: readonly string[];
  /** This store's batches the server has answered or refused: rolled back and not applied again. */
  readonly drop?: readonly string[];
}

/** What a rebase did. */
export interface RebaseResult<S extends AnySchema> {
  /** The net change, as subscribers heard it. */
  readonly diff: GraphDiff<NodeOfSchema<S>>;
  /** The server's ops that landed, as this log numbers them. */
  readonly confirmed: readonly Operation[];
  /** The pending batches' ops, applied again. */
  readonly pending: readonly Operation[];
  /** Pending batches that no longer apply on top, and why; they are no longer in the log. */
  readonly refused: readonly { readonly batch: string; readonly error: unknown }[];
}

/**
 * What `Store.adopt` is handed (FR-53): the server's whole state, as
 * `GET /graview/state` answers it, and this store's own batches as `rebase`
 * names them.
 */
export interface Adopt<S extends AnySchema> {
  /** The server's graph: it becomes this store's graph, in the server's order. */
  readonly snapshot: GraphSnapshot<NodeOfSchema<S>>;
  /** The server's log, whole or from its undo horizon on: it becomes this store's log. */
  readonly log: readonly Operation[];
  /** The epochs the log folds from (FR-27), the checkpoint among them when it was compacted. */
  readonly epochs?: readonly Epoch[];
  /** The seq `log` begins at when it was compacted and its checkpoint is not among `epochs` (FR-23). */
  readonly horizon?: number;
  /** This store's batches still awaiting a verdict, oldest first: applied again on top. */
  readonly pending?: readonly string[];
  /** This store's batches the server has answered or refused: not applied again. */
  readonly drop?: readonly string[];
  /** The fields of `snapshot` that are previews (`StoreOptions.deferred`). */
  readonly deferred?: DeferredFields;
}

/** What an adoption did. */
export interface AdoptResult<S extends AnySchema> {
  /** The net change, as subscribers heard it. */
  readonly diff: GraphDiff<NodeOfSchema<S>>;
  /** The server's ops this store did not hold before, as its log numbers them. */
  readonly adopted: readonly Operation[];
  /** The pending batches' ops, applied again. */
  readonly pending: readonly Operation[];
  /** Pending batches that no longer apply on the server's graph, and why; they are not in the log. */
  readonly refused: readonly { readonly batch: string; readonly error: unknown }[];
}

/**
 * A CALL NAMES AN ACT THE APP DOES NOT HAVE. Its message lists every act
 * the store has, for the developer reading it; `mutation` is the name the
 * call gave, so a surface that tells a person can say only that (FR-46).
 */
export class UnknownMutationError extends GraphError {
  /** The act the name most nearly says, when one does: what a refusal asks "did you mean …?" of. */
  readonly nearest: string | undefined;
  constructor(
    readonly mutation: string,
    registered: readonly string[],
  ) {
    const nearest = nearestAct(mutation, registered);
    super(`Unknown mutation "${mutation}"${nearest ? ` — did you mean "${nearest}"?` : ""}`, `Registered: ${registered.join(", ") || "(none)"}`);
    this.name = "UnknownMutationError";
    this.nearest = nearest;
  }
}

/** The batch each op was in, by op id: what an undo replayed after them reads its targets' batches from. */
const batchesOf = (ops: readonly Operation[]): ReadonlyMap<string, string> => new Map(ops.map((op) => [op.id, op.batch]));

/**
 * A tag nobody else's store is using, for this store's batch ids. Drawn
 * from the platform's random source where there is one, which every page
 * and Node 22 has.
 */
/** The most seats `kindsKeptFrom` keeps an answer for at once: past it, the answers kept are let go and worked out again as asked. */
const KEPT_KINDS_SEATS = 64;

/**
 * THE SEAT A KEPT-KINDS ANSWER IS FOR: exactly what working it out reads of
 * a principal — its kind, its id, its roles, the profile it is judged by
 * (`profileOf`'s reading, not the fields it reads that from), and the same
 * of whom it acts for — each read by name, never the principal serialized
 * whole, and roles in one order. What it does not read (a session, a
 * display name, which visitor of a shared seat) is no part of it, so a seat
 * every visitor shares is one entry. Only strings are said: a kind, an id
 * or a role that is anything else, or a seat past eight deep, has no key,
 * and its answer is worked out each time and kept for nobody.
 */
function keptKindsSeat(principal: Principal, depth = 0): string | undefined {
  if (typeof principal !== "object" || principal === null) return undefined;
  const behalf = principal.onBehalfOf as Principal | null | undefined;
  // No one to act for, as `actingAs` reads it, absent or null; said apart, since `isSystem` asks which.
  const behind = behalf === undefined ? "absent" : behalf === null ? "null" : depth < 8 ? keptKindsSeat(behalf, depth + 1) : undefined;
  if (behind === undefined) return undefined;
  const kind: unknown = principal.kind;
  const id: unknown = principal.id;
  const given: unknown = principal.roles;
  if ((kind !== undefined && typeof kind !== "string") || (id !== undefined && typeof id !== "string")) return undefined;
  if (given !== undefined && (!Array.isArray(given) || !given.every((role) => typeof role === "string"))) return undefined;
  const roles = given === undefined ? null : [...new Set(given as readonly string[])].sort();
  const profile = profileOf(principal);
  // And the record the store bound it to (`seatedIn`, read before this is asked): a binding and its undo are two seats.
  // And the seat bounding it (`Principal.boundBy`): a bounded seat is never the seat alone.
  const within = principal.boundBy === undefined ? null : depth < 8 ? keptKindsSeat(principal.boundBy, depth + 1) : undefined;
  if (within === undefined) return undefined;
  // And whether it is a visitor, a shared seat or one on a link (`admitsSeat`): never the member's answer. Which visitor of a shared seat is no part of it.
  const visiting = [principal.shared === true, principal.linkVisitor === true];
  return JSON.stringify([kind ?? null, id ?? null, roles, profile ? [profile.id, profile.name] : null, boundPersonOf(principal) ?? null, behind, ...visiting, ...(within === null ? [] : [within])]);
}

function storeTag(): string {
  const random = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  const bytes = new Uint8Array(6);
  if (random?.getRandomValues) random.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map((byte) => byte.toString(36).padStart(2, "0")).join("");
}

/** Whether anything in a parsed expression calls `now()`. */
const callsNow = (value: unknown): boolean => typeof value === "object" && value !== null && (((value as { t?: unknown }).t === "call" && (value as { fn?: unknown }).fn === "now") || Object.values(value).some(callsNow));

/**
 * WHETHER A STORE'S RULES MAY ANSWER OTHERWISE WITH NOTHING BUT THE TIME OF
 * DAY MOVED: one calls `now()`, or is written in code and says it reads the
 * clock (its body cannot be read), or the app works a computed field out
 * with `now()`, which any rule may read. Over-counting is safe: such a
 * store judges its rules fresh each time, as every store once did. A rule
 * reading `today()` alone is not one: the day is part of what
 * `Store.violations` keys on.
 */
const readsTheTimeOfDay = (schema: AnySchema, rules: readonly InvariantDefinition[]): boolean =>
  /\bnow\s*\(/.test(JSON.stringify([schema.computed, schema.definitions.map((definition) => (definition as { computed?: unknown }).computed)])) ||
  rules.some((rule) => rule.readsTheClock || callsNow([rule.shape?.require, rule.shape?.when, rule.shape?.covers, rule.shape?.says]));

export class Store<S extends AnySchema> {
  readonly schema: S;
  readonly graph: Graph<S>;
  readonly log: OperationLog;
  private readonly mutations = new Map<string, AnyMutationDefinition<S>>();
  /** The store's own "Keep this link" (FR-172), when the app declared none by that name. */
  private keeper: AnyMutationDefinition<S> | undefined;
  /** "Type text", when the store answers to its own (Roadmap f-collab-text). */
  private typer: AnyMutationDefinition<S> | undefined;
  /** "Vote on a suggestion" (Roadmap f-suggestion-votes), when the app declared no act by that name. */
  private voter: AnyMutationDefinition<S> | undefined;
  /** "Propose changes" (Roadmap f-proposals-for-review), when the app declared no act by that name. */
  private proposer: AnyMutationDefinition<S> | undefined;
  /** "Bind a person" and "Move a person" (Roadmap f-invite-binds-existing-person, f-rebind-after-acting), by name: answered where a kind is the people, offered by no list. */
  private readonly binders = new Map<string, AnyMutationDefinition<S>>();
  /** Whether an act is one `@graview/core/binding` made: judged by it, and offered by no list. */
  private isBinder(mutation: AnyMutationDefinition<S> | undefined): boolean {
    return mutation !== undefined && this.binders.get(mutation.name) === mutation;
  }
  private readonly invariants: readonly InvariantDefinition<S>[];
  private readonly invariantOptions: EvaluateOptions<S>;
  readonly policy: Policy | undefined;
  /** When edits reach readers (`StoreOptions.publishing`). */
  readonly publishing: Publishing | undefined;
  /** What the declaration says of suggestions as a whole (`StoreOptions.tidying`). */
  readonly tidying: AppTidying | undefined;
  /** What the host says of votes from a shared or signed-out seat (`StoreOptions.votes`). */
  readonly votes: VotesOptions | undefined;
  /**
   * The intelligence the app declared, so a surface can read the DOORS.
   *
   * The store already held the allowlist to enforce it; a seat that wants to
   * offer "copy the prompt" or "send from here" according to what was
   * declared needs the declaration itself, and the store is what every
   * surface already has.
   */
  readonly intelligence: readonly IntelligenceProviderDeclaration[];
  /** What each declared agent may do, by provider name. */
  private readonly may = new Map<string, ReadonlySet<string>>();
  private readonly by: Author | Principal;
  private readonly declaredModules: ModuleMap | undefined;
  private readonly startingModules: readonly string[] | undefined;
  /** Whether chat is on: unless the host opened the store with `chat: false` (`chatOn`). */
  readonly chat: boolean;
  /** The talk its host supplied (`StoreOptions.talk`), said in full; undefined where it supplied none. */
  readonly talk: TalkOptions | undefined;
  /** The projection, and the log it was read from: its length and its last op. */
  /* Where the log was last found, folded to its head, to be the graph held (`folded`), and the checkpoints made from that fold. */
  private foldedHead: { readonly length: number; readonly last: Operation | undefined; readonly revision: number; readonly epochs: readonly Epoch[]; readonly bases: Map<unknown, number> } | undefined;
  private projected: { readonly projection: ModuleProjection; readonly length: number; readonly last: string | undefined; readonly said: readonly string[] | undefined } | undefined;
  private readonly nextId: () => string;
  private readonly now: () => string;
  /** Which stored pictures a seat may attach, as the host said (`StoreOptions.mayAttach`). */
  private readonly mayAttach: StoreOptions<S>["mayAttach"];
  private readonly seatMarks: StoreOptions<S>["seatMarks"];
  private readonly markSecret = storeTag() + storeTag() + storeTag();
  /** Whether this store has said, once, that it marks with a secret of its own (in development only). */
  private toldOfOwnSecret = false;
  /** Which far records an act may link, as the host said (`StoreOptions.refusesLinkTo`). */
  private readonly refusesLinkTo: StoreOptions<S>["refusesLinkTo"];
  /** Whether a link to the host's records is the server's to judge (`StoreOptions.hostLinksJudgedByServer`): a page's store, which no server may serve others from or hand the host (`refuseHostLinksJudgedElsewhere`). */
  readonly hostLinksJudgedByServer: boolean;
  /** Whether any kind links the host's records: one that has none never looks. */
  private readonly linksHost: boolean;
  /** While `askLinks` gathers the links a change writes, or a change applies with `ApplyOptions.links`: those links, or the host's answers (`@graview/core/linked`). */
  [LINK_STATE]?: LinkState;
  private readonly validate: boolean;
  private readonly mintBatch: (kind: "batch" | "undo") => string;
  /**
   * THE TAG THIS STORE MINTS ITS OWN BATCHES UNDER — `batch:<tag>:<n>` —
   * when it mints them its default way; undefined when `batchIds` says
   * otherwise. A server that takes batch ids from clients refuses this tag
   * from one, so nothing the store lands later joins a client's batch.
   */
  readonly batchTag: string | undefined;
  private counter = 0;
  /** The default op id generator's count. */
  private opCount = 0;
  /** Above zero while a rebase applies its pending calls again: they are told as one change at the end. */
  private quiet = 0;
  /** True of a rehearsal (`previewAll`): what it does is told to nobody. */
  private rehearsing = false;
  /** True of a rehearsal for a suggestion: the actor is held to what a person said, not to the declaration's `tidying`, since a person decides it. */
  private suggesting = false;
  /** True of a rehearsal for a proposal (Roadmap f-proposals-for-review): an act its author may propose is let through, as it will be for whoever accepts it. */
  private proposing = false;
  /**
   * The day a host last ticked this store to (FR-176), and the day the clock
   * read when it did: what its rules are judged on, where nothing pins one,
   * until the clock's day moves past the one it was ticked on — a timer
   * that slept through midnight never leaves the store on yesterday.
   */
  private ticked: { readonly day: string; readonly on: string } | undefined;
  /** The app's time zone (`StoreOptions.timeZone`): the day today() reads is the date there. */
  readonly timeZone: string | undefined;
  /** The zone the app declares (`StoreOptions.appTimeZone`): what the rule language reads an instant on. */
  readonly appTimeZone: string | undefined;
  /**
   * THE ZONE THE STORE'S DAY IS IN: the app's, else UTC's where the host
   * gave only its own clock (`timeZone` with `appTimeZone: null`), else none
   * — the clock as it reads. What `today()` says, the day rules are judged
   * on, and the midnight `tickEachDay` turns it at: an app with no zone keeps
   * UTC's day on every host.
   */
  get dayTimeZone(): string | undefined {
    return this.appTimeZone ?? (this.timeZone ? "UTC" : undefined);
  }
  /** Where this store stands in the past, when it is one (`pastOf`): read, never changed. */
  readonly past: PastPoint | undefined;
  /** Whether no act is taken here at all (`StoreOptions.readOnly`). */
  readonly readOnly: boolean;
  /** How often `pastOf` keeps a point to fold from, in ops (`StoreOptions.pastEvery`). */
  readonly pastEvery: number;
  /** What `version` reads: each time this store told its subscribers something, or would have. */
  private told = 0;
  /**
   * THE SIGHT CLOCK (Graview HQ feature:f-sights-say-a-control-plane): the
   * instant every sight that reads the clock is judged at, and how many
   * times it has moved past an instant an answer flipped at. It moves only
   * there — between two flips no answer differs — so every reading keyed
   * by `version` stays whole until one does (`sightClock`).
   */
  private sightAt: number;
  private sightEpoch = 0;
  private readonly wall: () => number;
  /** The next instant an answer flips at, as of the graph revision and the clock it was worked out for. */
  private flipAt: { readonly revision: number; readonly at: number; readonly next: number | undefined } | undefined;
  /** Whether the policy holds a sight that reads the clock, kept for the policy it was asked of. */
  private clocked: { readonly policy: Policy | undefined; readonly reads: boolean } | undefined;
  /** Whether a move of the sight clock found on a read is still to be told to the subscribers. */
  private sightToTell = false;
  private readonly listeners = new Set<(diff: GraphDiff<NodeOfSchema<S>>, ops: readonly Operation[]) => void>();

  constructor(handed: StoreOptions<S>) {
    // The host's rooms folded in where it supplied talk (Graview HQ feature:f-talk-to-the-app): the schema, acts and policy of `withTalk`.
    const options = talkedParts(handed as never) as StoreOptions<S>;
    if (handed.limits) {
      if (!LIMITS.hold) throw new GraphError("Import @graview/core/limits to hold a store to limits.");
      LIMITS.hold(this, handed.limits);
    }
    // Said to the page only where the rooms were folded in: a schema no fold made has none to offer.
    this.talk = talkOfSchema(options.schema) !== undefined ? talkOptionsOf(handed.talk) : undefined;
    this.pastEvery = Math.max(1, options.pastEvery ?? 64);
    this.readOnly = handed.readOnly === true;
    this.past = options.past;
    this.schema = options.schema;
    this.invariants = options.invariants ?? [];
    this.invariantOptions = options.invariantOptions ?? {};
    this.timeZone = options.timeZone;
    this.appTimeZone = options.appTimeZone === null ? undefined : (options.appTimeZone ?? options.timeZone);
    // A store that knows its app's zone begins on the day there, so the first turn of the day says what it moved.
    if (this.dayTimeZone) this.ticked = { day: isoToday(this.dayTimeZone), on: isoToday(this.dayTimeZone) };
    // Who sees a place sees its point, and no one else (`place-points.ts`, taught to the store by field sight).
    this.policy = FIELD_SIGHT.points?.(options.policy, options.schema) ?? options.policy;
    this.publishing = options.publishing;
    this.tidying = options.tidying;
    this.votes = options.votes;
    this.by = options.principal ?? UNSEATED;
    this.intelligence = options.intelligence ?? [];
    for (const provider of options.intelligence ?? []) {
      if (provider.may) this.may.set(provider.name, new Set(provider.may));
    }
    this.declaredModules = options.modules;
    this.startingModules = options.enabledModules;
    this.chat = options.chat !== false;
    this.nextId = options.ids ?? (() => `op${++this.opCount}`);
    this.now = options.now ?? (() => new Date().toISOString());
    this.wall = options.sightClock ?? Date.now;
    this.sightAt = this.wall();
    this.mayAttach = options.mayAttach;
    this.seatMarks = options.seatMarks;
    this.refusesLinkTo = options.refusesLinkTo;
    this.hostLinksJudgedByServer = options.hostLinksJudgedByServer === true;
    if (this.hostLinksJudgedByServer && options.refusesLinkTo) throw new TypeError("hostLinksJudgedByServer is a page's own store's, never one that judges links (refusesLinkTo).");
    this.linksHost = (this.schema.definitions as readonly unknown[]).some((definition) => [...linkedRelations(definition as never).values()].some(isHostRelation));
    this.validate = options.validate ?? true;
    const tag = storeTag();
    this.batchTag = options.batchIds ? undefined : tag;
    this.mintBatch = options.batchIds ?? ((kind) => `${kind}:${tag}:${++this.counter}`);

    // A store of the past offers no act: not one declared, derived or kept (Roadmap f-playback).
    for (const mutation of options.past ? [] : (options.mutations ?? [])) {
      if (this.mutations.has(mutation.name)) {
        throw new GraphError(`Duplicate mutation "${mutation.name}"`);
      }
      // A name the framework keeps for an act of its own is never an app's (`binding-act-taken`): the framework's answers it.
      if (isBindingAct(mutation.name)) continue;
      this.mutations.set(mutation.name, mutation);
    }
    /*
     * THE DERIVED ACTS, registered like any other. A field you could set at
     * creation, you can change: each kind with settable fields nobody writes
     * gets `edit-<kind>`. What was made can be unmade: each kind gets
     * `remove-<kind>`. Both titled, logged, undoable, judged by the
     * invariants — and by the policy, through the acts that already write or
     * create the kind (see `permits`). Nothing an app declares is replaced.
     */
    for (const mutation of options.past ? [] : deriveMutations(options.schema, (options.mutations ?? []).filter((mutation) => !isBindingAct(mutation.name)))) {
      this.mutations.set(mutation.name, mutation);
    }
    // "Keep this link" (FR-172): answered by every store, offered by no list. An app's own `keep-link` keeps its name.
    if (!options.past && !this.mutations.has(KEEP_LINK)) {
      this.keeper = keepLinkMutation(options.schema);
      this.mutations.set(KEEP_LINK, this.keeper);
    }
    // "Vote on a suggestion" (Roadmap f-suggestion-votes): answered by every store, offered by no list. An app's own `vote-suggestion` keeps its name.
    if (!options.past && !this.mutations.has(VOTE_SUGGESTION)) {
      this.voter = voteSuggestionMutation();
      this.mutations.set(VOTE_SUGGESTION, this.voter);
    }
    // "Propose changes" (Roadmap f-proposals-for-review): answered by every store, offered by no list.
    if (!options.past && !this.mutations.has(PROPOSE_CHANGES)) {
      this.proposer = proposeChangesMutation();
      this.mutations.set(PROPOSE_CHANGES, this.proposer);
    }

    const horizon = given("horizon", options.horizon);
    const validate = { validate: this.validate };
    if (options.log) {
      // Hydrate: the history as recorded, and the graph as stored — or, with none stored, folded from the history.
      this.log = OperationLog.from(options.log, options.epochs, horizon);
      const last = this.log.lastEpoch();
      this.graph = options.snapshot
        ? Graph.from(options.schema, options.snapshot, validate)
        : this.log.fold(options.schema, { ...validate, ...(last ? { from: last } : {}) });
      // A graph stored before records kept when they were touched says so from the ops its log still holds, and no more (`touched.ts`).
      if (options.snapshot) this.graph.touchFrom(this.log.all());
    } else {
      this.log = OperationLog.from(
        [],
        options.epochs ?? (options.snapshot ? [{ seq: options.horizon ?? 0, base: options.snapshot }] : []),
        horizon,
      );
      this.graph = Graph.from(options.schema, options.snapshot ?? { nodes: [], edges: [] }, validate);
    }

    // Long text that arrived as previews (Graview HQ feature:f-page-keeps-its-copy): held back until it is filled.
    if (options.deferred) this.holdBack(options.deferred);

    // An app's own `message` kind never opens over the framework's kept conversations as its own records (Graview HQ feature:f-host-turns-chat-off).
    refuseKeptTalkTaken(options.schema, this.graph as never, this.log.all());

    // Whom each seat was ever bound to, so who touched a record is said as the person by whatever reads the graph (`personSaidFor`).
    this.graph.everBound = () => everBound(this as never);
    this.graph.servedTold = () => servedTold(this);
    // What its server said its own seat holds where the page holds no membership to read, for that seat alone (Graview HQ feature:f-held-in-everywhere-it-is-judged).
    this.graph.heldServed = (principal) => (servedToSeat(this, principal) ? servedHeld(this) : undefined);
    // Which of its graph's writes no rule can read, so its rules' judgment is carried past them (`violations`).
    this.graph.subscribe((diff) => this.heardWrite(diff as GraphDiff<never>));

    /*
     * A HYDRATED STORE COUNTS ON FROM WHERE THE LOG LEFT OFF.
     *
     * Both counters started at zero whatever history was handed in, so the
     * first change after a reload was minted `op1` in `batch:1` — ids the
     * log already held. `batches()` groups by batch id, so the new work was
     * filed under the FIRST turn ever taken: the activity rail went on
     * saying "Add a person" and never grew, undoing that turn would have
     * taken the new change with it, and `log.get(id)` answered with the
     * older op of the two. Every app that remembers anything did this on
     * its second visit.
     *
     * Only the DEFAULT generators are wound forward; an app that supplies
     * its own `ids` owns their uniqueness.
     */
    if (options.past) return;
    this.countPastTheLog();
    tellTheWatchOfAStore(this);
  }

  /** Refuses any change to a store of the past (Roadmap f-playback). */
  private stillNow(): void {
    if (this.past) throw new PastError(this.past);
  }

  /** Refuses any change to a read-only store (`StoreOptions.readOnly`), as `permits` refuses its calls. */
  private writable(name: string): void {
    this.stillNow();
    if (this.readOnly) throw new PermissionDeniedError(readOnlyRefusal(name));
  }

  /** Winds the default op and batch counters past every id the log holds, and past the horizon (FR-23). */
  private countPastTheLog(): void {
    this.countPast(this.log.all());
  }

  /**
   * Winds the default op and batch counters past the ids of `ops`, and past
   * the horizon (FR-23). EVERY PATH THAT TAKES OPS CALLS IT (FR-204): the
   * constructor and `adopt` with the whole log, `receive`, `rebase` and
   * `append` with the ops they took. A store opened on part of a log that
   * received the rest went on minting from where the part ended, and named
   * its next change with an id the rest held: undoing one of the pair
   * undid both, a client dropped the second as already known, and a backup
   * holding both could not be imported.
   */
  private countPast(ops: readonly Operation[]): void {
    const trailing = (value: string): number => {
      const digits = /(\d+)$/.exec(value);
      return digits ? Number(digits[1]) : 0;
    };
    for (const op of ops) {
      this.counter = Math.max(this.counter, trailing(op.batch));
      this.opCount = Math.max(this.opCount, trailing(op.id));
    }
    // Behind an undo horizon (FR-23) are ids the log no longer holds: count on past them all.
    if (this.log.horizon > 0) this.opCount = Math.max(this.opCount, this.log.length);
  }

  /**
   * What the enabled modules work out to; every surface reads this one answer.
   *
   * READ FROM THE LOG (FR-12): the set the last `system · modules` op says,
   * or the one the store was opened with when no op has said one. Kept
   * between reads and re-read only past what it has read — a log only ever
   * grows at its end, and a rebase that cut it is read again from the start.
   */
  /**
   * WHERE WHAT THIS STORE SERVES ENDS: the ops before this seq are in what
   * it reads, none after. A store's own is its head (`log.length`), a past
   * (`pastOf(store, seq)`) is `seq`, and a seat's view (`seenBy`) is the
   * seq that seat is served through — the head today. A seat's served state
   * may end before the head, chosen by policy (docs/stability.md, "Served
   * state and the head"), as narrowing; a write is always judged at the
   * head, whatever this says. Read-only: nothing sets it.
   */
  get servedSeq(): number {
    return this.log.length;
  }

  /**
   * HOW FAR READERS ARE SERVED (Roadmap f-publishing-lifecycle): the
   * `publishedThrough` of the last publish that stands, or `undefined`
   * when nothing was ever published. Read from the log, as the modules
   * are, and kept between reads while the log is the one it was read from.
   */
  get publishedSeq(): number | undefined {
    return PUBLISHING.seq?.(this);
  }

  /**
   * "PUBLISH" (Roadmap f-publishing-lifecycle): answered by every store of
   * an app whose readers are served what was published, and that declared
   * no act by the name, once `@graview/core/publishing` is loaded.
   */
  private get publisher(): AnyMutationDefinition<S> | undefined {
    return PUBLISHING.act?.(this, this.mutations) as AnyMutationDefinition<S> | undefined;
  }

  get modules(): ModuleProjection {
    const all = this.log.all();
    const last = all.at(-1)?.id;
    const held = this.projected;
    if (held && held.length === all.length && held.last === last) return held.projection;
    let said: readonly string[] | undefined;
    let from = 0;
    if (held && held.length <= all.length && (held.length === 0 || all[held.length - 1]?.id === held.last)) {
      said = held.said;
      from = held.length;
    }
    for (let at = all.length - 1; at >= from; at--) {
      const stated = all[at]!.enabledModules;
      if (stated !== undefined) {
        said = stated;
        break;
      }
    }
    // No op in the tail says a set: the one the checkpoint kept stands, since the op that said it was archived with it (FR-12, FR-23).
    said ??= this.log.horizonEpoch()?.enabledModules;
    const projection =
      held && said === held.said ? held.projection : resolveModules(this.declaredModules, said ?? this.startingModules);
    this.projected = { projection, length: all.length, last, said };
    return projection;
  }

  /** Whether a seat this store was given is told a record's four (`toldTouches`), the judgment `offersTouches` asks of it without importing it. */
  [TOLD_TO](by: Principal): boolean {
    return toldTouches(this as never, by);
  }

  /**
   * TURN MODULES OFF OR ON, AS AN OP (FR-12).
   *
   * The enabled set is a fact about the workspace — usually what it pays
   * for — and changing it is history: one op, authored `system · modules`,
   * saying the set it leaves (`enabledModules`) in a sentence a person can
   * read. It touches no record, so it folds to nothing and takes nothing
   * away: a module off is a horizon, and turning it on again brings every
   * record back as it was. Not undone: the set changes by turning a module
   * the other way. `undefined` is every declared module. Nothing is written
   * when the set is the one the store already has.
   */
  setEnabledModules(enabled: readonly string[] | undefined, options: { readonly via?: Via; readonly batch?: string } = {}): Operation | undefined {
    this.writable("set-enabled-modules");
    const before = this.modules.enabled;
    const after = resolveModules(this.declaredModules, enabled).enabled;
    const off = [...before].filter((name) => !after.has(name));
    const on = [...after].filter((name) => !before.has(name));
    if (off.length === 0 && on.length === 0) return undefined;
    const named = (names: readonly string[]): string =>
      names
        .map((name) => {
          const kinds = this.declaredModules?.[name]?.kinds ?? [];
          return kinds.length > 0 ? kinds.map((kind) => pluralOf(this.schema, kind)).join(", ") : name;
        })
        .join(", ");
    const said = [off.length > 0 ? `Turn off ${named(off)}` : "", on.length > 0 ? `turn on ${named(on)}` : ""].filter(Boolean).join("; ");
    const op: Operation = {
      id: this.nextId(),
      seq: this.log.length,
      batch: this.ownBatch(options.batch) ?? this.mintBatch("batch"),
      author: MODULES_AUTHOR,
      intent: capitalize(said),
      mutation: null,
      primitives: [],
      reads: [],
      writes: [],
      at: this.now(),
      ...given("via", options.via),
      enabledModules: [...after].sort(),
    };
    this.log.append(op);
    this.notify(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, [op]);
    return op;
  }

  /**
   * The act a logged op names, as this store holds it, or undefined: never
   * refused for chat or a module being off, so what is already in the log
   * is judged by the act it was (Graview HQ feature:f-message-acts-judged-by-the-act).
   */
  declaredAct(name: string): AnyMutationDefinition<S> | undefined {
    return this.mutations.get(name) ?? (name === PUBLISH ? this.publisher : undefined);
  }

  mutation(name: string): AnyMutationDefinition<S> {
    const found = this.mutations.get(this.spelled(name)) ?? (name === PUBLISH ? this.publisher : undefined);
    if (!found) {
      throw new UnknownMutationError(name, [...this.mutations.keys()]);
    }
    // A refusal is a result: the mutation exists, and this workspace has its
    // module off — which is a different sentence from "unknown".
    if (!this.chat && isRoomAct(found) && !this.modules.disabledMutations.has(found.name)) {
      throw new GraphError(`Mutation "${name}" is part of chat, which this app's host has turned off`, "Chat is off here: nothing can be posted, edited or removed in a room.");
    }
    if (this.mutationDisabled(found)) {
      throw new GraphError(
        `Mutation "${name}" belongs to a module this workspace has turned off`,
        `Enabled modules: ${[...this.modules.enabled].join(", ") || "(none)"}`,
      );
    }
    return found;
  }

  /**
   * The act a name says, however it spells it: `connect-threat-partOf` is
   * `connect-threat-part-of` (`act-spelling.ts`). A name no act says stays
   * as it was given, to be refused by that name.
   */
  private spelled(name: string): string {
    // "Type text" (Roadmap f-collab-text): answered by every store once `@graview/core/typing` is loaded, and offered by no list.
    if (name === TYPE_TEXT && !this.typer && TYPING.typeText && !this.past && !this.mutations.has(name)) this.mutations.set(name, (this.typer = TYPING.typeText(this)));
    // "Bind a person" and "Move a person" (Roadmap f-invite-binds-existing-person, f-rebind-after-acting): answered where a kind is the people once the host loads `@graview/core/binding`, and offered by no list.
    if (isBindingAct(name) && !this.binders.has(name) && BINDING.act && !this.past) {
      const binder = BINDING.act(this, name) as AnyMutationDefinition<S> | undefined;
      if (binder) {
        this.binders.set(name, binder);
        this.mutations.set(name, binder);
      }
    }
    return this.mutations.has(name) ? name : (actSpelledAs(name, this.mutations.keys()) ?? name);
  }

  /**
   * WHO PROPOSED IT AND WHO VOTED FOR IT ARE THE STORE'S TO SAY (Roadmap
   * f-invite-binds-existing-person): a caller's lineage names who proposed
   * a change only as the suggestion it accepts says it, and names voters
   * only from the host's own seat — so no seat writes an account into the
   * log to see what it is served back as.
   *
   * AND SO IS WHICH SUGGESTION A CHANGE ANSWERS: a lineage names one
   * (`suggestion`, and the places it took, `items`) only on a change that
   * makes exactly what of it still waits for this author, as
   * `acceptSuggestion` makes it — permitted to them, or the change is
   * refused. Anywhere else, an undo and a host's primitives among them, it
   * is said of nothing, so a suggestion stops waiting only when it is
   * answered. Ops a host made itself (`append`) are the host's word, kept
   * as it said them.
   */
  private heldLineage(lineage: Lineage | undefined, author: Author, calls?: readonly MutationCall[]): Lineage | undefined {
    if (!lineage || (lineage.proposedBy === undefined && lineage.voters === undefined && lineage.suggestion === undefined && lineage.items === undefined)) return lineage;
    const { proposedBy: _by, voters, suggestion, items, ...rest } = lineage;
    const answers = suggestion !== undefined && calls !== undefined && this.answersSuggestion(suggestion, items, calls, author);
    const proposed = answers ? this.log.get(suggestion)?.lineage?.proposedBy : undefined;
    const system = isSystem(author as Principal);
    return {
      ...rest,
      ...(answers ? { suggestion, ...(items !== undefined ? { items } : {}) } : {}),
      ...(proposed !== undefined ? { proposedBy: proposed } : {}),
      ...(system && voters !== undefined ? { voters } : {}),
    } as Lineage;
  }

  /**
   * A batch a caller names, unless it is a suggestion's: a suggestion is
   * answered as itself, so no change joins its batch to be taken back with
   * it — or to stand in the way of taking it back.
   */
  private ownBatch(batch: string | undefined, far?: string): string | undefined {
    if (far !== undefined) {
      if (!isFarBatch(far) || far.length > 124) throw new GraphError("A change from another app is kept under far:<key>.");
      // One key, one change: a far batch already made here is never joined.
      if (this.log.opsInBatch(far).length > 0 || (this.log.horizonEpoch()?.far && Object.hasOwn(this.log.horizonEpoch()!.far!, far))) throw new GraphError("That key's change is already made here.");
      return far;
    }
    if (isFarBatch(batch)) throw new GraphError("A far: batch is a change from another app's: a change names a batch of its own.");
    if (batch !== undefined && this.log.opsInBatch(batch).some((op) => op.suggests !== undefined)) throw new GraphError("That batch is a suggestion's: a change is a batch of its own.");
    return batch;
  }

  /** Whether these calls are what of the suggestion still waits for this author, at these places (all of it, unsaid), in its order. */
  private answersSuggestion(id: string, items: readonly number[] | undefined, calls: readonly MutationCall[], author: Author): boolean {
    let waiting: ReturnType<NonNullable<typeof VOTING.waiting>>;
    try {
      waiting = VOTING.waiting?.(this, id, author as Principal);
    } catch {
      waiting = undefined;
    }
    if (!waiting) return false;
    const places = items ?? Array.from({ length: waiting.suggested }, (_, at) => at);
    if (places.length !== calls.length || new Set(places).size !== places.length) return false;
    const held = new Map(waiting.items.map((item) => [item.at, item.call]));
    const said = (call: MutationCall) => `${this.spelled(call.name)}\u0000${canonicalArgs(call.args)}`;
    return places.every((at, index) => {
      const call = held.get(at);
      return call !== undefined && said(call) === said(calls[index]!);
    });
  }

  /** A call with its act's name as the store spells it, so the log and every check read the one name. */
  private spelledCall(call: MutationCall): MutationCall {
    const name = this.spelled(call.name);
    // A record argument the act may go without, sent as "", is no value: never a record looked for (`emptyRecordsLeftOut`).
    const input = this.mutations.get(name)?.input;
    const args = input ? (emptyRecordsLeftOut(input, call.args) as MutationCall["args"]) : call.args;
    return name === call.name && args === call.args ? call : { ...call, name, args };
  }

  /** Off by module, a derived act of a kind the workspace has off, or an act of the framework's rooms where the host turned chat off. */
  private mutationDisabled(mutation: AnyMutationDefinition<S>): boolean {
    if (this.modules.disabledMutations.has(mutation.name)) return true;
    if (!this.chat && isRoomAct(mutation)) return true;
    return mutation.derived !== undefined && this.modules.disabledKinds.has(mutation.derived.kind);
  }

  allMutations(): AnyMutationDefinition<S>[] {
    // What keeps a conversation with the AI is run by the page's AI desk, never offered as an act of the app's (feature:f-conversations-in-the-graph).
    return [...this.mutations.values(), ...(this.publisher ? [this.publisher] : [])].filter((mutation) => mutation !== this.keeper && mutation !== this.typer && mutation !== this.voter && mutation !== this.proposer && !this.isBinder(mutation) && !isAiRoomAct(mutation.name) && !this.mutationDisabled(mutation));
  }

  /** The declared acts a derived act resolves its permission through; keeping a link, those that make or break its relation. */
  private viaOf(mutation: AnyMutationDefinition<S> | undefined, call?: MutationCall, principal?: Principal): readonly string[] | undefined {
    if (mutation !== undefined && mutation === this.keeper) {
      const declared = keepLinkVia(this.mutations.values(), call?.args["kind"]);
      if (declared.length > 0) return declared;
      // A relation only its derived connect and disconnect make or break: kept by whoever those are permitted to.
      const all = [...this.mutations.values()];
      return [...new Set(all.filter((one) => one.derived?.relation === call?.args["kind"]).flatMap((one) => derivedVia(this.schema, all, one) ?? []))];
    }
    // Typing into a field: whoever may run an act that writes that field of that record.
    if (mutation !== undefined && mutation === this.typer) {
      // Through an act that could run on this record now: its module on, its own rule holding for the record as this principal is served it (`wouldRun`).
      const served = principal === undefined || isSystem(principal) ? this.graph : seenBy(this, principal).graph;
      const allows = (writer: AnyMutationDefinition<S>) => !this.mutationDisabled(writer) && wouldRun(writer, this.schema, served, call?.args["node"], call?.args["field"], principal && meIn(this.schema, this.seated(principal)));
      return TYPING.via!(this.schema, [...this.mutations.values()] as never, this.subjectKindOf(call!, principal), call?.args["field"], allows as never);
    }
    if (!mutation?.derived) return undefined;
    return derivedVia(this.schema, [...this.mutations.values()], mutation);
  }

  /** What a change broke and mended, by this store's rules (`problemsMoved`). */
  private moved(before: readonly Violation[], after: readonly Violation[]) {
    return problemsMoved(this.allInvariants(), before, after);
  }

  allInvariants(): readonly InvariantDefinition<S>[] {
    return this.invariants.filter((invariant) => this.invariantEnabled(invariant));
  }

  /**
   * An invariant is off when its module is, and also when it is scoped to a
   * kind whose module is — a rule about vehicles has nothing to judge in a
   * workspace without them, and evaluating it anyway would resurrect the
   * kind through its violations.
   */
  private invariantEnabled(invariant: InvariantDefinition<S>): boolean {
    if (this.modules.disabledInvariants.has(invariant.name)) return false;
    if (invariant.scope !== "graph") {
      const kind = (invariant.scope as { kind: string }).kind;
      if (this.modules.disabledKinds.has(kind)) return false;
    }
    return true;
  }

  /**
   * Whether a principal may run a call, and — when not — who could.
   *
   * Public because an interface has to be able to ASK rather than guess: an
   * action withheld by permission is stated rather than hidden, and stating
   * it needs the same answer the enforcement uses. One source, two readings.
   */
  /**
   * Whether a change to a derived record may go back to its source
   * (Roadmap f-keep-linked): when the store judges a policy, only when its
   * author may make the source's own edit with that value.
   */
  private writesBack(principal: Principal): ((source: { readonly id: string; readonly kind: string }, field: string, value: unknown) => boolean) | undefined {
    if (!this.policy) return undefined;
    return (source, field, value) => {
      try {
        return this.permits({ name: `edit-${source.kind}`, args: { id: source.id, [field]: value } }, principal).ok;
      } catch {
        return false;
      }
    };
  }

  permits(
    call: MutationCall,
    principal: Principal = HUMAN,
  ): ReturnType<typeof permits> {
    const verdict = this.judged(call, principal);
    /*
     * THE SAME ANSWER `apply` WOULD GIVE, FOR A PERSON NOT MADE YET. What an
     * own-end grant reads of a call can be worked out only with the record
     * `$me` will be, so it is rehearsed: nothing is kept, and asking makes nobody.
     */
    if (verdict.ok && this.personFor(principal) && this.policy?.grants.some((grant) => grant.ownEnd)) {
      const refusal = this.refusedOncePersonMade(call, principal);
      if (refusal) return { ok: false, refusal } as ReturnType<typeof permits>;
    }
    return verdict;
  }

  /**
   * WHAT `apply` REFUSES OF A CALL FOR WHO MAY ONCE A PROFILE'S PERSON IS
   * MADE, telling nobody. Judged on the copy `wouldDo` keeps with the person
   * made (`withPersonMade`), one for every call asked while this store's
   * `version` stands: the several bar asks it of every chosen record for
   * every act, and a copy each was thousands of copies. `apply` asks who may
   * and what an agent was declared able to do again once the person is
   * there, and nothing else it refuses for who may reads that person, so the
   * copy answers as a rehearsal of the call would. The rest is rehearsed
   * whole, as before: a call naming a record made in its own change, a
   * proposal (its calls judged with what they make resolved), the app's own
   * actor (what people said it may not do is judged as its call compiles),
   * and a profile `apply` would not take as given.
   */
  private refusedOncePersonMade(call: MutationCall, principal: Principal): Refusal | undefined {
    const as = withValidProfile(principal) as Principal;
    try {
      const proposing = this.proposer !== undefined && this.mutations.get(this.spelled(call.name)) === this.proposer;
      if (namesMade(call) || proposing || isAutomated(as) || !this.personFor(as)) this.rehearsal().applying([call], { author: principal });
      else {
        const twin = this.withPersonMade(as);
        const spelled = twin.spelledCall(call);
        twin.permittedTo(spelled, as);
        twin.declaredTo(spelled, as);
      }
    } catch (error) {
      if (error instanceof PermissionDeniedError) return error.refusal;
    }
    return undefined;
  }

  /** What `permits` answers from the grants alone; on an undo, a call already made, so it asks no record of who took it back. */
  private judged(call: MutationCall, principal: Principal, undoing = false): ReturnType<typeof permits> {
    call = this.spelledCall(call);
    // The seat as it is bound now: `self`, `ownEnd` and `$me` read the record it was bound to, and nothing a caller said of one.
    principal = this.seated(principal);
    /*
     * The same answer `apply` would give. A declared agent's `may` narrows
     * it before the policy does; asked without it, the chat offered a
     * repair as the starter seat, which may only add, and the press met
     * "starter may not take-off here" (W-110).
     */
    // The app as it was is read, never changed (Roadmap f-playback): a control asking says so rather than offering a press.
    if (this.past) return { ok: false, refusal: { mutation: call.name, wouldNeed: [], message: "Nothing changes while you look back." } } as ReturnType<typeof permits>;
    // Nothing is taken here at all (Graview HQ feature:f-embed-read-only-mount): refused quietly, said by no face.
    if (this.readOnly) return { ok: false, refusal: readOnlyRefusal(call.name) } as ReturnType<typeof permits>;
    // Nor by a seat bounded by another's sight: it only looks (Graview HQ feature:f-seat-bounded-by-another-seat).
    if (isBounded(principal)) return { ok: false, refusal: boundedRefusal(call.name) } as ReturnType<typeof permits>;
    const narrowed = this.refusesAgent(call, principal) ?? this.namesTurnedOff(call, principal);
    if (narrowed) return { ok: false, refusal: narrowed } as ReturnType<typeof permits>;
    const mutation = this.mutations.get(call.name) ?? (call.name === PUBLISH ? this.publisher : undefined);
    const nobody = mutation && !undoing && this.noOneToBe(mutation, principal);
    if (nobody) return { ok: false, refusal: nobody } as ReturnType<typeof permits>;
    // Binding a seat to a person is judged by `@graview/core/binding`, which made the act: the host, or a grant that names it.
    if (mutation && this.isBinder(mutation)) return BINDING.judged!(this, call, principal) as ReturnType<typeof permits>;
    // Publishing is the declaration's `publishers`, not a grant's.
    if (mutation && mutation === this.publisher) return PUBLISHING.verdict!(this, principal) as ReturnType<typeof permits>;
    /*
     * A vote on a suggestion is anybody's who may see it (Roadmap f-suggestion-votes): whether they do is judged where the op is made.
     * But not a seat that is nobody in particular (Roadmap f-votes-shared-seat): every signed-out stranger served as one `anonymous`
     * cast one shared vote that any of them could flip. Refused, unless the host keeps such votes as advisory and said whose this is.
     */
    if (mutation && mutation === this.voter) {
      if (signedOutSeat(principal) && (this.votes?.advisory !== "visitors" || advisoryVoterOf(principal) === undefined)) {
        return { ok: false, refusal: { mutation: call.name, wouldNeed: [], message: SIGN_IN_TO_VOTE } } as ReturnType<typeof permits>;
      }
      return { ok: true } as ReturnType<typeof permits>;
    }
    // A proposal is its author's to make where each call it holds is one they may run or may propose (Roadmap f-proposals-for-review).
    if (mutation && mutation === this.proposer) return this.permitsProposal(call, principal);
    /*
     * KEEPING A LINK ONLY THE DERIVED ACTS MAKE is judged as they are: on
     * the record it leaves, so riding everybody's grant it reaches only the
     * links of records this principal made (W-201). A link a declared act
     * makes or breaks is that act's, which carries no such rule.
     */
    const keeping = mutation !== undefined && mutation === this.keeper && keepLinkVia(this.mutations.values(), call.args["kind"]).length === 0;
    const id = keeping ? call.args["from"] : mutation?.subject && call.args[mutation.subject.arg];
    /*
     * An own-end grant holds the records the call names at the far end of
     * what it links, and every link the act would make or break: a connect
     * on a relation of one breaks the link that was there, which no argument
     * names. A call that cannot be compiled is refused by `apply`, in its
     * own words.
     */
    const kind = this.subjectKindOf(call, principal);
    const subject = typeof id === "string" ? this.graph.getNode(id) : undefined;
    const held = (heldIn: HeldIn): boolean => subject !== undefined && mutation !== undefined && this.holdsAcross(principal, heldIn, subject, mutation, call);
    const verdict = permits(
      this.policy,
      principal,
      call.name,
      kind,
      this.viaOf(mutation, call, principal),
      typeof id === "string" ? id : undefined,
      this.words,
      () => {
        const far = this.namedIn(call, false);
        try {
          for (const one of compileMutation(this.graph, mutation!, call.args, this.sighted(principal)).primitives) if ("edge" in one && !ownsId(principal, one.edge.from) && !ownsId(principal, one.edge.to)) far.push(one.edge.to);
        } catch {
          // Refused by `apply`.
        }
        return far;
      },
      // Who made the record a derived act is about: riding only everybody's grant, it reaches what this principal made (W-201).
      mutation !== undefined && (mutation.derived !== undefined || mutation === this.typer || keeping) ? () => this.madeBy(mutation, call, id) : undefined,
      // Taking a record out, or folding it away, rides the making of the kind only over what this principal made (W-201).
      mutation?.derived !== undefined && UNMAKING.has(mutation.derived.act),
      // A grant held in a record: a role the principal holds in the call's subject, read from the memberships as the store holds them now (Graview HQ feature:f-sights-say-a-control-plane).
      held,
    );
    /*
     * A VALUE CARRIED ACROSS A LINK (Roadmap f-acts-update-linked) is each
     * far record's own edit: the act is refused, naming the record, where
     * this principal may not change one of the records its subject is
     * linked to — judged here, before `apply`, as every grant is.
     */
    if (verdict.ok && mutation?.writesLinked && typeof id === "string") {
      const refused = this.refusesLinked(mutation, id, principal);
      if (refused) return refused;
    }
    if (!verdict.ok || !mutation?.derived || !this.repeatMakes(mutation, call, id, principal)) return verdict;
    /*
     * AND A CHANGE TO ONE DAY THAT MAKES A RECORD ("change just this one",
     * "change from here" past the first day) rides the kind's edit for the
     * series, and the making of the kind for the record it makes: who may
     * retitle a shift has not been trusted with making one.
     */
    return permits(this.policy, principal, call.name, kind, removeVia([...this.mutations.values()], mutation.derived.kind), typeof id === "string" ? id : undefined, this.words, undefined, undefined, undefined, held);
  }

  /**
   * WHETHER THIS PRINCIPAL MAY PROPOSE THIS CALL AND MAY NOT RUN IT (Roadmap
   * f-proposals-for-review): the policy refuses them the act and a grant's
   * `propose` names it, on the kind the call is on. What turns an act's
   * form's button into "Propose", and what a proposal's rehearsal lets
   * through.
   */
  mayPropose(call: MutationCall, principal: Principal = HUMAN): boolean {
    if (!this.policy || this.past || signedOutSeat(principal)) return false;
    call = this.spelledCall(call);
    const mutation = this.mutations.get(call.name);
    if (!mutation || mutation === this.proposer || mutation === this.voter || this.isBinder(mutation) || this.refusesAgent(call, principal) || this.namesTurnedOff(call, principal)) return false;
    if (this.permits(call, principal).ok) return false;
    const id = mutation.subject && call.args[mutation.subject.arg];
    const subject = typeof id === "string" ? this.graph.getNode(id) : undefined;
    const seat = this.seated(principal);
    return proposes(this.policy, principal, call.name, this.subjectKindOf(call, principal), (heldIn) => subject !== undefined && this.holdsAcross(seat, heldIn, subject, mutation, call));
  }

  /**
   * A PROPOSAL'S OP (Roadmap f-proposals-for-review): the calls a "Propose
   * changes" call holds, rehearsed as its author with the grant to propose
   * standing in for the grant to run, kept as `suggest` keeps a suggestion
   * — no primitives, each call's sentence, the records they name — with
   * the author as its maker and a lineage naming them (`proposedBy`), its
   * basis the proposal in their own words, else "Proposed by Ada"; or
   * undefined when the calls would change nothing. Made here, so a store
   * answers a proposal over the wire whatever else it loaded.
   */
  private proposal(call: MutationCall, batch: string, author: Principal, via: Via | undefined): Operation | undefined {
    const { calls, intent } = call.args as { calls: MutationCall[]; intent?: string };
    if (calls.length === 0 || calls.length > MOST_PROPOSED || calls.some((one) => !one.args || typeof one.args !== "object" || Array.isArray(one.args))) throw new GraphError(`A proposal holds 1 to ${MOST_PROPOSED} changes, each an act's name and its arguments.`);
    const by = actingAs(author).id ?? author.session;
    if (by === undefined) throw new GraphError("A proposal is somebody's: sign in to propose a change.");
    const lineage = lineageOf({ basis: (intent ?? `Proposed by ${author.name ?? by}`).slice(0, 500), proposedBy: by.slice(0, 120) })!;
    const rehearsal = this.rehearsal();
    rehearsal.proposing = true;
    const planned = rehearsal.applying(calls, { author, lineage, ...given("via", via) });
    if (planned.ops.length === 0) return undefined;
    const described = [...new Set(planned.ops.flatMap((op) => op.described ?? []))];
    const own = planned.ops.filter((one) => one.mutation !== null && one.author === author);
    return {
      id: this.nextId(),
      seq: this.log.length,
      batch,
      author: keptAuthor(author),
      intent: planned.ops.map((one) => one.intent).join("; "),
      ...given("batchIntent", intent),
      mutation: null,
      primitives: [],
      reads: [],
      writes: [],
      ...(described.length > 0 ? { described } : {}),
      at: this.now(),
      ...given("via", via),
      lineage,
      suggests: calls,
      ...given("suggestsSaid", calls.length > 1 && own.length === calls.length ? own.map((one) => one.intent) : undefined),
    };
  }

  /** A "Propose changes" call, judged: every call it holds one this principal may run or may propose, from a seat that is somebody. */
  private permitsProposal(call: MutationCall, principal: Principal): ReturnType<typeof permits> {
    const no = (message: string) => ({ ok: false, refusal: { mutation: call.name, wouldNeed: [], message } }) as ReturnType<typeof permits>;
    if (signedOutSeat(principal)) return no("Sign in to propose a change.");
    const calls = Array.isArray(call.args["calls"]) ? (call.args["calls"] as MutationCall[]) : [];
    for (const one of calls) {
      if (typeof one?.name !== "string") continue;
      const verdict = this.permits(one, principal);
      if (verdict.ok || this.mayPropose(one, principal)) continue;
      return no(`Not permitted to propose this: ${verdict.refusal.message.replace(/^Not permitted: /, "")}`);
    }
    return { ok: true } as ReturnType<typeof permits>;
  }

  /**
   * The first record linked to the subject that this principal may not
   * change, as a refusal of the act naming it (Roadmap f-acts-update-linked);
   * undefined when every record the act would carry a value to is theirs to
   * edit. Each is judged as its kind's own edit is — the grants, the acts the
   * edit rides, what the principal made — over the graph as they see it.
   */
  private refusesLinked(mutation: AnyMutationDefinition<S>, subjectId: string, principal: Principal): ReturnType<typeof permits> | undefined {
    const served = isSystem(principal) ? this.graph : seenBy(this, principal).graph;
    const subject = served.getNode(subjectId);
    if (!subject) return undefined;
    const all = [...this.mutations.values()];
    for (const relation of Object.keys(mutation.writesLinked ?? {})) {
      const declaredHere = (this.schema.tryDefinition(subject.kind) as { edges?: Record<string, unknown> } | undefined)?.edges?.[relation] !== undefined;
      const far = declaredHere ? served.out(subject.id, relation) : served.in(subject.id, relation);
      for (const node of far) {
        const edit = editMutationName(node.kind);
        const own = this.mutations.get(edit);
        // With no edit of its own, judged by the acts that write it — and a grant held in a record on the record itself, as the store reads it.
        const held = (heldIn: HeldIn): boolean => holdsIn(this.policy, principal, heldIn, node, this.graph as never, this.modules.disabledKinds);
        const verdict = own ? this.permits({ name: edit, args: { [own.subject?.arg ?? "id"]: node.id } }, principal) : permits(this.policy, principal, edit, node.kind, editVia(this.schema, all, node.kind), node.id, this.words, undefined, undefined, undefined, held);
        if (verdict.ok) continue;
        const title = this.words.act?.(mutation.name) ?? mutation.name;
        const label = (this.labels ??= new LabelIndex(this.graph)).labelOf(node.id) ?? node.id;
        const noun = this.words.noun?.(node.kind) ?? node.kind;
        return {
          ok: false,
          refusal: {
            mutation: mutation.name,
            kind: subject.kind,
            wouldNeed: verdict.refusal.wouldNeed,
            message: `Not permitted: “${title}” would change “${label}”, ${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun} that is not yours to change. ${verdict.refusal.message}`,
          },
        } as ReturnType<typeof permits>;
      }
    }
    return undefined;
  }

  /** Whether a call of a repeat act makes a record (`repeatMakes`), read off the series as this principal is served it. */
  private repeatMakes(mutation: AnyMutationDefinition<S>, call: MutationCall, id: unknown, principal: Principal): boolean {
    const act = mutation.derived!.act;
    if (act !== "detach" && act !== "split") return false;
    const definition = this.schema.tryDefinition(mutation.derived!.kind);
    if (!definition) return false;
    const node = typeof id === "string" ? (isSystem(principal) ? this.graph : seenBy(this, principal).graph).getNode(id) : undefined;
    return repeatMakes(act, call.args, node as Record<string, unknown> | undefined, repeatingFields(definition as never));
  }

  /**
   * WHO MADE WHAT A DERIVED ACT CHANGES (W-201): its subject — and, for a
   * merge, the record it folds into too, which takes every tie of the one
   * folded away. Both are to be one principal's for the merge to be theirs;
   * asked before that one is chosen, the subject alone.
   */
  private madeBy(mutation: AnyMutationDefinition<S>, call: MutationCall, id: unknown): string | undefined {
    const records = recordsOf(this.log);
    const by = records.creatorOf(id as string);
    const into = call.args["into"];
    if (mutation.derived?.act === "merge" && typeof into === "string" && records.creatorOf(into) !== by) return undefined;
    return by;
  }

  /** The ids a call names in its record arguments: its subject's too, unless `subject` is false (the far ends of what it links). */
  /**
   * A GRANT HELD IN A RECORD, judged on everything the call reaches (Graview
   * HQ feature:f-sights-say-a-control-plane): the subject, every other
   * record of its kind the call names — a merge's `into` — and every record
   * the call would join the subject to by the relation `through` reads, so
   * a role held in one record never moves a record, or what it holds, into
   * one the seat holds nothing in. Those are judged as the record a role is
   * held in, by the grant's roles.
   */
  private holdsAcross(principal: Principal, heldIn: HeldIn, subject: { readonly id: string; readonly kind: string }, mutation: AnyMutationDefinition<S>, call: MutationCall): boolean {
    const graph = this.graph as never;
    const off = this.modules.disabledKinds;
    if (!holdsIn(this.policy, principal, heldIn, subject, graph, off)) return false;
    const itself: HeldIn = { ...(heldIn.as !== undefined ? { as: heldIn.as } : {}), ...(heldIn.by !== undefined ? { by: heldIn.by } : {}) };
    for (const id of this.namedIn(call, false)) {
      const other = this.graph.getNode(id);
      if (other && id !== subject.id && other.kind === subject.kind && !holdsIn(this.policy, principal, heldIn, other, graph, off)) return false;
    }
    if (heldIn.through === undefined) return true;
    let primitives: readonly Primitive[];
    try {
      primitives = compileMutation(this.graph, mutation, call.args, this.sighted(principal)).primitives;
    } catch {
      // What it would join cannot be read as this seat reads: nothing it is held in says it may.
      return false;
    }
    for (const one of primitives) {
      if (one.op !== "add-edge" || one.edge.kind !== heldIn.through || one.edge.from !== subject.id) continue;
      const far = this.graph.getNode(one.edge.to);
      if (!far || !holdsIn(this.policy, principal, itself, far, graph, off)) return false;
    }
    return true;
  }

  private namedIn(call: MutationCall, subject = true): string[] {
    const mutation = this.mutations.get(call.name);
    if (!mutation) return [];
    const at = mutation.subject?.arg;
    const values = [...(subject && at ? [call.args[at]] : []), ...nodeRefArgs(mutation.input).flatMap((ref) => (ref.name === at ? [] : [call.args[ref.name]]))];
    return values.flat().filter((value): value is string => typeof value === "string");
  }

  /** A refusal told to the watch — unless the store is rehearsing — and thrown. */
  private refuse(refusal: Refusal, by: string | undefined, told = !this.rehearsing): never {
    if (told) tellTheWatchOfARefusal(refusal, by);
    throw new PermissionDeniedError(refusal);
  }

  /** How the policy's refusals name an act and a kind: by title and noun, never by id. */
  private get words(): PolicyWords {
    return {
      act: (name) => this.mutations.get(name)?.title,
      noun: (kind) => nounOf(this.schema.tryDefinition(kind), kind),
    };
  }

  /**
   * Why a declared agent may not run this call, if it may not.
   *
   * Only ever narrows, and only for an agent: a human author has no
   * allowlist, and a provider that declared no `may` may do whatever its
   * roles allow, which is what "absent means all" has always meant.
   */
  private refusesAgent(call: MutationCall, author: Author | Principal): Refusal | undefined {
    if (author.kind !== "agent" || author.id === undefined) return undefined;
    const allowed = this.may.get(author.id);
    if (!allowed || allowed.has(call.name)) return undefined;
    const titled = (name: string) => `“${this.mutations.get(name)?.title ?? name}”`;
    const named = [...allowed].map(titled);
    return {
      mutation: call.name,
      message: `${author.id} may not ${titled(call.name)} here: it was declared able to ${
        named.length === 0 ? "do nothing else" : named.join(", ")
      }.`,
      wouldNeed: [],
    };
  }

  /**
   * A CALL THAT NAMES A RECORD OF A MODULE THAT IS OFF IS REFUSED (FR-12),
   * whoever makes it: the module's own acts are already off, and an act
   * the core owns — a rename that takes any kind — must not reach into a
   * district the workspace does not have. The sentence names the act.
   */
  private namesTurnedOff(call: MutationCall, principal: Principal = SYSTEM): Refusal | undefined {
    const off = this.modules.disabledKinds;
    if (off.size === 0) return undefined;
    // A seat the module's records are kept from is not told they are there: naming one is naming nothing (FR-55).
    if (!isSystem(principal)) return undefined;
    const mutation = this.mutations.get(call.name);
    if (!mutation || !this.namedIn(call).some((id) => off.has(this.graph.getNode(id)?.kind as string))) return undefined;
    return {
      mutation: call.name,
      message: `“${mutation.title ?? call.name}” names a record of a module this workspace has turned off.`,
      wouldNeed: [],
    };
  }

  /** Refuses a record named for an act that is of none of the kinds it takes — at its subject or any record argument — as a document's act on the wrong kind is refused. */
  private keepsToItsKinds(definition: AnyMutationDefinition<S>, call: MutationCall): void {
    const subject = definition.subject;
    if (subject && subject.kinds !== "*") this.ofKinds(definition, call.args[subject.arg], subject.kinds as readonly string[]);
    const shape = (definition.input as { shape?: Record<string, unknown> }).shape ?? {};
    for (const [name, field] of Object.entries(shape)) {
      const kinds = name === subject?.arg ? undefined : heldRefKinds(field);
      if (kinds) this.ofKinds(definition, call.args[name], kinds);
    }
  }

  private ofKinds(definition: AnyMutationDefinition<S>, id: unknown, kinds: readonly string[]): void {
    // A list of records: each one held to the kinds.
    if (Array.isArray(id)) return id.forEach((one) => this.ofKinds(definition, one, kinds));
    if (typeof id !== "string" || kinds.includes("*")) return;
    const node = this.graph.getNode(id);
    if (node && !kinds.includes(node.kind)) throw new ActRefusal(`"${definition.title ?? definition.name}" acts on ${kinds.join(" or ")}, not on ${withArticle(node.kind)}`, "invalid");
  }

  /**
   * The mark on the ids a seat mints where it may not see every record of a
   * kind (`StoreOptions.seatMarks`), by the seat's id (`ctx.me`), or by the
   * seat itself; nothing for nobody. A host hands a page its own seat's.
   */
  seatMarkOf(me: string | Principal | undefined): string | undefined {
    if (typeof me === "object") me = meIn(this.schema, this.seated(me));
    if (me === undefined) return undefined;
    if (this.seatMarks === undefined && !this.toldOfOwnSecret && (this.policy?.sees?.length ?? 0) > 0 && inDevelopment()) {
      this.toldOfOwnSecret = true;
      console.warn("[graview] This store marks the ids its seats mint with a secret it drew when it opened, so the marks change each time it opens again. Keep the app's own secret and pass StoreOptions.seatMarks: (me) => seatMark(me, secret); @graview/ship's openStore does.");
    }
    return this.seatMarks?.(me) ?? seatMark(me, this.markSecret);
  }

  /**
   * AN ACT RUNS UNDER ITS AUTHOR'S SIGHT (FR-55). Its body, its guard, its
   * refusal and its sentence read the store as the author is served it,
   * so a record the author may not see is to the act what one that does
   * not exist is: a condition that would count it does not, a refusal
   * that would quote it cannot, and a seat learns nothing from whether,
   * how or in what words its act ran. What it writes lands on the whole
   * store. A rule that must hold across what a seat may not see is an
   * invariant's to judge, not an act's. With nothing kept from the author,
   * the store's own graph.
   */
  private sighted(author: Principal | undefined): NonNullable<Parameters<typeof compileMutation<S>>[3]> {
    author = author && this.seated(author);
    // Who `$me` is: the person, for an agent acting for one (Roadmap f-act-as-me).
    const me = {
      me: author && meIn(this.schema, author),
      // The seat's own mark on the ids it mints, where it may not see every record of a kind.
      mark: this.seatMarkOf(author),
      // Who acts as themselves, and when (Graview HQ feature:f-chat-rooms): a message's author and its time.
      by: author && actingSeat(author),
      now: this.now(),
      // Which stored pictures this seat may attach (Graview HQ feature:f-chat-pictures): the host's say, else what this page uploaded.
      mayAttach: (href: string) => (this.mayAttach ? this.mayAttach(href, author && actingSeat(author)) === true : uploadedHere(href)),
      everHeld: (id: string) => recordsOf(this.log).kindOf(id) !== undefined,
      keeps: (kind: string, field: string) => mayKeepField(this.policy?.sees, kind, field),
      ...(author && this.hasNoRecord(author, false) ? { noRecord: true } : {}),
      // Kept from its own person by its sight: an act declared as done as its author is refused, in words; another act's `ctx.me` is as it was.
      ...(author && !this.hasNoRecord(author, false) && this.hasNoRecord(author) ? { selfUnseen: true } : {}),
      // The host's own may ask for an id a seat may not: it could write the same through `applyPrimitives`.
      ...(author && isSystem(author) ? { hostsOwn: true } : {}),
    };
    if (author === undefined || !hidesFrom(this, author)) return this.servedLacking().mayLack ? { ...me, check: this.keptOnServed() } : me;
    // And a seat that writes a value naming what it may not see has written its own words, though the store held them already.
    const hidden = seesId(this, author);
    return { ...me, seen: seenBy(this, author).graph as never, keepUnchanged: (value: unknown) => namesUnseen(value, hidden), seesInFull: seesEveryRecord(this as never, author), ...(this.servedLacking().mayLack ? { check: this.keptOnServed() } : {}) };
  }

  /**
   * A PAGE REFUSES A WRITE OF WHAT ITS HOST KEPT FROM IT (Graview HQ
   * feature:f-sights-say-a-control-plane), as the host would: in a store
   * that holds what its host served one seat, with field sight not loaded
   * here, a write of a field the kind requires, that some sight may keep,
   * and that the record it writes came without. Asked of the record as the
   * page holds it, so a field the host served is the seat's to write.
   * Where field sight is loaded it judges every field itself.
   */
  private keptOnServed(): (primitives: readonly Primitive[], definition: { readonly name: string }) => readonly string[] {
    return (primitives, definition) => {
      if (FIELD_SIGHT.on === true) return [];
      const lacks = this.servedLacking().mayLack!;
      for (let at = primitives.length - 1; at >= 0; at--) {
        const primitive = primitives[at]!;
        if (primitive.op !== "patch-node" && primitive.op !== "splice-text") continue;
        const held = this.graph.getNode(primitive.id) as Record<string, unknown> | undefined;
        if (!held) continue;
        const kind = String(held["kind"]);
        const shape = (this.schema.tryDefinition(kind)?.fields as { shape?: Record<string, { safeParse?(value: unknown): { success: boolean } }> } | undefined)?.shape ?? {};
        const written: Record<string, unknown> = primitive.op === "splice-text" ? { [primitive.field]: primitive.inserted } : primitive.after;
        const stray = Object.keys(written).filter((field) => !Object.hasOwn(held, field) && Object.hasOwn(shape, field) && shape[field]!.safeParse?.(undefined).success === false && lacks(kind, field));
        if (stray.length === 0) continue;
        // A splice is always a write; a field left unset is none, as the host takes it: the record keeps what it holds.
        if (primitive.op === "splice-text" || stray.some((field) => !isUnset(written[field]))) throw new InvalidArguments(definition.name, [{ path: [], message: `does not take ${stray.map((field) => `"${field}"`).join(", ")}` }]);
        const before = { ...primitive.before };
        const after = { ...primitive.after };
        for (const field of stray) delete before[field], delete after[field];
        if (Object.keys(after).length === 0) (primitives as Primitive[]).splice(at, 1);
        else (primitives as Primitive[])[at] = { op: "patch-node", id: primitive.id, before, after };
      }
      return [];
    };
  }

  /**
   * WHETHER ONE FIELD OF A RECORD IS TYPED TOGETHER (Roadmap f-collab-text),
   * read off the declaration of the record's kind, never off its value:
   * `isCollaborativeField`. False for a record that is not here.
   */
  collaborative(node: string, field: string): boolean {
    return TYPING.collaborative?.(this.schema, this.graph.getNode(node)?.kind as string | undefined, field) ?? false;
  }

  /** A whole value written over text typed together, as a splice, where `@graview/core/typing` is loaded; as written otherwise. */
  private asSplices(primitives: readonly Primitive[], base?: readonly FieldRevision[]): readonly Primitive[] {
    if (!TYPING.asSplices) return primitives;
    if (!this.heldBack.any) return TYPING.asSplices(this, primitives, base);
    // A whole value over text whose whole has not arrived is written whole: a splice of it would be made against its preview (Graview HQ feature:f-page-keeps-its-copy).
    const whole = (one: Primitive) => one.op === "patch-node" && Object.keys(one.after).some((field) => this.isDeferred(one.id, field));
    if (!primitives.some(whole)) return TYPING.asSplices(this, primitives, base);
    return primitives.flatMap((one) => (whole(one) ? [one] : TYPING.asSplices!(this, [one], base)));
  }

  /**
   * A CALL THAT NAMES A RECORD THAT IS NOT THERE FOR ITS CALLER IS REFUSED
   * AS MISSING (FR-02, FR-55) — one that does not exist, and one the caller
   * may not see, alike: the same `MissingRecordError`, the same sentence,
   * reason `missing`. Ids are minted from labels, so a seat can guess one,
   * and a refusal that told a hidden record from an absent one would tell
   * it which guesses were real. An act on a record is also a way of reading
   * it — its preview, what its rules say after — so a hidden one is never
   * acted on by a seat that may not see it. Asked of each call as it is
   * about to run, so a record an earlier call in the same gesture made is
   * there. The sentence names the act, never the id: it says the same of a
   * hidden record and an absent one, and says back nothing the seat sent.
   */
  missingFor(call: MutationCall, principal: Principal = HUMAN): MissingRecordError | undefined {
    call = this.spelledCall(call);
    const mutation = this.mutations.get(call.name);
    const named = new Set(this.namedIn(call));
    if (!mutation || named.size === 0) return undefined;
    // Served, not only in sight: a record withheld whole for a field it cannot do without is not there for this seat either.
    const seen = seenBy(this, principal).graph;
    for (const id of named) {
      if (seen.has(id)) continue;
      return new MissingRecordError(id, `“${mutation.title ?? call.name}” names a record that is not there.`);
    }
    return undefined;
  }

  /**
   * Whether a principal may run ANY act of a module drawn only for those
   * who administer it. This is the one question the interface asks before
   * offering to show the installation's own districts; the answer comes
   * from the same policy that refuses the acts.
   */
  mayAdminister(module: string, principal: Principal = HUMAN): boolean {
    const declared = this.modules.administered.get(module);
    if (!declared) return false;
    return (declared.mutations ?? []).some((name) => {
      const mutation = this.mutations.get(name);
      return !!mutation && subjectKinds(mutation).some((kind) => permits(this.policy, principal, name, kind, this.viaOf(mutation), undefined, undefined, undefined, undefined, undefined, mutation.subject ? OFFERED : undefined).ok);
    });
  }

  /**
   * The app as this seat is served it: its graph, log, history and problems
   * hold only what the policy's `sees` lets the seat see, through the seq it
   * is served (`servedSeq`), and every act still comes here, judged at the
   * head. A reader of an `on-publish` app is served what was published; a
   * collaborator the head, or — `{ as: "published" }` — what readers are
   * served, to preview it. With no `sees` and nothing held back, this store
   * itself (see `seen.ts`). Nothing promises it is the head, nor that one
   * principal has one view.
   */
  seenBy(principal: Principal, options?: SeenOptions): Store<S> {
    return seenBy(this, principal, options);
  }

  /** Whether a principal may see one record (the policy's `sees`). */
  sees(principal: Principal, id: string): boolean {
    return this.graph.has(id) && seesId(this, principal)(id);
  }

  /**
   * WHO `$me` IS FOR THIS SEAT HERE: the record it was bound to
   * (`bindPerson`), where it was; else its account's id, or its profile's
   * person (`meOf`). What a host or a view says "you" with.
   */
  personOf(principal: Principal): string | undefined {
    return meOf(this.seated(principal));
  }

  /** The seat as this store judges it now: its bound person read from the graph (`seatedIn`). */
  private seated<A extends Author>(principal: A): A {
    return seatedIn(this.graph, principal);
  }

  private labels: LabelIndex<S> | undefined;

  /**
   * WHAT A NAME GIVEN FOR A NODE ARGUMENT MEANS, to this principal (FR-33).
   *
   * An id of a record the principal may see is that record, whatever it is
   * called. Otherwise a label, case and accents aside, among the records of
   * the kinds the argument accepts; failing that, the one label the name
   * starts. Only records the principal may see are ever candidates — a
   * name never tells a seat that something it may not see exists. Several
   * matches are refused with every candidate; none says so.
   */
  resolveRef(arg: Pick<NodeRefArg, "name" | "kinds">, given: string, principal: Principal = HUMAN): RefResolution {
    const sighted = (this.policy?.sees?.length ?? 0) > 0;
    const visible = (id: string): boolean => !sighted || this.sees(principal, id);
    const named = this.graph.getNode(given);
    this.labels ??= new LabelIndex(this.graph);
    if (named && visible(given)) return { ok: true, id: given, label: this.labels.labelOf(given) ?? given, by: "id" };
    const found = this.labels.lookup(arg.kinds, given);
    // A name is a live record's when one has it, and an archived one's only when none does (FR-173).
    const live = (ids: readonly string[]): readonly string[] => {
      const kept = ids.filter((id) => !this.graph.isArchived(id));
      return kept.length ? kept : ids;
    };
    const exact = live(found.exact.filter(visible));
    const exactly = exact.length > 0;
    const candidates: RefCandidate[] = (exactly ? exact : live(found.prefix.filter(visible)))
      .map((id) => ({ id, kind: this.graph.getNode(id)!.kind, label: this.labels!.labelOf(id) ?? id }))
      .sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : a.id < b.id ? -1 : 1));
    if (candidates.length === 1) return { ok: true, id: candidates[0]!.id, label: candidates[0]!.label, by: exactly ? "label" : "prefix" };
    return refusalFor(this.schema, arg, given, candidates);
  }

  /**
   * The kinds of administered modules this principal may not see at all.
   *
   * KEPT WHILE NOTHING IT READS HAS CHANGED: for a seat under a `sees` rule
   * it is worked out from every act the seat may do, and a page asks it for
   * each link it draws. The answer is kept per seat and asked again once
   * the store has told its subscribers anything, an op is logged, a change
   * is put back, or what judges a partial sight or offers publishing is
   * loaded. A seat is what working it out reads of the principal
   * (`keptKindsSeat`), so every visitor of a shared seat is one entry; at
   * most `KEPT_KINDS_SEATS` are kept at once. Each call is handed its own
   * copy: what a caller does to it is never the next caller's answer.
   */
  kindsKeptFrom(principal: Principal = HUMAN): ReadonlySet<string> {
    // Kept for the seat as it is bound now (`seatedIn`): a binding, and its undo, is another seat's answer.
    principal = this.seated(principal);
    const all = this.log.all();
    const state = `${this.told}|${this.log.length}|${all.at(-1)?.id ?? ""}|${fieldsJudged(this) ? 1 : 0}|${PUBLISHING.act ? 1 : 0}`;
    if (this.keptKinds?.state !== state) this.keptKinds = { state, seats: new Map() };
    const seats = this.keptKinds.seats;
    const seat = keptKindsSeat(principal);
    if (seat === undefined) return this.kindsKeptNow(principal);
    let kept = seats.get(seat);
    if (!kept) {
      kept = this.kindsKeptNow(principal);
      if (seats.size >= KEPT_KINDS_SEATS) seats.clear();
      seats.set(seat, kept);
    }
    return new Set(kept);
  }

  /** What `kindsKeptFrom` keeps: the store's state it was worked out at, and each seat's answer there, never handed out. */
  private keptKinds: { readonly state: string; readonly seats: Map<string, ReadonlySet<string>> } | undefined;

  private kindsKeptNow(principal: Principal): ReadonlySet<string> {
    const kept = new Set<string>();
    // The framework's own kinds — a room's messages — stand on no list, district, home or export: they are read in their room (Graview HQ feature:f-chat-rooms).
    for (const definition of this.schema.definitions) if (isPlaceless(definition)) kept.add(definition.kind);
    for (const [name, module] of this.modules.administered) {
      if (this.mayAdminister(name, principal)) continue;
      for (const kind of module.kinds ?? []) kept.add(kind);
    }
    /*
     * A KIND THE POLICY SAYS THIS SEAT SEES NONE OF, and may not begin: no
     * district, no tab, no "none yet". Somebody browsing a showroom has no
     * test drives to see and none to book, and a Test drives page that said
     * "none yet — waiting for shoppers" was a page about other people.
     */
    const sights = this.policy?.sees ?? [];
    if (sights.length > 0 && !isSystem(principal)) {
      // What the policy offers, read-only or not: a read-only store keeps nothing more from a seat.
      const creatable = new Set((this.readOnly ? this.offeredTo(principal) : this.permittedMutations(principal)).flatMap((mutation) => mutation.creates ?? []));
      // A sight that shows only some fields shows nothing until they can be judged, as `sees` says (Roadmap f-field-sight).
      const judged = fieldsJudged(this);
      // Every kind: once a policy says who sees what, a kind no sight names is seen by nobody.
      for (const kind of this.schema.kinds as readonly string[]) {
        // Bounded by another seat's sight: a kind both seats may see some record of (Graview HQ feature:f-seat-bounded-by-another-seat).
        const seeing = seatsOf(principal).every((seat) => isSystem(seat) || sights.some((sight) => sight.kinds.includes(kind) && sightReaches(this.policy, sight, seat, kind) && ((!sight.own && !sight.via && !sight.heldIn) || seat.id !== undefined) && (judged || !partialSight(sight))));
        if (!seeing && !creatable.has(kind)) kept.add(kind);
      }
    }
    return kept;
  }

  /**
   * The mutations a principal may run at all.
   *
   * This is what narrows an agent seat's generated tool schema. The seat
   * holds a principal; its tools are what that principal can do; there is no
   * second list to keep in step.
   */
  permittedMutations(principal: Principal = HUMAN): readonly AnyMutationDefinition<S>[] {
    // A read-only store offers nobody any act (Graview HQ feature:f-embed-read-only-mount): a seat's tools and a worker view's acts are none.
    return this.readOnly ? [] : this.offeredTo(principal);
  }

  /** The mutations the policy offers a principal, read-only or not: what a sight's "who may make it sees it" reads. */
  private offeredTo(principal: Principal): readonly AnyMutationDefinition<S>[] {
    // A seat bounded by another's sight is offered nothing (Graview HQ feature:f-seat-bounded-by-another-seat).
    if (isBounded(principal)) return [];
    principal = this.seated(principal);
    const all = this.allMutations();
    const declared = permittedMutations(
      this.policy,
      principal,
      all.filter((mutation) => !mutation.derived && mutation !== this.publisher),
    );
    // Publishing is offered to the declaration's publishers (Roadmap f-publishing-lifecycle).
    const publishing = this.publisher && PUBLISHING.verdict!(this, principal).ok ? [this.publisher] : [];
    // A derived act is offered when the kind's own acts it rides are.
    const derived = all.filter(
      (mutation) =>
        mutation.derived !== undefined &&
        permits(this.policy, principal, mutation.name, mutation.derived.kind, this.viaOf(mutation), actingAs(principal).id, undefined, undefined, undefined, undefined, OFFERED).ok,
    );
    const offered = [...declared, ...publishing, ...derived];
    // One of the host's acts is offered only to whom its `by` names (Graview HQ feature:f-host-backed-kinds).
    return offered.filter((mutation) => !this.noOneToBe(mutation, principal) && byLets(mutation as never, principal));
  }

  /**
   * The kind a call acts on, read off the mutation's own subject binding.
   *
   * Undefined when the mutation declares no subject, or when the argument
   * names a node that is not there — an add, say. A grant restricted by kind
   * refuses that case rather than allowing it: the safe reading of "I could
   * not tell what this acts on" is no.
   */
  private subjectKindOf(call: MutationCall, principal: Principal = SYSTEM): string | undefined {
    const definition = this.mutations.get(call.name);
    const subject = definition?.subject;
    if (!subject) return undefined;
    const id = call.args[subject.arg];
    /*
     * NOT CHOSEN YET — offered from the far end, the subject is still to be
     * asked for. Its kind is the act's to say when it names one: asked as
     * "no kind", a grant drawn by kind ("a reviewer, on talks") refused the
     * reviewer on every topic with "a chair or a reviewer can".
     */
    if (typeof id !== "string") return subject.kinds !== "*" && subject.kinds.length === 1 ? (subject.kinds[0] as string) : undefined;
    /*
     * A record the principal is not served is judged as one that is not
     * there: its kind is not the policy's to read aloud (FR-55). Served,
     * not only in sight, as `missingFor` reads it: a record withheld whole
     * for a field it cannot do without answered a grant drawn by kind as
     * its kind, and an absent id as no kind, so the refusal told the two
     * apart.
     */
    if (!isSystem(principal) && !seenBy(this, principal).graph.has(id)) return undefined;
    return this.graph.getNode(id)?.kind as string | undefined;
  }

  /**
   * THE DAY THIS STORE'S RULES ARE JUDGED ON (YYYY-MM-DD): `invariantOptions`'
   * `today`, else its context's `today`, else the day a host ticked it to,
   * else the date in its `timeZone` when it knows the app's, else undefined
   * — the real clock. What a seat reads "this week" and "overdue" against,
   * so an app pinned to a day (a test, a demo, a replay) is asked about
   * that day, and an app in New York about New York's.
   */
  today(): string | undefined {
    const zone = this.dayTimeZone;
    return this.pinned() ?? (this.ticked && this.ticked.on === isoToday(zone) ? this.ticked.day : undefined) ?? (zone ? isoToday(zone) : undefined);
  }

  /** The day `invariantOptions` pins, if it pins one: a tick does not move it. */
  private pinned(): string | undefined {
    const context = this.invariantOptions.context as { readonly today?: unknown } | undefined;
    const pinned = this.invariantOptions.today ?? context?.today;
    return typeof pinned === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pinned) ? pinned : undefined;
  }

  /** What every judgment is handed: the store's options, a call's context, and the day it judges on. */
  private judging(context?: InvariantContext): EvaluateOptions<S> {
    const today = this.today();
    // A rule that walks a link to another app reads it as the viewer this graph is read for (FR-171), unless the call hands its own reader.
    const linked = linkedReaderOf(this.graph);
    const given = context ?? this.invariantOptions.context;
    const linking = linked && !(given && "linked" in given) ? { ...given, linked } : context;
    // A rule written as a function reads the day from its context too, as `openStore` handed it (W-186): the app's, where the store knows its zone and the call hands no context of its own.
    const base = linking ?? given;
    const judged = this.timeZone && today !== undefined && context === undefined && !(base && "today" in base) ? { ...base, today } : linking;
    return { ...this.invariantOptions, ...(judged === undefined ? {} : { context: judged }), ...(today === undefined ? {} : { today }), ...(this.appTimeZone && this.invariantOptions.timeZone === undefined ? { timeZone: this.appTimeZone } : {}) };
  }

  /**
   * THE DAY TURNED (FR-176). Rules are judged on every change and once on
   * load; one that reads the clock — "overdue", "due this week" — is broken
   * or mended by the day turning with nothing changed, and a room that stays
   * open for weeks would go on saying the day it last heard a change. A host
   * calls this when the day turns (`tickEachDay` does, just after each
   * midnight by the clock `today()` reads; `@graview/ship`'s `openStore`
   * and `openRemote` start it): from now on the store's rules are judged on
   * `now`'s day (in the store's `timeZone`, else UTC, as `today()` reads
   * the clock; or a day given as
   * `YYYY-MM-DD`), and the answer is the problems that appeared and cleared
   * with it. Which rules those can be is the declaration's to say
   * (`clockReaders` on `@graview/core/check`, which `graview check` reads);
   * the store judges every rule on the day before and the day after, once
   * a day, and so needs no list. Every subscriber hears the day turn, with
   * an empty diff and no ops, so the bar, the problems page and a count
   * read again. Nothing is written or logged. A store whose day is pinned
   * (`invariantOptions.today`) is judged on that day still, and answers
   * that nothing moved.
   */
  tick(now: Date | string | number = new Date()): Tick {
    const pinned = this.pinned();
    if (pinned !== undefined) return { day: pinned, was: pinned, appeared: [], cleared: [] };
    const day = dayOf(now, this.dayTimeZone);
    const on = isoToday(this.dayTimeZone);
    // What stood is judged on the day the store was last ticked to, even when the clock has just left it: the turn at midnight says what it moved.
    if (this.ticked) this.ticked = { day: this.ticked.day, on };
    const was = this.today();
    const before = this.violations();
    this.ticked = { day, on };
    const moved = this.moved(before, this.violations());
    if (day !== was) this.told += 1;
    if (day !== was && !this.rehearsing && this.quiet === 0) for (const listener of this.listeners) listener(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, []);
    return { day, ...(was === undefined ? {} : { was }), appeared: moved.introduces, cleared: moved.resolves };
  }

  /**
   * SOMETHING READ BESIDE THE GRAPH ANSWERED (FR-171): a record in another
   * app that a computed field, a rule or a label walks to has been read, or
   * read again. Nothing here changed, and nothing is written or logged;
   * every subscriber hears it, as they hear the day turn, with an empty
   * diff and no ops, so what reads through the link reads again.
   */
  reread(): void {
    this.told += 1;
    if (this.rehearsing || this.quiet > 0) return;
    for (const listener of this.listeners) listener(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, []);
  }

  /**
   * Current violations. `over` judges them over another reading of this
   * graph: a seat's (FR-55).
   *
   * JUDGED ONCE FOR EACH STATE OF THE STORE (HQ feature:f-hq-feels-laggy).
   * Every rule is judged over every record, and a change asks it several
   * times over — before and after the apply, the page's standing, a
   * record's facts, the bar's count — and a page asks again for each
   * render: on a large app (some 2,000 records and seventeen rules) that
   * was most of a keystroke in a field and most of what a lease renewed
   * by somebody else cost an open page. So the answer over this store's
   * own graph, in its own context, is kept, and worked out again only
   * when anything it could read has moved: the graph written
   * (`Graph.revision`, a record's four stamped and a change put back
   * included), the day (`tick`, and the quarter hour, since every zone's
   * day turns on one), the rules in force, how a judgment is said
   * (`judgedWith`) and the locale and zone it is said in (`sayIn`), or
   * what the seat is told of a record's four. A rule
   * that reads the time of day (`now()`, or a rule in code that says it
   * reads the clock) could answer otherwise with nothing else moved, and so
   * may one that reads another app's records (a graph read with a
   * `linkedReaderOf` reader), whose answers arrive as they are fetched: a
   * store with either judges fresh every time, as every store did. Each
   * caller is handed its own array.
   *
   * And over what a seat is served (`seenBy`, HQ
   * feature:f-static-pages-judge-rules-once): a seat's view judges over its
   * own graph, which is not the store's, so under a sight every ask judged
   * afresh — an export of a large app as one seat judged every rule over
   * every record once for each record's page. Its graph's revision moves
   * with the graph, the store and what the seat may see, so the answer
   * over it is kept as the store's own is, one for each such graph.
   */
  /*
   * AND PAST A WRITE NO RULE CAN READ (HQ feature:f-hq-feels-laggy). Kept
   * only as long as the graph's revision did not move, every change was
   * judged afresh: on a large app a lease renewed by somebody else every few
   * minutes — a record no rule is about — judged every rule over every
   * record again, a fifth of a second of a phone's main thread. So each
   * write the store's own graph is heard to make is read against what its
   * rules can read (`InvariantDefinition.reads`): a run of writes, each heard
   * and each touching no kind and no relation any rule reads, carries the
   * judgment kept before them on to the revision after them. A write not
   * heard (a rollback, a record stamped, the whole put back), a rule that
   * cannot say what it reads (one in code, one over the whole graph) or one
   * enabled since, and the run is broken, and the rules are judged again.
   */
  private passedOver: { from: number; to: number } | undefined;
  private rulesRead: readonly [readonly InvariantDefinition<S>[], { readonly kinds: ReadonlySet<string>; readonly edges: ReadonlySet<string> } | undefined] | undefined;
  /** What every rule in force may read, the kinds at both ends of every relation from or to a kind among them included; `undefined` where any rule cannot say. */
  private readByRules(invariants: readonly InvariantDefinition<S>[]): { readonly kinds: ReadonlySet<string>; readonly edges: ReadonlySet<string> } | undefined {
    const known = this.rulesRead;
    if (known && known[0].length === invariants.length && known[0].every((rule, at) => rule === invariants[at])) return known[1];
    let read: { kinds: Set<string>; edges: Set<string> } | undefined = { kinds: new Set(), edges: new Set() };
    for (const rule of invariants) {
      const one = rule.reads?.(this.schema);
      if (!one) {
        read = undefined;
        break;
      }
      for (const kind of one.kinds) read.kinds.add(kind);
      for (const edge of one.edges) read.edges.add(edge);
    }
    if (read) {
      for (const kind of this.schema.kinds as readonly string[]) {
        const edges = (this.schema.tryDefinition(kind as never) as { readonly edges?: Readonly<Record<string, { readonly to: readonly string[] | "*" }>> } | undefined)?.edges ?? {};
        for (const [name, edge] of Object.entries(edges)) {
          if (edge.to === "*") {
            read = undefined;
            break;
          }
          if (read.kinds.has(kind) || edge.to.some((to) => read!.kinds.has(to))) read.edges.add(name);
        }
        if (!read) break;
      }
    }
    // The rules in force changed: a run heard under others says nothing of these.
    this.passedOver = undefined;
    this.rulesRead = [invariants, read];
    return read;
  }
  /** A write its graph was heard to make: one no rule can read lengthens the run `violations` carries its judgment over, and any other ends it. */
  private heardWrite(diff: GraphDiff<never>): void {
    const at = this.graph.revision;
    const read = this.invariants.length === 0 ? undefined : this.readByRules(this.allInvariants());
    const node = (one: { readonly kind: string }) => read!.kinds.has(one.kind);
    const reaches =
      !read ||
      (diff.addedNodes as readonly { readonly kind: string }[]).some(node) ||
      (diff.removedNodes as readonly { readonly kind: string }[]).some(node) ||
      (diff.changedNodes as readonly { readonly before: { readonly kind: string }; readonly after: { readonly kind: string } }[]).some((change) => node(change.before) || node(change.after)) ||
      diff.addedEdges.some((edge) => read.edges.has(edge.kind)) ||
      diff.removedEdges.some((edge) => read.edges.has(edge.kind));
    this.passOver(at - 1, at, reaches);
  }
  /**
   * The records an op wrote stamped with when and by whom (`touched.ts`): a
   * write the graph makes without a word, heard here as the store makes it,
   * so a stamp on a record no rule reads — the lease just renewed — does
   * not end the run either.
   */
  private stamped(op: Parameters<Graph<S>["touch"]>[0]): void {
    const was = this.graph.revision;
    this.graph.touch(op);
    const now = this.graph.revision;
    if (now === was) return;
    const read = this.invariants.length === 0 ? undefined : this.readByRules(this.allInvariants());
    const kinds = [...op.primitives.flatMap(writesOf), ...(op.writes ?? [])].flatMap((id) => {
      const node = this.graph.getNode(id);
      return node ? [node.kind as string] : [];
    });
    this.passOver(was, now, !read || kinds.some((kind) => read.kinds.has(kind)));
  }
  /** Writes from revision `from` to `to`: carried over where none reaches a rule and they follow the run on, or begin it. */
  private passOver(from: number, to: number, reaches: boolean): void {
    if (reaches) this.passedOver = undefined;
    else if (this.passedOver && this.passedOver.to === from) this.passedOver.to = to;
    else this.passedOver = { from, to };
  }

  violations(context?: InvariantContext, over: Graph<S> = this.graph): Violation[] {
    const invariants = this.allInvariants();
    /*
     * Kept only over its own graph, or one a seat is served, in its own
     * context; and never where a rule may read another app's records
     * through that graph's reader or the store's, whose answers arrive as
     * they are fetched, or the time of day.
     */
    const keeps = context === undefined && (over === this.graph || SERVED_GRAPHS.has(over)) && ![over, this.graph].some(linkedReaderOf) && !(this.timeOfDay ??= readsTheTimeOfDay(this.schema, this.invariants as never));
    // The quarter hour (9e5 ms), as well as the store's day: every zone's midnight falls on one, so whatever zone a rule reads today() in, the day it reads is the day it was judged on.
    // And the page's locale and zone, which a problem's words say its days in, and a store with no zone of its own reads today() in.
    const revision = over.revision;
    const state = `${this.today()}|${Math.floor(Date.now() / 9e5)}|${offersTouches(this)}|${localeFor()}|${dayZoneFor()}`;
    // And how a judgment is said (its lines, once loaded).
    const said = judgedWithNow();
    const kept = this.judgedKept.get(over);
    // Asked first: the rules in force changed since, and no run heard under the others is carried.
    const readable = over === this.graph && kept !== undefined && kept[4] !== revision && this.invariants.length > 0 && this.readByRules(invariants) !== undefined;
    const passed = this.passedOver;
    // Judged at this revision, or on its own graph before a run of writes no rule can read that ends at this one.
    const current = kept !== undefined && (kept[4] === revision || (readable && passed !== undefined && passed.to === revision && passed.from <= kept[4] && kept[4] <= revision));
    if (keeps && current && kept[0] === state && kept[1] === said && kept[2].length === invariants.length && kept[2].every((rule, at) => rule === invariants[at])) {
      if (kept[4] !== revision) this.judgedKept.set(over, [kept[0], kept[1], kept[2], kept[3], revision]);
      return [...kept[3]];
    }
    const all = evaluate(over, invariants, this.judging(context)).map((violation) => this.asking(violation));
    // A store whose seat is told none of a record's four (a page's, as its server said) reports no rule its judgment read them for: it was judged on blanks.
    const told = offersTouches(this) ? all : all.filter((violation) => !judgedOnTouches(violation));
    // A rule over a record whose long text has not arrived is pending, not broken (Graview HQ feature:f-page-keeps-its-copy).
    const judged = this.heldBack.any ? told.filter((violation) => !this.pendingOnText(violation, invariants)) : told;
    if (keeps) this.judgedKept.set(over, [state, said, invariants, judged, revision]);
    return keeps ? [...judged] : judged;
  }

  /** What `violations` keeps over each graph it keeps an answer over (its own, and each a seat is served), never handed out: the state it was judged at, how a judgment was said, the rules in force, the answer, and the graph's revision it holds at. */
  private readonly judgedKept = new WeakMap<Graph<S>, readonly [string, unknown, readonly InvariantDefinition<S>[], readonly Violation[], number]>();
  /** Whether its rules read the time of day (`readsTheTimeOfDay`), worked out once. */
  private timeOfDay: boolean | undefined;

  /*
   * A REPAIR SAYS WHAT IT STILL ASKS FOR (the twelfth walk). A rule written
   * in code names an act and the arguments it knows, and need not list the
   * rest: what the act's input requires and the repair does not give is
   * `missing`, so no surface offers it as one press and meets the act's own
   * refusal on it. What a rule did say is kept.
   */
  private readonly required = new Map<string, readonly string[]>();
  private asking(violation: Violation): Violation {
    if (!violation.repairs.some((repair) => repair.missing === undefined)) return violation;
    let changed = false;
    const repairs = violation.repairs.map((repair) => {
      if (repair.missing !== undefined) return repair;
      const missing = this.requiredOf(repair.mutation).filter((name) => repair.args?.[name] === undefined);
      if (missing.length === 0) return repair;
      changed = true;
      return { ...repair, missing };
    });
    return changed ? { ...violation, repairs } : violation;
  }
  private requiredOf(name: string): readonly string[] {
    const known = this.required.get(name);
    if (known) return known;
    const shape = (this.mutations.get(name)?.input as { shape?: Record<string, { safeParse?(value: unknown): { success: boolean } }> } | undefined)?.shape ?? {};
    const required = Object.entries(shape)
      .filter(([, field]) => typeof field?.safeParse === "function" && !field.safeParse(undefined).success)
      .map(([key]) => key);
    this.required.set(name, required);
    return required;
  }

  /**
   * What a mutation would do, without doing it. Every action in the interface
   * previews through here first — a typed mutation is checkable before it
   * applies, whether a human or an agent proposed it.
   */
  /**
   * Would this act change anything at all?
   *
   * Cheaper than `preview` — it compiles the mutation and counts what came
   * out, without snapshotting the graph or re-evaluating the rules — because
   * it is asked for every act on every selection. An act that compiles to no
   * primitives leaves the graph exactly as it was: "Close it" on something
   * already closed, an edge to a node that already has it, a guard inside
   * the act that decided to do nothing. That is not an act, and offering it
   * is a button that appears broken.
   */
  wouldChange(call: MutationCall, author?: Principal): boolean {
    try {
      return compileMutation(this.graph, this.mutation(call.name), call.args, this.sighted(author)).primitives.length > 0;
    } catch {
      // An act that cannot even compile is not one that changes nothing; let
      // whoever asked find out the honest way.
      return true;
    }
  }

  /**
   * WHAT EACH CALL WOULD DO, REHEARSING NOTHING: change something, change
   * nothing, or be refused by the act itself — compiled under the author's
   * sight, as `wouldChange` is, but a call that cannot compile hands back
   * why rather than counting as a change. The author's sight is worked out
   * once for all of them and no copy of the log is made, so a face may ask
   * it of every record it shows. The author is the store's own, unsaid, as
   * `apply`'s is; a profile whose person is not made yet is judged as the
   * person `apply` would make first, on one copy of the graph for them all.
   *
   * It does not judge what only applying judges: the policy (`permits`
   * does), the records a call needs that a host has not loaded
   * (`missingFor`), a host's `admit`, the rules the change would break, and
   * what tidying refuses (a record left alone, a change a person declined).
   */
  wouldDo(calls: readonly MutationCall[], author: Author | Principal = this.by): readonly ("changes" | "nothing" | { readonly refused: unknown })[] {
    const as = withValidProfile(author) as Principal;
    const person = this.personFor(as);
    return person ? this.withPersonMade(as).compiledEach(calls, as) : this.compiledEach(calls, as);
  }

  /**
   * THE STORE AS IT WOULD BE WITH A PROFILE'S PERSON MADE: one copy, kept
   * while this store's `version` stands, so every call a face asks of it in
   * one look — each act over every chosen record — is judged on the same copy.
   */
  private withPersonMade(author: Principal): Store<S> {
    const key = JSON.stringify([this.version, this.log.length, actingAs(author).id, seatPersonOf(author), profileOf(author)?.name]);
    if (this.personMade?.key === key) return this.personMade.twin;
    const twin = this.rehearsal();
    const made = twin.personToMake(author, PREVIEW_BATCH, {});
    if (made) {
      twin.graph.applyPrimitives(made.primitives);
      twin.log.append(made);
      twin.graph.touch(made);
    }
    this.personMade = { key, twin };
    return twin;
  }

  /** The copy `withPersonMade` keeps, and the store's version and person it was made for. */
  private personMade: { readonly key: string; readonly twin: Store<S> } | undefined;

  private compiledEach(calls: readonly MutationCall[], author: Principal): readonly ("changes" | "nothing" | { readonly refused: unknown })[] {
    const sighted = this.sighted(author);
    return calls.map((call) => {
      try {
        return compileMutation(this.graph, this.mutation(call.name), call.args, sighted).primitives.length > 0 ? "changes" : "nothing";
      } catch (error) {
        return { refused: error };
      }
    });
  }

  /** Who may: the policy's verdict on a call, refused as `apply` refuses it. */
  private permittedTo(call: MutationCall, as: Author | Principal): void {
    // A vote is judged with no policy too: a shared seat's vote is refused whether or not the app says who may do what (Roadmap f-votes-shared-seat).
    const voting = this.voter !== undefined && this.mutations.get(call.name) === this.voter;
    const binding = this.isBinder(this.mutations.get(call.name));
    const verdict = this.policy || (this.publisher && call.name === PUBLISH) || voting || binding || this.mutations.get(call.name) === this.proposer ? this.judged(call, as as Principal) : undefined;
    // Rehearsing a proposal, an act its author may propose stands as the reviewer's would (Roadmap f-proposals-for-review).
    if (verdict && !verdict.ok && !(this.proposing && this.mayPropose(call, as as Principal))) this.refuse(verdict.refusal, as.id);
  }

  /** What an agent was declared able to do, and the modules turned off. */
  private declaredTo(call: MutationCall, as: Author | Principal): void {
    const refusal = this.refusesAgent(call, as) ?? this.namesTurnedOff(call, as as Principal);
    if (refusal) this.refuse(refusal, as.id);
  }

  /**
   * ONE CALL JUDGED AS `apply` JUDGES IT once who may has been asked: what
   * it names there for this seat, its input and its own rule (compiled),
   * the mark only binding writes, and what the app's own actor is held to.
   * What it makes, or the refusal thrown.
   */
  private judgedCall(definition: AnyMutationDefinition<S>, call: MutationCall, as: Author | Principal, decided: boolean, hint?: string): ReturnType<typeof compileMutation> {
    const missing = this.missingFor(call, as as Principal);
    if (missing) throw missing;
    // An act takes only the kinds it names: its subject's, and each record argument's. Binding a person says its own refusal.
    if (!this.isBinder(definition)) this.keepsToItsKinds(definition, call);
    let compiled: ReturnType<typeof compileMutation>;
    try {
      compiled = compileMutation(this.graph, definition, call.args, { ...this.sighted(as as Principal), hint });
    } catch (error) {
      // A press the act's own input refused: the watch tells a form filled wrongly from an act offered whole.
      if (error instanceof InvalidArguments && !this.rehearsing) tellTheWatchOfAnInputRefusal(error, as.id);
      throw error;
    }
    // Whose record a person is, only binding says (Roadmap f-invite-binds-existing-person): no other act writes the mark.
    if (!this.isBinder(definition) && compiled.primitives.some((one) => (one.op === "add-node" && Object.hasOwn(one.node, PERSON_SEAT)) || (one.op === "patch-node" && Object.hasOwn(one.after, PERSON_SEAT)))) {
      throw new ActRefusal(`"${definition.title ?? definition.name}" cannot say whose record a person is: only binding an account to it does.`);
    }
    // A record of another app the host says this app may not link (Graview HQ feature:f-any-record-reference): refused in the host's words.
    const linkRefused = (this.refusesLinkTo || this.linksHost) && this.linkRefusal(compiled.primitives, as as Principal);
    if (linkRefused) throw new ActRefusal(`"${definition.title ?? definition.name}" can't link that record: ${linkRefused}`, "forbidden");
    if (isAutomated(as)) {
      const refused = tidyingRefusal(this.schema, this.graph, compiled.primitives, this.authorName(as), { declaration: !this.suggesting && !decided });
      if (refused) this.refuse({ mutation: call.name, message: refused, wouldNeed: [] }, as.id);
    }
    return compiled;
  }

  /** The host's refusal of the first record of another app these writes link, or undefined. */
  private linkRefusal(primitives: readonly Primitive[], writer: Principal): string | undefined {
    for (const one of primitives) {
      const written = one.op === "add-node" ? one.node : one.op === "patch-node" ? one.after : undefined;
      const id = one.op === "add-node" ? one.node.id : one.op === "patch-node" ? one.id : undefined;
      const kind = one.op === "add-node" ? one.node.kind : one.op === "patch-node" ? this.graph.getNode(one.id)?.kind : undefined;
      if (!written || kind === undefined || id === undefined) continue;
      for (const [field, relation] of linkedRelations(this.schema.tryDefinition(kind as string) as never)) {
        if (!Object.hasOwn(written, field)) continue;
        const host = isHostRelation(relation);
        // Only another app's links its host judges; only a link to the host's records the host does.
        if (!host && !this.refusesLinkTo) continue;
        /*
         * A LINK TO THE HOST'S RECORDS is judged where it is made: a record it
         * already held stays without asking, so taking one off (or keeping
         * another beside it) never asks of a record the writer may no longer
         * be served, and says nothing of it.
         */
        const had = host && one.op === "patch-node" ? new Set(linkedRefsOf(one.before[field], relation).map((ref) => `${ref.kind}:${ref.id}`)) : undefined;
        for (const ref of linkedRefsOf((written as Record<string, unknown>)[field], relation)) {
          if (had?.has(`${ref.kind}:${ref.id}`)) continue;
          const link: LinkWrite = { ref, writer, by: actingAs(writer).id, record: { kind: kind as string, id }, relation: field };
          const state = this[LINK_STATE];
          if (host) {
            if (state?.gathered) {
              state.gathered.push(link);
              continue;
            }
            const key = linkWriteKey(link);
            if (state?.answered?.has(key)) {
              const refused = state.answered.get(key);
              if (refused) return refused;
              continue;
            }
            // Not asked of the host: a page lets it through for its server to judge, a preview to show; anywhere else it is refused.
            if (this.hostLinksJudgedByServer || this.rehearsing) continue;
            return HOST_LINK_UNCHECKED;
          }
          // Gathered for `askLinks`: nothing is asked yet.
          if (state?.gathered) {
            state.gathered.push(link);
            continue;
          }
          const key = linkWriteKey(link);
          const refused = state?.answered?.has(key) ? state.answered.get(key) : this.refusesLinkTo!(link);
          if (refused instanceof Promise) {
            refused.catch(() => undefined);
            // A preview cannot wait for the host's answer, and lets it through; the change itself is checked when applied.
            if (this.rehearsing) continue;
            return LINK_UNCHECKED;
          }
          if (refused) return refused;
        }
      }
    }
    return undefined;
  }

  /**
   * WHAT `apply` WOULD SAY OF ONE CALL, WITHOUT APPLYING IT: undefined where
   * it would run, else the refusal it would throw. The same steps `apply`
   * takes, in its order — who may, what an agent was declared able to do,
   * what the app's own actor is held to, what the call names for this seat,
   * its input and rule, the mark only binding writes — and what it makes
   * judged by `land` over the graph as it stands (`wouldRefuse`, handed in,
   * so a page carries none of it), the graph's own checks of a write.
   * Publishing, a vote and a proposal are judged by making their op as
   * `apply` makes it and keeping none (a proposal rehearses its calls, as it
   * does when applied). Where a kind follows another (`derives`), what
   * follows the change is worked out as `apply` works it out, over a copy of
   * the graph with the change made. A seat whose profile's person is not
   * made yet is judged as the person `apply` makes first, on the one copy of
   * the store `wouldDo` keeps for it. Nothing else is copied, nothing is
   * written and nobody is told. What `mayRun` (`@graview/core/seat`) asks,
   * handing `seen` to be told what the call would make, so it can say a
   * call that would change nothing.
   */
  wouldApply(call: MutationCall, author: Author | Principal, land: (graph: Graph<S>, primitives: readonly Primitive[]) => unknown, seen?: (made: readonly Primitive[]) => void): unknown {
    const as = withValidProfile(author) as Principal;
    const person = this.personFor(as);
    const store = person ? this.withPersonMade(as) : this;
    const was = store.rehearsing;
    store.rehearsing = true;
    try {
      store.writable(call.name);
      const spelled = store.spelledCall(call);
      store.permittedTo(spelled, as);
      store.declaredTo(spelled, as);
      if (isAutomated(as)) store.refuseDeclined([spelled], as);
      if (isTidyingActor(as)) store.refuseStopped([spelled], as, store.suggesting);
      const definition = store.mutation(spelled.name);
      // Publishing, a vote and a proposal make an op of their own, as `apply` makes it: each judged by making it and keeping none.
      const made = { id: `${PREVIEW_BATCH}:0`, at: store.now() };
      if (definition === store.publisher) return void PUBLISHING.op!(store, made, spelled, PREVIEW_BATCH, as, {});
      if (definition === store.voter) {
        if (!VOTING.op) throw new GraphError("Load @graview/core/tidying to vote on a suggestion.");
        return void VOTING.op(store, made, spelled, PREVIEW_BATCH, as, {});
      }
      if (definition === store.proposer) {
        const ids = (store as unknown as { nextId: () => string }).nextId;
        (store as unknown as { nextId: () => string }).nextId = () => made.id;
        try {
          return void store.proposal(spelled, PREVIEW_BATCH, as, undefined);
        } finally {
          (store as unknown as { nextId: () => string }).nextId = ids;
        }
      }
      const { primitives } = store.judgedCall(definition, spelled, as, false);
      // What the call would make, for a caller that asks whether it changes anything (`mayRun`'s `unchanged`).
      seen?.(primitives);
      if (primitives.length === 0) return undefined;
      const splices = store.asSplices(primitives, undefined).map(normalize);
      // Where a kind follows another, what follows a change is worked out over the graph the change leaves, as `apply` works it out: on a copy of the graph, the one place this asks one.
      if (keepsLinked(store.schema)) {
        const copy = Graph.from(store.schema, store.graph.snapshot(), { validate: store.validate });
        copy.applyPrimitives(splices);
        keepLinked(store.schema, copy, splices, { mayWriteBack: store.writesBack(as) });
        return undefined;
      }
      return land(store.graph, splices);
    } catch (error) {
      return error;
    } finally {
      store.rehearsing = was;
    }
  }

  /**
   * The store a seat's call is judged on: this one, or — for a seat whose
   * profile's person is not made yet — the one copy with that person made
   * that `wouldDo` keeps while this store stands. What `mayRun` reads a
   * seat's sight and records from, as `apply` would after making the person.
   */
  judgedAs(author: Author | Principal): Store<S> {
    const as = withValidProfile(author) as Principal;
    const person = this.personFor(as);
    return person ? this.withPersonMade(as) : this;
  }

  /**
   * HOW MANY TIMES THIS STORE HAS TOLD ITS SUBSCRIBERS SOMETHING, or would
   * have: a change, an adopt, the day turning, something read beside the
   * graph answering. What a face that keeps an answer worked out from the
   * store keys it on: the same number, the same store as far as anybody
   * reading it can tell.
   */
  get version(): number {
    // Past the next instant a sight's answer flips: moved first, so no reading keyed by this number outlives the clock.
    this.sightClockDue();
    return this.told;
  }

  /**
   * The wall clock the sight clock follows (`StoreOptions.sightClock`): what
   * a store made from this one — the app as it stood, its archive — judges
   * its own sight by, since this store's sight clock moves only when one of
   * its own records flips.
   */
  wallClock(): number {
    const at = this.wall();
    return Number.isFinite(at) ? at : Date.now();
  }

  /** Whether this store's policy holds a sight that reads the clock. */
  private readsClock(): boolean {
    let clocked = this.clocked;
    if (!clocked || clocked.policy !== this.policy) this.clocked = clocked = { policy: this.policy, reads: readsSightClock(this.policy) };
    return clocked.reads;
  }

  /**
   * THE NEXT INSTANT AFTER THE SIGHT CLOCK AT WHICH A SIGHT THAT READS THE
   * CLOCK FLIPS ITS ANSWER FOR A RECORD THIS STORE HOLDS (Graview HQ
   * feature:f-sights-say-a-control-plane), or undefined when none ever
   * will: a grant running out, a shift coming into the week. What a host
   * sets its timer by (`@graview/ship`'s `openStore` does), so an open page
   * loses a record the moment its sight ends, with nothing written. Worked
   * out again as the graph changes.
   */
  nextSightFlip(): number | undefined {
    if (!this.readsClock()) return undefined;
    const revision = this.graph.revision;
    if (this.flipAt?.revision !== revision || this.flipAt.at !== this.sightAt) {
      const graph = this.graph as unknown as { nodesOfKind(kind: string, options?: { archived: "all" }): readonly { readonly id: string; readonly kind: string }[] };
      const next = nextFlipOf(this.policy?.sees ?? [], (kind) => graph.nodesOfKind(kind, { archived: "all" }), this.sightAt, this.dayTimeZone);
      this.flipAt = { revision, at: this.sightAt, next };
    }
    return this.flipAt.next;
  }

  /**
   * THE SIGHT CLOCK AS A JUDGMENT READS IT: the instant, how often it has
   * moved an answer, and the app's zone. FAILS CLOSED: asked once the wall
   * clock has passed the next flip, it moves there first — whether or not
   * a timer fired — so no seat is judged on a clock a grant has run out on.
   */
  sightClock(): SightClock {
    this.sightClockDue();
    return { now: this.sightAt, epoch: this.sightEpoch, ...(this.dayTimeZone !== undefined ? { timeZone: this.dayTimeZone } : {}) };
  }

  /** Moves the sight clock to the wall clock when it has passed the next flip; told to subscribers once the read that found it is done. */
  private sightClockDue(): void {
    // Asked before the graph is made (a getter read while the store is built): nothing judged yet.
    if (this.graph === undefined || !this.readsClock()) return;
    const next = this.nextSightFlip();
    if (next === undefined) return;
    const wall = this.wallClock();
    if (wall < next) return;
    this.moveSight(wall);
    if (this.sightToTell) return;
    this.sightToTell = true;
    queueMicrotask(() => {
      if (!this.sightToTell) return;
      this.sightToTell = false;
      this.tellSightMoved();
    });
  }

  /** The clock moved to `at`: every reading moves with it (`version`), and the epoch a kept served log is checked against. */
  private moveSight(at: number): void {
    this.sightAt = at;
    this.sightEpoch += 1;
    this.told += 1;
    this.flipAt = undefined;
  }

  private tellSightMoved(): void {
    if (this.rehearsing || this.quiet > 0) return;
    for (const listener of this.listeners) listener(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, []);
  }

  /**
   * MOVES THE SIGHT CLOCK (Graview HQ feature:f-sights-say-a-control-plane):
   * to `now`, the wall clock when unsaid. Where an answer flips between
   * where it stood and `now`, every reading moves and every subscriber
   * hears it, with an empty diff and no ops — a host's live wire resets a
   * page that lost a record by it. Where none does, nothing moves: the
   * answers are the same. Nothing is written or logged. Answers whether
   * anything moved. A host that sleeps through timers (a Durable Object)
   * calls it from its own alarm, set to `nextSightFlip()`; a store read
   * after the instant moves itself first (`sightClock`), whatever the timer.
   */
  tickSight(now: Date | string | number = this.wallClock()): boolean {
    const at = typeof now === "number" ? now : new Date(now).getTime();
    if (Number.isNaN(at) || !this.readsClock()) return false;
    const next = this.nextSightFlip();
    // Forward past the next flip, or back past any: back is judged as a clock never seen, every reading moved.
    const moved = at < this.sightAt ? true : next !== undefined && at >= next;
    if (!moved) {
      this.sightAt = at;
      this.flipAt = undefined;
      return false;
    }
    this.moveSight(at);
    this.sightToTell = false;
    this.tellSightMoved();
    return true;
  }

  /**
   * What a call would do, without doing it. `judged: false` asks only
   * whether it goes through — compiled, what follows it worked out, applied
   * to a copy — and judges no rule, before or after: what a face asks of an
   * act it may offer as one press, which on a large app judged every rule
   * over every record twice for each such act on each page opened (HQ
   * feature:f-hq-feels-laggy). It says no problem made or mended.
   */
  preview(call: MutationCall, context?: InvariantContext, options: { readonly author?: Principal; readonly judged?: false } = {}): Preview<S> {
    call = this.spelledCall(call);
    const definition = this.mutation(call.name);
    const compiled = compileMutation(this.graph, definition, call.args, this.sighted(options.author));
    const made = this.asSplices(compiled.primitives);
    // And what would follow it (Roadmap f-keep-linked), worked out on a copy.
    let following: Primitive[] = [];
    if (keepsLinked(this.schema)) {
      const trial = Graph.from(this.schema, this.graph.snapshot());
      trial.applyPrimitives(made);
      following = keepLinked(this.schema, trial, made, { mayWriteBack: this.writesBack(options.author ?? (this.by as Principal)) });
    }
    return this.previewPrimitives([...made, ...following], {
      reads: compiled.reads,
      writes: compiled.writes,
      intent: compiled.intent,
      context,
      ...(options.judged === false ? { judged: false as const } : {}),
    });
  }

  /**
   * WHAT SEVERAL CALLS WOULD DO AS ONE GESTURE, JUDGED AS IT WOULD BE, WITHOUT
   * DOING ANY OF IT (FR-18, FR-56).
   *
   * Not a second path beside `applyAll` but `applyAll`'s own, run on a
   * rehearsal of this store — its graph and its log copied, nobody
   * listening — so it cannot drift from it: it refuses exactly when the
   * apply would, in the same words, for the same author, channel and batch
   * — the policy, the seat's sight (a record the batch made earlier is its
   * maker's for the calls after, read off the rehearsal's log as it goes),
   * a declared agent's `may`, an act's own guard, and whatever `admit`
   * throws, asked with the change as planned. Otherwise it answers what the
   * apply would: the ops as the log would hold them, marked not kept (ids
   * `preview:<n>`, `kept: false`), the net diff, and the problems after,
   * judged in `context`. Nothing is written, logged, told to a subscriber
   * of the store or its graph, or told to a watching harness; no id or
   * batch this store would mint next is spent.
   *
   * Why not `applyAll(calls, { dryRun: true })`: a host wraps `applyAll` —
   * `openRemote` sends every call down the wire — and a flag on it would
   * travel with the call; and an answer that says `kept: false` in its type
   * cannot be mistaken for one that was.
   */
  previewAll(calls: readonly MutationCall[], options: PreviewOptions = {}): BatchPreview<S> {
    const { context, ...applying } = options;
    const result = this.rehearsal().applying(calls, applying, context);
    return { ...result, kept: false };
  }

  /**
   * THIS STORE, TO REHEARSE ON (FR-56): its declaration, policy, modules and
   * clock as they are, its graph and log copied, and nobody listening. Its
   * op ids are `preview:<n>` and its batch `preview`, so nothing this store
   * would mint next is spent; it tells a watching harness nothing.
   */
  private rehearsal(): Store<S> {
    const twin = Object.assign(Object.create(Store.prototype) as Store<S>, this);
    let made = 0;
    Object.assign(twin as unknown as Record<string, unknown>, {
      graph: Graph.from(this.schema, this.graph.snapshot(), { validate: this.validate }),
      log: OperationLog.from(this.log.all(), this.log.epochs(), { horizon: this.log.horizon }),
      listeners: new Set(),
      labels: undefined,
      nextId: () => `${PREVIEW_BATCH}:${++made}`,
      mintBatch: () => PREVIEW_BATCH,
      rehearsing: true,
      personMade: undefined,
      keptKinds: undefined,
      // Its own graph: the next instant a sight flips is worked out over it, never read off this one's.
      flipAt: undefined,
      sightToTell: false,
    });
    // Its own acts, so "Type text" reads the text back off the rehearsal's log, as the apply would off this one's.
    const typer = this.typer && TYPING.typeText!(twin);
    Object.assign(twin as unknown as Record<string, unknown>, { typer, mutations: typer ? new Map(this.mutations).set(TYPE_TEXT, typer) : new Map(this.mutations) });
    // A rehearsal of what a host served one seat holds only what it served, and judges as this store does (`FIELD_SIGHT.served`), and holds what its host said of it (`markServed`).
    if (FIELD_SIGHT.served.has(this)) FIELD_SIGHT.served.add(twin);
    servedLike(twin, this);
    // Held to the limits this store is, from what it holds now: a preview is refused where the apply would be.
    LIMITS.twin?.(this, twin);
    return twin;
  }

  /**
   * Whether these calls, as this author with this lineage, would be kept
   * rather than refused — rehearsed, told to nobody. What a vote asks
   * before it has the app's own actor make a suggestion that reached
   * `autoAcceptAt` (Roadmap f-suggestion-votes): a record a person said to
   * leave alone, or a change a person declined meanwhile, leaves the
   * suggestion waiting for someone who may, and the vote stands.
   */
  private wouldKeep(calls: readonly MutationCall[], author: Author | Principal, lineage: Lineage): boolean {
    try {
      this.rehearsal().applying(calls, { author, lineage });
      return true;
    } catch {
      return false;
    }
  }

  private previewPrimitives(
    primitives: readonly Primitive[],
    meta: {
      reads: readonly string[];
      writes: readonly string[];
      intent: string;
      context?: InvariantContext;
      /** An undo: what it puts back is held as it was (FR-28). */
      restoring?: boolean;
      /** Only whether it goes through: no rule judged (`preview`'s `judged`). */
      judged?: false;
    },
  ): Preview<S> {
    const unjudged = meta.judged === false;
    const before = unjudged ? [] : this.violations(meta.context);
    const trial = Graph.from(this.schema, this.graph.snapshot());
    // What it holds back holds on the copy too, so a rule that reads it is pending after as before (Graview HQ feature:f-page-keeps-its-copy).
    const holds = this.heldBack.any ? (this.graph as unknown as Record<symbol, unknown>)[HELD_BACK] : undefined;
    if (holds) Object.defineProperty(trial, HELD_BACK, { value: holds, configurable: true });
    const diff = trial.applyPrimitives(primitives, { restoring: meta.restoring === true });
    const judged = unjudged ? [] : evaluate(trial, this.allInvariants(), this.judging(meta.context));
    // Pending over text not here yet, as `violations` says before (Graview HQ feature:f-page-keeps-its-copy).
    const after = this.heldBack.any ? judged.filter((violation) => !this.pendingOnText(violation, this.allInvariants())) : judged;

    return {
      diff,
      primitives,
      reads: meta.reads,
      writes: meta.writes,
      intent: meta.intent,
      ...this.moved(before, after),
      violationsAfter: after,
    };
  }

  /** Applies one mutation as its own batch, or joins an open batch. */
  apply(call: MutationCall, options: ApplyOptions = {}): ApplyResult<S> {
    return this.applyAll([call], options);
  }

  /** Applies several mutations as one gesture — one batch, one undo unit. */
  applyAll(calls: readonly MutationCall[], options: ApplyOptions = {}): ApplyResult<S> {
    return this.applying(calls, options);
  }

  /**
   * `applyAll` itself. Kept apart so a rebase applies pending calls again
   * through the store's own path, whatever a host has wrapped `applyAll` in
   * (`openRemote` sends each one down the wire).
   */
  private applying(asked: readonly MutationCall[], options: ApplyOptions, context?: InvariantContext): ApplyResult<S> {
    if (options.links === undefined) return this.applyingCalls(asked, options, context);
    // The host's answers for the links it writes, read where each is judged (`linkRefusal`).
    const was = this[LINK_STATE];
    this[LINK_STATE] = { answered: options.links };
    try {
      return this.applyingCalls(asked, options, context);
    } finally {
      this[LINK_STATE] = was;
    }
  }

  private applyingCalls(asked: readonly MutationCall[], options: ApplyOptions, context?: InvariantContext): ApplyResult<S> {
    // Each act by the name the store gives it, however the call spelled it.
    const calls = asked.map((call) => this.spelledCall(call));
    this.writable(calls[0]?.name ?? "apply");
    // Never a preview written back as the value, nor typing into text not here yet (Graview HQ feature:f-page-keeps-its-copy).
    const waiting = this.heldBack.ever ? this.heldBack.refusal(this.readNode, calls, TYPE_TEXT) : undefined;
    if (waiting !== undefined) throw new GraphError(waiting);
    const batch = this.ownBatch(options.batch, options[FAR_BATCH]) ?? this.mintBatch("batch");
    const author = withValidProfile(options.author ?? this.by);
    // A seat bounded by another's sight changes nothing, whatever the policy (Graview HQ feature:f-seat-bounded-by-another-seat).
    if (isBounded(author as Principal)) throw new PermissionDeniedError(boundedRefusal(calls[0]?.name ?? "apply"));
    const lineage = this.heldLineage(lineageOf(options.lineage), author, calls);
    const ops: Operation[] = [];
    const allPrimitives: Primitive[] = [];
    const reads = new Set<string>();
    const writes = new Set<string>();
    const intents: string[] = [];

    const before = this.violations(context);
    const rollback = this.graph.snapshot();
    const kept = this.log.length;

    /*
     * Permission is checked for the WHOLE gesture before any of it runs.
     *
     * A batch that applied three of five mutations and then refused the
     * fourth would leave the graph in a state nobody asked for, and the
     * rollback below is for errors rather than for policy. Refusing first is
     * also the honest answer to "may I do this": the answer must not depend
     * on how far through the list you got.
     */
    /*
     * AND AN AGENT IS HELD TO WHAT IT WAS DECLARED ABLE TO DO.
     *
     * Checked here rather than only in the tool runtime, because the runtime
     * is one path and `store.apply` is the one everything else uses — an app
     * applying a model's plan itself went straight past the allowlist, and
     * every app would have had to remember to re-implement it. The roles a
     * seat holds say what it may do at all; `may` narrows what THIS provider
     * was brought in for, and the narrower of the two wins.
     */
    const permitted = (call: MutationCall, as: Author | Principal = author) => this.permittedTo(call, as);
    const declared = (call: MutationCall, as: Author | Principal = author) => this.declaredTo(call, as);
    /* A call that names a record an earlier call makes (`{ $made: n }`, FR-193) is asked once that record is there to name. */
    const naming = calls.map(namesMade);
    calls.forEach((call, at) => naming[at] || permitted(call));
    calls.forEach((call, at) => naming[at] || declared(call));
    /*
     * THE GESTURE'S CALLS, AND WHAT ONE OF THEM HAS THE APP'S OWN ACTOR MAKE
     * (Roadmap f-suggestion-votes): a vote that brings a suggestion to the
     * declaration's `autoAcceptAt` queues the suggestion's calls behind it,
     * as the actor, in this same gesture — one batch, one undo, one answer
     * to whoever sent it — and the people who voted decided it, so the
     * declaration's `tidying` does not stand in the actor's way (`decided`).
     */
    const queue: { readonly sent: MutationCall; readonly as: Author | Principal; readonly lineage: Lineage | undefined; readonly decided: boolean }[] = calls.map((sent) => ({ sent, as: author, lineage, decided: false }));
    /*
     * THE APP'S OWN ACTOR IS HELD TO WHAT PEOPLE SAID: a change a person
     * declined is not made again, a record a person said to leave alone is
     * not changed, and what the declaration says is never tidied is not
     * tidied on its own (`@graview/core/tidying`). Each refused in a
     * sentence, and the whole gesture with it.
     */
    const automated = isAutomated(author);
    if (automated) this.refuseDeclined(calls, author);
    if (isTidyingActor(author)) this.refuseStopped(calls, author, this.suggesting);
    if (!this.rehearsing) tellTheWatchOfAnAuthor(author.id);

    /* The first record each call made, for a later call that names it (FR-193). */
    const madeIds: (string | undefined)[] = [];
    const minted: (string | undefined)[] = [];
    /*
     * A CLIENT'S OWN ID, A HINT (Roadmap f-1-0-client-ids). A call it applied
     * first says the id it minted there (`mintedHint`); the record is made
     * under it when it is free, and minted as ever when somebody holds it —
     * and a later call of this change naming the hint names the record made.
     */
    const renamed = new Map<string, string>();
    const rename = (value: unknown): unknown => (typeof value === "string" ? (renamed.get(value) ?? value) : Array.isArray(value) ? value.map(rename) : value);
    try {
      /* A PROFILE'S PERSON, MADE ON FIRST USE: its own op, in this batch, so a refused gesture keeps none of it and a client's optimism is rebased with the rest. */
      const person = this.personToMake(author, batch, options);
      if (person) {
        this.graph.applyPrimitives(person.primitives);
        this.log.append(person);
        this.stamped(person);
        ops.push(person);
        allPrimitives.push(...person.primitives);
        writes.add(person.writes[0]!);
      }
      for (let at = 0; at < queue.length; at++) {
        const { sent, as, lineage: lined, decided } = queue[at]!;
        const named = at < naming.length ? naming[at]! : namesMade(sent);
        const { mintedHint: hint, ...plain } = sent;
        const asked = renamed.size ? { ...plain, args: Object.fromEntries(Object.entries(plain.args).map(([key, value]) => [key, rename(value)])) } : plain;
        const call = named ? resolveMade(asked, madeIds, at) : asked;
        /* And again once a profile's person is here: what its act links could not be read before (`ownEnd`). */
        if (named || decided || person) (permitted(call, as), declared(call, as));
        const definition = this.mutation(call.name);
        if (definition === this.publisher) {
          const op = PUBLISHING.op!(this, { id: this.nextId(), at: this.now() }, call, batch, keptAuthor(as as Principal), { ...options, ...given("lineage", lined) });
          ops.push(op);
          intents.push(op.intent);
          continue;
        }
        if (definition === this.voter) {
          // A vote on a suggestion (Roadmap f-suggestion-votes): its op, judged as the voter sees the suggestion, and nothing of the graph.
          if (!VOTING.op) throw new GraphError("Load @graview/core/tidying to vote on a suggestion.");
          const op = keptAuthorOn(VOTING.op(this, { id: this.nextId(), at: this.now() }, call, batch, as as Principal, options));
          this.log.append(op);
          ops.push(op);
          intents.push(op.intent);
          // At the declaration's `autoAcceptAt`, the suggestion is made here, in the same gesture, by the app's own actor — when the actor would be let.
          const accept = VOTING.accepting?.(this, op);
          if (accept && this.wouldKeep(accept.calls, accept.author, accept.lineage)) for (const made of accept.calls) queue.push({ sent: made, as: accept.author, lineage: lineageOf(accept.lineage), decided: true });
          continue;
        }
        if (definition === this.proposer) {
          // A proposal (Roadmap f-proposals-for-review): a suggestion with its author as its maker, and nothing of the graph until it is accepted.
          const op = this.proposal(call, batch, as as Principal, options.via);
          if (!op) continue;
          this.log.append(op);
          ops.push(op);
          intents.push(op.intent);
          continue;
        }
        const compiled = this.judgedCall(definition, call, as, decided, hint);
        if (hint !== undefined && compiled.firstMinted !== undefined && compiled.firstMinted !== hint) renamed.set(hint, compiled.firstMinted);
        /*
         * AN ACT THAT DID NOTHING DOES NOT GO IN THE HISTORY.
         *
         * A mutation whose body decided to do nothing — the guard against a
         * self-referential edge is the one every scaffolded app carries —
         * compiles to no primitives. Logged anyway, it put a line in the
         * activity rail saying a thing had happened, with an undo beside it
         * that undid nothing, and wrote a record that replays to nothing on
         * every future load. The call is still legal and still returns; it
         * simply leaves no trace, because it left no trace.
         */
        if (compiled.primitives.length === 0) continue;
        minted[at] = compiled.firstMinted;
        /*
         * WHAT FOLLOWS IT (Roadmap f-keep-linked): the records that derive
         * from what this changed take their values from it, and a change
         * to one of those goes back to its source — in this op, so one undo
         * takes both back. Applied to the graph as they are worked out.
         */
        // A record an act adds is made by this op, whatever it said of its making (`touched.ts`).
        const made = this.asSplices(compiled.primitives, options.base).map(normalize).map(madeBare);
        // A write over text whose whole has not arrived waits for it: what it was made from may be the preview (Graview HQ feature:f-page-keeps-its-copy).
        if (this.heldBack.any && made.some((one) => one.op === "patch-node" && Object.keys(one.after).some((field) => this.isDeferred(one.id, field)))) throw new GraphError(HELD_WAIT);
        this.graph.applyPrimitives(made);
        const following = keepsLinked(this.schema) ? keepLinked(this.schema, this.graph, made, { mayWriteBack: this.writesBack(as as Principal) }).map(normalize) : [];
        madeIds[at] =compiled.primitives.find((primitive): primitive is Extract<Primitive, { op: "add-node" }> => primitive.op === "add-node")?.node.id;
        const op: Operation = {
          id: this.nextId(),
          seq: this.log.length,
          batch,
          author: keptAuthor(as),
          /*
           * THE ACT'S OWN SENTENCE, kept; what the gesture was for goes
           * beside it (FR-18). An act with no `describe` has no sentence of
           * its own, only `close-item(id="deposit")`, and there the caller's
           * words ("Close it", the button's) are the better one.
           */
          intent: definition.describe !== undefined ? compiled.intent : (options.intent ?? compiled.intent),
          ...given("batchIntent", options.intent),
          mutation: call,
          /*
           * NORMALIZED on the way into the record: a patch that clears a
           * field says so with a value rather than with an absence, or the
           * instruction is lost the moment the op is written to JSON and the
           * inverse quietly does nothing. See `normalize` in primitives.ts.
           */
          primitives: [...made, ...following],
          reads: compiled.reads,
          writes: following.length > 0 ? [...new Set([...compiled.writes, ...following.flatMap(writesOf)])] : compiled.writes,
          // Which records its sentence read, so a reader who may not see one is not handed the sentence (FR-55).
          ...(definition.describe !== undefined && compiled.described && compiled.described.length > 0 ? { described: compiled.described } : {}),
          ...given("mergedInto", compiled.mergedInto),
          at: this.now(),
          ...given("via", options.via),
          ...given("lineage", lined),
        };
        this.log.append(op);
        // Every record it wrote says when, and who (`touched.ts`).
        this.stamped(op);
        ops.push(op);
        allPrimitives.push(...op.primitives);
        for (const id of op.reads) reads.add(id);
        for (const id of op.writes) writes.add(id);
        intents.push(op.intent);
      }
      /* A gesture that made nothing leaves nothing, a person with nothing done by them among it. */
      if (person && ops.length === 1) {
        this.putBack(rollback, kept);
        ops.length = 0;
        allPrimitives.length = 0;
        writes.clear();
      }
    } catch (error) {
      // A batch refused part way keeps none of it: the graph, and the ops it had logged before the refusal.
      this.putBack(rollback, kept);
      throw error;
    }

    // What the act touched, never the whole graph again (W-205).
    const diff = diffTouched(rollback, this.graph.snapshot(), allPrimitives);
    this.admitted(options, ops, allPrimitives, diff, rollback, kept);
    const after = this.violations(context);
    this.notify(diff, ops);

    return {
      batch,
      ops,
      ...(minted.length > 0 ? { minted } : {}),
      diff,
      primitives: allPrimitives,
      reads: [...reads],
      writes: [...writes],
      intent: options.intent ?? intents.join("; "),
      ...this.moved(before, after),
      violationsAfter: after,
    };
  }

  /**
   * OPERATIONS SOMEBODY ELSE ALREADY MADE, taken into this store.
   *
   * The one thing a store could not do, and the reason "where is my data"
   * could only ever be answered with "in your browser": an op that a server
   * has already judged and compiled has no business being judged and
   * compiled again. Re-running it through `apply` would ask the policy
   * about the wrong principal (whoever is at THIS keyboard, not whoever
   * made the change), recompile against a graph that has moved, and mint a
   * second op with a different id for the same event — so two browsers
   * would diverge rather than converge.
   *
   * So: the primitives land, the op is appended with its own id, author and
   * sequence intact, and the subscribers hear about it exactly as they hear
   * about a local change. Undo still works on it, because an op's
   * primitives say what puts it back (`inverseOf`); one from a format-1
   * sender, inverse and all, lands as format 2.
   *
   * Ops already in the log are skipped by id, so receiving the same batch
   * twice — a poll that overlaps, a reconnect — is not a second change.
   *
   * `seq` is the position in THIS log and is renumbered on the way in; the
   * op keeps everything that identifies it (its id, its author, its intent
   * and its primitives). A log is contiguous by construction —
   * that is what makes undo and replay work — and an incoming op carries
   * the sender's numbering, which cannot be this one's the moment this
   * store has applied anything of its own. Whoever is tracking the sender's
   * sequence must keep it themselves; `openRemote` does.
   */
  /**
   * WHAT A RECORD ITS HOST SERVED MAY COME WITHOUT (Graview HQ
   * feature:f-sights-say-a-control-plane): in a store that holds what its
   * host served one seat (`FIELD_SIGHT.served`), a field some sight may
   * keep — the host served the record without it, though the kind requires
   * it. Nothing anywhere else: a store's own writes are judged whole.
   */
  private servedLacking(): { readonly mayLack?: (kind: string, field: string) => boolean } {
    if (!FIELD_SIGHT.served.has(this)) return {};
    const sees = this.policy?.sees;
    return { mayLack: (kind, field) => mayKeepField(sees, kind, field) };
  }

  receive(ops: readonly Operation[], options: { readonly applied?: boolean } = {}): readonly Operation[] {
    this.stillNow();
    const known = new Set(this.log.all().map((op) => op.id));
    // Each record an op adds kept without what its payload said of its making: the op that lands it here says that (`keptMaking`).
    const fresh = ops.filter((op) => !known.has(op.id)).map(keptMaking);
    if (fresh.length === 0) return [];
    const before = this.graph.snapshot();
    const landed: Operation[] = [];
    /*
     * ALL OR NOTHING, ACROSS THE OPS TOO (FR-26). Every op's primitives go
     * on first; one that fails puts the graph back as it was — `load`, so a
     * listener that heard the ops before it hears them reversed — and
     * throws a ReceiveError naming that op, before any of them joins the
     * log. A store handed a bad op is the store it was.
     *
     * ALREADY IN EFFECT HERE (`applied`). A client that applied a call
     * provisionally and is now handed the server's op for it has the graph
     * the op describes; applying the primitives again would add the node
     * twice. The op still joins the log — it is the one everybody else has
     * — so undo names it and the activity shows it, and the graph stays put.
     */
    if (!options.applied) {
      for (const op of fresh) {
        try {
          // Somebody's undo puts back what was there, here as there (FR-28); a record its host served without a field its sight kept lands as it came.
          this.landingSeq = op.seq;
          this.graph.applyPrimitives(op.primitives, { restoring: op.undoes !== undefined, ...this.servedLacking() });
        } catch (error) {
          this.graph.load(before);
          throw new ReceiveError(op, error);
        } finally {
          this.landingSeq = undefined;
        }
      }
    }
    const seq = this.log.length;
    for (const [index, op] of fresh.entries()) {
      const here = bareOp({ ...op, seq: seq + index });
      this.log.append(here);
      // Stamped as it was made, applied here before or not: a client's own stamp gives way to the server's.
      this.stamped(here);
      landed.push(here);
    }
    this.countPast(landed);
    this.notify(diffTouched(before, this.graph.snapshot(), fresh.flatMap((op) => op.primitives)), landed);
    return landed;
  }

  /**
   * OPS A HOST MADE, landed as ordinary history (FR-18): a template's
   * example content, a seeded beginning, a repair or an import the host
   * built itself. Unlike `receive`, which takes ops somebody else's store
   * already made and skips the ones it has, these are new here, so the
   * store fills in what the host left out the way it fills its own: the
   * seq, an id, one batch for the call (`options.batch`, else a fresh one),
   * the time, what they write, and no
   * mutation. What the host did say is kept.
   *
   * Each op lands as a write (a default is filled in on the way in, as a
   * fold would), or, when it `undoes` another, as a putting-back. No policy
   * is asked: there is no act to judge, and whoever calls this is the
   * authority, as with `applyPrimitives`. All or nothing: an op that does
   * not fit puts the store back as it was and throws a `ReceiveError`
   * naming it, and an id the log already holds is refused before anything
   * lands. Subscribers hear one change, and every op undoes like any other.
   */
  append(ops: readonly AppendOp[], options: { readonly batch?: string } = {}): readonly Operation[] {
    this.writable("append");
    if (isFarBatch(options.batch) || ops.some((made) => isFarBatch((made as { readonly batch?: unknown }).batch))) throw new GraphError("A far: batch is a change from another app's: a host's ops name a batch of their own.");
    if (ops.length === 0) return [];
    const taken = new Set(this.log.all().map((op) => op.id));
    let batch: string | undefined;
    const built: Operation[] = ops.map((made, index) => {
      // A host says nothing of when a record was made, an undo it makes included: only the framework's own undo puts one back as it was (`touched.ts`).
      const primitives = made.primitives.map(normalize).map(hostBare);
      const op: Operation = {
        id: made.id ?? this.nextId(),
        seq: this.log.length + index,
        batch: made.batch ?? options.batch ?? (batch ??= this.mintBatch("batch")),
        author: keptAuthor(made.author),
        intent: made.intent,
        ...given("batchIntent", made.batchIntent),
        mutation: made.mutation ?? null,
        primitives,
        reads: made.reads ?? [],
        writes: made.writes ?? [...new Set(primitives.flatMap(writesOf))],
        at: made.at ?? this.now(),
        ...given("undoes", made.undoes),
        ...given("via", made.via),
        ...given("lineage", lineageOf(made.lineage)),
        ...given("described", made.described),
        ...given("sentOut", made.sentOut),
        ...given("hostActed", made.hostActed),
      };
      if (taken.has(op.id)) throw new GraphError(`Op "${op.id}" (${op.intent}) is already in the log`, "A host-made op needs an id of its own; leave `id` out and the store mints one.");
      taken.add(op.id);
      return op;
    });
    const before = this.graph.snapshot();
    for (const op of built) {
      try {
        this.graph.applyPrimitives(op.primitives, { restoring: op.undoes !== undefined });
      } catch (error) {
        this.graph.load(before);
        throw new ReceiveError(op, error);
      }
    }
    const kept = this.log.length;
    for (const op of built) {
      this.log.append(op);
      this.stamped(op);
    }
    const diff = diffTouched(before, this.graph.snapshot(), built.flatMap((op) => op.primitives));
    // A host's ops are held to the app's limits as an act's are: an import past them is refused whole.
    this.limited(built, diff, before, kept);
    // An id or batch the host named is the log's now: the next one minted counts past it (FR-204).
    this.countPast(built);
    for (const op of built) tellTheWatchOfAnAuthor(op.author.id);
    this.notify(diff, built);
    return built;
  }

  /**
   * PRIMITIVES AS AN ORDINARY CHANGE (FR-21): one batch, one op, logged,
   * attributed to `author` and undoable like any act. For changes that are
   * not a declared mutation — a repair from `repairPlan`, a host's own fix —
   * so they land in the history rather than beside it.
   *
   * No policy is asked: there is no act to judge, so whoever calls this is
   * the authority, the way a migration engine is. All or nothing (FR-26): a
   * primitive that does not fit leaves the store as it was and throws.
   */
  applyPrimitives(primitives: readonly Primitive[], options: ApplyOptions = {}): ApplyResult<S> {
    this.writable("apply-primitives");
    const batch = this.ownBatch(options.batch) ?? this.mintBatch("batch");
    const author = withValidProfile(options.author ?? this.by);
    const before = this.violations();
    const rollback = this.graph.snapshot();
    const kept = this.log.length;
    const intent = options.intent ?? "Apply a change";
    const lineage = this.heldLineage(lineageOf(options.lineage), author);
    const handed = keptMaking({ primitives: this.asSplices(primitives, options.base).map(normalize) }).primitives;
    // What follows it (Roadmap f-keep-linked), worked out on the graph as it lands: the host's change keeps derived records in step too.
    this.graph.applyPrimitives(handed);
    let recorded = handed;
    try {
      if (keepsLinked(this.schema)) recorded = [...handed, ...keepLinked(this.schema, this.graph, handed, { mayWriteBack: this.writesBack(author as Principal) }).map(normalize)];
    } catch (error) {
      this.putBack(rollback, this.log.length);
      throw error;
    }
    const ops: Operation[] = [];
    if (recorded.length > 0) {
      const op: Operation = {
        id: this.nextId(),
        seq: this.log.length,
        batch,
        author: keptAuthor(author),
        intent,
        mutation: null,
        primitives: recorded,
        reads: [],
        writes: [...new Set(recorded.flatMap(writesOf))],
        at: this.now(),
        ...given("via", options.via),
        ...given("lineage", lineage),
      };
      this.log.append(op);
      this.stamped(op);
      ops.push(op);
      tellTheWatchOfAnAuthor(author.id);
    }
    const diff = diffTouched(rollback, this.graph.snapshot(), recorded);
    this.limited(ops, diff, rollback, kept);
    const after = this.violations();
    this.notify(diff, ops);
    return {
      batch,
      ops,
      diff,
      primitives: recorded,
      reads: [],
      writes: ops[0]?.writes ?? [],
      intent,
      ...this.moved(before, after),
      violationsAfter: after,
    };
  }

  /**
   * What in this store no longer fits its declaration (FR-21): the graph
   * as held, judged by `validateGraph` against the schema and the rules
   * this workspace has on. A clean store has none.
   */
  findings(): GraphFinding[] {
    return validateGraph({ schema: this.schema, invariants: this.allInvariants() }, this.graph.snapshot(), {
      invariantOptions: this.invariantOptions,
      // A record its host served without a field the seat's sight kept fits as it came.
      ...this.servedLacking(),
    });
  }

  batches(): Batch[] {
    return this.log.batches();
  }

  /** Whether a batch can come out on its own, and what blocks it if not. */
  canUndo(batchIds: string | readonly string[]): UndoCheck {
    return checkUndo(this.log, typeof batchIds === "string" ? [batchIds] : batchIds);
  }

  /**
   * What an undo would look like as a diff, including any invariant it would
   * re-violate. Nothing applies until `undo` is called.
   */
  previewUndo(
    batchIds: string | readonly string[],
    context?: InvariantContext,
  ): UndoPreview<S> {
    const check = this.canUndo(batchIds);
    if (!check.ok) return { ok: false, check };
    const primitives = undoPrimitives(check.ops, this.log.all());
    const writes = new Set<string>();
    for (const op of check.ops) for (const id of op.writes) writes.add(id);
    return {
      ok: true,
      check,
      ...this.previewPrimitives(primitives, {
        reads: [...new Set(check.ops.flatMap((op) => [...op.reads]))],
        writes: [...writes],
        intent: `Undo: ${check.ops.map((op) => op.intent).join("; ")}`,
        restoring: check.ops.every(putsBack),
        ...(context === undefined ? {} : { context }),
      }),
    };
  }

  /**
   * Undo APPENDS inverse ops rather than rewinding a pointer. History is
   * never destroyed, redo is simply the undo of an undo, and dropping an
   * agent's turn while keeping your own edits is a dependency check rather
   * than a stack pop.
   */
  /** What the host says of stops this page's log does not hold (`ServedStops`). Never kept: a checkpoint keeps its own. */
  stopsServed?: ServedStops;

  undo(
    batchIds: string | readonly string[],
    options: ApplyOptions = {},
  ): ApplyResult<S> {
    return this.undoing(batchIds, options);
  }

  /** `undo` itself, kept apart for the same reason as `applying`. */
  private undoing(batchIds: string | readonly string[], options: ApplyOptions): ApplyResult<S> {
    this.writable("undo");
    const ids = typeof batchIds === "string" ? [batchIds] : batchIds;
    const author = withValidProfile(options.author ?? this.by);
    if (isBounded(author as Principal)) throw new PermissionDeniedError(boundedRefusal("undo"));
    // The batch it is kept in is judged first, whatever takes it back.
    this.ownBatch(options.batch);
    const lifted = DECLINES.lift?.(this, ids, options, author);
    if (lifted) return lifted as ApplyResult<S>;
    /*
     * JUDGED FIRST AS THIS SEAT SEES THE LOG (FR-16, FR-02). A change it
     * may not see is not its to take back, and when one stands in the way
     * the refusal says a change you cannot see does — the full check's
     * sentence would quote it. The two agree on what blocks: a withheld op
     * keeps the ids this seat sees, and those are all it can overlap.
     */
    const sighted = (this.policy?.sees?.length ?? 0) > 0 && !isSystem(author as Principal);
    if (sighted) {
      const seen = checkUndo(readingOf(redact(this.log.all(), seatLens(this, author as Principal)), () => this.log.epochs()), ids);
      if (!seen.ok) throw new UndoBlockedError(seen);
    }
    const check = this.canUndo(ids);
    // A binding its seat has acted as says so first to the host, which alone takes one back, whatever else stands in the way (Roadmap f-unbind-person).
    const keptBinding = check.ok || !isSystem(author as Principal) ? undefined : this.bindingKept(check.ops);
    if (keptBinding) this.refuse(keptBinding, author.id, true);
    if (!check.ok) {
      throw new UndoBlockedError(
        sighted
          ? { ok: false, ops: [], blockedBy: [], includeBatches: [], message: "Cannot undo on its own — a later change you cannot see depends on it, which only somebody who can see it can take back." }
          : check,
      );
    }

    const batch = this.ownBatch(options.batch) ?? this.mintBatch("undo");
    const lineage = this.heldLineage(lineageOf(options.lineage, true), author);

    /*
     * Undo is a CHANGE, and it is judged like one.
     *
     * Without this, undo is the way around the policy: a principal who may
     * not reassign a run could take back somebody else's reassignment and
     * arrive at exactly the state they were refused. What you may undo is
     * what you may have done — the mutation each operation ran, judged
     * again now.
     */
    const refused = this.undoRefusal(check.ops, author);
    if (refused) this.refuse(refused, author.id, true);
    // A stop is judged wherever it comes from: the lineage crosses the wire as a client says it, and a store that cannot judge it refuses it.
    if (lineage?.stopsKind === true) {
      const why = DECLINES.stopRefusal ? DECLINES.stopRefusal(this, check.ops, author) : "This store cannot be told not to suggest something.";
      if (why) this.refuse({ mutation: "undo", wouldNeed: [], message: why }, author.id, true);
    }

    const rollback = this.graph.snapshot();
    const before = this.violations();
    const ops: Operation[] = [];
    const kept = this.log.length;

    for (const { op: target, primitives } of undoneInverses(this.log.all(), check.ops)) {
      const op: Operation = {
        id: this.nextId(),
        seq: this.log.length,
        batch,
        author: keptAuthor(author),
        intent: `Undo: ${target.intent}`,
        ...given("batchIntent", options.intent),
        mutation: null,
        primitives,
        reads: target.reads,
        writes: target.writes,
        at: this.now(),
        undoes: target.id,
        ...given("via", options.via),
        ...given("lineage", lineage),
        // What was declined, kept on the declining (FR-172): "do not make this again".
        ...given("undoneLineage", target.lineage),
      };
      this.graph.applyPrimitives(op.primitives, { restoring: putsBack(target) });
      this.log.append(op);
      // An undo touches what it puts back: now, by whoever took it back.
      this.stamped(op);
      ops.push(op);
    }

    const diff = diffTouched(rollback, this.graph.snapshot(), ops.flatMap((op) => [...op.primitives]));
    this.admitted(options, ops, ops.flatMap((op) => [...op.primitives]), diff, rollback, kept);
    const after = this.violations();
    this.notify(diff, ops);

    return {
      batch,
      ops,
      diff,
      primitives: ops.flatMap((op) => [...op.primitives]),
      reads: [...new Set(ops.flatMap((op) => [...op.reads]))],
      writes: [...new Set(ops.flatMap((op) => [...op.writes]))],
      intent: options.intent ?? ops.map((op) => op.intent).join("; "),
      ...this.moved(before, after),
      violationsAfter: after,
    };
  }

  /**
   * Whether this principal may take these batches back: the log's answer
   * (`canUndo`) and the policy's, the same judgment `undo` makes. What a
   * page offers to take back is asked here, so an undo it shows is never
   * one the store refuses.
   */
  mayUndo(batchIds: string | readonly string[], principal: Principal = this.by as Principal): { readonly ok: true } | { readonly ok: false; readonly refusal?: Refusal; readonly check?: UndoCheck } {
    const kept = DECLINES.liftRefusal?.(this, typeof batchIds === "string" ? [batchIds] : batchIds, principal);
    if (kept) return kept.refusal ? { ok: false, refusal: kept.refusal } : { ok: true };
    const check = this.canUndo(batchIds);
    const keptBinding = check.ok || !isSystem(principal) ? undefined : this.bindingKept(check.ops);
    if (keptBinding) return { ok: false, refusal: keptBinding };
    // What stands in the way, as this seat may be told it: in words, judged over what it sees, as `undo` says it.
    if (!check.ok) return { ok: false, check: isSystem(principal) ? check : this.toldCheck(check, typeof batchIds === "string" ? [batchIds] : batchIds, principal) };
    const refusal = this.undoRefusal(check.ops, principal);
    return refusal ? { ok: false, refusal } : { ok: true };
  }

  /** An undo check as a seat other than the host is told it: its sentence, over the log as that seat sees it, and no op. */
  private toldCheck(check: UndoCheck & { readonly ok: false }, ids: readonly string[], principal: Principal): UndoCheck {
    const sighted = (this.policy?.sees?.length ?? 0) > 0;
    const seen = sighted ? checkUndo(readingOf(redact(this.log.all(), seatLens(this, principal)), () => this.log.epochs()), ids) : check;
    const message = seen.ok ? "Cannot undo on its own — a later change you cannot see depends on it, which only somebody who can see it can take back." : seen.message;
    return { ok: false, ops: [], blockedBy: [], includeBatches: [], message, ...(check.reason ? { reason: check.reason } : {}) };
  }

  /** The record a seat was bound to just before `seq`: from the bindings where the log begins, through every one it holds since. Undefined where it was bound to none. */
  private boundWhen(seat: string, seq: number): string | undefined {
    let record = [...boundAtHorizon(this)].find(([, one]) => one === seat)?.[0];
    for (const op of this.log.all()) {
      if (op.seq >= seq) break;
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node" && (primitive.node as Record<string, unknown>)[PERSON_SEAT] === seat) record = primitive.node.id;
        else if (primitive.op === "patch-node" && Object.hasOwn(primitive.after, PERSON_SEAT)) {
          if (primitive.after[PERSON_SEAT] === seat) record = primitive.id;
          else if (record === primitive.id) record = undefined;
        }
      }
    }
    return record;
  }

  /** Why a binding among these ops stays (`BINDING.undo`), or nothing. */
  private bindingKept(ops: readonly Operation[]): Refusal | undefined {
    for (const target of ops) {
      // Judged as the change its undo chain begins with, however often it was taken back and put back.
      const root = this.rootOf(target);
      if (!isBindingAct(root.mutation?.name)) continue;
      const kept = BINDING.undo ? BINDING.undo(this, target, root) : "This binding cannot be taken back here.";
      if (kept) return { mutation: "undo", wouldNeed: [], message: kept };
    }
    return undefined;
  }

  /** What refuses `author` taking these ops back, or nothing: what you may undo is what you may have done. */
  private undoRefusal(ops: readonly Operation[], author: Author | Principal): Refusal | undefined {
    // Asked of `@graview/core/tidying`; a store that has not loaded it offers no way back it cannot judge.
    const stop = DECLINES.undoRefusal ? DECLINES.undoRefusal(this, ops, author) : ops.some((target) => target.undoes !== undefined && target.mutation === null && (target.lineage?.stopsKind || target.lineage?.liftedStop)) ? { mutation: "undo", wouldNeed: [], message: "This cannot be taken back here yet." } : undefined;
    if (stop) return stop;
    /*
     * A BINDING STAYS ONCE ITS SEAT HAS ACTED AS THE RECORD (Roadmap
     * f-invite-binds-existing-person): taking it back would leave what they
     * did to whoever is bound there next. Judged by `@graview/core/binding`;
     * a store that has not loaded it takes no binding back.
     */
    const kept = this.bindingKept(ops);
    if (kept) return kept;
    // Taken back by whoever may make it, with a policy or without one: the host's own seat (Roadmap f-rebind-follow-ups).
    for (const target of ops) {
      const root = this.rootOf(target);
      if (!isBindingAct(root.mutation?.name) || !BINDING.judged) continue;
      const verdict = BINDING.judged(this, root.mutation!, author as Principal);
      if (!verdict.ok) return { ...verdict.refusal, message: `Not permitted to undo "${target.intent}": ${verdict.refusal.message}` };
    }
    if (this.policy || this.publisher) {
      for (const target of ops) {
        /*
         * AN UNDO OF AN UNDO PUTS BACK THE CHANGE IT TOOK BACK, and is judged
         * as that change — redo is one, and let through unasked it put back
         * an act its seat was refused. Undoing that again takes the change
         * back once more, judged as it again: however long the chain, the
         * change at its root.
         */
        const judged = this.rootOf(target);
        const by = actingAs(judged.author as Principal).id;
        // A vote is its voter's to take back (Roadmap f-suggestion-votes), the system's, or a seat's the policy grants every act.
        if (judged.vote !== undefined) {
          // An advisory vote is its visitor's, not the shared seat's (Roadmap f-votes-shared-seat): another stranger on the same seat may not take it back.
          if (judged.vote.advisory && !isSystem(author as Principal) && advisoryVoterOf(author as Principal) !== judged.vote.voter && !(this.policy && this.grantsEveryAct(author as Principal))) {
            return { mutation: "undo", wouldNeed: [], message: `Not permitted to undo "${target.intent}": only whoever voted takes their vote back.` };
          }
          if (this.policy && !isSystem(author as Principal) && by !== actingAs(author as Principal).id && !this.grantsEveryAct(author as Principal)) {
            return { mutation: "undo", wouldNeed: [], message: `Not permitted to undo "${target.intent}": only whoever voted takes their vote back.` };
          }
          continue;
        }
        // A suggestion is taken back by who made it, or decided by whoever may make its change: a seat that may not has a vote.
        if (judged.suggests && !isSystem(author as Principal) && (judged.author.kind !== author.kind || judged.author.id !== author.id)) {
          const no = judged.suggests.map((call) => this.permits(call, author as Principal)).find((verdict) => !verdict.ok);
          /*
           * Said in one short sentence: who decides it, and what this seat
           * may do instead. The suggestion's own words name its records, and
           * the refusal of its change said "Not permitted" a second time.
           */
          if (no && !no.ok) return { ...no.refusal, message: this.suggestionWaits(target, no.refusal, author as Principal) };
          continue;
        }
        if (!judged.mutation) {
          // A change that changed nothing (a suggestion, an announcement) is anybody's who sees it to take back: declining a suggestion is one.
          if (judged.primitives.length === 0) continue;
          /*
           * A CHANGE NO ACT MADE — an import, a sync, a connection, a host's
           * repair (`applyPrimitives`) — has no act to judge it as, and its
           * author was its authority. It is taken back by the system, by
           * whoever made it, or by a seat the policy grants every act.
           */
          if (this.policy && !isSystem(author as Principal) && by !== actingAs(author as Principal).id && !this.grantsEveryAct(author as Principal)) {
            return { mutation: "undo", wouldNeed: [], message: `Not permitted to undo "${target.intent}": no act made it, so only whoever did may take it back.` };
          }
          continue;
        }
        /*
         * AND AN ACT DONE AS ITS AUTHOR (`$me`, `ctx.me`) IS THEIRS TO TAKE
         * BACK: it wrote their own record where its call never named it, so
         * the same call by another would have done something else. "Vote for
         * it" is everybody's to run, and undoing Ann's was taking back her vote.
         */
        /* What the act wrote as them: the profile's person, where they were one. */
        // Or the record the seat was bound to last, where it is bound to none now: what it did is still theirs.
        const seatOfAuthor = seatPersonOf(judged.author);
        const doneAs = meOf(this.seated(judged.author)) ?? (seatOfAuthor === undefined ? undefined : everBound(this as never).get(seatOfAuthor));
        // And the record it was done as then: a person moved to another record since still did what they did as the first (Roadmap f-rebind-after-acting).
        const doneAsThen = seatOfAuthor === undefined ? undefined : this.boundWhen(seatOfAuthor, judged.seq);
        const named = (value: unknown, id: string | undefined) => id !== undefined && (JSON.stringify(value) ?? "").includes(JSON.stringify(id));
        const names = (value: unknown) => named(value, doneAs) || (doneAsThen !== doneAs && named(value, doneAsThen));
        const verdict =
          by !== undefined && by !== actingAs(author as Principal).id && !isSystem(author as Principal) && !names(judged.mutation.args) && names(judged.primitives)
            ? { ok: false as const, refusal: { mutation: judged.mutation.name, wouldNeed: [], message: "it was done as somebody else." } }
            : this.judged(judged.mutation, author as Principal, true);
        if (!verdict.ok) return { ...verdict.refusal, message: `Not permitted to undo "${target.intent}": ${verdict.refusal.message}` };
      }
    }
    return undefined;
  }

  /** Why a seat may not take back somebody else's suggestion: who decides it, and whether this seat has a vote on it instead. */
  private suggestionWaits(target: Operation, refusal: Refusal, author: Principal): string {
    // Refused for something other than a role this seat lacks: that reason, which names no record.
    if (refusal.wouldNeed.length === 0 || refusal.wouldNeed.some((role) => author.roles?.includes(role))) return refusal.message;
    const decides = `That suggestion waits for ${rolesSaid(refusal.wouldNeed)} to decide.`;
    const votes = this.mutations.has(VOTE_SUGGESTION) && this.permits({ name: VOTE_SUGGESTION, args: { suggestion: target.id, vote: "for" } }, author).ok;
    return votes ? `${decides} You can vote on it, but not take it back.` : `${decides} You cannot take it back.`;
  }

  /** The change an undo of an undo puts back: the op at the root of its chain, or the last undo the log still holds of it. */
  private rootOf(op: Operation): Operation {
    let at = op;
    for (let undone = at.undoes === undefined ? undefined : this.log.get(at.undoes); undone !== undefined; undone = at.undoes === undefined ? undefined : this.log.get(at.undoes)) at = undone;
    return at;
  }

  /**
   * THE RECORD A PROFILE'S PERSON WOULD BE, where one can be made: of the
   * people kind, its name in the kind's name field, and the seat as its mark
   * (`PERSON_SEAT`), which is what ties it to the profile and is served to
   * that seat and the host alone. Its id is its own (`mintPersonId`, from
   * the batch it is made in). As Graview Cloud makes a
   * member's: the id and the name, and where the kind asks for more, none,
   * since nobody is there to answer. And none where the seat was ever bound
   * to a record: one removed stays removed, one unbound stays unbound.
   */
  private personFor(author: Author | Principal, batch: string = PREVIEW_BATCH): { readonly id: string; readonly name: string; readonly node: unknown; readonly entered?: true } | undefined {
    author = this.seated(author);
    const profile = profileOf(author);
    const seat = bindable(author) ? seatPersonOf(author) : undefined;
    if (!profile || seat === undefined || meOf(author) !== undefined) return undefined;
    const people = this.schema.definitions.find((definition) => definition.people);
    if (!people || this.graph.personBoundTo(seat) !== undefined || everBound(this as never).has(seat)) return undefined;
    // A record an earlier version made, not yet migrated (`@graview/ship`'s `migrateProfilePeople`): never a second one beside it.
    const records = recordsOf(this.log);
    if (this.graph.has(seat) || records.kindOf(seat) !== undefined) return undefined;
    const fields = people.fields as unknown as { readonly shape?: Readonly<Record<string, { safeParse(value: unknown): { readonly success: boolean } }>>; safeParse(value: unknown): { readonly success: boolean } };
    const shape = fields.shape ?? {};
    const words = Object.keys(shape).filter((field) => shape[field]!.safeParse("x").success && !shape[field]!.safeParse(1).success);
    const named = words.includes("name") ? "name" : (words.find((field) => !shape[field]!.safeParse(undefined).success) ?? words[0]);
    /*
     * THE OWNER, ENTERED ALREADY (Graview HQ feature:f-sights-sharp-edges): a
     * kind made the people once it held records may hold the owner's, under
     * their name and nobody's. The owner is that record, bound to their seat,
     * rather than a second one beside it. Only the owner, only one record by
     * that name, one they see, and one they made or none did here.
     */
    if (named && holdsOwner(author as Principal)) {
      const said = (value: unknown) => (typeof value === "string" ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() : undefined);
      const bound = new Set(everBound(this as never).values());
      const account = actingAs(author as Principal).id;
      const seen = seesId(this, author as Principal);
      const madeBy = (id: string) => records.creatorOf(id);
      const theirs = this.graph.nodesOfKind(people.kind as never).filter((node) => said((node as Record<string, unknown>)[named]) === said(profile.name) && !isArchived(node) && personSeatOf(node) === undefined && !bound.has(node.id) && (madeBy(node.id) === undefined || madeBy(node.id) === account) && seen(node.id));
      if (theirs.length === 1) return { id: theirs[0]!.id, name: profile.name, node: theirs[0], entered: true };
    }
    const id = mintPersonId(people.kind, batch, profile.id, (one) => this.graph.has(one) || records.kindOf(one) !== undefined);
    const node = { ...people.defaults, id, kind: people.kind, ...(named ? { [named]: profile.name } : {}) };
    return fields.safeParse(node).success ? { id, name: profile.name, node: { ...node, [PERSON_SEAT]: seat } } : undefined;
  }

  /**
   * A SEAT THAT CAN BE NOBODY HERE, where a kind is the people: a profile with
   * no person of that kind and none to be had (a record of another kind at its
   * id, from a restore or a host's own change, is not one), or an account whose
   * own id reads as a person's. With no people kind, nobody is asked to be one.
   *
   * AND A SEAT WHOSE SIGHT KEEPS ITS OWN PERSON FROM IT. An act runs under its
   * author's sight (`sighted`), where a record the author may not see is no
   * record: `$me` resolves to nothing there, so the act is not offered, and is
   * refused in the words it would refuse in, with a profile or without.
   */
  private hasNoRecord(author: Author | Principal, bySight = true): boolean {
    author = this.seated(author);
    const people = this.schema.definitions.find((definition) => definition.people);
    if (!people) return false;
    // Kept from its own person by its sight: a seat with no id of its own sees one only through a sight of the whole kind.
    const kept = (person: { readonly id: string; readonly kind: string }) => bySight && !this.seesOwnPerson(author as Principal, person);
    if (actingAs(author as Principal).id === undefined) return kept({ id: "", kind: people.kind });
    const id = meOf(author);
    if (id === undefined && !profileOf(author)) return true;
    const kind = id === undefined ? undefined : (this.graph.getNode(id)?.kind as string | undefined);
    if (id !== undefined && kind !== undefined && this.schema.tryDefinition(kind)?.people) return kept({ id, kind });
    if (!profileOf(author)) return false;
    const person = this.personFor(author);
    return !person || kept({ id: person.id, kind: (person.node as { readonly kind: string }).kind });
  }

  /** Whether a seat's sight shows it its own person, there or about to be made: one with no links yet is judged as one. */
  private seesOwnPerson(author: Principal, person: { readonly id: string; readonly kind: string }): boolean {
    if (!hidesFrom(this, author)) return true;
    if (this.modules.disabledKinds.has(person.kind) && !isSystem(author)) return false;
    // A person not made yet is judged as the seat's own: the seat bound to it, as it will be.
    return this.graph.has(person.id) ? seesId(this, author)(person.id) : sees(this.policy, asBoundTo(author, person.id), person, { out: () => [], in: () => [] }, { records: recordsOf(this.log), judged: fieldsJudged(this), ...sightOptions(this) });
  }

  /**
   * WHY AN ACT DONE AS `$me` IS NOT THIS SEAT'S: its profile has no person
   * and can have none. Refused in the words the act would refuse in, and not
   * offered: an act offered and then refused is what nobody should meet.
   */
  private noOneToBe(mutation: AnyMutationDefinition<S>, principal: Principal): Refusal | undefined {
    if (!mutation.doneAsMe || !this.hasNoRecord(principal)) return undefined;
    return { mutation: mutation.name, wouldNeed: [], message: `"${mutation.title ?? mutation.name}" is done as you, and you have no record here` };
  }

  /** The op that makes a profile's person on first use: by the account's own hand, so it is what the account made (`own`), and no other's. */
  private personToMake(author: Author | Principal, batch: string, options: ApplyOptions): Operation | undefined {
    const person = this.personFor(author, batch);
    if (!person) return undefined;
    const seat = seatPersonOf(this.seated(author))!;
    return {
      id: this.nextId(),
      seq: this.log.length,
      batch,
      author: keptAuthor(author),
      intent: `${person.name} joins`,
      mutation: null,
      // The owner entered already is bound to their seat; anybody else's person is made.
      primitives: [normalize(person.entered ? { op: "patch-node", id: person.id, before: { [PERSON_SEAT]: undefined }, after: { [PERSON_SEAT]: seat } } : { op: "add-node", node: person.node as never })],
      reads: [],
      writes: [person.id],
      at: this.now(),
      ...given("via", options.via),
    };
  }

  /** Whether the policy grants this principal every act, on every record: what taking back a change no act made asks of anybody but its author. */
  private grantsEveryAct(principal: Principal): boolean {
    const acting = actingAs(principal);
    return (this.policy?.grants ?? []).some((grant) => grantsTo(grant, acting) && grant.mutations === "*" && (grant.kinds === undefined || grant.kinds === "*") && !grant.self && !grant.ownEnd && !grant.heldIn);
  }

  /** An author named as Activity names one, for a sentence that refuses them. */
  private authorName(author: Author | Principal): string {
    return nameOfAuthor(author, { graph: this.graph as never, schema: this.schema });
  }

  // What this app's acts mean, for a decline matched by meaning rather than spelling (`meaningKey`).
  private actMeanings(): ActMeanings {
    return { act: (name) => this.mutations.get(this.spelled(name)) as never, has: (id) => this.graph.has(id) };
  }

  /**
   * A change a person declined is not made or suggested again: refused, in a sentence. Judged by `@graview/core/tidying`
   * (`DECLINES`), which every host that runs the actor loads — `dream`, `suggest`, a workflow, `@graview/ship`'s server.
   * A page that never loads it (where the actor does not run) judges no declines.
   */
  /** A suggestion is refused when all of it is stopped, since a person is still asked about the rest; a change it would make, when any of it is. */
  private refuseStopped(calls: readonly MutationCall[], author: Author | Principal, asking: boolean): void {
    const ask = (some: readonly MutationCall[]) => DECLINES.stopped?.(this.log.all(), some, this.actMeanings(), this.log.horizonEpoch()?.declines);
    const stopped = asking ? ask(calls) : calls.map((call) => ask([call])).find(Boolean);
    if (stopped) this.refuse({ mutation: calls[0]!.name, message: `${this.authorName(author)} may not suggest this kind of thing: a person said not to on ${stopped.at.slice(0, 10)}.`, wouldNeed: [] }, author.id);
  }

  private refuseDeclined(calls: readonly MutationCall[], author: Author | Principal): void {
    const declined = DECLINES.declined?.(this.log.all(), calls, this.actMeanings(), this.log.horizonEpoch()?.declines);
    if (declined) this.refuse({ mutation: calls[0]!.name, message: `${this.authorName(author)} may not make this again: a person declined it on ${declined.at.slice(0, 10)}.`, wouldNeed: [] }, author.id);
  }

  /** A change held to the app's limits (`@graview/core/limits`), when they are loaded: one over them is put back whole, and its `LimitError` goes on up. */
  private limited(ops: readonly Operation[], diff: GraphDiff<NodeOfSchema<S>>, rollback: GraphSnapshot<NodeOfSchema<S>>, kept: number): void {
    if (!LIMITS.judge || ops.length === 0) return;
    try {
      LIMITS.judge(this, ops, diff as GraphDiff, rollback);
    } catch (error) {
      this.putBack(rollback, kept);
      throw error;
    }
  }

  /** A change not kept: the graph as it was, and the log cut back to where it stood. */
  private putBack(rollback: GraphSnapshot<NodeOfSchema<S>>, kept: number): void {
    this.graph.load(rollback);
    if (this.log.length > kept) this.log.truncate(kept);
    // What a seat is kept from, if a host's `admit` asked it of the change put back: never an answer for whatever is logged at that length next.
    this.keptKinds = undefined;
  }

  /** Asks the host's `admit`, when there is one, with the change as planned; one it refuses is put back, and its word goes on up. */
  private admitted(options: ApplyOptions, ops: readonly Operation[], primitives: readonly Primitive[], diff: GraphDiff<NodeOfSchema<S>>, rollback: GraphSnapshot<NodeOfSchema<S>>, kept: number): void {
    // The app's own limits first: a host's `admit` is asked only of a change within them.
    this.limited(ops, diff, rollback, kept);
    if (!options.admit || ops.length === 0) return;
    const size = this.graph.size;
    try {
      options.admit({
        ops,
        primitives,
        added: { nodes: diff.addedNodes.length, edges: diff.addedEdges.length },
        removed: { nodes: diff.removedNodes.length, edges: diff.removedEdges.length },
        changed: { nodes: diff.changedNodes.length },
        nodesAfter: size.nodes,
        edgesAfter: size.edges,
      });
    } catch (error) {
      this.putBack(rollback, kept);
      throw error;
    }
  }

  /** Redo is the undo of an undo — no separate stack exists. */
  redo(undoBatchId: string, options: ApplyOptions = {}): ApplyResult<S> {
    return this.undo(undoBatchId, options);
  }

  /**
   * Every applied change, with the operations that caused it.
   *
   * Notified AFTER the log is appended, not during the graph write: a
   * subscriber that reads the log to find out who made a change must not see
   * a log that has not caught up yet. Subscribing to the graph directly
   * gives the diff without that guarantee.
   */
  subscribe(
    listener: (diff: GraphDiff<NodeOfSchema<S>>, ops: readonly Operation[]) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * TELLS EVERY SUBSCRIBER OF A CHANGE: the diff, and the ops that made it.
   * The store calls this for each change it makes; it is public for a host
   * that changes the graph some other way and owes its subscribers the same
   * news (the rebase item of FR-05). A change with no ops and an empty diff
   * is nothing to tell.
   */
  notify(diff: GraphDiff<NodeOfSchema<S>>, ops: readonly Operation[]): void {
    this.told += 1;
    // A copy kept for a profile's person not made yet is the store as it was: let it go.
    this.personMade = undefined;
    if (this.quiet > 0) return;
    if (ops.length === 0 && isEmptyDiff(diff as GraphDiff<never>)) return;
    LIMITS.told?.(this, diff as GraphDiff);
    for (const listener of this.listeners) listener(diff, ops);
  }

  /**
   * AN OPTIMISTIC CLIENT'S ROLLBACK (the rebase item of FR-05).
   *
   * A client applies a press at once and sends it; the server's op is the
   * one that stays. When anything arrives from the server — somebody else's
   * ops, or the verdict on one of this client's — the client's log must
   * read `[confirmed…, pending…]` again. So, in one step:
   *
   * 1. every op of the `pending` and `drop` batches is rolled back, newest
   *    first, and cut from the log (they must be its tail: an op after
   *    them that is neither is refused, before anything moves);
   * 2. the `confirmed` ops land in the server's order, skipped by id when
   *    the log already holds them, all or nothing (`ReceiveError`);
   * 3. the `pending` batches are applied again on top, in the order given,
   *    under the same batch ids, author, intent and channel: each call
   *    judged and compiled afresh against the graph the server's ops left.
   *    One that no longer applies there is left off and said in `refused`;
   *    the server's verdict on it will say the rest.
   *
   * `drop` is the batches the server has answered (its own op for them is
   * among `confirmed`) or refused. Subscribers hear ONE change, the net
   * diff, with the confirmed ops and the re-applied ones, so an interface
   * never flickers through the states in between.
   */
  rebase(change: Rebase): RebaseResult<S> {
    this.stillNow();
    const settling = new Set([...change.pending, ...(change.drop ?? [])]);
    const all = this.log.all();
    const first = all.findIndex((op) => settling.has(op.batch));
    const tail = all.slice(first < 0 ? all.length : first);
    // The seq the log is cut back to: indexes into `all()` count from the horizon (FR-23).
    const cut = this.log.horizon + (first < 0 ? all.length : first);
    const stray = tail.find((op) => !settling.has(op.batch));
    if (stray) {
      throw new GraphError(
        `Cannot rebase: op "${stray.id}" (${stray.intent}) comes after a pending batch and is neither pending nor dropped`,
        "While anything is pending, land the server's ops through rebase, so the log stays confirmed ops then pending ones.",
      );
    }
    const epoch = this.log.lastEpoch();
    if (epoch && epoch.seq > cut) throw new GraphError(`Cannot rebase across an epoch: one begins at seq ${epoch.seq}, after pending op "${tail[0]!.id}"`);

    const before = this.graph.snapshot();
    const landed: Operation[] = [];
    const replayed: Operation[] = [];
    const refused: { batch: string; error: unknown }[] = [];
    this.quiet++;
    try {
      // 1. Back to the confirmed prefix, putting back exactly what each op took.
      // In place: what a pending op took out goes back where it stood, or this copy and the server's disagree on order.
      // Each taken back with its touch (`touched.ts`): what a record said before it, where the graph remembers; the rest by the log.
      const forgotten = new Set<string>();
      for (const op of [...tail].reverse()) {
        this.graph.applyPrimitives(inverseOf(op), { restoring: true, inPlace: true });
        for (const id of this.graph.untouch(op)) forgotten.add(id);
      }
      this.log.truncate(cut);
      if (forgotten.size > 0) this.graph.retouch(forgotten, this.log.all());

      // 2. What the server says, in its order.
      const known = new Set(this.log.all().map((op) => op.id));
      for (const handed of change.confirmed) {
        if (known.has(handed.id)) continue;
        const op = keptMaking(handed);
        try {
          this.landingSeq = op.seq;
          this.graph.applyPrimitives(op.primitives, { restoring: op.undoes !== undefined, ...this.servedLacking() });
        } catch (error) {
          throw new ReceiveError(op, error);
        } finally {
          this.landingSeq = undefined;
        }
        const here = bareOp({ ...op, seq: this.log.length });
        this.log.append(here);
        this.stamped(here);
        known.add(op.id);
        landed.push(here);
      }
      // What is pending is minted afresh below: past every id the server's ops just named (FR-204).
      this.countPast(landed);

      // 3. What is still pending, again, on top: its typing carried over what landed (`@graview/core/typing`).
      const typed = TYPING.carried?.(tail, landed, change.pending);
      const wasIn = batchesOf(tail);
      for (const batch of change.pending) {
        const ops = tail.filter((op) => op.batch === batch);
        if (ops.length === 0) continue;
        try {
          replayed.push(...this.replay(batch, ops, typed?.get(batch), wasIn));
        } catch (error) {
          refused.push({ batch, error });
        }
      }
    } catch (error) {
      // A store handed a bad op is the store it was.
      this.log.truncate(cut);
      for (const op of tail) this.log.append(op);
      this.graph.load(before);
      throw error;
    } finally {
      this.quiet--;
    }

    const diff = diffSnapshots(before, this.graph.snapshot());
    const ops = [...landed, ...replayed];
    this.notify(diff, ops);
    return { diff, confirmed: landed, pending: replayed, refused };
  }

  /**
   * A CLIENT THAT RESYNCED TAKES THE SERVER'S WHOLE STATE (FR-53).
   *
   * `rebase` lands the server's ops on the confirmed prefix this store
   * holds. When that prefix cannot be trusted — this copy drifted, and an
   * op of the server's no longer fits it, or the server compacted past
   * where this client left off, so `/graview/since` cannot bring the ops in
   * between — the client takes the server's graph and log as they are:
   *
   * 1. the ops of the `pending` batches are read off the log as it stands;
   * 2. the log becomes `log` (with its `epochs` and `horizon`, checked as
   *    `OperationLog.from` checks them; one that is not intact is refused
   *    before anything moves) and the graph becomes `snapshot`, in the
   *    server's order — not put back op by op, as `rebase` puts it;
   * 3. the `pending` batches are applied again on top, in the order given,
   *    exactly as `rebase` applies them: under the same batch ids, judged
   *    and compiled afresh, their typing carried over the server's ops this
   *    store did not hold. One that no longer applies is said in `refused`.
   *
   * `drop` names the batches the server has answered or refused: they are
   * not applied again (nor is any batch left unnamed: the log is the
   * server's). Subscribers hear ONE change, the net diff, with the ops this
   * store did not hold before and the re-applied ones.
   */
  adopt(state: Adopt<S>): AdoptResult<S> {
    this.stillNow();
    const dropped = new Set(state.drop ?? []);
    const pending = (state.pending ?? []).filter((batch) => !dropped.has(batch));
    const held = this.log.all();
    const before = this.graph.snapshot();
    const was = { ops: [...held], epochs: [...this.log.epochs()], horizon: this.log.horizon };
    const known = new Set(held.map((op) => op.id));
    const tails = new Map(pending.map((batch) => [batch, held.filter((op) => op.batch === batch)]));
    /*
     * What this store held as the server's, and what it made since: from
     * its first op of a batch still pending or let go. The server's ops it
     * did not hold are what its typing is carried over, as `rebase`
     * carries it (`@graview/core/typing`), so a run typed while away is
     * placed where the text now says it is, not where it stood before what
     * others typed meanwhile.
     */
    const settling = new Set([...pending, ...dropped]);
    const first = held.findIndex((op) => settling.has(op.batch));
    const confirmed = new Set(held.slice(0, first < 0 ? held.length : first).map((op) => op.id));
    const rolledBack = first < 0 ? [] : held.slice(first);
    // The seq after this store's last confirmed op, and the one the server's log begins at.
    const cut = was.horizon + (first < 0 ? held.length : first);
    const from = state.horizon ?? state.log[0]?.seq ?? 0;

    // A log that is not intact is refused here, before the graph moves.
    if (state.log.length > 0) this.log.replace(state.log, state.epochs, given("horizon", state.horizon));
    else {
      const at = state.horizon ?? 0;
      this.log.replace([], state.epochs ?? [{ seq: at, base: state.snapshot }], { horizon: at });
    }

    const replayed: Operation[] = [];
    const refused: { batch: string; error: unknown }[] = [];
    this.quiet++;
    try {
      this.graph.load(state.snapshot);
      this.holdBack(state.deferred);
      this.projected = undefined;
      this.countPastTheLog();
      /*
       * PAST A HORIZON (Graview HQ feature:f-typing-carried-over-a-compacted-log):
       * the server's log begins after this store's last confirmed op, so what
       * others changed in between is in the snapshot alone. The typing is
       * carried over that too, read as text, or said as a conflict where it
       * cannot be placed for sure.
       */
      const gap: TypingGap | undefined =
        rolledBack.length > 0 && from > cut
          ? {
              mine: (node, field) => (before.nodes.find((one) => one.id === node) as Record<string, unknown> | undefined)?.[field],
              theirs: (node, field) => (this.graph.getNode(node) as Record<string, unknown> | undefined)?.[field],
              readable: (node, field) => this.graph.getNode(node) !== undefined && !this.isDeferred(node, field),
              log: state.log,
              horizon: from,
              saw: cut - 1,
            }
          : undefined;
      const typed = rolledBack.length > 0 ? TYPING.carried?.(rolledBack, state.log.filter((op) => !confirmed.has(op.id)), pending, gap) : undefined;
      for (const batch of pending) {
        const ops = tails.get(batch) ?? [];
        if (ops.length === 0) continue;
        try {
          replayed.push(...this.replay(batch, ops, typed?.get(batch), batchesOf(held)));
        } catch (error) {
          refused.push({ batch, error });
        }
      }
    } catch (error) {
      // A store that could not adopt is the store it was.
      this.log.replace(was.ops, was.epochs, { horizon: was.horizon });
      this.graph.load(before);
      this.projected = undefined;
      throw error;
    } finally {
      this.quiet--;
    }

    const adopted = this.log.all().filter((op) => !known.has(op.id) && !replayed.includes(op));
    const diff = diffSnapshots(before, this.graph.snapshot());
    this.notify(diff, [...adopted, ...replayed]);
    return { diff, adopted, pending: replayed, refused };
  }

  /** One pending batch, applied again as it was made: its calls (or the ones its typing is carried to), its undo, or its primitives. */
  private replay(batch: string, ops: readonly Operation[], calls?: readonly MutationCall[] | Error, wasIn: ReadonlyMap<string, string> = new Map()): readonly Operation[] {
    // Typing that could not be carried for sure (`TypingConflict`): refused, and said, rather than put back where it stood.
    if (calls instanceof Error) throw calls;
    const head = ops[0]!;
    const options: ApplyOptions = {
      author: head.author,
      batch,
      ...given("intent", head.batchIntent),
      ...given("via", head.via),
      ...given("lineage", head.lineage),
    };
    if (head.undoes !== undefined) {
      /*
       * An undo of a batch that was pending too was applied again just
       * before it, under the same batch and new op ids: it is that batch
       * the undo takes back (Roadmap f-collab-text: ⌘Z on a run of typing
       * still on its way, carried over what landed meanwhile).
       */
      const targets = ops.map((op) => this.log.get(op.undoes ?? "")?.batch ?? wasIn.get(op.undoes ?? ""));
      const missing = ops.find((_op, index) => targets[index] === undefined || !this.log.all().some((one) => one.batch === targets[index]));
      if (missing) throw new GraphError(`What "${missing.intent}" took back is no longer in the log`);
      return this.undoing([...new Set(targets as string[])], options).ops;
    }
    if (calls) return this.applying(calls, options).ops;
    if (ops.every((op) => op.mutation !== null)) {
      return this.applying(ops.map((op) => op.mutation!), options).ops;
    }
    return this.append(ops.map(({ seq: _seq, ...op }) => op));
  }

  snapshot(): GraphSnapshot<NodeOfSchema<S>> {
    return this.graph.snapshot();
  }

  /*
   * LONG TEXT THAT ARRIVES AFTER THE FIRST DRAW (Graview HQ
   * feature:f-page-keeps-its-copy, `deferred.ts`).
   */
  private readonly heldBack = new HeldBackText();
  /** The seq of the server's op whose primitives are going on now (`receive`, `rebase`). */
  private landingSeq: number | undefined;
  private readonly readNode = (id: string): object | undefined => this.graph.getNode(id);
  private holdBack(deferred: DeferredFields | undefined): void {
    this.heldBack.reset(deferred, this.readNode, this.log.length - 1);
    if (!this.heldBack.any) {
      holdBackIn(this.graph, undefined);
      this.graph.holdBackSplices(undefined);
      return;
    }
    holdBackIn(this.graph, (id) => this.heldBack.fieldsOf(this.readNode, id), this);
    // A change to the whole text, typed elsewhere, cannot be carried over its preview: the preview stands, and what is fetched must be read after it.
    this.graph.holdBackSplices({
      holds: (id, field) => this.heldBack.holds(this.readNode, id, field),
      // At the seq of the server's op that carried it. One made here (an undo's) is provisional: the server's own comes, and is counted then.
      spliced: (id, field) => {
        if (this.landingSeq !== undefined) this.heldBack.spliced(id, field, this.landingSeq);
      },
    });
  }
  /**
   * A rule written in the rule language says itself when it read text not
   * here yet, and is pending exactly then (`onHeld`, the evaluator). One
   * written as a function says nothing of what it read: it is pending
   * while any record it names has text not here yet.
   */
  private pendingOnText(violation: Violation, invariants: readonly InvariantDefinition<S>[]): boolean {
    if (invariants.find((one) => one.name === violation.invariant)?.judgment !== undefined) return false;
    for (const id of [...violation.nodeIds, ...(violation.subjectId !== undefined ? [violation.subjectId] : [])]) if (this.heldBack.fieldsOf(this.readNode, id).length > 0) return true;
    return false;
  }

  /** Whether this field of this record is still the preview it arrived as: its whole text has not been fetched, nor written here. */
  isDeferred(id: string, field: string): boolean {
    return this.heldBack.any && this.heldBack.holds(this.readNode, id, field);
  }

  /** The records whose long text is still held back. */
  deferredIds(): readonly string[] {
    return this.heldBack.any ? this.heldBack.ids(this.readNode) : [];
  }

  /** The fields of one record still held back. */
  deferredFieldsOf(id: string): readonly string[] {
    return this.heldBack.any ? this.heldBack.fieldsOf(this.readNode, id) : [];
  }

  /**
   * THE WHOLE VALUES, FETCHED, PUT IN AS NO OP: no undo entry, no revision,
   * no conflict; subscribers hear the records it changed, with no ops, so
   * what read the previews reads again. Only a field still held back is
   * filled, and only by a value read at `seq` or after it last changed
   * here; anything else is ignored. Says the records it filled.
   */
  fill(values: FilledValues, options: { readonly seq?: number } = {}): readonly string[] {
    if (!this.heldBack.any) return [];
    const taken = this.heldBack.fill(this.readNode, values, options.seq);
    if (taken.length === 0) return [];
    const primitives: Primitive[] = taken.map(({ id, field, preview, value }) => ({ op: "patch-node", id, before: { [field]: preview }, after: { [field]: value } }));
    const diff = this.graph.applyPrimitives(primitives, { restoring: true });
    this.projected = undefined;
    this.notify(diff, []);
    return [...new Set(taken.map((one) => one.id))];
  }

  /**
   * WHETHER THE GRAPH IS WHAT ITS LOG SAYS (FR-20).
   *
   * Refolds the log from its last epoch (FR-27), or from empty when it has
   * none, and compares the result with the graph held, by `snapshotHash`. Agreement returns the hash; disagreement returns both
   * hashes and the op after which they part, so a host that finds a store
   * drifted knows where to look rather than only that it should.
   */
  verify(): VerifyResult {
    const from = this.log.lastEpoch();
    return verifyFold(this.schema, this.log.opsFrom(from?.seq ?? 0), this.graph.snapshot(), {
      validate: this.validate,
      ...(from ? { base: from.base } : {}),
    });
  }

  /**
   * THE CHECKPOINT A COMPACTION WOULD MAKE (FR-23), or `undefined` when
   * nothing is old enough to archive. The horizon is `seq` when given, or
   * else whichever of two keeps more: the ops made in the last `keepDays`
   * days before `now` (default 90), or the last `keepOps` ops (default
   * 1000). It is moved back to the start of the gesture it would split, so
   * a batch is never half behind it.
   *
   * The checkpoint keeps who made each record behind it (`creators`), the
   * kind of each record removed behind it (`removed`, FR-199) and who wrote
   * each field of its graph that names a record (`writers`), so a store
   * opened on it knows a record's maker, that a field names a record a seat
   * may not see, and a seat's own words, without the archived ops.
   *
   * Nothing moves until `compact` is handed the checkpoint, so a host can
   * archive what is behind it first. A store whose graph does not verify
   * against its log is not compacted: the checkpoint would vouch for a
   * history that does not lead to the graph held.
   */
  checkpoint(options: CompactOptions = {}): Epoch | undefined {
    const ops = this.log.all();
    let seq: number;
    if (options.seq !== undefined) seq = options.seq;
    else {
      const byOps = this.log.length - (options.keepOps ?? 1000);
      const now = Date.parse(options.now ?? this.now());
      const cutoff = now - (options.keepDays ?? 90) * 86_400_000;
      const kept = ops.find((op) => Date.parse(op.at) > cutoff);
      const byDays = kept ? kept.seq : this.log.length;
      seq = Math.min(byOps, byDays);
    }
    // Never past a seq somebody is served at: a reader's past (`pastOf`) folds from the log, so the lowest pin is the furthest it goes.
    // Readers of an app that publishes are served the app as each publish behind it left it, which it keeps (`published`, Roadmap
    // f-publishing-lifecycle); before the first publish — or with nothing loaded to say one — they are served where the log begins.
    const readers = onPublish(this.publishing) && this.publishedSeq === undefined ? [0] : [];
    const pinned = [...(options.pins ?? []), ...readers].filter((pin) => Number.isInteger(pin));
    if (pinned.length > 0) seq = Math.min(seq, ...pinned);
    const format = options.format ?? FORMATS.snapshot;
    if (!Number.isInteger(format) || format < 1 || format > FORMATS.snapshot) {
      throw new RangeError(`Cannot write a checkpoint in snapshot format ${String(format)}: this build writes formats 1 to ${FORMATS.snapshot}.`);
    }
    // Never past the head or behind the horizon, and never inside a gesture: back to where the batch it would split began.
    const settled = (asked: number): number => {
      let at = Math.min(Math.max(asked, this.log.horizon), this.log.length);
      while (at > this.log.horizon && at < this.log.length && ops[at - this.log.horizon]!.batch === ops[at - 1 - this.log.horizon]!.batch) at--;
      return at;
    };
    seq = settled(seq);
    if (seq <= this.log.horizon) return undefined;
    // Verified on the way: the fold that makes it runs on to the head, where it is compared with the graph held (`folded`).
    let checkpoint = this.checkpointWithPublished(seq, true);
    /*
     * READABLE AS THE FORMAT ASKED FOR (FR-31): a checkpoint keeping the app as readers are served at a seq behind it
     * (`published`) is snapshot format 2, which a build before it would misread (`formatStamp`). Asked for format 1,
     * the horizon is held at the earliest such seq instead — and again where that lands past another — until the stamp
     * says 1; the checkpoint's seq says where it stopped, and none is made when that is the horizon already.
     */
    while (formatStamp(checkpoint).formats.snapshot > format) {
      seq = settled(Math.min(...checkpoint.published!.map((kept) => kept.seq)));
      if (seq <= this.log.horizon) return undefined;
      checkpoint = this.checkpointWithPublished(seq);
    }
    return checkpoint;
  }

  /**
   * The checkpoint at `seq`, and the app as readers were served it at each published seq behind it they may be served
   * again: folded here where the log still holds it, carried from the checkpoint before where it does not, so a horizon
   * past old publishes loses none.
   */
  private checkpointWithPublished(seq: number, verify = false): Epoch {
    const carried = this.log.horizonEpoch()?.published ?? [];
    const behind = PUBLISHING.behind?.(this, seq) ?? [];
    const folded = this.folded([...behind.filter((at) => at >= this.log.horizon), seq], verify);
    const published = behind.flatMap((at) => (at >= this.log.horizon ? [this.epochAt(at, folded.get(at)!)] : carried.filter((one) => one.seq === at)));
    return { ...this.epochAt(seq, folded.get(seq)!), ...(published.length > 0 && { published }) };
  }

  /**
   * THE GRAPH AT EACH OF `stops`, FROM ONE FOLD (Graview HQ
   * feature:f-large-apps-framework). Verifying, the fold runs on to the head
   * and is compared with the graph held: that compare is `verify()`, and
   * only where the two part is the log folded again, by `verify()` itself,
   * for its words. A store verified this way and compacted at what the fold
   * made, with nothing written since, still folds to the graph it holds, so
   * the next checkpoint folds only as far as its stops.
   */
  private folded(stops: readonly number[], verify: boolean): ReadonlyMap<number, Epoch> {
    const head = verify && !this.headStillFolds();
    let made: { readonly checkpoints: readonly Epoch[]; readonly graph: Graph<S>; readonly held: boolean };
    try {
      made = this.log.foldThrough(this.schema, stops, { validate: this.validate, ...(head ? {} : { to: Math.max(...stops) }) });
    } catch (error) {
      if (head) this.mustVerify();
      throw error;
    }
    if (head) {
      // A write held as written (FR-28) is one `verify()` does not fold: the store is judged in its words, as it always was.
      if (!made.held && sameSnapshot(made.graph.snapshot(), this.graph.snapshot())) this.foldedHead = { length: this.log.length, last: this.log.opsFrom(this.log.length - 1).at(-1), revision: this.graph.revision, epochs: [...this.log.epochs()], bases: new Map() };
      else {
        this.foldedHead = undefined;
        this.mustVerify();
      }
    }
    if (verify) for (const checkpoint of made.checkpoints) this.foldedHead?.bases.set(checkpoint.base, checkpoint.seq);
    return new Map(stops.map((seq, at) => [seq, made.checkpoints[at]!]));
  }

  /** Refuses to compact a store whose graph is not what its log folds to, in `verify()`'s words. */
  private mustVerify(): void {
    const verified = this.verify();
    if (!verified.ok) throw new GraphError(`Cannot compact a store that does not verify: ${verified.reason}`);
  }

  /** Whether the log still folds to the graph held as it did when last found to (`folded`): nothing written, appended or cut since, and its epochs the same, but for a horizon put at a checkpoint made from that fold. */
  private headStillFolds(): boolean {
    const was = this.foldedHead;
    if (!was || was.length !== this.log.length || was.last !== this.log.opsFrom(this.log.length - 1).at(-1) || was.revision !== this.graph.revision) return false;
    return this.log.epochs().every((epoch) => was.epochs.includes(epoch) || (epoch.horizon === true && was.bases.get(epoch.base) === epoch.seq));
  }

  /** The checkpoint at `seq`, which the log holds, from the graph `folded` there, and what it keeps of the ops behind it — but for the published seqs behind it. */
  private epochAt(seq: number, folded: Epoch): Epoch {
    const ops = this.log.all();
    // What the store keeps of who made what and what was removed is written here, from the log, never carried over from an epoch.
    const { creators: _creators, removed: _removed, writers: _writers, published: _published, declines: _declines, bound: _bound, far: _far, ...checkpoint } = folded;
    /*
     * Who made each record behind it, so a store opened on it still knows (an `own` sight reads the log for it);
     * what each record removed behind it was, so a field naming one is still judged as naming it; and who wrote
     * each field naming a record, so a seat is still served its own words past the horizon (FR-55, FR-199).
     */
    const base = new Set(checkpoint.base.nodes.map((node) => node.id));
    const { creators, removed } = behind(this.log, seq, (id) => base.has(id));
    const records = recordsOf(this.log);
    // A kind's relations to other apps read once for the kind, not once for each of its records.
    const relations = new Map<string, ReadonlyMap<string, unknown>>();
    const relationsOf = (kind: string) => relations.get(kind) ?? relations.set(kind, linkedRelations(this.schema.tryDefinition(kind) as never)).get(kind)!;
    const writers = writersBehind(this.log, seq, checkpoint.base.nodes, (value, node, field) => relationsOf(node.kind as string).has(field) || namesUnseen(value, (id) => !base.has(id) && records.kindOf(id) === undefined));
    // Who wrote each link to another app, link by link, where the module that reads them is loaded (`@graview/core/linked`, wherever links are served).
    const linkWriters = LINK_WRITERS.behind?.(this as never, checkpoint.base.nodes);
    if (linkWriters) for (const [id, wrote] of Object.entries(linkWriters)) (writers as Record<string, Record<string, string>>)[id] = { ...(writers as Record<string, Record<string, string>>)[id], ...wrote };
    const kept = (map: object | undefined) => map && Object.keys(map).length > 0;
    // What people declined, so the undo or unlink that said it can go to the archive and the actor still not make it again.
    const carried = this.log.horizonEpoch()?.declines;
    const declines = DECLINES.kept ? DECLINES.kept(ops, this.actMeanings(), carried) : carried;
    // Each change from another app behind it, so its key is still made once (`far:<key>`).
    const far = FAR_KEPT.behind ? FAR_KEPT.behind(ops.slice(0, seq - this.log.horizon), this.log.horizonEpoch()?.far) : this.log.horizonEpoch()?.far;
    /*
     * The modules on at its seq and how far readers were served there, which the ops before it said and which go to the
     * archive with them: so a module off stays off (FR-12) and a store whose publish ops were archived still knows what
     * stood published (Roadmap f-publishing-lifecycle).
     */
    return {
      ...checkpoint,
      ...(kept(creators) && { creators }),
      // Whom each seat was bound to, ended bindings too: who made or touched a record is still said as the person (`touchesRebound`).
      ...(this.schema.definitions.some((definition) => (definition as { readonly people?: boolean }).people === true) && kept(Object.fromEntries(everBound(this as never))) && { bound: Object.fromEntries(everBound(this as never)) }),
      ...(removed && { removed }),
      ...(kept(writers) && { writers }),
      ...(kept(declines) && { declines }),
      ...(kept(far) && { far }),
      ...given("enabledModules", ops.slice(0, seq - this.log.horizon).reverse().find((op) => op.enabledModules)?.enabledModules ?? this.log.horizonEpoch()?.enabledModules),
      ...given("publishedThrough", PUBLISHING.seq?.(this, seq)),
    };
  }

  /**
   * MOVES THE UNDO HORIZON TO `checkpoint` (FR-23): the ops and epochs
   * before it leave the log, which begins at its seq from now on, and are
   * returned for an adapter to archive. The graph is unchanged and still
   * verifies; undo of anything behind the horizon is refused, naming it.
   * Ship's `opened.compact()` archives first and calls this after.
   */
  compact(checkpoint: Epoch): LogArchive {
    this.stillNow();
    return this.log.compact(checkpoint);
  }
}

/** Where `store.checkpoint` puts the undo horizon (FR-23). */
export interface CompactOptions {
  /** The seq to put it at. Absent, it follows from `keepDays` and `keepOps`. */
  readonly seq?: number;
  /** Keep every op made in the last this-many days before `now`; one exactly that old is archived. Default 90. */
  readonly keepDays?: number;
  /** Keep at least this many of the latest ops. Default 1000. */
  readonly keepOps?: number;
  /** The time the days count back from, as an ISO string. Defaults to the store's clock. */
  readonly now?: string;
  /**
   * SEQS SOMEBODY IS SERVED AT, which the horizon never passes: a host
   * passes the seq it serves readers through (a published seq, say), and
   * the checkpoint stops at the lowest of them — `seq` and the days and
   * ops above are each held to it — so `pastOf(store, pin)` still folds
   * from the log. A pin at or behind the horizon leaves nothing to
   * compact; one past the head holds nothing back.
   */
  readonly pins?: readonly number[];
  /**
   * THE SNAPSHOT FORMAT THE STORE MUST STAY READABLE AS (FR-31): the one
   * this build writes (`FORMATS.snapshot`) unless said. A checkpoint that
   * keeps the app as readers are served at a seq behind it — past the
   * publish standing at its seq, or past a seq a later publish took
   * readers back to (`Epoch.published`) — is snapshot format 2, which a
   * build before it refuses; `format: 1` holds the horizon at the earliest
   * such seq instead — wherever the days, the ops and the pins would have
   * put it — and the checkpoint's `seq` says where it stopped.
   * A host that may roll back to such a build asks for it by name; a pin
   * at `store.publishedSeq` alone holds only the latest publish, and a
   * horizon that lands between two publishes is format 2 with it. A
   * format this build does not write is refused (`RangeError`).
   */
  readonly format?: number;
}

/**
 * A process in development: one whose `NODE_ENV` says neither production
 * nor test. A page has no `process`, and a production host sets it, so
 * neither is told what only a developer can act on.
 */
function inDevelopment(): boolean {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return env !== undefined && env["NODE_ENV"] !== "production" && env["NODE_ENV"] !== "test";
}
