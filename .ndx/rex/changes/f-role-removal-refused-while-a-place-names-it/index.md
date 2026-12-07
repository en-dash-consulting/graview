---
id: "431e3a4e-dc2e-4152-942c-207b1422b95b"
type: "change"
title: "Removing a role that a place or view still names is refused, or says what it leaves drawn for nobody"
slug: "f-role-removal-refused-while-a-place-names-it"
intent: "From HQ feature:f-role-removal-refused-while-a-place-names-it, a follow-up to 0.2.31: graview check refuses a roles list naming an undeclared role, but an edit that removes a role from the policy is not refused while a lens or a view's manifest still names it. Asked: the edit is refused, naming each place and view that still names the role, unless the same change takes the role off them."
acceptanceCriteria:
  - "An edit that removes a declared role is refused while a lens names it, saying which lens; with the lens's roles changed in the same change it applies (unit test)"
  - "Handed the host's views, the refusal also names each view whose manifest names the role (unit test)"
priority: "medium"
tags:
  - "core"
  - "document"
  - "roles"
  - "hq:feature:f-role-removal-refused-while-a-place-names-it"
source: "Graview HQ feature:f-role-removal-refused-while-a-place-names-it"
---
