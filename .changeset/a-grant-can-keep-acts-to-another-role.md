---
"@graview/core": patch
"@graview/tools": patch
"@graview/ship": patch
"@graview/primitives": patch
"@graview/studio": patch
"@graview/skills": patch
---

A grant can keep some acts to another role: `{ roles: ["assistant"], mutations: "*", except: ["pick-player", "drop-player"] }` gives the assistant every act but those two, which a grant to the head coach still gives. `except` narrows that grant alone, its `propose` too, and an act it names, derived or declared, is neither run nor offered by it. A role whose grant excepts any act is not one that may do everything: it does not keep the declaration, its seat is not an editor's, and a change by anybody but the owner that adds, drops or narrows an `except` is the owner's to make. `graview check` refuses an act it does not declare (`grant-except-unknown-act`) and warns of one the grant does not give (`grant-except-gives-nothing`); `add-grant` and `remove-grant` take it (a `remove-grant` that says no `except` removes only a grant that keeps nothing out), the studio carries it, a rename carries it, and the policy's words say it ("may do anything but …"). The `graview-permissions` skill says how.

Compatibility: additive. `Grant.except`, `grantNames` and `grantsEverything` are new on `@graview/core`, the document's grant takes `except`, and the check codes `grant-except-unknown-act` and `grant-except-gives-nothing` are new. A host that reads `grant.mutations === "*"` as a role that may do everything asks `grantsEverything(grant)` instead.
