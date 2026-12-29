---
id: "e008aafb-d196-4cf8-bb1a-f247bdff976e"
type: "change"
title: "Security and reliability fixes to changes made by an app's members"
slug: "fix-an-editors-change-widens-no-reach"
intent: "Security and reliability fixes to how a change made by somebody other than the app's owner is judged."
acceptanceCriteria:
  - "A change made by anybody but the app's owner is judged on every path a host takes one by: an edit, an accepted suggestion, a composed change and reshape, and a declaration handed whole (unit: a-change-by-anybody-but-the-owner-widens-no-reach)"
  - "The existing workflow, edit, document, sight and permission tests pass (unit)"
priority: "high"
tags:
  - "core"
  - "permissions"
  - "workflows"
  - "hq:feature:f-workflow-runs-as-capped"
source: "Graview HQ feature:f-workflow-runs-as-capped"
---
