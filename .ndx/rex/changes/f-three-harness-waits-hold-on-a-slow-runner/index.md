---
id: "ff5c8523-8387-46e7-b7b3-bd4a3d12c89d"
type: "change"
title: "Three harness checks hold on a loaded runner: the watch reads a fixed bar's edge, video-embeds reads the boxes once settled, told has the telling's chunk at hand"
slug: "f-three-harness-waits-hold-on-a-slow-runner"
intent: "From HQ feature:f-three-harness-waits-hold-on-a-slow-runner. A Nightly triage found three checks that fail on a loaded runner with no regression under them: rooms' watch said control-covered for \"Sort and filter why this is here\" under the one face's bar at 1440 wide, because Chromium resolves the fixed bar's bottom to 852px and the watch then judged which way to scroll by middles; video-embeds in WebKit read the boxes before the page settled, so a shift above the whole view was counted as the press moving it; told's suggested telling reached the model as no example, because the card races the telling's chunk against 50 ms on purpose and a cold card lost."
acceptanceCriteria:
  - "The watch reads which edge a fixed or sticky bar is stuck to from its two insets where both read as lengths (resolved against the bar's own containing block, so a face in an embed's box is judged against the box), and still says a control covered that cannot be scrolled out from under a bar (tests/the-watch-judges-a-cover-a-page-can-scroll-out-from.test.ts)"
  - "video-embeds holds the press against the boxes read once the page has settled and stood still across two frames, and still fails on a real move (harness video-embeds)"
  - "told presses the suggestion with the telling's chunk at hand, and aSimilarTellingThatWorkedIsSuggestedAndStillPreviewed holds under GRAVIEW_SLOW=4 (harness told)"
priority: "medium"
tags:
  - "harness"
  - "hq:feature:f-three-harness-waits-hold-on-a-slow-runner"
source: "Graview HQ feature:f-three-harness-waits-hold-on-a-slow-runner"
---

# The plan

1. **The watch's cover.** `pinnedEdge` and `scrollsOutFrom` leave
   `watchInPage` for module scope (put into the page beside it, as
   `namesOf` is) so a unit test holds the judgment: a fixed bar whose two
   insets both read as lengths is stuck to the edge whose inset is
   the smaller.
2. **video-embeds.** `ready` is read after `settled` and two readings two
   frames apart that agree, not when the play buttons first appear.
3. **told.** The quick ask is opened once and put away before the menu is
   typed in, waiting on the telling's chunk's request to finish and the
   page to settle, so the card's own load of it is done; the card's
   deliberate race stays. A telling's `examples` naming the suggestion it
   was taken from is as `@graview/core/told` documents it, not a misstatement.
