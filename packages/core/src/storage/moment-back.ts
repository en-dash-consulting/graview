import { isUnset, splicedRecord } from "../graph/primitives.js";
import type { KeptMoment } from "./history-kept.js";
import type { Wrote } from "./kept.js";

/**
 * ONE OF A RECORD'S MOMENTS TAKEN BACK (`layout.H.moment`): the record as it
 * stood just before the change, from the record just after it, and who had
 * written each field, `wrote` changed in place. What a page of the history
 * rebuilds a record with (`recordAt`), and what the history's rebuild reads a
 * record as it stood after a change with (`stepHistoryRebuild`).
 */
export function takeBackMoment(id: string, after: Record<string, unknown> | undefined, wrote: Record<string, Wrote[string]>, moment: KeptMoment): Record<string, unknown> | undefined {
  let node = after;
  for (let at = moment.p.length - 1; at >= 0; at--) {
    const change = moment.p[at]!;
    if (change[0] === "a") node = undefined;
    else if (change[0] === "r") node = { ...change[1] };
    else if (change[0] === "p") {
      if (node)
        for (const [field, before] of Object.entries(change[1])) {
          if (isUnset(before)) delete node[field];
          else node[field] = before;
        }
    } else if (node) node = splicedRecord(node, { op: "splice-text", id, field: change[1], at: change[2], removed: change[3], inserted: change[4] }, true);
  }
  if (moment.W) {
    for (const field of Object.keys(wrote)) delete wrote[field];
    Object.assign(wrote, moment.W);
  }
  for (const [field, entry] of Object.entries(moment.w ?? {})) {
    if (entry === 0) delete wrote[field];
    else wrote[field] = entry;
  }
  return node;
}
