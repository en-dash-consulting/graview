---
"@graview/guest": patch
---

A frame view reads records of another app as its seat does, as a script view already did. `mountGuestView` takes `linked`, the page's reader for its viewer (`linkedReads(host, viewer).read`, read on every push), and `guestView` and `registerFrameView` pass the provider's `linkedReads` for the seat the frame is drawn for, never another's. A relation to another app's kind in the frame's `reads.edges` hands each record it links in `props.linked`, with an edge to it: the record as its own app tells the viewer, `{ denied: true }` where they may not open that app, or `{ unread: true }` until it is read, pushed again once it is. The frame's client reads them with `guest.linked(node, relation)`. A frame's records now carry their computed values beside their fields, as a worker view's do, a link to another app walked through the same reader. `checkFrameView` no longer refuses a relation to another app.

Compatibility: `MountGuestViewOptions.linked` and `Guest.linked` are new and optional; a host that passes no reader sees its frame views hand every far record as not read, as before. A frame's records gain their computed values as keys beside their fields; nothing it was handed before is taken away. The frame client's text changed, so a host that names `GUEST_CLIENT_SHA256` in a frame's policy takes the new hash from this version.
