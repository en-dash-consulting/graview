---
"@graview/core": patch
"@graview/tools": patch
---

Security and reliability fixes to workflows.

Compatibility: additive for a host that passes nothing new. A host that lets anybody but the app's owner change the declaration passes the seat on every change (`EditOptions.by`) and who set a workflow is now on every run (`RunWorkflowOptions.setter`, `seatWorkflows({ setter })`); a run it holds says so in its notes, and why in `WorkflowRun.ownerNote`, for the owner alone. New on `@graview/core/workflows`: `WorkflowDeclaration.setBy`, `WorkflowSetter`, `workflowSetterOf`, `workflowSetterRefusal`, `setterAsKept`, `workflowOwnersOf`, `documentOwnersOf`, `isWorkflowOwner`, `actsNamedBy`, `workflowsSetBy` (for a host that takes a declaration whole) and `WORKFLOW_SETTER_REFUSED`; the check code `workflow-beyond-its-setter` is new.
