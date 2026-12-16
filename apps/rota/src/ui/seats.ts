import type { Principal } from "@graview/core";

/**
 * THREE SEATS, and the third is the point.
 *
 * A coordinator keeps the roster and the installation; a volunteer works it;
 * a viewer reads. Sitting in the viewer's seat is what makes a policy
 * legible rather than merely present — every act on every surface struck
 * through, each carrying the sentence that says who could take it instead.
 *
 * A principal's id is its USER NODE's id, which is what a self grant
 * compares: Ada may edit Ada's profile and nobody else's, with no code out
 * here deciding it.
 */
export const SEATS = [
  { label: "Jo, coordinator", principal: { kind: "human", id: "user-jo", roles: ["coordinator"] } },
  { label: "Ada, volunteer", principal: { kind: "human", id: "user-ada", roles: ["volunteer"] } },
  { label: "Sam, viewer", principal: { kind: "human", id: "user-sam", roles: ["viewer"] } },
] as const satisfies readonly { label: string; principal: Principal }[];

/** `?as=user-sam` sits a harness, a screenshot or a link down somewhere else. */
export function openingSeat(): Principal {
  if (typeof window !== "undefined") {
    const asked = new URLSearchParams(window.location.search).get("as");
    const found = SEATS.find((seat) => seat.principal.id === asked);
    if (found) return found.principal;
  }
  return SEATS[0].principal;
}
