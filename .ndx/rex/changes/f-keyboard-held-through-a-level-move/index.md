---
id: "c42c21b8-7c98-4c68-853b-d2d107605e4c"
type: "change"
title: "The keyboard is held on the level control through a move to the Map, never left on the page's body"
slug: "f-keyboard-held-through-a-level-move"
intent: "On the one face, a move to the Map makes the page inert as it starts and keeps the boards out of reach until it ends, so the keyboard on a field of the page (a comment's composer in the rooms harness, Nightlies 50594015890 and 51212546812), a link or a board fell to the document's body until the end of the move put it on a board: 0.5 to 1.5 s on a slow device. As the move starts, the keyboard waits on the level control's stop for the level the move goes to, then lands on the board as before; a press that starts the move shows no focus ring there."
acceptanceCriteria:
  - "Through a move to the Map started by a press on the level control or by the Map's key, document.activeElement is never the body nor inside what the move made inert (unit test the-keyboard-is-held-through-a-level-move, which fails on main)"
  - "Sampled every frame in Chromium, WebKit and Firefox, at a desk's and a phone's width, and under GRAVIEW_SLOW=4, the keyboard is never on the page's body through the move and ends on a board (harness focus-clear, throughAMoveToTheMapByAPressOrAKeyTheKeyboardIsNeverOnThePagesBody)"
  - "A press that starts the move lights no focus ring on the stop the keyboard waits on (harness focus-clear, aPressThatMovesToTheMapLightsNoFocusRingOnTheStopTheKeyboardWaitsOn)"
  - "Nothing is remounted to hold it: the page, the boards and the control are the same elements through the move"
priority: "medium"
tags:
  - "pages"
  - "a11y"
  - "harness"
  - "hq:feature:f-keyboard-held-through-a-level-move"
source: "Graview HQ feature:f-keyboard-held-through-a-level-move; rooms harness in Nightlies 50594015890 and 51212546812"
---

The keyboard waits on the control's stop rather than on the destination
board, because every board is inert while the camera moves
(`one-place-city.tsx` holds them out of reach until the move ends), and
rather than on a status line, which is not a place the keyboard rests. The
stop is where a press started the move, and a screen reader reads it as the
level the person is going to ("Map: you are here", pressed).
