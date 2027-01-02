// A store served takes typing together whichever entry served it — `graview serve` and `graview preview` reach it through the CLI, not the main entry (Roadmap f-collab-text).
// What only a server serves a seat through (`@graview/core/serving`): every store this opens or serves can serve every seat.
import "@graview/core/serving";
import "@graview/core/typing";
import {
  AUTHOR_KINDS,
  tickEachSightFlip,
  foldPresence,
  mayLeadDeck,
  memorySubscriptions,
  memoryViews,
  nextExpiry,
  PRESENCE_TTL_MS,
  VISITOR_PRESENCE_TTL_MS,
  type AnySchema,
  type CompactOptions,
  type GraviewApp,
  type Operation,
  type PersistenceAdapter,
  type PlannedChange,
  type Presence,
  type Principal,
  type Store,
  type MutationCall,
  type WireRefusal,
  type OnSubscriptionMatch,
  type Person,
  type Subscription,
  type SubscriptionMatch,
  type SubscriptionStore,
  type KeptViews,
  type KeptViewsMay,
  type VotesOptions,
  withValidProfile,
  type TalkSwitch,
  type StoreOptions,
  isBounded,
  rowsTouchedBy,
  type TouchedChange,
} from "@graview/core";
import { bindKindHost, HOST_REREAD_MS, type HostBinding, type KindHost } from "@graview/core/host";
import { judgeWithLines } from "@graview/core/lines";
import { declaredWorkflows } from "@graview/core/workflows";
import type { AppLimitsTier } from "@graview/core/limits";
import { holdTypingRuns, matchSubscriptions, mentionSubscriptions } from "@graview/core/subscriptions";
import { memoryFriction, type FrictionStore } from "@graview/core/friction";
import { exportBundle } from "./export.js";
import { health } from "./health.js";
import { LIVE_PATH, type Limit, type LimitAnswer, type LimitAsked, type LiveConnection, type LiveSocket } from "./live.js";
import {
  announcePresence,
  liveProtocol,
  ownsParticipant,
  presenceFrom,
  presenceSeenBy,
  seatOfTab,
  serverBatchIds,
  visitorPresence,
  keptOf,
  opFormatOf,
  opsFor,
  wireOf,
  type LivePeer,
  type LiveProtocol,
  type LiveSocketState,
  type ServedSocket,
  type Wire,
  type WireAnswer,
} from "./live-protocol.js";
import { openStore, type Compaction, type OpenedStore } from "./open-store.js";
import type { HostApi, HostApiContext } from "./host-api.js";
import { boundRead, pastRead, SEAT_HEADERS, SERVE_KEY } from "./seat-headers.js";
import { answerSubscriptions } from "./subscriptions.js";
import { frictionDoor } from "./friction.js";
import { FRICTION_PATH } from "./remote-friction.js";
import { TOLD_PATH, toldDoor } from "./told.js";
import { memoryTold, type ToldStore } from "@graview/core/told";
import { SUBSCRIPTIONS_PATH } from "./remote-subscriptions.js";
import { VIEWS_PATH } from "./remote-views.js";
import { FORMS_PATH } from "./remote-forms.js";
import { viewClaimed } from "./view-claimed.js";
import { answerViews, keepsTheApp, type ViewsSeen } from "./views.js";
import type { GraphSnapshot } from "./snapshot.js";
import { FIELDS_PATH, idsOf } from "./fields-path.js";
import { cursorAt, seqAt } from "./cursor.js";
// Acting as a persona, loaded before any app is (Graview HQ feature:f-mention-any-marked-kind-and-act-as): a persona kind is given its acts here with no import of the app's own.
import { loadPersonas } from "@graview/core/rooms";
import { formReceived, formVisitor, MOST_FORM_BYTES, visitorFormCall } from "@graview/core/forms";
loadPersonas();

/**
 * THE STORE, BEHIND ANY RUNTIME'S FETCH — and the op log is the wire (FR-09).
 *
 * Every route is one function from a `Request` to a `Response`, which is
 * what a Cloudflare Worker, a Durable Object, Deno, Bun and a service worker
 * all call a handler. `serveStore` is a thin `node:http` wrapper around it;
 * nothing in this module reaches a `node:` builtin, so a host that runs
 * somewhere other than Node serves the same wire without a fork.
 *
 * What is deliberately NOT here: a second way to change the graph. A client
 * sends CALLS, not primitives; the handler applies them through an ordinary
 * `Store` under the principal the request carries, so the policy judges
 * them exactly as it judges them in a browser, the invariants run, and the
 * op that comes back is the same shape the browser would have made. A
 * client that could post primitives would be a client that could write past
 * every rule the app declares.
 *
 * The protocol is four routes:
 *
 *   GET  /graview/state        the graph, the log, the stored version and the modules on
 *   POST /graview/ops          calls in, the ops they produced out — or `undo`, batches to take back
 *   GET  /graview/since?seq=C  the ops after cursor C the asking seat is served — everyone else's
 *   GET  /graview/health       ship's own report, plus where the data is
 *
 * And three for WHO IS HERE, which is not the op log and never touches it:
 *
 *   POST /graview/here         say where you are; answers with who else is, and the ops since `seq`
 *   GET  /graview/who          who is here right now
 *   POST /graview/leave        say you have gone
 *
 * Presence lives in a map inside this closure with a time to live — not in
 * the store, not in the adapter, not in the log. A tab that dies without a
 * word is gone after three missed heartbeats.
 *
 * Polling is the floor, on purpose: a poll is a thing a person can
 * reproduce with `curl`, and a thing every runtime can answer. Beside it,
 * `connect` serves the live wire (FR-05, `./live.ts`) to whatever socket a
 * host hands it, and `GET /graview/live` names it on the wire. The live
 * protocol itself is `liveProtocol` (`./live-protocol.ts`), over state a
 * host may hold instead of this closure (FR-41).
 */

/**
 * THE WIRE, AS A CONTRACT. Every route the handler answers, in one place a
 * test pins and a README repeats: what a host in front of this — Graview
 * Cloud, or anybody's — must keep answering for `openRemote`, `graview mcp
 * --remote-url` and `graview apply --remote-url` to work unchanged. What a
 * host adds (who a bearer token is, which tenant, how much) goes in
 * `seatOf` and around these routes, never inside them.
 */
/** Where a page that polls reads the records its app's host keeps, as its seat (Graview HQ feature:f-host-backed-kinds). */
export const HOST_DOOR_PATH = "/graview/host";

/** Where a serving app answers one universe question. */
export const UNIVERSE_PATH = "/graview/universe";

export const WIRE = [
  { method: "GET", path: "/graview/state", says: "the graph, the log, the stored version and the modules on, and `sight`, the key of what the asking seat is judged under; with ?since=<cursor>&doc=<version>&sight=<key>&held=<digest> (and &back=<held back>, &last=<op id>), a page opening on the copy it kept: `since`, the ops after it, and `through`, when they bring it to exactly what the seat is served now, else the whole state and `dropped` (horizon, doc, sight or published)" },
  { method: "POST", path: "/graview/ops", says: "calls in, the ops they produced out — or `undo`, batches to take back; a `batch` the asking seat already landed is answered with the ops it made, and one that is somebody else's or not `batch:<tag>:<n>` is refused `invalid`; 409 with the policy's sentence and a `reason` when refused, 429 with `Retry-After` when the host is busy, 503 with the reason `unavailable` when it takes no changes for a while; a 200 carries `historyFull`, how full the app's history is in a sentence, only to a seat that may change the app and only from three quarters of its limit" },
  { method: "GET", path: "/graview/fields", says: "the whole long text of ?ids=<id>,<id> (and ?id=<id> for one holding a comma; at most 200) as the asking seat is served them: `values` by record and field, and the `cursor` they were read at; a record it may not see is left out as one that is not there, a field it may not see is never said" },
  { method: "GET", path: "/graview/since", says: "the ops after ?seq=<cursor> that the asking seat is served — everyone else's, through the seq it is served (the head, or for a reader of an app that publishes what was published, said as servedThrough), and the cursor after them; `reset: true` when they cannot catch it up and it takes the state" },
  { method: "GET", path: "/graview/health", says: "ship's own report, plus where the data is" },
  { method: "GET", path: "/graview/export", says: "the whole store as one bundle, the way out" },
  { method: "POST", path: "/graview/here", says: "say where you are; answers with who else is, the ops since `seq`, the `participant` key you are held under, and `reset: true` when the ops cannot catch it up and it takes the state" },
  { method: "GET", path: "/graview/who", says: "who is here right now" },
  { method: "POST", path: "/graview/leave", says: "say you have gone — only ever yourself" },
  { method: "GET", path: SUBSCRIPTIONS_PATH, says: "the asking seat's own subscriptions (Notify me); POST `{ add: { when, alsoMine? } }` keeps one for the seat's person, `{ remove: id }` takes one of theirs away; 400 with a sentence when it could never be told anything, 403 for a seat with no id" },
  { method: "GET", path: TOLD_PATH, says: "what people told Graview (`Telling`, `@graview/core/told`) the asking seat may read: whoever keeps the app every one, anybody else their own and the others' that worked where two people agree, only those about records the seat sees; POST `{ telling }` keeps one, its author the session's (201, 202 for a visitor); PATCH /<id> `{ change }` its outcome, rating and what it should have done (its teller), pinned or excluded (an owner); DELETE /<id> (its teller or an owner, 204); 410 where the host keeps none" },
  { method: "GET", path: FRICTION_PATH, says: "the asking seat's own friction (what it searched for and found nothing, asked and was not answered, pressed and was refused) and the counts across people, never who; POST `{ event }` keeps one, its author the session's, never the body's: 201, 202 for a visitor (never kept), 400 for what is not one of the four, 413 over 2 KB, 429 with `Retry-After` past the rate, 410 where the host keeps none" },
  { method: "GET", path: VIEWS_PATH, says: "the views the asking seat may tidy from the place menu: what is hidden, what was deleted in the last thirty days, and `may`; POST `{ hide | show | remove | restore: name }` for a script view the host keeps, `{ declared: set-view-hidden | set-view-export | remove-view }` for a declared view (set-view-hidden and set-view-export on a kind for its list) where the host writes the declaration; answered with the state after it, 403 with a sentence where the seat may not" },
  { method: "GET", path: FORMS_PATH, says: "the names and titles of the visitor forms whose answers the host takes from inside a view (`createStoreHandler({ forms })`; none unsaid); POST `/graview/forms/<name>` `{ values }` takes one answer sent from inside a view, by the form's own fields and run as a visitor made for it, never as the asking seat, counted as whoever sent it, through the limits a change on `/graview/ops` meets (30 a minute a seat where the host has none): 200 `{ said, next? }`, what the form's page says and nothing of the record; 400 with a sentence for a field the form does not ask for, 404 for a form there is none of or that is not open, 415 for a body not said to be `application/json`, and 409, 429 and 503 as `/graview/ops` answers them" },
  { method: "POST", path: UNIVERSE_PATH, says: "one question of the universe (`@graview/hub/runtime`'s AppQuestion: facts, find, route, may-run, cloud or linked) answered as the asking seat, inside the question's own budget; 410 where the host answers none, 400 with a sentence for a question it cannot read, 403 for the system seat" },
  { method: "GET", path: HOST_DOOR_PATH, says: "the records of each kind the app's host keeps, as the asking seat is served them (`HostWindowPart[]`): read from the host as that seat, judged by the declaration's sight; empty where the host keeps none" },
  { method: "GET", path: LIVE_PATH, says: "the live wire: a WebSocket of hello/welcome, call/undo/ack/refused/conflict/busy, ops and presence, declaration and reload; 426 to a plain request" },
] as const;

export { presenceSeenBy, SEAT_HEADERS };

/** The most answers one seat may send from inside views in a minute, and everybody with no seat of their own together, where the host has no `limit`. */
const FORMS_PER_MINUTE = 30;
const FORMS_PER_MINUTE_TOGETHER = 120;

/** Whether a host takes an answer to a form sent from inside a view: yes, no, or too many for now. */
export type FormTaken = boolean | { readonly retryAfter: number };

/** What every handler takes, whoever holds the store. */
interface HandlerOptions<S extends AnySchema> {
  readonly app: GraviewApp<S>;
  /**
   * Who a request is. The host's to say — from a session, a bearer token,
   * whatever it authenticates with — and the store judges every call under
   * the principal it returns. It may answer a promise, for a host that
   * verifies a token with `crypto.subtle`.
   */
  readonly seatOf?: (request: Request) => Principal | Promise<Principal>;
  /**
   * THE UNIVERSE'S IN-APP END (Graview HQ feature:f-universe-catalog-and-find):
   * `POST /graview/universe` takes one question and answers it as the asking
   * seat over this store, so a local hub reads a store a running `serve` or
   * `preview` holds through it, and a host's room mounts the same route. The
   * answerer is `@graview/hub/runtime/in-app`'s `answerInApp`, handed in by
   * whoever serves (ship does not import it). Absent, the route answers 404.
   */
  readonly universe?: UniverseAnswerer;
  /**
   * WHAT THE CALLS CAME THROUGH (FR-52): the host's word, recorded as `via`
   * on every op a request or a socket makes — `web`, `api`, `mcp:Claude`.
   * Handed the request (the upgrade, for a socket) and the seat `seatOf`
   * said. A client's own `via` is never read: a browser could otherwise
   * record its edit as Claude's. Absent, or answering nothing, a socket's
   * calls are `web` and an HTTP request's `api` — unless the host trusts
   * the seat headers, when `SEAT_HEADERS.via` says it as they say the seat.
   */
  readonly viaOf?: (request: Request, seat: Principal) => string | undefined | Promise<string | undefined>;
  /**
   * BELIEVE THE SEAT HEADERS (`SEAT_HEADERS`) — off by default (FR-06).
   *
   * A header is a claim, and anyone who could reach a served store used to
   * claim any seat by sending one, and every remote agent was recorded as
   * a person. A store that neither trusts headers nor is given a `seatOf`
   * answers 401: it cannot say who is asking. `graview serve` turns this on
   * for a server bound to loopback only, and says so.
   */
  readonly trustSeatHeaders?: boolean;
  /**
   * AND BELIEVE `x-graview-kind: system` AMONG THEM — off by default. The
   * system's seat passes every policy and every sight check, so a store
   * that trusts the seat headers reads a header naming it as a person's
   * seat unless the host says the system's own clients reach it this way
   * (`graview serve --trust-seat-headers` does).
   */
  readonly trustSystemSeat?: boolean;
  /** Where the data is, for the health report to say out loud. */
  readonly where?: string;
  /** How long a presence stands after its last word. Three heartbeats by default. */
  readonly presenceTtlMs?: number;
  /**
   * AN AGENT THAT ACTS IS IN THE ROOM (FR-47). Every op an agent seat lands
   * in the store — through `POST /graview/ops`, an MCP handler over the
   * same store, the host's own loop — announces it to who is here, as the
   * agent and for whom, standing over what it wrote, for this long after
   * its last op: `VISITOR_PRESENCE_TTL_MS` when `true` or unsaid, the
   * number of ms when one is given, never when `false`. An agent seat that
   * holds a socket of its own is there already, and is not announced twice.
   */
  readonly announceAgents?: boolean | number;
  /**
   * THE HOST'S LIMITS (FR-45, FR-46): asked of every change — a socket's
   * `call` or `undo`, a `POST /graview/ops` — before it is judged.
   * `{ retryAfter }` is BUSY: the socket says `busy`, HTTP answers 429 with
   * `Retry-After`, and the client sends the change again after the wait.
   * `{ refuse }` is a hard cap: refused with reason `limit` (413 over
   * HTTP), or the `reason` it names — `unauthenticated` (401), `quota`
   * (403) — and the client takes the change back. `{ unavailable }` is a
   * spell with no known end: refused `unavailable` (503 over HTTP), and
   * the client keeps the change and sends it again, backing off.
   */
  readonly limit?: Limit;
  /**
   * THE HOST'S CAPS ON WHAT A CHANGE WOULD DO: `liveProtocol`'s `admit`,
   * on the socket and `POST /graview/ops`. Asked after a change is
   * compiled and before anything is kept, with `limit`'s `asked` and the
   * store's own plan of it; answered as `limit` is answered.
   */
  readonly admit?: (asked: LimitAsked, planned: PlannedChange) => LimitAnswer | undefined;
  /**
   * THE HOST'S BUILD (FR-44), an opaque string said in every welcome. A
   * client on another build keeps working and is told once, so a person
   * can reload when it suits them.
   */
  readonly build?: string | ((peer: ServedSocket) => string | undefined);
  /**
   * WHAT A CLIENT CLAIMS ITS CHANGE CAME THROUGH, JUDGED (FR-52):
   * `liveProtocol`'s `viaOf`, for the socket and every post. `viaOf` above
   * reads the request; this reads a call's own `via` claim — a guest
   * view's `view:<name>` — and answers the via to record, or nothing to
   * keep the host's. Absent, a view's name is kept and no other claim is
   * read; a host that judges claims itself keeps `view:` names too, since a
   * page is warier of what a view wrote.
   */
  readonly viaClaimed?: (peer: ServedSocket, claimed: string | undefined) => string | undefined;
  /**
   * A SOCKET KEEPS A KEY, NOT ITS SEAT (FR-41): `seatKey` names the seat
   * `seatOf` read as a host's key, which a socket's state keeps instead of
   * the principal — small enough for a Durable Object's attachment — and
   * `seatOfKey` (`liveProtocol`'s `seatOf`) resolves it on every message.
   * `seatKey` is handed the seat without its session (`seatOfTab`), so
   * every tab of one seat holds one key and `publish` makes one view of
   * it; keep what `seatOfKey` reads where a wake does not empty it. A key
   * it no longer resolves is told to open again, and is opened again.
   * A seat bounded by another's sight (`Principal.boundBy`) is never asked
   * for a key: its socket keeps the principal itself.
   */
  readonly seatKey?: (seat: Principal) => string | undefined;
  readonly seatOfKey?: (key: string) => Principal | undefined;
  /** A refusal in the host's words: `liveProtocol`'s `refusal`, on the socket and `POST /graview/ops`. */
  readonly refusal?: (error: unknown, calls: readonly MutationCall[], peer: ServedSocket) => WireRefusal | undefined;
  /** The key a withheld op's opaque batch is minted under: `liveProtocol`'s `withheldKey`, the same across wakes. */
  readonly withheldKey?: string;
  /**
   * THE LOWEST LIVE PROTOCOL SERVED (FR-44). A socket whose hello says an
   * older one is answered `reload`: its client keeps what it had not sent,
   * reloads onto a build that speaks this one, and offers it again there.
   * Absent, every protocol is served.
   */
  readonly minProtocol?: number;
  /**
   * THE LOWEST HOST PROTOCOL SERVED (FR-44): the host's own number for its
   * half of the wire, beside `WIRE_PROTOCOL`. A socket whose hello says an
   * older `hostProtocol` (`openRemote({ hostProtocol })`; absent is 0) is
   * answered `reload`, as below `minProtocol`.
   */
  readonly minHostProtocol?: number;
  /**
   * WHAT AN OPEN CARRIES OF THE LOG: `liveProtocol`'s `openTail`, at most
   * this many of the latest ops in `/graview/state` and a fresh socket's
   * welcome, with the horizon they begin at, while the store keeps them all.
   */
  readonly openTail?: number;
  /**
   * THE HOST'S TIER (Graview HQ feature:f-limits-as-data): `liveProtocol`'s
   * `limits`, any part of `AppLimits` (`@graview/core/limits`) over
   * `DEFAULT_LIMITS` — a plan's numbers. The store is held to it: a change
   * over it is refused whole, `limit` (413 over HTTP), before `admit` is
   * asked.
   */
  readonly limits?: AppLimitsTier;
  /**
   * LONG TEXT AFTER THE FIRST DRAW: `liveProtocol`'s `openDeferAbove`. A
   * string field longer than this many characters goes in
   * `/graview/state` and a fresh welcome as its first words, named in
   * `deferred`, and the page fetches it whole from `/graview/fields`.
   */
  readonly openDeferAbove?: number;
  /**
   * WHERE "NOTIFY ME" IS KEPT (Roadmap f-notify-subscriptions): the host's
   * `SubscriptionStore`, served to each seat at `/graview/subscriptions`
   * and judged against every commit. Unsaid, the handler keeps them in
   * memory for as long as it runs; `graview serve` keeps them in a file
   * beside the store (`fileSubscriptions`).
   */
  readonly subscriptions?: SubscriptionStore;
  /**
   * THE VIEWS A PERSON TIDIES FROM THE PLACE MENU (Roadmap
   * f-place-menu-views): the host's `KeptViews`, served to each seat at
   * `/graview/views`. Unsaid, the handler keeps them in memory for as long
   * as it runs; `graview serve` keeps them in a file beside the store.
   */
  readonly views?: KeptViews;
  /**
   * WHAT A SEAT MAY TIDY: script views (an owner or an editor) and declared
   * lenses (the owner). Unsaid, whoever keeps the app (`keepsTheApp`) may
   * do both — the lenses only where `views` writes the declaration.
   */
  readonly mayTidyViews?: (seat: Principal) => KeptViewsMay;
  /**
   * WHO MAY CHANGE THE APP, told how full its history is on the answer to
   * each change it makes (`historyFull`, `liveProtocol`'s
   * `mayChangeTheApp`): the host's judgment where it keeps one. Unsaid,
   * whoever keeps the app (`keepsTheApp`). Never a visitor, the seat
   * signed-out visitors share, a person on the link or a bounded seat.
   */
  readonly mayChangeTheApp?: (seat: Principal) => boolean;
  /**
   * WHICH VIEWS A SEAT THAT DOES NOT KEEP THE APP IS TOLD OF BY NAME at
   * `/graview/views`: the host's word for the views it hands that seat.
   * Unsaid, the frame views pushed here that it is handed, where the host
   * API takes them, and every one where it does not; whoever keeps the app
   * is told of every one.
   */
  readonly viewsSeenBy?: (seat: Principal) => (name: string) => boolean;
  /**
   * THE HOST'S HOOK: told once per committed batch per subscription it
   * matches, judged as the subscriber may see — what Graview Cloud turns
   * into an email or a push. Never told of a change to a record the
   * subscriber cannot see, nor, unless they asked, of their own. A run of
   * typing is told once, when the typist stops (`holdTypingRuns`).
   */
  readonly onSubscriptionMatch?: OnSubscriptionMatch;
  /**
   * WHO A SUBSCRIBER IS NOW: the host's own word for the person a
   * subscription was kept for (`subscription.who`, as they were when they
   * subscribed) — their roles today, or undefined for a person it no longer
   * knows, who is told nothing. Every commit is judged as each subscriber
   * is now, so a person whose roles were taken away is not told of a record
   * they may no longer see. Unsaid, a subscription is judged with the
   * person as they subscribed: a host whose people's roles change says
   * this, or removes their subscriptions when it changes them.
   */
  readonly subscriberNow?: (who: Principal) => Principal | undefined | Promise<Principal | undefined>;
  /**
   * THE MEMBERS THE HOST KNOWS (Graview HQ
   * feature:f-at-offers-an-apps-members): the directory its pages are handed
   * as `people`, ids as `seatOf` answers them. Given, everybody a message
   * names is told through `onSubscriptionMatch` without subscribing (`when.on:
   * "mentioned"`), each as `subscriberNow` says they are: in an app that
   * declares no people kind these members, in one that does its people. A
   * function is asked of each change that says or edits a message, with who
   * made it, for a host that shows each member only some of the others.
   * Unsaid, a mention is told only to
   * whoever subscribed to theirs. A list given here is also the store's
   * `knownSeats` where the handler opens the store; a host that hands its
   * own store, or a function, passes `knownSeats` to the store itself.
   */
  readonly people?: readonly Person[] | ((by: Operation["author"]) => readonly Person[] | Promise<readonly Person[]>);
  /**
   * WHERE THE FRICTION LOG IS KEPT (Roadmap f-friction-log): the host's
   * `FrictionStore`, posted to and read at `/graview/friction`. Unsaid,
   * the handler keeps it in memory for as long as it runs; `graview serve`
   * keeps it in a file beside the store (`fileFriction`). `false` keeps
   * none: the route answers 410, and a client stops sending.
   */
  readonly friction?: FrictionStore | false;
  /**
   * WHETHER A VISITOR'S ANSWER IS TAKEN FROM INSIDE A VIEW (HQ
   * feature:f-frame-view-window-open-form-file) at `POST
   * /graview/forms/<name>`: `true` for every form the app declares, or the
   * host's word on each, asked with the form's name and whoever is asking —
   * a host that opens and closes its forms says so here. Unsaid, none is:
   * the form's own page takes its answers as it always did. `graview serve`
   * and `graview preview` take them.
   *
   * Every answer is a visitor made for it, and is counted as whoever sent
   * it: `limit` and `admit` are asked of it with the seat that asked, never
   * the visitor's. A host with no `limit` takes 30 a minute from one seat,
   * and 120 from everybody signed out together, so one busy visitor can
   * make the others wait a minute. A host that counts by
   * where an answer came from does so here, and answers `{ retryAfter }`
   * (seconds) for too many: a 429, said as `/graview/ops` says one. The
   * list of forms asks it too, with GET.
   */
  readonly forms?: true | ((form: string, asker: Principal, request: Request) => FormTaken | Promise<FormTaken>);
  /** How long friction is kept and read back, in days: 90 unsaid. */
  readonly frictionRetentionDays?: number;
  /**
   * WHERE WHAT PEOPLE TELL GRAVIEW IS KEPT (Roadmap f-menu-learns): the
   * host's `ToldStore`, at `/graview/told` (`toldOver(url)` on the page).
   * Unsaid, this handler's memory; `graview serve` keeps it in a file
   * beside the store (`fileTold`). `false` keeps none: the route answers
   * 410. Whoever keeps the app (`keepsTheApp`) reads every telling and pins,
   * excludes and deletes any; everybody else their own.
   */
  readonly told?: ToldStore | false;
  /** How many events one person may post a minute: 30 unsaid. */
  readonly frictionPerMinute?: number;
  /** How long a run of typing is held before the hook is told of it; `TYPING_QUIET_MS` (5 s) unsaid, 0 tells every run at once. */
  readonly typingQuietMs?: number;
  /**
   * THE HOST API (Graview HQ feature:f-n8n-node): `hostApi()` from this
   * package, answering under `/api/` — the app's acts and records, an act
   * run, and webhooks a client makes for itself — as the asking seat, and
   * told each commit so its hooks are sent what their owners see of it.
   * Off unless said; `graview serve` turns it on.
   */
  readonly hostApi?: HostApi;
  /**
   * THE HOST THE APP KEEPS KINDS IN (Graview HQ feature:f-host-backed-kinds):
   * its records are read from it as each seat asks, and its acts asked of
   * it. Handed only for an app compiled under its own mark for that app
   * (`systemDeclaration`, `@graview/core/host`): the handler refuses to be
   * made with one for any other. `kindHostName` is what people read it
   * called ("Graview Cloud").
   */
  readonly kindHost?: KindHost;
  readonly kindHostName?: string;
}

/**
 * THE DECLARATION THE HOST NOW SERVES (FR-43), handed to
 * `declarationChanged`. Over a store the host holds, `store` is the one it
 * migrated to `app` (with `flush` and `migrated` as at the start); over an
 * adapter, the handler opens it again itself with `openStore`, which
 * migrates what is stored.
 */
/** One universe question answered as a seat over a store: what `HandlerOptions.universe` is handed. */
export type UniverseAnswerer = (store: Store<AnySchema>, app: GraviewApp<AnySchema>, seat: Principal, question: unknown) => unknown;

export interface DeclarationChange {
  readonly app: GraviewApp<AnySchema>;
  readonly store?: Store<AnySchema>;
  readonly flush?: (landed: readonly Operation[], touched: TouchedChange) => Promise<void>;
  readonly migrated?: readonly string[];
}

/** The handler opens its own store from an adapter: one declaration plus one adapter is a running deployment. */
export interface AdapterStoreHandlerOptions<S extends AnySchema> extends HandlerOptions<S> {
  /** Where the graph lives: any `PersistenceAdapter` — a file, SQLite, Durable Object storage. */
  readonly adapter: PersistenceAdapter<string>;
  readonly store?: never;
  /** What to put in an empty store on first start. */
  readonly seed?: GraphSnapshot;
  readonly scope?: string;
  /**
   * THE MODULES THIS WORKSPACE HAS ON (FR-12) — usually what it pays for.
   * Handed to `openStore`, which records a change from what the store's
   * log last said as an op; absent, the log's word stands (every module,
   * when it never said one). A module off has its acts refused and its
   * kinds kept from every route, as a sight keeps a record.
   */
  readonly enabledModules?: readonly string[];
  /**
   * CHAT, AS THIS HOST SAYS (Graview HQ feature:f-host-turns-chat-off),
   * handed to the store it opens: `false` refuses the acts of the app's
   * rooms (`post-message`, `edit-message`, `remove-message`). A page over
   * it is opened with chat off too (`openRemote`'s `storeOptions`, or
   * `chat: false` on the embed), so it draws none. Unsaid, on.
   */
  readonly chat?: boolean;
  /**
   * TALK, AS THIS HOST SUPPLIES IT (Graview HQ feature:f-talk-to-the-app),
   * handed to the store it opens: `true` (or `{ rooms, visitors }`) folds
   * the host's rooms in beside the app's own. A page over it is told and
   * opens its store the same way (`openRemote`). Unsaid, only the app's own.
   */
  readonly talk?: TalkSwitch;
  /**
   * WHICH STORED PICTURES A SEAT MAY ATTACH to a message (Graview HQ
   * feature:f-chat-pictures), handed to the store it opens
   * (`StoreOptions.mayAttach`): this host answers from the files it stored.
   * Unsaid, the store it opens attaches none.
   */
  readonly mayAttach?: StoreOptions<AnySchema>["mayAttach"];
  /**
   * WHICH RECORDS OF OTHER APPS AN ACT MAY LINK (Graview HQ
   * feature:f-any-record-reference), handed to the store it opens
   * (`StoreOptions.refusesLinkTo`): `graview` says, from the local hub's
   * registry, when this app is shared with a repository and an app it would
   * link is personal to this machine. Unsaid, every well-formed record.
   */
  readonly refusesLinkTo?: StoreOptions<AnySchema>["refusesLinkTo"];
  /**
   * WHAT THIS HOST SAYS OF VOTES (Roadmap f-votes-shared-seat), handed to
   * the store it opens: a vote on a suggestion from a seat `seatOf` marks
   * `shared` (every signed-out visitor as one) or a `visitor` is refused,
   * unless `{ advisory: "visitors" }` keeps it — under the seat's
   * `visitorKey`, counted apart, never toward `autoAcceptAt`.
   */
  readonly votes?: VotesOptions;
  /**
   * WHO A SEAT IS NOW, AS THIS HOST KNOWS ITS MEMBERS: handed to the store
   * it opens (`StoreOptions.seatNow`).
   */
  readonly seatNow?: StoreOptions<AnySchema>["seatNow"];
}

/**
 * THE HANDLER OVER A STORE THE HOST ALREADY HOLDS (FR-42). A host with its
 * own durability — a ledger of snapshots in parts, epochs, quarantine and
 * restore, its own meter — opens, migrates and heals its `Store` itself,
 * and the wire is served from that instance. Closing the handler does not
 * close the store: it is the host's.
 */
export interface HeldStoreHandlerOptions<S extends AnySchema> extends HandlerOptions<S> {
  readonly store: Store<S>;
  readonly adapter?: never;
  /**
   * Resolves once what landed is durable: a call's answer waits for it.
   * Handed the ops not yet durable, in seq order (`liveProtocol`'s
   * `flush`); one that rejects refuses the call `unavailable`, and the
   * change is kept and sent again. Absent, the answer goes at once. Handed
   * too the rows those ops reached (`TouchedChange`): a host that keeps the
   * graph as rows writes those, not the whole graph.
   */
  readonly flush?: (landed: readonly Operation[], touched: TouchedChange) => Promise<void>;
  /** What opening the store migrated, in the migrations' own words: said in the state, as `openStore`'s would be. */
  readonly migrated?: readonly string[];
}

export type StoreHandlerOptions<S extends AnySchema> = AdapterStoreHandlerOptions<S> | HeldStoreHandlerOptions<S>;

export interface StoreHandler<S extends AnySchema> {
  readonly store: Store<S>;
  /** The open `openStore` made, when the handler opened the store from an adapter; absent over a store the host holds. */
  readonly opened?: OpenedStore<S>;
  /** Every WIRE route: a `Request` in, a `Response` out. Bound, so it can be handed on as it is. */
  readonly handle: (request: Request) => Promise<Response>;
  /**
   * THE LIVE WIRE, ON ANY SOCKET (FR-05). Hand it the upgrade `Request`
   * (the seat is read from it, as on every route) and a way to send text
   * down the socket; it answers with the connection to hand each message
   * the client sends and the close, or with the `Response` refusing it (a
   * 401 when it cannot say who is asking). A Worker attaches a
   * `WebSocketPair`'s server end here; `serveStore` attaches Node's
   * upgrade. A host that hibernates holds each socket's state itself
   * instead: `seatFor` and `protocol`.
   */
  readonly connect: (request: Request, socket: LiveSocket) => Promise<LiveConnection | Response>;
  /**
   * THE STATE A SOCKET STARTS WITH (FR-41): its seat, read by `seatOf`
   * from the upgrade, and its channel, said by `viaOf` (FR-52) — or the
   * `Response` refusing it. A hibernating host keeps it in the socket's
   * attachment and hands it, with each message, to `protocol.receive`.
   */
  readonly seatFor: (request: Request) => Promise<LiveSocketState | Response>;
  /** The live protocol over this handler's store, for a host that holds its sockets' state itself (FR-41). Made again when the declaration changes. */
  readonly protocol: LiveProtocol<S>;
  /**
   * THE DECLARATION CHANGED (FR-43). The handler serves `change.app` from
   * now on, over the store migrated to it — the host's, or the one it opens
   * again from its adapter — and every open socket is told
   * `{ t: "declaration", version }`. A client of `openRemote` then opens on
   * the new declaration without reloading the page. While the change is
   * made, every request and message waits for it, so nothing lands on the
   * store being let go. `store`, `opened` and `protocol` are the new ones
   * afterwards.
   */
  declarationChanged(change: DeclarationChange): Promise<void>;
  /**
   * SOMEBODY HERE WITHOUT A SOCKET (FR-47): an agent acting over MCP or an
   * RPC, a polling tab. Told to every socket and every poll at once, as
   * each seat may see them, and gone `ttlMs` after (30 s unsaid) unless
   * announced again. The host builds the presence — `visitorPresence(seat)`
   * — because it is the host who knows who the seat is.
   */
  announce(presence: Presence, ttlMs?: number): void;
  /**
   * AN AGENT CALLED, AND IS HERE: the hook `createMcpHttpHandler`'s
   * `onCall` takes (`@graview/tools`), so an agent seat is announced on
   * every tool call — a read lands no op, and would otherwise leave it out
   * of the room. Announced as an op of its would announce it: an agent
   * seat only, for `announceAgents`' time and never when that is `false`,
   * not when it holds a socket here, and for whom only to a seat that may
   * see the person. Bound, so it can be handed on as it is.
   */
  readonly onCall: (call: { readonly principal: Principal }) => void;
  /**
   * THE HOST SAYS SOMETHING IT KEEPS CHANGED (Graview HQ
   * feature:f-host-backed-kinds): every open socket — only those of `seat`
   * when it is given — reads it again as its own seat, the records `ids` of
   * `kind` or the kind's whole window, and is sent what changed. With no
   * socket open, nothing is read. Resolves once each is sent.
   */
  readonly hostChanged: (changed: { readonly kind: string; readonly ids?: readonly string[]; readonly seat?: Principal }) => Promise<void>;
  /**
   * HOLD THE APP READ-ONLY FOR NOW (FR-66), saying why in a sentence for
   * the person: every change is refused `unavailable` in it until
   * `release`, every open socket is told `{ t: "held", sentence }` at once,
   * and every welcome and every answer a poll reads says `held`. A client
   * of `openRemote` shows it (`status()` is `held`, `onHeld`) and keeps
   * what is made meanwhile, sending it on release. Holding again replaces
   * the sentence.
   */
  hold(sentence: string): void;
  /** Take changes again (FR-66): every open socket is told `{ t: "held", sentence: null }`, and what clients kept is sent. */
  release(): void;
  /**
   * THE SEQS A COMPACTION KEEPS BEHIND NOW (Roadmap f-collab-text): the
   * protocol's `floor` over the sockets open here, as `CompactOptions.pins`
   * takes them — so somebody typing keeps typing against text the log
   * still holds. Empty when no socket has said hello. The adapter form's
   * `compact` passes them itself.
   */
  pins(): readonly number[];
  /** Writes what is pending and lets the adapter go — or, over a store the host holds, writes what is pending and leaves the store open. */
  close(): Promise<void>;
}

// A kind the host's headers name that this build does not know is a person's seat, never the system's: a seat is minted by the host, and fails closed.
const KINDS: ReadonlySet<string> = new Set(AUTHOR_KINDS);
// And `system`, which passes every policy and every sight, is believed from a header only where the host said so (`trustSystemSeat`).
const KINDS_BUT_SYSTEM: ReadonlySet<string> = new Set(AUTHOR_KINDS.filter((kind) => kind !== "system"));
const list = (value: string | null) => (value ? value.split(",").filter(Boolean) : undefined);
const decoded = (value: string | null) => (value ? decodeURIComponent(value) : undefined);

/**
 * A seat read from a request's headers — only ever when the host trusts
 * them. `x-graview-kind: system` is read as a person's seat unless `system`
 * is said: the system's seat passes every policy and every sight, so a
 * header names it only where the host said it may.
 */
export function seatFromHeaders(request: Request, { system = false }: { readonly system?: boolean } = {}): Principal {
  const header = (name: string) => request.headers.get(name);
  const id = header(SEAT_HEADERS.seat);
  const roles = list(header(SEAT_HEADERS.roles));
  const kind = header(SEAT_HEADERS.kind);
  const name = decoded(header(SEAT_HEADERS.name));
  const forId = header(SEAT_HEADERS.for);
  const forRoles = list(header(SEAT_HEADERS.forRoles));
  const forName = decoded(header(SEAT_HEADERS.forName));
  // The record each came in on (`Principal.credential`).
  const credential = decoded(header(SEAT_HEADERS.credential));
  const forCredential = decoded(header(SEAT_HEADERS.forCredential));
  // A visitor's seat, and the one visitor behind it: what keeps each visitor's own as their own.
  const visitorOf = (name: string) => {
    const [flags = "", key] = header(name)?.split(":") ?? [];
    return { ...(flags.includes("s") ? { shared: true as const } : {}), ...(flags.includes("l") ? { linkVisitor: true as const } : {}), ...(key ? { visitorKey: decodeURIComponent(key) } : {}) };
  };
  const forKind = header(SEAT_HEADERS.forVisitor)?.split(":")[0]?.includes("v") ? ("visitor" as const) : ("human" as const);
  const profile = (id: string, name: string) => {
    const said = header(id);
    return said ? { profile: { id: said, name: decoded(header(name)) ?? "" } } : {};
  };
  return withValidProfile<Principal>({
    ...withinOf(header(SEAT_HEADERS.within)),
    kind: (kind && (system ? KINDS : KINDS_BUT_SYSTEM).has(kind) ? kind : "human") as Principal["kind"],
    ...(id ? { id } : {}),
    ...(roles ? { roles } : {}),
    ...(name ? { name } : {}),
    ...(credential ? { credential } : {}),
    ...profile(SEAT_HEADERS.profile, SEAT_HEADERS.profileName),
    ...visitorOf(SEAT_HEADERS.visitor),
    ...pastRead(header(SEAT_HEADERS.past)),
    ...(forId ? { onBehalfOf: { kind: forKind, ...visitorOf(SEAT_HEADERS.forVisitor), ...pastRead(header(SEAT_HEADERS.forPast)), ...withinOf(header(SEAT_HEADERS.forWithin)), id: forId, ...(forRoles ? { roles: forRoles } : {}), ...(forName ? { name: forName } : {}), ...(forCredential ? { credential: forCredential } : {}), ...profile(SEAT_HEADERS.forProfile, SEAT_HEADERS.forProfileName) } } : {}),
  });
}

/**
 * The seat whose sight bounds the one a request claims (`SEAT_HEADERS.within`,
 * `forWithin`): every part of it its sight reads, never the system — it only
 * narrows what the seat is served. Nothing where the header is absent; a
 * header there that cannot be read bounds the seat by one that holds no role
 * and is nobody, rather than serve it unbounded.
 */
function withinOf(said: string | null): { boundBy?: Principal } {
  const read = boundRead(said, KINDS_BUT_SYSTEM);
  if (read === undefined) return {};
  return { boundBy: read === false ? { kind: "human" } : withValidProfile(read as Principal) };
}

/** A browser on another origin is the ordinary case for an embed. */
const CORS: Readonly<Record<string, string>> = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": ["content-type", "authorization", ...Object.values(SEAT_HEADERS), SERVE_KEY.header].join(", "),
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

function send(status: number, body: unknown, headers: Readonly<Record<string, string>> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", ...headers } });
}

async function read(request: Request): Promise<unknown> {
  const text = await request.text();
  return text.length === 0 ? {} : JSON.parse(text);
}

/** "Who is asking" refused: the reason a program reads beside the sentence (FR-46). */
const unknownSeat = (error: string): Response => send(401, { error, reason: "forbidden" });

const CANNOT_TELL = "This store cannot tell who is asking: the host gives serveStore a seatOf, or trusts the seat headers (trustSeatHeaders) on a server only it can reach.";

/**
 * Open the store and answer the wire for it. The migration runs HERE, once,
 * against the stored graph — which is the whole reason a server is the
 * honest place for it. A browser that migrates its own copy migrates it once
 * per browser; a server that migrates the roster migrates the roster.
 *
 * Or answer the wire for a store the host opened itself (FR-42): the
 * adapter form is that, over the store `openStore` hands back.
 */
export async function createStoreHandler<S extends AnySchema>(options: AdapterStoreHandlerOptions<S>): Promise<StoreHandler<S> & { readonly opened: OpenedStore<S>; compact(options?: CompactOptions): Promise<Compaction> }>;
export async function createStoreHandler<S extends AnySchema>(options: HeldStoreHandlerOptions<S>): Promise<StoreHandler<S>>;
export async function createStoreHandler<S extends AnySchema>(options: StoreHandlerOptions<S>): Promise<StoreHandler<S>>;
export async function createStoreHandler<S extends AnySchema>(options: StoreHandlerOptions<S>): Promise<StoreHandler<S>> {
  // A store served judges in words: a broken rule's values are on its violations and in its message (FR-159).
  judgeWithLines();
  if (options.store) {
    const { handler, swap } = storeHandler(options);
    return {
      ...handler,
      get store() {
        return handler.store;
      },
      get protocol() {
        return handler.protocol;
      },
      async declarationChanged(change) {
        const { store } = change;
        if (!store) throw new Error("A handler over a store the host holds is handed the store migrated to the new declaration: declarationChanged({ app, store }).");
        await swap(change.app, async () => ({ store, ...(change.flush ? { flush: change.flush } : {}), migrated: change.migrated ?? [] }));
      },
    };
  }
  const scope = options.scope ?? options.app.name;
  const opening = (app: GraviewApp<AnySchema>, workflows = declaredWorkflows(app)) =>
    openStore({
      app,
      adapter: options.adapter,
      scope,
      ...(options.seed ? { seed: options.seed } : {}),
      ...(options.enabledModules ? { enabledModules: options.enabledModules } : {}),
      // What the handler's store lands itself is in a batch no client could have named first.
      // The app's workflows as declared, so a change one suggested that votes make is judged against who set it.
      storeOptions: { batchIds: serverBatchIds(), ...(workflows ? { workflows } : {}), ...(options.votes ? { votes: options.votes } : {}), ...(options.seatNow ? { seatNow: options.seatNow } : {}), ...(options.chat === false ? { chat: false } : {}), ...(options.talk ? { talk: options.talk } : {}), ...(options.mayAttach ? { mayAttach: options.mayAttach } : {}), ...(options.refusesLinkTo ? { refusesLinkTo: options.refusesLinkTo } : {}), ...(Array.isArray(options.people) ? { knownSeats: options.people.map((one) => one.id) } : {}) },
    });
  let opened = (await opening(options.app)) as OpenedStore<AnySchema>;
  // The declaration the open store is on: what it is opened on again when a new one will not open.
  let openedOn: GraviewApp<AnySchema> = options.app as GraviewApp<AnySchema>;
  const { adapter, seed: _seed, scope: _scope, enabledModules: _modules, votes: _votes, chat: _chat, talk: _talk, mayAttach: _mayAttach, refusesLinkTo: _refusesLinkTo, ...rest } = options;
  const { handler, swap } = storeHandler({
    ...rest,
    store: opened.store as unknown as Store<S>,
    flush: () => opened.flush(),
    migrated: opened.migrated.map((op) => op.intent),
    // Said by the adapter where it knows, because it is the only thing
    // that does; `where` is for a caller with a better name for it.
    where: options.where ?? (adapter as { root?: string }).root ?? scope,
  }, adapter.name);
  const adapted: StoreHandler<S> & { readonly opened: OpenedStore<S>; compact(options?: CompactOptions): Promise<Compaction> } = {
    ...handler,
    get store() {
      return handler.store;
    },
    get protocol() {
      return handler.protocol;
    },
    get opened() {
      return opened as unknown as OpenedStore<S>;
    },
    // A compaction with sockets open stops behind what each was sent (`pins`).
    compact: (compacting: CompactOptions = {}) => opened.compact({ ...compacting, pins: [...(compacting.pins ?? []), ...handler.pins()] }),
    /*
     * OPENED AGAIN, ON THE NEW DECLARATION. What is pending is written
     * first, then the adapter is read again by `openStore`, which runs the
     * migrations between the stored version and the new one — here, once,
     * as it did at the start — while every request and message waits.
     */
    async declarationChanged(change) {
      await swap(change.app, async () => {
        if (change.store) return { store: change.store, ...(change.flush ? { flush: change.flush } : {}), migrated: change.migrated ?? [] };
        await opened.flush();
        opened.close();
        try {
          opened = await opening(change.app);
          openedOn = change.app as GraviewApp<AnySchema>;
        } catch (refused) {
          // A declaration the stored graph will not open on (an app's own message kind over its kept conversations, say) leaves the store on the one it had.
          opened = await opening(openedOn);
          throw refused;
        }
        return { store: opened.store, flush: () => opened.flush(), migrated: opened.migrated.map((op) => op.intent) };
      });
    },
    async close() {
      await handler.close();
      opened.close();
    },
  };
  return adapted;
}

/** What the handler serves now: replaced, all together, when the declaration changes (FR-43). */
interface Serving {
  readonly app: GraviewApp<AnySchema>;
  readonly store: Store<AnySchema>;
  readonly flush: ((landed: readonly Operation[], touched: TouchedChange) => Promise<void>) | undefined;
  readonly migrated: string[];
  readonly wire: Wire<AnySchema>;
  readonly protocol: LiveProtocol<AnySchema>;
}

type Swap = (app: GraviewApp<AnySchema>, open: () => Promise<{ store: Store<AnySchema>; flush?: (landed: readonly Operation[], touched: TouchedChange) => Promise<void>; migrated: readonly string[] }>) => Promise<void>;

function storeHandler<S extends AnySchema>(options: HeldStoreHandlerOptions<S>, adapterName = "held by the host"): { handler: Omit<StoreHandler<S>, "declarationChanged">; swap: Swap } {
  const system = options.trustSystemSeat === true;
  const seatOf = options.seatOf ?? (options.trustSeatHeaders ? (request: Request) => seatFromHeaders(request, { system }) : undefined);
  const flush = async (landed: readonly Operation[] = []): Promise<void> => {
    await serving.flush?.(landed, rowsTouchedBy(serving.store.graph, landed));
  };
  /*
   * THE HOST OF THE KINDS AN APP KEEPS THERE, bound to the app served: one
   * that keeps a kind there and was not compiled under its host's own mark
   * for it is refused (`bindKindHost`); one that keeps none needs no host.
   * Bound before anything changes, so a declaration refused leaves the one
   * served as it was.
   */
  const kindHostFor = (app: GraviewApp<AnySchema>): HostBinding | undefined => {
    if (!options.kindHost) return undefined;
    const definitions = (app.schema as { readonly definitions?: readonly { readonly host?: string }[] }).definitions ?? [];
    if (!definitions.some((definition) => definition.host !== undefined)) return undefined;
    return bindKindHost(app, options.kindHost, options.kindHostName !== undefined ? { name: options.kindHostName } : {});
  };
  const serve = (app: GraviewApp<AnySchema>, store: Store<AnySchema>, flushing: ((landed: readonly Operation[], touched: TouchedChange) => Promise<void>) | undefined, migrated: readonly string[], kindHost: HostBinding | undefined = kindHostFor(app)): Serving => ({
    app,
    store,
    flush: flushing,
    migrated: [...migrated],
    wire: wireOf(store),
    protocol: liveProtocol({
      store,
      version: app.version ?? 1,
      migrated,
      // Only a flush the host has: one without pushes every op the moment it lands.
      ...(flushing ? { flush: (landed: readonly Operation[], touched: TouchedChange) => flushing(landed, touched) } : {}),
      ...(options.build ? { build: options.build } : {}),
      ...(options.minProtocol !== undefined ? { minProtocol: options.minProtocol } : {}),
      ...(options.minHostProtocol !== undefined ? { minHostProtocol: options.minHostProtocol } : {}),
      viaOf: options.viaClaimed ?? viewClaimed,
      ...(options.seatOfKey ? { seatOf: options.seatOfKey } : {}),
      ...(options.refusal ? { refusal: options.refusal } : {}),
      ...(options.withheldKey !== undefined ? { withheldKey: options.withheldKey } : {}),
      ...(options.limit ? { limit: (asked) => options.limit!(sentBy(asked)) } : {}),
      ...(options.admit ? { admit: (asked, planned) => options.admit!(sentBy(asked), planned) } : {}),
      ...(options.openTail !== undefined ? { openTail: options.openTail } : {}),
      ...(options.limits ? { limits: options.limits } : {}),
      ...(options.mayChangeTheApp ? { mayChangeTheApp: options.mayChangeTheApp } : {}),
      ...(options.openDeferAbove !== undefined ? { openDeferAbove: options.openDeferAbove } : {}),
      ...(kindHost ? { kindHost } : {}),
      held: () => holding,
    }),
  });
  /** Who sent each answer to a form, by the visitor made for it: whose limit it spends. */
  const senders = new WeakMap<Principal, Principal>();
  const sentBy = (asked: LimitAsked): LimitAsked => (senders.has(asked.seat) ? { ...asked, seat: senders.get(asked.seat)! } : asked);
  /* Where the host counts nothing, the answers of this minute, by who sent them. */
  let answers = { since: 0, counts: new Map<string, number>() };
  const tooMany = (asker: Principal): number | undefined => {
    if (options.limit) return undefined;
    const now = Date.now();
    if (now - answers.since >= 60_000) answers = { since: now, counts: new Map() };
    const together = asker.visitorKey === undefined && (asker.shared === true || asker.kind === "visitor" || !asker.id);
    const one = asker.visitorKey ?? asker.id ?? "";
    const used = answers.counts.get(one) ?? 0;
    if (used >= (together ? FORMS_PER_MINUTE_TOGETHER : FORMS_PER_MINUTE)) return Math.max(1, answers.since + 60_000 - now);
    answers.counts.set(one, used + 1);
    return undefined;
  };
  /** The sentence the app is held in (FR-66), or nothing: it takes changes. Read by every protocol made over it. */
  let holding: string | undefined;
  /** Where "Notify me" is kept: the host's, else this handler's memory for as long as it runs. */
  const subscriptions = options.subscriptions ?? memorySubscriptions();
  /** The views a person tidies: the host's, else this handler's memory. */
  const keptViews = options.views ?? memoryViews();
  /** What people could not do: the host's, else this handler's memory; nothing where the host keeps none. */
  const friction =
    options.friction === false
      ? undefined
      : frictionDoor({
          store: options.friction ?? memoryFriction({ ...(options.frictionRetentionDays !== undefined ? { retentionDays: options.frictionRetentionDays } : {}) }),
          ...(options.frictionRetentionDays !== undefined ? { retentionDays: options.frictionRetentionDays } : {}),
          ...(options.frictionPerMinute !== undefined ? { perMinute: options.frictionPerMinute } : {}),
        });
  let serving = serve(options.app, options.store as unknown as Store<AnySchema>, options.flush, options.migrated ?? []);
  /** What people told Graview: the host's, else this handler's memory; nothing where the host keeps none. Read back under the asker's sight. */
  const tellings = options.told === false ? undefined : toldDoor({ store: options.told ?? memoryTold(), app: () => serving.store as unknown as Store<AnySchema>, curates: (seat) => keepsTheApp(serving.store as never, seat) });
  /** Set while the declaration is being changed: every request and message waits for it. */
  let changing: Promise<void> | undefined;

  /*
   * THE CHANNEL IS THE HOST'S WORD (FR-52). `viaOf` when the host gave
   * one; the via header when it trusts the seat headers; else what the
   * route is. Never the client's body or message.
   */
  const viaFor = async (request: Request, seat: Principal, otherwise: string): Promise<string> => {
    const said = options.viaOf ? await options.viaOf(request, seat) : undefined;
    if (typeof said === "string" && said.length > 0) return said;
    const header = options.trustSeatHeaders ? request.headers.get(SEAT_HEADERS.via) : null;
    return header && header.length > 0 ? header : otherwise;
  };

  /*
   * WHO IS HERE. Keyed by participant, named by the seat the request
   * carries — a poster cannot claim to be somebody else's seat — and
   * stamped with the handler's clock, so expiry does not depend on two
   * browsers agreeing what time it is.
   */
  const ttl = options.presenceTtlMs ?? PRESENCE_TTL_MS;
  let here = new Map<string, Presence>();
  const alive = (): Presence[] => {
    here = foldPresence(here, [], Date.now(), ttl);
    return [...here.values()];
  };
  const arrive = (presence: Presence): void => {
    here = foldPresence(here, [presence], Date.now(), ttl);
  };
  const forget = (participant: string): void => {
    here = new Map(here);
    here.delete(participant);
  };
  const announce = (presence: Presence, ttlMs: number = VISITOR_PRESENCE_TTL_MS): void => {
    const now = Date.now();
    here = foldPresence(here, announcePresence([], presence, ttlMs, now), now, ttl);
    tellWhoIsHere();
    watchVisitors();
  };
  /*
   * A VISITOR WHOSE TIME IS UP IS SAID TO GO: a timer set by `nextExpiry`,
   * so every socket is told when an announced visitor's `until` passes,
   * with nothing else happening. A hibernating host sets its alarm the same way.
   */
  let visitorsGo: ReturnType<typeof setTimeout> | undefined;
  function watchVisitors(): void {
    if (visitorsGo) clearTimeout(visitorsGo);
    visitorsGo = undefined;
    const next = nextExpiry([...here.values()]);
    if (next === undefined) return;
    visitorsGo = setTimeout(() => {
      visitorsGo = undefined;
      tellWhoIsHere();
      watchVisitors();
    }, Math.max(0, next - Date.now()) + 1);
    (visitorsGo as { unref?: () => void }).unref?.();
  }

  /** Whether a form's answers are taken from inside a view (`HandlerOptions.forms`). */
  const takesForm = async (form: string, asker: Principal, request: Request): Promise<FormTaken> => (typeof options.forms === "function" ? options.forms(form, asker, request) : options.forms === true);

  async function route(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url, "http://localhost");
    // Answered from the declaration served once any change under way is made (FR-43).
    while (changing) await changing;
    const { store, wire, app } = serving;
    /*
     * WHICH DECLARATION, AND WHICH BUILD, ANSWERED (FR-43, FR-44): on every
     * answer a poll reads, so a client without a socket learns the
     * declaration changed — or that it runs another build — on its next one.
     */
    const buildOf = (seat: Principal, via: string): string | undefined => (typeof options.build === "function" ? options.build({ seat, via }) : options.build);
    const answering = (seat: Principal) => {
      const build = buildOf(seat, "api");
      return { version: app.version ?? 1, ...(build ? { build } : {}) };
    };

    /*
     * WHO IS ASKING, OR NOTHING. Health is the only route a stranger gets:
     * it says whether the store is well, not what is in it.
     */
    if (!seatOf && url.pathname !== "/graview/health") return unknownSeat(CANNOT_TELL);
    const seat = async (): Promise<Principal> => (seatOf as NonNullable<typeof seatOf>)(request);

    if (url.pathname === LIVE_PATH) {
      return send(426, { error: `${LIVE_PATH} is a WebSocket: open one, say hello, and the store's ops come to you. A plain request polls /graview/since instead.` });
    }

    /*
     * WHAT A SEAT MAY SEE NEVER LEAVES THE STORE (FR-02). Every read below is
     * of the store as the asking seat sees it: its graph without what the
     * policy keeps from it, and its log with every op in its place and the
     * ones that touched what it may not see withheld (FR-16).
     */
    // The routes with semantics are the protocol's, so a host that routes its own requests answers them the same (`post`, `state`, `since`).
    const asked = async (otherwise: string) => {
      const author = await seat();
      const via = await viaFor(request, author, otherwise);
      const build = buildOf(author, via);
      const opFormat = opFormatOf(url);
      return { seat: author, via, ...(build ? { build } : {}), ...(opFormat !== undefined ? { opFormat } : {}), ...(url.searchParams.get("whole") === "1" ? { whole: true } : {}) };
    };
    // A page opening on the copy it kept says what the copy is of (Graview HQ feature:f-page-keeps-its-copy).
    const kept = url.pathname === "/graview/state" ? keptOf(url) : undefined;
    const answered = (answer: WireAnswer) => send(answer.status, answer.body, answer.headers);

    if (url.pathname === "/graview/state") return answered(serving.protocol.state({ ...(await asked("api")), ...(kept ? { kept } : {}) }));

    // The whole long text of some records, as the asking seat is served them (`openDeferAbove`).
    if (url.pathname === FIELDS_PATH && request.method !== "GET" && request.method !== "HEAD") return send(405, { error: "/graview/fields is read with GET." });
    if (url.pathname === FIELDS_PATH) return answered(serving.protocol.fields(idsOf(url), await asked("api")));

    if (url.pathname === "/graview/since") {
      // A cursor this server gave (or, for one minor more, an old page's number): opaque on the wire, a seq here.
      const seq = seqAt(url.searchParams.get("seq") ?? -1);
      if (seq === undefined) return send(400, { error: "seq is a cursor this server gave: a welcome's, an ack's or an ops message's seq.", reason: "invalid" });
      return answered(serving.protocol.since(seq, await asked("api")));
    }

    if (url.pathname === UNIVERSE_PATH) {
      if (!options.universe) return send(410, { refused: "This host answers no universe question." });
      if (request.method !== "POST") return send(405, { refused: "A universe question is POSTed." });
      const asking = await seat();
      // The system seat reads every record; across apps a question is always somebody's.
      if (asking.kind === "system" && !asking.onBehalfOf) return send(403, { refused: "A universe question is asked as a person, never the system seat." });
      try {
        const question = await read(request);
        return send(200, options.universe(serving.store as unknown as Store<AnySchema>, serving.app as unknown as GraviewApp<AnySchema>, asking, question));
      } catch (error) {
        return send(400, { refused: error instanceof Error ? error.message : "That question could not be read." });
      }
    }

    if (url.pathname === HOST_DOOR_PATH) return send(200, { parts: await serving.protocol.hostWindow(await seat()) });

    if (url.pathname === "/graview/who") return send(200, { who: wire.whoFor(await seat(), alive()) });

    if (url.pathname === "/graview/here" && request.method === "POST") {
      const body = (await read(request)) as { presence?: Presence; seq?: unknown };
      if (!body.presence || typeof body.presence.participant !== "string" || typeof body.presence.stop !== "string") {
        return send(400, { error: "A presence is a participant and a stop.", reason: "invalid" });
      }
      const asking = await seat();
      const mine = presenceFrom(body.presence, asking, new Date(), undefined, mayLeadDeck(serving.store as unknown as Store<AnySchema>, asking));
      // A seat bounded by another's sight only looks: it is said to nobody as somebody here (Graview HQ feature:f-seat-bounded-by-another-seat).
      if (!isBounded(asking)) {
        arrive(mine);
        tellWhoIsHere();
      }
      const from = seqAt(body.seq);
      const since = from === undefined ? undefined : wire.since(asking, from);
      // Folded into the poll: the heartbeat carries back everybody else AND
      // the ops since, so being here costs no round trip of its own — in the
      // op format the poller said it reads, as `/graview/since` answers them (FR-210).
      // `participant` is the key the server holds this poller under, so it can leave itself out (FR-47).
      return send(200, {
        participant: mine.participant,
        who: wire.whoFor(asking, alive().filter((presence) => presence.participant !== mine.participant)),
        ...(since ? { ops: opsFor(opFormatOf(url), since, store), cursor: cursorAt(since.at(-1)?.seq ?? from!), ...(wire.behind(asking, from!) ? { reset: true } : {}) } : {}),
        ...answering(asking),
        // A poller that only says where it is learns the hold, and its end, here too (FR-66).
        ...(holding ? { held: holding } : {}),
      });
    }

    if (url.pathname === "/graview/leave" && request.method === "POST") {
      const body = (await read(request)) as { participant?: string };
      const asking = await seat();
      // Only your own: a seat says it has gone, never that somebody else has.
      // A seat bounded by another's sight is nobody here, and says nobody has gone (Graview HQ feature:f-seat-bounded-by-another-seat).
      if (typeof body.participant === "string" && !isBounded(asking) && ownsParticipant(asking, body.participant)) {
        forget(body.participant);
        tellWhoIsHere();
      }
      return send(200, { who: wire.whoFor(asking, alive()) });
    }

    if (url.pathname === "/graview/health") {
      /*
       * A STRANGER GETS HEALTH, AND NO ID (FR-55). The counts are the whole
       * store's; the links it names are only those the asking seat may be
       * told of — and somebody the host cannot tell is judged as a seat
       * with no id and no roles, so a store with sights names them nothing.
       */
      let asking: Principal = { kind: "human" };
      if (seatOf) {
        try {
          asking = await seat();
        } catch {
          // A poller the host does not recognize is still told whether the store is well.
        }
      }
      return send(200, {
        ...health(store as never, { seat: asking }),
        where: options.where ?? app.name,
        adapter: adapterName,
      });
    }

    if (url.pathname === "/graview/export") {
      const asking = await seat();
      // The log as the seat sees it, withheld ops under their opaque batch, as on every other route.
      return send(200, exportBundle(app, wire.seenFor(asking), { log: wire.seenLog(asking) }));
    }

    if (url.pathname === SUBSCRIPTIONS_PATH) {
      const answer = await answerSubscriptions(request.method, request.method === "POST" ? await read(request) : undefined, await seat(), { store, app: app.name, subscriptions });
      return send(answer.status, answer.body);
    }

    if (url.pathname === FRICTION_PATH) {
      if (!friction) return send(410, { error: "This host keeps no record of what people could not do.", reason: "missing" });
      // The author is the session's, as an act's is: `seat()`, never the body.
      const answer = await friction(request.method, request.method === "POST" ? await request.text() : "", await seat());
      return send(answer.status, answer.body, answer.headers);
    }

    if (url.pathname === TOLD_PATH || url.pathname.startsWith(`${TOLD_PATH}/`)) {
      if (!tellings) return send(410, { error: "This host keeps nothing of what people told Graview.", reason: "missing" });
      // The author is the session's, as an act's is: `seat()`, never the body.
      const answer = await tellings(request.method, url.pathname.slice(TOLD_PATH.length), request.method === "GET" || request.method === "DELETE" ? "" : await request.text(), await seat());
      return answer.status === 204 ? new Response(null, { status: 204 }) : send(answer.status, answer.body, answer.headers);
    }

    if (url.pathname === VIEWS_PATH) {
      const asking = await seat();
      const may = mayTidy(asking);
      const answer = await answerViews(request.method, request.method === "POST" ? await read(request) : undefined, may, keptViews, viewsSeen(asking));
      return send(answer.status, answer.body);
    }

    if (options.hostApi && url.pathname.startsWith("/api/")) {
      const answer = await options.hostApi.answer(request, seat, hostContext());
      if (answer) return answer;
    }

    /*
     * A VISITOR'S ANSWER FROM INSIDE A VIEW (HQ
     * feature:f-frame-view-window-open-form-file): the form's own page posts
     * its act as the visitor it was minted; a view has no such visitor, so
     * one is minted here, and the act goes the same way.
     */
    if (url.pathname === FORMS_PATH && request.method === "GET") {
      const asker = await seat();
      const taken: { name: string; title: string }[] = [];
      for (const [name, form] of Object.entries(app.forms ?? {})) if ((await takesForm(name, asker, request)) === true) taken.push({ name, title: form.title ?? name });
      return send(200, { forms: taken });
    }
    if (url.pathname.startsWith(`${FORMS_PATH}/`)) {
      if (request.method !== "POST") return send(405, { error: "An answer to a form is POSTed, as JSON: { values }.", reason: "invalid" });
      // As JSON, said so: a browser asks before another site's page sends that, and sends plain text unasked.
      if (!/^application\/json\s*(;|$)/i.test(request.headers.get("content-type") ?? "")) return send(415, { error: "An answer to a form is sent as application/json: { values }.", refused: true, reason: "invalid" });
      // Whoever may ask anything here may answer a form; a seat that only looks sends nothing.
      const asker = await seat();
      if (isBounded(asker)) return send(403, { error: "This seat only looks: it sends no form.", refused: true, reason: "forbidden" });
      const text = await request.text();
      let name = "";
      let body: { readonly values?: unknown; readonly via?: unknown } | null | undefined;
      try {
        name = decodeURIComponent(url.pathname.slice(FORMS_PATH.length + 1));
        body = text.length > MOST_FORM_BYTES * 2 ? undefined : (JSON.parse(text) as { values?: unknown; via?: unknown } | null);
      } catch {
        // Said below.
      }
      if (!body || typeof body !== "object") return send(400, { error: "An answer to a form is JSON, { values }, at most 64 KB of them.", refused: true, reason: "invalid" });
      // Said as `/graview/ops` says it: milliseconds in the body, seconds in the header.
      const tooSoon = (ms: number) => send(429, { error: "Too many answers at once. Try again in a moment.", busy: true, retryAfter: Math.max(0, Math.ceil(ms)) }, { "retry-after": String(Math.max(0, Math.ceil(ms / 1_000))) });
      const takes = Object.hasOwn(app.forms ?? {}, name) && (await takesForm(name, asker, request));
      if (typeof takes === "object" && takes !== null) return tooSoon(takes.retryAfter * 1_000);
      if (takes !== true) return send(404, { error: "This form is not open here.", refused: true, reason: "missing" });
      const call = visitorFormCall(app, name, body.values, store.allMutations() as never);
      if (!call.ok) return send(400, { error: call.sentence, refused: true, reason: "invalid" });
      const wait = tooMany(asker);
      if (wait !== undefined) return tooSoon(wait);
      const visitor = formVisitor(app, name, `form:${crypto.randomUUID()}`);
      senders.set(visitor, asker);
      const answer = await serving.protocol.post(JSON.stringify({ calls: [call.call], ...(typeof body.via === "string" ? { via: body.via } : {}) }), { seat: visitor, via: await viaFor(request, visitor, "web") });
      if (answer.landed) heldBackDurable();
      return answer.status === 200 ? send(200, formReceived(call.form)) : answered(answer);
    }

    if (url.pathname === "/graview/ops" && request.method === "POST") {
      const text = await request.text();
      // What the calls came through is the host's to say, never the body's (FR-52).
      const answer = await serving.protocol.post(text, await asked("api"));
      // Ops a failed flush had held back are durable now: down every socket.
      if (answer.landed) heldBackDurable();
      return answered(answer);
    }

    return send(404, { error: `Nothing at ${url.pathname}`, reason: "missing" });
  }

  /*
   * THE LIVE WIRE (FR-05), with each socket's state held here, in memory:
   * the host that holds it elsewhere uses `protocol` the same way. Every op
   * that lands is pushed down every socket in seq order, none skipped —
   * each as its seat may see it — and a socket's own call is answered by
   * its `ack`, which carries that call's ops, so they reach it once.
   */
  interface Live extends LivePeer {
    /** Set while this socket's own message is being answered, so its ops go in the ack rather than a push. */
    answering: boolean;
    open: boolean;
    readonly socket: LiveSocket;
  }
  const sockets = new Set<Live>();
  /*
   * A CHANGE THE HOST DID NOT TELL COSTS A MINUTE, NOT A WRONG PAGE (Graview
   * HQ feature:f-host-backed-kinds): while any socket is open, each reads
   * its seat's window again every `rereadEveryMs` and is sent what changed.
   * One timer a handler; none while no socket is open.
   */
  let rereading: ReturnType<typeof setInterval> | undefined;
  const rereadEvery = (): void => {
    if (!options.kindHost) return;
    if (sockets.size === 0) {
      if (rereading) clearInterval(rereading);
      rereading = undefined;
      return;
    }
    if (rereading) return;
    const every = typeof options.kindHost.rereadEveryMs === "number" && options.kindHost.rereadEveryMs > 0 ? options.kindHost.rereadEveryMs : HOST_REREAD_MS;
    rereading = setInterval(() => void serving.protocol.hostRead([...sockets].filter((live) => live.open)).catch(() => {}), every);
    (rereading as { unref?(): void }).unref?.();
  };
  const agentsFor = options.announceAgents === false ? 0 : typeof options.announceAgents === "number" ? options.announceAgents : VISITOR_PRESENCE_TTL_MS;
  const watch = (store: Store<AnySchema>): (() => void) => {
    // A sight that reads the clock moves at each instant it flips, and the sockets it took a record from are reset (Graview HQ feature:f-sights-say-a-control-plane): one timer a store, however many host it.
    const stopSights = tickEachSightFlip(store);
    const stopWatching = watchOps(store);
    return () => {
      stopSights();
      stopWatching();
    };
  };
  const watchOps = (store: Store<AnySchema>) =>
    store.subscribe((_diff, ops) => {
      serving.protocol.publish(
        ops,
        [...sockets].filter((live) => !live.answering),
      );
      if (agentsFor > 0) agentsWereHere(ops);
      if (options.onSubscriptionMatch && ops.length > 0) notify(store, ops);
      if (options.hostApi && ops.length > 0) options.hostApi.committed(ops, hostContext());
    });
  /** What the host API reads and runs through: the store served now, as each seat sees it, and the wire a page's calls land through. */
  /** What a seat may tidy, and whether it may add a view: one rule for both. */
  const mayTidy = (asking: Principal): KeptViewsMay => {
    const keeps = keepsTheApp(serving.store as never, asking);
    // A seat bounded by another's sight tidies nothing, whatever its host says of the member.
    return isBounded(asking) ? { views: false, declared: false } : (options.mayTidyViews?.(asking) ?? { views: keeps, declared: keeps });
  };
  /** What of the views a seat is told of: all, for whoever keeps the app; else those of the kinds it sees, and the views its host says it is handed. */
  const viewsSeen = (asking: Principal): ViewsSeen => {
    const store = serving.store as never as Store<AnySchema>;
    if (keepsTheApp(store, asking)) return {};
    const kept = new Set([...store.kindsKeptFrom(asking), ...store.modules.disabledKinds]);
    // Where the host says nothing and no frame views are pushed here, the views it hands are its own to say: every one.
    const view = options.viewsSeenBy?.(asking) ?? options.hostApi?.frameViewHandedTo?.(asking, kept);
    return { kind: (kind) => !kept.has(kind), ...(view ? { view } : {}) };
  };
  const hostContext = (): HostApiContext => {
    const { app, store, wire, protocol } = serving;
    return {
      app,
      store,
      seenFor: (seat) => wire.seenFor(seat),
      shown: (seat, ops) => wire.shown(seat, ops),
      mayAddViews: (seat) => mayTidy(seat).views,
      views: keptViews,
      post: async (seat, body) => {
        const answer = await protocol.post(body, { seat, via: "api" });
        if (answer.landed) heldBackDurable();
        return { status: answer.status, body: answer.body };
      },
    };
  };
  /*
   * NOTIFY ME (Roadmap f-notify-subscriptions): every commit judged against
   * the subscriptions to this app, each as its subscriber may see it, and
   * each match handed to the host's hook. A store that lists at once is
   * judged at once; one that answers a promise, when it answers — each
   * record as it stood just after the batch.
   */
  const report = (error: unknown) => console.error(`A subscription to ${serving.app.name} could not be told:`, error);
  // A run of typing is held until its typist stops, and told then as one (Roadmap f-collab-text).
  const told = holdTypingRuns(
    (match) => {
      const hook = options.onSubscriptionMatch;
      if (hook) void Promise.resolve().then(() => hook(match)).catch(report);
    },
    options.typingQuietMs !== undefined ? { quietMs: options.typingQuietMs } : {},
  );
  function notify(store: Store<AnySchema>, ops: readonly Operation[]): void {
    const app = serving.app.name;
    const match = (all: readonly Subscription[], members: readonly Person[] | undefined) => {
      let matches: SubscriptionMatch[];
      try {
        matches = matchSubscriptions(store, ops, all, { app, ...(members ? { people: members } : {}) });
      } catch (error) {
        report(error);
        return;
      }
      for (const match of matches) told.tell(match);
    };
    /* Each subscriber as the host says they are now, when it says: at once where it answers at once. */
    const tellAs = (listed: readonly Subscription[], members: readonly Person[] | undefined) => {
      // Everybody a message names is told unasked, where the host says who its members are.
      const all = members ? [...listed, ...mentionSubscriptions(store, ops, listed.filter((one) => one.app === app), app, members)] : listed;
      const now = options.subscriberNow;
      if (!now) return match(all, members);
      const mine = all.filter((one) => one.app === app);
      const answers = mine.map((one) => now(one.who));
      const judged = (whos: readonly (Principal | undefined)[]) => mine.flatMap((one, at) => (whos[at] === undefined ? [] : [{ ...one, who: whos[at]! }]));
      if (answers.every((answer) => !(answer instanceof Promise))) return match(judged(answers as readonly (Principal | undefined)[]), members);
      void Promise.all(answers).then((whos) => match(judged(whos), members), report);
    };
    const tell = (all: readonly Subscription[]) => {
      // Asked only where a message was said; a directory that fails keeps nobody from what they subscribed to.
      const talk = ops.some((op) => op.primitives.some((one) => (one.op === "add-node" ? one.node.kind === "message" : (one.op === "patch-node" && "body" in one.after) || (one.op === "splice-text" && one.field === "body"))));
      if (!talk || options.people === undefined) return tellAs(all, undefined);
      const without = (error: unknown) => {
        report(error);
        return undefined;
      };
      let asked: readonly Person[] | undefined | Promise<readonly Person[]>;
      try {
        asked = typeof options.people === "function" ? options.people(ops[0]!.author) : options.people;
      } catch (error) {
        asked = without(error);
      }
      if (asked instanceof Promise) void asked.catch(without).then((members) => tellAs(all, members)).catch(report);
      else tellAs(all, asked);
    };
    try {
      const listed = subscriptions.list();
      if (Array.isArray(listed)) tell(listed as readonly Subscription[]);
      else void (listed as Promise<readonly Subscription[]>).then(tell).catch(report);
    } catch (error) {
      report(error);
    }
  }
  let unsubscribe = watch(serving.store);
  /*
   * Every op is pushed as it lands — but one whose flush failed is held
   * back from every socket until a flush holds it (`liveProtocol`'s
   * `flush`). When one does, each socket is caught up from its cursor.
   */
  function heldBackDurable(except?: Live): void {
    serving.protocol.publish(
      [],
      [...sockets].filter((live) => live !== except && !live.answering),
    );
  }
  /*
   * AN AGENT THAT ACTED IS IN THE ROOM (FR-47), standing over the last
   * thing it wrote: once per agent per change, and not at all for one that
   * holds a socket here, which is in the room as itself already.
   */
  // A socket keeps its seat, or the host's key for it (`seatKey`).
  const seated = (live: Live): Principal | undefined => (typeof live.seat === "string" ? options.seatOfKey?.(live.seat) : live.seat);
  /*
   * A LEAD IS JUDGED AGAIN WHEN THE DECLARATION CHANGES: a socket's deck
   * stands while the socket does, so a seat the new declaration lets take
   * no act leads no longer: every page that asks who is here after the
   * change, a socket's on its hello again, reads no lead from it.
   */
  function leadsJudgedAgain(): boolean {
    let dropped = false;
    for (const live of sockets) {
      const presence = live.participant ? here.get(live.participant) : undefined;
      if (presence?.deck?.leads === undefined) continue;
      const seat = seated(live);
      if (seat && mayLeadDeck(serving.store, seat)) continue;
      const { leads: _leads, ...deck } = presence.deck;
      here = new Map(here).set(presence.participant, { ...presence, deck });
      dropped = true;
    }
    return dropped;
  }
  function agentsWereHere(ops: readonly Operation[]): void {
    const last = new Map<string, Operation>();
    for (const op of ops) if (op.author.kind === "agent") last.set(`${op.author.id ?? ""}`, op);
    let told = false;
    for (const op of last.values()) told = agentIsHere(op.author, { over: op.writes[0] ?? null }) || told;
    if (told) tellWhoIsHere();
  }
  /** Stands an agent seat in the room for `agentsFor`, unless it is not an agent, is held by a socket here, or the host said not to. */
  function agentIsHere(author: Parameters<typeof visitorPresence>[0], standing: { readonly over?: string | null } = {}): boolean {
    if (agentsFor <= 0 || author.kind !== "agent") return false;
    if ([...sockets].some((live) => seated(live)?.kind === "agent" && seated(live)?.id === author.id)) return false;
    const now = Date.now();
    here = foldPresence(here, announcePresence([], visitorPresence(author, { ...standing, now: new Date(now) }), agentsFor, now), now, ttl);
    // Said to go when its time is up, as an announced visitor is.
    watchVisitors();
    return true;
  }
  const onCall = (call: { readonly principal: Principal }): void => {
    if (agentIsHere(call.principal)) tellWhoIsHere();
  };
  /*
   * A socket's presence stands while the socket does; the TTL is for a
   * poller that went quiet, and a socket that went quiet is closed.
   */
  const standing = (): Presence[] => {
    const now = new Date().toISOString();
    const held: Presence[] = [];
    for (const live of sockets) {
      const presence = live.participant ? here.get(live.participant) : undefined;
      if (presence) held.push({ ...presence, at: now });
    }
    if (held.length > 0) here = foldPresence(here, held, Date.now(), ttl);
    return alive();
  };
  function tellWhoIsHere(): void {
    if (sockets.size === 0) return;
    serving.protocol.tell(standing(), sockets);
  }

  /*
   * A page cannot set headers on a WebSocket. A store that trusts the seat
   * headers — loopback only — reads them from the upgrade's query instead,
   * under the same names; one that asks its own `seatOf` is handed the
   * request as it came.
   */
  const seatRequest = (request: Request): Request => {
    if (options.seatOf || !options.trustSeatHeaders || request.headers.has(SEAT_HEADERS.seat)) return request;
    const query = new URL(request.url, "http://localhost").searchParams;
    const headers = new Headers(request.headers);
    let found = false;
    for (const name of Object.values(SEAT_HEADERS)) {
      const value = query.get(name);
      if (value !== null) {
        headers.set(name, value);
        found = true;
      }
    }
    return found ? new Request(request.url, { headers }) : request;
  };

  async function seatFor(request: Request): Promise<LiveSocketState | Response> {
    if (!seatOf) return unknownSeat(CANNOT_TELL);
    const asked = seatRequest(request);
    try {
      const seat = await seatOf(asked);
      const via = await viaFor(asked, seat, "web");
      // The host's key for the seat, when it keeps one, and the build this socket is served by.
      const build = typeof options.build === "function" ? options.build({ seat, via }) : undefined;
      // The seat's key, never its tab's: a key made from the session would be one view per tab.
      // A seat bounded by another's sight keeps itself, never the host's key for it: a key the host makes of an account names the member alone.
      return serving.protocol.open((isBounded(seat) ? undefined : options.seatKey?.(seatOfTab(seat))) ?? seat, via, build ? { build } : {});
    } catch (error) {
      return unknownSeat(error instanceof Error ? error.message : String(error));
    }
  }

  async function connect(request: Request, socket: LiveSocket): Promise<LiveConnection | Response> {
    const state = await seatFor(request);
    if (state instanceof Response) return state;
    const live: Live = {
      ...state,
      socket,
      answering: false,
      open: true,
      send: (text) => {
        if (live.open) socket.send(text);
      },
      // A socket whose seat the host lost is closed, so its client opens a new one.
      close: (code, reason) => {
        if (!live.open) return;
        live.open = false;
        sockets.delete(live);
        socket.close?.(code, reason);
      },
    };
    const hear = async (text: string): Promise<void> => {
      const was = live.participant;
      live.answering = true;
      let received;
      try {
        // A message that came while the declaration was changing is answered under the new one (FR-43).
        while (changing) await changing;
        received = await serving.protocol.receive(live, text, standing(), sockets);
      } finally {
        live.answering = false;
      }
      if (live.cursor !== undefined) {
        sockets.add(live);
        rereadEvery();
        // What landed while this socket's own answer waited for its flush, after its ack.
        serving.protocol.publish([], [live]);
      }
      // Ops a failed flush had held back are durable now: down every other socket too.
      if (received.landed) heldBackDurable(live);
      if (received.presence) {
        arrive(received.presence);
        tellWhoIsHere();
      } else if (received.presence === null && was) {
        forget(was);
        tellWhoIsHere();
      }
    };
    /*
     * One message at a time, in the order they came: a call waits for the
     * one before it, so an ack never overtakes the push or ack before it.
     */
    let queue: Promise<void> = Promise.resolve();
    return {
      receive(text) {
        queue = queue.then(() => hear(text)).catch(() => {});
      },
      close() {
        live.open = false;
        sockets.delete(live);
        rereadEvery();
        if (live.participant) {
          forget(live.participant);
          delete live.participant;
          tellWhoIsHere();
        }
      },
    };
  }

  /*
   * THE DECLARATION CHANGED (FR-43). What is pending on the old store is
   * written, the new store is opened (or handed over), and every socket is
   * told by the protocol over the new one, which forgets their cursors: a
   * seq of the old store means nothing on the new one. Meanwhile every
   * request and message waits, so nothing lands on the store let go.
   */
  const swap: Swap = async (app, open) => {
    while (changing) await changing;
    let done: () => void = () => {};
    changing = new Promise<void>((resolve) => (done = resolve));
    try {
      const kindHost = kindHostFor(app);
      await flush();
      const next = await open();
      unsubscribe();
      serving = serve(app, next.store, next.flush ?? serving.flush, next.migrated, kindHost);
      unsubscribe = watch(serving.store);
      serving.protocol.declared(sockets);
      if (leadsJudgedAgain()) tellWhoIsHere();
    } finally {
      changing = undefined;
      done();
    }
  };

  const handler: Omit<StoreHandler<S>, "declarationChanged"> = {
    get store() {
      return serving.store as unknown as Store<S>;
    },
    get protocol() {
      return serving.protocol as unknown as LiveProtocol<S>;
    },
    connect,
    seatFor,
    announce,
    onCall,
    hostChanged: (changed) => serving.protocol.hostRead([...sockets], changed),
    hold(sentence) {
      const said = sentence.trim();
      holding = said.length > 0 ? said : "This app takes no changes for now.";
      serving.protocol.heldChanged(sockets);
    },
    release() {
      if (holding === undefined) return;
      holding = undefined;
      serving.protocol.heldChanged(sockets);
    },
    pins() {
      const floor = serving.protocol.floor(sockets);
      return floor === undefined ? [] : [floor];
    },
    handle: async (request) => {
      try {
        return await route(request);
      } catch (error) {
        return send(500, { error: error instanceof Error ? error.message : String(error) });
      }
    },
    async close() {
      if (visitorsGo) clearTimeout(visitorsGo);
      for (const live of sockets) {
        live.open = false;
        try {
          live.socket.close?.(1001, "The store is closing.");
        } catch {
          // Already gone.
        }
      }
      sockets.clear();
      rereadEvery();
      unsubscribe();
      options.hostApi?.close();
      told.flush();
      await flush();
    },
  };
  return { handler, swap };
}

