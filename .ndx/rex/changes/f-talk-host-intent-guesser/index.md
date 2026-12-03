---
id: "f2c2c477-910c-4ab5-a44c-7d9180f13848"
type: "change"
title: "Talk takes the host's intent guesser"
slug: "f-talk-host-intent-guesser"
intent: "From HQ feature:f-talk-host-intent-guesser (Cloud brief b-cloud-2026-12-02-talk-needs, item 1). The 0.2.21 TalkPanel composer guesses a message's intent only with core's guessIntent. Cloud has a Jev guesser (POST <app>/graview/talk/intent, typed over the framework's six intents) and nothing calls it. Ask: an IntentGuesser a host passes through mount / talk (async, may decline, falling back to guessIntent), used wherever the composer guesses; core intentFor as its shape."
acceptanceCriteria:
  - "A host IntentGuesser passed through mount/talk is called where the composer guesses, and its answer picks the intent (unit test)"
  - "A guesser that declines, throws or takes too long falls back to guessIntent, and the composer is never blocked (unit test)"
  - "The option is named in the mount and talk types and in docs/stability.md with a Compatibility line"
priority: "medium"
tags:
  - "pages"
  - "talk"
  - "host"
  - "hq:feature:f-talk-host-intent-guesser"
source: "Graview HQ feature:f-talk-host-intent-guesser"
---
