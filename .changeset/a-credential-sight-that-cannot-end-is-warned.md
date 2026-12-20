---
"@graview/core": patch
"@graview/skills": patch
---

`graview check` warns of a `whileCredential` that no revocation or time test can end (Graview HQ feature:f-credential-follow-ups): `credential-sight-never-ends`, where a sight that holds it — one its `seenBy` names, or, with no `seenBy`, any sight of the credential's kind — shows the credential with no `where` or `unless` test, so a grant revoked or run out is still seen and the sight still held until the grant is set aside. The fix names the test to add (`where: [{ "field": "revokedAt", "empty": true }, { "field": "endsAt", "after": "now", "ifEmpty": true }]`, on the kind's own fields) or says to name the live sight in `seenBy`. A vote on a suggestion is shown to keep no credential on its voter on its own, by a vote, Accept and Decline, a raw call, a seat acting for another, an advisory visitor's vote, and the change a vote's standing makes the actor accept. The `graview-sight` skill's credential example names the warning.

Compatibility: additive. A new checker code, `credential-sight-never-ends` (a warning), which fires only on a policy that says `whileCredential`; a declaration that passed before still passes. No export, document key, op or stored format changes.
