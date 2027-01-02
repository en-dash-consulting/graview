import { talkOfSchema, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { isRoomsOwn, mayReadRoom, ROOMS_GRANT, type ResolvedRoom } from "@graview/core/rooms";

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

/** Whether a grant's acts are only the framework's own talk: what its grant to post gives. */
const onlyTalk = (mutations: readonly string[] | "*"): boolean => mutations !== "*" && ROOMS_GRANT.mutations !== "*" && mutations.every((name) => (ROOMS_GRANT.mutations as readonly string[]).includes(name));

/**
 * WHETHER THE DECLARATION SAYS PEOPLE COME IN BY THE APP'S LINK, where its
 * host does not: a grant that lets them act (`visitors: true`), talk that
 * lets visitors in (`talk.visitors`), a site (`pages.site`) or how the app
 * is found by search (`findable`) — what `graview check` reads as letting
 * visitors in.
 */
export function declarationLetsLinkIn(store: Store<AnySchema>, app: GraviewApp<AnySchema> | undefined): boolean {
  // The framework's own grant to post says visitors so each room's rules reach them; it lets nobody in, though a seat's view hands it on copied.
  if ((store.policy?.grants ?? []).some((grant) => grant.roles === "*" && grant.visitors === true && !isRoomsOwn(grant) && !onlyTalk(grant.mutations))) return true;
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
 * reads it). A record's thread is judged by its room alone: a seat's view
 * cannot ask what another seat sees, and a notice said where a record is
 * kept from them errs the safe way. A room to the owners is read by
 * whoever began each conversation and the owners alone.
 */
export function readByLink(room: ResolvedRoom, seat: Principal | undefined): boolean {
  return seat !== undefined && room.to !== "owners" && mayReadRoom(room, seat.roles);
}
