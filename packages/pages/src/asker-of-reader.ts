import { accountAsker, isVisitorSeat, servedAsker, visitorAskerOf, type Principal } from "@graview/core";

/**
 * WHOM A READER'S OWN CONVERSATIONS ARE KEPT UNDER (Graview HQ
 * feature:f-talk-visitor-asker-per-visitor): a visitor's one visitor
 * (`visitorAskerOf`; none, for a shared seat that names none), else the
 * seat's id. What a page reads a conversation with the AI as "theirs" by.
 */
export function askerOfReader(principal: Principal | undefined): string | undefined {
  if (!principal) return undefined;
  const visitor = principal.shared === true || principal.kind === "visitor" || principal.onBehalfOf?.shared === true || principal.onBehalfOf?.kind === "visitor";
  return visitor ? visitorAskerOf(principal) : accountAsker(principal.id);
}

/**
 * Whether a reader is shown a conversation with the AI that somebody else
 * asked, by whom it is shared with: everybody; or the app's editors, for a
 * reader who joined the app — never a visitor, nor a person on a link who
 * is not a member (`Principal.linkVisitor`), whatever their roles. Which
 * roles are the editors' is the store's sight's, and `mayReadShared`'s
 * (`@graview/core/rooms`) where a page reads the rooms.
 */
export function readsSharedTalk(shared: string | undefined, principal: Principal | undefined): boolean {
  if (shared === "everyone") return true;
  if (shared !== "editors") return false;
  if (!principal) return true;
  const visitor = principal.shared === true || principal.kind === "visitor" || principal.onBehalfOf?.shared === true || principal.onBehalfOf?.kind === "visitor";
  return !visitor && principal.linkVisitor !== true && principal.onBehalfOf?.linkVisitor !== true;
}

/** The messages a reader is served: the store's view of them where it serves seats (`seenBy`), so its sight says whose editors a conversation is shared with; else the graph as handed. */
export function talkSeenOf(store: { readonly graph: { nodesOfKind(kind: never): readonly unknown[] }; seenBy?(principal: Principal): { readonly graph: { nodesOfKind(kind: never): readonly unknown[] } } }, principal: Principal | undefined): readonly unknown[] {
  const graph = principal && typeof store.seenBy === "function" ? store.seenBy(principal).graph : store.graph;
  return graph.nodesOfKind("message" as never);
}

/**
 * WHETHER A MESSAGE IS THE READER'S OWN, said "You": its author is the
 * reader's seat as a message names it — its id, or its kind for a visitor's
 * seat with none (`seatIdOf`) — and, for anybody who never joined the app,
 * it was said by the same visitor (`asker`, `visitorAskerOf`): every
 * signed-out visitor is one seat, and a visitor's own id is its own. A seat
 * every signed-out visitor shares that names no visitor says nothing as
 * its own.
 */
export function saidByReader(message: { readonly author: string; readonly asker?: string | undefined }, principal: Principal | undefined): boolean {
  if (!principal) return false;
  if (!isVisitorSeat(principal)) return principal.id !== undefined && message.author === principal.id;
  const visitor = visitorAskerOf(principal);
  const author = principal.id ?? (principal.kind === "agent" ? undefined : principal.kind);
  return visitor !== undefined && servedAsker(message.asker) === visitor && author !== undefined && message.author === author;
}
