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
  readonly beforeShape?: string;
}

/** Whether a seat is told how far a change is: an owner, and nobody in the chain it acts for a visitor, a shared seat, a member on a link or a seat bounded by another's. */
export function toldProgress(seat: Principal | undefined): boolean {
  if (seat === undefined) return false;
  for (let one: Principal | undefined = seat; one; one = one.onBehalfOf) if (one.kind === "visitor" || one.shared === true || one.linkVisitor === true || one.boundBy !== undefined) return false;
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
  const of = applying ? marker.preview?.estimate.primitives : marker.of;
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

/** @internal The shape a port opens under while a migration runs, before its flip: the one it is changing from. Undefined where none runs, or where it has flipped. */
export function shapeHeldBy(kept: Bytes | undefined): string | undefined {
  const marker = markerIn(kept);
  return marker && marker.phase !== "flipped" && marker.phase !== "abandoned" ? marker.beforeShape : undefined;
}
