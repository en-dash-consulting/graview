---
"@graview/pages": patch
"@graview/core": patch
"@graview/tools": patch
"@graview/react": patch
"@graview/guest": patch
---

A home view draws on an app with no records, and `describe_place` names the view that draws the home. A view the host keeps of the home, or one the app's code registers, was drawn only once there was a record: a view applied to an empty app was answered as applied, while the home still showed "Nothing here yet." and `describe_place` answered `drawnBy: "derived"`, and with records it answered `"blocks"` and listed the declaration's home. Now such a view is the home with records or without, saying its own empty state, and a host that hands `describePlace` its views is answered `drawnBy: "view:<name>"` with the view's part, ahead of the home's blocks, for the last home view the seat is drawn. A home written as blocks still opens on the way in while the app is empty, and so does one whose host's view fails there. What a change touches (`placesTouched`) names the same last home view. The "Original" link under a host's home view is drawn only for a seat that may change the app. `@graview/tools/derive` exports `mayChangeDeclaration` too, and `@graview/react` exports `HomeWaits`, whether the home still waits for a record.

Compatibility: a host that hands `describePlace` a view attached to the home now reads `drawnBy: "view:<name>"` for the home where it read `"derived"` or `"blocks"`, and a `{ t: "view" }` part in place of the home's blocks or its derived lines. A page whose host keeps a home view draws it on an empty app where it drew the derived home. A seat that may not change the app is no longer drawn the "Original" link under a home view.
