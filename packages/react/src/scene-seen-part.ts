import { cameraLimit } from "@graview/layout";

/*
 * THE PART OF THE SCENE A READER SEES, WHERE A HOST SAYS WHICH (`seenPart`).
 * The one face's page stands over the right of the window at Nearby (the
 * sheet over the foot of a phone's) without taking room from the Scene.
 * Every reckoning that asks where the reader looks reads this part, never
 * the whole window: how far a hand may pan (Graview HQ
 * feature:f-nearby-pans-past-the-flyout), how far the ground says the camera
 * reaches (`data-graview-reach`, which the UI audit and the navigation
 * harness read), and where a zoom with no pointer is about (Graview HQ
 * feature:f-nearby-names-every-district-in-view).
 */

export interface Part {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
type Laid = Parameters<typeof cameraLimit>[0];

/** The part the host says, in the window's terms, moved into the scene's own box's; null where it says none or an empty one. */
export function seenInBox(part: Part | null | undefined, box: { readonly left: number; readonly top: number } | null | undefined): Part | null {
  if (!part || !box || part.width <= 0 || part.height <= 0) return null;
  return { x: part.x - box.left, y: part.y - box.top, width: part.width, height: part.height };
}

/** How far the camera may go: every edge of the city into the part that is seen, or as the layout says where no part is. */
export function reachInto(result: Laid, seen: Part | null): { readonly x: number; readonly y: number } {
  return seen ? cameraLimit({ ...result, visible: seen }) : cameraLimit(result);
}

/** Where a zoom is about, in the box's terms: the pointer where there is one, else the middle of what is seen. */
export function zoomPoint(pointer: { readonly x: number; readonly y: number } | null, seen: Part | null, laidMiddle: { readonly x: number; readonly y: number }): { readonly x: number; readonly y: number } {
  if (pointer) return pointer;
  return seen ? { x: seen.x + seen.width / 2, y: seen.y + seen.height / 2 } : laidMiddle;
}
