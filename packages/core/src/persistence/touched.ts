import { edgeId, type AnyGraphNode, type GraphEdge, type GraphSnapshot } from "../graph/types.js";
import { writesOf, type Primitive } from "../graph/primitives.js";
import type { TouchedChange } from "./types.js";

/**
 * A SAVED GRAPH HELD AS ROWS, so a change is saved as what it touched
 * (`PersistenceAdapter.saveTouched`): each record by id and each link by
 * where it stands, in the graph's order. The memory and file adapters keep
 * one; `saved` is what `load` answers.
 */
export class TouchedRows {
  private readonly nodes = new Map<string, AnyGraphNode>();
  private readonly edges = new Map<string, GraphEdge>();

  constructor(snapshot?: GraphSnapshot | null) {
    for (const node of snapshot?.nodes ?? []) this.nodes.set(node.id, node);
    for (const edge of snapshot?.edges ?? []) this.edges.set(edgeId(edge), edge);
  }

  /** The change, onto the rows: what it took out first, then what it put in, a record or link already held changed where it stands. */
  fold(change: TouchedChange): void {
    for (const id of change.removed) this.nodes.delete(id);
    for (const edge of change.unlinked) this.edges.delete(edgeId(edge));
    for (const node of change.upserted) this.nodes.set(node.id, node);
    for (const edge of change.linked) this.edges.set(edgeId(edge), edge);
  }

  saved(): GraphSnapshot {
    return { nodes: [...this.nodes.values()], edges: [...this.edges.values()] };
  }
}

/**
 * WHAT OPS DID TO A GRAPH, as it stands now (`TouchedChange`): each record
 * they wrote or stamped, and both ends of each link they made or took out,
 * as the graph holds it now (or taken out, where it holds none); each link
 * they named, made or taken out as the graph holds it now. For a host that
 * keeps a graph as rows and is handed ops to make durable (`liveProtocol`'s
 * `flush`): read when it saves, it says the rows to write for every op not
 * yet durable. It says which rows, not where each stands among the rest.
 */
export function rowsTouchedBy(
  graph: { getNode(id: string): AnyGraphNode | undefined; outEdges(id: string, kind?: string): readonly GraphEdge[]; orderOf?(id: string): number | undefined },
  ops: readonly { readonly primitives: readonly Primitive[]; readonly writes?: readonly string[] }[],
): TouchedChange {
  const ids = new Set<string>();
  const links = new Map<string, GraphEdge>();
  for (const op of ops) {
    for (const primitive of op.primitives) {
      for (const id of writesOf(primitive)) ids.add(id);
      if (primitive.op === "add-edge" || primitive.op === "remove-edge") {
        links.set(edgeId(primitive.edge), primitive.edge);
        ids.add(primitive.edge.from);
        ids.add(primitive.edge.to);
      }
    }
    for (const id of op.writes ?? []) ids.add(id);
  }
  const upserted: AnyGraphNode[] = [];
  const removed: string[] = [];
  for (const id of ids) {
    const node = graph.getNode(id);
    if (node) upserted.push(node);
    else removed.push(id);
  }
  if (graph.orderOf) upserted.sort((a, b) => (graph.orderOf!(a.id) ?? 0) - (graph.orderOf!(b.id) ?? 0));
  const linked: GraphEdge[] = [];
  const unlinked: GraphEdge[] = [];
  for (const edge of links.values()) {
    const now = graph.outEdges(edge.from, edge.kind).find((one) => one.to === edge.to);
    if (now) linked.push(now);
    else unlinked.push(edge);
  }
  return { upserted, removed, linked, unlinked };
}
