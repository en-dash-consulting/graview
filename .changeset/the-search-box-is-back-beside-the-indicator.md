---
"@graview/primitives": patch
"@graview/pages": patch
---

The app bar draws its search again, just left of the person's indicator, on every face. Where the bar has room it is a box 30px tall that says its shortcut; on a narrower bar (under 900px) it is a magnifier a tool's size, pressed across 44 by 44, that opens the box over the bar's row. It stands with the indicator and never among the app's pages: at the end of a full bar, outside a pill together with the indicator, and on its own beside a side nav. It keeps one width, so nothing beside it moves as it is used. Typing finds what Find finds, and on the pages face goes to the search page as before. Escape empties the box, in every browser, and a second Escape gives the keyboard back to where it came from. Search in the one menu stays, and puts the keyboard in the same box.

Compatibility: the bar's row ends in one group, `.graview-bar-end` (`data-testid="app-bar-end"`), holding the search and the one menu's control; on a pill nav that group stands outside the pill, where the control alone stood. The magnifier is `data-testid="app-find-open"` again. A first look's hint for Find points at the box, or at the magnifier on a narrow bar. `BAR_FIND_FOLDS` is exported from `@graview/primitives`. A host that styled `.graview-bar-menu-at` as the pill's end reads `.graview-bar-end`; nothing a host passes changes.
