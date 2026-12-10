---
"@graview/core": patch
"@graview/tools": patch
"@graview/hub": patch
"@graview/guest": patch
---

Security and reliability fixes.

Compatibility: `describeApp` asked as a seat may name fewer rooms; a workflow's model step, another app's shape as a run reaches it (`farAppShapeOf`, which takes the seat as an optional third argument) and the hub's route may offer post-message with fewer rooms, or not at all; `@graview/core` adds one export. Nothing else changes for a host.
