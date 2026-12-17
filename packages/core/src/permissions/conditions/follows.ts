import { namedBy } from "./named.js";
import { judgedBy, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/** The records being judged by what they follow, so two kinds that follow each other end rather than ask forever. */
const FOLLOWING = new Set<string>();

/**
 * WHAT A RECORD NAMES (Graview HQ feature:f-sight-follows-record-state): a
 * record is shown only while the seat sees every record its field or
 * relation of that name names, by any sight. Another record's sight is
 * read, and that record may follow another in turn, so an op on ANY
 * record can move the answer for one it never touched (`moves: "any"`).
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
  const named = namedBy(node, sight.follows!, graph);
  if (named.relation && named.ids.length === 0) return false;
  FOLLOWING.add(node.id);
  try {
    for (const id of named.ids) {
      const other = graph.getNode(id);
      if (!other || other.kind === node.kind || !again(other)) return false;
    }
  } finally {
    FOLLOWING.delete(node.id);
  }
  return true;
});
