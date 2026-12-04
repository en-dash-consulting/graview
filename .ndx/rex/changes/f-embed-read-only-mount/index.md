---
id: "054bdbf2-83bc-4cf5-bc7e-2e3c1d87389e"
type: "change"
title: "An embed mounted read-only draws no act and takes none"
slug: "f-embed-read-only-mount"
intent: "From HQ feature:f-embed-read-only-mount. Graview Cloud ships an app as one HTML file that mounts @graview/embed offline from a seed. Ask: readOnly on mount: hide acts, edit and add forms quietly, and tell worker views which acts the viewer may take. Today Cloud grants every act to a role nobody in the file holds plus signIn; it works, but every act shows 'Make changes in the app' and a view's own buttons are drawn to be refused. Acts, edit forms and add forms are not drawn, with no notices in their place; worker views are told through the existing props.acts that the viewer may take none, so a view's own data-act buttons can hide or disable themselves; and the store refuses any act, so nothing may write."
acceptanceCriteria:
  - "A store opened readOnly refuses every call to anybody with a refusal that says readOnly and needs no role, offers no act, and refuses apply, undo, applyPrimitives, append and setEnabledModules, while what another store sends still lands (unit test)"
  - "mount's readOnly opens the store it makes read-only (unit test)"
  - "A list, a record's page and the context menu draw no act, add form, field to edit, struck act or way in, where the role-nobody-holds way drew \"Make changes in the app\" (unit test, and embed-one-face aReadOnlyFileDrawsNoActAndNoWayIn)"
  - "A record's thread on a read-only mount draws no field to write in and no refusal (unit test)"
  - "A worker view over a read-only store is handed no act in props.acts, and no field is filled for an act (unit test)"
priority: "high"
tags:
  - "core"
  - "tools"
  - "primitives"
  - "embed"
  - "guest"
  - "skills"
  - "cloud"
  - "hq:feature:f-embed-read-only-mount"
source: "Graview HQ feature:f-embed-read-only-mount"
---
