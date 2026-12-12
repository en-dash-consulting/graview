/*
 * WHO IS WHERE — a fact about a person at a screen, not a change to the graph.
 *
 * Presence never enters the op log. It is a payload each viewer sends about
 * itself — which stop it is on, what it is hovering, where its robot stands
 * — and each viewer draws everybody else on ITS OWN map from those facts,
 * so two windows of different sizes agree about who is at the tasks plot
 * without agreeing about a single pixel. The channel that carries it is
 * behind one interface with two implementations in `@graview/ship`: a
 * BroadcastChannel between tabs of one origin, and two routes on the served
 * store folded into the poll it already makes.
 */

import { signedOutSeat } from "./mutations/vote-suggestion.js";
import { AUTHOR_KINDS, type AuthorKind } from "./ops/types.js";
import type { Principal } from "./permissions/types.js";

export interface PresenceRobot {
  /** What the robot stands at: a node id, `kind:<kind>`, or null for its dock. */
  readonly at: string | null;
  readonly mode: string;
}

/**
 * A CARET IN A FIELD TYPED TOGETHER (Roadmap f-collab-text, phase 4): the
 * selection somebody holds in one field of one record, in UTF-16 code
 * units of the text as their page showed it once their log held `rev` ops.
 * Another page carries it over the typing its own log took since, by
 * anybody else, so it stands on the same word there. `anchor` is where the
 * selection began, `head` where the caret is; they are equal for a caret.
 */
export interface PresenceCaret {
  readonly node: string;
  readonly field: string;
  readonly anchor: number;
  readonly head: number;
  /** How many ops the log they read it against held: `store.log.length`. */
  readonly rev: number;
}

/**
 * WHERE SOMEBODY STANDS IN A DECK (Graview HQ feature:f-present-lead-and-follow):
 * a view that presents, the slide and build step their page shows, and
 * whether they lead it. Said with the rest of their presence, never kept:
 * the lead moves with every key press, and a key press is no act with an
 * undo and a line in history. Only where they stand is said, never what a
 * slide shows: a follower's page draws its own slides from what it may see.
 */
export interface PresenceDeck {
  /** The view presented, by its name. */
  readonly view: string;
  /** The slide shown, from 0, as this person's page counts its slides. */
  readonly slide: number;
  /** How many of that slide's build steps are shown, from 0. */
  readonly build: number;
  /**
   * The slide's own name (`data-slide="intro"`), where the view names its
   * slides: how a follower whose role hides some slides finds the same one,
   * though they count them differently. `""` when it names a record the
   * reader may not see; absent where the view names none.
   */
  readonly key?: string;
  /** Since when they lead this deck, ISO: the latest to take the lead leads. Absent for one who does not lead. */
  readonly leads?: string;
  /** When they last moved the deck by their own hand, ISO. */
  readonly moved?: string;
  /** When the talk's timer started, ISO: the lead's is the one every presenter view shows. */
  readonly started?: string;
}

export interface Presence {
  /** `kind:id:session` — the op log's own reading of an author, so a figure and its edits agree. */
  readonly participant: string;
  /** What they are: a person, an agent, a rule, a system. A server says it from the seat (FR-47); absent from an older word, read the key. */
  readonly kind?: Participant["kind"];
  /** What to call them. Absent for an anonymous viewer, who is counted rather than drawn. */
  readonly name?: string;
  /** The id of the person an agent acts for (FR-47), from its seat — never from what a client claims. */
  readonly onBehalfOf?: string;
  /** What to call that person: "Claude, for Ada". Withheld with `onBehalfOf` from a seat that may not see them. */
  readonly onBehalfOfName?: string;
  readonly hue: number;
  /** Where they are: `toUrl(view)`, the complete answer. */
  readonly stop: string;
  /** What they are hovering, when they have chosen to share it. */
  readonly over?: string | null;
  /** Their seat's robot, if it has a body somewhere. */
  readonly robot?: PresenceRobot;
  /** Where their caret stands in a field typed together (Roadmap f-collab-text), while they are typing in it. */
  readonly caret?: PresenceCaret;
  /** Where they stand in a deck they present, and whether they lead it (Graview HQ feature:f-present-lead-and-follow). */
  readonly deck?: PresenceDeck;
  /** When they last said so, ISO. */
  readonly at: string;
  /**
   * When an ANNOUNCED visitor goes, ISO (FR-47): an agent acting over MCP or
   * an RPC, a polling tab — somebody without a socket, stamped by a host.
   * Until then they stand without a heartbeat; after it, they are gone.
   */
  readonly until?: string;
  /**
   * HELD BY AN OPEN SOCKET, as the server says it — never a client: this
   * presence stands as long as the server lists it, whatever its `at`. The
   * server drops it the moment the socket closes, so it needs no heartbeat
   * to stay, and a client holding a list it was told does not expire it.
   */
  readonly held?: "socket";
}

export interface PresenceChannel {
  /**
   * Say where you are. Called on every change and on every heartbeat; a
   * channel whose server holds it by socket says it again only on a change.
   */
  here(presence: Presence): void;
  /** Told who else is here, every time that changes. Returns the way to stop listening. */
  onWho(listener: (who: readonly Presence[]) => void): () => void;
  /** Say you have gone, and stop. */
  leave(): void;
  /**
   * SAY ANOTHER PARTICIPANT THIS PAGE SPEAKS FOR (Roadmap
   * f-menu-type-anything): the app's AI thinking for the person at this
   * page — "Graview, for Ada" — as a word of its own beside theirs. Said on
   * every heartbeat while it stands; said once with `until` now when it
   * goes. Leaves this page's own word, and its leaving, as they are. A
   * channel without it carries only the page's own word, and the page shows
   * the AI to itself.
   */
  alsoHere?(presence: Presence): void;
}

/** How long a presence stands after its last word: three missed heartbeats at the poll's own pace. */
export const PRESENCE_TTL_MS = 2500;

/**
 * HOW LONG A PRESENCE FROM SOMEWHERE ELSE STANDS (FR-13). A list that came
 * over a wire was stamped by a server's clock and read by a browser's, and
 * it arrives at the poll's pace rather than the heartbeat's, so it is given
 * four times a tab's own grace. Past it a participant is gone whether or
 * not the channel ever said so: a host's channel that forgets to drop
 * somebody does not keep them on the map.
 */
export const REMOTE_PRESENCE_TTL_MS = PRESENCE_TTL_MS * 4;

/**
 * HOW LONG AN ANNOUNCED VISITOR STANDS (FR-47) when a host does not say:
 * an agent between two calls is thinking, not gone.
 */
export const VISITOR_PRESENCE_TTL_MS = 30_000;

/**
 * WHAT TO CALL THEM, in a room: "Claude, for Ada" for an agent whose
 * person may be named, the name alone otherwise, and "" for an anonymous
 * viewer, who is counted rather than drawn.
 */
export function presenceName(presence: Presence): string {
  const name = presence.name ?? "";
  return name && presence.onBehalfOfName ? `${name}, for ${presence.onBehalfOfName}` : name;
}

/**
 * Whether a presence still stands at `now`: while a socket holds it, until
 * its announced time, or within the TTL of its last word.
 */
export function presenceStands(presence: Presence, now: number, ttlMs: number = PRESENCE_TTL_MS): boolean {
  if (presence.held === "socket") return true;
  if (presence.until !== undefined) return now < Date.parse(presence.until);
  return now - Date.parse(presence.at) < ttlMs;
}

/**
 * WHEN THE NEXT VISITOR GOES, in epoch ms: the earliest `until` still ahead
 * of `now` in `who`, or undefined when nobody standing has one (a socket's
 * presence goes when its socket closes, a poller's by its host's TTL). A
 * host that keeps `who` itself sets its alarm by it — a Durable Object's
 * `setAlarm`, a timer — and tells the room then, so a visitor whose time
 * is up leaves every map without anything else happening.
 */
export function nextExpiry(who: readonly Presence[], now: number = Date.now()): number | undefined {
  let next: number | undefined;
  for (const presence of who) {
    if (presence.until === undefined || presence.held === "socket") continue;
    const until = Date.parse(presence.until);
    if (Number.isFinite(until) && until > now && (next === undefined || until < next)) next = until;
  }
  return next;
}

/** The parts of a participant key: who, and which tab of theirs. */
export interface Participant {
  readonly kind: AuthorKind;
  readonly id?: string;
  readonly session?: string;
}

const PARTICIPANT_KINDS: ReadonlySet<string> = new Set(AUTHOR_KINDS);

/**
 * THE ONE DIALECT. A participant is `kind:id:session`: the op log's own
 * reading of an author (`Author.kind`, `.id`, `.session`), a figure's key on
 * the map, and what the wire's presence routes carry, so a figure and its
 * edits are the same person by construction. A host that says who is here
 * from its own server writes this, and only this.
 */
export function participantKey(participant: Participant): string {
  return `${participant.kind}:${participant.id ?? ""}:${participant.session ?? ""}`;
}

/**
 * A participant key read back. The kind is everything before the first
 * colon and the session everything after the last, so an id that holds a
 * colon (`mcp:claude`) survives. Null for anything that is not a key.
 */
export function parseParticipant(key: string): (Participant & { readonly session: string }) | null {
  const first = key.indexOf(":");
  const last = key.lastIndexOf(":");
  if (first < 0 || last === first) return null;
  const kind = key.slice(0, first);
  if (!PARTICIPANT_KINDS.has(kind)) return null;
  const id = key.slice(first + 1, last);
  return { kind: kind as Participant["kind"], ...(id ? { id } : {}), session: key.slice(last + 1) };
}

/**
 * The others as they are now: what arrived, minus what has gone quiet, minus
 * yourself. Pure, so a test can ask what a viewer sees without a channel.
 */
export function foldPresence(
  known: ReadonlyMap<string, Presence>,
  arrived: readonly Presence[],
  now: number,
  ttlMs: number = PRESENCE_TTL_MS,
  self?: string,
): Map<string, Presence> {
  const next = new Map<string, Presence>();
  for (const [participant, presence] of known) {
    if (presenceStands(presence, now, ttlMs)) next.set(participant, presence);
  }
  for (const presence of arrived) {
    if (!presenceStands(presence, now, ttlMs)) {
      next.delete(presence.participant);
      continue;
    }
    const held = next.get(presence.participant);
    if (!held || Date.parse(held.at) <= Date.parse(presence.at)) next.set(presence.participant, presence);
  }
  if (self !== undefined) next.delete(self);
  return next;
}

/** Two presences that would draw the same figure in the same place. */
export function samePresence(a: Presence | undefined, b: Presence | undefined): boolean {
  if (!a || !b) return a === b;
  return (
    a.participant === b.participant &&
    a.kind === b.kind &&
    a.name === b.name &&
    a.onBehalfOf === b.onBehalfOf &&
    a.onBehalfOfName === b.onBehalfOfName &&
    a.until === b.until &&
    a.held === b.held &&
    a.hue === b.hue &&
    a.stop === b.stop &&
    (a.over ?? null) === (b.over ?? null) &&
    (a.robot?.at ?? null) === (b.robot?.at ?? null) &&
    (a.robot?.mode ?? null) === (b.robot?.mode ?? null) &&
    JSON.stringify(a.caret) === JSON.stringify(b.caret) &&
    JSON.stringify(a.deck) === JSON.stringify(b.deck)
  );
}

/**
 * WHO LEADS A DECK (Graview HQ feature:f-present-lead-and-follow): of those
 * presenting `view` who say they lead it, the latest to take the lead —
 * so taking it over needs nobody's leave, and the one it was taken from
 * reads that they no longer lead from the same words. Ties go to the
 * participant key, so every page names the same lead.
 */
export function deckLead(who: Iterable<Presence>, view: string): Presence | undefined {
  let lead: Presence | undefined;
  for (const presence of who) {
    const since = presence.deck?.view === view ? presence.deck.leads : undefined;
    if (since === undefined) continue;
    const held = lead?.deck?.leads;
    if (!lead || held === undefined || Date.parse(since) > Date.parse(held) || (since === held && presence.participant > lead.participant)) lead = presence;
  }
  return lead;
}

/** How far ahead of a host's clock a claim to lead a deck may be dated: a page's clock a little fast, never a claim made to hold the lead. */
export const LEAD_AHEAD_MS = 30_000;

/**
 * WHETHER A SEAT MAY LEAD A DECK: it is somebody in particular — not a
 * seat the host serves every signed-out visitor as, nor a visitor, as a
 * vote asks (`signedOutSeat`) — and it has edit access: the store takes
 * changes, and the seat may take at least one of the app's acts (any act:
 * a member who may only answer an RSVP may lead too). A host reads it
 * before it keeps a claim to lead (`deckOf`), as a page does before it
 * offers the lead.
 */
export function mayLeadDeck<P extends Principal>(store: { readonly readOnly: boolean; permittedMutations(principal: P): readonly unknown[] }, principal: P): boolean {
  return !store.readOnly && !signedOutSeat(principal) && store.permittedMutations(principal).length > 0;
}

/**
 * A DECK AS A CLIENT SAID IT, kept only when it is one: a view's name, a
 * slide and a build step, a slide's name and three times, each in bounds.
 * `mayLead` false drops a claim to lead: only a seat with edit access may
 * take the lead. A claim dated more than `LEAD_AHEAD_MS` past `now` is
 * dropped too, so no clock holds the lead by being set ahead. What a host
 * runs on everything a client says of a deck.
 */
export function deckOf(said: unknown, mayLead: boolean, now: number = Date.now()): PresenceDeck | undefined {
  if (typeof said !== "object" || said === null) return undefined;
  const { view, slide, build, key, leads, moved, started } = said as Record<string, unknown>;
  const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value < 10_000;
  const time = (value: unknown): value is string => typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));
  if (typeof view !== "string" || view.length === 0 || view.length > 200 || !count(slide) || !count(build)) return undefined;
  return {
    view,
    slide,
    build,
    ...(typeof key === "string" && key.length <= 200 ? { key } : {}),
    ...(mayLead && time(leads) && Date.parse(leads) <= now + LEAD_AHEAD_MS ? { leads } : {}),
    ...(time(moved) ? { moved } : {}),
    ...(time(started) ? { started } : {}),
  };
}
