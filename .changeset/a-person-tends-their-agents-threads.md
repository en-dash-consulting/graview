---
"@graview/core": patch
"@graview/pages": patch
---

A person can resolve, archive and remove the chat threads and messages their own agent posted, in a room they do not moderate. An agent's message keeps whom it was said for (`onBehalfOf`, from the principal's `onBehalfOf` the host sets: the same link a persona's owner and claim read), and that person tends it as the agent could, never editing its words. Archiving a thread (`graview:archive-thread`, `graview:unarchive-thread`) sets the whole thread aside, kept whole and undoable: it leaves the room's open threads and unread counts, folds under "N archived", and a new reply brings it back. Visitors, people on a link and another person's agent gain nothing.

Compatibility: a room's thread acts gain two in the framework's own form (`graview:archive-thread`, `graview:unarchive-thread`); a message keeps three optional fields more (`onBehalfOf`, `archivedAt`, `archivedBy`). `mayRemove` and `mayResolve` also answer yes to the person an agent's message was said for.
