---
"@graview/core": patch
"@graview/primitives": patch
"@graview/pages": patch
"@graview/embed": patch
---

"Chat with support" is the last row of the one menu, at the foot of the host's part below its items and buttons, never among the app's rows; where the host hands no part of its own, the row draws that part alone. The host says it otherwise with `support.label`, and puts it among the app's items with `support.at: "app"` (`supportItemAt`). `AppBar` and `OneMenu` take the face's own rows for the host's part as `hostItems`, drawn after the host's buttons. The panel and the notices still say the host's `title` ("Chat with Graview", "Graview replied").

Compatibility: the support row's default label is "Chat with support", no longer "Chat with <title>" (`supportItemLabel`), and it moves from the app's part of the one menu to the last row of the host's part; a host that wants the old place sets `support.at: "app"`, and the old words `support.label`. `SupportDeclaration` gains `at`, `@graview/core` exports `supportItemAt`, and `AppBar` takes `hostItems`.
