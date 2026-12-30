import { isArchived } from "../../graph/archived.js";
import { anyInChain, ownsId } from "../policy.js";
import type { HeldIn, Membership, Policy, Principal } from "../types.js";
import { fieldOf, judgedBy, type Joined, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/**
 * THE MEMBERSHIPS A `heldIn` READS (Graview HQ
 * feature:f-sights-say-a-control-plane): the one kind it names (`by`), or
 * every membership kind the policy holds. A kind `by` names that is no
 * membership kind reads none, so it shows nothing.
 */
export const membershipsRead = (policy: Pick<Policy, "memberships"> | undefined, heldIn: Pick<HeldIn, "by">, turnedOff?: ReadonlySet<string>): readonly Membership[] =>
  // A membership kind turned off holds no role: its records are kept from every seat (FR-12).
  (policy?.memberships ?? []).filter((membership) => (heldIn.by === undefined || membership.kind === heldIn.by) && turnedOff?.has(membership.kind) !== true);

/**
 * The roles the host said a seat holds in the records it served, where the
 * page cannot read the memberships (`servedHeld`): a graph a served store
 * holds answers for the seat it was served to, and for no other.
 */
type HeldServedBy = { heldServed?(principal: Principal): readonly { readonly of: string; readonly through?: string; readonly kind: string; readonly role: string }[] | undefined };

/** The roles the host said a seat holds in what `of`'s relation `through` names — or in `of` itself, without one — by these memberships. */
function servedRoles(graph: Joined, principal: Principal, of: string, through: string | undefined, memberships: readonly Membership[]): string[] {
  const served = (graph as HeldServedBy).heldServed?.(principal) ?? [];
  return served.filter((one) => one.of === of && one.through === through && memberships.some((membership) => membership.kind === one.kind)).map((one) => one.role);
}

/**
 * THE RECORD A ROLE IS HELD IN, for a record judged: the record itself, or,
 * with `through`, the one record its relation of that name names — one hop,
 * and only one record. A relation that names none, or several, names no
 * record a role can be held in.
 */
export function heldTarget(node: { readonly id: string; readonly kind: string }, heldIn: Pick<HeldIn, "through">, graph: Joined): string | undefined {
  if (heldIn.through === undefined) return node.id;
  // A relation only, never a field of that name: a field is a value any edit of the record writes.
  const named = graph.out(node.id, heldIn.through, { archived: "all" });
  return named.length === 1 ? named[0]!.id : undefined;
}

/** A seat every signed-out visitor shares, or a visitor's, or an agent's for one, or a chain deeper than `MOST_AGENTS`: nobody's member. */
const signedOut = (principal: Principal | undefined): boolean => anyInChain(principal, (one) => one.shared === true || one.kind === "visitor");

/**
 * THE ROLES A SEAT HOLDS IN ONE RECORD, by the memberships given: one
 * entry for each live membership whose `of` names the record and whose
 * `person` names the seat's own record of the people kind (its account,
 * or the person it is bound to) — its role, or `""` for a membership that
 * has none. A membership set aside (archived), removed, or naming anybody
 * else counts for nothing; nor does any for a seat no one person holds.
 */
export function rolesIn(principal: Principal, target: string, memberships: readonly Membership[], graph: Joined): string[] {
  // A seat every signed-out visitor shares is nobody's member, whatever a record names.
  if (signedOut(principal) || !graph.getNode) return [];
  const roles: string[] = [];
  for (const membership of memberships) {
    for (const held of graph.in(target, membership.of)) {
      // Read whole, never by what the edge index says: its kind, whether it is set aside, its role.
      const record = graph.getNode(held.id);
      if (!record || record.kind !== membership.kind || isArchived(record)) continue;
      // By the relation alone, never a field of that name; and a person set aside holds no role, so archiving them takes every one away.
      const person = graph.out(record.id, membership.person, { archived: "all" });
      if (person.length !== 1 || !ownsId(principal, person[0]!.id)) continue;
      const who = graph.getNode(person[0]!.id);
      if (!who || isArchived(who)) continue;
      const role = membership.role === undefined ? undefined : fieldOf(record, membership.role);
      roles.push(typeof role === "string" ? role : "");
    }
  }
  // And what the host that served this seat read of memberships the page does not hold (Graview HQ feature:f-held-in-everywhere-it-is-judged).
  roles.push(...servedRoles(graph, principal, target, undefined, memberships));
  return roles;
}

/**
 * WHETHER A SEAT HOLDS A ROLE IN WHAT A RECORD IS JUDGED BY (`HeldIn`): a
 * live membership naming the record — or the record its relation
 * `through` names — and the seat's own person, with a role among `as`, or
 * any role without it. What a sight's and a grant's `heldIn` both ask.
 */
export function holdsIn(policy: Pick<Policy, "memberships"> | undefined, principal: Principal, heldIn: HeldIn, node: { readonly id: string; readonly kind: string }, graph: Joined, turnedOff?: ReadonlySet<string>): boolean {
  const target = heldTarget(node, heldIn, graph);
  if (target === undefined) {
    // A record the seat is not served, named by one it is: the host said the roles held there, by the record that names it (Graview HQ feature:f-held-in-everywhere-it-is-judged).
    if (heldIn.through === undefined || signedOut(principal)) return false;
    const roles = servedRoles(graph, principal, node.id, heldIn.through, membershipsRead(policy, heldIn, turnedOff));
    return heldIn.as === undefined ? roles.length > 0 : roles.some((role) => heldIn.as!.includes(role));
  }
  // Nor is a role held in a record of a kind turned off.
  if (turnedOff !== undefined && turnedOff.size > 0) {
    const kind = target === node.id ? node.kind : graph.getNode?.(target)?.kind;
    if (kind !== undefined && turnedOff.has(kind)) return false;
  }
  const roles = rolesIn(principal, target, membershipsRead(policy, heldIn, turnedOff), graph);
  return heldIn.as === undefined ? roles.length > 0 : roles.some((role) => heldIn.as!.includes(role));
}

/**
 * A ROLE HELD IN ONE RECORD (Graview HQ feature:f-sights-say-a-control-plane):
 * a record is shown while the seat holds a role in it, or in the record its
 * relation `through` names, by a membership record somebody wrote. Another
 * record's op — a membership made, set aside, removed, repointed or its
 * role changed — moves the answer without touching the record shown, so
 * the membership kinds move it.
 */
export const HELD_IN_SAID: SightConditionSaid = {
  name: "held-in",
  carried: (sight) => sight.heldIn !== undefined,
  scoped: true,
  moves: (sight, policy) => (policy === undefined ? "any" : membershipsRead(policy, sight.heldIn ?? {}).map((membership) => membership.kind)),
  readsClock: false,
};

export const HELD_IN_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(HELD_IN_SAID, ({ policy, principal, sight, node, graph, linksJudged, options }: Judging): boolean => {
  // Held where the host served this seat, and its own record left there with every link to it: the host read the membership, and served the record for it, as it reads `via`.
  if (linksJudged) return true;
  return holdsIn(policy, principal, sight.heldIn!, node, graph, options.turnedOff);
});
