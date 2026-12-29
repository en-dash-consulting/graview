---
id: "5bfefc03-adb0-4763-8de6-60acb070591c"
type: "change"
title: "Security and reliability fixes to changes made by an app's members, and to who a workflow's seat is"
slug: "fix-owners-by-reach-keep-their-workflows"
intent: "Security and reliability fixes to how a change to an app's workflows is judged, to who is shown who set each workflow, to how a seat's roles are read, and to the seat a workflow's run acts as."
acceptanceCriteria:
  - "An owner found by reach changes a workflow somebody else set and is its setter from then on, handed back with or without who set it; who set a workflow, and with what roles, is the host's word alone (unit: an-owner-by-reach-keeps-workflows-and-each-seat-is-judged-by-its-listed-roles)"
  - "A seat's own workflows count as its own whether or not it was shown who set them (unit: an-owner-by-reach-keeps-workflows-and-each-seat-is-judged-by-its-listed-roles)"
  - "Who is shown who set each workflow is who a change to the app judges an owner (unit: an-owner-by-reach-keeps-workflows-and-each-seat-is-judged-by-its-listed-roles, who-set-each-workflow-is-shown-only-to-the-apps-owners)"
  - "Roles said as anything but a list of names are no roles, wherever an owner is read (unit: an-owner-by-reach-keeps-workflows-and-each-seat-is-judged-by-its-listed-roles)"
  - "A workflow's run and the changes that start it are the same seat, and a change written before marks is still read as the workflow's (unit: an-owner-by-reach-keeps-workflows-and-each-seat-is-judged-by-its-listed-roles)"
  - "An app's modules, settings and devices stay the named owner's, by design (unit: an-owner-by-reach-keeps-workflows-and-each-seat-is-judged-by-its-listed-roles)"
priority: "high"
tags:
  - "core"
  - "permissions"
  - "workflows"
  - "hq:feature:f-owners-by-reach-keep-their-workflows"
source: "Final review of fix-an-editors-change-widens-no-reach and fix-a-seats-declaration-carries-no-setter"
---
