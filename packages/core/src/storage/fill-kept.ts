import { encodeKey, type Key } from "./key.js";
import type { StoragePort } from "./port.js";
import { parsed } from "./kept.js";
import type { CheckpointPart } from "./from-checkpoint.js";

/**
 * WHAT A PORT SAYS OF A FILL FROM A CHECKPOINT: whether one is under way,
 * and what it kept of the checkpoint it was filled from. Read by every
 * store that opens a port, so it refuses to serve one while it is filled;
 * the fill itself is `@graview/core/storage/fill`'s (`from-checkpoint.ts`).
 */

/** Where a fill under way is kept: the checkpoint it fills from, the stage and how far into it. */
export const FILLING_KEY: Key = encodeKey(["meta", "filling"]);

/** What a port filled from a checkpoint keeps of it: its seq, and what it did not keep. */
export const CHECKPOINT_KEY: Key = encodeKey(["meta", "checkpoint"]);

/** What a port filled from a checkpoint keeps of it. */
export interface KeptCheckpoint {
  readonly seq: number;
  readonly gaps?: readonly CheckpointPart[];
}

export const STAGES = ["removed", "nodes", "links", "bound", "declines", "finish"] as const;
export type Stage = (typeof STAGES)[number];

export interface Filling {
  /** The checkpoint, as `fingerprint` says it. */
  readonly f: string;
  readonly stage: Stage;
  /** How far into the stage. */
  readonly at: number;
}

export function fillingOf(port: Pick<StoragePort, "get">): Filling | undefined {
  const kept = port.get([FILLING_KEY])[0];
  return kept === undefined ? undefined : parsed<Filling>(kept);
}

export function keptCheckpointOf(port: Pick<StoragePort, "get">): KeptCheckpoint | undefined {
  const kept = port.get([CHECKPOINT_KEY])[0];
  return kept === undefined ? undefined : parsed<KeptCheckpoint>(kept);
}
