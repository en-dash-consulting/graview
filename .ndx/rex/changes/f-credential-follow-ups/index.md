---
id: "b7f3c2e1-5a4d-4e8b-9c1f-2d6a8e0f4c31"
type: "change"
title: "A credential sight that no revocation or time test can end is warned, and a vote is shown to keep no credential"
slug: "f-credential-follow-ups"
intent: "From HQ feature:f-credential-follow-ups, left by #996 (Principal.credential, whileCredential). A whileCredential without seenBy holds under any sight that shows the credential's kind, including one with no revocation or time test, so a grant revoked or run out kept the sight until it was set aside, and nothing said so: graview check now warns (`credential-sight-never-ends`) where a sight that holds it, one seenBy names or any of the kind when it names none, tests none of the credential's fields, and names the test to add. The vote op's credential stripping had no test of its own; it has one now. The hub's shape (shapeOf, shapeSeenBy) still says what each role sees by kind only: a credential-held sight is judged where records are read, the shape's per-role sights are never said to a seat, and saying it there would add a key no reader reads. Any where or unless test on a holding sight counts as one that can end it; a test that could never end a grant (on its title, say) is not told apart. Code: packages/core/src/cli/check/credentials.ts."
acceptanceCriteria:
  - "graview check warns `credential-sight-never-ends` on a whileCredential that a sight with no where or unless test holds, by seenBy or, unsaid, by any sight of the kind, naming the sight and the test to add; not on one held only by sights that test the credential (core unit test, document and code alike)"
  - "A vote on a suggestion keeps no credential on its voter: by a vote, Accept and Decline, a raw call, a seat acting for another, an advisory visitor's vote, and the change a vote's standing makes the actor accept (core unit test, red without the store's stripping)"
priority: "medium"
source: "Graview HQ feature:f-credential-follow-ups"
tags:
  - "core"
  - "sight"
  - "hq:feature:f-credential-follow-ups"
---
