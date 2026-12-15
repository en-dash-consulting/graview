---
id: "cca54494-c86f-4c64-9b8a-44a1740e81fc"
type: "change"
title: "A view is told which records the viewer made, and who made each where the seat may see makers"
slug: "f-views-know-who-made-a-record"
intent: "From HQ feature:f-views-know-who-made-a-record, which Graview Cloud's Public tickets page waits on: staff see who sent each ticket and switch Mine / Everyone's, and a ticket's sender is only the author of the change that made it, since Public keeps no people kind. Every record a worker view or a frame view is handed carries $mine: true where the viewer made it (the own sight's judgment), to every seat, and $by: { name } only to a seat that sees every record of the kind, where its Activity names the change that made it (namedAuthors, a withheld change naming nobody), never an id or an email. madeByFor in @graview/core works both out; graview-worker-view and graview-sight say how to draw them. A list block filtering on made by me is left for later: the rule language evaluates without a viewer."
acceptanceCriteria:
  - "A worker view and a frame view can say who sent each ticket to a seat that may see makers (test in @graview/guest)"
  - "A worker view and a frame view split Mine from Everyone's for that seat (test)"
  - "A seat that sees only its own is told each of them is its own, and learns nothing about anyone else: no name, no id (test)"
  - "A seat that sees only its own is handed nothing that tells two other senders apart (test)"
  - "A seat that sees only its own is told no other maker of a record joined to its own, though its Activity names them (test)"
  - "An agent's ticket names the person it was sent for; a seat every signed-out visitor shares is told nothing is its own (test)"
  - "A ticket whose making the seat is not told, as Activity tells it, carries no sender (test)"
  - "A sender is never handed by an email address or an id, and a ticket the app made itself carries none (test)"
priority: "high"
tags:
  - "guest"
  - "sight"
  - "hq:feature:f-views-know-who-made-a-record"
source: "Graview HQ feature:f-views-know-who-made-a-record"
---
