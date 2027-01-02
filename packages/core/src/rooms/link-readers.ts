import type { Policy, Principal } from "../permissions/types.js";
import { sightedKinds, sightReaches } from "../permissions/sight.js";
import { ANY_RECORD, mayReadRoom, type RoomDeclaration } from "./shape.js";

/*
 * WHO READS WHAT IS SAID IN A ROOM, BEYOND THE APP'S MEMBERS (Graview HQ
 * feature:f-chat-rooms). In an app people open by its link, a room they
 * may read shows them each message with its author's name. A member is
 * told so before they post — in a room's composer, in Talk, and in the
 * answer an agent posting for them is given — and a room only members
 * read says nothing of it.
 */

/** What a member is told before posting where people who open the app's link read what is said. */
export const READ_BY_LINK = "People who open this app's link can read this, with your name.";

/**
 * THE SEATS A PERSON WHO OPENS THE APP'S LINK IS SERVED AS, as a host says
 * them: one seat, or several (the seat every signed-out visitor shares,
 * and a person signed in who is not a member, `linkVisitor`, holding the
 * role the link gives), or `null` where the link lets in nobody who is not
 * a member.
 */
export type LinkSeat = Principal | readonly Principal[] | null;

/** Somebody signed out, and somebody signed in who is not a member: the link's seats where the host says nothing, holding no role. */
const BY_THE_LINK: readonly Principal[] = [
  { kind: "human", roles: [], shared: true },
  { kind: "human", roles: [], linkVisitor: true },
];

/**
 * THE LINK'S SEATS: the host's word, else the framework's own rule — an app
 * is read by whoever comes by its link (`no-policy-visitors-read`), signed
 * out or signed in and not a member, holding no role. A declaration keeps
 * them out of a room only by naming who reads it (`read`) or by a sight of
 * a thread's kind that does not reach them.
 */
export function linkSeatsOf(said: LinkSeat | undefined): readonly Principal[] {
  if (said === undefined) return BY_THE_LINK;
  if (said === null) return [];
  return Array.isArray(said) ? (said as readonly Principal[]) : [said as Principal];
}

/**
 * WHETHER PEOPLE WHO CAME BY THE APP'S LINK READ WHAT IS SAID IN A ROOM: any
 * of the link's seats (`linkSeatsOf`) may read it — its `read`, as the
 * room's sight reads it — and, for a thread on a kind, some sight of that
 * kind reaches that seat. Judged by roles and sights, never by another
 * seat's view: which of the kind's records they see is not asked (a sight
 * that follows a relation, or a seat's own, is read as reaching them), so
 * it errs toward telling. A room to the owners is read by whoever began
 * each conversation and the owners alone.
 */
export function readByLink(policy: Policy | undefined, room: RoomDeclaration, said: LinkSeat | undefined): boolean {
  if (room.to === "owners") return false;
  return linkSeatsOf(said).some((seat) => mayReadRoom(room, seat.roles) && seesKind(policy, room.about, seat));
}

/** Whether some sight of a thread's kind reaches a seat: always for a room about no record or any record, and for a kind no sight names. */
function seesKind(policy: Policy | undefined, kind: string | undefined, seat: Principal): boolean {
  if (kind === undefined || kind === ANY_RECORD || !sightedKinds(policy).has(kind)) return true;
  return (policy?.sees ?? []).some((sight) => sight.kinds.includes(kind) && sightReaches(policy, sight, seat, kind));
}
