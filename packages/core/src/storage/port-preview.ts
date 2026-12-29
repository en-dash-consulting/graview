import type { AnyGraphNode, GraphEdge } from "../graph/types.js";
import type { Primitive } from "../graph/primitives.js";
import type { MayRunAnswer } from "../may-run.js";
import type { Operation } from "../ops/types.js";
import { refusalOf } from "../refusal.js";

/*
 * WHAT A PAGE IS TOLD BEFORE IT ACTS, ON AN APP SERVED THROUGH ITS PORT
 * (Graview HQ feature:f-page-opens-on-windows, piece 3): which acts a seat
 * may run (`PortStore.mayRun`) and what a gesture would do (`preview`),
 * each judged on the act's working set and nothing written. The shapes,
 * and how a gesture is said, kept apart from the store that judges them.
 */

/** What `PortStore.mayRun` answers: each ask's answer, in order, and the head they were judged at. */
export interface PortMayRun {
  /**
   * The seq they were judged at: an act asked with it as its
   * `ifUnchangedSince` is refused as a change since (`ChangedSince`) once
   * somebody changes a record it names, rather than run on what the seat
   * was not shown.
   */
  readonly asOf: number;
  readonly answers: readonly MayRunAnswer[];
}

/** A record a gesture would change, as the seat is served it before and after: absent before where the gesture brings it into sight, absent after where it takes it out. */
export interface PreviewedRecord {
  readonly id: string;
  readonly before?: AnyGraphNode;
  readonly after?: AnyGraphNode;
}

/** A link a gesture would add or take out, between two records the seat sees on that side of it: its kind and ends alone. */
export type PreviewedLink = Pick<GraphEdge, "kind" | "from" | "to">;

/** What a gesture would do, as its seat would be served it, with nothing written. */
export type PortPreview =
  | {
      readonly ok: true;
      /** The seq it was judged at, as `PortMayRun.asOf`. */
      readonly asOf: number;
      /** Each record the gesture changes that the seat sees before it or after, in the order the gesture first touches them; one it sees neither side of is not here, nor counted. */
      readonly records: readonly PreviewedRecord[];
      readonly links: { readonly added: readonly PreviewedLink[]; readonly removed: readonly PreviewedLink[] };
      /** What it would do, in a sentence, of what is here alone. */
      readonly said: string;
    }
  | { readonly ok: false; readonly error: Error };

/** A refusal said as `mayRun` says one the act itself gave: what reading it, or the port, threw. */
export function mayRefusedBy(error: unknown): MayRunAnswer {
  const said = refusalOf(error);
  return { answer: "refused", rule: "act", reason: said.reason, message: said.sentence, ...(said.wouldNeed && said.wouldNeed.length > 0 ? { wouldNeed: said.wouldNeed } : {}) };
}

/** What a gesture's ops touch: each record by id in the order first touched, and each link's net change, by where it stands. */
export function previewTouched(ops: readonly Operation[]): { readonly ids: readonly string[]; readonly links: ReadonlyMap<string, { readonly edge: GraphEdge; readonly net: number }> } {
  const ids = new Set<string>();
  const links = new Map<string, { edge: GraphEdge; net: number }>();
  const link = (edge: GraphEdge, by: number): void => {
    const at = `${edge.kind}\u0000${edge.from}\u0000${edge.to}`;
    const held = links.get(at);
    if (held) held.net += by;
    else links.set(at, { edge, net: by });
  };
  for (const op of ops)
    for (const primitive of op.primitives as readonly Primitive[]) {
      if (primitive.op === "add-node" || primitive.op === "remove-node") ids.add(primitive.node.id);
      else if (primitive.op === "patch-node" || primitive.op === "splice-text") ids.add(primitive.id);
      else link(primitive.edge, primitive.op === "add-edge" ? 1 : -1);
    }
  return { ids: [...ids], links };
}

const records = (n: number): string => `${n} record${n === 1 ? "" : "s"}`;
const links = (n: number): string => `${n} link${n === 1 ? "" : "s"}`;

/** Parts of a sentence joined as a person says them: "a, b and c". */
const joined = (parts: readonly string[]): string => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/**
 * What a gesture would do, said of what the seat is shown of it alone:
 * "This would change 1 record." The same words for a gesture that changes
 * nothing and one that changes only what the seat may not see.
 */
export function previewSaid(shown: readonly PreviewedRecord[], added: number, removed: number): string {
  const brought = shown.filter((one) => !one.before && one.after).length;
  const changed = shown.filter((one) => one.before && one.after).length;
  const taken = shown.filter((one) => one.before && !one.after).length;
  const parts: string[] = [];
  const adds = [...(brought > 0 ? [records(brought)] : []), ...(added > 0 ? [links(added)] : [])];
  if (adds.length > 0) parts.push(`add ${joined(adds)}`);
  if (changed > 0) parts.push(`change ${records(changed)}`);
  if (removed > 0) parts.push(`take out ${links(removed)}`);
  if (taken > 0) parts.push(`take ${records(taken)} out of what you see`);
  return parts.length === 0 ? "Nothing you see would change." : `This would ${joined(parts)}.`;
}
