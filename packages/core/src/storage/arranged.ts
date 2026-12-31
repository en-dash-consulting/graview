/**
 * `@graview/core/storage/arranged`: A KIND'S LIST IN THE ORDER AND GROUPS
 * ITS APP DECLARES, THROUGH THE PORT (`arrangedLists`). Handed to
 * `openPortStore` in `parts`; a store opened without it refuses a page
 * asked in its declared arrangement (`PortPartNotLoaded`), so a host that
 * serves no arranged list loads none of it (docs/storage-port.md).
 */
export { arrangedLists } from "./port-arranged.js";
export type { ArrangedListsPart } from "./port-store.js";
