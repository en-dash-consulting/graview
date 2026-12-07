---
id: "93dd34eb-5590-41a6-8d3d-c3123099eae2"
type: "change"
title: "An edit changes which roles see a place already declared (set-lens-roles)"
slug: "f-set-lens-roles-edit"
intent: "From HQ feature:f-set-lens-roles-edit, a follow-up to 0.2.31's places and views by role: add-lens takes roles, but nothing changes the roles of a lens already declared short of removing and re-adding it. Asked: a set-lens-roles edit (the studio and propose_change carrying it), checked like add-lens."
acceptanceCriteria:
  - "A set-lens-roles edit sets, changes and clears (null) a declared lens's roles, by its title or a kind's list by its kind (unit test)"
  - "It refuses a role the app does not declare and a roles value that is not a list, with place-role-undeclared and place-roles-shape (unit test)"
  - "The edit is listed among the document edits the agent surface and the authoring guide name"
priority: "medium"
tags:
  - "core"
  - "document"
  - "roles"
  - "hq:feature:f-set-lens-roles-edit"
source: "Graview HQ feature:f-set-lens-roles-edit"
---
