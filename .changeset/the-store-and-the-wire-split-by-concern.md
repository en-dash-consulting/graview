---
"@graview/core": patch
"@graview/ship": patch
---

The store and the live wire are written in modules by concern, so the work on larger apps can change one concern without touching the rest: `Store`'s methods in `store/` (acts, preview, writes, limits, undo, sync, rules, sight, the log and the rest), still one class, and the live protocol's shapes, copies, presence, batches, wire and sockets in `live/`. Nothing behaves differently, and every export keeps its name and entry; the store's declarations no longer list its private members' names.

Compatibility: none: modules moved, nothing a host reads changed. `Store`'s declarations no longer name its private members, so a type check compares a `Store` by its public members alone.
