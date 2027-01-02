import { sightedKinds, sightReaches, talkOfSchema, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { ANY_RECORD, isFrameworkActName, isRoomsOwn, mayReadRoom, ROOMS_GRANT, type ResolvedRoom } from "@graview/core/rooms";

/*
 * WHO READS WHAT IS SAID HERE, BEYOND THE APP'S MEMBERS (Graview HQ
 * feature:f-chat-rooms). In an app people open by its link, a room they
 * may read shows them each message with its author's name. A member is
 * told so in the composer before they post; a room only members read says
 * nothing of it.
 */

/** What the composer says where people beyond the app's members read the room. */
export const READ_BY_LINK = "People who open this app's link can read this, with your name.";

/** What a closed composer says where the seat is not told the room's roles: a visitor, or a room that names none. */
export const MEMBERS_POST = "Only the app's members may post here.";

/** The seat the declaration's word stands for, where the host says nothing: somebody signed out, holding no role. */
const SIGNED_OUT: Principal = { kind: "human", roles: [], shared: true };

/** Whether a grant's acts are only the framework's own: what its grant to post gives, and its `graview:` acts (acting as another, say). */
const onlyFramework = (mutations: readonly string[] | "*"): boolean => mutations !== "*" && mutations.length > 0 && mutations.every((name) => isFrameworkActName(name) || (ROOMS_GRANT.mutations as readonly string[]).includes(name));

/**
 * WHETHER THE DECLARATION SAYS PEOPLE COME IN BY THE APP'S LINK, where its
 * host does not: a grant that lets them act (`visitors: true`), talk that
 * lets visitors in (`talk.visitors`), a site (`pages.site`) or how the app
 * is found by search (`findable`) — what `graview check` reads as letting
 * visitors in.
 */
export function declarationLetsLinkIn(store: Store<AnySchema>, app: GraviewApp<AnySchema> | undefined): boolean {
  // The framework's own grant to post says visitors so each room's rules reach them; it lets nobody in, though a seat's view hands it on copied.
  if ((store.policy?.grants ?? []).some((grant) => grant.roles === "*" && grant.visitors === true && !isRoomsOwn(grant) && !onlyFramework(grant.mutations))) return true;
  if ((talkOfSchema(store.schema)?.visitors ?? false) !== false) return true;
  const pages = app?.pages as { readonly site?: unknown } | undefined;
  if (pages?.site !== undefined && pages.site !== false) return true;
  return typeof app?.findable === "object" && app.findable !== null;
}

/**
 * THE SEAT A PERSON WHO OPENS THE APP'S LINK IS SERVED AS: the host's word
 * (`linkSeat`, `null` where the link lets nobody in who is not a member),
 * else the declaration's — somebody signed out and holding no role, where
 * it lets people in by the link — else nobody.
 */
export function linkSeatOf(store: Store<AnySchema>, app: GraviewApp<AnySchema> | undefined, hostSays: Principal | null | undefined): Principal | undefined {
  if (hostSays !== undefined) return hostSays ?? undefined;
  return declarationLetsLinkIn(store, app) ? SIGNED_OUT : undefined;
}

/**
 * WHETHER PEOPLE WHO CAME BY THE APP'S LINK READ WHAT IS SAID IN A ROOM: the
 * seat they are served as may read it (its `read`, as the room's sight
 * reads it), and for a thread on a kind, some sight of that kind reaches
 * that seat. Judged by roles, never by another seat's view: which of the
 * kind's records they see is not asked, and a notice said where one record
 * is kept from them errs the safe way. A room to the owners is read by
 * whoever began each conversation and the owners alone.
 */
export function readByLink(store: Store<AnySchema>, room: ResolvedRoom, seat: Principal | undefined): boolean {
  if (seat === undefined || room.to === "owners" || !mayReadRoom(room, seat.roles)) return false;
  const kind = room.about;
  const policy = store.policy;
  if (kind === undefined || kind === ANY_RECORD || !sightedKinds(policy).has(kind)) return true;
  return (policy?.sees ?? []).some((sight) => sight.kinds.includes(kind) && sightReaches(policy, sight, seat, kind));
}
