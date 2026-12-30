import type { AnyGraphNode, AnySchema, Principal, Store } from "@graview/core";
import { countKind, judgeKindAsk, kindsKeptFromSeat, orderedKind } from "@graview/core/kind-pages";
import type { GuestCount, GuestEdge, GuestKindPage, GuestNode } from "../protocol.js";
import { mintNonce } from "./nonce.js";
import { kindsRead } from "./total.js";
import { fieldsListed, readsField, type ReadsFields } from "./reads-fields.js";

/*
 * A WORKER VIEW READS A KIND A PAGE AT A TIME (`graview.kind`,
 * `graview.count`; Graview HQ feature:f-page-opens-on-windows). What
 * `useKind` and `useCount` answer a React view, asked over the port: a
 * kind the manifest reads, as the seat sees the app now, narrowed by
 * `where`, put in `order`, `page` records at a time and never more than a
 * window's page (200), with how many the ask reaches. A page after the
 * first is asked with the cursor the last one handed (`more`, handed back
 * as `after`): a string the host minted for this view, its seat and that
 * ask, kept here and nowhere else, and the records of that order the view
 * was not handed yet, so a record that did not change is never handed
 * twice or skipped. A kind the app does not declare and one kept from the
 * seat are answered alike: none.
 */

/** The cursors one view's host keeps: past them the oldest is forgotten, and a view asking with it is told to ask from the first page. */
const CURSORS_KEPT = 32;

export type KindAnswer = { readonly ok: true; readonly page: GuestKindPage } | { readonly ok: false; readonly sentence: string };
export type CountAnswer = { readonly ok: true; readonly count: GuestCount } | { readonly ok: false; readonly sentence: string };

export interface KindReadsOptions<S extends AnySchema> {
  readonly store: Store<S>;
  /** Who is looking, read at each ask. */
  readonly principal: () => Principal;
  /** Who is looking, as the view's host keys what it keeps for them: a cursor minted for one is refused another. */
  readonly seat: () => string;
  readonly manifest: { readonly attach: string; readonly reads?: ReadsFields };
  /** How a record is handed the view, for one ask: its fields as the seat is served them, who made it, its computed values (`handedAs`). */
  readonly plain: () => (node: AnyGraphNode) => GuestNode;
}

export interface KindReads {
  kind(kind: unknown, ask?: unknown): KindAnswer;
  count(kind: unknown, ask?: unknown): CountAnswer;
}

/* A cursor: what its page handed, and the cursor before it, so a chain of pages holds each id once. */
interface Minted {
  readonly seat: string;
  readonly key: string;
  readonly asOf: number;
  readonly here: ReadonlySet<string>;
  readonly before?: Minted;
}

/* Every id a chain of cursors handed, read once an ask. */
const handedAlong = (cursor: Minted): ReadonlySet<string> => {
  const all = new Set<string>();
  for (let at: Minted | undefined = cursor; at; at = at.before) for (const id of at.here) all.add(id);
  return all;
};

const asked = (ask: unknown): Record<string, unknown> => (ask && typeof ask === "object" && !Array.isArray(ask) ? (ask as Record<string, unknown>) : {});

/**
 * Whether `label` names, for this ask, a field the view does not read: a
 * kind named by a label of its own that also keeps a field called `label`,
 * which a view listing the kind's fields is handed only where it lists it.
 * Its records' names are handed whole; what is put in order by `label` is
 * the field.
 */
function storedLabelUnread(schema: AnySchema, reads: ReadsFields | undefined, kind: string, field: string): boolean {
  if (field !== "label") return false;
  const listed = fieldsListed(reads, kind);
  if (listed === undefined || listed.has("label")) return false;
  const definition = schema.tryDefinition(kind as never) as { readonly label?: unknown; readonly fields?: { readonly shape?: object } } | undefined;
  return typeof definition?.label === "function" && Object.hasOwn(definition.fields?.shape ?? {}, "label");
}

export function createKindReads<S extends AnySchema>(options: KindReadsOptions<S>): KindReads {
  const minted = new Map<string, Minted>();
  const readable = new Set(kindsRead(options.manifest));
  const reads = (kind: unknown): kind is string => typeof kind === "string" && readable.has(kind);
  const notRead = (kind: unknown) => `This view reads no "${typeof kind === "string" ? kind.slice(0, 64) : String(kind)}": a view reads the kind it is drawn for and those its manifest names in reads.kinds.`;
  const judge = (kind: string, ask: Record<string, unknown>) => {
    const store = options.store as unknown as Store<AnySchema>;
    const principal = options.principal();
    const judged = judgeKindAsk(store.schema, kind, ask, kindsKeptFromSeat(store as never, principal), { policy: store.policy, principal });
    // A field it does not read is no field to look by or put in order by, as it is none to be handed (`reads.fields`).
    if (judged.ok && !judged.hidden) {
      const unread = [...judged.where.flatMap((term) => ("field" in term ? [term.field] : [])), ...judged.order.map((term) => term.field)].find((field) => !readsField(options.manifest.reads, kind, field) || storedLabelUnread(store.schema, options.manifest.reads, kind, field));
      if (unread !== undefined) return { judged: { ok: false as const, says: `This view does not read "${unread.slice(0, 64)}" of ${kind}: a view looks by and puts in order only the fields its manifest's reads.fields lists.` }, seen: store.seenBy(principal) };
    }
    return { judged, seen: store.seenBy(principal) };
  };
  return {
    kind(kind, ask) {
      if (ask !== undefined && (typeof ask !== "object" || ask === null || Array.isArray(ask))) return { ok: false, sentence: "A kind is asked for with an object: { where, order, page, after }." };
      if (!reads(kind)) return { ok: false, sentence: notRead(kind) };
      const { after, ...rest } = asked(ask);
      const { judged, seen } = judge(kind, rest);
      if (!judged.ok) return { ok: false, sentence: judged.says };
      if (judged.page < 1) return { ok: false, sentence: "A page holds at least one record: ask for a count with graview.count." };
      const key = JSON.stringify([kind, rest.where ?? null, rest.order ?? null, judged.page]);
      const seat = options.seat();
      let before: Minted | undefined;
      if (after !== undefined) {
        before = typeof after === "string" ? minted.get(after) : undefined;
        if (!before) return { ok: false, sentence: "This cursor was not handed to this view, or is too old: ask for the first page again." };
        if (before.seat !== seat) return { ok: false, sentence: "This cursor was handed to someone else, so nothing was read with it." };
        if (before.key !== key) return { ok: false, sentence: "This cursor was handed for another ask: ask for the page after it with the same kind, where, order and page." };
      }
      const { records, count } = orderedKind(seen, kind, judged);
      const handed = before ? handedAlong(before) : undefined;
      const unhanded = handed ? records.filter((one) => !handed.has(one.id)) : records;
      const page = unhanded.slice(0, judged.page);
      const left = unhanded.length > page.length;
      const ids = new Set(page.map((one) => one.id));
      /* The links it reads, from or to a record of this page, to a record its seat sees: the far record is the seat's to know of. */
      const edges: GuestEdge[] = [];
      const relations = options.manifest.reads?.edges ?? [];
      if (relations.length > 0) {
        const met = new Set<string>();
        for (const id of ids)
          for (const edge of [...seen.graph.outEdges(id), ...seen.graph.inEdges(id)]) {
            const said = `${edge.kind} ${edge.from} ${edge.to}`;
            if (!relations.includes(edge.kind) || met.has(said)) continue;
            /* The far record of a kind the view reads, as the seat sees it: an id of a kind it does not read is not its to be handed. */
            const far = seen.graph.getNode(edge.from === id ? edge.to : edge.from);
            if (!far || !readable.has(far.kind) || !seen.graph.has(id)) continue;
            met.add(said);
            edges.push({ kind: edge.kind, from: edge.from, to: edge.to });
          }
      }
      const asOf = count.asOf;
      let cursor: string | undefined;
      if (left) {
        cursor = mintNonce();
        minted.set(cursor, { seat, key, asOf, here: ids, ...(before ? { before } : {}) });
        while (minted.size > CURSORS_KEPT) minted.delete(minted.keys().next().value!);
      }
      return {
        ok: true,
        page: {
          nodes: page.map(options.plain()),
          edges,
          total: { count: count.count, exact: count.exact },
          cut: left,
          asOf,
          ...(cursor ? { more: cursor } : {}),
          ...(before && before.asOf !== asOf ? { moved: true as const } : {}),
        },
      };
    },
    count(kind, ask) {
      if (ask !== undefined && (typeof ask !== "object" || ask === null || Array.isArray(ask))) return { ok: false, sentence: "A count is asked for with an object: { where }." };
      if (!reads(kind)) return { ok: false, sentence: notRead(kind) };
      const where = asked(ask).where;
      const { judged, seen } = judge(kind, where === undefined ? {} : { where });
      if (!judged.ok) return { ok: false, sentence: judged.says };
      return { ok: true, count: countKind(seen, kind, judged) };
    },
  };
}
