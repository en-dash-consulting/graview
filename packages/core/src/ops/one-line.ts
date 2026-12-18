import { nameInPassing } from "../capital.js";
import { numberAsRead } from "../days.js";
import { nounOf, pluralOf } from "../schema/define-node.js";
import type { Operation } from "./types.js";

/*
 * A CHANGE IN ONE LINE, AS A PAGE'S LIST FIRST DRAWS IT (a home's Recently,
 * a record's history): an op's own sentence, unless it is long or the
 * per-step listing a sync or a migration once kept ("seed sync: t-milk is
 * patched: done; …"), which is said instead by what it did, counted by
 * kind: "Changed 52 tenants and 14 migration branches". Small, on the main
 * entry, so a page that lists changes fetches nothing; the timeline's
 * fuller words, fields by their labels and the details, are
 * `@graview/core/history`'s `changeWords`.
 */

/** The per-step listing a sync or a migration once kept: "seed sync: t-milk is patched: done; …", "migration 1→2: today holds t-1 is tied". */
const STEP_LISTING = /^seed sync: |\bis patched: | is (put|tied|cut)(;|$)/;

/** Whether a sentence names one of the records its change touched by id, as a whole word and not quoted as a name. */
function namesAnId(intent: string, primitives: Operation["primitives"]): boolean {
  for (const one of primitives) {
    for (const id of one.op === "add-node" || one.op === "remove-node" ? [one.node.id] : one.op === "add-edge" || one.op === "remove-edge" ? [one.edge.from, one.edge.to] : [one.id]) {
      // A plain word ("today") may be the sentence's own; an id with a colon, a dash or a digit is the store's.
      if (id.length < 3 || /^\p{L}+$/u.test(id)) continue;
      const at = intent.indexOf(id);
      if (at >= 0 && !/[\w:“-]/.test(intent[at - 1] ?? "") && !/[\w:”-]/.test(intent[at + id.length] ?? "")) return true;
    }
  }
  return false;
}

const listed = (items: readonly string[]): string => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? ""));

/** One op or batch in one line: its sentence where it fits, else counted by kind — "Added 2 tasks and changed 52 tenants; added 3 links". */
export function changeInOneLine(store: { readonly schema: { tryDefinition(kind: string): unknown }; readonly graph: { getNode(id: string): unknown } }, intent: string, ops: readonly Operation[]): string {
  const primitives = ops.flatMap((op) => op.primitives);
  if (intent.length <= 120 && !STEP_LISTING.test(intent) && !namesAnId(intent, primitives)) return intent;
  // Nothing it did to count: its own sentence, cut, rather than a claim it never made.
  if (primitives.length === 0) return intent.length <= 120 ? intent : `${intent.slice(0, 119).replace(/\s+\S*$/, "")}…`;
  const sets = { added: new Map<string, Set<string>>(), changed: new Map<string, Set<string>>(), removed: new Map<string, Set<string>>() };
  const put = (which: keyof typeof sets, kind: string, id: string) => sets[which].set(kind, (sets[which].get(kind) ?? new Set()).add(id));
  const links = [0, 0];
  const madeOrGone = new Set(primitives.flatMap((one) => (one.op === "add-node" || one.op === "remove-node" ? [one.node.id] : [])));
  for (const one of primitives) {
    if (one.op === "add-node") put("added", one.node.kind, one.node.id);
    else if (one.op === "remove-node") put("removed", one.node.kind, one.node.id);
    else if (one.op === "add-edge" || one.op === "remove-edge") links[one.op === "add-edge" ? 0 : 1]!++;
    // A record this change made or took away is said so, not also as changed.
    else if (!madeOrGone.has(one.id)) put("changed", (store.graph.getNode(one.id) as { kind?: string } | undefined)?.kind ?? "", one.id);
  }
  const said = (kind: string, n: number) =>
    `${numberAsRead(n)} ${kind === "" ? (n === 1 ? "record" : "records") : n === 1 ? nounOf(store.schema.tryDefinition(kind) as never, kind) : nameInPassing(pluralOf(store.schema as never, kind))}`;
  const parts = (["added", "changed", "removed"] as const).flatMap((verb) => {
    // Records whose kind is no longer known come last, and are no kind of their own.
    const kinds = [...sets[verb]].sort(([a], [b]) => Number(a === "") - Number(b === ""));
    const known = kinds.filter(([kind]) => kind !== "").length;
    const total = kinds.reduce((sum, [, ids]) => sum + ids.size, 0);
    return kinds.length === 0 ? [] : [`${verb} ${known > 3 ? `${said("", total)} across ${numberAsRead(known)} kinds` : listed(kinds.map(([kind, ids]) => said(kind, ids.size)))}`];
  });
  const linked = links.flatMap((n, at) => (n > 0 ? [`${at === 0 ? "added" : "removed"} ${numberAsRead(n)} ${n === 1 ? "link" : "links"}`] : []));
  const line = [parts.join("; "), listed(linked)].filter(Boolean).join("; ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}
