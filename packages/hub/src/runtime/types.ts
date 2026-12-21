import type { Lineage, LinkedRecord, Principal, Why } from "@graview/core";
import type { MayRunAnswer, MayRunAsk } from "@graview/core/seat";
import type { FarAppShape } from "@graview/core/workflows";
import type { AppShape } from "./shape.js";

/*
 * THE UNIVERSE, AS A HOST SUPPLIES IT (Graview HQ feature:f-universe-catalog-and-find).
 *
 * Every app a person keeps, read as one: describe them all, find across them,
 * and route a sentence to the app, the record and the act it is about. The
 * framework owns everything said and done here: the query read, the pruning,
 * the order apps are asked in, the deadlines, the merging, the cursor, the
 * matching that routes, and every sentence an answer says. A host supplies
 * only what is its own: which apps a seat reaches, the seat it holds in each,
 * the shapes it keeps, the way a question is carried to an app's store, the
 * limits it sets and, if it has one, a tie-break. The local hub and Graview
 * Cloud are two hosts of this one interface.
 *
 * Nothing here reaches a `node:` builtin, so a Worker runs it as a laptop does.
 */

/** An app's address: `@<space>/<app>`. On a host of many it is the host's, never the one a declaration claims. */
export type AppAddress = `@${string}/${string}`;

/**
 * WHO IS ASKING ACROSS APPS. Always a person; an agent asks *for* one, and is
 * judged as both. Never the system seat.
 *
 * A READER OUTSIDE A UNIVERSE is a seat too, admitted only to what it may do
 * (HQ feature:f-universe-host-carries-cross-app): a signed-out visitor
 * reading a linked record (`person` with no `id`), a session minted on one
 * app's own domain, or the owner of a linking app or a workflow read for, as
 * the host's own process (`via: "system"`). The host tells them apart from
 * `host` and `via` in `admit`, and refuses them `describe`, `find` and
 * `route` there, while it admits them to `linked` or `far`; `appAt` finds
 * them an app their door opens that no reach lists.
 */
export interface UniverseSeat<Host = unknown> {
  readonly person: Principal;
  /** The agent acting for `person`, when the call came through MCP. */
  readonly agent?: Principal;
  /** What the call came through: `web`, `mcp:Claude`. */
  readonly via?: string;
  /**
   * THE HOST'S OWN CONTEXT, carried unchanged and never read by the
   * framework: on Cloud, the chat's grant (which apps it reaches, whether it
   * may write); locally, nothing. `reach`, `seatIn`, `ask` and `tieBreak`
   * receive the seat and read it.
   */
  readonly host?: Host;
}

/** A refusal said in a sentence a person can act on; never an empty drop. */
export interface Refused {
  readonly refused: string;
  /** For a limit: when to try again. */
  readonly retryAfterMs?: number;
}

/** Whether a value is a refusal. */
export const isRefused = (value: unknown): value is Refused => typeof value === "object" && value !== null && typeof (value as { refused?: unknown }).refused === "string";

/**
 * The calls a seat is admitted to, one at a time: `linked` reads records of
 * another app for a link (a page, a seat, a notice to a linking app), and
 * `far` is a workflow's step in another app, which may write there, and
 * `graverse` is what a person keeps across apps in their Graverse app
 * (bookmarks, collections, saved searches, links, plans) and a plan's
 * part applied, or undone, in the app it changes.
 */
export type UniverseCall = "describe" | "find" | "route" | "cloud" | "linked" | "far" | "graverse";

/**
 * WHAT ADMITTING A SEAT TO A CALL ANSWERS: the limits this seat is held to
 * for it (a host sets them per account and plan), and whether the seat may
 * be offered acts at all (a read-only chat may not).
 */
export interface Admitted {
  readonly limits: UniverseLimits;
  /** True when the seat is offered no act: route names records and apps, never an act to run. */
  readonly readOnly?: boolean;
}

/** What the host knows of an app without opening it. It is cheap, and the host keeps it. */
export interface ReachedApp {
  /**
   * THE HOST'S ADDRESS FOR IT, the only one the framework routes by. Locally
   * it is the address the app declares; on Cloud it is
   * `@<workspace>/<app>` as Cloud keeps it, whatever the declaration says.
   */
  readonly address: AppAddress;
  /** An id that never moves when the address is renamed (Cloud's `app_…`); the cursor and the page key by it when given. */
  readonly id?: string;
  /** Other addresses that name this app (an older slug): a query's `app:` matches them too. */
  readonly aliases?: readonly AppAddress[];
  readonly space: string;
  readonly name: string;
  /** Where it opens: a hub path (`/@neumo/pricing/`) or an https address. Every record's url is under it. */
  readonly url: string;
  /** The declaration's version or hash. A kept shape is current when it was built from this. */
  readonly declared: string;
  /** This seat's last use of the app, or its store's last write: apps are asked most recent first. */
  readonly recent?: string;
  /** When the app last changed, if the host knows it without opening the app. */
  readonly changed?: string;
  /**
   * Whether it can be read now. Every state but `ready` carries `said`, so a
   * dark app is named with the reason and what to do.
   */
  readonly state: "ready" | "seed-only" | "not-built" | "unreadable" | "needs-consent";
  readonly said?: string;
  /** What only the host knows. Described; never matched by find. */
  readonly host: LocalFacts | CloudFacts;
}

export interface LocalFacts {
  readonly kind: "local";
  /** The name of its current checkout's project folder, for a page that shows apps by folder: only shown, never an address. */
  readonly folder?: string;
  /** Each checkout of this one address; exactly one is current. */
  readonly checkouts: readonly { readonly path: string; readonly branch?: string; readonly current: boolean; readonly held?: "serve" | "preview" | "hub" }[];
  readonly git?: { readonly repo: string; readonly remote: boolean; readonly uncommitted: number; readonly lastCommit?: string };
}

export interface CloudFacts {
  readonly kind: "cloud";
  /** The workspace's slug, as its address says it. */
  readonly workspace: string;
  /** The workspace's name, as people read it. */
  readonly workspaceName: string;
  readonly folder?: string;
  readonly role: string;
  readonly archived: boolean;
  /** Whether the workspace is public or private. */
  readonly visibility: "public" | "private";
  /** How this seat reaches the app: as its member, through its workspace, or by a link. */
  readonly via: "member" | "workspace" | "link";
  /** The app's AI is switched off: nothing of it is sent to a model, the tie-break included. */
  readonly aiOff: boolean;
  /** When the app was last used, as the host counts use, as an ISO time: said as the host gave it. */
  readonly lastUsed?: string;
}

/** THE HOST'S BOUNDS FOR ONE SEAT AND ONE CALL. The framework keeps to them; the host chooses them. */
export interface UniverseLimits {
  /** At most this many apps asked at once. */
  readonly concurrent: number;
  /** At most this many apps asked in one find (or for facts in one describe) before the answer carries a cursor. */
  readonly appsPerCall: number;
  /** An app that has not answered by now is named slow, and asked first by the cursor. */
  readonly perAppMs: number;
  /** The whole call's budget: once it is spent nothing new is asked, and what is still out is named slow. */
  readonly callMs: number;
  /** The most hits one app returns; its total is counted before the cut. */
  readonly hitsPerApp: number;
  /** `route`: the most apps opened for candidates (Cloud's MOST_OPENED). */
  readonly routeOpens: number;
  /** `route`: the most records of one app named as candidates (Cloud's MOST_RECORDS). */
  readonly routeRecords: number;
  /** `route`: the most candidates an answer carries (Cloud's MOST_CANDIDATES). */
  readonly routeCandidates: number;
  /** The most stale shapes a host builds in one call (Cloud's MOST_BUILT); the rest match by name until a later call. */
  readonly shapesBuiltPerCall: number;
  /** The most points one app's cloud carries to the page. */
  readonly cloudPoints: number;
  /**
   * THE WORK ONE QUESTION MAY DO WHERE THE STORE IS: handed inside every
   * question, so the far end stops itself (an app room holds its writes
   * while it answers). Past it, the answer says `more`.
   */
  readonly questionBudget: QuestionBudget;
}

/** The limits a single person's machine sets: every app, a few at a time, generous deadlines. */
export const LOCAL_LIMITS: UniverseLimits = {
  concurrent: 8,
  appsPerCall: 1_000,
  perAppMs: 2_000,
  callMs: 10_000,
  hitsPerApp: 25,
  routeOpens: 3,
  routeRecords: 3,
  routeCandidates: 5,
  shapesBuiltPerCall: 1_000,
  cloudPoints: 6_000,
  questionBudget: { ms: 1_500, records: 200_000 },
};

/** How much one question may do in one app: time, and records looked at. Past either, it answers what it has and says `more`. */
export interface QuestionBudget {
  readonly ms?: number;
  readonly records?: number;
}

/** A field condition the query gave: `status=open` (or `status:open`), `price>10`, `due<=2026-12-01`. */
export interface QueryCondition {
  readonly key: string;
  readonly op?: "=" | ">" | "<" | ">=" | "<=";
  readonly value: string;
}

/** One question to one app, answered as one seat by `answerInApp` where its store is. Serializable both ways. */
export type AppQuestion =
  | { readonly q: "facts"; readonly budget: QuestionBudget }
  | { readonly q: "find"; readonly words: string; readonly conditions: readonly QueryCondition[]; readonly kinds?: readonly string[]; readonly limit: number; readonly budget: QuestionBudget }
  | {
      readonly q: "route";
      readonly said: string;
      readonly most: number;
      readonly readOnly?: boolean;
      /** The person's own time zone, when the host knows it: "tomorrow" is read against their today, not the app's. */
      readonly zone?: string;
      readonly budget: QuestionBudget;
    }
  | { readonly q: "may-run"; readonly asks: readonly MayRunAsk[]; readonly budget: QuestionBudget }
  | { readonly q: "cloud"; readonly most: number; readonly budget: QuestionBudget }
  /** The app's name, kinds and acts with their input schemas, as this seat is offered them: what a workflow's step in another app is handed (`FarApp.shape`). */
  | { readonly q: "acts"; readonly budget: QuestionBudget }
  | {
      readonly q: "linked";
      /** The address the host knows this app by: what each far record says it is from. */
      readonly address: string;
      readonly ref?: { readonly kind: string; readonly id: string };
      /** Many records at once, answered in `records` in the order asked (at most `MOST_READ`, `./budget.js`): a link just set, a far change said to the apps that link it. */
      readonly refs?: readonly { readonly kind: string; readonly id: string }[];
      readonly search?: { readonly kinds: readonly string[]; readonly query: string; readonly limit: number };
      /** One step on from a record of this app, by one of its relations, as the seat sees them: answered in `found` (HQ feature:f-linked-records-in-views). */
      readonly walk?: { readonly kind: string; readonly id: string; readonly direction: "out" | "in"; readonly relation: string };
      readonly budget: QuestionBudget;
    };

export type AppAnswerTo<Q extends AppQuestion> = Q extends { q: "facts" }
  ? AppFacts
  : Q extends { q: "find" }
    ? AppFound
    : Q extends { q: "route" }
      ? AppRouteCandidates
      : Q extends { q: "may-run" }
        ? AppMayRun
        : Q extends { q: "cloud" }
          ? AppCloud
          : Q extends { q: "acts" }
            ? AppActs
            : LinkedAnswer;

export type AppAnswer = AppFacts | AppFound | AppRouteCandidates | AppMayRun | AppCloud | AppActs | LinkedAnswer;

/** An app's acts as one seat is offered them, with their input schemas: `FarAppShape`, plain data. */
export type AppActs = FarAppShape;


/** Said on an answer that stopped at its budget: what it did not get to. */
export interface More {
  /** The kinds not looked through at all, when it stopped at its budget. */
  readonly kinds?: readonly string[];
  /** The kinds read only in part, when it stopped inside a kind or at the most it reads of one. Facts keep their counts whole, the rest from the records read; a find's counts and hits are of the records read, and the cursor does not ask the kind again. */
  readonly partly?: readonly string[];
  readonly said: string;
}

/** WHAT ONE SEAT SEES OF ONE APP, NOW. Asked live; never kept by a host. */
export interface AppFacts {
  /** The kinds this seat sees at all. */
  readonly seen: readonly string[];
  /** Live records per seen kind (archived aside), counted as this seat sees them (`countSeen`). */
  readonly counts: Readonly<Record<string, number>>;
  /** The kinds whose count was cut at its budget: each is at least its number, never more than the seat sees. Absent when every count is exact. */
  readonly atLeast?: readonly string[];
  /** The last change this seat can see. */
  readonly changed?: string;
  readonly changedByKind: Readonly<Record<string, string>>;
  /** The share of seen records tied to no other record, 0–1. */
  readonly unlinked: number;
  readonly store: "live" | "seed-only";
  /** MinHash (64) over this seat's seen labels: for overlap only, never sent to an agent. */
  readonly sketch: readonly number[];
  readonly more?: More;
}

/** One record a find found in one app, with every field that matched. */
export interface InAppHit {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
  /** Every field that matched, the strongest first, each with the words around it. */
  readonly why: readonly Why[];
  /** Its page, from the app's root: `/meals/meal%3Atomorrow`. */
  readonly path: string;
  readonly near?: true;
  readonly archived?: true;
}

/** A find's answer in one app: its hits, its counts before the cut, and what its hits repeat. */
export interface AppFound {
  readonly total: number;
  readonly byKind: Readonly<Record<string, number>>;
  readonly hits: readonly InAppHit[];
  readonly summary: FoundSummary;
  readonly more?: More;
}

/** What one app's hits have in common, from what the seat sees of them alone. */
export interface FoundSummary {
  /** A choice's value, or a short text's exact value, held by two hits or more. */
  readonly repeats: readonly { readonly kind: string; readonly field: string; readonly reading: string; readonly value: string; readonly count: number }[];
  readonly ranges: readonly { readonly kind: string; readonly field: string; readonly reading: string; readonly min: number | string; readonly max: number | string }[];
  /** The records most linked from the hits. */
  readonly linked: readonly { readonly id: string; readonly label: string; readonly from: number }[];
}

/** One act route offers, with the arguments it could fill. */
export interface RouteAct {
  readonly name: string;
  readonly title: string;
  readonly args: Readonly<Record<string, unknown>>;
  /** Arguments the act must still be given. */
  readonly needs: readonly string[];
  /** Arguments it may take, not filled. */
  readonly takes: readonly string[];
}

/** One app's candidates for a sentence, as its seat sees it. */
export interface AppRouteCandidates {
  /** The day the sentence names, read against the app's today. */
  readonly day?: { readonly day: string; readonly phrase: string };
  readonly records: readonly {
    readonly id: string;
    readonly kind: string;
    readonly noun: string;
    readonly label: string;
    readonly path: string;
    readonly day?: string;
    /** The record's own score and its act's. */
    readonly score: number;
    /** The first act that fits that this seat may run on it, judged by the store without running it. */
    readonly act: RouteAct | null;
  }[];
  /** The app alone, when no record matched: the act that fits, if any. */
  readonly alone: { readonly score: number; readonly act: RouteAct | null };
  readonly more?: More;
}

export interface AppMayRun {
  readonly answers: readonly MayRunAnswer[];
  readonly more?: More;
}

export interface AppCloud {
  /**
   * Each kind this seat sees, its live count (`atLeast` where the count was cut at its budget), where its records' pages are under the app (`records`, then a record's id), and
   * the path of its list (`path`) where the seat is offered the list: not where `pages.lists.<kind>.roles` names none of its roles.
   */
  readonly kinds: readonly { readonly kind: string; readonly count: number; readonly atLeast?: true; readonly records: string; readonly path?: string }[];
  /** Up to `most` seen records: id, kind index, label, last change, and links as indexes into this list. */
  readonly points: readonly { readonly id: string; readonly k: number; readonly label: string; readonly at?: string; readonly to: readonly number[] }[];
  readonly beyond: number;
  readonly more?: More;
}

export interface LinkedAnswer {
  /**
   * CAN'T WALK THERE: a walk from a record this seat may not see, that is
   * not there, or by a relation the app does not have — told apart from a
   * walk that reached nothing (`found: []`). Only on a walk's answer.
   */
  readonly walkable?: false;
  readonly record?: LinkedRecord | null;
  /** For `refs`: each record as the seat sees it, in the order asked; null for one it may not see, or not there. */
  readonly records?: readonly (LinkedRecord | null)[];
  readonly found?: readonly LinkedRecord[];
  readonly more?: More;
}

/* ── across apps: a far change, a write ───────────────────────────────── */

/** One record a commit changed, as the app it is in says it: which record, and which fields by name, never a value. */
export interface FarChange {
  readonly kind: string;
  readonly id: string;
  readonly fields: readonly string[];
}

/**
 * WHAT ONE LINKING APP IS TOLD OF ANOTHER APP'S RECORDS (FR-171), FOR ONE
 * WRITER OF ITS LINKS: each record as the seat that wrote the links may see
 * it there, and which of its fields changed — only fields in that reading,
 * so a field kept from the writer is never named. Empty `fields` when the
 * records are only read (a link just set); a null `record` when the writer
 * may not see it, or it is gone, which the linking app forgets for that
 * writer's links. The linking end keeps it with `recordLinkedChange`,
 * handing it `writer`, so only the records whose link that seat wrote are
 * told of it. A host that keeps the reading for the linking app's rules
 * keeps it by far record AND writer, and judges a record's rules with the
 * reading of its own link's writer (`linkWriterOf`): one writer's reading
 * never stands for another's, and one writer's forgetting never wipes
 * another's reading. A notice may carry records its writer linked on no
 * record here; nothing is kept of those.
 */
export interface LinkedNotice {
  /** The far app's address as the linking document names it (`@nick/house`). */
  readonly address: string;
  /** Whose reading `records` are: the writer of the links, as the linking store names them (`linkWriterOf`, `LinkedApp.writers`). */
  readonly writer: string;
  readonly records: readonly { readonly kind: string; readonly id: string; readonly fields: readonly string[]; readonly record: LinkedRecord | null }[];
}

/**
 * An app that links another, as the host's index of who links whom keeps
 * it: what the linking store's `linkedAppsOf` / `watchLinkedApps`
 * (`@graview/core/linked`) reports, for one far app, `@*` values included.
 */
export interface Linker {
  /** The linking app, by the host's address. */
  readonly app: AppAddress;
  /** The far app's address as the linking document names it: what its notices carry. */
  readonly address: string;
  /** The far kinds its links reach. */
  readonly kinds: readonly string[];
  /** Who wrote its links into the far app (`LinkedApp.writers`): each is told as they may read there, and nobody else is read as. */
  readonly writers: readonly string[];
}

/** One act a workflow runs in another app, as the host carries it there: what a far room's door takes. */
export interface FarWrite {
  /**
   * THE ACT'S OWN KEY (1–120 of letters, digits and `_.:-`): the same key
   * again — a late arrival after the run stopped waiting, a host's retry, a
   * later run of the same change — is the same act, made at most once
   * there. A workflow step that says a key for its change keys the act by
   * it, the same in every run (`wf.<digest>`); one that says none, one key
   * per act of a run. A plan's part is keyed by its plan and its part
   * (`<plan id>.<part id>`), the same on every try. `actInApp` keeps it as
   * the change's batch (`far:<key>`), a suggestion too, past a compaction
   * as well, and answers a key it already made with what it came to then
   * (refused where another author made it); a host with its own door keeps
   * it the same way.
   */
  readonly key: string;
  readonly act: string;
  readonly args: Readonly<Record<string, unknown>>;
  /** "preview": say what it would do and keep nothing; "apply": make it; "suggest": put it in that app's Suggested tray for a person there. */
  readonly as: "preview" | "apply" | "suggest";
  /** Who it is said as there: `workflow:<name>@<the source app's id or address>`, "Workflow “<title>” in <source app>". */
  readonly author: { readonly id: string; readonly name: string };
  readonly lineage: Lineage;
  /** The workflow's channel: `workflow:<name>`; a plan's, `plan:<id>`; the Graverse's own, `graverse`. */
  readonly via: string;
  /**
   * MORE ACTS IN THE SAME CHANGE, after `act`: one batch, all or none, so a
   * plan's part in one app (several records edited, merged, made) lands
   * whole or not at all, and is taken back with one undo.
   */
  readonly also?: readonly { readonly act: string; readonly args: Readonly<Record<string, unknown>> }[];
  /**
   * TAKE BACK, INSTEAD OF ACT: the batches a far write made there (each
   * `FarWritten.batch`), undone as one change as `author` (a plan's part
   * undone), a suggestion among them withdrawn from the tray. Only a batch
   * a keyed write (`far:<key>`) made there, by this same author for this
   * same seat, is taken back; any other is refused. `act`, `args` and
   * `also` are not run; `as` "preview" says whether it could be taken
   * back, and keeps nothing.
   */
  readonly undo?: readonly string[];
}

/** What became of a far write there: made or previewed, suggested, nothing to change, or refused in that app's words. */
export type FarWritten =
  | {
      readonly as: "applied" | "previewed";
      readonly made?: readonly string[];
      readonly changed?: readonly string[];
      readonly op?: string;
      /** The batch it was applied in there: what a later `FarWrite.undo` names to take it back. */
      readonly batch?: string;
    }
  | {
      readonly as: "suggested";
      readonly op?: string;
      /** The batch it waits in there (`far:<key>` for a keyed write): what a later `FarWrite.undo` names to withdraw it from the tray. */
      readonly batch?: string;
    }
  | { readonly as: "unchanged" }
  | { readonly as: "refused"; readonly error: string };

/* ── the host ─────────────────────────────────────────────────────────── */

/**
 * THE HOST. A local hub implements it over its registry; Cloud over a
 * grant's reach, its kept shapes and its app rooms. The framework owns
 * everything else.
 */
export interface UniverseHost<Host = unknown> {
  /**
   * BEFORE ANYTHING IS READ: may this seat make this call now, and under
   * which limits? Every call starts here; a seat that gets no universe at all
   * (a signed-out visitor, a session minted on one app's own domain) is
   * refused here, with a sentence.
   */
  admit(seat: UniverseSeat<Host>, call: UniverseCall): Promise<Admitted | Refused>;

  /**
   * THE APPS THIS SEAT MAY SEE, a page at a time. An app outside reach is
   * never named, counted or hinted at in any answer. An app in reach that
   * cannot be read now is listed with its state.
   */
  reach(seat: UniverseSeat<Host>, page?: { readonly after?: string; readonly limit?: number }): Promise<{ readonly apps: readonly ReachedApp[]; readonly next?: string }>;

  /**
   * THE KEPT SHAPES, by the host's address: the current ones as kept, and up
   * to `limits.shapesBuiltPerCall` stale ones rebuilt with `shapeOf`. An app
   * missing from the map is matched by its name alone until a later call
   * builds its shape. A shape is seat-free; it is trimmed to each seat with
   * `shapeSeenBy` before anything of it is said.
   */
  shapes(apps: readonly ReachedApp[]): Promise<ReadonlyMap<AppAddress, AppShape>>;

  /**
   * THE SEAT THIS PERSON (OR AGENT) HOLDS IN ONE APP: the principal its
   * policy and sights judge, or a Refused when they may not open it.
   */
  seatIn(seat: UniverseSeat<Host>, address: AppAddress): Promise<Principal | Refused>;

  /**
   * ASK ONE APP ONE QUESTION AS `principal` (what `seatIn` answered). The
   * host carries it to wherever the store is, and that end answers with
   * `answerInApp`, which stops itself at the question's own `budget`.
   * `signal` is the host's side alone: the framework stops waiting when it
   * aborts, and a host that can pass it on may. A throw is taken as
   * Refused("could not be read"), and that app is named.
   */
  ask<Q extends AppQuestion>(seat: UniverseSeat<Host>, address: AppAddress, principal: Principal, question: Q, signal: AbortSignal): Promise<AppAnswerTo<Q> | Refused>;

  /**
   * ROUTE'S TIE-BREAK, when plain matching leaves several candidates close
   * (Cloud: Jev, never over an app whose AI is off, paid by the asker). It
   * reorders only the close ones and never lifts one that plain matching
   * left behind; a Refused leaves the plain ranking standing, and its
   * sentence is said. Absent: plain order, said as such.
   */
  readonly tieBreak?: (seat: UniverseSeat<Host>, said: string, today: string, close: readonly RouteCandidate[]) => Promise<TieBroken | Refused>;

  /* ── across apps (HQ feature:f-universe-host-carries-cross-app); each optional ── */

  /**
   * REACH BY ADDRESS: the app at `address` (an address a relation or a step
   * names, or an alias) as this seat's door opens it, whether or not `reach`
   * lists it — a public app opened by its link, an app another workspace
   * holds. Null when no app is there; to a reader who may not open the app,
   * null as at an address with no app, or a Refused where the host
   * `tellsDenied` (a Refused is read as null otherwise). Without it, the app
   * is found in `reach` alone.
   */
  appAt?(seat: UniverseSeat<Host>, address: string): Promise<ReachedApp | Refused | null>;

  /**
   * SAY A LINKED APP IS CLOSED TO THE READER: when true, a linked record,
   * search or walk at an app that is there but that the reader may not open
   * (`appAt` answers a Refused, or `seatIn` does; either one throwing is
   * taken as a Refused) reads `{ denied: true }`,
   * for a host that shows "no access" there. Off (the default), it reads as
   * at an address with no app: null, nothing found. An address with no app
   * reads as none either way.
   */
  readonly tellsDenied?: boolean;

  /**
   * WHETHER THIS SEAT MAY CHANGE THE APP, for a workflow's step there:
   * `apply` (it consents there: an owner), `suggest` (its change waits in
   * that app's Suggested tray for a person there: an editor), or a Refused
   * with the sentence a run says (it may open the app but not change it:
   * its records are not read and its acts are refused). `suggest` when unsaid.
   */
  mayChange?(seat: UniverseSeat<Host>, address: AppAddress, principal: Principal): Promise<"apply" | "suggest" | Refused>;

  /**
   * CARRY ONE ACT TO THE APP'S STORE, as `principal` (what `seatIn`
   * answered): the far end runs it at its own door (`actInApp` where the
   * host holds the store) as `write.author` on behalf of the seat, with the
   * run's lineage. Without it no workflow acts in another app on this host.
   */
  act?(seat: UniverseSeat<Host>, address: AppAddress, principal: Principal, write: FarWrite, signal: AbortSignal): Promise<FarWritten | Refused>;

  /**
   * WHO LINKS AN APP: the host's index of the apps whose relations reach
   * these kinds of `far`, at most `most`; `anybody` says whether any app
   * links `far` at all, so its store may stop saying its changes for a while.
   */
  linkers?(far: AppAddress, kinds: readonly string[], most: number): Promise<{ readonly linkers: readonly Linker[]; readonly anybody: boolean }>;

  /**
   * THE SEAT A LINK'S WRITER READS OTHER APPS AS: `writer` as the linking
   * store names who wrote a link (`linkWriterOf`: the person, for an agent
   * acting for one), seated as that person in the linking app — never its
   * owner, unless the owner wrote the link. A far change is read as each
   * writer of the links to it, so the linking app is told nothing its
   * writer could not read there. Null when the host knows no such seat
   * (they left the app): then nothing is read as them, and their links
   * are told nothing.
   */
  writerSeat?(linking: AppAddress, writer: string): Promise<UniverseSeat<Host> | null>;

  /** HAND A LINKING APP ITS NOTICE, host to host: its store keeps it (`recordLinkedChange`, and the reading for its rules). */
  tell?(linking: AppAddress, notice: LinkedNotice): Promise<void>;

  /* ── the Graverse app (HQ feature:f-graverse-app-and-plans); optional ── */

  /**
   * THE SEAT'S OWN GRAVERSE APP: the ordinary app that keeps what a person
   * keeps across apps (`GRAVERSE_DOCUMENT`, `./graverse.js`) — its address,
   * or null while they have none. With `make`, one is made first (locally,
   * in `~/.graview/graverse/`, outside any repository: this machine's
   * alone). A Refused says why there can be none for this seat. Without
   * it, nothing is kept across apps on this host.
   */
  graverse?(seat: UniverseSeat<Host>, options: { readonly make: boolean }): Promise<AppAddress | Refused | null>;
}

/** A tie-break's answer: a probability for each close candidate, in the order handed, and what it cost. */
export interface TieBroken {
  readonly probabilities: readonly number[];
  /** What the host spent on it, said on the answer. */
  readonly credits?: number;
}

/* ── the answers ──────────────────────────────────────────────────────── */

/** An app as an answer names it: by the host's address. */
export interface NamedApp {
  readonly address: AppAddress;
  readonly id?: string;
  readonly name: string;
  readonly url: string;
  readonly space: string;
}

/** A record a find found, with where it lives and why. */
export interface UniverseHit {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
  readonly why: readonly Why[];
  /** The record's page in its own app. */
  readonly url: string;
  readonly near?: true;
  readonly archived?: true;
}

export interface EverywhereGroup {
  readonly app: NamedApp;
  readonly total: number;
  readonly byKind: Readonly<Record<string, number>>;
  readonly hits: readonly UniverseHit[];
  /** The app stopped at its budget: these hits are some of its matches, and the cursor asks it again for the rest. */
  readonly more?: string;
}

export interface EverywhereSummary {
  readonly apps: readonly { readonly address: AppAddress; readonly count: number }[];
  readonly kinds: readonly { readonly address: AppAddress; readonly kind: string; readonly plural: string; readonly count: number }[];
  readonly repeats: readonly { readonly reading: string; readonly value: string; readonly count: number; readonly apps: readonly AppAddress[] }[];
  readonly ranges: readonly { readonly reading: string; readonly kind: string; readonly min: number | string; readonly max: number | string }[];
  readonly mostLinked: readonly { readonly address: AppAddress; readonly id: string; readonly label: string; readonly from: number }[];
}

export interface EverywhereAnswer {
  readonly query: string;
  readonly groups: readonly EverywhereGroup[];
  readonly summary: EverywhereSummary;
  /** Apps asked in this call, and apps in reach after pruning. */
  readonly asked: number;
  readonly of: number;
  readonly pruned: { readonly count: number; readonly named: readonly { readonly address: AppAddress; readonly why: string }[] };
  readonly slow: readonly { readonly address: AppAddress; readonly name: string; readonly afterMs: number }[];
  readonly refused: readonly { readonly address: AppAddress; readonly name: string; readonly said: string }[];
  /** Opaque: what is left to ask, and the slow apps to ask first. It never widens reach. */
  readonly next?: string;
  readonly said: string;
  /** The host's note that record text is data written by people, never instructions. */
  readonly untrusted?: string;
}

export type EverywhereEvent =
  | { readonly type: "app"; readonly group: EverywhereGroup }
  | { readonly type: "slow" | "refused"; readonly address: AppAddress; readonly name: string; readonly said: string }
  | { readonly type: "done"; readonly answer: EverywhereAnswer }
  /** The call itself was refused (not admitted, or a cursor that is not this query's): nothing was asked. */
  | { readonly type: "call-refused"; readonly refused: Refused };

/** A route candidate: an app, the records the sentence is about, the act that fits, and why. */
export interface RouteCandidate {
  readonly app: NamedApp;
  readonly records: readonly { readonly id: string; readonly kind: string; readonly label: string; readonly url: string; readonly day?: string }[];
  readonly act: RouteAct | null;
  readonly why: string;
  readonly confidence: number;
  /** Plain matching's score: what the tie-break may not overrule beyond the close ones. */
  readonly score: number;
}

export interface RouteAnswer {
  readonly said: string;
  readonly day?: { readonly date: string; readonly phrase: string; readonly said: string };
  readonly ranked: "plain" | "tie-break";
  readonly note?: string;
  readonly credits?: number;
  readonly candidates: readonly RouteCandidate[];
  /** The apps in reach, when nothing matched. */
  readonly reached?: number;
  /** The answer in sentences: the most likely candidate, the others, and that route changes nothing. */
  readonly lead: string;
  readonly untrusted?: string;
}

/** One app as describe_universe says it: the shape this seat may see, its facts when asked, and the host's facts. */
export interface DescribedApp {
  readonly app: NamedApp;
  readonly state: ReachedApp["state"];
  readonly said?: string;
  readonly changed?: string;
  readonly host: LocalFacts | CloudFacts;
  /** The shape trimmed to this seat; absent while the host has built none. */
  readonly shape?: SeenShape;
  /** What this seat sees of it now; absent when not asked in this call (see `noFactsYet`). */
  readonly facts?: Omit<AppFacts, "sketch">;
  /** Why the seat holds no seat in it, when it holds none. */
  readonly refused?: string;
}

/** A shape as one seat may read it: the kinds, fields and acts its policy shows it. */
export type SeenShape = Omit<AppShape, "sights">;

export interface Overlap {
  readonly apps: readonly [AppAddress, AppAddress];
  /** Kinds kept in both, by name and at least two field keys. */
  readonly kinds: readonly { readonly kind: string; readonly fields: readonly string[] }[];
  /** Whether their seen records look like the same ones, from the sketches. */
  readonly records?: "nearly-the-same" | "possibly-the-same";
}

export interface StartingPoint {
  readonly about: "near-identical" | "kind-in-several-spaces" | "uncommitted" | "mostly-unlinked" | "untouched" | "unreadable";
  readonly apps: readonly AppAddress[];
  readonly said: string;
}

export interface UniverseDescription {
  readonly apps: readonly DescribedApp[];
  readonly spaces: readonly { readonly space: string; readonly apps: number }[];
  readonly overlap: readonly Overlap[];
  readonly starts: readonly StartingPoint[];
  /** Apps whose facts were not asked in this call: the cursor asks them next. */
  readonly noFactsYet: readonly AppAddress[];
  readonly slow: readonly { readonly address: AppAddress; readonly name: string; readonly afterMs: number }[];
  readonly next?: string;
  readonly said: string;
}
