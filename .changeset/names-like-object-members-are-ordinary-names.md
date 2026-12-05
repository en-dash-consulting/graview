---
"@graview/core": patch
"@graview/hub": patch
"@graview/tools": patch
---

Security and reliability fixes: a kind named like `constructor` no longer breaks route and describe_universe. A kind, a role or a place may be called `constructor`, `toString` or `valueOf` (a league's record book keeps its F1 constructors as a kind named `constructor`), and the hub and core now read such a name as a name like any other. Held by unit tests of hub (`kinds-named-like-object-members-work-in-the-hub`) and of core (`names-like-object-members-are-ordinary-names`).

`graview check` refuses `__proto__` as the name of a kind, a field, a role or a place (`proto-name`), in a document and in TypeScript. As a document's already were, a field or a relation declared in TypeScript may not take a name every object already has, like `toString` (`inherited-name`). A hosted page carries 2.0 KB more up front (1,747 / 477 B minified and gzipped, measured against main), and 1.1 KB more handed a compiled app (949 / 235 B).

Compatibility: the declaration and check finding codes — new error codes `proto-name` and `inherited-name`; a document naming `__proto__` is refused, and an app declared in TypeScript with a field or relation named like `toString` no longer checks. Ops and primitives, stored formats, the wire, and derived tool names and input schemas — unchanged.
