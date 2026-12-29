---
id: "4665d1f0-7327-4334-9281-966dbe876573"
type: "change"
title: "Security and reliability fixes to workflows"
slug: "f-workflow-runs-as-capped"
intent: "Security and reliability fixes to how a workflow is set and run."
acceptanceCriteria:
  - "An edit a host makes by a seat writes who set a workflow, and the checker and the edit judge it (unit: a-workflow-acts-with-no-more-than-its-setter-may)"
  - "A run asks the host who set the workflow is now, and is held, telling only the app's owner why, where they may not set it as it is (unit: a-workflow-runs-only-while-its-setter-may-set-it)"
  - "The existing workflow, permission and check tests pass (unit)"
priority: "high"
tags:
  - "core"
  - "tools"
  - "workflows"
  - "hq:feature:f-workflow-runs-as-capped"
source: "Graview HQ feature:f-workflow-runs-as-capped"
---
