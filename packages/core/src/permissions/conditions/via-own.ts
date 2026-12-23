import { ownAccountOf, ownsId } from "../policy.js";
import { judgedBy, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/**
 * THE SEAT'S OWN (FR-02, Roadmap: visibility scoped by relation): with
 * `own`, the seat's own record, what any edge joins to it, and what it
 * made; with `via`, only what that one relation joins to it, at either
 * end. Read from the record's own links and who made it, so only an op
 * touching it moves it (a link is an op on both its ends).
 */
export const VIA_OWN_SAID: SightConditionSaid = {
  name: "via-own",
  carried: (sight) => sight.own === true || sight.via !== undefined,
  scoped: true,
  moves: () => [],
  readsClock: false,
};

export const VIA_OWN_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(VIA_OWN_SAID, ({ sight, node, graph, principal, linksJudged, bound, options }: Judging): boolean => {
  // A seat every signed-out visitor shares owns nothing: none of what any of them made, nor any record by its id.
  const me = ownAccountOf(principal) === undefined ? undefined : principal.id;
  if (me === undefined) return false;
  // Held where the host served this seat, and its link to the seat's own record left there: the host read it, and served the record.
  if (linksJudged) return true;
  const mine = (other: { readonly id: string }) => ownsId(principal, other.id);
  return sight.via
    ? graph.out(node.id, sight.via).some(mine) || graph.in(node.id, sight.via).some(mine)
    : mine(node) || graph.out(node.id).some(mine) || graph.in(node.id).some(mine) || (!bound && options.records?.creatorOf(node.id) === me);
});
