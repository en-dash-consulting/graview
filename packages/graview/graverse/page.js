/*
 * THE GRAVERSE PAGE, AS THE HUB SERVES IT (FR-245): the shell, mounted on
 * the page; it fetches `space.js` (and `three` with it) only where WebGL is
 * there. Bundled by scripts/build-graverse-page.mjs into dist/graverse/.
 */
import { mountGraverse } from "@graview/graverse";

const graverse = mountGraverse(document.getElementById("graverse"));
window.__graverseReady = graverse.ready.then(
  () => true,
  (error) => {
    window.__graverseFailed = String(error?.message ?? error);
    return false;
  },
);
