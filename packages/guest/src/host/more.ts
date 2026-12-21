import type { GuestMorePage, GuestProps } from "../protocol.js";
import type { WorkerViewFrom, WorkerViewPage } from "./manifest.js";
import { mintNonce } from "./nonce.js";

/*
 * A VIEW OF MANY IS TOLD THE CUT, AND MAY ASK FOR MORE (Graview HQ
 * feature:f-guest-views-know-the-cut; docs/larger-apps.md, section 7 item 8,
 * D3 and D5). A worker view is handed the first `records` of what its
 * sight holds, told the total, whether it was cut and the seq it is as of,
 * and a cursor where more is left. It asks for the next page with that
 * cursor; the host reads it as the seat sees the app now — the same read,
 * through the same sight, as the first page — at most `moreRecords` a time.
 * A cursor is a string the host minted for this view and its seat, kept
 * here and nowhere else: one it did not mint, or minted for another seat,
 * is refused. Each page asked for stays handed: the next push hands them
 * all, so a view that draws its props draws what it asked for.
 */

/** The most records one `more` hands, by default. */
export const MORE_RECORDS_MOST = 500;
/** The cursors a view's host keeps: past them, the oldest is forgotten, and a view asking with it is told to ask again from its props. */
const CURSORS_KEPT = 32;

interface Minted {
  readonly seat: string;
  readonly asOf: number;
  readonly from: Required<WorkerViewFrom>;
}

export interface MorePagesOptions {
  /** Who is looking, as the view's host keys what it keeps for them (`viewerOf`): read at each ask, so a cursor minted for one seat is refused another. */
  readonly seat: () => string;
  /** The seq what the store serves the seat is as of now (`servedSeq`). */
  readonly seq: () => number;
  /** A page read as the seat sees the app now: `most` records from `from`, or from the start. */
  readonly page: (most: number, from?: WorkerViewFrom) => WorkerViewPage;
  /** The most records the first page hands (`VIEW_RECORDS_MOST` by default). */
  readonly records: number;
  /** The most one `more` hands. `MORE_RECORDS_MOST` by default. */
  readonly moreRecords?: number;
}

export type MoreAnswer = { readonly ok: true; readonly page: GuestMorePage } | { readonly ok: false; readonly sentence: string };

export interface MorePages {
  /** What the view is handed on a push: the first page, as long as every page it has asked for, with a cursor where it was cut. */
  props(): GuestProps;
  /** The next page after a cursor this host minted for this seat. */
  more(cursor: unknown): MoreAnswer;
}

export function createMorePages(options: MorePagesOptions): MorePages {
  const minted = new Map<string, Minted>();
  /* How far into the order the view has been handed: each page it asked for is handed again on every push. */
  let extent = 0;
  const mint = (from: Required<WorkerViewFrom>, asOf: number): string => {
    const cursor = mintNonce();
    minted.set(cursor, { seat: options.seat(), asOf, from });
    while (minted.size > CURSORS_KEPT) minted.delete(minted.keys().next().value!);
    return cursor;
  };
  const perAsk = Math.max(1, Math.floor(options.moreRecords ?? MORE_RECORDS_MOST));
  return {
    props() {
      const { props, next } = options.page(Math.max(options.records, extent));
      extent = Math.max(extent, (props.nodes ?? []).length);
      const { more: _none, ...rest } = props;
      return next ? { ...rest, more: mint(next, props.asOf ?? options.seq()) } : rest;
    },
    more(cursor) {
      const asked = typeof cursor === "string" ? minted.get(cursor) : undefined;
      if (!asked) return { ok: false, sentence: "This cursor was not handed to this view, or is too old: ask for more with the one in its latest props." };
      if (asked.seat !== options.seat()) return { ok: false, sentence: "This cursor was handed to someone else, so nothing was read with it." };
      const { props, next } = options.page(perAsk, asked.from);
      const asOf = props.asOf ?? options.seq();
      const end = next ? next.at : (props.total?.count ?? 0);
      extent = Math.max(extent, end);
      const page: GuestMorePage = {
        nodes: props.nodes ?? [],
        edges: props.edges,
        total: props.total ?? { count: (props.nodes ?? []).length, exact: true },
        cut: next !== undefined || props.total?.exact === false,
        asOf,
        ...(next ? { more: mint(next, asOf) } : {}),
        ...(asOf !== asked.asOf ? { moved: true as const } : {}),
        ...(props.choices ? { choices: props.choices } : {}),
        ...(props.occurrences ? { occurrences: props.occurrences } : {}),
        ...(props.cites ? { cites: props.cites } : {}),
        ...(props.uncited ? { uncited: props.uncited } : {}),
        ...(props.linked ? { linked: props.linked } : {}),
      };
      return { ok: true, page };
    },
  };
}
