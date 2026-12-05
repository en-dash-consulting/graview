---
id: "16e1428a-bdfb-445b-a676-074d2bbbcde7"
type: "change"
title: "Talk's composer sends where the person put it, and only suggests a guess"
slug: "f-talk-composer-way-stays"
intent: "From HQ feature:f-talk-composer-way-stays. Talk's composer pressed its guessed way whenever nothing was tapped, so the pressed chip followed the words letter by letter and a host's intentGuesser could move it again seconds after typing stopped; the line under the field changed too, and another listed every way the seat could not use. Ask: the pressed way is chosen, never guessed: the open conversation's own; otherwise the way this person last sent by in this app (remembered per app and person, falling back gracefully); otherwise the first usable way, people for a member and the owners for a visitor. Typing never moves it. The guess, the app's or the host's intentGuesser, only suggests: where it differs and is confident, one quiet line offers it (\"Sounds like a request. Send it to the owners instead?\") and one tap takes it; sending sends where the chip is; intentGuesser stays the suggestion's source. Fewer words: a way the seat cannot use is left out, and the changing \"Reads as … Goes to …\" line is dropped unless it is the suggestion. Optional: one \"To:\" picker in place of the chips, if calmer."
acceptanceCriteria:
  - "Typing never moves the pressed way, nor does a host's guess (unit test talk-sends-where-the-person-put-it-and-only-suggests-a-guess, and rooms theComposerKeepsTheWayAndOffersTheGuess: read after every key)"
  - "The composer opens on the way this person last sent by in this app, and not on another person's (unit test, and rooms theComposerKeepsTheWayAndOffersTheGuess after a reload)"
  - "In a conversation the pressed way is the conversation's own; with nothing sent, a member's is people and a visitor's the owners (unit test)"
  - "A guess that differs is offered in one line once the words stand still, one tap takes it and the keyboard stays in the field, and sending sends where the chip is (unit test, and rooms theComposerKeepsTheWayAndOffersTheGuess)"
  - "The host's intentGuesser is the suggestion's source where it answers (unit test)"
  - "A way the seat cannot use is not drawn, nor said under the field; no \"Reads as … Goes to …\" line (unit test, and rooms talkDocksBesideEveryFace)"
priority: "high"
tags:
  - "pages"
  - "talk"
  - "skills"
  - "cloud"
  - "hq:feature:f-talk-composer-way-stays"
source: "Graview HQ feature:f-talk-composer-way-stays"
---
