---
id: "b31039c8-f560-4bdb-a9bb-d3dab37ef0f0"
type: "change"
title: "0.2.30: A kind, role or place may be called constructor or toString like any other name; plus security and reliability fixes."
slug: "release-0-2-30"
intent: "What 0.2.30 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-hub-kinds-named-like-object-members: #807; batch #808."
acceptanceCriteria:
  - "**Security and reliability fixes**: a kind, a field, a role or a place named like `constructor`, `toString` or `valueOf` is read as a name like any other in the hub and in core, so a kind named `constructor` no longer breaks `route` and `describe_universe` for everyone who reaches its app."
  - "**The checker says it plainly**: `graview check` refuses `__proto__` as a kind, field, role or place name (`proto-name`), and a field or relation declared in TypeScript named like an Object member (`inherited-name`), as a document's already was."
shippedIn: "0.2.30"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.30"
---
