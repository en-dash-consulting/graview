import { holdsOwner } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import { parsed, SHAPE_KEY, text } from "./kept.js";
import { encodeKey, type Bytes, type Key } from "./key.js";
import { PortNotReady } from "./not-ready.js";
import type { StoragePort } from "./port.js";
import { STEP_WALL_MS } from "./format-steps.js";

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
  if (!toldProgress(seat)) return new PortNotReady({ phase, retryAfter: STEP_WALL_MS });
  const applying = marker.phase === "applying" || marker.phase === "indexing";
  const done = applying ? (marker.applied ?? 0) : marker.records;
  const of = applying ? marker.preview?.estimate.primitives : marker.of;
  return new PortNotReady({ phase, done, ...(of !== undefined ? { of } : {}), retryAfter: STEP_WALL_MS });
}

const markerIn = (kept: Bytes | undefined): Held | undefined => (kept === undefined ? undefined : parsed<Held>(kept));

/** @internal Refuses a read while a migration applies (`PortNotReady`); nothing otherwise. */
export function holdMigrationReads(port: Pick<StoragePort, "get">, seat?: Principal): void {
  const marker = markerIn(port.get([MIGRATION_KEY])[0]);
  if (marker && holds(marker).reads) throw notReady(marker, seat);
}

/**
 * @internal Refuses a write while a migration holds writes (`PortNotReady`),
 * and a write from a store opened under another declaration than the one
 * the port is kept under now (`said`): a store opened before a migration's
 * flip writes nothing after it.
 */
export function holdMigrationWrites(port: Pick<StoragePort, "get">, said: string, seat?: Principal): void {
  const [kept, shape] = port.get([MIGRATION_KEY, SHAPE_KEY]);
  const marker = markerIn(kept);
  if (marker && holds(marker).writes) throw notReady(marker, seat);
  if (shape !== undefined && text(shape) !== said) throw new RangeError("This app's declaration changed since this store was opened: what it keeps is now kept under the new one. Open the app again under its new declaration; nothing was changed.");
}

/** @internal The shape a port opens under while a migration runs, before its flip: the one it is changing from. Undefined where none runs, or where it has flipped. */
export function shapeHeldBy(kept: Bytes | undefined): string | undefined {
  const marker = markerIn(kept);
  return marker && marker.phase !== "flipped" && marker.phase !== "abandoned" ? marker.beforeShape : undefined;
}
