import { type AnySchema, type Author, type Presence, type PresenceCaret, type Principal, type Store, VISITOR_PRESENCE_TTL_MS, anyInChain, boundPeopleFor, deckOf, hidesFrom, hueFor, isSharedSeat, labelOf, nameKey, parseParticipant, participantKey, profileOf, readsPublished, recordsOf, seatLens, seatsOf, seenBy, seesId, sha256Hex, visitorAskerOf } from "@graview/core";
import { servesPast } from "@graview/core/seat";
import type { LiveSocketState } from "./shape.js";
import { keptField } from "./wire.js";

/*
 * PRESENCE: who is here, where each caret stands, and what each seat is
 * told of the others, names it may not see left out. Moved whole from
 * `../live-protocol.ts`, which exports again what it exported.
 */

/** For whom an author acts, as a presence says it: the person's id and name, or nothing. */
export const forWhom = (author: Author): Pick<Presence, "onBehalfOf" | "onBehalfOfName"> =>
  author.onBehalfOf?.id ? { onBehalfOf: author.onBehalfOf.id, ...(author.onBehalfOf.name ? { onBehalfOfName: author.onBehalfOf.name } : {}) } : {};

/** Who at the screen, as history says it: "Mia (Nick)", where the seat carries a profile. A name a client claimed that already says so is the account's it claimed, and not said twice. */
export function nameAtTheScreen(author: Author, account: string | undefined): string | undefined {
  const profile = profileOf(author);
  if (!profile) return account;
  return !account || account.startsWith(`${profile.name} (`) ? (account ?? profile.name) : `${profile.name} (${account})`;
}

/**
 * THE ONE VISITOR A SESSION IS, on the seat every signed-out visitor shares:
 * a digest of the visitor its host names, never the host's key, at the
 * front of the session, so one visitor's presence is never another's to
 * say has gone. `n.` where the seat names no visitor, which nobody owns.
 * Undefined for every other seat.
 */
export function visitorSessionPart(seat: Principal): string | undefined {
  if (!isSharedSeat(seat)) return undefined;
  const visitor = visitorAskerOf(seat);
  return visitor === undefined ? "n." : `v${sha256Hex(visitor).slice(0, 12)}.`;
}

/** A session held under the visitor it is (`visitorSessionPart`), once. */
export const sessionOf = (seat: Principal, session: string): string => {
  const part = visitorSessionPart(seat);
  return part === undefined || session.startsWith(part) ? session : `${part}${session}`;
};

/**
 * A PRESENCE AS THE SERVER BUILDS IT. Keyed by the seat — a client cannot
 * claim to be somebody else — with only the session taken from what it
 * said, and stamped with the server's clock. What it is, and for whom it
 * acts, are the seat's (FR-47): a claimed `kind`, `onBehalfOf`, `until` or
 * `held` is dropped, and the seat's name stands over a claimed one. `participant`
 * is the key the server already gave this socket (its welcome said it):
 * given, the claimed key is not read at all. A deck is kept only as one
 * (`deckOf`), and its claim to lead only when `mayLead` says the seat has
 * edit access (Graview HQ feature:f-present-lead-and-follow).
 */
export function presenceFrom(told: Presence, seat: Principal, now: Date = new Date(), participant?: string, mayLead = false): Presence {
  const { participant: claimed, kind: _kind, name: claimedName, onBehalfOf: _for, onBehalfOfName: _forName, until: _until, held: _held, at: _at, caret: claimedCaret, deck: claimedDeck, ...said } = told;
  const caret = caretOf(claimedCaret);
  const deck = deckOf(claimedDeck, mayLead, now.getTime());
  // The session is what follows the seat's own `kind:id:` — an id may hold a colon (`shopper:bethan`).
  const own = `${seat.kind}:${seat.id ?? ""}:`;
  const after = claimed.startsWith(own) ? claimed.slice(own.length) : (claimed.split(":").at(-1) ?? "");
  // A seat with no id has a session with no colon, or `kind::odd:s` would be the key of an id that begins with one.
  const session = seat.id ? after : (after.split(":").at(-1) ?? "");
  // Always the seat's own namespace: one with no id is `kind::session`, where no identified person stands.
  const key = participant ?? participantKey({ kind: seat.kind, ...(seat.id ? { id: seat.id } : {}), session: sessionOf(seat, session) });
  const name = nameAtTheScreen(seat, seat.name ?? claimedName);
  return { ...said, participant: key, kind: seat.kind, ...(name ? { name } : {}), ...forWhom(seat), ...(caret ? { caret } : {}), ...(deck ? { deck } : {}), at: now.toISOString() };
}

/**
 * WHETHER A PARTICIPANT KEY IS THIS SEAT'S OWN, to say it has gone: under
 * its `kind:id:`, or — for a seat with no id — `kind::session` and nothing
 * more, so an id that begins with a colon is not reached through it. On
 * the seat signed-out visitors share, only the same visitor's session.
 */
export function ownsParticipant(seat: Principal, key: string): boolean {
  const own = `${seat.kind}:${seat.id ?? ""}:`;
  if (!key.startsWith(own)) return false;
  // On the seat signed-out visitors share, only the same visitor's, and nothing for one that names no visitor.
  const part = visitorSessionPart(seat);
  if (part !== undefined && (part === "n." || !key.slice(own.length).startsWith(part))) return false;
  return seat.id ? true : !key.slice(own.length).includes(":");
}

/** A caret as a client said it (Roadmap f-collab-text), kept only when it is one: a record, a field, and three counts. */
export function caretOf(said: unknown): PresenceCaret | undefined {
  if (typeof said !== "object" || said === null) return undefined;
  const { node, field, anchor, head, rev } = said as Record<string, unknown>;
  const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  if (typeof node !== "string" || typeof field !== "string" || node.length > 512 || field.length > 512 || !count(anchor) || !count(head) || !count(rev)) return undefined;
  return { node, field, anchor, head, rev };
}

/**
 * A VISITOR WITHOUT A SOCKET, as a host announces it (FR-47): an agent
 * acting over MCP or an RPC, a polling tab. Built from the author the host
 * already trusts — what it is, what it is called, for whom — keyed
 * `kind:id:visit` unless a session is given, so every call by one agent
 * refreshes one figure rather than adding another.
 */
export function visitorPresence(
  author: Author,
  options: { readonly session?: string; readonly stop?: string; readonly over?: string | null; readonly hue?: number; readonly now?: Date } = {},
): Presence {
  const name = nameAtTheScreen(author, author.name ?? author.id);
  return {
    participant: participantKey({ kind: author.kind, ...(author.id ? { id: author.id } : {}), session: options.session ?? author.session ?? "visit" }),
    kind: author.kind,
    ...(name ? { name } : {}),
    ...forWhom(author),
    hue: options.hue ?? hueFor(author.id ?? author.kind),
    stop: options.stop ?? "",
    ...(options.over !== undefined ? { over: options.over } : {}),
    at: (options.now ?? new Date()).toISOString(),
  };
}

/**
 * WHO IS HERE, WITH ONE MORE (FR-47) — for a host that holds `who` itself,
 * as a hibernating one does. The visitor is stamped now and stands until
 * `ttlMs` from now; the same participant announced again replaces it, and
 * anybody whose announced time has passed is dropped. Pure: keep what it
 * answers, and hand it to `receive` and `tell`.
 */
export function announcePresence(who: readonly Presence[], presence: Presence, ttlMs: number = VISITOR_PRESENCE_TTL_MS, now: number = Date.now()): Presence[] {
  const stamped: Presence = { ...presence, at: new Date(now).toISOString(), until: new Date(now + ttlMs).toISOString() };
  return [...who.filter((one) => one.participant !== presence.participant && (one.until === undefined || now < Date.parse(one.until))), stamped];
}

/**
 * WHO IS HERE, AS THE SOCKETS SAY IT: a presence whose participant one of
 * the host's sockets holds is held by that socket (`held: "socket"`, and no
 * `until` — it stands while the socket does); everybody else, a visitor
 * with its `until` among them, as the host built them. A new list: the
 * host's own is not changed.
 */
export function heldBySockets(who: readonly Presence[], peers: Iterable<Pick<LiveSocketState, "participant">>): Presence[] {
  const held = new Set<string>();
  for (const peer of peers) if (peer.participant) held.add(peer.participant);
  if (held.size === 0) return [...who];
  return who.map((presence) => {
    if (!held.has(presence.participant)) return presence;
    const { until: _until, ...standing } = presence;
    return { ...standing, held: "socket" };
  });
}

/** A key for a socket that has not said one, minted by the server: the welcome tells the client what it is. */
export const mintSession = (): string => globalThis.crypto.randomUUID().slice(0, 8);

/**
 * WHO IS HERE, AS ONE SEAT MAY BE TOLD (FR-02). Somebody whose own record
 * the seat may not see is not shown to it at all; anybody else is, without
 * where they stand or what they hover when that names a record the seat
 * may not see. A participant whose id is no record is shown as they are.
 * `namesHidden` says whether a slide's name names a record the seat may
 * not see however it is written; unsaid, only a name that is exactly such
 * a record's id is said by no name. `figure` says whose figure is shown,
 * where that is not `sees`. `whoFor` says it from the store.
 */
export function presenceSeenBy(
  who: readonly Presence[],
  sees: (id: string) => boolean,
  seesField?: (node: string, field: string) => boolean,
  namesHidden?: (key: string) => boolean,
  figure: (id: string) => boolean = sees,
): Presence[] {
  const names = (value: string): boolean => value.split(/[/?#=&,;]/).every((part) => part === "" || sees(decodeURIComponent(part)));
  return who
    .filter((presence) => {
      // `kind:id:session`, and an id may hold a colon of its own: every reading of it must be one the seat sees.
      const parts = presence.participant.split(":");
      return parts.slice(2).every((_, at) => figure(parts.slice(1, at + 2).join(":")));
    })
    .map((presence) => {
      // An agent is shown; for whom it acts is not, to a seat that may not see that person (FR-47).
      const { onBehalfOf, onBehalfOfName, caret, deck, ...rest } = presence;
      const forWhom = onBehalfOf !== undefined && sees(onBehalfOf) ? { onBehalfOf, ...(onBehalfOfName !== undefined ? { onBehalfOfName } : {}) } : {};
      return {
        ...rest,
        ...forWhom,
        stop: names(presence.stop) ? presence.stop : "",
        ...(typeof presence.over === "string" && !sees(presence.over) ? { over: null } : {}),
        ...(presence.robot?.at && !sees(presence.robot.at) ? { robot: { ...presence.robot, at: null } } : {}),
        // A caret in a field the seat may not see is not said at all: where somebody types says what is there (Roadmap f-collab-text).
        ...(caret && sees(caret.node) && (seesField?.(caret.node, caret.field) ?? true) ? { caret } : {}),
        // A slide named for a record the seat may not see, however its name is written, is said by no name: the follower holds where it is (Graview HQ feature:f-present-lead-and-follow).
        ...(deck ? { deck: deck.key !== undefined && deck.key !== "" && (!sees(deck.key) || namesHidden?.(deck.key) === true) ? { ...deck, key: "" } : deck } : {}),
      };
    });
}

/**
 * WHO IS HERE, AS A SEAT IS SERVED THE APP (FR-211; exported, FR-215): the
 * presences `who` as `principal` may be told of them. A visitor whose
 * announced time has passed is dropped; a stop, hover or caret on a record
 * or field the seat's sight withholds is said as nowhere; and a reader of an
 * app that publishes is told nothing of a record, or a caret in text, it is
 * not yet served. It is what `/graview/who`, `/graview/here` and a socket's
 * `presence` answer, for a host that answers those routes itself.
 */
export function whoFor<S extends AnySchema>(store: Store<S>, principal: Principal, who: readonly Presence[]): Presence[] {
  // A visitor whose announced time has passed is never told of, though a host may still hold it.
  const now = Date.now();
  const standing = who.filter((presence) => presence.until === undefined || now < Date.parse(presence.until));
  const behind = readsPublished(store.publishing, principal);
  // A visitor, by the link or signed out, is told of the others as a seat served the present is.
  if (!servesPast(principal) || seatsOf(principal).some((seat) => anyInChain(seat, (one) => one.shared === true || one.linkVisitor === true))) return presentPresence(store, principal, standing, behind);
  if (!hidesFrom(store, principal) && !behind) return standing;
  return seenPresence(store, principal, boundPresence(store, principal, standing), behind);
}

/** Who is here, to a seat served the app as it is now (`servesPast`). */
const TOLD_AS = Symbol("told as");
function presentPresence<S extends AnySchema>(store: Store<S>, principal: Principal, standing: readonly Presence[], behind: boolean): Presence[] {
  const tagged = standing.map((presence) => ({ ...presence, [TOLD_AS]: presence }));
  const told = (hidesFrom(store, principal) || behind ? seenPresence(store, principal, boundPresence(store, principal, tagged), behind) : tagged) as (Presence & { [TOLD_AS]?: Presence })[];
  const someone = (seatLens(store, principal).present ?? seatLens(store, { ...principal, seesPast: false }).present)?.someone;
  return told.flatMap(({ [TOLD_AS]: was, ...seen }) => {
    if (!was) return [];
    if (seatsOwnPresence(principal, was)) return [seen];
    // A host's own figure too: no presence says it is anybody's to be told.
    const key = parseParticipant(was.participant);
    if (!someone || !key) return [];
    return [someoneHere(seen, key, someone)];
  });
}

/** Whether a presence is exactly this seat's: its kind and its whole id, for whom it acts, and on the seat signed-out visitors share, the same visitor. A seat with no id owns none. */
function seatsOwnPresence(principal: Principal, presence: Presence): boolean {
  const key = parseParticipant(presence.participant);
  if (!key || principal.id === undefined || key.kind !== principal.kind || key.id !== principal.id) return false;
  if ((presence.onBehalfOf ?? undefined) !== (principal.onBehalfOf?.id ?? undefined)) return false;
  return ownsParticipant(principal, presence.participant);
}

/** One presence as `PresentNow.someone` says its author. */
function someoneHere(seen: Presence, key: NonNullable<ReturnType<typeof parseParticipant>>, someone: (author: Author) => Author): Presence {
  const kind = key.kind;
  // A host's own figure is said apart too: `someone` says the app's own actors in the log as they are.
  const figure = someone({ kind: kind === "system" ? "presence" : kind, ...(key.id !== undefined ? { id: key.id } : {}) } as Author);
  const session = someone({ kind: "presence" as Author["kind"], id: participantKey(key) } as Author).id?.replace(/^someone~/, "").slice(0, 16) ?? "s";
  const id = key.id !== undefined ? figure.id : undefined;
  return {
    participant: participantKey({ kind, ...(id !== undefined ? { id } : {}), session }),
    kind,
    name: figure.name ?? "Someone",
    hue: hueFor(id ?? session),
    stop: seen.stop,
    ...(seen.over !== undefined ? { over: seen.over } : {}),
    ...(seen.robot !== undefined ? { robot: seen.robot } : {}),
    ...(seen.caret !== undefined ? { caret: seen.caret } : {}),
    ...(seen.deck !== undefined ? { deck: seen.deck } : {}),
    at: seen.at,
    ...(seen.until !== undefined ? { until: seen.until } : {}),
    ...(seen.held !== undefined ? { held: seen.held } : {}),
  };
}

/**
 * SOMEBODY BOUND TO A PERSON IS HERE AS THAT PERSON (Roadmap
 * f-invite-binds-existing-person): to anybody but themselves and the host,
 * their figure is keyed, named and acted for as the record they were bound
 * to — and, where the reader may not see that record, not shown at all —
 * never as their account.
 */
export function boundPresence<S extends AnySchema>(store: Store<S>, principal: Principal, who: readonly Presence[]): Presence[] {
  const bound = boundPeopleFor(store, principal);
  return who.map((presence) => {
    let out = presence;
    const key = parseParticipant(presence.participant);
    const as = key?.kind === "human" && key.id !== undefined ? bound(key.id) : undefined;
    if (as && !as.shown) return undefined;
    if (as) out = { ...out, participant: participantKey({ kind: "human", id: as.id, session: key!.session }), ...(as.name !== undefined ? { name: as.name } : {}) };
    const forWhom = out.onBehalfOf === undefined ? undefined : bound(out.onBehalfOf);
    if (forWhom) {
      const { onBehalfOf: _for, onBehalfOfName: _forName, ...rest } = out;
      out = { ...rest, ...(forWhom.shown ? { onBehalfOf: forWhom.id, ...(forWhom.name !== undefined ? { onBehalfOfName: forWhom.name } : {}) } : {}) };
    }
    return out;
  }).flatMap((one) => (one ? [one] : []));
}

/**
 * EVERY RECORD BY THE NAMES IT MAY BE CALLED: its id, label, title and
 * name, case and accents aside, each to the ids it names. Kept per graph
 * and built again only after the graph changed, so every seat told who is
 * here reads the same index. A name of fewer than three letters, or of
 * digits alone, is left out: it says next to nothing of a record.
 */
export const recordNames = new WeakMap<object, Map<string, string[]>>();

export const followed = new WeakSet<object>();

export function recordNamesOf<S extends AnySchema>(store: Store<S>): Map<string, string[]> {
  const graph = store.graph;
  const kept = recordNames.get(graph);
  if (kept) return kept;
  if (!followed.has(graph)) {
    followed.add(graph);
    graph.subscribe(() => void recordNames.delete(graph));
  }
  const names = new Map<string, string[]>();
  for (const node of graph.allNodes({ archived: "all" }) as unknown as ({ id: string; kind: string } & Record<string, unknown>)[]) {
    for (const said of new Set([node.id, labelOf(graph.schema.tryDefinition(node.kind), node), node["title"], node["name"]])) {
      const name = typeof said === "string" ? nameKey(said) : "";
      if (name.length < 3 || /^[\p{N}\s]+$/u.test(name)) continue;
      const ids = names.get(name);
      if (!ids) names.set(name, [node.id]);
      else if (!ids.includes(node.id)) ids.push(node.id);
    }
  }
  recordNames.set(graph, names);
  return names;
}

/**
 * WHETHER A SLIDE'S NAME NAMES A RECORD THE SEAT MAY NOT SEE, written any
 * way: the record's id, or its label, title or name, standing as words of
 * the slide's name (`vendor:kitchen-intro`, `Kitchen remodel`). A name that
 * is a record the seat sees is its own. Each run of whole words in the
 * slide's name is looked up, so the cost is the name's, not the graph's.
 */
export function hiddenNamesFor<S extends AnySchema>(store: Store<S>, sees: (id: string) => boolean, standing: readonly Presence[]): ((key: string) => boolean) | undefined {
  if (!standing.some((presence) => presence.deck?.key)) return undefined;
  return (key) => {
    if (store.graph.getNode(key) !== undefined && sees(key)) return false;
    const names = recordNamesOf(store);
    const said = nameKey(key);
    const word = /[\p{L}\p{N}]/u;
    const starts: number[] = [];
    const ends: number[] = [];
    for (let at = 0; at <= said.length; at++) {
      if (at < said.length && (at === 0 || !word.test(said[at - 1]!))) starts.push(at);
      if (at > 0 && (at === said.length || !word.test(said[at]!))) ends.push(at);
    }
    for (const from of starts) {
      for (const to of ends) {
        if (to <= from) continue;
        const ids = names.get(said.slice(from, to));
        if (ids?.some((id) => !sees(id))) return true;
      }
    }
    return false;
  };
}

export function seenPresence<S extends AnySchema>(store: Store<S>, principal: Principal, standing: readonly Presence[], behind: boolean): Presence[] {
  const lens = seatLens(store, principal);
  const seen = seesId(store, principal);
  const kept = (node: string, field: string) => keptField(lens, node, field);
  const records = recordsOf(store.log);
  // A figure is kept from the seat by its record alone: one whose id is no record is shown as they are, said apart where the seat is kept apart.
  const figure = (id: string) => (store.graph.getNode(id) === undefined && records.kindOf(id) === undefined && !store.schema.tryDefinition(id.split(":")[0]!)) || seen(id);
  // What they said of where they stand, as a text that quotes it: a seat's whole id too, to a seat kept apart (`seesId`).
  const said = (id: string) => seen(id) && seen(` ${id}`);
  if (!behind) return presenceSeenBy(standing, said, (node, field) => !kept(node, field), hiddenNamesFor(store, said, standing), figure);
  /*
   * WHERE SOMEBODY STANDS, AS A READER IS SERVED THE APP (FR-211): a
   * record not yet published is one the reader may not be told of — an
   * id the log knows that its view does not hold — and a caret is told
   * only in text the reader is served as it now reads, since where
   * somebody types in words not yet published says what they are.
   */
  const served = seenBy(store, principal).graph;
  const sees = (id: string) => said(id) && (served.getNode(id) !== undefined || (store.graph.getNode(id) === undefined && records.kindOf(id) === undefined));
  const read = (node: string, field: string) => (served.getNode(node) as Record<string, unknown> | undefined)?.[field] === (store.graph.getNode(node) as Record<string, unknown> | undefined)?.[field];
  return presenceSeenBy(standing, sees, (node, field) => !kept(node, field) && read(node, field), hiddenNamesFor(store, sees, standing), (id) => figure(id) && (served.getNode(id) !== undefined || (store.graph.getNode(id) === undefined && records.kindOf(id) === undefined)));
}
