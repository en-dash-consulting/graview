# Resolving a thread

Threads pile up. A thread is a message and the replies under it, in a room
for the whole app or in a record's thread, and somebody may resolve it
once it is settled.

## Who may

Whoever began the thread, a role the room lets moderate (`moderate`, the
roles that may remove anybody's message there), and the host's own seat.
Anybody else is refused. Declare `moderate` on a room where somebody should
tidy what others began:

```ts
rooms: {
  household: { title: "Household", moderate: ["keeper"] },
}
```

## What it does

- `graview:resolve-thread` with any message of the thread keeps
  `resolvedAt` and `resolvedBy` on the message it began with;
  `graview:reopen-thread` takes them off. Both are on that message's menu,
  and an agent's tools where its seat may use a room.
- A resolved thread folds into "N resolved" at the foot of its room,
  opened in place. It leaves the unread count and the bell; nothing of it
  is deleted, and undo takes a resolve back.
- A new reply reopens it, in the same change as the reply.
- A request or a report to the owners (`to: "owners"`) is never resolved:
  its status says where it stands (`graview:set-request-status`).

The names are the framework's own form, so an act of your app named
`resolve-thread` stays yours. Read a thread's state with `isResolved` and
who may with `mayResolve`, both on `@graview/core/rooms`.
