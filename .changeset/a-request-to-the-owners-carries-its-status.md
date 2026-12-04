---
"@graview/core": patch
"@graview/pages": patch
"@graview/guest": patch
"@graview/skills": patch
---

A request to the owners carries where it stands, and the host can hide a message in the owners' room. In a room to the owners (`to: "owners"`, the standard `owners` room among them), the host's own seat or the app's owners run `set-request-status` with a message and `open`, `planned` or `done`: the status is kept on the message the thread began with (`status`), whichever of its messages was named, and Talk draws it on the conversation's row and beside the request, to whoever asked and to the owners. `hide-message` holds back a message there (`hidden`): whoever said it and the owners are no longer served it, its unread count and its notices go with it, and whoever said it can no longer edit it; the host's seat still reads it, and shows it again with `hidden: false`. A status named on a reply is kept where the thread's readers see it begin. A visitor or a member who is not an owner is refused both, and neither is offered among an app's acts or an agent's tools. A sight may now leave out records by a field's value (`Sight.unless`), which is how the owners' room keeps a hidden message from everybody. With the 0.2.25 batch together, a hosted page carries 2.1 KB more up front (2,039 / 619 B minified and gzipped, measured against main), the same handed a compiled app.

Compatibility: an app that declares its own act named `set-request-status` or `hide-message` is now refused by `ai-act-taken`; rename it. Otherwise additive: two acts every app with talk is given (`set-request-status`, `hide-message`, in `AI_ROOM_ACTS`), two optional fields on the `message` kind (`status`, `hidden`), the `Sight.unless` key, and `SET_REQUEST_STATUS`, `HIDE_MESSAGE`, `REQUEST_STATUSES`, `REQUEST_STATUS_LABELS` and the `RequestStatus` type on `@graview/core/rooms`.
