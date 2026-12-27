/*
 * OPS A LOG HOLDS BEHIND ITS HORIZON (Graview HQ
 * feature:f-port-votes-and-suggestions): a store an act on the storage port
 * runs on is handed, before its own ops, the ops a suggestion's reading
 * needs, read by key. They are not the log's tail from its horizon, so a
 * reader that works out where the log begins from how many ops it holds
 * leaves them out.
 */
export const HELD_BEHIND = Symbol.for("@graview/core:held-behind");

/** How many of a log's ops are held before its horizon: none, for every log but an act's on the port. */
export const heldBehindOf = (log: object): number => (log as { readonly [HELD_BEHIND]?: number })[HELD_BEHIND] ?? 0;
