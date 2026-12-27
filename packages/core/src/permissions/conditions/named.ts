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

/**
 * HOW MANY RECORDS ONE JUDGMENT ASKS OF IN TURN: a sight that `follows`
 * a record, or is `reachedFrom` one, or asks of a credential, asks whether
 * the seat sees that record, which may ask of another in turn. A record
 * whose sight is not settled within this many such asks is not shown: it
 * is answered as a record nobody holds, seen or not, as a store over a
 * port answers one past what an act reads on. The store in memory and one
 * over a port judge with the same bound, so both answer such a record alike.
 */
export const MOST_SIGHT_ASKS = 128;

/** How many asks deep the judgment running now is, and how many times one was cut at the bound. */
let depth = 0;
let cuts = 0;

/** Ask of another record within `MOST_SIGHT_ASKS`: past it, not shown. */
export function askedWithin(ask: () => boolean): boolean {
  if (depth >= MOST_SIGHT_ASKS) {
    cuts++;
    return false;
  }
  depth++;
  try {
    return ask();
  } finally {
    depth--;
  }
}

/** What the records asked of in one judgment were answered, while it lasts, and how deep each was asked where the bound cut its answer. */
let asked: Map<string, { readonly answer: boolean; readonly cutAt: number | undefined }> | undefined;

/**
 * ONE ANSWER A RECORD, A JUDGMENT (Graview HQ
 * feature:f-sights-say-a-control-plane): a sight that follows or is reached
 * from other records asks of each once in a judgment, however many paths
 * lead to it, so kinds that reach one another many ways are judged in time
 * that grows with the records, not the paths. Within one judgment the seat
 * and the clock are the same; the answers go when it ends. An answer the
 * bound cut (`MOST_SIGHT_ASKS`) holds only as deep as it was asked or
 * deeper: a shorter path to the record asks again, so what a seat sees does
 * not turn on which path was walked first.
 */
export function askedOnce(key: string, ask: () => boolean): boolean {
  const outermost = asked === undefined;
  if (outermost) asked = new Map();
  try {
    const held = asked!.get(key);
    if (held !== undefined && (held.cutAt === undefined || depth >= held.cutAt)) return held.answer;
    const before = cuts;
    const answer = ask();
    asked!.set(key, { answer, cutAt: cuts === before ? undefined : depth });
    return answer;
  } finally {
    if (outermost) asked = undefined;
  }
}
