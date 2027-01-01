/**
 * `@graview/core/storage/unique-within`: A VALUE HELD UNIQUE WITHIN A
 * SEAT'S SIGHT OR WITHIN A RELATION, JUDGED THROUGH THE PORT
 * (`uniqueWithin`). Handed to `openPortStore` in `parts`; a store opened
 * without it refuses an act such a field judges (`PortPartNotLoaded`), so
 * a host whose apps declare none loads none of it (docs/storage-port.md).
 */
export { uniqueWithin } from "./port-unique-within.js";
export type { UniqueWithinPart } from "./port-store.js";
