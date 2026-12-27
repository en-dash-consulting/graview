---
"@graview/core": patch
---

A page that was served a change it may not see keeps naming its own changes as a server takes them. A store counts only its own batches when it winds its count past a log, so the opaque name a withheld change is served under, whatever digits it ends in, no longer sends the page's next batch past what a server accepts. Before, about one withheld change in five hundred left every keystroke and act the page sent after it refused, until it was reloaded.

Compatibility: none to act on. A store mints its batches as `<kind>:<tag>:<n>` as before; a batch under another tag, or named otherwise, no longer moves its count.
