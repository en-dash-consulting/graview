/**
 * `@graview/core/storage/fill`: A PORT FILLED FROM A CHECKPOINT, a step a
 * call (`fillFromCheckpoint`), and what the checkpoint did not keep
 * (`checkpointGaps`). Apart from `@graview/core/storage`, which refuses to
 * serve a port while it is being filled.
 */
export { checkpointGaps, fillFromCheckpoint } from "./port-fill.js";
export type { CheckpointFillAsk, CheckpointFilled, CheckpointPart } from "./from-checkpoint.js";
