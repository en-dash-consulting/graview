---
"@graview/core": patch
---

Long values are refused as quickly as short ones. A spreadsheet's number, duration, day-and-time and web-address cells, a phone field's value and an app's mark are each read in one pass, so a value twice as long takes about twice as long to read. A phone field over its forty characters is refused on its length alone.

Compatibility: none to act on. `readNumber`, `readDateTime`, `parseDuration`, `coerceCell`, `previewImport`, `importRows` and `isInlineSvg` read every value as they did, and a phone field accepts and refuses the same values.
