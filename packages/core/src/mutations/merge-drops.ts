import { lowerFirst } from "../capital.js";
import { humanizeField } from "../schema/humanize.js";
import type { AnySchema } from "../schema/schema.js";
import type { EdgeDeclaration } from "../schema/types.js";
import type { GraphNodeBase, GraphReader } from "../graph/types.js";

/** The relations a kind holds one of (`cardinality: "one"`): on a merge, the kept record's own value of each stays (Roadmap f-merge-keeps-target-links). */
export function mergedOneRelations(schema: AnySchema, kind: string | undefined): Set<string> {
  const edges = (kind === undefined ? undefined : schema.tryDefinition(kind)?.edges) as Readonly<Record<string, EdgeDeclaration>> | undefined;
  return new Set(Object.entries(edges ?? {}).filter(([, edge]) => edge.cardinality === "one").map(([relation]) => relation));
}

/** A link a merge drops: the merged record's one value of a relation, where the record it is merged into keeps its own. */
export interface DroppedByMerge<N extends GraphNodeBase = GraphNodeBase> {
  readonly relation: string;
  readonly dropped: N;
  readonly kept: N;
}

/**
 * WHAT A MERGE DROPS, read as the seat reads the graph: each relation of
 * one the merged record holds where the record it is merged into holds
 * another. The same value on both is not dropped, only not doubled, and a
 * link to the kept record itself is a loop no merge keeps, so neither is
 * named.
 */
export function droppedByMerge<N extends GraphNodeBase>(graph: GraphReader<N>, edges: Readonly<Record<string, EdgeDeclaration>> | undefined, gone: string, into: string): DroppedByMerge<N>[] {
  const dropped: DroppedByMerge<N>[] = [];
  for (const [relation, edge] of Object.entries(edges ?? {})) {
    if (edge.cardinality !== "one") continue;
    const theirs = graph.out(gone, relation, { archived: "all" })[0];
    // A link from the kept record to the merged one is no value of its own: the merge makes it a loop and keeps none.
    const own = graph.out(into, relation, { archived: "all" }).find((node) => node.id !== gone);
    if (theirs && own && theirs.id !== own.id && theirs.id !== into) dropped.push({ relation, dropped: theirs, kept: own });
  }
  return dropped;
}

/** A relation said in passing: `partOf` is "part of". */
export function relationInPassing(relation: string): string {
  return lowerFirst(humanizeField(relation));
}
