import { anyInChain } from "../permissions/policy.js";
import { holdsOwner } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import { parsed, text } from "./kept.js";
import { encodeKey, type Bytes, type Key } from "./key.js";
import { PortNotReady } from "./not-ready.js";
import type { StoragePort } from "./port.js";

/** How long to wait before asking again while a change runs: about one step (`STEP_WALL_MS`). */
const RETRY_MS = 1000;

/*
 * WHAT A MIGRATION HOLDS WHILE IT RUNS (Cloud PS-9, docs/storage-port.md):
 * read by the store over a port on every read and write it is asked for,
 * one key, so a store opened before the migration began holds to it too.
 *
 *   planning a preview, planned     reads open, writes open
 *   planning again, writes held     reads open (the shape before, whole), writes held
 *   applying, indexing              reads not ready, writes held
 *   flipped (its rows swept)        reads open, writes open (the shape after)
 *   abandoned (its rows swept)      reads open, writes open
 *
 * Held, a read or a write throws `PortNotReady`: how far along the change is
 * for an app's owners alone, and to everybody else only that it is changing.
 */

/** Where a port keeps the migration it is running, if any. */
export const MIGRATION_KEY: Key = encodeKey(["meta", "migration"]);

/** Where a port keeps the last migration that flipped it (its id), written with the flip: a store opened before it reads and writes nothing after it. */
export const MIGRATED_KEY: Key = encodeKey(["meta", "migrated"]);

/** @internal The last migration that flipped a port, as a store reads it when it opens. */
export function migratedOf(port: Pick<StoragePort, "get">): string | undefined {
  const kept = port.get([MIGRATED_KEY])[0];
  return kept === undefined ? undefined : text(kept);
}

/** Where a migration is: being planned, planned and shown as a preview, applying its pages, building what the shape changed, or flipped to the new shape (or abandoned) with its rows being swept away. */
export type MigrationPhase = "planning" | "planned" | "applying" | "indexing" | "flipped" | "abandoned";

/** What of a marker the hold reads. */
interface Held {
  readonly id: string;
  readonly version: number;
  readonly phase: MigrationPhase;
  readonly held?: boolean;
  readonly records: number;
  readonly of?: number;
  readonly applied?: number;
  readonly preview?: { readonly estimate: { readonly primitives: number } };
  /** An undo: the primitives it commits. */
  readonly total?: number;
  readonly beforeShape?: string;
  readonly beforePrint?: string;
}

/** What a flipped migration left: its id and seqs (`MigrationFinished`), and the declarations it changed between, as `declarationPrint` says them. */
export interface Migrated {
  readonly id: string;
  readonly version: number;
  readonly from: number;
  readonly to: number;
  readonly batch: string;
  /** For an undo: the batch it took back. */
  readonly undoes?: string;
  readonly beforePrint?: string;
  readonly afterPrint?: string;
  /** The shape the port was kept under before it: what an undo of it is held to. */
  readonly beforeShape?: string;
}

/**
 * @internal WHAT A DECLARATION NAMES, as a store's records are written by
 * it: each kind, its fields and its relations. Two declarations that name
 * the same read and write the same records, whatever else they say; one
 * that renames a field does not.
 */
export function declarationPrint(schema: { readonly kinds: readonly string[]; tryDefinition(kind: string): unknown }): string {
  type Definition = { readonly fields?: { readonly shape?: Record<string, unknown> }; readonly edges?: Record<string, unknown> };
  return JSON.stringify(
    [...schema.kinds].sort().map((kind) => {
      const definition = schema.tryDefinition(kind) as Definition | undefined;
      return [kind, Object.keys(definition?.fields?.shape ?? {}).sort(), Object.keys(definition?.edges ?? {}).sort()];
    }),
  );
}

/** Whether a seat is told how far a change is: an owner, and nobody in the chain it acts for a visitor, a shared seat, a member on a link or a seat bounded by another's. */
export function toldProgress(seat: Principal | undefined): boolean {
  if (seat === undefined) return false;
  // A chain deeper than `MOST_AGENTS` is told nothing either.
  if (anyInChain(seat, (one) => one.kind === "visitor" || one.shared === true || one.linkVisitor === true || one.boundBy !== undefined)) return false;
  return holdsOwner(seat);
}

/** Whether a phase holds reads, and whether it holds writes. */
function holds(marker: Held): { readonly reads: boolean; readonly writes: boolean } {
  const applying = marker.phase === "applying" || marker.phase === "indexing";
  return { reads: applying, writes: applying || (marker.phase === "planning" && marker.held === true) };
}

/** That a change is running, as `seat` is told it: numbers for an owner alone. */
function notReady(marker: Held, seat: Principal | undefined): PortNotReady {
  const phase = `the change to version ${marker.version}`;
  if (!toldProgress(seat)) return new PortNotReady({ phase, retryAfter: RETRY_MS });
  const applying = marker.phase === "applying" || marker.phase === "indexing";
  const done = applying ? (marker.applied ?? 0) : marker.records;
  const of = applying ? (marker.preview?.estimate.primitives ?? marker.total) : marker.of;
  return new PortNotReady({ phase, done, ...(of !== undefined ? { of } : {}), retryAfter: RETRY_MS });
}

const markerIn = (kept: Bytes | undefined): Held | undefined => (kept === undefined ? undefined : parsed<Held>(kept));

/**
 * @internal Refuses a read (`does: "read"`) while a migration applies, or a
 * write while one holds writes (`PortNotReady`); and either from a store
 * opened before a migration flipped the port (`opened`, the last flip it
 * read when it opened): what it holds in memory is of the app before.
 */
export function holdMigration(port: Pick<StoragePort, "get">, does: "read" | "write", opened: string | undefined, seat?: Principal): void {
  const [kept, migrated] = port.get([MIGRATION_KEY, MIGRATED_KEY]);
  const marker = markerIn(kept);
  if (marker && holds(marker)[does === "read" ? "reads" : "writes"]) throw notReady(marker, seat);
  if ((migrated === undefined ? undefined : text(migrated)) !== opened) throw new RangeError("This app was changed to another declaration since this store was opened. Open the app again under its new declaration; nothing was read or changed.");
}

/** @internal Refuses what writes over a port beside the store (an index built again) while a migration holds writes. */
export function holdMigrationWritesOver(port: Pick<StoragePort, "get">): void {
  const marker = markerIn(port.get([MIGRATION_KEY])[0]);
  if (marker && holds(marker).writes) throw notReady(marker, undefined);
}

/**
 * @internal Refuses a store opened under another declaration than the one
 * a port may be read by while a change to the app runs: from its
 * acknowledgment to its flip, the one it changes from alone (its shape and
 * what it names); after its flip, never the one it changed from.
 */
export function holdOpening(migration: Bytes | undefined, migrated: Bytes | undefined, store: { readonly shape: string; readonly print: string }): void {
  const marker = markerIn(migration);
  if (marker && marker.phase !== "flipped" && marker.phase !== "abandoned" && ((marker.beforeShape !== undefined && marker.beforeShape !== store.shape) || (marker.beforePrint !== undefined && marker.beforePrint !== store.print))) throw new RangeError("This app is changing to another declaration: until the change is done, it opens under the one it is changing from.");
  const last = migrated === undefined ? undefined : parsed<Migrated>(migrated);
  if (last && last.beforePrint !== undefined && last.beforePrint !== last.afterPrint && store.print === last.beforePrint) throw new RangeError("This app was changed to another declaration: open it under its new one.");
}
