import { withMomentsNamed } from "../moment-from-before.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import type { GraphDiff } from "./diff.js";
import type { Graph } from "./graph.js";
import type { Primitive } from "./primitives.js";
import { wouldRefuse } from "./would-refuse.js";

/**
 * PRIMITIVES THAT PUT BACK A DATE AND TIME AN EARLIER VERSION TOOK
 * (`moment-from-before.ts`): applied as a write, and where the write is
 * refused, judged again — without applying them or copying the graph
 * (`wouldRefuse`) — with a moment in place of each such value. Where that
 * passes they are held as written, as the log's own fold holds an op
 * (`foldOp`), so an undo and a verify put back what the graph held; where
 * it does not, the write's own refusal stands. A refused write leaves the
 * graph as it was. The stand-in is judged as a document's date and time
 * is, by `isMoment` alone: such a field declares no other check.
 */
export function applyHoldingMomentsFromBefore<S extends AnySchema>(graph: Graph<S>, primitives: readonly Primitive[]): GraphDiff<NodeOfSchema<S>> {
  try {
    return graph.applyPrimitives(primitives);
  } catch (error) {
    const shapeOf = (kind: string) => (graph.schema.tryDefinition(kind)?.fields as { shape?: Record<string, unknown> } | undefined)?.shape;
    const named = withMomentsNamed(shapeOf, (id) => graph.getNode(id)?.kind, primitives);
    if (!named || wouldRefuse(graph, named.primitives) !== undefined) throw error;
    return graph.applyPrimitives(primitives, { restoring: true });
  }
}
