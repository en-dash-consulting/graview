import { ownsId, servedAsker, visitorAskerOf } from "../policy.js";
import type { Principal } from "../types.js";
import { namedBy } from "./named.js";
import { judgedBy, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/**
 * Whether a record's field names the seat (`Sight.mine`): its account, or
 * the person it is bound to — for a visitor, the one visitor behind the seat
 * (`visitorAskerOf`), never the seat every signed-out visitor shares. A
 * record that names nobody is nobody's.
 */
export const mineBy = (principal: Principal, value: unknown): boolean =>
  // A visitor no other shares (a form's, by its own id) is still its own account too.
  typeof value === "string" && (servedAsker(value) === visitorAskerOf(principal) || (!principal.shared && !principal.onBehalfOf?.shared && ownsId(principal, value)));

/**
 * WHOSE THE RECORD SAYS IT IS (Graview HQ
 * feature:f-conversations-in-the-graph): its field or relation of that
 * name names the seat's own account, or the person it is bound to. Read
 * from the record and its own links, so only an op touching it moves it.
 */
export const MINE_SAID: SightConditionSaid = {
  name: "mine",
  carried: (sight) => sight.mine !== undefined,
  scoped: true,
  moves: () => [],
  readsClock: false,
};

export const MINE_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(MINE_SAID, ({ sight, node, graph, principal, linksJudged }: Judging): boolean => {
  const named = namedBy(node, sight.mine!, graph);
  // A relation to the seat's own record left out where the host served this seat (`ownLinksJudgedThere`): the host read it, as it reads `own` and `via`. Any relation, since such a store holds no record of the seat's to read one to. A field that names the seat is still read here.
  return (linksJudged && named.relation) || named.ids.some((id) => mineBy(principal, id));
});
