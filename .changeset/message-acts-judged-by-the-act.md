---
"@graview/core": patch
"@graview/pages": patch
"@graview/primitives": patch
"@graview/tools": patch
---

Activity's digest and the routed face's way back tell a message act by the act, not its name. A batch made only of `post-message`, `edit-message` and `remove-message` was left out of Activity by name, and the face offered no "Take back" after any `post-message`, so an app that declares a `message` kind of its own never saw its own posts in Activity and could not take one back from the offer. `foldDigests` takes a third argument, the act a logged op names (`Store.declaredAct`, new: the act as the store holds it, never refused for chat or a module being off), and leaves out only talk in the framework's rooms (`isRoomAct`) and a conversation with the AI; Activity's recent changes and `whileAway` pass it. Held by unit tests of core (`activity-judges-a-message-act-by-the-act`) and of pages (`a-message-act-takes-back-as-the-act-it-is`).

Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged; an app with its own `message` kind lists its own posts, edits and removals in Activity and is offered them back. The JavaScript API: `foldDigests` called without its third argument tells no act as a room's, so a host that folds a log with talk in the framework's rooms passes `(name) => store.declaredAct(name)`.
