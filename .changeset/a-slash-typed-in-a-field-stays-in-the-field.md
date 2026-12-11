---
"@graview/primitives": patch
"@graview/pages": patch
---

A slash typed in a field stays in the field, wherever the field is drawn. `/` opens Find only when the keys are writing nowhere, and both Find boxes, the scene's and the pages face's, asked `document.activeElement` whether they were. A worker view draws in a shadow root, so its focused field left the shadow host as the active element, and a guest's frame left the `<iframe>`: neither looked like a field, and a date or a path typed there lost its slash to Find. Both now read where the key was typed from the event's composed path, and count a frame that holds the keyboard as writing. ⌘K and Ctrl+K still reach Find from inside a field. `keysAreWriting(event)`, on `@graview/primitives` and `@graview/primitives/pages`, says whether a key is being typed somewhere.

Compatibility: unchanged; `keysAreWriting` is new.
