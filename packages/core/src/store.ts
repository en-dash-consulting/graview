import { isRoomAct } from "./rooms/kind.js";
import { isAiRoomAct } from "./rooms/shape.js";
import { refuseKeptTalkTaken } from "./rooms/held.js";
import { talkedParts, talkOptionsOf } from "./rooms/talk.js";
import { talkOfSchema } from "./rooms/kind.js";
import type { TalkOptions, TalkSwitch } from "./rooms/talk-shape.js";
import { everBound, forgetServedTo, keepAuthorsApartKey, seenBy, seesId, toldTouches, type SeenOptions } from "./seen.js";
import { servedHeld, servedStore, servedTold, TOLD_TO, UNSEATED } from "./served-touches.js";
import { frozenDeclaration } from "./frozen-declaration.js";
import { isoToday } from "./days.js";
import type { IntelligenceProviderDeclaration } from "./app.js";
import type { AppWorkflows } from "./workflow-shape.js";
import { Graph, GraphError, MissingRecordError, type GraphTouched, type GraphTrial, type GraphWrites } from "./graph/graph.js";
import type { KeptJudgment } from "./invariants/kept.js";
import { resolveModules, type ModuleMap, type ModuleProjection } from "./modules.js";
import { EMPTY_DIFF, isEmptyDiff, type GraphDiff } from "./graph/diff.js";
import { type Primitive } from "./graph/primitives.js";
import { LabelIndex, type RefResolution } from "./labels.js";
import { type NodeRefArg } from "./mutations/node-ref.js";
import type { GraphSnapshot } from "./graph/types.js";
import { checkpointChanges, type CheckpointChanges, type VerifyResult } from "./integrity.js";
import type {
  EvaluateOptions,
  InvariantContext,
  InvariantDefinition,
  Violation,
} from "./invariants/types.js";
import { compileMutation, signInToDo, type TakenIds } from "./mutations/define-mutation.js";
import { deriveMutations } from "./mutations/derive-edits.js";
import type { ActingSeat, AnyMutationDefinition, HeldDay, MutationCall } from "./mutations/types.js";
import { OperationLog, type Epoch, type LogArchive } from "./ops/log.js";
import type { Author, Batch, HostActedOp, KeptBusy, Operation, SentOut, Via } from "./ops/types.js";
import { type Lineage } from "./ops/lineage.js";
import { sameSeats } from "./ops/same-seats.js";
import { KEEP_LINK, keepLinkMutation } from "./mutations/keep-link.js";
import { isBindingAct, rootOfChain } from "./binding-served.js";
import { VOTE_SUGGESTION, voteSuggestionMutation, type AppTidying, type VotesOptions } from "./mutations/vote-suggestion.js";
import { TYPING } from "./text/typing-hook.js";
import type { FieldRevision } from "./ops/revisions.js";
import { DECLINES, type ActMeanings, type ServedStops } from "./ops/tidying.js";
import { nameOfAuthor } from "./who.js";
import { actingAs, grantReaches, grantsEverything, isSharedSeat, meOf, permits, seatedIn, withValidProfile, type PolicyWords } from "./permissions/policy.js";
import { PROPOSE_CHANGES, proposeChangesMutation } from "./mutations/propose-changes.js";
import { nounOf } from "./schema/define-node.js";
import { FIELD_SIGHT, mayKeepField, readsSightClock, servedToSeat, type SightClock } from "./permissions/sight.js";
import type { UniqueAsk, UniqueReader } from "./unique.js";
import { PermissionDeniedError, type HeldIn, type Policy, type Principal, type Refusal } from "./permissions/types.js";
import { checkUndo, type UndoCheck, type UndoCheckOptions } from "./ops/undo.js";
import type { AnySchema, NodeOfSchema } from "./schema/schema.js";
import { type GraphFinding } from "./validate-graph.js";
import { tellTheWatchOfAStore, tellTheWatchOfARefusal } from "./watched.js";
import { type Tick } from "./clock.js";
import { isHostRelation, linkedRelations, type LinkedRecordRef } from "./schema/linked.js";
import { PUBLISH, PUBLISHING, readsPublished, type Publishing } from "./publish.js";
import { type DeferredFields, type FilledValues } from "./deferred.js";
import { HeldBackText } from "./held-back.js";
import { LIMITS, type AppLimitsTier } from "./limits-hook.js";
import { FAR_BATCH, HUMAN, LINK_STATE, MOST_OWN_BATCH, MOST_OWN_OP, PastError, given, methodsOn, problemsMoved, readOnlyRefusal, storeTag } from "./store/common.js";
import { appZoneOf, dayZoneOf } from "./store/day-zone.js";
import { ACTS_METHODS } from "./store/acts.js";
import { PEOPLE_METHODS } from "./store/people.js";
import { LINKS_METHODS, linksGiven } from "./store/links.js";
import { PREVIEW_METHODS } from "./store/preview.js";
import { WRITES_METHODS } from "./store/writes.js";
import { LIMITS_METHODS } from "./store/limits.js";
import { UNDO_METHODS } from "./store/undo.js";
import { SYNC_METHODS } from "./store/sync.js";
import { RULES_METHODS } from "./store/rules.js";
import { SIGHT_METHODS } from "./store/sight.js";
import { HELD_BACK_METHODS } from "./store/held-back.js";
import { LOG_METHODS } from "./store/log.js";
import { MODULES_METHODS } from "./store/modules.js";
export { PastError, LINK_WRITERS, LINK_STATE, linkWriteKey, FAR_BATCH, FAR_KEPT, isFarBatch, PREVIEW_BATCH, MODULES_AUTHOR, violationKey, shapedRules, problemsMoved, ReceiveError, UnknownMutationError } from "./store/common.js";

/** How many judgments one change judges again past the rules over what it wrote, unless a store is told otherwise (`StoreOptions.fanOut`). */
export const DEFAULT_FAN_OUT = 1_000;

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
   * THE FAN-OUT LIMIT (docs/larger-apps.md, D13): how many judgments one
   * change judges again beyond the rules over the records it wrote — those
   * whose rule read one of them. Past it, the rest are marked stale and
   * judged by `sweep` (`checking` says how many). 1,000 when unsaid; a
   * host's tier may set it (`AppLimitsTier.fanOut`).
   */
  readonly fanOut?: number;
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
   * Who may run what. Absent, the app's members may run everything, and
   * people who came by its link only read.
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
   * THE APP'S WORKFLOWS AS DECLARED (`declaredWorkflows`): who set each, so a
   * change a workflow suggested that people's votes make (`autoAcceptAt`) is
   * made only as that workflow, set as it is now, may make it. A store not
   * handed them leaves such a change that links another app waiting for a
   * person to accept.
   */
  readonly workflows?: AppWorkflows;
  /**
   * WHO A SEAT IS NOW, IN THE HOST: the seat as the host knows it now,
   * with the roles it holds now, or undefined for one that may no longer
   * act. Asked of a person, never of an agent (for an agent, of the person
   * it acts for). A seat the host keeps no members for is answered as it
   * is. Read when people's votes make a suggestion (`autoAcceptAt`).
   */
  readonly seatNow?: (seat: Principal) => Principal | undefined;
  /**
   * WHAT THE HOST SAYS OF VOTES (Roadmap f-votes-shared-seat): a vote on a
   * suggestion from a shared or signed-out seat (`Principal.shared`, a
   * `visitor`) is refused, "Sign in to vote on this suggestion", unless
   * `advisory: "visitors"` keeps it as advisory — under the seat's
   * `visitorKey`, counted apart, never toward `autoAcceptAt`.
   */
  readonly votes?: VotesOptions;
  /**
   * THE HOST'S OWN KEY FOR THIS APP, kept with it across restarts and served
   * to nobody: what the author of a change is named apart by to a seat told
   * no account (a waiting suggestion's, a vote's), so the same author keeps
   * the same name after the host opens the app again. Unsaid, the store
   * names authors apart by a key of its own, drawn as it opens.
   */
  readonly authorsApartKey?: string;
  /**
   * THE SEATS THE HOST KNOWS ARE ITS MEMBERS, as `seatOf` answers them:
   * each is said apart where a text quotes it to a seat kept apart from the
   * others, as a seat the log names is, before it has made any change this
   * store holds. Read as the store opens; a host says the list again as
   * members join (`Store.knowSeats`, `PortStore.knowSeats`), or a member it
   * adds later is known once they act, are bound to a record, or the store
   * opens again. The list keeps former members too: one dropped from it who
   * never acted is not said apart after the store opens again. Unsaid, the
   * store knows a seat by its changes, its checkpoints and the records
   * bound to it.
   */
  readonly knownSeats?: readonly string[];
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
/** What `LINK_STATE` holds: the links a rehearsal gathers, or the host's answers a change applies with. */
export interface LinkState {
  readonly gathered?: LinkWrite[];
  readonly answered?: LinkAnswers;
}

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
  /** A record a connection keeps as Busy from this change on (`Operation.keptBusy`): recorded on each op, set by the connection's own landing alone. */
  readonly keptBusy?: KeptBusy;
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
  /**
   * THE INSTANT THE CHANGE IS MADE AT, in milliseconds since the epoch: what
   * its acts' `$today`, `$now` and `now()` and the values of a kind that
   * follows what it changed read, so a workflow's run stamps the moment it
   * runs at, and an act's own condition reads that day as its `$today`
   * does. Unsaid, the clock as the change begins, read once. The app's
   * rules (its invariants) are still judged on the store's own day, and
   * each op is stamped by the store's clock (`StoreOptions.now`), as when
   * it was kept. Ignored inside a change that holds an instant
   * already (one a listener makes as it hears another). Honored in the
   * process that holds the store; a page's change sent to a server is made
   * at the server's clock.
   */
  readonly at?: number;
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
  /**
   * Judgments the change reached past the fan-out limit and not judged
   * yet (D13): `violationsAfter` says what they said before it, and this
   * says so. Absent when every judgment it reached was made.
   */
  readonly checking?: Checking;
}

/** What is still being checked after a change (`Store.checking`): how many judgments, and a sentence for a person. */
export interface Checking {
  readonly judgments: number;
  readonly said: string;
}

/** The judgment a store keeps over its own graph (`KeptJudgment`), with what it was made under. @internal */
export interface KeptRules<S extends AnySchema> {
  readonly state: string;
  readonly said: unknown;
  readonly invariants: readonly InvariantDefinition<S>[];
  readonly judgment: KeptJudgment<S>;
  readonly watch: { take(): GraphWrites; stop(): void };
  /** What the rules say, as `violations` answers it, kept while no judgment moves. */
  answer(): readonly Violation[];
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

export class Store<S extends AnySchema> {
  readonly schema: S;
  readonly graph: Graph<S>;
  readonly log: OperationLog;
  /** @internal */ readonly mutations = new Map<string, AnyMutationDefinition<S>>();
  /** The store's own "Keep this link" (FR-172), when the app declared none by that name. */
  /** @internal */ keeper: AnyMutationDefinition<S> | undefined;
  /** "Type text", when the store answers to its own (Roadmap f-collab-text). */
  /** @internal */ typer: AnyMutationDefinition<S> | undefined;
  /** "Vote on a suggestion" (Roadmap f-suggestion-votes), when the app declared no act by that name. */
  /** @internal */ voter: AnyMutationDefinition<S> | undefined;
  /** "Propose changes" (Roadmap f-proposals-for-review), when the app declared no act by that name. */
  /** @internal */ proposer: AnyMutationDefinition<S> | undefined;
  /** "Bind a person" and "Move a person" (Roadmap f-invite-binds-existing-person, f-rebind-after-acting), by name: answered where a kind is the people, offered by no list. */
  /** @internal */ readonly binders = new Map<string, AnyMutationDefinition<S>>();
  /** Whether an act is one `@graview/core/binding` made: judged by it, and offered by no list. */
  /** @internal */ isBinder(mutation: AnyMutationDefinition<S> | undefined): boolean {
    return mutation !== undefined && this.binders.get(mutation.name) === mutation;
  }
  /** @internal */ readonly invariants: readonly InvariantDefinition<S>[];
  /** @internal */ readonly invariantOptions: EvaluateOptions<S>;
  readonly policy: Policy | undefined;
  /** When edits reach readers (`StoreOptions.publishing`). */
  readonly publishing: Publishing | undefined;
  /** What the declaration says of suggestions as a whole (`StoreOptions.tidying`). */
  readonly tidying: AppTidying | undefined;
  /** @internal The app's workflows as declared (`StoreOptions.workflows`). */
  readonly workflows: AppWorkflows | undefined;
  /** Who a seat is now, in the host (`StoreOptions.seatNow`). */
  readonly seatNow: ((seat: Principal) => Principal | undefined) | undefined;
  /** @internal The seats the host said are its members (`StoreOptions.knownSeats`, `knowSeats`). */
  knownSeats: readonly string[] | undefined;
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
  /** @internal */ readonly may = new Map<string, ReadonlySet<string>>();
  /** @internal */ readonly by: Author | Principal;
  /** @internal */ readonly declaredModules: ModuleMap | undefined;
  /** @internal */ readonly startingModules: readonly string[] | undefined;
  /** Whether chat is on: unless the host opened the store with `chat: false` (`chatOn`). */
  readonly chat: boolean;
  /** The talk its host supplied (`StoreOptions.talk`), said in full; undefined where it supplied none. */
  readonly talk: TalkOptions | undefined;
  /** The projection, and the log it was read from: its length and its last op. */
  /* Where the log was last found, folded to its head, to be the graph held (`folded`), and the checkpoints made from that fold. */
  /** @internal */ foldedHead: { readonly length: number; readonly last: Operation | undefined; readonly revision: number; readonly epochs: readonly Epoch[]; readonly bases: Map<unknown, number> } | undefined;
  /** @internal */ projected: { readonly projection: ModuleProjection; readonly length: number; readonly last: string | undefined; readonly said: readonly string[] | undefined } | undefined;
  /** @internal */ readonly nextId: () => string;
  /** @internal */ readonly now: () => string;
  /** Which stored pictures a seat may attach, as the host said (`StoreOptions.mayAttach`). */
  /** @internal */ readonly mayAttach: StoreOptions<S>["mayAttach"];
  /** @internal */ readonly seatMarks: StoreOptions<S>["seatMarks"];
  /** @internal */ readonly markSecret = storeTag() + storeTag() + storeTag();
  /** Whether this store has said, once, that it marks with a secret of its own (in development only). */
  /** @internal */ toldOfOwnSecret = false;
  /** Which far records an act may link, as the host said (`StoreOptions.refusesLinkTo`). */
  /** @internal */ readonly refusesLinkTo: StoreOptions<S>["refusesLinkTo"];
  /** Whether a record this store does not hold holds a `unique` value an act asks for: a storage port's, over an act's working set (`unique.ts`). */
  /** @internal */ uniqueBeyond: UniqueReader["beyond"];
  /** The records a record links to through a relation, read where a store keeps them, for a holder of a value held within it: a storage port's links, for a record whose links an act's working set did not load; undefined where the working set holds them. */
  /** @internal */ uniqueScopesOf: ((id: string, relation: string) => readonly string[] | undefined) | undefined;
  /** What the app holds under an id a mint starts from, past the records this store holds: a storage port's, over an act's working set (`TakenIds`). */
  /** @internal */ takenBeyond: ((own: string, limited: boolean) => TakenIds) | undefined;
  /** Whether a link to the host's records is the server's to judge (`StoreOptions.hostLinksJudgedByServer`): a page's store, which no server may serve others from or hand the host (`refuseHostLinksJudgedElsewhere`). */
  readonly hostLinksJudgedByServer: boolean;
  /** Whether any kind links the host's records: one that has none never looks. */
  /** @internal */ readonly linksHost: boolean;
  /** While `askLinks` gathers the links a change writes, or a change applies with `ApplyOptions.links`: those links, or the host's answers (`@graview/core/linked`). */
  [LINK_STATE]?: LinkState;
  /** @internal */ readonly validate: boolean;
  /** @internal */ readonly mintBatch: (kind: "batch" | "undo") => string;
  /**
   * THE TAG THIS STORE MINTS ITS OWN BATCHES UNDER — `batch:<tag>:<n>` —
   * when it mints them its default way; undefined when `batchIds` says
   * otherwise. A server that takes batch ids from clients refuses this tag
   * from one, so nothing the store lands later joins a client's batch. Drawn
   * again once its count is as high as a batch may say (`MOST_OWN_BATCH`).
   */
  batchTag: string | undefined;
  /** @internal */ counter = 0;
  /** The default op id generator's count. */
  /** @internal */ opCount = 0;
  /** The tag its op ids are minted under once their count was as high as it goes (`op<tag>-<n>`, `MOST_OWN_OP`); undefined before, `op<n>`. */
  /** @internal */ opTag: string | undefined;
  /** Above zero while a rebase applies its pending calls again: they are told as one change at the end. */
  /** @internal */ quiet = 0;
  /** True of a rehearsal (`previewAll`): what it does is told to nobody. */
  /** @internal */ rehearsing = false;
  /** True of a rehearsal for a suggestion: the actor is held to what a person said, not to the declaration's `tidying`, since a person decides it. */
  /** @internal */ suggesting = false;
  /** True of a rehearsal for a proposal (Roadmap f-proposals-for-review): an act its author may propose is let through, as it will be for whoever accepts it. */
  /** @internal */ proposing = false;
  /**
   * The day a host last ticked this store to (FR-176), and the day the clock
   * read when it did: what its rules are judged on, where nothing pins one,
   * until the clock's day moves past the one it was ticked on — a timer
   * that slept through midnight never leaves the store on yesterday.
   */
  /** @internal */ ticked: { readonly day: string; readonly on: string } | undefined;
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
    // `appTimeZone` as the store holds it is already the app's, none where the host said null.
    return dayZoneOf({ timeZone: this.timeZone, appTimeZone: this.appTimeZone ?? null });
  }
  /** Where this store stands in the past, when it is one (`pastOf`): read, never changed. */
  readonly past: PastPoint | undefined;
  /** Whether no act is taken here at all (`StoreOptions.readOnly`). */
  readonly readOnly: boolean;
  /** How often `pastOf` keeps a point to fold from, in ops (`StoreOptions.pastEvery`). */
  readonly pastEvery: number;
  /** What `version` reads: each time this store told its subscribers something, or would have. */
  /** @internal */ told = 0;
  /**
   * THE SIGHT CLOCK (Graview HQ feature:f-sights-say-a-control-plane): the
   * instant every sight that reads the clock is judged at, and how many
   * times it has moved past an instant an answer flipped at. It moves only
   * there — between two flips no answer differs — so every reading keyed
   * by `version` stays whole until one does (`sightClock`).
   */
  /** @internal */ sightAt: number;
  /** @internal */ sightEpoch = 0;
  /** @internal */ readonly wall: () => number;
  /** The next instant an answer flips at, as of the graph revision and the clock it was worked out for. */
  /** @internal */ flipAt: { readonly revision: number; readonly at: number; readonly next: number | undefined } | undefined;
  /** Whether the policy holds a sight that reads the clock, kept for the policy it was asked of. */
  /** @internal */ clocked: { readonly policy: Policy | undefined; readonly reads: boolean } | undefined;
  /** Whether a move of the sight clock found on a read is still to be told to the subscribers. */
  /** @internal */ sightToTell = false;
  /** @internal */ readonly listeners = new Set<(diff: GraphDiff<NodeOfSchema<S>>, ops: readonly Operation[], touched?: GraphTouched<NodeOfSchema<S>>) => void>();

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
    this.schema = frozenDeclaration(options.schema);
    this.invariants = frozenDeclaration(options.invariants ?? []);
    this.invariantOptions = options.invariantOptions ?? {};
    this.timeZone = options.timeZone;
    this.appTimeZone = appZoneOf(options);
    // A store that knows its app's zone begins on the day there, so the first turn of the day says what it moved.
    if (this.dayTimeZone) this.ticked = { day: isoToday(this.dayTimeZone), on: isoToday(this.dayTimeZone) };
    // Who sees a place sees its point, and no one else (`place-points.ts`, taught to the store by field sight).
    this.policy = FIELD_SIGHT.points?.(options.policy, options.schema) ?? options.policy;
    this.publishing = options.publishing;
    this.tidying = options.tidying;
    this.workflows = options.workflows;
    this.seatNow = options.seatNow;
    this.knownSeats = options.knownSeats;
    this.votes = options.votes;
    if (options.authorsApartKey !== undefined) keepAuthorsApartKey(this, options.authorsApartKey);
    this.by = options.principal ?? UNSEATED;
    this.intelligence = options.intelligence ?? [];
    for (const provider of options.intelligence ?? []) {
      if (provider.may) this.may.set(provider.name, new Set(provider.may));
    }
    this.declaredModules = options.modules;
    this.startingModules = options.enabledModules;
    this.chat = options.chat !== false;
    this.nextId =
      options.ids ??
      (() => {
        // As high as an id it counts goes: on from one under a tag of its own, which no id the log holds is under.
        if (this.opCount >= MOST_OWN_OP) [this.opTag, this.opCount] = [storeTag(), 0];
        return this.opTag === undefined ? `op${++this.opCount}` : `op${this.opTag}-${++this.opCount}`;
      });
    this.now = options.now ?? (() => new Date().toISOString());
    this.wall = options.sightClock ?? Date.now;
    // As `wallClock` reads it: a clock that says no finite instant reads the machine's.
    this.sightAt = this.wallClock();
    this.mayAttach = options.mayAttach;
    this.seatMarks = options.seatMarks;
    this.refusesLinkTo = options.refusesLinkTo;
    this.hostLinksJudgedByServer = options.hostLinksJudgedByServer === true;
    if (this.hostLinksJudgedByServer && options.refusesLinkTo) throw new TypeError("hostLinksJudgedByServer is a page's own store's, never one that judges links (refusesLinkTo).");
    this.linksHost = (this.schema.definitions as readonly unknown[]).some((definition) => [...linkedRelations(definition as never).values()].some(isHostRelation));
    this.validate = options.validate ?? true;
    this.fanOut = options.fanOut ?? DEFAULT_FAN_OUT;
    this.batchTag = options.batchIds ? undefined : storeTag();
    this.mintBatch =
      options.batchIds ??
      ((kind) => {
        // As high as a batch may say: on from one under a tag drawn again, so the next is still one a server takes.
        if (this.counter >= MOST_OWN_BATCH) [this.batchTag, this.counter] = [storeTag(), 0];
        return `${kind}:${this.batchTag}:${++this.counter}`;
      });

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

    for (const mutation of this.mutations.values()) frozenDeclaration(mutation);

    const horizon = given("horizon", options.horizon);
    const validate = { validate: this.validate };
    if (options.log) {
      // Hydrate: the history as recorded, and the graph as stored — or, with none stored, folded from the history.
      this.log = OperationLog.from(options.log, options.epochs, horizon);
      const last = this.log.lastEpoch();
      this.graph = options.snapshot
        ? Graph.from(options.schema, options.snapshot, validate)
        : this.log.fold(options.schema, { ...validate, ...(last ? { from: last } : {}) });
      // A graph stored before records kept when they were touched says so from the ops its log still holds, and no more (`touched.ts`); one a host folded from primitives alone says what its log's touches say.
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
  /** @internal */ stillNow(): void {
    if (this.past) throw new PastError(this.past);
  }

  /** Refuses any change to a read-only store (`StoreOptions.readOnly`), as `permits` refuses its calls. */
  /** @internal */ writable(name: string): void {
    this.stillNow();
    if (this.readOnly) throw new PermissionDeniedError(readOnlyRefusal(name));
  }

  /** Winds the default op and batch counters past every id the log holds, and past the horizon (FR-23). */
  /** @internal */ countPastTheLog(): void {
    this.countPast(this.log.all());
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
  /** @internal */ get publisher(): AnyMutationDefinition<S> | undefined {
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
   * The act a logged op names, as this store holds it, or undefined: never
   * refused for chat or a module being off, so what is already in the log
   * is judged by the act it was (Graview HQ feature:f-message-acts-judged-by-the-act).
   */
  declaredAct(name: string): AnyMutationDefinition<S> | undefined {
    return this.mutations.get(name) ?? (name === PUBLISH ? this.publisher : undefined);
  }

  /** Off by module, a derived act of a kind the workspace has off, or an act of the framework's rooms where the host turned chat off. */
  /** @internal */ mutationDisabled(mutation: AnyMutationDefinition<S>): boolean {
    if (this.modules.disabledMutations.has(mutation.name)) return true;
    if (!this.chat && isRoomAct(mutation)) return true;
    return mutation.derived !== undefined && this.modules.disabledKinds.has(mutation.derived.kind);
  }

  allMutations(): AnyMutationDefinition<S>[] {
    // What keeps a conversation with the AI is run by the page's AI desk, never offered as an act of the app's (feature:f-conversations-in-the-graph).
    return [...this.mutations.values(), ...(this.publisher ? [this.publisher] : [])].filter((mutation) => mutation !== this.keeper && mutation !== this.typer && mutation !== this.voter && mutation !== this.proposer && !this.isBinder(mutation) && !isAiRoomAct(mutation.name) && !this.mutationDisabled(mutation));
  }

  /** What a change broke and mended, by this store's rules (`problemsMoved`). */
  /** @internal */ moved(before: readonly Violation[], after: readonly Violation[]) {
    return problemsMoved(this.allInvariants(), before, after);
  }

  allInvariants(): readonly InvariantDefinition<S>[] {
    return this.invariants.filter((invariant) => this.invariantEnabled(invariant));
  }

  /** A refusal told to the watch — unless the store is rehearsing — and thrown. */
  /** @internal */ refuse(refusal: Refusal, by: string | undefined, told = !this.rehearsing): never {
    if (told) tellTheWatchOfARefusal(refusal, by);
    throw new PermissionDeniedError(refusal);
  }

  /** How the policy's refusals name an act and a kind: by title and noun, never by id. */
  /** @internal */ get words(): PolicyWords {
    return {
      act: (name) => this.mutations.get(name)?.title,
      noun: (kind) => nounOf(this.schema.tryDefinition(kind), kind),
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

  /**
   * THE SEATS THE HOST KNOWS ARE ITS MEMBERS, said again
   * (`StoreOptions.knownSeats`): each is said apart where a text quotes it
   * to a seat kept apart from the others, from the next read on, before it
   * has made any change. A host calls it as members join, with the whole
   * list; a seat left off it is still said apart once the log names it. A
   * host keeps a former member on the list: one left off, who never acted,
   * is told to a visitor again after a restart. A store served through its
   * port takes the same (`PortStore.knowSeats`).
   */
  knowSeats(seats: readonly string[]): void {
    if (sameSeats(this.knownSeats, seats)) return;
    this.knownSeats = [...seats];
    forgetServedTo(this);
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
    return this.judgedBehind(principal)?.sees(principal, id) ?? this.seesHere(principal, id);
  }

  /** @internal */ seesHere(principal: Principal, id: string): boolean {
    return this.graph.has(id) && seesId(this, principal)(id);
  }

  /*
   * A READER OF AN APP THAT PUBLISHES, SERVED BEHIND THE HEAD (Roadmap
   * f-publishing-lifecycle): what it asks of an act, and does, is answered
   * by its own view (`seenBy`) — judged over the app as it was published,
   * done at the head, and told as it was published. Resolved once, where a
   * call names its seat (else the store's own, `principal`), by every act
   * and every question about one; never for the store's host (no
   * principal), a rehearsal, a past, a page's own store, or a change its
   * view has already answered.
   */
  /** @internal */ judgedBehind(seat: unknown, options?: object): Store<S> | undefined {
    if (seat === undefined || seat === null || typeof seat !== "object" || seat === UNSEATED || !this.publishing || !PUBLISHING.judging) return undefined;
    if (this.rehearsing || this.past !== undefined || FIELD_SIGHT.served.has(this) || servedStore(this)) return undefined;
    if (options !== undefined && PUBLISHING.atHead !== undefined && Object.hasOwn(options, PUBLISHING.atHead)) return undefined;
    if (!readsPublished(this.publishing, seat as Principal)) return undefined;
    return PUBLISHING.judging(this, seat as Principal) as Store<S> | undefined;
  }

  /**
   * WHO `$me` IS FOR THIS SEAT HERE: the record it was bound to
   * (`bindPerson`), where it was; else its account's id, or its profile's
   * person (`meOf`). What a host or a view says "you" with.
   */
  personOf(principal: Principal): string | undefined {
    return this.judgedBehind(principal)?.personOf(principal) ?? this.personOfHere(principal);
  }

  /** @internal */ personOfHere(principal: Principal): string | undefined {
    return meOf(this.seated(principal));
  }

  /** The seat as this store judges it now: its bound person read from the graph (`seatedIn`). */
  /** @internal */ seated<A extends Author>(principal: A): A {
    return seatedIn(this.graph, principal);
  }

  /** @internal */ labels: LabelIndex<S> | undefined;

  /** What `kindsKeptFrom` keeps: the store's state it was worked out at, and each seat's answer there, never handed out. */
  /** @internal */ keptKinds: { readonly state: string; readonly seats: Map<string, ReadonlySet<string>> } | undefined;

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
    return this.pinned() ?? this.heldRulesDay?.today ?? (this.ticked && this.ticked.on === isoToday(zone) ? this.ticked.day : undefined) ?? (zone ? isoToday(zone) : undefined);
  }

  /** The day `invariantOptions` pins, if it pins one: a tick does not move it. */
  /** @internal */ pinned(): string | undefined {
    const context = this.invariantOptions.context as { readonly today?: unknown } | undefined;
    const pinned = this.invariantOptions.today ?? context?.today;
    return typeof pinned === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pinned) ? pinned : undefined;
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
  /** The judgment kept over its own graph, record by record (`keptRules`). */
  /** @internal */ kept: KeptRules<S> | undefined;
  /** How many judgments one change judges again beyond the rules over what it wrote, before the rest are marked stale (`checking`). */
  /** @internal */ fanOut: number;

  /** What `violations` keeps over each graph it keeps an answer over (its own, and each a seat is served), never handed out: the state it was judged at, how a judgment was said, the rules in force, the answer, and the graph's revision it holds at. */
  /** @internal */ readonly judgedKept = new WeakMap<Graph<S>, readonly [string, unknown, readonly InvariantDefinition<S>[], readonly Violation[], number]>();
  /** Whether its rules read the time of day (`readsTheTimeOfDay`), worked out once. */
  /** @internal */ timeOfDay: boolean | undefined;
  /** The day its rules are judged on, held while an act runs on a port's working set (`holdRulesDay`): one act is judged on one day, whatever the clock does meanwhile. `today` is the store's own day then, where it has one. */
  /** @internal */ heldRulesDay: HeldDay | undefined;

  /*
   * A REPAIR SAYS WHAT IT STILL ASKS FOR (the twelfth walk). A rule written
   * in code names an act and the arguments it knows, and need not list the
   * rest: what the act's input requires and the repair does not give is
   * `missing`, so no surface offers it as one press and meets the act's own
   * refusal on it. What a rule did say is kept.
   */
  /** @internal */ readonly required = new Map<string, readonly string[]>();

  /** The copy `withPersonMade` keeps, and the store's version and person it was made for. */
  /** @internal */ personMade: { readonly key: string; readonly twin: Store<S> } | undefined;

  /** What an agent was declared able to do, and the modules turned off. */
  /** @internal */ declaredTo(call: MutationCall, as: Author | Principal): void {
    const refusal = this.refusesAgent(call, as) ?? this.namesTurnedOff(call, as as Principal);
    if (refusal) this.refuse(refusal, as.id);
    // And each link an act makes with the record it makes, as its connect act (Graview HQ feature:f-add-acts-take-links), policy or none.
    const definition = this.mutations.get(call.name);
    if (definition?.linksMade)
      for (const [relation, act, to] of linksGiven(definition, call.args)) {
        const connect = this.mutations.get(act);
        if (!connect || this.mutationDisabled(connect)) this.refuse({ mutation: call.name, wouldNeed: [], message: `“${definition.title ?? call.name}” cannot link its ${relation}: no act links it here.` }, as.id);
        this.declaredTo({ name: act, args: { to } }, as);
      }
  }

  /**
   * The store a seat's call is judged on: this one, or — for a seat whose
   * profile's person is not made yet — the one copy with that person made
   * that `wouldDo` keeps while this store stands. What `mayRun` reads a
   * seat's sight and records from, as `apply` would after making the person.
   */
  judgedAs(author: Author | Principal): Store<S> {
    const behind = this.judgedBehind(author);
    if (behind) return behind.judgedAs(author);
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
  /** @internal */ readsClock(): boolean {
    let clocked = this.clocked;
    if (!clocked || clocked.policy !== this.policy) this.clocked = clocked = { policy: this.policy, reads: readsSightClock(this.policy) };
    return clocked.reads;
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

  /** @internal */ tellSightMoved(): void {
    if (this.rehearsing || this.quiet > 0) return;
    for (const listener of this.listeners) listener(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, []);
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
    const behind = this.judgedBehind(options.author ?? this.by, options);
    if (behind) return behind.previewAll(calls, options);
    const { context, ...applying } = options;
    const result = this.rehearsal().applying(calls, applying, context);
    return { ...result, kept: false };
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
  /** @internal */ servedLacking(): { readonly mayLack?: (kind: string, field: string) => boolean } {
    if (!FIELD_SIGHT.served.has(this)) return {};
    const sees = this.policy?.sees;
    return { mayLack: (kind, field) => mayKeepField(sees, kind, field) };
  }

  batches(): Batch[] {
    return this.log.batches();
  }

  /** Whether a batch can come out on its own, and what blocks it if not. */
  canUndo(batchIds: string | readonly string[]): UndoCheck {
    return checkUndo(this.log, typeof batchIds === "string" ? [batchIds] : batchIds, this.undoChecking());
  }

  /** @internal What an undo check is told of the declaration: which fields are typed together, where `@graview/core/typing` is loaded to say. */
  undoChecking(): UndoCheckOptions {
    const collaborative = TYPING.collaborative;
    if (!collaborative) return {};
    return { typedTogether: (id, field) => collaborative(this.schema, this.graph.getNode(id)?.kind, field) };
  }

  /**
   * Undo APPENDS inverse ops rather than rewinding a pointer. History is
   * never destroyed, redo is simply the undo of an undo, and dropping an
   * agent's turn while keeping your own edits is a dependency check rather
   * than a stack pop.
   */
  /** What the host says of stops this page's log does not hold (`ServedStops`). Never kept: a checkpoint keeps its own. */
  stopsServed?: ServedStops;

  /** The change an undo of an undo puts back: the op at the root of its chain, or the last undo the log still holds of it, which `checkUndo` refuses to take back (`behindTheHorizon`). */
  /** @internal */ rootOf(op: Operation): Operation {
    return rootOfChain(op, (id) => this.log.get(id));
  }

  /**
   * WHY AN ACT DONE AS `$me` IS NOT THIS SEAT'S: its profile has no person
   * and can have none. Refused in the words the act would refuse in, and not
   * offered: an act offered and then refused is what nobody should meet.
   */
  /** @internal */ noOneToBe(mutation: AnyMutationDefinition<S>, principal: Principal): Refusal | undefined {
    if (!mutation.doneAsMe || !this.hasNoRecord(principal)) return undefined;
    if (isSharedSeat(principal)) return { mutation: mutation.name, wouldNeed: [], message: signInToDo(mutation.title ?? mutation.name) };
    return { mutation: mutation.name, wouldNeed: [], message: `"${mutation.title ?? mutation.name}" is done as you, and you have no record here` };
  }

  /** Whether the policy grants this principal every act, on every record: what taking back a change no act made asks of anybody but its author. */
  /** @internal */ grantsEveryAct(principal: Principal): boolean {
    // Never the seat every signed-out visitor shares: what one visitor did is not another's to take back.
    if (isSharedSeat(principal)) return false;
    const acting = actingAs(principal);
    return (this.policy?.grants ?? []).some((grant) => grantReaches(grant, acting) && grantsEverything(grant));
  }

  /** An author named as Activity names one, for a sentence that refuses them. */
  /** @internal */ authorName(author: Author | Principal): string {
    return nameOfAuthor(author, { graph: this.graph as never, schema: this.schema });
  }

  // What this app's acts mean, for a decline matched by meaning rather than spelling (`meaningKey`).
  /** @internal */ actMeanings(): ActMeanings {
    return { act: (name) => this.mutations.get(this.spelled(name)) as never, has: (id) => this.graph.has(id) };
  }

  /**
   * A change a person declined is not made or suggested again: refused, in a sentence. Judged by `@graview/core/tidying`
   * (`DECLINES`), which every host that runs the actor loads — `dream`, `suggest`, a workflow, `@graview/ship`'s server.
   * A page that never loads it (where the actor does not run) judges no declines.
   */
  /** A suggestion is refused when all of it is stopped, since a person is still asked about the rest; a change it would make, when any of it is. */
  /** @internal */ refuseStopped(calls: readonly MutationCall[], author: Author | Principal, asking: boolean, meanings: ActMeanings = this.actMeanings()): void {
    const ask = (some: readonly MutationCall[]) => DECLINES.stopped?.(this.log.all(), some, meanings, this.log.horizonEpoch()?.declines);
    const stopped = asking ? ask(calls) : calls.map((call) => ask([call])).find(Boolean);
    if (stopped) this.refuse({ mutation: calls[0]!.name, message: `${this.authorName(author)} may not suggest this kind of thing: a person said not to on ${stopped.at.slice(0, 10)}.`, wouldNeed: [] }, author.id);
  }

  /** @internal */ refuseDeclined(calls: readonly MutationCall[], author: Author | Principal, meanings: ActMeanings = this.actMeanings()): void {
    const declined = DECLINES.declined?.(this.log.all(), calls, meanings, this.log.horizonEpoch()?.declines);
    if (declined) this.refuse({ mutation: calls[0]!.name, message: `${this.authorName(author)} may not make this again: a person declined it on ${declined.at.slice(0, 10)}.`, wouldNeed: [] }, author.id);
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
   *
   * `touched` (Graview HQ feature:f-live-write-costs-what-it-touches): what
   * the change did to the graph row by row, as an adapter saves it
   * (`PersistenceAdapter.saveTouched`) — every record it wrote or stamped,
   * every record and link made or taken out. Absent where the store cannot
   * say (the whole graph adopted, a host's own `notify`, the day turning).
   */
  subscribe(
    listener: (diff: GraphDiff<NodeOfSchema<S>>, ops: readonly Operation[], touched?: GraphTouched<NodeOfSchema<S>>) => void,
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
  notify(diff: GraphDiff<NodeOfSchema<S>>, ops: readonly Operation[], touched?: GraphTouched<NodeOfSchema<S>>): void {
    this.told += 1;
    // A copy kept for a profile's person not made yet is the store as it was: let it go.
    this.personMade = undefined;
    if (this.quiet > 0) return;
    if (ops.length === 0 && isEmptyDiff(diff as GraphDiff<never>)) return;
    LIMITS.told?.(this, diff as GraphDiff);
    for (const listener of this.listeners) listener(diff, ops, touched);
  }

  snapshot(): GraphSnapshot<NodeOfSchema<S>> {
    return this.graph.snapshot();
  }

  /*
   * LONG TEXT THAT ARRIVES AFTER THE FIRST DRAW (Graview HQ
   * feature:f-page-keeps-its-copy, `deferred.ts`).
   */
  /** @internal */ readonly heldBack = new HeldBackText();
  /** The seq of the server's op whose primitives are going on now (`receive`, `rebase`). */
  /** @internal */ landingSeq: number | undefined;
  /** @internal */ readonly readNode = (id: string): object | undefined => this.graph.getNode(id);
  /**
   * A rule written in the rule language says itself when it read text not
   * here yet, and is pending exactly then (`onHeld`, the evaluator). One
   * written as a function says nothing of what it read: it is pending
   * while any record it names has text not here yet.
   */
  /** @internal */ pendingOnText(violation: Violation, invariants: readonly InvariantDefinition<S>[]): boolean {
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

  /** Refuses to compact a store whose graph is not what its log folds to, in `verify()`'s words. */
  /** @internal */ mustVerify(): void {
    const verified = this.verify();
    if (!verified.ok) throw new GraphError(`Cannot compact a store that does not verify: ${verified.reason}`);
  }

  /** Whether the log still folds to the graph held as it did when last found to (`folded`): nothing written, appended or cut since, and its epochs the same, but for a horizon put at a checkpoint made from that fold. */
  /** @internal */ headStillFolds(): boolean {
    const was = this.foldedHead;
    if (!was || was.length !== this.log.length || was.last !== this.log.opsFrom(this.log.length - 1).at(-1) || was.revision !== this.graph.revision) return false;
    return this.log.epochs().every((epoch) => was.epochs.includes(epoch) || (epoch.horizon === true && was.bases.get(epoch.base) === epoch.seq));
  }

  /**
   * MOVES THE UNDO HORIZON TO `checkpoint` (FR-23): the ops and epochs
   * before it leave the log, which begins at its seq from now on, and are
   * returned for an adapter to archive. The graph is unchanged and still
   * verifies; undo of anything behind the horizon is refused, naming it.
   * Ship's `opened.compact()` archives first and calls this after.
   *
   * It says too which records the checkpoint holds otherwise than the one
   * the log began at before (`changed`, as `changedBy` says it), so a host
   * keeping a checkpoint as a row a record rewrites only those.
   */
  compact(checkpoint: Epoch): Compacted {
    this.stillNow();
    const changed = this.changedBy(checkpoint);
    return { ...this.log.compact(checkpoint), changed };
  }

  /**
   * WHICH RECORDS `checkpoint` HOLDS OTHERWISE THAN THE CHECKPOINT THE LOG
   * BEGINS AT NOW (Graview HQ feature:f-core-checkpoint-says-what-changed):
   * asked between `checkpoint()` and `compact`, so a host that archives
   * first writes only the rows that changed. Every record it holds, before
   * a first checkpoint. Links count by record (`CheckpointChanges`).
   */
  changedBy(checkpoint: Epoch): CheckpointChanges {
    return checkpointChanges(this.log.horizonEpoch()?.base, checkpoint.base);
  }
}

/*
 * THE STORE'S METHODS WRITTEN IN ITS MODULES (`./store/`), each by concern:
 * said here, so the class reads as one, and put on its prototype by
 * `methodsOn`, as a method written in the class body would be.
 */
export interface Store<S extends AnySchema> {
  /** @internal */ countPast(ops: readonly Operation[]): void;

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
  setEnabledModules(enabled: readonly string[] | undefined, options?: { readonly via?: Via; readonly batch?: string }): Operation | undefined;

  mutation(name: string): AnyMutationDefinition<S>;

  /** @internal */ spelled(name: string): string;

  /** @internal */ heldLineage(lineage: Lineage | undefined, author: Author, calls?: readonly MutationCall[]): Lineage | undefined;

  /** @internal */ ownBatch(batch: string | undefined, far?: string): string | undefined;

  /** @internal */ answersSuggestion(id: string, items: readonly number[] | undefined, calls: readonly MutationCall[], author: Author): boolean;

  /** @internal */ spelledCall(call: MutationCall): MutationCall;

  /** @internal */ viaOf(mutation: AnyMutationDefinition<S> | undefined, call?: MutationCall, principal?: Principal): readonly string[] | undefined;

  /** @internal */ invariantEnabled(invariant: InvariantDefinition<S>): boolean;

  /** @internal */ writesBack(principal: Principal): ((source: { readonly id: string; readonly kind: string }, field: string, value: unknown) => boolean) | undefined;

  permits(call: MutationCall, principal?: Principal): ReturnType<typeof permits>;

  /** @internal */ permitsHere(call: MutationCall, principal: Principal): ReturnType<typeof permits>;

  /** @internal */ refusedOncePersonMade(call: MutationCall, principal: Principal): Refusal | undefined;

  /** @internal */ judged(call: MutationCall, principal: Principal, undoing?: boolean): ReturnType<typeof permits>;

  /**
   * WHETHER THIS PRINCIPAL MAY PROPOSE THIS CALL AND MAY NOT RUN IT (Roadmap
   * f-proposals-for-review): the policy refuses them the act and a grant's
   * `propose` names it, on the kind the call is on. What turns an act's
   * form's button into "Propose", and what a proposal's rehearsal lets
   * through.
   */
  mayPropose(call: MutationCall, principal?: Principal): boolean;

  /** @internal */ mayProposeHere(call: MutationCall, principal: Principal): boolean;

  /** @internal */ proposal(call: MutationCall, batch: string, author: Principal, via: Via | undefined): Operation | undefined;

  /** @internal */ permitsProposal(call: MutationCall, principal: Principal): ReturnType<typeof permits>;

  /** @internal */ refusesLinked(mutation: AnyMutationDefinition<S>, subjectId: string, principal: Principal): ReturnType<typeof permits> | undefined;
  /** @internal */ refusesLinksMade(mutation: AnyMutationDefinition<S>, args: Readonly<Record<string, unknown>>, principal: Principal): ReturnType<typeof permits> | undefined;

  /** @internal */ repeatMakes(mutation: AnyMutationDefinition<S>, call: MutationCall, id: unknown, principal: Principal): boolean;

  /** @internal */ madeBy(mutation: AnyMutationDefinition<S>, call: MutationCall, id: unknown): string | undefined;

  /** @internal */ holdsAcross(principal: Principal, heldIn: HeldIn, subject: { readonly id: string; readonly kind: string }, mutation: AnyMutationDefinition<S>, call: MutationCall): boolean;

  /** @internal */ namedIn(call: MutationCall, subject?: boolean): string[];

  /** @internal */ refusesAgent(call: MutationCall, author: Author | Principal): Refusal | undefined;

  /** @internal */ namesTurnedOff(call: MutationCall, principal?: Principal): Refusal | undefined;

  /** @internal */ keepsToItsKinds(definition: AnyMutationDefinition<S>, call: MutationCall): void;

  /** @internal */ ofKinds(definition: AnyMutationDefinition<S>, id: unknown, kinds: readonly string[]): void;

  /**
   * The mark on the ids a seat mints where it may not see every record of a
   * kind (`StoreOptions.seatMarks`), by the seat's id (`ctx.me`), or by the
   * seat itself; nothing for nobody. A host hands a page its own seat's.
   */
  seatMarkOf(me: string | Principal | undefined): string | undefined;

  /** @internal */ sighted(author: Principal | undefined): NonNullable<Parameters<typeof compileMutation<S>>[3]>;
  /** @internal */ sightedAtHead(author: Principal | undefined, me: NonNullable<Parameters<typeof compileMutation<S>>[3]>, reader?: boolean): NonNullable<Parameters<typeof compileMutation<S>>[3]>;

  /** @internal */ keptOnServed(): (primitives: readonly Primitive[], definition: { readonly name: string }) => readonly string[];

  /** @internal */ asSplices(primitives: readonly Primitive[], base?: readonly FieldRevision[]): readonly Primitive[];
  /** @internal */ typedAsSplices(primitives: readonly Primitive[], base?: readonly FieldRevision[]): readonly Primitive[];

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
  missingFor(call: MutationCall, principal?: Principal): MissingRecordError | undefined;

  /** @internal */ missingForHere(call: MutationCall, principal: Principal): MissingRecordError | undefined;

  /**
   * Whether a principal may run ANY act of a module drawn only for those
   * who administer it. This is the one question the interface asks before
   * offering to show the installation's own districts; the answer comes
   * from the same policy that refuses the acts.
   */
  mayAdminister(module: string, principal?: Principal): boolean;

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
  resolveRef(arg: Pick<NodeRefArg, "name" | "kinds">, given: string, principal?: Principal): RefResolution;

  /** @internal */ resolveRefHere(arg: Pick<NodeRefArg, "name" | "kinds">, given: string, principal: Principal): RefResolution;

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
  kindsKeptFrom(principal?: Principal): ReadonlySet<string>;

  /** @internal */ kindsKeptNow(principal: Principal): ReadonlySet<string>;

  /** @internal */ offeredTo(principal: Principal): readonly AnyMutationDefinition<S>[];

  /** @internal */ subjectKindOf(call: MutationCall, principal?: Principal): string | undefined;

  /** @internal */ judging(context?: InvariantContext): EvaluateOptions<S>;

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
  tick(now?: Date | string | number): Tick;

  /** @internal */ stamped(op: Parameters<Graph<S>["touch"]>[0]): void;

  violations(context?: InvariantContext, over?: Graph<S>): Violation[];

  /** @internal */ asAnswered(all: readonly Violation[], invariants: readonly InvariantDefinition<S>[]): Violation[];

  /** @internal */ judgesWhereReached(): boolean;

  /** @internal */ keptRules(state: string, said: unknown, invariants: readonly InvariantDefinition<S>[]): KeptRules<S>;

  /** @internal */ rulesDay(invariants: readonly InvariantDefinition<S>[]): string;

  /** @internal */ holdRulesDay(day?: HeldDay, at?: number): HeldDay;

  /** @internal */ heldOver<T>(at: number | undefined, run: () => T): T;

  /** @internal */ keptFor(context?: InvariantContext): KeptRules<S> | undefined;

  /**
   * WHAT IS STILL BEING CHECKED (Graview HQ
   * feature:f-live-write-costs-what-it-touches; docs/larger-apps.md, D13):
   * a change judges the rules over the records it wrote, and the judgments
   * that read one of them up to the fan-out limit (`StoreOptions.fanOut`).
   * Past it, the rest are marked stale and judged by `sweep`, or when a
   * record is asked about (`sweep(n, ids)`); until then `violations`
   * answers what they said before the change. How many, in words; undefined
   * when nothing is left to check.
   */
  checking(): Checking | undefined;

  /** @internal */ checkingWith(more: number): Checking | undefined;

  /** @internal */ stillChecking(): { readonly checking?: Checking };

  /**
   * Up to `limit` (the fan-out limit) of the judgments still being checked
   * made now, only those about `ids` when given. Answers how many are left;
   * whoever listens hears it when what the rules say moved. A host runs it
   * after a change is saved (`openStore` does), or before it reads a record.
   */
  sweep(limit?: number, ids?: readonly string[]): number;

  /** @internal */ asking(violation: Violation): Violation;

  /** @internal */ requiredOf(name: string): readonly string[];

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
  wouldChange(call: MutationCall, author?: Principal): boolean;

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
  wouldDo(calls: readonly MutationCall[], author?: Author | Principal): readonly ("changes" | "nothing" | { readonly refused: unknown })[];

  /** @internal */ withPersonMade(author: Principal): Store<S>;

  /** @internal */ compiledEach(calls: readonly MutationCall[], author: Principal): readonly ("changes" | "nothing" | { readonly refused: unknown })[];

  /** @internal */ permittedTo(call: MutationCall, as: Author | Principal): void;

  /** @internal */ judgedCall(definition: AnyMutationDefinition<S>, call: MutationCall, as: Author | Principal, decided: boolean, hint?: string): ReturnType<typeof compileMutation>;

  /** @internal */ linkRefusal(primitives: readonly Primitive[], writer: Principal): string | undefined;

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
  wouldApply(call: MutationCall, author: Author | Principal, land: (graph: Graph<S>, primitives: readonly Primitive[]) => unknown, seen?: (made: readonly Primitive[]) => void): unknown;

  /**
   * THE NEXT INSTANT AFTER THE SIGHT CLOCK AT WHICH A SIGHT THAT READS THE
   * CLOCK FLIPS ITS ANSWER FOR A RECORD THIS STORE HOLDS (Graview HQ
   * feature:f-sights-say-a-control-plane), or undefined when none ever
   * will: a grant running out, a shift coming into the week. What a host
   * sets its timer by (`@graview/ship`'s `openStore` does), so an open page
   * loses a record the moment its sight ends, with nothing written. Worked
   * out again as the graph changes.
   */
  nextSightFlip(): number | undefined;

  /** @internal */ sightClockDue(): void;

  /** @internal */ moveSight(at: number): void;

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
  tickSight(now?: Date | string | number): boolean;

  /**
   * What a call would do, without doing it. `judged: false` asks only
   * whether it goes through — compiled, what follows it worked out, applied
   * to a copy — and judges no rule, before or after: what a face asks of an
   * act it may offer as one press, which on a large app judged every rule
   * over every record twice for each such act on each page opened (HQ
   * feature:f-hq-feels-laggy). It says no problem made or mended.
   */
  preview(call: MutationCall, context?: InvariantContext, options?: { readonly author?: Principal; readonly judged?: false }): Preview<S>;

  /** @internal */ rehearsal(over?: Pick<Store<S>, "graph" | "log">): Store<S>;

  /** @internal */ wouldKeep(calls: readonly MutationCall[], author: Author | Principal, lineage: Lineage): boolean;

  /** @internal */ previewPrimitives(primitives: readonly Primitive[], meta: {
      reads: readonly string[];
      writes: readonly string[];
      intent: string;
      context?: InvariantContext;
      /** An undo: what it puts back is held as it was (FR-28). */
      restoring?: boolean;
      /** An undo of an act: a date and time an earlier version took that it puts back is held as it was (`graph/hold-from-before.ts`). */
      holdsMomentsFromBefore?: boolean;
      /** Only whether it goes through: no rule judged (`preview`'s `judged`). */
      judged?: false;
    }): Preview<S>;

  /** @internal */ applying(asked: readonly MutationCall[], options: ApplyOptions, context?: InvariantContext): ApplyResult<S>;

  /** @internal */ applyingCalls(asked: readonly MutationCall[], options: ApplyOptions, context?: InvariantContext): ApplyResult<S>;

  receive(ops: readonly Operation[], options?: { readonly applied?: boolean }): readonly Operation[];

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
  append(ops: readonly AppendOp[], options?: { readonly batch?: string }): readonly Operation[];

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
  applyPrimitives(primitives: readonly Primitive[], options?: ApplyOptions): ApplyResult<S>;

  /**
   * What in this store no longer fits its declaration (FR-21): the graph
   * as held, judged by `validateGraph` against the schema and the rules
   * this workspace has on. A clean store has none.
   */
  findings(): GraphFinding[];

  /**
   * What an undo would look like as a diff, including any invariant it would
   * re-violate. Nothing applies until `undo` is called.
   */
  previewUndo(batchIds: string | readonly string[], context?: InvariantContext): UndoPreview<S>;

  undo(batchIds: string | readonly string[], options?: ApplyOptions): ApplyResult<S>;

  /** @internal */ undoing(batchIds: string | readonly string[], options: ApplyOptions): ApplyResult<S>;
  /** @internal */ refuseUnseenLinkIds(primitives: readonly Primitive[], author: Principal): void;

  /**
   * Whether this principal may take these batches back: the log's answer
   * (`canUndo`) and the policy's, the same judgment `undo` makes. What a
   * page offers to take back is asked here, so an undo it shows is never
   * one the store refuses.
   */
  mayUndo(batchIds: string | readonly string[], principal?: Principal): { readonly ok: true } | { readonly ok: false; readonly refusal?: Refusal; readonly check?: UndoCheck };

  /** @internal */ mayUndoHere(batchIds: string | readonly string[], principal: Principal): { readonly ok: true } | { readonly ok: false; readonly refusal?: Refusal; readonly check?: UndoCheck };

  /** @internal */ toldCheck(check: UndoCheck & { readonly ok: false }, ids: readonly string[], principal: Principal): UndoCheck;

  /** @internal */ boundWhen(seat: string, seq: number): string | undefined;

  /** @internal */ bindingKept(ops: readonly Operation[]): Refusal | undefined;

  /** @internal */ undoRefusal(ops: readonly Operation[], author: Author | Principal): Refusal | undefined;

  /** @internal */ suggestionWaits(target: Operation, refusal: Refusal, author: Principal): string;

  /** @internal */ personFor(author: Author | Principal, batch?: string): { readonly id: string; readonly name: string; readonly node: unknown; readonly entered?: true } | undefined;

  /** @internal */ hasNoRecord(author: Author | Principal, bySight?: boolean): boolean;

  /** @internal */ seesOwnPerson(author: Principal, person: { readonly id: string; readonly kind: string }): boolean;

  /** @internal */ personToMake(author: Author | Principal, batch: string, options: ApplyOptions): Operation | undefined;

  /** @internal */ limited(ops: readonly Operation[], diff: GraphDiff<NodeOfSchema<S>>, trial: GraphTrial<NodeOfSchema<S>>, kept: number, acting?: Principal): void;
  /** @internal */ seenByWriters(ops: readonly Operation[], acting?: Principal): (ask: UniqueAsk, id: string) => boolean;

  /** @internal */ putBack(trial: GraphTrial<NodeOfSchema<S>>, kept: number): void;

  /** @internal */ admitted(options: ApplyOptions, ops: readonly Operation[], primitives: readonly Primitive[], diff: GraphDiff<NodeOfSchema<S>>, trial: GraphTrial<NodeOfSchema<S>>, kept: number): void;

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
  rebase(change: Rebase): RebaseResult<S>;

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
  adopt(state: Adopt<S>): AdoptResult<S>;

  /** @internal */ replay(batch: string, ops: readonly Operation[], calls?: readonly MutationCall[] | Error, wasIn?: ReadonlyMap<string, string>): readonly Operation[];

  /** @internal */ holdBack(deferred: DeferredFields | undefined): void;

  /**
   * THE WHOLE VALUES, FETCHED, PUT IN AS NO OP: no undo entry, no revision,
   * no conflict; subscribers hear the records it changed, with no ops, so
   * what read the previews reads again. Only a field still held back is
   * filled, and only by a value read at `seq` or after it last changed
   * here; anything else is ignored. Says the records it filled.
   */
  fill(values: FilledValues, options?: { readonly seq?: number }): readonly string[];

  /**
   * WHETHER THE GRAPH IS WHAT ITS LOG SAYS (FR-20).
   *
   * Refolds the log from its last epoch (FR-27), or from empty when it has
   * none, and compares the result with the graph held, by `snapshotHash`. Agreement returns the hash; disagreement returns both
   * hashes and the op after which they part, so a host that finds a store
   * drifted knows where to look rather than only that it should.
   */
  verify(): VerifyResult;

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
  checkpoint(options?: CompactOptions): Epoch | undefined;

  /** @internal */ checkpointWithPublished(seq: number, verify?: boolean): Epoch;

  /** @internal */ folded(stops: readonly number[], verify: boolean): ReadonlyMap<number, Epoch>;

  /** @internal */ epochAt(seq: number, folded: Epoch): Epoch;
}

methodsOn(Store, ACTS_METHODS, PEOPLE_METHODS, LINKS_METHODS, PREVIEW_METHODS, WRITES_METHODS, LIMITS_METHODS, UNDO_METHODS, SYNC_METHODS, RULES_METHODS, SIGHT_METHODS, HELD_BACK_METHODS, LOG_METHODS, MODULES_METHODS);


/** What `store.compact` moved out of the log, and which records the checkpoint it moved the horizon to holds otherwise than the one before (`changed`). */
export interface Compacted extends LogArchive {
  readonly changed: CheckpointChanges;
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
