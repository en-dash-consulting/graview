---
"@graview/core": patch
"@graview/ship": patch
---

A seat's window of a kind its host keeps, cut at the most, is read again within a bound. Each read of the window asks the host for at most `HOST_PAST_CUT_MOST` (200) of the records the seat's served records link past the cut, those never read first, then those a change linked again, then those older than `HOST_PAST_CUT_FRESH_MS` (five minutes); the rest are judged again, as the seat and by the declaration's sight, from what that socket last read for that seat, and never for another. A reader of an app that publishes has the links a publish brings read at the publish, so one past the cut reads by its name at once rather than after the next reread. `@graview/core/host` adds `pastTheCut`, `touchPastTheCut`, `HOST_PAST_CUT_MOST`, `HOST_PAST_CUT_FRESH_MS`, `readHostWindow`'s `kept` option and the `PastTheCut` type.

Compatibility: `@graview/core/host` gains exports and an option; nothing a host calls changes shape. A window with more than 200 links past its cut reads the rest over the next rereads, a page saying those not yet read as not read.
