---
"@graview/core": patch
"@graview/hub": patch
---

Every list of acts now agrees for a seat no room admits: a role's shape, a view's acts, the agent's tools and the acts the hub's route offers each leave out posting, editing and removing a message, and the store answers such a seat's edit or removal by saying no room is open to it. A seat one room admits keeps all three. An app that declares no room, on a host that adds its rooms (`talk`), now names `post-message` among its shape's acts and says `rooms: true`, since `shapeOf` reads both with the host's rooms, and the hub's route finds the host's room acts the same way. `SHAPE` moves to 4, so a kept shape is rebuilt.

Compatibility: an agent's tool list for a seat no room admits has no message acts; every other seat's tools are unchanged. Ops, stored formats, the wire and the declaration are unchanged. A shape kept at `SHAPE` 3 reads as stale and is rebuilt.
