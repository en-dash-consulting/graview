---
"@graview/core": patch
"@graview/tools": patch
"@graview/primitives": patch
"@graview/pages": patch
"@graview/skills": patch
---

A comment, a room's message or a request to the owners can carry pictures. Paste a screenshot into any composer, drop a photo on it, or pick one with its picture button: each goes to the host's upload as a record's picture field does (`HostFiles.upload`), waits small above the field with a way to take it off, and is posted with the words or alone. The thread shows it small and opens it full size. The framework's `message` kind has an optional `pictures` field, up to `MOST_PICTURES` (10) `FileValue`s, so a picture is seen by whoever may read its message and by nobody else. `post-message` takes `pictures` and no longer needs `body` when it carries one; `edit-message` keeps or takes off the pictures a message carries and adds none; `remove-message` takes them off with the words, and undo puts them back. `keep-ai-turn` takes `askPictures`, kept on what the person asked. A visitor attaches a picture only where the host says the owner allowed it, `talk: { visitorPictures: true }`, and their composer offers no picture button otherwise (`mayAttachPictures` on `@graview/core/rooms`). An agent reads a message's pictures with `get_node`, and `list_conversations` returns the pictures in a conversation with the AI, each an `href` on the host with its name and caption. `planMigration` keeps a picture held for as long as a change keeps its message. `takesPictures` on `@graview/core` says whether a host's files take pictures, and `messageGist` on `@graview/core/rooms` says a message in a line when it has no words.

Compatibility: additive. `pictures` on a message, `askPictures` on `keep-ai-turn`, `TalkOptions.visitorPictures` and `edit-message`'s `pictures` are new and optional, and `post-message`'s and `edit-message`'s `body` are now optional. A message kept before reads as it did. A host whose `files` take no pictures, or that hands none, offers no picture button and sees no change.
