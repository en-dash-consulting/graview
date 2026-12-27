---
id: "c0c0037b-cd86-4114-b8a7-eff6e71c8671"
type: "change"
title: "A keystroke typed after a withheld change is taken"
slug: "a-keystroke-after-a-withheld-change-is-taken"
intent: "A page served a change it may not see keeps sending its own changes under batches a server accepts, so no keystroke after it is refused."
acceptanceCriteria:
  - "A store's batch count is wound on only by batches under its own tag: a withheld op's opaque batch ending in digits, another client's and a host's leave it where it was (unit)"
  - "A store still counts past its own batches it takes back from a log (unit)"
  - "Over the wire, a guest served a withheld op whose opaque batch ends in thirteen digits types into the field, and both of its next runs land with nothing refused (unit)"
priority: "high"
tags:
  - "core"
  - "ship"
  - "typing"
source: "CI on main: text-is-typed-together-over-the-wire flaked"
---

Main's CI failed "a seat whose op is withheld for another reason still converges on the field it sees" twice in a week. The guest's keystroke was refused: its store wound its batch counter past the trailing digits of the withheld op's opaque batch (`withheld:<16 hex>`), and when those digits ran to thirteen its next batch was one the server refuses as a client's. The count now reads only batches under the store's own tag.
