---
"@graview/core": patch
---

A store keeps its rules' judgment until the day a rule reads today() on turns, no longer until the next quarter hour: the day the store keeps, else the date in the zone its rules are judged in and the date in each document rule's own zone. An act through a storage port that crossed a quarter hour judged every rule over the whole app again, read past its working set and was refused as `ReadsPastItsWorkingSet`; it is now made on its working set, and an act begun just before the day turns is judged on the day it began. A rule that reads today() still sees the new day once it turns.

Compatibility: nothing changes for a host but fewer whole judgments of an app's rules and no refused port writes at a quarter hour.
