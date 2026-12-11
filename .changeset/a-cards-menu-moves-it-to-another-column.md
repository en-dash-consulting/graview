---
"@graview/pages": patch
"@graview/skills": patch
---

A card in a column of a worker view moves to another column from its own menu. A view marks its columns `data-column="<field>:<value>"`, and a right-click on a card in one (an element bound to a record with `data-record`) now offers "Move to Next" and "Move to Later" for every other column the view marks with the same field for the same kind. Each runs the act that sets the field, found as a status board finds it: a named step to that value, else an act told the value. The move is made as the seat and taken back with the page's Take back. A column the seat may not move the card to is left out rather than offered and refused, and a card in no marked column offers no move. A status board's card keeps the board's own "Move to ›".

A record's menu, anywhere on the routed face, also opens a choice field that has an act of its own (a declared act that writes that field alone, such as `set-priority`) as one row: "Priority ›" opens Now, Next and Later, the current one marked, and a choice runs that act. The right arrow opens the row and the left arrow closes it. The field a card's column marks is moved by the column's rows instead, and at most three such fields are offered so the menu stays short. What moves a card is fetched with the first menu on a record. The `graview-view-links` skill points at a new `examples/columns.js`, a roadmap in Now, Next and Later columns.

Compatibility: unchanged; the menu gains rows.
