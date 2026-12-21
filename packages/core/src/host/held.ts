import type { Graph } from "../graph/graph.js";
import type { HostHeld } from "../graph/host-held.js";
import type { GraphNodeBase } from "../graph/types.js";
import type { AnySchema } from "../schema/schema.js";
import { labelOf } from "../schema/define-node.js";
import { HOST_ADDRESS, isHostRef, type LinkedRecordAnswer, type LinkedRecordRef, type LinkedRecords } from "../schema/linked.js";
import type { HostRecord } from "./types.js";

/*
 * THE HOST'S RECORDS AS A PAGE HOLDS THEM (Graview HQ
 * feature:f-host-backed-kinds). The server reads them from the host as the
 * page's seat, judges them by the declaration's sight, and sends each kind's
 * window down (`HostWindowPart`, the wire's `{ t: "host" }`); the page folds
 * each part in here and hands what it holds to its graph
 * (`Graph.holdFromHost`), so every read answers for the kind from it. What
 * is held is never written to the graph, its snapshot or its log, and never
 * outlives the page: a socket that drops marks it stale until it is read
 * again. On a page: no `node:` builtin and nothing of the checker.
 */

/** The most records of one kind a seat is read at once, by default: past it, a list says it shows the first of them. `DEFAULT_LIMITS.seatWindow` (`@graview/core/limits`) is read from it, and a host's tier says its own. */
export const HOST_WINDOW_MOST = 500;

/**
 * ONE KIND'S RECORDS, AS A SEAT IS SERVED THEM. `whole`: the kind's window
 * in full, in place of what was held; else only the records read again
 * (`records`) and those now gone (`gone`). `cut`: the host has more than
 * the window holds. `unreached`: the host could not be read for it, in a
 * sentence; what was held stays, said stale.
 */
export interface HostWindowPart {
  readonly kind: string;
  readonly records: readonly HostRecord[];
  readonly whole?: true;
  readonly gone?: readonly string[];
  readonly cut?: true;
  readonly unreached?: string;
  /**
   * Records past the cut read by their id as the seat, because a record it
   * is served links them: each served is in `records`, and one not served
   * reads "no access" rather than not read.
   */
  readonly outside?: readonly string[];
}

/** What a page may say of one kind's window: cut at the most, read before the socket dropped, or not reached. */
export interface HostWindowState {
  readonly cut?: true;
  /** Cut: how many of the kind's records the window holds, as wide as the host's tier says (`AppLimits.seatWindow`), records read past the cut aside. */
  readonly shown?: number;
  readonly stale?: true;
  readonly unreached?: string;
}

/** A page's hold on the host's records: fold each part the server sends, mark all stale when the socket drops, and say each kind's state. */
export interface HostRecordsHeld extends HostHeld {
  fold(part: HostWindowPart): void;
  /** The socket dropped: what is held was true before it, and is said so until each kind is read again. */
  staleAll(): void;
  stateOf(kind: string): HostWindowState | undefined;
  /** Whether a record past the cut was read by its id as the seat (`HostWindowPart.outside`): one held then is served, one not is not. */
  readOutside(kind: string, id: string): boolean;
}

/** A host's record as a node of its kind: its id, its kind, and its fields, none of which may say either. */
export function hostNodeOf(kind: string, record: HostRecord): GraphNodeBase {
  const fields: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(record.fields ?? {})) if (field !== "id" && field !== "kind" && Object.hasOwn(record.fields, field)) fields[field] = value;
  return { ...fields, id: record.id, kind } as GraphNodeBase;
}

const STATES = new WeakMap<object, HostRecordsHeld>();

/**
 * HOLD THE HOST'S RECORDS BESIDE A PAGE'S GRAPH, for the kinds `kinds` the
 * app keeps in its host: made once a graph, and handed to it. A kind the app
 * does not keep in its host is never folded in, whatever a part says.
 */
export function holdHostRecords<S extends AnySchema>(graph: Graph<S>, kinds: Iterable<string>): HostRecordsHeld {
  const held = STATES.get(graph);
  if (held) return held;
  const made = heldHostRecords(kinds);
  STATES.set(graph, made);
  graph.holdFromHost(made);
  return made;
}

/** A seat's hold on the host's records, beside no graph: what a page's graph is handed, and what a server reads a seat's window into for one answer. */
export function heldHostRecords(kinds: Iterable<string>): HostRecordsHeld {
  const hosted = new Set(kinds);
  const outside = new Map<string, Set<string>>([...hosted].map((kind) => [kind, new Set<string>()]));
  const byKind = new Map<string, Map<string, GraphNodeBase>>([...hosted].map((kind) => [kind, new Map()]));
  const states = new Map<string, HostWindowState>();
  let revision = 0;
  const made: HostRecordsHeld = {
    kinds: hosted,
    get revision() {
      return revision;
    },
    nodesOfKind: (kind) => [...(byKind.get(kind)?.values() ?? [])],
    getNode(id) {
      for (const records of byKind.values()) {
        const node = records.get(id);
        if (node) return node;
      }
      return undefined;
    },
    fold(part) {
      const records = byKind.get(part.kind);
      if (!records) return;
      if (part.unreached !== undefined) {
        // Not read: what was held stays, and is said to be from before.
        const was = states.get(part.kind);
        states.set(part.kind, { ...(was?.cut ? { cut: true as const, ...(was.shown !== undefined ? { shown: was.shown } : {}) } : {}), stale: true, unreached: part.unreached });
        revision += 1;
        return;
      }
      const read = outside.get(part.kind)!;
      if (part.whole) {
        records.clear();
        read.clear();
      }
      for (const id of Array.isArray(part.outside) ? part.outside : []) if (typeof id === "string") read.add(id);
      for (const id of part.gone ?? []) {
        records.delete(id);
        // Read by its id and not served: said "no access" past the cut, as within it.
        if (typeof id === "string") read.add(id);
      }
      for (const record of part.records) if (typeof record?.id === "string") records.set(record.id, hostNodeOf(part.kind, record));
      // Read whole, the window is as fresh as it says; a few records read again leave what is said of the rest as it was.
      if (part.whole) {
        const past = new Set(Array.isArray(part.outside) ? part.outside : []);
        states.set(part.kind, part.cut ? { cut: true, shown: part.records.filter((record) => !past.has(record?.id)).length } : {});
      }
      revision += 1;
    },
    staleAll() {
      for (const kind of hosted) states.set(kind, { ...states.get(kind), stale: true });
      revision += 1;
    },
    stateOf(kind) {
      const state = states.get(kind);
      return state && Object.keys(state).length > 0 ? state : undefined;
    },
    readOutside: (kind, id) => outside.get(kind)?.has(id) === true,
  };
  return made;
}

/** What a page may say of the window of one kind its host keeps: undefined where it is whole and fresh, or the kind is not one. */
export function hostWindowStateOf(graph: object, kind: string): HostWindowState | undefined {
  const held = (graph as { readonly heldFromHost?: HostHeld }).heldFromHost;
  return held && "stateOf" in held ? (held as HostRecordsHeld).stateOf(kind) : undefined;
}

/** A store as a page reads the host's records through it: its schema and its graph. */
interface HostReading {
  readonly schema: AnySchema;
  readonly graph: object & { getNode(id: string): unknown };
}

/** The window a page's graph holds, as the reader of links reads it. */
const heldBy = (store: HostReading) => (): HostRecordsHeld | undefined => {
  const held = (store.graph as { readonly heldFromHost?: HostHeld }).heldFromHost;
  return held && "stateOf" in held ? (held as HostRecordsHeld) : undefined;
};

/** A page's reader of linked records that answers a link to the host's records at once, from the window (`answerNow`), and asks `outer` of the rest. */
export interface HostLinkedRecords extends LinkedRecords {
  /** A link to the host's records, answered from the window as it is now: never kept, so read again on every draw. */
  answerNow(ref: LinkedRecordRef): LinkedRecordAnswer;
}

/** The most records a link's picker lists from the window at once. */
const PICKED_MOST = 50;

/**
 * THE HOST'S RECORDS A LINK ON A PAGE NAMES, READ FROM WHAT THE SEAT WAS
 * SERVED (Graview HQ feature:f-host-backed-kinds). A record kept here may
 * link a record its host keeps (`isHostRef`); what that record is, is the
 * seat's own window's to say — its label and the fields it was served —
 * and nothing else's: a record the window does not hold reads "no access",
 * whether it is gone, never was, or is somebody else's, and one whose kind
 * the host could not be reached for, or whose window was cut at the most,
 * reads as not read. Every other link is
 * the host's `outer` reader's, as before; a link to the host's records is
 * never asked of it. Read at once, never kept, so a record that leaves the
 * window is gone from every link to it on the next read.
 */
export function hostLinkedRecords(store: Pick<HostReading, "schema"> & Partial<HostReading>, outer: LinkedRecords | undefined, window?: HostRecordsHeld): HostLinkedRecords {
  const held = window ? () => window : store.graph ? heldBy(store as HostReading) : () => undefined;
  const answer = (ref: LinkedRecordRef): LinkedRecordAnswer => {
    const holding = held();
    if (!holding?.kinds.has(ref.kind)) return { denied: true };
    const node = holding.getNode(ref.id) as (GraphNodeBase & Record<string, unknown>) | undefined;
    if (!node || node.kind !== ref.kind) {
      /*
       * Not reached: not read. Cut at the most, a record past the cut that
       * was read by its id as the seat and not served is no access, as
       * within it; one never asked may be served, so is not read.
       */
      const state = holding.stateOf(ref.kind);
      if (state?.unreached !== undefined) return null;
      return state?.cut && !holding.readOutside(ref.kind, ref.id) ? null : { denied: true };
    }
    const { id: _id, kind: _kind, ...fields } = node;
    return { address: HOST_ADDRESS, kind: ref.kind, id: ref.id, label: labelOf(store.schema.tryDefinition(ref.kind) as never, node as never), fields };
  };
  return {
    answerNow: answer,
    resolve: (ref, viewer) => (isHostRef(ref) ? Promise.resolve(answer(ref)) : outer ? outer.resolve(ref, viewer) : Promise.resolve(null)),
    find(search, viewer) {
      if (search.address !== HOST_ADDRESS) return outer ? outer.find(search, viewer) : Promise.resolve([]);
      const holding = held();
      const words = search.query.trim().toLowerCase();
      const found = search.kinds
        .filter((kind) => holding?.kinds.has(kind))
        .flatMap((kind) => holding!.nodesOfKind(kind))
        .flatMap((node) => {
          const one = answer({ address: HOST_ADDRESS, kind: node.kind, id: node.id });
          return one && !("denied" in one) && (words.length === 0 || one.label.toLowerCase().includes(words)) ? [one] : [];
        });
      return Promise.resolve(found.slice(0, Math.max(0, Math.min(search.limit, PICKED_MOST))));
    },
    ...(outer?.walk ? { walk: (walk: Parameters<NonNullable<LinkedRecords["walk"]>>[0], viewer: Parameters<NonNullable<LinkedRecords["walk"]>>[1]) => (isHostRef(walk.from) ? Promise.resolve(null) : outer.walk!(walk, viewer)) } : {}),
    ...(outer?.open ? { open: (ref: LinkedRecordRef, viewer: Parameters<NonNullable<LinkedRecords["open"]>>[1]) => (isHostRef(ref) ? undefined : outer.open!(ref, viewer)) } : {}),
  };
}
