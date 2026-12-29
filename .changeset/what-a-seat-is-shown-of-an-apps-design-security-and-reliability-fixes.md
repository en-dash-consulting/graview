---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes to what a seat is shown of an app's design.

Compatibility: only the app's owners and the host's own system are shown who set each workflow (`setBy`) in the declaration a seat is handed (`declarationSeenBy`, and the document `graview serve` and `graview preview` hand a page); a host says otherwise with `declarationSeenBy`'s new `seesSetters`. A new app made from a template carries no setter. New on `@graview/core/workflows`: `seesWorkflowSetters`, `withoutWorkflowSetters` and `workflowSettersSeenBy`; `workflowsSetBy` keeps the setter of a workflow handed back unchanged.
