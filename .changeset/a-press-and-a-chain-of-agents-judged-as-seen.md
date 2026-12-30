---
"@graview/core": patch
"@graview/guest": patch
"@graview/pages": patch
"@graview/skills": patch
"@graview/tools": patch
---

Security and reliability fixes to how a view's press is judged, to how a seat that acts for another is judged, and to the computed values and sentences a view that lists the fields it reads is handed. `graview check` warns of a grant whose `except` names an act the framework gives every seat it lets in, such as a room's or a conversation with the AI's, which no grant of the app's keeps out (`grant-except-framework-act`). A change that removes a kind or an act says which acts a grant no longer keeps out. `graview view check` warns of a computed value a frame view lists in `reads.fields` without the fields it is worked out from (`frame-reads-computed-unread`).

Compatibility: additive. `chainOf`, `personOf`, `anyInChain` and `MOST_AGENTS` are new on `@graview/core`, `computedSays` on `@graview/core/blocks`, and `ComputedOn.says` on `@graview/guest/host/views`; the check codes `grant-except-framework-act` and `frame-reads-computed-unread` are new. A `ComputedOn` a host builds itself rather than with `computedOn` says `says`, or a view that lists a kind's fields is handed none of that kind's computed values.
