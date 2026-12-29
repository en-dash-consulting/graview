---
id: "e008aafb-d196-4cf8-bb1a-f247bdff976e"
type: "change"
title: "Security and reliability fixes to changes made by an app's members"
slug: "fix-an-editors-change-widens-no-reach"
intent: "Security and reliability fixes to how a change made by somebody other than the app's owner is judged."
acceptanceCriteria:
  - "A change made by anybody but the app's owner is judged on every path a host takes one by: an edit, an accepted suggestion, a composed change and reshape, and a declaration handed whole (unit: a-change-by-anybody-but-the-owner-widens-no-reach)"
  - "A change by anybody but the app's owner that takes a kind away, renames it or changes whether it archives, or that changes or takes away a workflow somebody else set, is refused; an app made new is its maker's (unit: a-change-by-anybody-but-the-owner-widens-no-reach)"
  - "A lens kept or taken back, and the studio's document, are held to the seat a host names (unit: a-lens-is-kept-as-the-seat-that-keeps-it, the-studio-hands-back-a-document-as-its-seat-may-change-it)"
  - "The existing workflow, edit, document, sight and permission tests pass (unit)"
priority: "high"
tags:
  - "core"
  - "permissions"
  - "workflows"
  - "hq:feature:f-workflow-runs-as-capped"
source: "Graview HQ feature:f-workflow-runs-as-capped"
---
