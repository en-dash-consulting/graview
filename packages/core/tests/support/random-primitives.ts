import { z } from "zod";
import { createSchema, defineNode, Graph, UNSET, type GraphEdge, type Primitive } from "../../src/index.js";
import { edgeId } from "../../src/graph/types.js";

/**
 * RANDOM PRIMITIVE LISTS over a small app with every kind of state a graph
 * keeps beside its records: links in both directions, links with their own
 * id, archived records, records of the people kind bound to seats, and a
 * kind count. A list may hold one that fails (a record that is not there, a
 * field that does not fit, a link the schema does not declare, an id taken).
 */
const item = defineNode("item", { fields: z.object({ name: z.string(), size: z.number().optional() }), edges: { tags: { to: ["item"] } } });
const member = defineNode("member", { people: true, label: (n: { name: string }) => n.name, fields: z.object({ name: z.string() }), edges: { owns: { to: ["item"] } } } as never);
export const schema = createSchema([item, member]);
export type RandomSchema = typeof schema;

/** A small deterministic generator (mulberry32), so a failing case says its seed. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A patch of `node` to `after`, saying what it held before, so its inverse puts that back. */
const patch = (node: { readonly id: string }, after: Record<string, unknown>): Primitive => ({
  op: "patch-node",
  id: node.id,
  before: Object.fromEntries(Object.keys(after).map((key) => [key, Object.hasOwn(node, key) ? (node as Record<string, unknown>)[key] : UNSET])),
  after,
});

const pick = <T>(rnd: () => number, list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;

/** A graph of `records` records and some links, made by applying primitives as a store would. */
export function seeded(rnd: () => number, records: number): Graph<RandomSchema> {
  const graph = new Graph(schema);
  for (let i = 0; i < records; i++) {
    const kind = i % 5 === 4 ? "member" : "item";
    graph.applyPrimitives([{ op: "add-node", node: { id: `r${i}`, kind, name: `R${i}`, ...(kind === "member" && i % 10 === 4 ? { $seat: `s${i % 3}` } : {}) } as never }]);
  }
  for (let i = 0; i < records; i++) {
    const list = randomList(rnd, graph, { fail: false, length: 1 });
    try {
      graph.applyPrimitives(list);
    } catch {
      // A seed that happened to fail: left out.
    }
  }
  return graph;
}

let fresh = 0;

/** One primitive that applies to `graph` as it stands, or — `fail` — one that is refused. */
function onePrimitive(rnd: () => number, graph: Graph<RandomSchema>, fail: boolean): Primitive {
  const nodes = graph.allNodes({ archived: "all" });
  const edges = graph.allEdges({ archived: "all" });
  const any = () => pick(rnd, nodes);
  if (fail) {
    switch (Math.floor(rnd() * 5)) {
      case 0:
        return { op: "patch-node", id: "missing", before: {}, after: { name: "x" } };
      case 1:
        return { op: "remove-node", node: { id: "missing", kind: "item", name: "x" } as never };
      case 2: {
        const one = nodes.find((node) => node.kind === "item");
        return one ? patch(one, { size: "not a number" }) : { op: "patch-node", id: "missing", before: {}, after: {} };
      }
      case 3: {
        const one = any();
        return one ? { op: "add-node", node: { ...one } as never } : { op: "remove-edge", edge: { kind: "tags", from: "missing", to: "nowhere" } };
      }
      default: {
        // Undeclared: a member tagged.
        const owner = nodes.find((node) => node.kind === "member");
        const target = nodes.find((node) => node.kind === "item");
        return owner && target ? { op: "add-edge", edge: { kind: "tags", from: owner.id, to: target.id } } : { op: "remove-edge", edge: { kind: "tags", from: "missing", to: "nowhere" } };
      }
    }
  }
  const roll = Math.floor(rnd() * 9);
  if (nodes.length === 0 || roll === 0) {
    const kind = rnd() < 0.25 ? "member" : "item";
    return { op: "add-node", node: { id: `f${fresh++}`, kind, name: "Fresh", ...(kind === "member" && rnd() < 0.5 ? { $seat: `s${Math.floor(rnd() * 3)}` } : {}) } as never };
  }
  const node = any();
  switch (roll) {
    case 1:
      return { op: "remove-node", node: node as never };
    case 2:
      return patch(node, { name: `N${Math.floor(rnd() * 100)}` });
    case 3:
      return patch(node, { $archived: rnd() < 0.5 ? true : UNSET });
    case 4:
      return node.kind === "member"
        ? patch(node, { $seat: rnd() < 0.3 ? UNSET : `s${Math.floor(rnd() * 3)}` })
        : patch(node, { size: Math.floor(rnd() * 10) });
    case 5:
    case 6: {
      const from = node;
      const to = pick(rnd, nodes.filter((one) => one.kind === "item")) ?? node;
      const kind = from.kind === "member" ? "owns" : "tags";
      return { op: "add-edge", edge: { kind, from: from.id, to: to.id, ...(rnd() < 0.3 ? { id: `l${fresh++}` } : {}) } as GraphEdge };
    }
    default: {
      const edge = edges.length > 0 ? pick(rnd, edges) : undefined;
      return edge ? { op: "remove-edge", edge } : patch(node, { name: (node as { name?: string }).name ?? "Same" });
    }
  }
}

/**
 * A list of primitives that applies in order (each made against the graph
 * as the ones before it left it, on a scratch copy), and — `fail` — one
 * refused primitive put somewhere in it.
 */
export function randomList(rnd: () => number, graph: Graph<RandomSchema>, options: { fail: boolean; length?: number }): Primitive[] {
  const scratch = Graph.from(schema, graph.snapshot());
  const length = options.length ?? 1 + Math.floor(rnd() * 6);
  const list: Primitive[] = [];
  for (let i = 0; i < length; i++) {
    const primitive = onePrimitive(rnd, scratch, false);
    try {
      scratch.applyPrimitives([primitive]);
      list.push(primitive);
    } catch {
      // One that would not apply here: left out of a list meant to apply.
    }
  }
  if (options.fail) list.splice(Math.floor(rnd() * (list.length + 1)), 0, onePrimitive(rnd, scratch, true));
  return list;
}

/** Everything a reader of the graph can tell about it, in the order it says it. */
export function reading(graph: Graph<RandomSchema>): unknown {
  const all = graph.allNodes({ archived: "all" });
  return {
    snapshot: JSON.parse(JSON.stringify(graph.snapshot())),
    order: all.map((node) => node.id),
    live: graph.allNodes().map((node) => node.id),
    edges: graph.allEdges({ archived: "all" }).map(edgeId),
    size: graph.size,
    counts: { item: graph.count("item"), member: graph.count("member") },
    archived: all.filter((node) => graph.isArchived(node.id)).map((node) => node.id),
    seats: ["s0", "s1", "s2"].map((seat) => graph.personBoundTo(seat) ?? null),
    links: all.map((node) => [node.id, graph.outEdges(node.id).map(edgeId), graph.inEdges(node.id).map(edgeId)]),
    byLinkId: graph.allEdges({ archived: "all" }).filter((edge) => edge.id !== undefined).map((edge) => edgeId(graph.linkById(edge.id!)!)),
  };
}
