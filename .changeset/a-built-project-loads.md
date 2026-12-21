---
"@graview/core": patch
---

A project `graview create` writes loads once it is built. Its production build put Vite's helper for a lazy import in the UI half of the framework, so the headless half imported it from there, the two halves imported each other, and the built page stopped at its first line with "Cannot access … before initialization" (the dev server was never affected). The scaffold's `vite.config.ts` now puts that helper in the `vendor` chunk, which both halves already import. A project made before this can add `if (id.includes("vite/preload-helper")) return "vendor";` as the first line of its `manualChunks`.

Compatibility: the scaffold's `vite.config.ts` gains one line; no package surface changes.
