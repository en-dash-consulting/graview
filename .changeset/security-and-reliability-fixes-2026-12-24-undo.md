---
"@graview/core": patch
---

Security and reliability fixes.

Compatibility: ops, primitives, stored formats, the wire and the declaration are unchanged. An undo a store let through before may now be refused, as an `UndoBlockedError` whose check's `reason` is `missing`; no export changes.
