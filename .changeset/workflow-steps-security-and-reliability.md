---
"@graview/core": patch
"@graview/tools": patch
---

Security and reliability fixes to workflows.

Compatibility: a workflow step whose target is worked out as it runs is judged on the address it reaches, each time it runs, as one that names it is. A run whose host's `RunWorkflowOptions.setter` throws is held and says why to the owner (`WorkflowRun.ownerNote`), rather than failing. New on `@graview/core/workflows`: `reachedByWrites`, `linksAnotherApp`, and `workflowSetterRefusal`'s fourth argument, the address a run found a step reaching; the check code `workflow-far-target-worked-out` (a warning) is new.
