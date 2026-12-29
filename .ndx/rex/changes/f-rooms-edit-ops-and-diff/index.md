---
id: "4599cd8e-4fa6-4047-9b7e-c202c3e1b62e"
type: "change"
title: "An app's rooms have edits of their own (add, change, remove a room) and the change says what it did to them"
slug: "f-rooms-edit-ops-and-diff"
intent: "add-room, set-room and remove-room edit an app's rooms by address word, judged as the checker judges rooms, and a rooms change previews with sentences of its own; a room taken away is breaking."
acceptanceCriteria:
  - "add-room adds a room for the whole app or a thread on a kind, and the app compiles (unit)"
  - "set-room changes only the parts it names, null taking one away, keeping the room under its address word (unit)"
  - "A room the checker would refuse, one already there and one there is none of are refused (unit)"
  - "diffDocuments says the edit's sentence of a room added or changed, and the same of a JSON patch on rooms (unit)"
  - "A room taken away is breaking and listed in removedRooms (unit)"
  - "A room is the owner's to change: an editor's add-room, set-room or remove-room is refused (unit)"
priority: "high"
tags:
  - "core"
  - "document"
  - "edits"
  - "rooms"
  - "hq:feature:f-rooms-edit-ops-and-diff"
source: "Graview HQ feature:f-rooms-edit-ops-and-diff"
---
