import { isBounded } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import type { HostActBy } from "./types.js";

/*
 * WHO MAY RUN ONE OF THE HOST'S ACTS (Graview HQ feature:f-host-backed-kinds):
 * `by`, judged on the seat's kind of author — never on what a client says
 * it came through. A person alone when the act says nothing.
 */

/** Who a seat is to `by`: a person on the app's own page, an agent, or neither (a visitor, a rule, a seat bounded by another's sight, a person's seat acting for someone). */
export function hostActorOf(seat: Principal): HostActBy | undefined {
  if (isBounded(seat)) return undefined;
  if (seat.kind === "agent") return "agent";
  if (seat.kind === "human" && seat.onBehalfOf === undefined) return "person";
  return undefined;
}

/** Whether `by` lets a seat run an act: any act that is not the host's, and one of the host's that names who the seat is. */
export function byLets(mutation: { readonly host?: string; readonly by?: readonly HostActBy[] }, seat: Principal): boolean {
  if (mutation.host === undefined) return true;
  const actor = hostActorOf(seat);
  return actor !== undefined && (mutation.by ?? ["person"]).includes(actor);
}
