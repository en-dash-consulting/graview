---
"@graview/core": patch
---

Security and reliability fixes.

Compatibility: a port's E index is written in format 5. A port written with E in format 4 opens and is served as before, and its far ends are built again in steps like any index one format back (`FORMAT_PATHS.E[4]`, taken by `stepIndexRebuild`; `rebuildFarEnds`, new on `@graview/core/storage`, takes E's steps alone), beside other writers, in this process or another. Breaks: a port with E in format 3 is two formats back and is refused at open, to be built again from its log; `E` in format 3 no longer has a path in `FORMAT_PATHS`.
