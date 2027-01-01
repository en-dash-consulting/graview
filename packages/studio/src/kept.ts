/**
 * `@graview/studio/kept` — WHAT THE STUDIO KEEPS BUT WILL NOT CHANGE (FR-62),
 * for a host that warns ahead of a change without drawing the studio: the
 * rule alone. `@graview/studio` says the same names, and reaches the
 * studio's interface, its faces and their lazily fetched parts with them; a
 * server bundle that imports `keptBy` from here parses none of that, and
 * carries no wrapper for what those parts fetch.
 */
export { keptBy, uneditable } from "./uneditable.js";
export type { KeptProperty } from "./uneditable.js";
