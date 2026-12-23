---
"@graview/pages": patch
---

Through a move to the Map, the keyboard waits on the level control's stop for the Map instead of falling to the page's body. The page is made inert as the move starts and the boards are out of reach until it ends, so the keyboard on a field of the page, a link or a board was on nothing for the whole move, a second and more on a slow device. It now waits on the stop that says the level the move goes to ("Map: you are here"), where a press started the move and what a screen reader reads as where the person is going, and the end of the move puts it on the page's board as before. A board the keyboard was on before a move at the Map takes it back once the move ends, and a move back down from the stop lands on the page's title. Moved there after a press or a pinch, the stop shows no focus ring and no tooltip until a key is pressed on it.

Compatibility: no surface changes. Through a move to the Map, `document.activeElement` is the level control's stop rather than `<body>`.
