import type { Sight, SightFollows } from "../types.js";
import { askedOnce, namedBy } from "./named.js";
import { judgedBy, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/** The records being judged by what they follow, so two kinds that follow each other end rather than ask forever. */
const FOLLOWING = new Set<string>();

/**
 * WHAT A SIGHT FOLLOWS, said either way: the relation (or field), and the
 * sights the record it names must be seen by (`seenBy`), or undefined for
 * any sight — `follows: "about"` and `follows: { relation: "about", seenBy:
 * [...] }` read alike here.
 */
export function followsOf(sight: Pick<Sight, "follows">): { readonly relation: string; readonly seenBy?: readonly string[] } | undefined {
  const follows = sight.follows;
  if (follows === undefined) return undefined;
  if (typeof follows === "string") return { relation: follows };
  return follows as SightFollows;
}

/**
 * WHAT A RECORD NAMES (Graview HQ feature:f-sight-follows-record-state): a
 * record is shown only while the seat sees every record its field or
 * relation of that name names — by any sight, or, said with `seenBy`
 * (Graview HQ feature:f-sights-say-a-control-plane), by one of the sights
 * it names. Another record's sight is read, and that record may follow
 * another in turn, so an op on ANY record can move the answer for one it
 * never touched (`moves: "any"`).
 */
export const FOLLOWS_SAID: SightConditionSaid = {
  name: "follows",
  carried: (sight) => sight.follows !== undefined,
  scoped: true,
  moves: () => "any",
  readsClock: false,
};

export const FOLLOWS_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(FOLLOWS_SAID, ({ sight, node, graph, again }: Judging): boolean => {
  // A record read without its links (one since removed) cannot say what it follows.
  if (!graph.getNode || FOLLOWING.has(node.id)) return false;
  const followed = followsOf(sight);
  // Said in a shape no sight takes: it follows nothing it can name, and shows nothing.
  if (!followed || typeof followed.relation !== "string" || followed.relation === "" || (followed.seenBy !== undefined && !Array.isArray(followed.seenBy))) return false;
  const named = namedBy(node, followed.relation, graph);
  if (named.relation && named.ids.length === 0) return false;
  FOLLOWING.add(node.id);
  try {
    for (const id of named.ids) {
      const other = graph.getNode(id);
      if (!other || other.kind === node.kind || !askedOnce(`${other.id}\u0000${followed.seenBy?.join("\u0000") ?? "*"}`, () => again(other, followed.seenBy))) return false;
    }
  } finally {
    FOLLOWING.delete(node.id);
  }
  return true;
});
