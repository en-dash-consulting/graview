---
"@graview/pages": patch
"@graview/primitives": patch
---

Find takes the keyboard in the same keystroke that asks for it: on the pages face ⌘K and `/` show the box and put the keyboard in it, as the scene's Find does, and Search chosen from the one menu does the same, rather than a frame later, when the menu had already given the keyboard back to its control.

Compatibility: nothing a host calls changes; Find has the keyboard in the keystroke that opens it, not a frame later. Ops, stored formats, the wire and the declaration are unchanged.
