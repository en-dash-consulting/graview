---
"@graview/guest": patch
---

A frame view may ask the page to scroll to one of its own parts, on a person's press: `guest.scrollTo(element)`, or `guest.scrollTo({ top })` in the frame's own pixels, for an in-page link or a tour's next step. A page that scrolls inside itself goes there first; then the host scrolls whatever scrolls the frame — the window on a page, the side panel at Nearby, the box it is embedded in — so that part stands at the top of what is seen, under the one bar, and never past the frame's own box. A frame as tall as the window (`height: "window"`) scrolls itself, and is answered that it was done. With nothing pressed it answers `no-press`, and nobody is asked: a scroll is no change, and the dialog an opening is put to a person in is no place for one. `graview view check` makes the call once with a press and once without.

Compatibility: additive. The host's hello lists `"scroll"` among its `asks`; on an older host `guest.scrollTo` answers `unsupported` at once. New: `Guest.scrollTo`, the `scroll` request in `GuestRequest`, and `"scroll"` in `GUEST_ASKS`.
