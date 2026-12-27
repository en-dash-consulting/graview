---
"@graview/core": patch
"@graview/react": patch
---

Security and reliability fixes. A seat's view (`store.seenBy(principal)`) changes the app only by that seat's own acts, and a page tells its store to read linked records again on the store itself.

Compatibility: breaking for a host that calls on a seat's view what only the host does to its store — `append`, `receive`, `adopt`, `rebase`, `compact`, `fill`, `notify`, `setEnabledModules`, `tick`, `tickSight`, `sweep`, `reread`, `applyPrimitives`, `previewUndo`, setting a property on the view, its graph or its log, or a write of its graph (`begin` and `preview` with it) — or that acts there, previews, or asks `permits`, `wouldDo`, `wouldChange`, `mayUndo`, `mayPropose`, `missingFor`, `resolveRef`, `sees` or `judgedAs` as a seat other than the view's own or an agent acting for it: each now throws, and is asked of the store itself. An agent that names nobody it acts for, acting through a seat's view, acts as itself where it names no role the seat lacks and the seat is a member's own, and otherwise for that seat. Another seat's view taken from a seat's view is served what both may see, and another seat's person is named only where the view's seat sees that record. A judged view's graph tells its subscribers each change as the seat is served it. A view's `graph` is no longer the store's own `Graph` object while nothing is kept from the seat; it reads the same.
