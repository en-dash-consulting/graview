import { citedFieldsOf, type AnySchema, type GraphDiff, type Store } from "@graview/core";
import type { ComputedOn } from "./manifest.js";
import { kindsRead, sightIsTotal } from "./total.js";

/**
 * WHETHER A CHANGE REACHES WHAT A VIEW IS HANDED (HQ
 * feature:f-hq-feels-laggy). A worker view was handed every record it reads
 * again on every change to the store, whatever changed: on a factory's
 * headquarters of some 2,800 records, a lease renewed by a worker every few
 * minutes handed the Roadmap — a view of features and areas, which reads no
 * lease — its thousand features again, a quarter of a second of a phone's
 * main thread each time, and twice.
 *
 * A change reaches a view when it adds, removes or changes a record of a
 * kind it is handed (its own, those it reads, and the people `me` names),
 * or of a kind their computed values read through the relations they walk
 * (`computedReach`), or a link of a relation from or to one of those kinds.
 * Anything else it is handed — the day, the theme, where it is, what it
 * keeps — is pushed by what moves it, as before.
 *
 * `undefined` where every change must be taken to reach it: a seat that
 * does not see every record whole (which records it sees can turn on any
 * other), computed values whose reads cannot be told from their
 * expressions, or ones not yet fetched. An empty change reaches it too.
 */
export function changeReaches<S extends AnySchema>(
  store: Pick<Store<S>, "schema"> & { readonly policy?: Store<S>["policy"] | undefined },
  manifest: { readonly attach: string; readonly reads?: { readonly kinds?: readonly string[]; readonly edges?: readonly string[] } },
  computed: { readonly needed: boolean; readonly on: ComputedOn | undefined },
): ((diff: GraphDiff<never>) => boolean) | undefined {
  const read = kindsRead(manifest);
  if (!sightIsTotal(store, read)) return undefined;
  const schema = store.schema as AnySchema;
  const definitions = (schema.kinds as readonly string[]).map((kind) => [kind, schema.tryDefinition(kind as never) as { readonly people?: boolean; readonly edges?: Readonly<Record<string, { readonly to?: unknown }>> } | undefined] as const);
  const handed = new Set([...read, ...definitions.filter(([, definition]) => definition?.people === true).map(([kind]) => kind)]);
  let kinds: ReadonlySet<string> = handed;
  const relations = new Set(manifest.reads?.edges ?? []);
  if (computed.needed) {
    const reach = computed.on?.reach?.(handed);
    if (!reach) return undefined;
    kinds = reach.kinds;
    for (const edge of reach.edges) relations.add(edge);
  }
  // The far ends of what a kind it is handed cites through (`cites`): a record there set aside leaves a value uncited.
  const widened = new Set(kinds);
  for (const [kind, definition] of definitions) {
    if (!kinds.has(kind)) continue;
    for (const by of Object.values(citedFieldsOf(schema, kind))) {
      const to = definition?.edges?.[by]?.to;
      if (Array.isArray(to)) for (const one of to) if (typeof one === "string") widened.add(one);
    }
  }
  kinds = widened;
  // Every relation from or to a kind it reaches: a link made or cut there may move a record it is handed, or a value worked out on one.
  for (const [kind, definition] of definitions) {
    for (const [name, edge] of Object.entries(definition?.edges ?? {})) {
      if (!Array.isArray(edge.to)) return undefined;
      if (kinds.has(kind) || edge.to.some((to) => typeof to === "string" && kinds.has(to))) relations.add(name);
    }
  }
  return (diff) => {
    const nothing = diff.addedNodes.length + diff.removedNodes.length + diff.changedNodes.length + diff.addedEdges.length + diff.removedEdges.length === 0;
    if (nothing) return true;
    const node = (one: { readonly kind: string }) => kinds.has(one.kind);
    return (
      (diff.addedNodes as readonly { readonly kind: string }[]).some(node) ||
      (diff.removedNodes as readonly { readonly kind: string }[]).some(node) ||
      (diff.changedNodes as readonly { readonly before: { readonly kind: string }; readonly after: { readonly kind: string } }[]).some((change) => node(change.before) || node(change.after)) ||
      diff.addedEdges.some((edge) => relations.has(edge.kind)) ||
      diff.removedEdges.some((edge) => relations.has(edge.kind))
    );
  };
}
