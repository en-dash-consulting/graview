---
id: "0b3bf8b8-6878-4a77-a0f0-7ddefb65d7f8"
type: "change"
title: "0.2.24: Talk asks the host's own guess at what words are for, a mention reaches the person an account is bound to, the one face carries a host's actions, and the built-in home says a quiet job again once an app holds real data."
slug: "release-0-2-24"
intent: "What 0.2.24 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-talk-visitor-asker-per-visitor, feature:f-talk-host-intent-guesser, feature:f-mention-matches-the-seats-person, feature:f-built-in-home-quiet-jobs-past-a-few-records, feature:f-pages-app-host-actions: #773, #774, #775; batch #776."
acceptanceCriteria:
  - "**Security and reliability fixes** for Talk's requests from signed-out visitors: each visitor's requests are kept as their own, on the page and through a served store alike."
  - "**The host's guess in Talk**: a host hands Talk its own intent guesser, asked once the words stand still; the composer shows the app's own guess until it answers and never waits for it."
  - "**Mentions for accounts**: a mention reaches a member whose account is bound to the person record named, and they are never told of their own message."
  - "**The host's actions on the one face**: a host's own rows stand in the one face's person menu, and the garden can Start empty or load the example from its home again."
  - "**Quiet jobs past a few records**: the built-in home of an app holding four or more records says a job with nothing waiting again, such as \"What's due today? No tasks right now.\"; with one to three it stays quiet as in 0.2.23."
shippedIn: "0.2.24"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.24"
---
