---
id: "1fbf7302-1269-4eed-a8c3-1c51c57514f9"
type: "change"
title: "A long list scrolled to its end in Safari stays at its end, so its last row comes clear of the foot"
slug: "f-long-list-keeps-its-end-in-safari"
intent: "Nightly with engines on main failed pages in WebKit alone, on theLastRowScrollsClearOfTheFoot: a long list scrolled to its end jumped back up by the blocks of rows it let go of, because WebKit laid out the step that swapped them for empty places as a shorter page and held the scroll to it. A step from the scroll is now drawn at once under a min-height that holds the list at the height it stood, then let go (packages/primitives/src/near-rows.tsx)."
acceptanceCriteria:
  - "A long status board holds its height while a step takes cards out, so WebKit keeps the scroll at the end (unit test, fails without the fix)"
  - "verify-pages' theLastRowScrollsClearOfTheFoot holds in WebKit for the gauntlet's long lists at 1440 and 390 (harness pages)"
priority: "high"
tags:
  - "primitives"
  - "pages"
  - "webkit"
source: "Nightly with engines on main"
---
