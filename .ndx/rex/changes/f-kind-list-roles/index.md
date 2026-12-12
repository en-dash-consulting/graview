---
id: "bf83fa19-d8a7-40f4-a8d4-0200715bc6df"
type: "change"
title: "A kind's own list takes roles as a lens does"
slug: "f-kind-list-roles"
intent: "From HQ feature:f-kind-list-roles: people should not have to tell a kind's list apart from a lens or a page. In the nav and for roles a kind's own list (the derived list of every record of a kind, at /<plural>) is one more page: set-lens-roles takes it and keeps its roles as pages.lists.<kind>.roles, and a seat outside them is not offered it on the bar, in placesOf or on the static page, and its address lands as one the app does not have. The roles hide the page, never the records: the sights still decide what records a seat sees, and a record's own page still opens for a seat its sight allows."
acceptanceCriteria:
  - "set-lens-roles on a kind's list is accepted and stored as pages.lists.<kind>.roles; an undeclared role is refused as a lens's is (place-role-undeclared), by the edit and by graview check (unit test)"
  - "A seat outside those roles is not offered the kind's list in the bar, placesOf or the static page, and its address lands as no such list; a seat in the roles sees it (unit tests)"
  - "Records of that kind stay visible through sights and their record pages still open for a seat the sight allows (unit tests)"
  - "verify-present holds aKindsListSaidForARoleIsDrawnOnlyForItAndItsRecordsStillOpen in a real browser"
priority: "high"
tags:
  - "core"
  - "pages"
  - "hq:feature:f-kind-list-roles"
source: "Graview HQ feature:f-kind-list-roles"
---
