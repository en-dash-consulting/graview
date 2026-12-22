/*
 * THE FACE THE PREVIEW PAGE ASKS THE EMBED FOR, read off the address it
 * opens at (HQ feature:f-preview-draws-the-one-face).
 *
 * Pages and the Scene as one face (FR-239), as every embed draws an app
 * unless told otherwise: the first app a stranger meets through
 * `graview preview` is the face Graview Cloud and `mount` draw.
 * `?graview-one-face=0` asks for the routed face instead, as
 * `sceneUnderPages: false` does. Under the one face,
 * `?graview-one-face-panel=0.6` is the share of a desk's window its panel
 * opens at (`panel`), and `?graview-host-top=48` the room a host keeps
 * above the bar for a strip of its own (`hostTop`).
 */

/** The address's words this reads, taken off the address once read so no list reads them as a narrowing of its own. */
export const FACE_PARAMS = ["graview-one-face", "graview-one-face-panel", "graview-host-top"];

/**
 * @param {URLSearchParams} params
 * @returns {{ sceneUnderPages: boolean, panel?: number, hostTop?: number }}
 */
export function faceAsked(params) {
  if (params.get("graview-one-face") === "0") return { sceneUnderPages: false };
  const panel = Number(params.get("graview-one-face-panel") || NaN);
  const hostTop = Number(params.get("graview-host-top") || NaN);
  return { sceneUnderPages: true, ...(Number.isFinite(panel) ? { panel } : {}), ...(Number.isFinite(hostTop) ? { hostTop } : {}) };
}
