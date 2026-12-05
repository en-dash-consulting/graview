---
"@graview/core": patch
"@graview/studio": patch
"@graview/ship": patch
"@graview/tools": patch
"@graview/guest": patch
"@graview/primitives": patch
"@graview/hub": patch
"@graview/skills": patch
---

A sight can bind the app's owner. A host shows its owners, the seat holding the `owner` role, every record, and sights add up, so a sight that kept a kind to each seat's own kept nothing from the owner: in a gift exchange the organizer who takes part could find every match their agent drew. `owner: "bound"` on a sight holds the owner, and an agent acting for them, to it: on the kinds it names the owner is shown a record only by a sight that says `owner: "bound"`, whatever other sight names them, and never for having made the record. Every other seat reads it as any sight, and the host's own seat (the system) is never bound. It holds wherever sight already does: `sees`, `seenBy`, the served state, `since`, live, the export, Find and search, an agent's tools, the pages, their counts and what a view is told it cannot see. An owner may not act on a record they may not see, as on one that is not there; the host's seat still may. A change withheld from a seat no longer names, in its reads and writes, the records it touched only through what is kept, and an act's answer says no id it minted for a record its seat may not see, so a withheld draw does not say who gives to whom. One who keeps the app changes or removes somebody else's telling only where they may see what it is about. `graview check` says for each sight whether the owner is bound: `sight-binds-the-owner` (a note), `sight-owner-exempt` where a sight names the owner and keeps a kind in part but does not bind them (a note for a sight for everybody), and `sight-skips-a-bound-owner` where a sight names the owner on a kind another binds without binding them itself. A document's sight takes `owner: "bound"`, and the studio keeps it. Held by unit tests of the core, ship, tools, pages and studio (`an-owner-bound-by-sight-sees-only-what-it-admits`).

Compatibility: additive. A sight's `owner` is new, in the declaration and the document format; without it nothing changes. `ownerBoundKinds` and `sightReaches` are new on `@graview/core`. Three check finding codes are new. A withheld op's `reads` and `writes`, and an answer's, keep only the ids its served primitives touch; an answer's `minted` holds no id of a record its seat may not see. The wire, stored formats, ops and primitives, and derived tool names and input schemas are unchanged.
