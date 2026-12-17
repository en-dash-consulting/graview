---
"@graview/pages": patch
---

On a phone, a room's message box stays just above the keyboard when it comes up, with the last messages above it. The keyboard shrinks only what is seen, and WebKit scrolls the page to bring the box into sight; the room sized itself as if the page still stood at its top, so it shrank by that scroll a second time, the box jumped toward the top and a blank gap stood above the keyboard until typing began. The room now ends where what is seen ends on the page as it is scrolled, never longer than the window, and is measured again as a field takes or gives up the keyboard and as the page scrolls under it; pinched in, it fills the window as it would. A room's log that was at its end also stays there when the room is resized under it (as it fits itself to the screen just after opening, or shrinks above the keyboard), where a browser's scroll for the new height read as the reader scrolling back and left the newest messages hidden below the box; a scroll the reader makes still lets go.

Compatibility: no surface changes.
