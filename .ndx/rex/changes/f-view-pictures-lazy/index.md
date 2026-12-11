---
id: "a2476453-10fa-468c-b231-a904b4db18de"
type: "change"
title: "A worker view's pictures load as they come into sight, and a frame view says the pictures it left out"
slug: "f-view-pictures-lazy"
intent: "From HQ feature:f-view-pictures-lazy, left from f-view-pictures-under-budget (#867), which shipped the over-budget finding but not lazy loading (ask 2 of request:picture-budget-per-view). Load a worker view's pictures as they come into sight so the budget counts the pictures in sight and those that leave sight are let go, as designed in .ndx/rex/changes/f-view-pictures-under-budget/index.md; have a frame view's pictures host pass onLeft so a frame over its budget is flagged; test that --audit --browser carries audit.pictures."
acceptanceCriteria:
  - "A worker view is handed a token src for each chosen picture at once, naming no path and fetching nothing; the page fetches a picture once an element drawn with it is within a screen of sight, draws it on that element in place, and lets it go (address revoked, bytes off the count) once none is (unit test)"
  - "The budget counts the pictures in sight: one in sight past it waits, said by pictures-over-budget, and is fetched once room is made (unit test)"
  - "A token draws only a picture its view was handed: another token, or one let go, draws a blank and fetches nothing (unit test)"
  - "data-worker-view-drawn waits for the pictures in sight, and not for an observer's answer given before the view was laid out (unit test, harness)"
  - "A headless run reckons the budget for a desk screen and the one below it, so a long list is not over its budget and a first screen that is, is (unit test)"
  - "A frame view over its budget says each picture it left out to onProblem by pictures-over-budget (unit test, harness)"
  - "graview view check --audit --browser carries the run's finding as audit.pictures (unit test)"
  - "A harness scrolls a view of 96 portraits handed full size and every one draws, never more at once than the budget takes, none said to wait (guest-sandbox pictures)"
priority: "medium"
tags:
  - "guest"
  - "skills"
  - "hq:feature:f-view-pictures-lazy"
source: "Graview HQ feature:f-view-pictures-lazy"
---

## Built

- `createGuestPictures(…, { lazy: { within, settled } })` (guest
  `host/pictures.ts`), for a worker view only. `hand()` gives each chosen
  picture that passes the fetch cap and `most` a token,
  `blob:<page origin>/graview-picture-<n>` (and `-thumb`), stable while its
  record is handed. `drawn(token)` answers the picture's address once it is
  fetched, and before that a blank SVG of the picture's own size; any
  other token of that shape answers the one-pixel stand-in.
- The renderer's hook: `OpenRendererOptions.onPicture(element, name,
  value)` (open-render, passed through open-draw) is called for each image
  attribute drawn or taken away; the view host hands it to `pictures.seen`,
  and calls `pictures.refresh()` after each batch.
- Sight: one `IntersectionObserver` with `rootMargin: "100% 0px"` on what
  scrolls the view (the nearest scrolling ancestor of its region, crossing
  out of the shadow), made once the region is on the page and made again
  when a `ResizeObserver` on the region finds the scroller changed. An
  answer given before the root was laid out (no root bounds) is no answer;
  sight not known in `SIGHT_WAIT_MS` is taken as out of it.
- The budget is reckoned at fetch time over the pictures pending or drawn,
  in the order the records are handed; a picture waits while that is over,
  and is said once with `pictures-over-budget` only when the pictures in
  sight alone are over (a fast scroll's fetches still on their way say
  nothing). A picture whose elements all leave sight is let go after the
  batch that moved it (never while an element drawn with it awaits its
  first answer), its elements drawn blank again, and kept made, up to the
  budget's worth, the longest gone revoked first; on its return it is
  drawn from what was kept, or fetched again once that is gone.
- The code lives in `host/pictures-in-sight.ts`, a chunk the view host
  fetches beside `pictures.ts` (`lazy.inSight`), so a frame's host and a
  headless run carry none of it.
- `waiting()` is true while an element is not yet known in sight or not,
  or a picture in sight is being fetched, so `data-worker-view-drawn` means
  what is in sight is drawn.
- Headless: `standInPictures(…, { inSight: true })` reckons the pictures
  whose drawn area (at `thumb` or `width`, at their aspect) fills
  `IN_SIGHT_AREA`, a 1,280 by 800 screen and the one below it; those past
  the budget there are handed a `src` and named in the finding, which says
  "on its first screen" (`PicturesPastBudget.screen`).
- Frame: `mountGuestView` passes `onProblem` as the pictures host's
  `onLeft`.
- Skill: `graview-view-drawing`'s bullet says the budget is in sight;
  `examples/pictures-budget.md` explains loading as they come into sight
  and the headless reckoning.
