---
"@graview/core": patch
"@graview/ship": patch
---

Security and reliability fixes to what a seat is shown of an app's design.

Compatibility: a seat that is not one of the app's owners is no longer shown who set each workflow, whether its declaration is cut or handed whole: `declarationSeenBy` and the document `graview serve` and `graview preview` hand a page leave it out, and so does a new app made from a template. A host says otherwise with `declarationSeenBy`'s new `seesSetters`, and takes it out of any other read of the declaration it hands a seat with `withoutWorkflowSetters`; `workflowsSetBy` keeps the setter of a workflow handed back unchanged. New on `@graview/core/workflows`: `seesWorkflowSetters`, `withoutWorkflowSetters` and `workflowSettersSeenBy`.
