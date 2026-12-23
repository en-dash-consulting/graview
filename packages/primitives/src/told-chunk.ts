import { retryingImport } from "@graview/core/retry";
import { lazyModule } from "@graview/react/provider";

/**
 * THE TELLING'S CHUNK, ONE HANDLE FOR EVERY DOOR (Graview HQ
 * feature:f-quick-ask-shares-the-menus-told-chunk). The menu's suggestions,
 * the quick ask's card, "Make this better" and the Studio's panel all fetch
 * `told-ui` through this one handle, so once any door has it every door
 * holds it at once (`toldChunk.current`), without waiting on a fetch of its
 * own. A suggestion is pressed only after the menu fetched the chunk to
 * offer it: with a handle of its own, the quick ask lost its short wait on a
 * slow page and asked with no examples.
 */
export const toldChunk = /* @__PURE__ */ lazyModule(retryingImport(() => import("./told-ui.js")));
