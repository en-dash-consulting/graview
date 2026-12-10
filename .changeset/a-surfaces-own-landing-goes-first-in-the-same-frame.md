---
"@graview/react": patch
"@graview/pages": patch
---

Escape out of editing a message leaves the keyboard on the message, not on its Reply button. The message put the keyboard back on itself a frame after its edit field closed, and the rule that keeps the keyboard off `<body>` (`useTheKeyboardLandsSomewhere`), asked for a frame by an Enter a moment before, could come due in the same frame first, find the keyboard on nothing and land it on the message's first control. Now the message lands it in the same commit that closes the field, on its own element rather than the first element in the document with its id, and the rule asks after a frame rather than in it, so a surface that lands the keyboard itself in that frame goes first. Held by a unit test of react (`the-keyboard-always-lands-somewhere`, "lets a surface's own landing in the same frame go first") and by the rooms harness's `keyboardOnly`.

Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, derived tool names and input schemas, and the JavaScript API — unchanged. Where nothing else moves the keyboard, the rule lands it where it did before, a task later.
