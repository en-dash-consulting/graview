import type { Joined } from "./types.js";

/**
 * THE RECORDS A RECORD NAMES BY ONE NAME: the records its relation of that
 * name joins it to, where its kind declares one — a document's records
 * link by relations — or else the id its field holds (Graview HQ
 * feature:f-sight-follows-record-state). A field that holds no id names
 * none; a relation that joins none is said apart (`relation`), since a
 * record shown only by what it links to is shown by nothing then.
 */
export function namedBy(node: { readonly id: string; readonly kind: string }, name: string, graph: Joined): { readonly ids: readonly string[]; readonly relation: boolean } {
  const edges = graph.schema?.tryDefinition(node.kind)?.edges;
  const value = (node as Record<string, unknown>)[name];
  // Archived or not: a record set aside is still the one it names, and still judged. A graph that cannot say reads the relation where the record has no field.
  if (edges !== undefined ? Object.hasOwn(edges, name) : value === undefined) return { ids: graph.out(node.id, name, { archived: "all" }).map((other) => other.id), relation: true };
  return { ids: typeof value === "string" && value !== "" ? [value] : [], relation: false };
}

/** What the records asked of in one judgment were answered, while it lasts: what keeps a walk over records that name one another from asking the same record twice. */
let asked: Map<string, boolean> | undefined;

/**
 * ONE ANSWER A RECORD, A JUDGMENT (Graview HQ
 * feature:f-sights-say-a-control-plane): a sight that follows or is reached
 * from other records asks of each once in a judgment, however many paths
 * lead to it, so kinds that reach one another many ways are judged in time
 * that grows with the records, not the paths. Within one judgment the seat
 * and the clock are the same; the answers go when it ends.
 */
export function askedOnce(key: string, ask: () => boolean): boolean {
  const outermost = asked === undefined;
  if (outermost) asked = new Map();
  try {
    const held = asked!.get(key);
    if (held !== undefined) return held;
    const answer = ask();
    asked!.set(key, answer);
    return answer;
  } finally {
    if (outermost) asked = undefined;
  }
}
