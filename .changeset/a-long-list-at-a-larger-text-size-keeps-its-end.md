---
"@graview/primitives": patch
---

A long list stands as tall as its rows when the text size or its width changes, so scrolled to its end its last row is on the screen. A long list draws each block of rows away from the window as one empty item as tall as its rows were measured, and the rows are set in rem: a person who doubled the text size doubled every row, while the empty items kept the height measured before until the next scroll, which grew the list under the window — the gauntlet's Talks, scrolled to its end at a 32px root, had its last row 226,000 pixels below the screen. The list now watches its own size, and when its rows are measured at another text size or width it forgets what it measured before and draws every empty item again, before the next paint.

Compatibility: unchanged; no surface moves, and a long list draws as before at the text size it was measured at.
