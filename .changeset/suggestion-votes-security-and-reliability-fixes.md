---
"@graview/core": patch
"@graview/skills": patch
---

Security and reliability fixes to suggestion votes. An app may say whose votes make a suggestion: `"tidying": { "autoAcceptAt": 4, "countVisitorVotes": true }`, which the owner alone sets, and `set-app-tidying` takes; `graview check` warns where it is said with no `autoAcceptAt` (`tidying-visitor-votes-count-toward-nothing`). The `graview-tidying` skill says how.

Compatibility: additive. `AppTidying.countVisitorVotes` and `votesCountedFor` (`@graview/core/tidying`) are new, and the check code `tidying-visitor-votes-count-toward-nothing` is new. A suggestion's `tally` is unchanged; an app that relied on every vote in it making the suggestion says `countVisitorVotes: true`.
