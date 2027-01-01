---
"@graview/core": patch
"@graview/guest": patch
"@graview/ship": patch
"@graview/skills": patch
---

Security and reliability fixes.

Compatibility: a view's manifest may list another app's kind in `reads.fields`, named as a relation names it (`"@nick/org/person": ["name"]`); new optional `reads` argument on `linkedHanded`. Where a view lists fields, a far kind it lists nothing for is handed by its id alone. Some of what an app serves and answers changes; details follow in the release notes.
