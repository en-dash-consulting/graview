---
"@graview/guest": patch
---

A frame in Nearby's side panel is no longer told half a window as the panel comes to rest. The page takes no pointer while it moves, so what is drawn at the top of the frame left the frame out, and the city fixed beneath the panel was read as held over its top: a frame that sizes itself to the window it is told of dropped to half the panel for a moment and grew back, and on a slow machine was still short when a person looked. While the page takes no pointer, it takes it for the moment what stays put over the frame is looked for, and is put back as it stood.

Compatibility: nothing changes for a host.
