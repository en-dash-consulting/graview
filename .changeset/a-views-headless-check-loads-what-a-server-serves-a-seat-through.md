---
"@graview/guest": patch
---

A worker view checked headless (`@graview/guest/headless`) loads what a server serves a seat through itself, so a check that seats a visitor or every role of an app runs without its host importing `@graview/core/serving` first.

Compatibility: nothing changes for a host that loads `@graview/ship`; one that runs `@graview/guest/headless` alone no longer needs its own import of `@graview/core/serving`.
