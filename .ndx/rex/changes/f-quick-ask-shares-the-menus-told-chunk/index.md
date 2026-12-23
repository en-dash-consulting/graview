---
id: "ac182499-2323-47d8-81d8-854c9474343f"
type: "change"
title: "The quick ask holds the telling's chunk the menu fetched, so a suggestion's first ask gives the model its examples"
slug: "f-quick-ask-shares-the-menus-told-chunk"
intent: "From HQ feature:f-quick-ask-shares-the-menus-told-chunk. The quick ask races the telling's chunk (told-ui) against 50 ms on purpose, so a cold ask never waits for it. A suggestion is pressed only after the menu fetched that chunk, but the quick ask kept a handle of its own on it, so on a slow page it still lost the race and the words reached the model with no examples while the telling named one. One handle for every door; the race stays for a truly cold card."
acceptanceCriteria:
  - "Once the menu has fetched the telling's chunk, the quick ask's first ask from a suggestion gives the model its examples, even when a fetch of the chunk takes longer than the card's 50 ms wait (packages/primitives/tests/unit/a-suggestion-asked-after-the-menu-read-the-tellings-gives-the-model-its-examples.test.tsx, failing before the change)"
  - "The menu, the quick ask, \"Make this better\" and the Studio's panel fetch told-ui through one handle (told-chunk.ts), and a hosted page loads nothing more up front (node scripts/budget-delta.mjs)"
  - "told's aSimilarTellingThatWorkedIsSuggestedAndStillPreviewed holds under GRAVIEW_SLOW=4 without opening the quick ask first to warm a handle, keeping its chunkHere and keptBefore checks (harness told)"
priority: "medium"
tags:
  - "ai"
  - "hq:feature:f-quick-ask-shares-the-menus-told-chunk"
source: "Graview HQ feature:f-quick-ask-shares-the-menus-told-chunk"
---

# The plan

1. **A failing test first.** The menu reads the tellings ahead
   (`toldAhead`), then a suggestion opens the quick ask on its words, with
   every loader of told-ui slowed to 300 ms: the model's ask had no examples.
2. **One handle.** `told-chunk.ts` holds `lazyModule(retryingImport(() =>
   import("./told-ui.js")))`; `quick-ask.tsx`, `section-better.tsx` and
   `told-panel-door.tsx` import it, and `menu-told-door.ts` fetches it with
   the chunk (`import("./told-chunk.js")`), so the retry is no part of a
   page's first load. The card's deliberate 50 ms race stays for a cold card.
3. **told.** The quick ask is no longer opened and put away before the
   menu is typed in; `chunkHere` hears the menu's own fetch of the chunk and
   `keptBefore` still counts the one telling seeded.
