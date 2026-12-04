import type { EmbedParts } from "./embed.js";

/**
 * THE FACES, EACH A CHUNK OF ITS OWN (FR-57): the scene and the Graview,
 * the routed pages, a lone picture. Lent to the frame by both entries
 * (`@graview/embed` and `@graview/embed/offline`); the studio and the AI
 * are lent only by the first.
 */
export const FACES: Omit<EmbedParts, "studio"> = {
  scene: () => import("./scene-face.js"),
  pages: () => import("./pages-content.js"),
  picture: () => import("./picture-face.js"),
};
