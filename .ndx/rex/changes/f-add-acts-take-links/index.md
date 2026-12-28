---
id: "9b3afebb-8275-4547-af3c-53df97c91301"
type: "change"
title: "An add act links the record it makes"
slug: "f-add-acts-take-links"
intent: "An act that creates a kind takes each to-one relation of that kind as an optional argument, links the record in the same change and undo, and judges the link as the relation's connect act would."
acceptanceCriteria:
  - "A derived add act's tool schema and form take each to-one relation of the kind it makes, optional, and no many relation (unit)"
  - "A vendor added with its category is linked in one act, and one undo removes the vendor and the link (unit)"
  - "A seat that may add but not link, and an agent declared able only to add, is refused the act with the link and may add without it, in memory and through the storage port (unit)"
  - "A relation with a field's name is refused by the check (edge-field-clash), and an act that links the relation itself is given no second argument (unit)"
priority: "high"
tags:
  - "core"
  - "acts"
  - "hq:feature:f-add-acts-take-links"
source: "Graview HQ feature:f-add-acts-take-links"
---
