---
"@graview/core": patch
---

Security and reliability fixes.

Compatibility: additive. A port's E index is written in format 5; a port written with E in format 4 opens and is served as before, and `rebuildFarEnds` (new on `@graview/core/storage`) brings it to format 5 a step at a time between other writers' commits, each step run where the host's commits run; a port with E in format 3 opens and is served, and is built again from its log to read E as format 5 does.
