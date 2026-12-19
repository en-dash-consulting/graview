---
"@graview/core": patch
"@graview/guest": patch
"@graview/skills": patch
"graview": patch
---

Security and reliability fixes: a view's writes are held more closely.

In an app where some records are read only by some members, a view changes a record by a person's press or by their confirmation. What a view's author does:

- **A script view** binds each act to a button (`data-act`). `graview.act` from its own code applies only where every member sees every record, no kind links another app's records or is kept by the host, and the view reads no conversation.
- **A frame view** calls `guest.act` as before. Where not every member sees every record, the host shows the person the act and every value it would write in its own dialog, and the act applies once they confirm it. A no answers `declined`, and every view on the page waits before it may ask again; after three noes a view asks again once the person presses in it. Ask from a button the person presses, once, and read the answer.
- **A slider, a number or a date** in a press's form runs over the range the act's argument declares. Say `min`, `max` and `step` on the field in the declaration, and draw the view over the same. With one end declared, a slider runs on from it. Where some records are read only by some members, a press that carries a slider shows the person the act and its number first, and applies once they confirm it. A slider saved as it moves (`data-save`) is confirmed too, so its last move is not saved where the person leaves the page before they answer.
- **A view that presents** lists its slides' names in its manifest (`slides: ["intro", "close"]`). A slide is followed by a listed name or by a record's id, and any other by its number. Where a deck stands is said as the person steps it from the keys or the buttons the host draws.
- **What a view keeps** (`graview.mine`) is kept per viewer and never reaches another person. A view that names acts, in an app where every member sees every record, keeps its values and its place there apart from those it keeps anywhere else, and begins with its defaults on this version. A place does not begin with `~`, the host's mark.
- **While a person is asked** about a change, the page stays where it is: a view's `navigate`, `present` and full screen are for after they answer.

A host's page says `frame-src` with the one origin its frame views are served from, and the video players' it allows.

`graview check` says which views need a press (`view-acts-from-code`) and which the person confirms (`frame-acts-confirmed`), for the views a pictures module registers as well as a host's; `graview view check` says them too, with a field drawn over another range and a slide its manifest does not list. Both read a script's code alone, not its comments or its words, and know a frame's guest by the names it is commonly given, for a view of any size; `graview check` counts a view that reads a conversation. A password shown and hidden again keeps what was typed. A hosted page loads 6.0 KB more up front, with this, Chat on the bar and the bar a host's own pages wear.

Compatibility: **a script view in an app with a kind that links another app's records, or a kind its host keeps, or one that reads a conversation, needs a press (`data-act`) for each of its acts: `graview.act` from its code answers `press-only` there.** Where not every member sees every record, `guest.act` from a frame view or a kit worker view waits for the person's answer and may be answered `declined`, a refusal code new in this version; a host calling `createGuestHost` itself passes `confirm`, or such an act answers `press-only`. In those same apps a slider, a number and a date are drawn over the argument's declared range, and a slide its view's manifest does not list is followed by its number. **A view with `acts`, `accepts` or `present`, where every member sees every record, keeps `graview.mine` under `<name>:apart`**, per viewer like any other value, so its kept values begin afresh; a host's `viewerState` takes names of up to 69 characters, with a colon; where some records are read only by some members, the address word `view.here` begins with `~`, which the host takes off before the view reads it. Everything else works as it did where every member sees every record. The stored formats, the declaration, ops and tool schemas are unchanged; `view-acts-from-code` is now also a finding of `graview check`, and `frame-acts-confirmed` is a new warning.
