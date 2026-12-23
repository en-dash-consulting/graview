/**
 * THE DIFFERENTIAL ORACLE (Graview HQ feature:f-large-app-suite;
 * docs/larger-apps.md, "How many builders work on it", item 2).
 *
 * A surface is a function of a store, a seat and its arguments. Its answer
 * over the app as a host keeps it (a snapshot, a checkpoint at the horizon
 * and the tail after it, with acts applied live on top) must equal its
 * answer over a store rebuilt from the same log: folded from the checkpoint,
 * and folded from the very first op. Today all three hold the whole graph
 * in memory, so they agree; in 0.4 one side reads a paged graph through the
 * storage port, and this is the machine-checked definition of done for each
 * row of the inventory (`docs/larger-apps-inventory.json`): its oracle test
 * passes, as every seat of every sight variant.
 *
 * `compare` names the first place two answers part, so a failure says what
 * differed, not only that something did.
 */
import "@graview/core/field-sight";
import { Store, type AnySchema, type Epoch, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { largeAppDocument, largeAppKept, largeAppLog, largeAppSeats } from "../../scripts/lib/large-app.mjs";

/** What every store of the suite is opened with: one clock, one day, one sight clock. */
export const NOW = "2026-12-01T12:00:00.000Z";
export const TODAY = "2026-12-01";

/** One surface: what a seat is answered from a store, as plain data. */
export interface Surface {
  readonly name: string;
  answer(store: Store<AnySchema>, seat: Principal, app: GraviewApp<AnySchema>): unknown;
}

/** The suite's app, compiled from its document. */
export function largeApp(): GraviewApp<AnySchema> {
  const compiled = compileDocument(largeAppDocument());
  if (!compiled.ok) throw new Error(`The large app does not compile: ${JSON.stringify(compiled.findings)}`);
  return compiled.app as GraviewApp<AnySchema>;
}

/** The seats of the sight variants, by name. */
export const seats = (): Readonly<Record<string, Principal>> => largeAppSeats() as Record<string, Principal>;

const optionsFor = (app: GraviewApp<AnySchema>, firstOp: number) => {
  let n = firstOp;
  return {
    schema: app.schema,
    mutations: app.mutations ?? [],
    invariants: app.invariants ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    now: () => NOW,
    sightClock: () => Date.parse(NOW),
    ids: () => `op${++n}`,
    seatMarks: (me: string) => `m${me.length}`,
    invariantOptions: { today: TODAY },
  };
};

/** How many ops the acts `storesAt` applies live add to the end of the log. */
export const LIVE_ACTS = 4;

/** The stores the oracle compares: the app as a host keeps it with acts applied live, and two stores rebuilt from its log. */
export interface Stores {
  /** Opened on the head's snapshot, the checkpoint and the tail, as a host opens it; then acted on. */
  readonly live: Store<AnySchema>;
  /** Folded from the checkpoint through the live store's log. */
  readonly fromCheckpoint: Store<AnySchema>;
  /** Folded from the first op (every op behind the horizon, then the live store's log), then compacted at the live store's horizon by its own checkpoint. */
  readonly fromFirstOp: Store<AnySchema>;
  /** The seq the live store's log begins at. */
  readonly horizon: number;
  /** Every op from the first: what behind the horizon the live store no longer holds, then its log. */
  readonly wholeLog: readonly Operation[];
}

/**
 * The app at `records` records, kept as a host keeps it, with four acts
 * applied live by three seats (a state changed, a record made, a person
 * assigned, a record renamed: `LIVE_ACTS`), and the two stores rebuilt from
 * the same log.
 */
export function storesAt(records: number, app: GraviewApp<AnySchema> = largeApp()): Stores {
  const tail = Math.min(200, Math.floor(records / 4));
  const ops = records + tail;
  const kept = largeAppKept({ records, ops, tail });
  const live = new Store<AnySchema>({ ...optionsFor(app, ops), snapshot: kept.head, epochs: [kept.checkpoint], log: kept.tail as Operation[] });
  const seat = seats();
  const seen = (who: Principal) => live.seenBy(who).graph.nodesOfKind("task").map((node) => node.id).sort();
  const theirs = seen(seat["staffA"]!)[0]!;
  live.apply({ name: "set-status", args: { id: theirs, status: "done" } }, { author: seat["staffA"]! });
  live.apply({ name: "add-task", args: { title: "Mend the quiet lantern", status: "todo" } }, { author: seat["staffB"]! });
  // A task staff A was not shown, now theirs: Nearby around their record gains a neighbor, and their counts one task.
  const unseen = seen(seat["admin"]!).find((id) => !seen(seat["staffA"]!).includes(id))!;
  live.apply({ name: "assign", args: { id: unseen, to: seat["staffA"]!.id } as never }, { author: seat["admin"]! });
  live.apply({ name: "rename-task", args: { id: seen(seat["admin"]!)[3]!, title: "Seal the marigold lantern" } }, { author: seat["admin"]! });
  const log = live.log.all();
  // A copy of the checkpoint, so no record object the live store holds is one the rebuilt store holds: a write made in place would show.
  const fromCheckpoint = foldedFrom(app, log, [structuredClone(kept.checkpoint)]);
  const behind = largeAppLog({ records, ops: kept.horizon }) as Operation[];
  const fromFirstOp = foldedFrom(app, structuredClone([...behind, ...log]));
  // Compacted where the live store's log begins, by the store's own checkpoint: both hold the same log, and what a seat is answered from the log held (touch weights, changes by kind) is the same log's.
  const checkpoint = fromFirstOp.checkpoint({ seq: kept.horizon });
  if (!checkpoint || checkpoint.seq !== kept.horizon) throw new Error(`The rebuilt store's checkpoint is at ${checkpoint?.seq}, not ${kept.horizon}.`);
  fromFirstOp.compact(checkpoint);
  return { live, fromCheckpoint, fromFirstOp, horizon: kept.horizon, wholeLog: [...behind, ...log] };
}

/** A store folded from `log`, onto the last of `epochs` where given, else from empty. */
export function foldedFrom(app: GraviewApp<AnySchema>, log: readonly Operation[], epochs: readonly Epoch[] = []): Store<AnySchema> {
  return new Store<AnySchema>({ ...optionsFor(app, 10_000_000), ...(epochs.length > 0 ? { epochs } : {}), log });
}

/** Keys sorted at every depth, so two answers equal as data stringify the same; functions and symbols are not data. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value instanceof Map) return { "(map)": [...value.entries()].map(([key, one]) => [canonical(key), canonical(one)]) };
  if (value instanceof Set) return { "(set)": [...value].map(canonical) };
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]));
  if (typeof value === "function" || typeof value === "symbol") return undefined;
  if (typeof value === "number" && Number.isNaN(value)) return "NaN";
  return value;
}

/** Where two answers first part, as a path and the two values there; undefined when they are the same data. */
export function compare(one: unknown, other: unknown, path = "$"): string | undefined {
  const a = canonical(one);
  const b = canonical(other);
  const walk = (x: unknown, y: unknown, at: string): string | undefined => {
    if (x === y) return undefined;
    if (Array.isArray(x) && Array.isArray(y)) {
      for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const found = walk(x[i], y[i], `${at}[${i}]`);
        if (found) return found;
      }
      return undefined;
    }
    if (x && y && typeof x === "object" && typeof y === "object" && !Array.isArray(x) && !Array.isArray(y)) {
      for (const key of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) {
        const found = walk((x as Record<string, unknown>)[key], (y as Record<string, unknown>)[key], `${at}.${key}`);
        if (found) return found;
      }
      return undefined;
    }
    return `${at}: ${JSON.stringify(x)?.slice(0, 200)} against ${JSON.stringify(y)?.slice(0, 200)}`;
  };
  return walk(a, b, path);
}

/**
 * THE ORACLE: each surface's answer for each seat over the live store
 * against its answer over each rebuilt store. Returns every difference
 * found, said as `surface, seat, store: where`; empty when all agree.
 */
export function differences(surfaces: readonly Surface[], stores: Stores, app: GraviewApp<AnySchema>, who: Readonly<Record<string, Principal>> = seats()): string[] {
  const found: string[] = [];
  for (const surface of surfaces) {
    for (const [name, seat] of Object.entries(who)) {
      const expected = surface.answer(stores.live, seat, app);
      for (const [rebuilt, store] of [["from the checkpoint", stores.fromCheckpoint], ["from the first op", stores.fromFirstOp]] as const) {
        const differs = compare(expected, surface.answer(store, seat, app));
        if (differs) found.push(`${surface.name}, as ${name}, rebuilt ${rebuilt}: ${differs}`);
      }
    }
  }
  return found;
}
