---
"@graview/core": patch
"@graview/tools": patch
---

Security and reliability fixes to changes made to an app by its members.

Compatibility: a change made by a seat (`EditOptions.by`, `acceptAppSuggestion`'s `by`, `composeAppChange`'s `by` on `@graview/core/compose` and `@graview/core/composer`) by anybody but the app's owner is refused in more cases than before, with the check code `change-beyond-its-maker`, and such a seat's composed change no longer grants what it adds. New on `@graview/core/document`: `changeBeyondItsMaker`, `changeSetBy` (for a host that takes a declaration whole, in place of `workflowsSetBy`), `fillsBeyondItsMaker` (what an edit's `fills` write, for a host that applies them), `isOwnersChange` and `ChangeBeyondItsMaker`; `workflowsSetBy` judges who may set a workflow by the declaration as it stood before the change, and takes the owners to judge by as a fourth argument. A workflow that runs as a role (`runsAs`) runs as a seat named for its setter too (`workflowSeat(workflow, setBy)`, `workflow:<name>~<setter>`), so the records its earlier runs made under another setter are not its own; and the values its act steps work out, and the records they run over, are read as that seat is shown them.
