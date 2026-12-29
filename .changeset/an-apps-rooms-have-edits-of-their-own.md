---
"@graview/core": patch
"@graview/skills": patch
---

An app's rooms have edits of their own, and a change says what it did to them (Graview HQ feature:f-rooms-edit-ops-and-diff). `editDocument` takes `add-room`, `set-room` (only the parts to change, `null` taking one away, the room kept under its address word so what was said in it stays) and `remove-room`, each judged as `graview check` judges rooms and refused for an error it made. `diffDocuments` says a room added, changed or taken away however the change was made, and a room taken away makes the change breaking, as what was said in it goes too (`removedRooms`). The graview-chat skill says the three edits.

Compatibility: three new edits, refused by a build before them as edits it does not know; `DocumentDiff` gains `removedRooms`, and a change that takes a room away is now `breaking` where it was not, so a host asks before it applies one.
