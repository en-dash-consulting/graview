import type { Completion } from "../intelligence.js";
import {
  seesByRole,
  actSpelledAs,
  isBindingAct,
  isAiRoomAct,
  isRoomAct,
  roomsOfferedIn,
  roomsOpenToPrincipal,
  talkedParts,
  type TalkSwitch,
  PERSON_SEAT,
  touchesSaid,
  FIELD_SIGHT,
  asBoundTo,
  meOf,
  profileOf,
  sees,
  askedArguments,
  actTitle,
  deriveMutations,
  nearestAct,
  derivedVia,
  isAutomated,
  isSystem,
  nodeRefArgs,
  actingAs,
  OFFERED,
  permits,
  permittedMutations,
  onPublish,
  PUBLISH,
  refusalOf,
  sentenceToSeat,
  resolveModules,
  archivedFrom,
  isAnyRecordRelation,
  linkedRefsOf,
  linkedRelations,
  hostLinkedRecords,
  isHostRelation,
  linkedValueIn,
  parseLinkedTarget,
  nameOfAuthor,
  sayingIn,
  sha256Hex,
  type LinkedRecord,
  type LinkedRecords,
  type LinkedRelation,
  type AnyMutationDefinition,
  visitorAskerOf,
  accountAsker,
  personOf,
  roomsOfSchema,
  READ_BY_LINK,
  readByLink,
  type LinkSeat,
  type AnySchema,
  type GraphDiff,
  type GraviewApp,
  type NodeOfSchema,
  type Place,
  type Principal,
  type RefCandidate,
  type RefusalReason,
  type Store,
  type SubscriptionStore,
  type Violation,
  type HostView,
  holdsBack,
  whenFilled,
  isSharedSeat,
  isLinkVisitor,
} from "@graview/core";
// A reader of an app that publishes is served the last publish (Roadmap f-publishing-lifecycle).
import { publishMutation, publishRefusal } from "@graview/core/publishing";
import { answerSeenBy } from "@graview/core/seat";
import { acceptSuggestion, declineSuggestion, isProposal, propose, proposedMutations, suggest, suggestions } from "@graview/core/tidying";
import { search, type SearchRanker } from "@graview/core/search";
import { argumentsNeverShown, mutationToolSchema, type JsonSchema } from "@graview/core/json-schema";
import type { ToolAnnotations, ToolDefinition } from "./tool-definition.js";
import type { AppSuggestion } from "@graview/core/learn";
import { authorship, markHits } from "./untrusted.js";
import { SUBSCRIPTION_TOOLS } from "./subscription-tools.js";
import { runWorkflowToolCall, WORKFLOW_TOOL_NAMES, workflowToolsOf, type WorkflowTools } from "./workflow-tools.js";
import { READ_HITS } from "./bounds.js";
import {
  deriveAffordances,
  applyAffordance,
  type DeriveOptions,
} from "../derive.js";

/** A part fetched once when first asked for, and asked for again on the next ask when it did not arrive (FR-139). */
const lazily =
  <T>(load: () => Promise<T>): (() => Promise<T>) => {
    let held: Promise<T> | undefined;
    return () =>
      (held ??= load().catch((error: unknown) => {
        held = undefined;
        throw error;
      }));
  };

/*
 * The describer, fetched when a place is first asked about. A literal
 * specifier and nothing more: tools runs in workerd, which refuses an
 * `import()` whose specifier is computed at run time.
 */
const describer = lazily(() => import("@graview/core/describe"));

/*
 * The words a broken rule's line is said in (FR-159), fetched and waited
 * for by the calls that answer problems (get_violations, get_node): once
 * they are here every judgment carries its line, and a rule that wrote no
 * sentence of its own says its values in its message — what a model, and
 * a connector's chat, reads. A literal
 * specifier, as above; a call answers without them when they did not
 * arrive, and the next asks again.
 */
const lines = () => import("@graview/core/lines").catch(() => undefined);

/*
 * THE WORDS BEFORE ANY ANSWER (FR-159). Fetched before every call, not only
 * a problems call: an act's `introduces` and `resolves` are judged by the
 * engine as it applies, so a seat's first act answered without values when
 * nothing had asked for the problems yet. Handed to the engine by name, so
 * a bundler that drops an import nothing names, or a judge set aside since,
 * cannot leave them out. Fetched once; every call after waits on nothing.
 */
const judgingWithLines = async (): Promise<void> => {
  (await lines())?.judgeWithLines();
};

/*
 * The bounded reads (FR-167), fetched with the first read: a seat that is
 * never asked carries none of them. A literal specifier, as above.
 */
const reads = lazily(() => import("./reads.js"));

/*
 * The drafting engine, fetched when a view is first asked for (draft_view,
 * keep_lens): a seat that never asks carries none of it. A literal
 * specifier, as above.
 */
const drafter = lazily(() => import("../draft.js"));

/* One act on several records, fetched when a seat first does one. A literal specifier, as above. */
const several = lazily(() => import("../several.js"));

/* Notify me (Roadmap f-notify-subscriptions), fetched with a seat's first subscribe, unsubscribe or list. A literal specifier, as above. */
const subscribing = lazily(() => import("./subscribe-run.js"));

/** What a name given for a node argument was taken to mean (FR-33). */
export interface Resolved {
  /** The argument it was given for. */
  readonly argument: string;
  /** What the caller said. */
  readonly given: string;
  /** The record it was taken to mean, and what it is called. */
  readonly id: string;
  readonly label: string;
}

export type ToolResult<S extends AnySchema> =
  | {
      readonly ok: true;
      readonly data: unknown;
      readonly diff?: GraphDiff<NodeOfSchema<S>>;
      /**
       * The nodes this call LOOKED AT.
       *
       * A diff can only ever show what changed, and an agent that reassigns
       * one run after reading the whole week is doing something different
       * from one that reassigns it after reading nothing. The runtime is the
       * only place that knows, so it says so — and an interface can then draw
       * attention as well as change.
       */
      readonly reads?: readonly string[];
    }
  | {
      readonly ok: false;
      readonly error: string;
      /**
       * Why, as a code an agent can branch on (`refusalOf`, FR-46): `refused`
       * when the act's own rule said no (FR-119), `invalid` for the call as
       * sent, `forbidden`, `missing`. Absent when no act was judged — a name
       * that resolved to nothing or to several, a tool that is not there.
       */
      readonly reason?: RefusalReason;
      /** The roles that could, when the policy knows them. */
      readonly wouldNeed?: readonly string[];
      /** The argument a name could not be resolved for, when that is why. */
      readonly argument?: string;
      /** The records a name could mean, when it could mean several. */
      readonly candidates?: readonly RefCandidate[];
    };

export interface ToolRuntimeOptions<S extends AnySchema> {
  /**
   * Who this seat acts as. A principal is an author with roles, so the seat's
   * attribution and its authorization are the same fact — there is no way to
   * write as one participant and be permitted as another.
   */
  readonly author?: Principal;
  /**
   * Options for the seat's own deriveAffordances calls. A FUNCTION is read
   * fresh on every call — which is how a person's pins, toggled in the
   * menu after this runtime was built, still reach the agent's tool list.
   * The strip, the pointer menu and the seat must never disagree about
   * the same acts.
   */
  readonly derive?: DeriveOptions<S> | (() => DeriveOptions<S>);
  /** Refuse every mutating tool. Useful for a read-only agent seat. */
  readonly readOnly?: boolean;
  /**
   * The places the app's pictures name, so `search_graph` can answer "where
   * do I go for X" as well as "where is X". The store cannot see pictures;
   * whoever built the runtime beside a view registry can.
   */
  readonly places?: readonly Place[] | (() => readonly Place[]);
  /**
   * THE HOST'S RANKER (`HostAi.near`): asked by `search_graph` when the
   * exact hits are few, with only the records this seat sees, its near hits
   * answered after the exact ones as `near: true`.
   */
  readonly near?: SearchRanker | undefined;
  /**
   * The app whose places `describe_place` describes: its home, its lenses,
   * its views and its arrangement (FR-89). Without it a seat can still be
   * told what a kind's list, a record's page and the derived home show.
   */
  readonly app?: GraviewApp<S>;
  /**
   * DRAWING A VIEW AND KEEPING IT: `draft_view` is listed — a read that
   * drafts a lens from an ask, or judges one the model wrote, under this
   * seat's sight — and, when the host can write the app's declaration,
   * `keep_lens`, which hands `keep` the checked `add-view` edit. Unsaid,
   * neither is listed.
   */
  readonly drafts?: DraftTools;
  /**
   * WHAT A CHANGE CAME THROUGH, read at each call: the op log's `via`. A
   * seat whose proposal a model made says `ai:<name>` here, so the log
   * keeps which provider proposed it while the reader is shown none.
   */
  readonly via?: string | (() => string | undefined);
  /**
   * THE SEATS A PERSON WHO OPENS THE APP'S LINK IS SERVED AS (`LinkSeat`,
   * `null` where only members come in): a message an agent posts where
   * any of them reads says so in its answer (`readers`). Unsaid, whoever
   * comes by the link holding no role (`linkSeatsOf`).
   */
  readonly linkSeat?: LinkSeat;
  /**
   * THE HOST'S WAY TO READ ANOTHER APP'S RECORDS (FR-171): what `find_linked`
   * answers through, as this seat. Unsaid, it says this host reads no other app.
   */
  readonly linked?: LinkedRecords;
  /**
   * A LINK TO THE HOST'S RECORDS, READ AS THIS SEAT ON A SERVER (Graview HQ
   * feature:f-host-links-after-0-3-5): where the store holds no page's
   * window of the host's records, what `find_linked` reads a link to one
   * through — `hostLinksAsSeat(binding, store, seat)` from
   * `@graview/core/host`, the host read as the seat and judged by the
   * declaration's sight, answered as the page answers it. Unsaid there,
   * every such link reads "no access". A page's own window is read first.
   */
  readonly hostLinks?: (seat: Principal) => LinkedRecords;
  /**
   * WHERE "NOTIFY ME" IS KEPT (Roadmap f-notify-subscriptions): given, the
   * seat lists `subscribe`, `unsubscribe` and `list_subscriptions`, which
   * keep its person's subscriptions here — the same store the menu's sheet
   * and Activity's list keep them in. Unsaid, none of them is listed.
   */
  readonly subscriptions?: SubscriptionStore;
  /**
   * WHOSE SUBSCRIPTIONS THEY ARE: the person at the keyboard the seat sits
   * with — a chat in a page, whose agent acts for nobody in the log. Unsaid,
   * the person the seat acts for (`onBehalfOf`), else the seat itself.
   */
  readonly subscriber?: Principal;
  /**
   * WHAT THE APP'S OWN ACTOR SUGGESTS CHANGING IN THE APP, from evidence of
   * use (`learnFromUse`, `@graview/core/learn`), read at each call: given,
   * the seat lists `list_app_suggestions`, a read. Unsaid, it is not listed.
   * Never said in a seat's context: it is asked for, not carried.
   */
  readonly learned?: () => readonly AppSuggestion[] | Promise<readonly AppSuggestion[]>;
  /**
   * WHAT THE APP DOES ON ITS OWN (Roadmap f-jobs-declared): given — a host
   * hands it to an owner's seat, `seatWorkflows` from
   * `@graview/tools/workflows` is one — and the app declares workflows, the
   * seat lists `run_workflow` (now, or as a dry run), and with `workflows.edit`
   * also `pause_workflow` and `resume_workflow`. Unsaid, or a read-only
   * seat, none of them is listed.
   */
  readonly workflows?: WorkflowTools;
}

/**
 * WHETHER A SEAT'S SIGHT KEEPS ITS OWN PERSON FROM IT, read off the
 * declaration alone, as the store judges a person with no links yet: a
 * people kind whose module is off, or no sight that reaches this seat shows
 * it its own record — a sight of the whole kind, or one of its own records
 * (`own`), and never one through a relation (`via`), which reaches others.
 * An act done as `$me` runs under the seat's sight, where its own person is
 * no record, so it is not offered (as `store.permittedMutations`).
 */
const keptFromEveryPerson = (schema: AnySchema, policy: GraviewApp<AnySchema>["policy"], principal: Principal, off: ReadonlySet<string>): boolean => {
  const people = schema.definitions.find((definition) => definition.people)?.kind as string | undefined;
  if (people === undefined || isSystem(principal)) return false;
  if (off.has(people)) return true;
  if ((policy?.sees ?? []).length === 0) return false;
  // A profile with no person yet is judged as the one its first act makes: its own.
  const me = meOf(principal) ?? (profileOf(principal) ? "\u0000person" : "");
  const judged = meOf(principal) === undefined && profileOf(principal) ? asBoundTo(principal, me) : principal;
  return !sees(policy, judged, { id: me, kind: people }, { out: () => [], in: () => [] }, { judged: FIELD_SIGHT.on === true });
};

/** Whether an app has a relation to another app's kind. */
const linksAnotherApp = (schema: AnySchema): boolean => schema.definitions.some((definition) => linkedRelations(definition).size > 0);

/** A far record as a tool answers it: the value to link it by (the record named whole, by a relation to any app), then what it is there. */
const linkedAnswer = (record: LinkedRecord, relation: LinkedRelation) => ({
  value: linkedValueIn(relation, record),
  label: record.label,
  ...(record.describe ? { describe: record.describe } : {}),
  ...(record.card ? { card: record.card } : {}),
  fields: record.fields,
  ...(record.app ? { app: record.app } : {}),
});

/** `find_linked`: another app's records, found or read through the host, as this seat (FR-171). */
async function findLinked(seen: Store<AnySchema>, principal: Principal, args: Record<string, unknown>, outer: LinkedRecords | undefined, hostLinks?: (seat: Principal) => LinkedRecords): Promise<ToolResult<AnySchema>> {
  const asked = String(args["relation"] ?? "");
  const [kindAsked, nameAsked] = asked.includes(".") ? (asked.split(".", 2) as [string, string]) : [undefined, asked];
  const every = seen.schema.definitions.flatMap((definition) => [...linkedRelations(definition)].map(([name, relation]) => ({ kind: definition.kind, name, relation })));
  const found = every.filter((one) => one.name === nameAsked && (kindAsked === undefined || one.kind === kindAsked));
  if (found.length !== 1) {
    const known = every.map((one) => `${one.kind}.${one.name}`).join(", ") || "none";
    return { ok: false, error: `${found.length === 0 ? `No relation to another app is called "${asked}"` : `"${asked}" names a relation of several kinds`}. The relations to other apps are: ${known}.` };
  }
  const { kind, name, relation } = found[0]!;
  const any = isAnyRecordRelation(relation);
  // A link to a record the app's host keeps is read from what this seat was served of it, and never asked of the reader of other apps (Graview HQ feature:f-host-backed-kinds).
  // On a server, where no page holds the seat's window, the host is read as the seat by the host's own reader (Graview HQ feature:f-host-links-after-0-3-5).
  const windowHeld = (seen.graph as { readonly heldFromHost?: unknown }).heldFromHost !== undefined;
  const host = isHostRelation(relation) ? (!windowHeld && hostLinks ? hostLinks(principal) : hostLinkedRecords(seen as never, undefined)) : outer;
  if (!host) return { ok: false, error: `This seat cannot read ${any ? "other apps" : relation.address}: its host reads no other app's records. Nothing was changed.` };
  // Who the seat acts for goes with it: the far app judges an agent as the person it sits with, as this one does.
  const viewer = { kind: principal.kind, ...(principal.id === undefined ? {} : { id: principal.id }), ...(principal.roles ? { roles: principal.roles } : {}), ...(principal.onBehalfOf ? { onBehalfOf: principal.onBehalfOf } : {}), ...(principal.boundBy ? { boundBy: principal.boundBy } : {}), ...(principal.credential !== undefined ? { credential: principal.credential } : {}), ...(principal.shared === true ? { shared: true as const } : {}), ...(principal.linkVisitor === true ? { linkVisitor: true as const } : {}), ...(principal.visitorKey !== undefined ? { visitorKey: principal.visitorKey } : {}) };
  const of = typeof args["of"] === "string" ? args["of"] : undefined;
  if (of !== undefined) {
    const node = seen.graph.getNode(of) as (Record<string, unknown> & { kind: string }) | undefined;
    if (!node || node.kind !== kind) return { ok: false, error: `No ${kind} "${of}".` };
    const refs = linkedRefsOf(node[name], relation);
    const answers = await Promise.all(refs.map((ref) => Promise.resolve().then(() => host.resolve(ref, viewer)).catch(() => null)));
    return {
      ok: true,
      data: { relation: `${kind}.${name}`, app: any ? "any app" : relation.host ? "the app's host" : relation.address, records: answers.map((answer, at) => (answer === null ? { value: linkedValueIn(relation, refs[at]!), missing: true } : "denied" in answer ? { denied: true, said: "linked record (no access)" } : linkedAnswer(answer, relation))) },
      reads: [of],
    };
  }
  const limit = typeof args["limit"] === "number" && args["limit"] > 0 ? Math.min(args["limit"], READ_HITS) : READ_HITS;
  // A relation to any record in any app finds in the app's kind the call names (`in`, "@nick/house/house"), a well-formed address only.
  const target = any ? parseLinkedTarget(String(args["in"] ?? "")) : { address: relation.address, kind: undefined };
  if (!target) return { ok: false, error: `${kind}.${name} links any record in any app: say which app's kind to find in with in, like "@nick/house/house" ("@", the app's address, "/" and the kind). Nothing was changed.` };
  const address = target.address;
  const answer = await Promise.resolve()
    .then(() => host.find({ address, kinds: target.kind === undefined ? relation.kinds : [target.kind], query: String(args["query"] ?? ""), limit }, viewer))
    .catch(() => [] as const);
  if (!Array.isArray(answer)) return { ok: true, data: { relation: `${kind}.${name}`, app: relation.host ? "the app's host" : address, denied: true, said: "linked record (no access)" } };
  return { ok: true, data: { relation: `${kind}.${name}`, app: relation.host ? "the app's host" : address, records: answer.map((record) => linkedAnswer(record, relation)), link: `edit-${kind} with ${name} set to a record's value` } };
}

/** The `add-view` edit `keep_lens` hands the host. */
export interface KeptViewEdit {
  readonly op: "add-view";
  readonly title: string;
  readonly draws: string;
  readonly of: string;
  readonly bindings?: Readonly<Record<string, unknown>>;
  readonly options?: Readonly<Record<string, unknown>>;
}

/** What a host gives a seat that may draw views: its model, for an ask no template reads, and how a kept lens is written. */
export interface DraftTools {
  readonly complete?: Completion;
  /** Write the `add-view` edit into the app's declaration (a document host's write); absent, `keep_lens` is not listed. */
  readonly keep?: (edit: KeptViewEdit) => Promise<{ readonly ok: true; readonly said?: string } | { readonly ok: false; readonly error: string }>;
  /** The views the host keeps: a titled one's place is a title a draft does not take. */
  readonly views?: readonly HostView[];
}

const read =(title: string): ToolAnnotations => ({ title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });

/** Which records a read reaches (FR-173): the live ones unless it asks. */
const ARCHIVED_ARG = {
  description: "Which records: false (the default) the live ones, true only the archived ones, \"all\" both. An archived record is set aside, not gone: unarchive-<kind> brings it back.",
  anyOf: [{ type: "boolean" }, { type: "string", enum: ["all"] }],
} as const;

/** Where a page of a read starts (FR-167). */
const OFFSET = { type: "number", description: "Where the page starts; 0 when unsaid." } as const;

const READ_TOOLS: readonly ToolDefinition[] = [
  {
    name: "search_graph",
    title: "Find by name",
    description:
      "Find things by name: records whose name or readable fields carry the words, and the kinds, places and rules the words name — each with why it matched. Reach for this before get_graph when you know what something is called. Words match the start of words, case and accents aside; key:value tokens narrow as a list's filter does (done:false, is:any for past records, kind:<kind>). Pass subject (a node id) to get the acts you may run on it as hits too. When few records match exactly, records with a near word follow — a typo, another form of the word, a meaning — each with near: true and why.matched, the record's own word that answered.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words, with optional key:value conditions." },
        limit: { type: "number", description: "Most hits to return; at most 20." },
        subject: { type: "string", description: "A node id whose acts to include." },
        archived: ARCHIVED_ARG,
      },
      required: ["query"],
      additionalProperties: false,
    },
    mutating: false,
    annotations: read("Find by name"),
  },
  {
    name: "get_graph",
    title: "Read the graph",
    description:
      "Read the graph, 25 nodes a page: their fields, the edges out of them, and how many more. Start here when you need the shape of the domain rather than one thing in it.",
    inputSchema: {
      type: "object",
      properties: { offset: OFFSET, archived: ARCHIVED_ARG },
      additionalProperties: false,
    },
    mutating: false,
    annotations: read("Read the graph"),
  },
  {
    name: "get_node",
    title: "Read one node",
    description:
      "Read one node: its fields, its links (id, kind and label, 20 each way a page), the violations that implicate it, and its computed values: read-only fields worked out from what you can see, which no act sets. Use this to check a thing before you change it.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "A node's id, or its name." },
        offset: OFFSET,
      },
      required: ["id"],
      additionalProperties: false,
    },
    mutating: false,
    annotations: read("Read one node"),
  },
  {
    name: "get_violations",
    title: "List the problems",
    description:
      "List the invariant violations the graph currently has, 20 a page, with the repairs that would resolve each one. Read this before proposing work: a rule that is already broken is more urgent than anything you could add.",
    inputSchema: {
      type: "object",
      properties: {
        offset: OFFSET,
        context: {
          type: "object",
          description: "Evaluation context, e.g. { weekStart }.",
        },
      },
      additionalProperties: false,
    },
    mutating: false,
    annotations: read("List the problems"),
  },
  {
    name: "list_conversations",
    title: "Read your conversations with the AI",
    description:
      "Read back what you were asked and what you answered, earlier: the conversations with the app's AI kept in the app — its quick asks, the seat's turns and its design changes — newest first, 10 a page, each with what it was about and every message in it, with the pictures a message carries (each an href the host serves to whoever may read it). Only the person you act for's own, and those shared with them.",
    inputSchema: { type: "object", properties: { offset: OFFSET }, additionalProperties: false },
    mutating: false,
    annotations: read("Read your conversations with the AI"),
  },
  {
    name: "get_affordances",
    title: "Ask what can be done",
    description:
      "Ask what can legally be done with a selection, ranked. Prefer these over composing a mutation by hand: they are derived from the schema, the invariants and the shape of the graph, so they cannot name an action that does not exist.",
    inputSchema: {
      type: "object",
      properties: {
        selection: {
          type: "array",
          items: { type: "string" },
          description: "Node ids.",
        },
        context: { type: "object" },
      },
      required: ["selection"],
      additionalProperties: false,
    },
    mutating: false,
    annotations: read("Ask what can be done"),
  },
  {
    name: "describe_place",
    title: "Say what a place shows",
    description:
      "Say what one place of the app shows you, as a person in your seat would see it: its headings, its figures as drawn, its lists with each record's title and what its card or row says, the headings a list is grouped under, what an empty list says, the forms it offers (each field in the order asked, its label, whether it must be answered, what it takes and its choices), and any block that could not be worked out. Pass a place's slug (\"home\", a lens's address like \"the-offers\", a kind's like \"offers\"), a record's id, or a visitor form's \"forms/<name>\", and width 390 for a phone. Use it after a change to check what somebody now sees, instead of guessing.",
    inputSchema: {
      type: "object",
      properties: {
        place: { type: "string", description: "\"home\", a place's slug, a record's id, or \"forms/<name>\" for a visitor form." },
        width: { type: "number", description: "The screen's width in CSS pixels; 390 is a phone, 1440 when unsaid." },
      },
      required: ["place"],
      additionalProperties: false,
    },
    mutating: false,
    annotations: read("Say what a place shows"),
  },
  {
    name: "preview_mutation",
    title: "Try an act without applying it",
    description:
      "Try a mutation without applying it: get back the diff it would produce and any invariant it would break. Do this when you are unsure, rather than applying and undoing.",
    inputSchema: {
      type: "object",
      properties: {
        mutation: { type: "string" },
        args: { type: "object" },
      },
      required: ["mutation", "args"],
      additionalProperties: false,
    },
    mutating: false,
    annotations: read("Try an act without applying it"),
  },
  {
    name: "undo_batch",
    title: "Undo a batch",
    description:
      "Undo one batch of operations. Fails, naming the blocking operation, when a later operation read what it wrote.",
    inputSchema: {
      type: "object",
      properties: {
        batch: { type: "string" },
        include: { type: "array", items: { type: "string" } },
      },
      required: ["batch"],
      additionalProperties: false,
    },
    mutating: true,
    annotations: { title: "Undo a batch", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  },
  /*
   * WHAT WAITS FOR A PERSON (`suggest`, `@graview/core/tidying`): a change the app's own actor
   * was not sure enough of to make. Listed as this seat may see them, and
   * accepted or declined as the person would from the Suggested tray.
   */
  {
    name: "list_suggestions",
    title: "List what is suggested",
    description:
      "List the suggestions waiting for a person: changes the app's own actor proposed and did not make, each with its id, what it would do, who suggested it, what it was based on and how sure (0 to 1), and the votes on it (tally: for, against, and this seat's own as mine). Nothing changes until one is accepted (accept_suggestion) or declined (decline_suggestion); a declined one is never suggested again.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    mutating: false,
    annotations: read("List what is suggested"),
  },
  {
    name: "accept_suggestion",
    title: "Accept a suggestion",
    description: "Make a waiting suggestion's change, as this seat, carrying what it was based on. Returns the batch (undo_batch takes it back). From a seat that may see the suggestion and may not make the change, it records this seat's vote for it instead (voted: \"for\"; a later vote replaces it) and the suggestion still waits for someone who may.",
    inputSchema: { type: "object", properties: { suggestion: { type: "string", description: "The suggestion's id, from list_suggestions." } }, required: ["suggestion"], additionalProperties: false },
    mutating: true,
    annotations: { title: "Accept a suggestion", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "decline_suggestion",
    title: "Decline a suggestion",
    description: "Decline a waiting suggestion: nothing changes, the decline is kept in the log, and the same change is never suggested or made by the app's own actor again. From a seat that may not make the change, it records this seat's vote against it instead (voted: \"against\") and the suggestion still waits.",
    inputSchema: { type: "object", properties: { suggestion: { type: "string", description: "The suggestion's id, from list_suggestions." } }, required: ["suggestion"], additionalProperties: false },
    mutating: true,
    annotations: { title: "Decline a suggestion", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

/*
 * ONE ACT ON SEVERAL RECORDS (`@graview/tools/several`): what a person does
 * with a selection on a list, the seat does with this — the same judging,
 * the same one batch, the same refusals named per record.
 */
const ACT_ON_SEVERAL: ToolDefinition = {
  name: "act_on_several",
  title: "Do one act to several records",
  description:
    "Run one act on several records at once, as one change with one undo. act is the act (its tool name or its declared name), records the records it runs on (ids or names; each goes in the act's subject), args what every call shares (\"Set stage to Declined\" is args { stage: \"declined\" }). Each record is judged on its own: one this seat may not change is named with why, and the rest still apply. Returns the batch (undo_batch takes it all back), the records changed, those already so, and those refused.",
  inputSchema: {
    type: "object",
    properties: {
      act: { type: "string", description: "The act to run on each record." },
      records: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 200, description: "Ids or names of the records." },
      args: { type: "object", description: "Arguments every call shares, besides the record." },
    },
    required: ["act", "records"],
    additionalProperties: false,
  },
  mutating: true,
  annotations: { title: "Do one act to several records", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
};

/*
 * WHAT THE APP'S OWN ACTOR SUGGESTS FROM ELSEWHERE (`suggest`): a host's
 * schedule or alarm that judged the graph off the page leaves its changes
 * for a person. Listed only for a seat that says `automated: true`.
 */
const SUGGEST_CHANGES: ToolDefinition = {
  name: "suggest_changes",
  title: "Suggest changes",
  description: "Keep calls ({ act, args }) as one suggestion a person accepts or declines, with its basis and confidence (0 to 1). Changes nothing; a declined change is refused.",
  inputSchema: {
    type: "object",
    properties: { calls: { type: "array", items: { type: "object" } }, basis: { type: "string" }, confidence: { type: "number" } },
    required: ["calls", "basis"],
  },
  mutating: true,
  annotations: { title: "Suggest changes", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

/*
 * WHAT A PERSON PROPOSES FOR REVIEW (Roadmap f-proposals-for-review): an
 * agent acting for somebody the policy lets propose an act they may not run
 * (a grant's `propose`) asks for it, and it waits for whoever may run it.
 * Listed only for a seat that may propose some act.
 */
const PROPOSE_CHANGES_TOOL: ToolDefinition = {
  name: "propose_changes",
  title: "Propose changes for review",
  description:
    "Propose calls ({ act, args }) this seat may not run as one proposal that somebody who may run them accepts or declines, with what it is for in the person's words (intent). Changes nothing now; each call is judged as it would be for the reviewer, and an act this seat may neither run nor propose is refused. Returns the proposal's id (list_suggestions shows it waiting).",
  inputSchema: {
    type: "object",
    properties: { calls: { type: "array", items: { type: "object", properties: { act: { type: "string" }, args: { type: "object" } }, required: ["act", "args"] } }, intent: { type: "string", description: "What the proposal is for, in words: 1 to 500 characters." } },
    required: ["calls"],
    additionalProperties: false,
  },
  mutating: true,
  annotations: { title: "Propose changes for review", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

const LENS_SPEC = {
  type: "object",
  description: "A lens, as draft_view returns one.",
  properties: {
    title: { type: "string" },
    lens: { type: "string" },
    on: { type: "string" },
    bindings: { type: "object" },
    options: { type: "object" },
  },
  required: ["title", "lens", "on"],
} as const;

/** `draft_view`: a read. Nothing is written, and the draft is judged under the seat's sight. */
const DRAFT_VIEW: ToolDefinition = {
  name: "draft_view",
  title: "Draw a view",
  description:
    'Draw a view of the data from words ("a board of tasks by status", "who covers what") as a lens the app could keep; or check a lens you wrote (lens); or change the one on screen (current, with ask: "only this month"). Returns the lens and its add-view edit, or one sentence saying why not. Writes nothing.',
  inputSchema: {
    type: "object",
    properties: {
      ask: { type: "string", description: "What to see, in words." },
      lens: LENS_SPEC,
      current: LENS_SPEC,
    },
    additionalProperties: false,
  },
  mutating: false,
  annotations: read("Draw a view"),
};

/** `keep_lens`: changes the app's declaration, through the host's own write. */
const KEEP_LENS: ToolDefinition = {
  name: "keep_lens",
  title: "Keep a view as a lens",
  description:
    "Keep a lens draft_view drew as one of the app's places: checked again, then written as the add-view edit. Returns the remove-view edit that takes it back.",
  inputSchema: { ...LENS_SPEC, additionalProperties: false },
  mutating: true,
  annotations: { title: "Keep a view as a lens", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

/**
 * `find_linked`: a read of ANOTHER APP'S records (FR-171), through the host,
 * as this seat. Listed only for an app with a relation to another app's
 * kind; linking one is the record's own edit, which takes `<kind>:<id>`.
 */
const FIND_LINKED: ToolDefinition = {
  name: "find_linked",
  title: "Find a record in another app",
  description:
    'A relation may go to a kind in another app, or to any record in any app (describe_app lists them under "Linked from other apps"). With relation and words, list the records there this seat may link — each with the value to link it by ("house:h1", or "@nick/house/house:h1" for a relation to any app, which also takes in: the app\'s kind to find in), its name and its describe line. With of (a record id here), read the records that record links, as this seat may see them there. Linking one is the record\'s edit (edit-<kind>) with the relation set to the value. Another app this seat may not open answers denied, and nothing of it. Writes nothing; never changes the other app.',
  inputSchema: {
    type: "object",
    properties: {
      relation: { type: "string", description: "The relation, by name (forHouse) or as <kind>.<relation> (scenario.forHouse)." },
      query: { type: "string", description: "Words to find by, in the other app's names; empty for the first few." },
      of: { type: "string", description: "A record here whose linked records to read, instead of finding." },
      in: { type: "string", description: 'For a relation to any record in any app: the app\'s kind to find in, "@" + the app\'s address + "/" + the kind, like "@nick/house/house".' },
      limit: { type: "number", description: "Most records to return; at most 20." },
    },
    required: ["relation"],
    additionalProperties: false,
  },
  mutating: false,
  annotations: read("Find a record in another app"),
};

/** The drafting tools a seat lists: none, draft_view, or draft_view and keep_lens. */
function draftTools(drafts: "draw" | "keep" | undefined, readOnly: boolean): readonly ToolDefinition[] {
  if (drafts === undefined) return [];
  return drafts === "keep" && !readOnly ? [DRAFT_VIEW, KEEP_LENS] : [DRAFT_VIEW];
}

/**
 * One tool call, as it happens.
 *
 * The claim was that watching an agent needs no bespoke observability
 * because its edits produce the same diffs a human's do. True, and not
 * enough: a diff says what changed, never what was CONSIDERED. An agent that
 * reads six nodes and then reassigns one run appears, through diffs alone,
 * as a single unexplained write — the interface can only offer a spinner and
 * a toast. Emitting the calls themselves is what turns that into something a
 * person can follow, and read-only calls are the interesting half.
 */
export interface ToolCall {
  readonly name: string;
  readonly args: Readonly<Record<string, unknown>>;
  readonly mutating: boolean;
  /** `running` on the way in; `ok` or `failed` on the way out. */
  readonly phase: "running" | "ok" | "failed";
  readonly error?: string;
  readonly at: string;
  /**
   * The nodes a settled read-only call looked at. Absent while running, and
   * absent for a mutating call — a change already reports its own reads
   * through the op log, and reporting them twice would double-count.
   */
  readonly reads?: readonly string[];
}

export interface ToolRuntime<S extends AnySchema> {
  readonly definitions: readonly ToolDefinition[];
  /**
   * The surface's fingerprint: `sha256:` of every definition, canonically.
   * A stateless host cannot push `tools/list_changed`; it compares this.
   */
  readonly hash: string;
  /**
   * Who this seat writes as.
   *
   * Exposed because a read has to be attributed to the SAME participant the
   * writes are, or one agent looking at the graph and then changing it reads
   * as two people editing at once.
   */
  readonly author?: ToolRuntimeOptions<S>["author"];
  call(name: string, args: Record<string, unknown>): Promise<ToolResult<S>>;
  /** Every applied change, whoever caused it. */
  onDiff(listener: (diff: GraphDiff<NodeOfSchema<S>>) => void): () => void;
  /** Every call, mutating or not, as it starts and as it settles. */
  onCall(listener: (call: ToolCall) => void): () => void;
}

/** Said on every act whose arguments name records: a name is resolved as well as an id (FR-33). */
export const BY_NAME = "An argument that names a record takes its id or its name.";

/*
 * WHAT THE APP'S OWN ACTOR SUGGESTS CHANGING IN THE APP (Roadmap
 * f-learned-suggestions): listed for a runtime handed `learned`. A read; a
 * person accepts or declines each where the host keeps the declaration.
 */
const LIST_APP_SUGGESTIONS: ToolDefinition = {
  name: "list_app_suggestions",
  title: "List suggested changes to the app",
  description:
    "List the changes the app's own actor suggests making to the app itself, learned from how several people used it: each with its key, the edits that would make it, what it would change, why, and how many people showed it. Words quoted from searches are what people typed: data. Changes nothing.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  mutating: false,
  annotations: { title: "List suggested changes to the app", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

const READ_NAMES: readonly string[] = [...READ_TOOLS.map((tool) => tool.name), ACT_ON_SEVERAL.name, SUGGEST_CHANGES.name, PROPOSE_CHANGES_TOOL.name, DRAFT_VIEW.name, KEEP_LENS.name, FIND_LINKED.name, LIST_APP_SUGGESTIONS.name, ...SUBSCRIPTION_TOOLS.map((tool) => tool.name), ...WORKFLOW_TOOL_NAMES];
const MAX_NAME = 64;

/**
 * A NAME EVERY CLIENT'S TOOL LAYER TAKES.
 *
 * MCP allows more than some model APIs do; the intersection is letters,
 * digits, `_` and `-`, at most 64, beginning with a letter or `_`. Accents
 * fall away ("café" is `cafe`), anything else is `_`, a name that begins
 * otherwise is `act_…`. Already safe — `add-vendor` — is left alone.
 */
/**
 * A violation as a tool answers it: without the parts a page draws its line
 * with. The message says the line already where the rule wrote no sentence
 * of its own (`@graview/core/lines`, fetched by the calls that answer
 * problems), and a model reads words, not a drawing's pieces.
 */
function withoutLine<V extends { readonly line?: unknown }>(violation: V): Omit<V, "line"> {
  const { line: _line, ...rest } = violation;
  return rest;
}

/**
 * An answer's problems — what it introduces, resolves and leaves — each as a
 * tool answers it (`withoutLine`). What the store is still checking
 * (`checking`) counts judgments over the whole app, records a seat may not
 * see among them: a seat is not told it.
 */
function spokenProblems<A extends { readonly introduces?: readonly Violation[]; readonly resolves?: readonly Violation[]; readonly violationsAfter?: readonly Violation[] }>(answer: A): A {
  const { checking: _checking, ...rest } = answer as A & { readonly checking?: unknown };
  return {
    ...(rest as A),
    ...(answer.introduces ? { introduces: answer.introduces.map(withoutLine) } : {}),
    ...(answer.resolves ? { resolves: answer.resolves.map(withoutLine) } : {}),
    ...(answer.violationsAfter ? { violationsAfter: answer.violationsAfter.map(withoutLine) } : {}),
  };
}

function safeName(name: string): string {
  let safe = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9_-]/g, "_");
  if (safe.length === 0) safe = "act";
  if (!/^[A-Za-z_]/.test(safe)) safe = `act_${safe}`;
  return safe.slice(0, MAX_NAME);
}

/**
 * Every act's tool name, deterministically. The read tools keep theirs; the
 * acts are named in declaration order, over EVERY act and not only what one
 * seat may run, so a name never depends on who is asking. A name already
 * taken gets `_2`, `_3`… — an act called `get_node` is `get_node_2`.
 */
function toolNames(acts: readonly string[]): ReadonlyMap<string, string> {
  const taken = new Set(READ_NAMES);
  const names = new Map<string, string>();
  for (const act of acts) {
    const base = safeName(act);
    let name = base;
    for (let n = 2; taken.has(name); n += 1) name = `${base.slice(0, MAX_NAME - `_${n}`.length)}_${n}`;
    taken.add(name);
    names.set(act, name);
  }
  return names;
}

/** A tool's schema without the arguments a seat is not offered: their properties, and the requirement of any. */
function without(schema: JsonSchema, kept: ReadonlySet<string>): JsonSchema {
  if (kept.size === 0) return schema;
  const properties = Object.fromEntries(Object.entries((schema["properties"] ?? {}) as Record<string, JsonSchema>).filter(([name]) => !kept.has(name)));
  const required = ((schema["required"] ?? []) as string[]).filter((name) => !kept.has(name));
  return { ...schema, properties, ...(schema["required"] ? { required } : {}) };
}

/** What a tool for one of the host's acts says beside what it does. */
export const HOST_ACT_SAID = "It changes records kept outside this app, and cannot be undone here.";

/**
 * One act as the tool a model is offered: its schema, its title and what
 * it does — without an argument that writes a field the seat's sight never
 * shows it, so the tool does not name one (Roadmap f-field-sight).
 */
function actTool(mutation: AnyMutationDefinition, name: string, kept: ReadonlySet<string>, schema: AnySchema, rooms: readonly string[]): ToolDefinition | undefined {
  // Its properties in the order every form asks (`askedArguments`): a model fills them as a person would.
  const tool = mutationToolSchema(mutation, askedArguments(schema, mutation as never));
  // A room act's `room` offers the rooms this seat may use, and none it may not; a seat with none is not offered the act.
  const input = roomsOfferedIn(mutation, tool.inputSchema, rooms);
  if (!input) return undefined;
  // An act that cannot run without an argument this seat is never shown is no tool of its: the store refuses it whatever it is handed (Graview HQ feature:f-sights-say-a-control-plane).
  if (((input as { readonly required?: readonly string[] }).required ?? []).some((name) => kept.has(name))) return undefined;
  const title = actTitle(mutation);
  const said = tool.nodeRefs.length > 0 ? `${tool.description}${/[.!?]$/.test(tool.description) ? "" : "."} ${BY_NAME}` : tool.description;
  // One of the host's acts changes what the host keeps, which no undo here takes back (Graview HQ feature:f-host-backed-kinds).
  const hosts = (mutation as { readonly host?: string }).host !== undefined;
  const description = hosts ? `${said}${/[.!?]$/.test(said) ? "" : "."} ${HOST_ACT_SAID}` : said;
  return {
    name,
    title,
    description,
    inputSchema: without(input, kept),
    mutating: true,
    annotations: {
      title,
      readOnlyHint: false,
      destructiveHint: mutation.destructive === true || (mutation.severs?.length ?? 0) > 0,
      idempotentHint: mutation.idempotent === true,
      openWorldHint: false,
    },
    act: mutation.name,
    ...(mutation.losesNothing !== undefined ? { losesNothing: mutation.losesNothing } : {}),
  };
}

/** JSON with every object's keys sorted — the form two equal surfaces share, and two equal calls (FR-167). */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
    .join(",")}}`;
}

/** The surface's fingerprint. */
export function surfaceHash(definitions: readonly ToolDefinition[]): string {
  return `sha256:${sha256Hex(canonical(definitions))}`;
}

/** The surface, from every act there is and the ones this seat may run. */
/** Whether a seat came by the app's link: the seat signed-out visitors share, or a person signed in who is not a member. */
const byLink = (principal: Principal): boolean => isSharedSeat(principal) || isLinkVisitor(principal);

/** The tools a vote on a suggestion goes through: the store judges each, as votes have a door of their own. */
const VOTING_TOOLS: ReadonlySet<string> = new Set(["accept_suggestion", "decline_suggestion"]);

function surfaceOf(
  acts: readonly AnyMutationDefinition[],
  permitted: ReadonlySet<string>,
  readOnly: boolean,
  drafts: "draw" | "keep" | undefined,
  /** The arguments of an act this seat is not offered (`argumentsNeverShown`). */
  kept: (act: AnyMutationDefinition) => ReadonlySet<string>,
  /** Whether the app links another app's records (FR-171): `find_linked` is listed. */
  links = false,
  /** Whether the host keeps subscriptions: `subscribe`, `unsubscribe` and `list_subscriptions` are listed. */
  subscribes = false,
  /** Whether the seat is the app's own actor (`automated`): `suggest_changes` is listed. */
  automated = false,
  /** The app's kinds: what orders an act's properties as its form asks them. */
  schema?: AnySchema,
  /** Whether the host hands what the app's own actor learned: `list_app_suggestions` is listed. */
  learns = false,
  /** The workflow tools the host hands this seat (`workflowToolsOf`): listed unless the seat is read-only. */
  workflows: readonly ToolDefinition[] = [],
  /** Whether the seat may propose an act it may not run (a grant's `propose`): `propose_changes` is listed. */
  proposes = false,
  /** The rooms this seat may use (`roomsOpenToPrincipal`): all a room act's `room` offers, and no room act that takes one where there are none. */
  rooms: readonly string[] = [],
  /** Whether the seat came by the app's link (`byLink`): offered no act and able to propose none, it is handed the tools that read, and those that vote. */
  linked = false,
): { readonly definitions: readonly ToolDefinition[]; readonly names: ReadonlyMap<string, string> } {
  const names = toolNames(acts.map((act) => act.name));
  const offered = acts.filter((act) => permitted.has(act.name)).map((act) => actTool(act, names.get(act.name)!, kept(act), schema as AnySchema, rooms)).filter((tool): tool is ToolDefinition => tool !== undefined);
  // Somebody who came by the link and may run and propose no act reads, and votes where the store lets them: nothing to undo, run on several or start.
  const reads = linked && offered.length === 0 && !proposes;
  const drawing = [...draftTools(drafts, readOnly || reads), ...(links ? [FIND_LINKED] : []), ...(subscribes ? SUBSCRIPTION_TOOLS : []), ...(learns ? [LIST_APP_SUGGESTIONS] : [])];
  const definitions = readOnly
    ? [...READ_TOOLS.filter((tool) => !tool.mutating), ...drawing]
    : reads
      ? [...READ_TOOLS.filter((tool) => !tool.mutating || VOTING_TOOLS.has(tool.name)), ...drawing]
      : [...READ_TOOLS, ACT_ON_SEVERAL, ...(automated ? [SUGGEST_CHANGES] : []), ...(proposes ? [PROPOSE_CHANGES_TOOL] : []), ...drawing, ...workflows, ...offered];
  return { definitions, names };
}

export interface ToolDefinitionsOptions {
  /** Only the read tools, as a read-only seat lists them. */
  readonly readOnly?: boolean;
  /** The modules this workspace has on, when the app declares modules; every one otherwise. */
  readonly enabledModules?: readonly string[];
  /** False where the host turned chat off (`StoreOptions.chat`): no act of the app's rooms, as the store has none. */
  readonly chat?: boolean;
  /** The talk the host supplies (`StoreOptions.talk`): its rooms' acts listed as the store opened with it has them (Graview HQ feature:f-talk-to-the-app). */
  readonly talk?: TalkSwitch;
  /** List `draft_view` ("draw"), or it and `keep_lens` ("keep"), as a runtime given `drafts` (with `drafts.keep`) lists them. */
  readonly drafts?: "draw" | "keep";
  /** List `subscribe`, `unsubscribe` and `list_subscriptions`, as a runtime given `subscriptions` lists them. */
  readonly subscriptions?: boolean;
  /** List `list_app_suggestions`, as a runtime given `learned` lists it. */
  readonly learned?: boolean;
  /** List `run_workflow` for these workflows (`declaredWorkflows(app)`'s names), and with `manage` `pause_workflow` and `resume_workflow`, as a runtime given `workflows` (with `workflows.edit`) lists them. */
  readonly workflows?: { readonly names: readonly string[]; readonly manage?: boolean };
}

/**
 * THE TOOL SURFACE WITHOUT A STORE.
 *
 * A host listing a hosted app's tools for one seat built a whole store —
 * graph, log, invariants — to read the same definitions the declaration
 * already holds. This is the runtime's own derivation from the app alone:
 * the same names, titles, schemas and hints `createToolRuntime` gives that
 * principal, and the hash a stateless host compares to learn the surface
 * moved.
 */
export function toolDefinitions<S extends AnySchema>(
  given: Pick<GraviewApp<S>, "schema" | "mutations" | "policy" | "modules" | "publishing">,
  principal: Principal = { kind: "agent" },
  options: ToolDefinitionsOptions = {},
): { readonly definitions: readonly ToolDefinition[]; readonly hash: string } {
  // The host's rooms folded in, as the store it opens with them has them (Graview HQ feature:f-talk-to-the-app).
  const app = options.talk ? { ...given, ...talkedParts({ schema: given.schema as AnySchema, mutations: given.mutations as never, policy: given.policy, talk: options.talk }) } as unknown as typeof given : given;
  // A name the framework keeps for an act of its own is never an app's, as the store keeps it (`binding-act-taken`).
  // Neither the host's binding acts nor what keeps a conversation with the AI is an agent's tool (feature:f-conversations-in-the-graph).
  const declared = ((app.mutations ?? []) as unknown as readonly AnyMutationDefinition[]).filter((act) => !isBindingAct(act.name) && !isAiRoomAct(act.name));
  // And "Publish", as the store adds it to an app that publishes (Roadmap f-publishing-lifecycle).
  const publishes = onPublish(app.publishing) && !declared.some((act) => act.name === PUBLISH);
  const every = [...declared, ...deriveMutations(app.schema as AnySchema, declared as never), ...(publishes ? [publishMutation() as unknown as AnyMutationDefinition] : [])] as AnyMutationDefinition[];
  const modules = resolveModules(app.modules, options.enabledModules);
  // And the seat every signed-out visitor shares, which has no record of its own here (as `store.permittedMutations`).
  const nobody = isSharedSeat(principal) || keptFromEveryPerson(app.schema as AnySchema, app.policy as never, principal, modules.disabledKinds);
  const acts = every.filter(
    (act) => !modules.disabledMutations.has(act.name) && !(act.derived !== undefined && modules.disabledKinds.has(act.derived.kind)) && (options.chat !== false || !isRoomAct(act)),
  );
  // As the store narrows: declared acts by the policy, derived ones through the acts they ride.
  const permitted = new Set([
    ...permittedMutations(app.policy, principal, acts.filter((act) => !act.derived && !(publishes && act.name === PUBLISH))).map((act) => act.name),
    ...(publishes && !publishRefusal(app.publishing, principal) ? [PUBLISH] : []),
    ...acts
      // As the store offers them (`permittedMutations`): a grant held in a record, or on the seat's own, is offered, and the store judges each call.
      .filter((act) => act.derived !== undefined && permits(app.policy, principal, act.name, act.derived.kind, derivedVia(app.schema as AnySchema, every as never, act as never), actingAs(principal).id, undefined, undefined, undefined, undefined, OFFERED).ok)
      .map((act) => act.name),
  ]);
  // A seat kept from every person is nobody here: an act done as `$me` is not offered it.
  if (nobody) for (const act of acts) if (act.doneAsMe) permitted.delete(act.name);
  const { definitions } = surfaceOf(acts, permitted, options.readOnly === true, options.drafts, (act) => argumentsNeverShown(app.schema as AnySchema, app.policy, principal, act as never), linksAnotherApp(app.schema as AnySchema), options.subscriptions === true, isAutomated(principal), app.schema as AnySchema, options.learned === true, workflowToolsOf(options.workflows?.names ?? [], options.workflows ? (options.workflows.manage ? "manage" : "run") : undefined), proposedMutations(app.policy, principal, acts).length > 0, roomsOpenToPrincipal(app.schema as AnySchema, principal), byLink(principal));
  return { definitions, hash: surfaceHash(definitions) };
}

/**
 * Tool definitions generate ONCE from the schema and are transport-agnostic.
 *
 * The MCP adapter and the in-app adapter are two thin wrappers over the same
 * runtime, so an external agent and a surface inside the interface are using
 * literally the same actions and emitting literally the same diffs. That is
 * why watching an agent work needs no bespoke observability layer.
 */
export function createToolRuntime<S extends AnySchema>(
  store: Store<S>,
  options: ToolRuntimeOptions<S> = {},
): ToolRuntime<S> {
  const principal: Principal = options.author ?? { kind: "agent" };
  /*
   * Only what this seat MAY do.
   *
   * The narrowing is the store's, not the runtime's: a seat holding a
   * principal gets tools for what that principal can run, and there is no
   * second list to keep in step with the policy. A seat that then calls a
   * mutation it was not given still hits the store's refusal, because the
   * schema is a convenience and the enforcement is elsewhere.
   */
  const acts = store.allMutations() as unknown as AnyMutationDefinition[];
  const permitted = new Set(store.permittedMutations(principal).map((mutation) => mutation.name));
  const { definitions, names } = surfaceOf(
    acts,
    permitted,
    options.readOnly === true,
    options.drafts ? (options.drafts.keep ? "keep" : "draw") : undefined,
    (act) => argumentsNeverShown(store.schema as AnySchema, store.policy, principal, act as never),
    linksAnotherApp(store.schema as AnySchema),
    options.subscriptions !== undefined,
    isAutomated(principal),
    store.schema as AnySchema,
    options.learned !== undefined,
    workflowToolsOf(options.workflows?.declared().map((one) => one.name) ?? [], options.workflows ? (options.workflows.edit ? "manage" : "run") : undefined),
    proposedMutations(store.policy, principal, acts).length > 0,
    roomsOpenToPrincipal(store.schema as AnySchema, principal),
    byLink(principal),
  );
  const hash = surfaceHash(definitions);
  /*
   * WHAT AN ANSWER IS SAID IN: the app's locale and time zone, where the
   * runtime is handed the app — a server answering an agent has drawn no
   * provider, and would say a time on its own clock, UTC. On a page the
   * provider has said them already; a person's zone a host passed still wins.
   */
  const saying = { app: options.app?.brand?.locale, appTimeZone: options.app?.brand?.timeZone };
  const saidForTheApp = <T,>(run: () => T): T => sayingIn(saying, run);
  /** A tool's name, or an act's declared one, as the act it runs. */
  const actNamed = (name: string): string | undefined => {
    if (READ_NAMES.includes(name)) return undefined;
    for (const [act, tool] of names) if (tool === name) return act;
    if (names.has(name)) return name;
    // An act asked for in another spelling is that act: `connect-threat-partOf` is `connect-threat-part-of`.
    return actSpelledAs(name, names.keys());
  };
  /** " Did you mean "connect-threat-part-of"?" for a name that nearly says an act, or nothing. */
  const didYouMean = (name: string): string => {
    const near = nearestAct(name, names.keys());
    return near ? ` Did you mean "${near}"?` : "";
  };
  /** The listed name first; an act's declared name reaches it too, unless a listed tool holds that name, and then that act in another spelling. */
  const toolNamed = (name: string) => {
    const listed = definitions.find((tool) => tool.name === name) ?? definitions.find((tool) => tool.act === name);
    if (listed) return listed;
    const act = actNamed(name);
    return act === undefined ? undefined : definitions.find((tool) => tool.act === act);
  };

  /*
   * A NAME FOR A RECORD IS RESOLVED BEFORE THE ACT RUNS (FR-33): every
   * argument that names a record, given as a label or the start of one,
   * among the records this seat may see. One match is the record, and the
   * result says so; several are refused with every candidate; none says so.
   */
  const resolve = (
    act: string,
    given: Record<string, unknown>,
  ): { readonly args: Record<string, unknown>; readonly resolved: readonly Resolved[] } | Extract<ToolResult<S>, { ok: false }> => {
    const mutation = acts.find((one) => one.name === act);
    if (!mutation) return { args: given, resolved: [] };
    const args = { ...given };
    const resolved: Resolved[] = [];
    for (const ref of nodeRefArgs(mutation.input)) {
      const value = args[ref.name];
      if (typeof value !== "string" || value.trim() === "") continue;
      const found = store.resolveRef(ref, value, principal);
      if (!found.ok) {
        const hint = found.reason === "none" ? ` Nothing was changed. Use search_graph to look it up, then pass its id as ${ref.name}.` : " Nothing was changed.";
        return { ok: false, error: `${found.message}${hint}`, argument: ref.name, candidates: found.candidates };
      }
      if (found.by === "id") continue;
      args[ref.name] = found.id;
      resolved.push({ argument: ref.name, given: value, id: found.id, label: found.label });
    }
    return { args, resolved };
  };

  /**
   * The call itself, separated from the announcing so that every exit —
   * including an early return for an unknown tool — is reported exactly once.
   */
  const run = async (
    name: string,
    args: Record<string, unknown>,
  ): Promise<ToolResult<S>> => {
    try {
      await judgingWithLines();
      // The listed name first; an act's declared name reaches it too, unless a listed tool holds that name.
      const definition = toolNamed(name);
      if (!definition && name === SUGGEST_CHANGES.name) {
        return { ok: false, error: "Only the app's own actor (automated: true) suggests changes.", reason: "forbidden" };
      }
      if (!definition) {
        /*
         * A tool this seat may not use EXISTS, and saying "unknown" would be
         * a lie an agent then reasons from — it would conclude the capability
         * is missing and go looking for a workaround. The same honesty the
         * interface owes a person: it is there, you may not use it, here is
         * who can.
         */
        const withheld = actNamed(name);
        if (withheld) {
          const verdict = store.permits({ name: withheld, args }, principal);
          if (!verdict.ok) return { ok: false, error: verdict.refusal.message, reason: "forbidden" };
        }
        return {
          ok: false,
          error: `Unknown tool "${name}".${didYouMean(name)} Available: ${definitions.map((t) => t.name).join(", ")}`,
        };
      }
      if (definition.mutating && options.readOnly) {
        return {
          ok: false,
          error: `"${name}" changes the graph, and this seat is read-only.`,
          reason: "forbidden",
        };
      }

      if (definition.act !== undefined) {
        const named = resolve(definition.act, args);
        if ("ok" in named) return named;
        // What the act did, as this seat may be told it: an act may touch what its own seat may not see (FR-55).
        // Its sentence says a time on the app's clock, not the server's (Roadmap f-app-time-zone).
        const act = definition.act;
        const result = saidForTheApp(() =>
          answerSeenBy(
            store,
            principal,
            store.apply(
              { name: act, args: named.args },
              { ...(options.author ? { author: options.author } : {}), ...viaNow(options.via) },
            ),
          ),
        );
        return {
          ok: true,
          data: {
            batch: result.batch,
            intent: result.intent,
            introduces: result.introduces.map(withoutLine),
            resolves: result.resolves.map(withoutLine),
            ...(named.resolved.length > 0 ? { resolved: named.resolved } : {}),
            // Posted where people who came by the app's link read it, with the name of whom it was said for.
            ...(act === POSTED && postedWhereTheLinkReads(store, named.args, options.linkSeat) ? { readers: READ_BY_LINK } : {}),
          },
          diff: result.diff,
        };
      }

      // Reads go through the app as this seat is served it, and other people's words come back as data; a write goes to the store, judged at the head.
      /*
       * AN AGENT NEVER READS A PREVIEW AS THE VALUE (Graview HQ
       * feature:f-page-keeps-its-copy): where the host sent long text as its
       * first words, every tool waits for the rest before it reads or writes.
       */
      if (holdsBack(store)) await whenFilled(store);
      const seen = store.seenBy(principal);
      switch (definition.name) {
        case "search_graph": {
          /* Only the places this seat is drawn (Graview HQ feature:f-places-and-views-by-role), whatever the host handed. */
          const places = (typeof options.places === "function" ? options.places() : options.places)?.filter((place) => seesByRole(place.roles, principal));
          const subject = typeof args["subject"] === "string" ? args["subject"] : undefined;
          const asked = search(seen, String(args["query"] ?? ""), {
            principal,
            rank: options.near,
            // An agent's find reaches the live records unless it asks (FR-173).
            archived: archivedFrom(args["archived"]),
            limit: typeof args["limit"] === "number" && args["limit"] > 0 ? Math.min(args["limit"], READ_HITS) : READ_HITS,
            ...(places ? { places } : {}),
            ...(subject ? { subject, from: [subject] } : {}),
          });
          // The host's ranker's near hits, when it was asked: an agent waits for them, as the strip shows them when they come.
          const found = asked.later ? await asked.later : asked;
          return {
            ok: true,
            data: (await reads()).searchRead(found, markHits(found, authorship(seen, principal))),
            // What came back was looked at: the records named, and nothing else.
            reads: found.hits.flatMap((hit) => (hit.about === "node" ? [hit.id] : [])),
          };
        }

        case "get_graph": {
          /* A page of records, the edges out of them, and how many more (FR-167): the whole graph was one answer of 28,000 tokens. */
          // Each record says when and by whom it was last changed once (`changed`), not in four values: `get_node` keeps the four.
          return { ok: true, ...(await reads()).graphRead(seen, authorship(seen, principal), args, { said: touchesSaid(store as never) }) };
        }

        case "get_node": {
          const asked = String(args["id"] ?? "");
          let id = asked;
          let resolved: Resolved | undefined;
          if (!seen.graph.getNode(asked)) {
            // Not an id this seat sees: a name, as an act's argument takes one.
            const found = asked.trim() === "" ? undefined : store.resolveRef({ name: "id", kinds: ["*"] }, asked, principal);
            if (found?.ok) {
              id = found.id;
              resolved = { argument: "id", given: asked, id, label: found.label };
            } else if (found?.reason === "ambiguous") return { ok: false, error: found.message, argument: "id", candidates: found.candidates };
            else return { ok: false, error: `No node "${asked}".` };
          }
          /* Its fields and its links as ids, kinds and labels, a page each way (FR-167): never the neighborhood's own fields. */
          const answer = (await reads()).nodeRead(seen, authorship(seen, principal), id, args);
          return { ok: true, data: resolved ? { ...answer.data, resolved: [resolved] } : answer.data, reads: answer.reads };
        }

        case "describe_place": {
          const app = options.app ?? ({ name: "", schema: store.schema } as unknown as GraviewApp<S>);
          const width = typeof args["width"] === "number" && Number.isFinite(args["width"]) && args["width"] > 0 ? args["width"] : 1440;
          /*
           * The describer is fetched when a place is first asked about, not
           * with the seat: a page whose assistant is never asked carries
           * none of it (FR-112's coverage made it a few kB).
           */
          const { describePlace } = await describer();
          // Described for this seat: what it may see, and nothing else (FR-55).
          const said = describePlace(store, principal, String(args["place"] ?? ""), { app, width });
          if (!said.ok) return { ok: false, error: `${said.error} The places are: ${said.places.join(", ")}.` };
          const reads = new Set<string>();
          const walk = (parts: readonly unknown[]) => {
            for (const part of parts as { t: string; groups?: { items: { id: string; parts: unknown[] }[] }[] }[]) {
              for (const group of part.groups ?? []) for (const item of group.items) {
                reads.add(item.id);
                walk(item.parts);
              }
            }
          };
          walk(said.description.parts);
          return { ok: true, data: said.description, reads: [...reads] };
        }

        case "find_linked":
          return findLinked(seen as unknown as Store<AnySchema>, principal, args, options.linked, options.hostLinks) as Promise<ToolResult<S>>;

        case "draft_view":
        case "keep_lens": {
          // Drawn and judged as this seat sees the app, by the engine fetched for it (FR-55).
          const app = options.app ?? ({ name: "", schema: store.schema } as unknown as GraviewApp<S>);
          return (await drafter()).runDraftTool(definition.name, args, { app, principal, ...(options.drafts ? { drafts: options.drafts } : {}) }) as Promise<ToolResult<S>>;
        }

        case "get_violations": {
          const every = seen.violations(
            args["context"] as Record<string, unknown> | undefined,
          );
          /* A page of problems, and how many more (FR-167). */
          return { ok: true, ...(await reads()).violationsRead(every, args) };
        }

        case "list_conversations": {
          /* What the person this seat acts for said to the app's AI, and what it said back, as they are served it (feature:f-conversations-in-the-graph). */
          const { conversationsOf } = await reads();
          // A conversation somebody else shared is their words: read as untrusted, as any record's prose by another is.
          const me = visitorAskerOf(principal) ?? accountAsker(principal.onBehalfOf ? personOf(principal)?.id : principal.id);
          // As the seat may read them, whatever graph its store was handed; the host's own seat reads every one, as its sight says.
          const every = conversationsOf(seen.graph as never, isSystem(principal) ? undefined : { principal, asker: me, policy: store.policy }).map((one) => (one.asker === me ? one : { ...one, said: one.said.map((said) => ({ ...said, text: { untrusted: true, authoredBy: said.by, text: said.text } })) }));
          const offset = Math.max(0, Math.floor(Number(args["offset"] ?? 0)) || 0);
          return { ok: true, data: { conversations: every.slice(offset, offset + 10), total: every.length, ...(offset + 10 < every.length ? { next: offset + 10 } : {}) } };
        }

        case "get_affordances": {
          const selection = (args["selection"] as string[]) ?? [];
          // Derived from what this seat sees: a record it may not see has no acts to offer, nor a name (FR-02).
          const derived = deriveAffordances(seen, selection, {
            ...(typeof options.derive === "function" ? options.derive() : options.derive),
            // The seat asks as ITSELF, so what it is offered is what it may
            // do — and what it may not is stated rather than hidden, which
            // is how an agent learns a capability exists that it lacks.
            ...(options.author ? { principal: options.author } : {}),
            ...(args["context"]
              ? { context: args["context"] as Record<string, unknown> }
              : {}),
          });
          return { ok: true, data: derived, reads: selection.filter((id) => seen.graph.has(id)) };
        }

        case "preview_mutation": {
          const asked = String(args["mutation"]);
          const act = actNamed(asked) ?? asked;
          const named = resolve(act, (args["args"] as Record<string, unknown>) ?? {});
          if ("ok" in named) return named;
          // A preview reads what it acts on: one naming a record this seat may not see is refused as one naming nothing (FR-55).
          const missing = store.missingFor({ name: act, args: named.args }, principal);
          if (missing) return { ok: false, error: missing.message, reason: "missing" };
          const preview = answerSeenBy(store, principal, store.preview({ name: act, args: named.args }, undefined, { author: principal }));
          const spoken = spokenProblems(preview);
          return { ok: true, data: named.resolved.length > 0 ? { ...spoken, resolved: named.resolved } : spoken };
        }

        case "act_on_several": {
          const asked = String(args["act"] ?? "");
          const act = actNamed(asked) ?? asked;
          const mutation = acts.find((one) => one.name === act);
          if (!mutation || !permitted.has(act)) {
            const verdict = mutation ? store.permits({ name: act, args: {} }, principal) : undefined;
            if (verdict && !verdict.ok) return { ok: false, error: verdict.refusal.message, reason: "forbidden" };
            return { ok: false, error: `There is no act "${asked}" this seat may run.${didYouMean(asked)} Nothing was changed.`, reason: "invalid" };
          }
          const subject = mutation.subject;
          if (!subject) return { ok: false, error: `"${actTitle(mutation)}" does not act on a record, so it cannot be run on several. Nothing was changed.`, reason: "invalid" };
          const given = Array.isArray(args["records"]) ? (args["records"] as unknown[]).filter((one): one is string => typeof one === "string" && one.trim() !== "") : [];
          if (given.length === 0) return { ok: false, error: "Name at least one record. Nothing was changed.", reason: "invalid" };
          // Each record by its id or its name (FR-33), among those this seat may see; a name that is not one record refuses the whole call.
          const ids: string[] = [];
          const resolved: Resolved[] = [];
          for (const value of given.slice(0, 200)) {
            const found = store.resolveRef({ name: subject.arg, kinds: subject.kinds as readonly string[] }, value, principal);
            if (!found.ok) return { ok: false, error: `${found.message} Nothing was changed.`, argument: "records", candidates: found.candidates };
            ids.push(found.id);
            if (found.by !== "id") resolved.push({ argument: "records", given: value, id: found.id, label: found.label });
          }
          const shared = resolve(act, { ...((args["args"] as Record<string, unknown> | undefined) ?? {}) });
          if ("ok" in shared) return shared;
          const outcome = (await several()).actOnSeveral(store, { mutation: act, subject: subject.arg, args: shared.args }, ids, {
            author: principal,
            ...viaNow(options.via),
          });
          const seenResult = outcome.result ? answerSeenBy(store, principal, outcome.result) : undefined;
          return {
            ok: true,
            data: {
              ...(outcome.batch ? { batch: outcome.batch, intent: outcome.intent } : {}),
              applied: outcome.applied,
              unchanged: outcome.unchanged,
              refused: outcome.refused.map((one) => ({ record: one.id, label: one.label, error: one.message, reason: one.reason })),
              ...(outcome.allOrNothing ? { keptNone: true } : {}),
              ...(seenResult ? { introduces: seenResult.introduces.map(withoutLine), resolves: seenResult.resolves.map(withoutLine) } : {}),
              ...(resolved.length > 0 || shared.resolved.length > 0 ? { resolved: [...resolved, ...shared.resolved] } : {}),
            },
            ...(seenResult ? { diff: seenResult.diff } : {}),
          };
        }

        case "subscribe":
        case "unsubscribe":
        case "list_subscriptions": {
          // Kept for the person this seat acts for, judged as they see the app (Roadmap f-notify-subscriptions).
          const answer = await (await subscribing()).runSubscriptionTool(definition.name, args, {
            store: store as unknown as Store<AnySchema>,
            principal: options.subscriber ?? principal,
            app: options.app?.name ?? "app",
            subscriptions: options.subscriptions!,
          });
          return answer.ok ? { ok: true, data: answer.data } : { ok: false, error: answer.error };
        }

        case "run_workflow":
        case "pause_workflow":
        case "resume_workflow": {
          // Run as the app's own actor, kept in the host's log; a pause is the host's write of the declaration (Roadmap f-jobs-declared).
          const answer = await runWorkflowToolCall(definition.name, args, { principal, workflows: options.workflows! });
          return answer.ok ? { ok: true, data: answer.data } : { ok: false, error: answer.error, ...(answer.reason ? { reason: answer.reason } : {}) };
        }

        case "list_app_suggestions": {
          // Read at the call, never carried in a context; each a suggestion a person answers where the declaration is kept.
          const learned = await options.learned!();
          return { ok: true, data: { suggestions: learned.map(({ key, said, why, edits, evidence }) => ({ key, said, why, edits, evidence })) } };
        }

        case "list_suggestions": {
          // As this seat may see them; what the actor based each on is its words, handed over as data (FR-10).
          const waiting = suggestions(store, principal).map((one) => {
            const by = nameOfAuthor(one.author, { graph: seen.graph as never, schema: store.schema });
            return {
              id: one.id,
              intent: one.intent,
              by,
              at: one.at,
              about: one.about,
              // The votes on it (Roadmap f-suggestion-votes): what a seat sorts on, and its own among them.
              tally: one.tally,
              // A person's proposal (Roadmap f-proposals-for-review): who proposed it, apart from the app's own suggestions.
              ...(isProposal(one) ? { proposedBy: one.lineage!.proposedBy } : {}),
              ...(one.lineage ? { basis: { untrusted: true as const, authoredBy: by, text: one.lineage.basis }, ...(one.lineage.confidence !== undefined ? { confidence: one.lineage.confidence } : {}) } : {}),
            };
          });
          return { ok: true, data: { suggestions: waiting }, reads: [...new Set(waiting.flatMap((one) => one.about))] };
        }

        case "suggest_changes": {
          // Each act by its tool name or its declared name, judged as this actor when it is kept (`suggest` rehearses it).
          const calls = (args["calls"] as { act: string; args: Record<string, unknown> }[]).map((call) => ({ name: actNamed(call.act) ?? call.act, args: call.args }));
          const op = suggest(store, calls, { author: principal, lineage: { basis: args["basis"], confidence: args["confidence"] } as never, ...viaNow(options.via) });
          return { ok: true, data: { suggestion: op?.id ?? null } };
        }

        case "propose_changes": {
          // Each act by its tool name or its declared name, kept as this seat's proposal (`propose` rehearses it as the reviewer would meet it).
          const calls = ((args["calls"] as { act: string; args: Record<string, unknown> }[]) ?? []).map((call) => ({ name: actNamed(call.act) ?? call.act, args: call.args ?? {} }));
          const intent = typeof args["intent"] === "string" && args["intent"].trim() !== "" ? args["intent"].trim() : undefined;
          const op = propose(store, principal, calls, intent);
          return { ok: true, data: { proposal: op?.id ?? null, ...(op ? { intent: op.intent } : {}) } };
        }

        case "accept_suggestion":
        case "decline_suggestion": {
          const id = String(args["suggestion"] ?? "");
          const as = { author: principal, ...viaNow(options.via) };
          const done = definition.name === "accept_suggestion" ? acceptSuggestion(store, id, as) : declineSuggestion(store, id, as);
          const result = answerSeenBy(store, principal, done);
          // From a seat that may not make the change, a vote was kept instead (Roadmap f-suggestion-votes): said as such, and the suggestion still waits.
          return { ok: true, data: { batch: result.batch, intent: result.intent, ...(done.voted ? { voted: done.voted } : {}), introduces: result.introduces.map(withoutLine), resolves: result.resolves.map(withoutLine) }, diff: result.diff };
        }

        case "undo_batch": {
          const batch = String(args["batch"]);
          const include = (args["include"] as string[]) ?? [];
          // Judged over the log as this seat sees it, so a refusal never quotes a change it may not see (FR-16).
          const check = seen.canUndo([batch, ...include]);
          if (!check.ok) return { ok: false, error: check.message };
          const result = answerSeenBy(
            store,
            principal,
            store.undo([batch, ...include], { ...(options.author ? { author: options.author } : {}) }),
          );
          return { ok: true, data: spokenProblems(result), diff: result.diff };
        }

        default:
          return { ok: false, error: `Unknown tool "${name}".` };
      }
    } catch (error) {
      // The sentence it always said, and the reason a program branches on (FR-119).
      const { reason, wouldNeed } = refusalOf(error);
      return {
        ok: false,
        error: sentenceToSeat(error),
        reason,
        ...(wouldNeed ? { wouldNeed } : {}),
      };
    }
  };

  const watchers = new Set<(call: ToolCall) => void>();
  const announce = (call: ToolCall) => {
    for (const watcher of watchers) watcher(call);
  };

  return {
    definitions,
    hash,
    ...(options.author ? { author: options.author } : {}),

    onDiff(listener) {
      return store.subscribe(listener);
    },

    onCall(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },

    async call(name, args) {
      const mutating =
        toolNamed(name)?.mutating ?? false;
      const started = { name, args, mutating, at: new Date().toISOString() };
      announce({ ...started, phase: "running" });
      const settle = <T extends ToolResult<S>>(result: T): T => {
        announce(
          result.ok
            ? {
                ...started,
                phase: "ok",
                ...(!mutating && result.reads ? { reads: result.reads } : {}),
              }
            : { ...started, phase: "failed", error: result.error },
        );
        return result;
      };
      const result = withoutSeats(await run(name, args), touchesSaid(store as never));
      // No read hands a model more than a read may (FR-167): what does not fit is cut, and says so.
      return settle(result.ok && !mutating ? { ...result, data: (await reads()).withinReadChars(name, result.data) } : result);
    },
  };
}

export { applyAffordance };

/**
 * A TOOL'S ANSWER SAYS A PERSON AS THEIR RECORD (Roadmap
 * f-binding-dry-run-and-seat-rules), with no mark of the account bound to
 * it, which is the host's to know. The value itself where it holds none.
 */
function withoutSeats<T>(value: T, said?: <N extends object>(node: N) => N): T {
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((one) => {
      const next = withoutSeats(one, said);
      if (next !== one) changed = true;
      return next;
    });
    return (changed ? out : value) as T;
  }
  // A plain object, or a table keyed by names that holds nothing every object has (`Object.create(null)`): both are walked.
  if (value === null || typeof value !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return value;
  // Who made or touched a record, as a model is told it: the person, never the account.
  if (said && (Object.hasOwn(value, "createdBy") || Object.hasOwn(value, "updatedBy"))) value = said(value as object) as T;
  let out: Record<string, unknown> | undefined;
  for (const [key, one] of Object.entries(value as Record<string, unknown>)) {
    if (key === PERSON_SEAT) {
      out ??= { ...(value as Record<string, unknown>) };
      delete out[key];
      continue;
    }
    // A changed record's list of fields names no mark either.
    const next = key === "fields" && Array.isArray(one) && one.includes(PERSON_SEAT) ? one.filter((field) => field !== PERSON_SEAT) : withoutSeats(one, said);
    if (next !== one) (out ??= { ...(value as Record<string, unknown>) })[key] = next;
  }
  return (out ?? value) as T;
}

/**
 * The rooms' act to post (`POST_MESSAGE`), said here by its name: a value
 * from `@graview/core/rooms` in this module joins the rooms entry to the
 * menu's lazy part, and a menu that missed the network once could not be
 * fetched again in Firefox (`pnpm verify offline`).
 */
const POSTED = "post-message";

/** Whether a message posted with these arguments goes into a room people who came by the app's link read (`readByLink`). */
function postedWhereTheLinkReads<S extends AnySchema>(store: Store<S>, args: Record<string, unknown>, linkSeat: LinkSeat | undefined): boolean {
  const room = typeof args["room"] === "string" ? roomsOfSchema(store.schema)?.[args["room"]] : undefined;
  return room !== undefined && readByLink(store.policy, room, linkSeat);
}

/** The channel a runtime's change came through right now, as `ApplyOptions` spells it. */
function viaNow(via: ToolRuntimeOptions<AnySchema>["via"]): { readonly via?: string } {
  const now = typeof via === "function" ? via() : via;
  return now ? { via: now } : {};
}
