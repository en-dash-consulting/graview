import { encodeKey, type Key } from "./key.js";
import type { StoragePort } from "./port.js";
import { parsed } from "./kept.js";

/**
 * WHERE A PORT'S LOG BEGINS: read by every store that opens a port, for its
 * horizon and an undo's reach; the trim that moves it is
 * `@graview/core/storage/trim`'s (`log-horizon.ts`).
 */

/** Where the log begins once trimmed: its seq, and the time and gesture of the op just before it, as a checkpoint says when it was made. */
export interface LogStart {
  readonly seq: number;
  readonly at?: string;
  readonly batch?: string;
}

/** Where the log begins, kept with the first trim. */
export const LOG_START_KEY: Key = encodeKey(["meta", "log-start"]);

/** Where the port's log begins: seq 0 where it was never trimmed. */
export function logStartOf(port: Pick<StoragePort, "get">): LogStart {
  const kept = port.get([LOG_START_KEY])[0];
  return kept === undefined ? { seq: 0 } : parsed<LogStart>(kept);
}
