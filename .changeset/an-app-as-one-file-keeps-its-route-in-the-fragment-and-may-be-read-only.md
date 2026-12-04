---
"@graview/core": patch
"@graview/tools": patch
"@graview/primitives": patch
"@graview/pages": patch
"@graview/embed": patch
"@graview/skills": patch
---

An app shipped as one HTML file can keep its page in the address's fragment and be mounted read-only. `mount`'s `routing: "hash"` is for a page that is the app but answers one address only, a file opened from disk or an export on a static host: the one face stands against the window as it does under `routing: "address"`, with the hosted page's margins, rather than held to a box, and the routed face keeps its path after the `#` (`errands.html#/tasks/t1`). A link inside the app is `#/…`, each page is a step Back undoes, a reload opens where the reader was, a `path` the host gives is written into the fragment when it names none, and nothing of the address outside the fragment is touched. `@graview/embed/pages` takes it too, and `PagesApp` takes `hash` for the same router. `mount`'s `readOnly: true` opens the store it makes from `app` read-only (`StoreOptions.readOnly`): every call is refused, by anybody, with a refusal that says `readOnly` and needs no role; no act is offered to a seat or a worker view, whose `props.acts` is then empty so its own `data-act` buttons can hide; and `apply`, `undo`, `applyPrimitives`, `append` and `setEnabledModules` throw. The faces draw no act, add form or field to edit, no field to write a message in and no Talk, no repair on the problems page, and no drawing on a plan, and say nothing in their place: no act struck through, no "Nothing you may do", no refusal when a calendar entry is dropped, and no way in where a host passes `signIn`. A host that granted every act to a role nobody holds, to the same end, drew each act to be refused.

Compatibility: additive. `routing: "hash"` and `readOnly` on `mount` and `@graview/embed/pages`'s `mount`, `StoreOptions.readOnly` and `Store.readOnly`, `Refusal.readOnly` and `PagesAppProps.hash` are new and optional; a host that passes none of them sees no change.
