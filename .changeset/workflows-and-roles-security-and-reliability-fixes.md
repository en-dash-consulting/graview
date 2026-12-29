---
"@graview/core": patch
---

Security and reliability fixes to changes made to an app's workflows, to who is shown who set them, and to how a seat's roles are read.

Compatibility: `seesWorkflowSetters` on `@graview/core/workflows` takes the app's declaration in place of its owners (`seesWorkflowSetters(seat, document)`), and judges an owner as a change to the app does (`isOwnersChange`). `heldRoles` is on `@graview/core/document` as before. `ResolvedWorkflow` says its setter's `mark` where it has one, and `triggeredBy` reads it as the seat its run acts as (`workflowSeat`). A seat whose roles are said as anything but a list of names holds none (`actingAs`).
