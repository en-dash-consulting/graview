---
"@graview/core": patch
---

The notice after an act says a record a field holds by its name, never its id. Resolving a thread said "Is the boiler fixed yet?: resolved at is now … and resolved by is now user-sam", the id of the person who resolved it; it now says "resolved by is now Sam". Any field whose value is the id of a record in the graph, a reference or who did something, is said as that record's name.

Compatibility: `changeStatement` (`@graview/core/history`) says a field whose value is another record's id as that record's name where it said the id in quotes; nothing else changes.
