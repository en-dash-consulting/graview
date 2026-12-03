import { visitorAskerOf, type Principal } from "@graview/core";

/**
 * WHOM A READER'S OWN CONVERSATIONS ARE KEPT UNDER (Graview HQ
 * feature:f-talk-visitor-asker-per-visitor): a visitor's one visitor
 * (`visitorAskerOf`; none, for a shared seat that names none), else the
 * seat's id. What a page reads a conversation with the AI as "theirs" by.
 */
export function askerOfReader(principal: Principal | undefined): string | undefined {
  if (!principal) return undefined;
  const visitor = principal.shared === true || principal.kind === "visitor" || principal.onBehalfOf?.shared === true || principal.onBehalfOf?.kind === "visitor";
  return visitor ? visitorAskerOf(principal) : principal.id;
}
