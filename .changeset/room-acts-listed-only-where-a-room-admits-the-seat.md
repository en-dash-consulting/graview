---
"@graview/hub": patch
"@graview/guest": patch
---

A seat no room admits is no longer told it may post: the acts each role may run in an app's kept shape (`shapeOf`'s `sights`, and so `shapeSeenBy` and `describe_universe`), and the acts a view is handed (a frame view's pushed `acts`, a worker view's `workerViewProps(...).acts`), leave `post-message`, `edit-message` and `remove-message` out for a seat whose roles no room is open to, and keep them for a seat one room admits. `shapeOf` takes the host's `talk` (`{ talk }`), so the rooms a host adds count as the store counts them, and the hub's own route passes its store's.

Compatibility: a role's or a view's list of acts may be shorter by the room acts, for a seat no room admits; a host that adds rooms with `talk` and keeps shapes passes the same `talk` to `shapeOf`, or a role only the host's rooms admit is named no room act; `SHAPE` is 3, so a shape kept before is read as stale (`shapeRead` answers null) and rebuilt once. Nothing else changes for a host.
