import type { GraphNodeBase } from "./types.js";

/*
 * RECORDS A HOST KEEPS, HELD BESIDE A PAGE'S GRAPH (Graview HQ
 * feature:f-host-backed-kinds). A kind that says `host` keeps none of its
 * records in the store: the server reads a window of them from the host as
 * the page's seat and sends it down, and the page holds it here, so every
 * read of the graph — a list, a record's page, Find, a lens — answers for
 * that kind from the window while nothing is written to the graph, its
 * snapshot or its log.
 */

/** What a graph is handed to answer for the kinds its host keeps. */
export interface HostHeld {
  /** The kinds it answers for: every read of one of them is its, never the graph's. */
  readonly kinds: ReadonlySet<string>;
  /** Moves whenever anything it holds does, so what is kept by a graph's revision is worked out again. */
  readonly revision: number;
  nodesOfKind(kind: string): readonly GraphNodeBase[];
  getNode(id: string): GraphNodeBase | undefined;
}
