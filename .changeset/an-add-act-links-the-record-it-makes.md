---
"@graview/core": patch
"@graview/skills": patch
---

An act that adds a record links it as it is made. A document act that `creates` a kind took no relation, so a chat adding forty vendors sent a second batch to set each one's category. Now every such act, on no subject, takes each to-one relation of the kind it makes as an optional record argument named for the relation: `add-vendor` with `{ "name": "Petals & Co", "category": "<id>" }` makes the vendor and links it to its category in the same change, and one undo takes back both. Left out or sent empty, nothing is linked.

- It is derived, so every app's add acts take it, the ones `graview create` and `add-kind` wrote included. The agent tool schema lists it (a node reference of the relation's kinds, optional), the act's form asks it with a picker that may be left empty, and an agent may name the record by its name as for any record argument.
- The link is judged as the relation's connect act would be judged: `connect-<kind>-<relation>`, or, where the app declares one act that links the relation on the kind in its place and does nothing more (no condition, nothing else set), that act. A seat that may add but not link is refused the act with the link, in that act's words, and may add without it; an agent declared able to add but not to link is refused the same way, with a policy or without one, and a proposal with the link is one only a seat that may make or propose the link may make. A connect act whose module is off links nothing this way. An undo takes the link back with the record, whoever may link now. In memory and through a storage port alike.
- A many relation is not taken, nor one the act already links in its own effects, nor one whose name the act already asks for, nor one the app links through a declared act that does more than link or stands on the far end (that act links it, as before), nor one whose derived connect's name the app gives an act of its own.
- A relation with a field's name was already refused by `graview check` (`edge-field-clash`); a page compiling such a document unchecked asks for the field.

The `graview-node-kind` skill says so. Held by a unit test of core (`an-add-act-links-the-record-it-makes`).

Compatibility: derived tool names and input schemas — additive: every derived add act (a document act with `creates` and no `on`) gains an optional argument for each to-one relation of the kind it makes, so its tool schema and form change; a call that left them out does as before. A mutation may carry `linksMade` (`{ kind, acts }`, each relation's connect act) and a compiled act plan `linksMade`; `connects` is unchanged. The conformance kit announces it for `document:vendors` (its `add-vendor` takes `fills`, judged as `file-under`). The declaration and check finding codes, ops and primitives, the wire, stored formats and derived tool names — unchanged. What Graview Cloud does: nothing required; an `act` call may now pass a to-one relation with an add.
