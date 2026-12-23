---
"@graview/core": patch
---

A spreadsheet's long cells are read in linear time. A number, a duration and an app's mark are each read in one pass, so a cell twice as long takes about twice as long to read, and a cell that is no number or no duration is refused as quickly as one that is.

Compatibility: none to act on. `readNumber`, `parseDuration`, `coerceCell`, `previewImport`, `importRows` and `isInlineSvg` read every value as they did.
