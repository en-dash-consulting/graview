---
id: "85635b81-b0e1-4cac-8355-2e5657f579bb"
type: "change"
title: "A card's menu moves it to another column of a worker view, and a record's menu opens its choices"
slug: "f-menu-moves-a-card-between-columns"
intent: "From HQ feature:f-menu-moves-a-card-between-columns: a person can't right-click a card in a column of a worker view (a roadmap whose columns are Now / Next / Later by a priority field) to move it to another column. Worker views mark columns data-column=\"<field>:<value>\" and data-column-kind, and the routed face's menu already finds the card's record and its column, but offered no move. The card's menu should offer Move to each other column the view marks with the same field and kind, by the act that sets the field (as a status board picks it), undoable, left out for a seat that may not run it; and a record's choice field with an act of its own should open its choices from any record's menu, the current one marked."
acceptanceCriteria:
  - "A card in a priority:now column offers Move to Next and Move to Later, not Now (unit test)"
  - "Choosing one runs the act that sets the field, and one undo puts the card back (unit test)"
  - "A seat that may not run the act sees no move, and a card in no marked column offers none (unit test)"
  - "A choice field with an act of its own opens its choices from a record's menu, the current one marked, and a choice runs the act; the arrows open and close it (unit test)"
  - "Right-clicking a marked card in a worker view and choosing Move to moves it to that column (verify-menu claim aCardMovesToAnotherColumnFromItsMenu)"
priority: "high"
tags:
  - "pages"
  - "hq:feature:f-menu-moves-a-card-between-columns"
source: "Graview HQ feature:f-menu-moves-a-card-between-columns"
---
