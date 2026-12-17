import { membershipsRead, rolesIn } from "./permissions/conditions/held-in.js";
import type { Joined } from "./permissions/conditions/types.js";
import { isBounded, isSystem, seatedIn } from "./permissions/policy.js";
import type { Policy, Principal } from "./permissions/types.js";

/**
 * THE ROLES A SEAT HOLDS IN ONE RECORD (Graview HQ
 * feature:f-sights-say-a-control-plane), read from the memberships the app
 * keeps as a sight's or a grant's `heldIn` reads them: each live membership
 * of any membership kind whose relation names the record and whose person
 * is the seat's own — its account, or the person it is bound to; for an
 * agent, the person it acts for. Each role once, in order; a membership
 * that holds no role adds none. What a host labels a seat with ("Owner of
 * North"), and what a control plane compares its own answer to. Nothing for
 * the host's own seat, a seat bounded by another's sight, or a record no
 * membership names.
 */
export function rolesHeld(store: { readonly policy?: Pick<Policy, "memberships"> | undefined; readonly graph: Joined & { personBoundTo?(seat: string): string | undefined } }, principal: Principal, recordId: string): string[] {
  if (isSystem(principal) || isBounded(principal) || !store.graph.getNode?.(recordId)) return [];
  const seat = seatedIn(store.graph as never, principal);
  const roles = rolesIn(seat, recordId, membershipsRead(store.policy, {}), store.graph).filter((role) => role !== "");
  return [...new Set(roles)].sort();
}
