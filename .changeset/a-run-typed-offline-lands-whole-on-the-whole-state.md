---
"@graview/core": patch
"@graview/ship": patch
---

Words typed into a field typed together while a page is offline land whole when it comes back, even when the server sends it its whole state rather than the ops it missed. The page put its held runs back where they stood before what others typed meanwhile, and sent the next run while that state was still on its way, claiming a revision behind its own last run, so the words landed in pieces and away from the caret. `Store.adopt` now carries a page's pending typing over the server's ops it did not hold, as `rebase` does, and a run waits for the state to be taken before it is sent.

Compatibility: no surface changes.
