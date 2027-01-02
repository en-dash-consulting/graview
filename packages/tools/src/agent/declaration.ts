import { grantReaches, grantsEverything, isLinkVisitor, isVisitorSeat, type AnySchema, type Principal, type Refusal, type Store } from "@graview/core";

/**
 * WHOSE SEAT MAY CHANGE THE DECLARATION — the judgment the studio's door
 * and the seat's `propose_change` share (Roadmap f-seat-reshape), so the
 * two cannot disagree about who is offered the app itself.
 *
 * The same shape as "Show the installation": where the app declares
 * something administered, the declaration belongs to the seat that
 * administers it and to nobody else. Where it declares nothing
 * administered — a scaffolded project on its first day, which has no
 * installation yet — it belongs to whoever is here, because there is no one
 * else and a project you cannot change is a project you cannot grow; unless
 * a policy says who may do everything, and then it is theirs: a grant of
 * every act, on every kind, not only their own. A storefront with shoppers
 * and staff offered its own declaration to somebody browsing who may do
 * nothing but sign up; a viewer is never offered it.
 */
export function mayChangeDeclaration<S extends AnySchema>(store: Store<S>, principal: Principal | undefined): boolean {
  // Never somebody who never joined (a visitor, the seat signed-out visitors share, a person on the link who is not a member, or an agent for any), policy or none.
  if (isVisitorSeat(principal) || isLinkVisitor(principal)) return false;
  const administered = [...store.modules.administered.keys()];
  if (administered.length > 0) return administered.some((name) => store.mayAdminister(name, principal));
  const policy = store.policy;
  if (!policy) return true;
  const seat: Principal = principal ?? { kind: "human", roles: [] };
  return policy.grants.some((grant) => grantsEverything(grant) && grantReaches(grant, seat));
}

/**
 * THE ACTS A SEAT IS TOLD IT MAY NOT TAKE: every one, but for an act no
 * role can take at all (`Refusal.noRoleCan`) — a note for whoever builds
 * the app, said only to a seat that may change it (`mayChangeDeclaration`,
 * or `builds` where the host handed it the studio's door). Never a
 * visitor, nor a person on the link who is not a member, nor a member who
 * could do nothing of it. Every face that strikes an act reads it.
 */
export function withheldToldTo<S extends AnySchema, W extends { readonly refusal: Refusal }>(store: Store<S>, principal: Principal | undefined, withheld: readonly W[], options: { readonly builds?: boolean } = {}): readonly W[] {
  if (!withheld.some((entry) => entry.refusal.noRoleCan === true)) return withheld;
  const builds = !isVisitorSeat(principal) && !isLinkVisitor(principal) && (options.builds === true || mayChangeDeclaration(store, principal));
  return builds ? withheld : withheld.filter((entry) => entry.refusal.noRoleCan !== true);
}

/**
 * WHO COULD TAKE A WITHHELD ACT, as a face marks it on the struck act
 * (`data-withheld`): the roles, for a seat that joined the app; never a
 * role's name to a visitor or a person on the link who is not a member,
 * who are told only that members could ("members"), or "nobody".
 */
export function withheldWho(principal: Principal | undefined, refusal: Pick<Refusal, "wouldNeed">): string {
  if (refusal.wouldNeed.length === 0) return "nobody";
  return isVisitorSeat(principal) || isLinkVisitor(principal) ? "members" : refusal.wouldNeed.join(",");
}
