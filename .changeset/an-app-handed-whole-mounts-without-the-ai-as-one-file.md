---
"@graview/embed": patch
"@graview/primitives": patch
"@graview/pages": patch
"@graview/skills": patch
---

A host that hands the embed a compiled app and no model can mount it from `@graview/embed/offline`, and a one-file build of it carries no compiler and no AI. Built without splitting, every door the embed has is in the file, so `@graview/embed` with `appFrom` came to 3.6 MB minified (1.2 MB gzipped) before React, and an app shipped as one HTML file paid for the studio, the document compiler and checker, the quick ask, the seat, the inline AI and its drafting, and the agent's tool surface. The offline entry takes what `mount` takes less `ai` and `studio`, draws every face a reader sees (the scene and the Graview, the routed pages, a picture, worker and frame views, the lists), and built the same way is 2.25 MB (765 KB gzipped). The AI's doors now fetch what the page lends them (`lendAiChunks`, `EVERY_AI_CHUNK` on `@graview/primitives`, `/frame` and `/pages`), and `mount`, `<Embed>`, `@graview/embed/pages`, `PagesApp` and the Shell lend it, so nothing changes for them; `PagesAppWithoutAi` on `@graview/pages` is the routed face lending none. A budget holds the one-file build to its size and to carrying none of those modules. The lending is 0.9 KB more up front on a hosted page, and on one handed a compiled app.

Compatibility: additive. `@graview/embed/offline` (`mount`, `Embed`, `preload`, `OfflineEmbedOptions`, `OfflineEmbedProps`), `PagesAppWithoutAi` on `@graview/pages`, and `lendAiChunks`, `aiChunksLent`, `EVERY_AI_CHUNK` and the `AiChunks` type on `@graview/primitives` are new. A page that draws an AI door itself, outside the Shell, `PagesApp` and the embed, calls `lendAiChunks(EVERY_AI_CHUNK)` once; without it that door's part waits five seconds for a lending and is then refused as a part that did not arrive, so a product that draws `QuickAskDoor`, `DraftDoor`, `InlineAiSections` or the section door in a scene of its own lends them.
