import { useSyncExternalStore } from "react";

/*
 * WHILE A PERSON IS ASKED (`@graview/guest`'s dialog, which marks the page's
 * root element so while it stands): what the host draws over everything
 * else — its notices — waits, so nothing of the page's own stands over part
 * of what the person is asked. A mark on the page, not an import: a page
 * that asks nothing carries none of the dialog.
 */
export const ASKING = "data-graview-asking";

/** Whether the page asks the person something now. */
export const askedNow = (): boolean => typeof document !== "undefined" && document.documentElement.hasAttribute(ASKING);

function heard(changed: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver !== "function") return () => {};
  const watching = new MutationObserver(changed);
  watching.observe(document.documentElement, { attributes: true, attributeFilter: [ASKING] });
  return () => watching.disconnect();
}

/** Whether the page asks the person something now, drawn again as that changes. */
export const useAsked = (): boolean => useSyncExternalStore(heard, askedNow, () => false);
