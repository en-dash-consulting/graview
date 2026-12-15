/**
 * WHAT THE ROOM AT THE PAGE'S FOOT IS MEASURED AGAINST: the lowest part of
 * the page a person reads or presses, in the column the control stands in,
 * where it would be at the scroll's end (`FootRoom`, `one-place.tsx`).
 *
 * It read every element of the page, its box and its style, on every
 * change to the page (Graview HQ feature:f-status-board-quick-on-a-phone):
 * on HQ's stage board, two thousand cards ninety-seven thousand pixels
 * tall, three to four hundred milliseconds on a phone, again with every
 * card a scroll drew. Only what ends in the last screen of the scroll can
 * be under the control there, so the walk passes over every box that ends
 * above it (`from`) without looking inside: a block's parts end where it
 * does. A box with no height (a wrapper drawn as its children) is looked
 * inside, since it says nothing of where they end.
 */

/** What on a page a person reads or presses: a part that would be covered if the control stood over it. */
export const CONTENT = "a[href], button, input, select, textarea, img, svg, video, canvas, [role=button], [role=link]";

export interface FootRoomAsked {
  /** Where, in the window's coordinates as the page stands now, the last screen of the scroll begins: what ends above it is passed over. */
  readonly from: number;
  /** The control's parts, side by side: a part counts only in their column, and a little air either side. */
  readonly columns: readonly { readonly left: number; readonly right: number }[];
  /** What the page is measured from: the box's top in the window, and how far it is scrolled. */
  readonly top0: number;
  readonly scrollY: number;
}

/** The lowest part, measured from the page's own top, that would stand in the control's column at the scroll's end; `-Infinity` when none does. */
export function lowestSaidPart(plane: HTMLElement, spacer: HTMLElement, { from, columns, top0, scrollY }: FootRoomAsked): number {
  let lowest = -Infinity;
  const look = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    // Ends above the last screen: nothing it holds can be under the control.
    if (r.height > 0 && r.bottom < from) return;
    // A leaf with words, or a control or a picture: what a person reads or presses.
    const said = el.matches(CONTENT) || (el.childElementCount === 0 && (el.textContent ?? "").trim().length > 0);
    if (said && r.width > 0 && r.height > 0 && r.bottom >= from && columns.some((part) => r.right > part.left - 8 && r.left < part.right + 8)) {
      // Fixed to the window (a notice, a dialog): it does not scroll to the page's end.
      if (!(el.offsetParent === null && getComputedStyle(el).position === "fixed")) {
        // Inside a box that scrolls or clips: where that box shows it, not where its content runs on below.
        let seen = r.bottom;
        for (let at = el.parentElement; at && at !== plane; at = at.parentElement) {
          const style = getComputedStyle(at);
          if (style.position === "fixed") {
            seen = -Infinity;
            break;
          }
          if (style.overflowY !== "visible") seen = Math.min(seen, at.getBoundingClientRect().bottom);
        }
        if (seen !== -Infinity) lowest = Math.max(lowest, seen - top0 + scrollY);
      }
    }
    for (const child of el.children) if (child instanceof HTMLElement && child !== spacer) look(child);
  };
  for (const child of plane.children) if (child instanceof HTMLElement && child !== spacer) look(child);
  return lowest;
}
