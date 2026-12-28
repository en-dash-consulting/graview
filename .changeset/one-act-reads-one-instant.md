---
"@graview/core": patch
"@graview/guest": patch
---

An act run on a port's working set reads one instant: its `$now`, the rule language's `now()` in what it sets and in its condition, and the values a kind that follows the record it changed works out (`today()` and `now()` among them) are the instant the store held the act's day at, so an act that crosses midnight no longer stamps `$today` the 16th and `$now` the 17th. A store that holds no day reads the clock as before.

Compatibility: what `$now` stamps changes inside one act on a port's working set: the instant the act's day was held, a moment earlier than the clock read as it stamped. A following kind's values in that act are worked out on the act's day. Nothing changes for a plain store.
