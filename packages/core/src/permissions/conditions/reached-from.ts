import { isArchived } from "../../graph/archived.js";
import { liveCredential } from "./credential.js";
import { askedOnce } from "./named.js";
import { judgedBy, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/** The records being judged by what reaches them, so two kinds that reach each other end rather than ask forever. */
const REACHING = new Set<string>();

/**
 * WHAT NAMES A RECORD (Graview HQ feature:f-sights-say-a-control-plane): a
 * record is shown only while SOME record of `kind` whose relation of that
 * name joins it to this one is seen by the seat — by one of the sights
 * `seenBy` names, or by any sight when it names none. A support grant
 * shows staff the app it is for while staff see the grant as a live one.
 *
 * What moves it: a record of `kind` — its fields, its links, whether it is
 * there — and whatever moves that record's own sight, which the served
 * log reads through (`movedElsewhere`). An edge made or taken away
 * touches both its ends.
 */
export const REACHED_FROM_SAID: SightConditionSaid = {
  name: "reached-from",
  carried: (sight) => sight.reachedFrom !== undefined,
  scoped: true,
  moves: (sight) => {
    const kind = (sight.reachedFrom as { readonly kind?: unknown } | undefined)?.kind;
    // Said in a shape no sight takes: it reaches nothing, and any op may as well move it.
    return typeof kind === "string" ? [kind] : "any";
  },
  readsClock: false,
};

export const REACHED_FROM_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(REACHED_FROM_SAID, ({ policy, principal, sight, node, graph, again }: Judging): boolean => {
  // A record read without its links (one since removed) has nothing that names it.
  if (!graph.getNode || REACHING.has(node.id)) return false;
  const { kind, relation, seenBy, credential } = (sight.reachedFrom ?? {}) as { readonly kind?: unknown; readonly relation?: unknown; readonly seenBy?: unknown; readonly credential?: unknown };
  // Said in a shape no sight takes, or reached from its own kind (a cycle could reach anything): it shows nothing.
  if (typeof kind !== "string" || typeof relation !== "string" || (seenBy !== undefined && !Array.isArray(seenBy)) || (credential !== undefined && credential !== true) || kind === node.kind) return false;
  // Only the seat's own credential reaches it, where it says so (Graview HQ feature:f-principal-names-its-grant): a seat that came in on none is reached by nothing.
  const only = credential === true ? liveCredential(policy, principal, graph)?.id : undefined;
  if (credential === true && only === undefined) return false;
  REACHING.add(node.id);
  try {
    // Every link, the record's own archived or not; a record that names it from where it was set aside names nothing.
    for (const one of graph.in(node.id, relation, { archived: "all" })) {
      const other = graph.getNode(one.id);
      if (!other || other.kind !== kind || isArchived(other) || (only !== undefined && other.id !== only)) continue;
      if (askedOnce(`${other.id}\u0000${(seenBy as readonly string[] | undefined)?.join("\u0000") ?? "*"}`, () => again(other, seenBy as readonly string[] | undefined))) return true;
    }
  } finally {
    REACHING.delete(node.id);
  }
  return false;
});
