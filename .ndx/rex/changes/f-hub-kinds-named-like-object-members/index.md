---
id: "e3633109-4aa7-4c7e-af1c-50fa60e5a9ab"
type: "change"
title: "A kind, field, role or place named like an Object member works in the hub and core"
slug: "f-hub-kinds-named-like-object-members"
intent: "From HQ feature:f-hub-kinds-named-like-object-members. An app with a kind named `constructor` (the league-record-book template's F1 constructors) makes every `route` and unscoped `describe_universe` fail for anyone who can reach that app, because a kind's name keys a plain object in @graview/hub's shape and sight tables and reads an Object member. Asked: read own properties only (Object.hasOwn, null-prototype objects or Map) wherever a kind, field, role or place name keys a plain object in hub and core; a test with names like constructor, toString, __proto__ and hasOwnProperty; consider refusing `__proto__` as a kind or field name in the compiler."
acceptanceCriteria:
  - "A universe holding an app with kinds named constructor, toString, hasOwnProperty and valueOf answers route, describeUniverse and findEverywhere for every principal, and shapeSeenBy keeps its hidden kinds and fields (hub unit test kinds-named-like-object-members-work-in-the-hub)"
  - "A role the sight table does not declare, including one named like an Object member, reads the least sight in shapeSeenBy and sightFor (hub unit test kinds-named-like-object-members-work-in-the-hub)"
  - "In core, a store, sight, search and describe over kinds, fields, roles and places named like Object members answer as for any other name (core unit test names-like-object-members-are-ordinary-names)"
  - "graview check refuses __proto__ as a kind, field, role or place name, with a code that names it (core unit test names-like-object-members-are-ordinary-names)"
priority: "high"
tags:
  - "hub"
  - "core"
  - "reliability"
  - "cloud"
  - "hq:feature:f-hub-kinds-named-like-object-members"
source: "Graview HQ feature:f-hub-kinds-named-like-object-members"
---
