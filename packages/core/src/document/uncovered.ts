import type { AnyGraphNode, GraphReader } from "../graph/types.js";
import type { CoverPlan, CoverStep } from "./covers.js";

/* Apart from `covers.ts`, whose resolving only a compile reads: a store judges a resolved plan as a page opens. */
const walk = (graph: GraphReader, id: string, step: CoverStep): readonly AnyGraphNode[] => (step.out ? graph.out(id, step.relation) : graph.in(id, step.relation));

/**
 * THE RECORDS A SUBJECT DOES NOT REACH, in one pass: every record the
 * subject's links lead to through the plan, as a set, held against the
 * live records of the covered kind (an archived one counts in no rule
 * that does not ask, as `all()` holds). Linear in the subject's links.
 */
export function uncovered(graph: GraphReader, subject: AnyGraphNode, plan: CoverPlan): AnyGraphNode[] {
  const reached = new Set<string>();
  for (const mid of walk(graph, subject.id, plan.through)) {
    if (!plan.via) {
      reached.add(mid.id);
      continue;
    }
    for (const far of walk(graph, mid.id, plan.via)) reached.add(far.id);
  }
  return graph.nodesOfKind(plan.every).filter((node) => !reached.has(node.id));
}
