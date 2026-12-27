---
"@graview/core": patch
"@graview/pages": patch
"@graview/skills": patch
---

Each signed-out visitor edits what they made. Where a grant to everyone says `visitors: true`, the edits, removals, archives and merges derived from the acts it names reach the records the same visitor made, and no other visitor's. The log keeps who made a record as that one visitor (`makerIdOf` on `@graview/core`), a view is handed `$mine` on what they made, and a seat that names no visitor is still asked to sign in. A view that sends one of the app's forms (`HostView.forms`, `forms` in its manifest) is judged as the visitor a form mints, with the form's role: `view-form-refused` where that visitor may not run the form's act, and `viewsPolicyBreaks` names a form a change takes (`ViewPolicyLoss.forms`). An act that carries a value to linked records (`writesLinked`) onto a kind with no edit of its own reaches, riding only a grant to everyone, the linked records the seat made, as that kind's edit would. Talk says "You" on a visitor's own message where the seat has no id of its own, and to a form's visitor by their id. `graview describe --as` counts the acts a store offers the seat, derived edits among them.

Compatibility: a host whose app grants everyone with `visitors: true` now offers a signed-out visitor the derived edits on what they made. A record a port's store or a checkpoint kept as made by the shared seat before this version stays nobody's. An act that carries a value to linked records, riding only a grant to everyone, is refused where a linked record of a kind with no edit act is somebody else's.
