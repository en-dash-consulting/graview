---
"@graview/core": patch
"@graview/tools": patch
---

Security and reliability fixes to workflows.

Compatibility: a run whose host's `RunWorkflowOptions.setter` throws is held and says why to the owner (`WorkflowRun.ownerNote`), rather than failing. A change a workflow makes that links a record of another app is held to who set the workflow as it is made. New on `@graview/core/workflows`: `reachedByWrites`, `linksAnotherApp`, and `workflowSetterRefusal`'s fourth argument; the check code `workflow-far-target-worked-out` (a warning) is new.
