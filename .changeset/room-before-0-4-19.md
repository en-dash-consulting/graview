---
"@graview/core": patch
"@graview/studio": patch
"@graview/guest": patch
"@graview/pages": patch
"@graview/primitives": patch
"@graview/tools": patch
"@graview/hub": patch
---

A hosted page loads about 21 KB less before it draws (17 KB where its host hands it the declaration, 21 KB where its host hands it a compiled app, about 7 KB less gzipped), and Graview Cloud's worker carries half a kilobyte less. What a page draws only once a face, a view's host or the checker is fetched, or only where it counts, leaves `@graview/core`'s main entry, which every page imports up front, for the entry whose concern it is: a change said in one line and a coverage's words for nothing linked go to `@graview/core/words`; the arguments an act keeps from a seat to `@graview/core/forms`; how many records a seat sees to a new `@graview/core/count`; what a host judges a drawn view by, and the roles a place's list of roles may name, to a new `@graview/core/view-host`. A module a page draws with loses the part only a door uses (a field's words, an app's money, what a cover leaves uncovered, the roles a list is judged by), so the rest no longer rides up front with it. `keptBy` and `uneditable` are also on a new `@graview/studio/kept`, which reaches none of the studio's interface: a server that warns ahead of a change imports them from there without parsing the studio's faces.

Compatibility: `changeInOneLine` and `coverageUnlinkedWords` move from `@graview/core` to `@graview/core/words`; `keptArguments` to `@graview/core/forms`; `COUNT_BUDGET`, `countedSeen`, `countSeen`, `readSeen` and `seenCountSaid` to the new `@graview/core/count`; `actsFromCode`, `everyKindSeenWhole`, `madeByFor`, `farKindKey`, `farKindsRefused`, `unhandedEdges`, `unhandedEdgeProblems`, `declaredRolesOf` and `rolesListFindings` to the new `@graview/core/view-host`. The types of each stay on `@graview/core`. A host that imports one of them from `@graview/core` imports it from its new entry. `@graview/studio` still says `keptBy` and `uneditable`; `@graview/studio/kept` is additive.
