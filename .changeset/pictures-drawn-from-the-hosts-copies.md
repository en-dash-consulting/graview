---
"@graview/core": patch
"@graview/guest": patch
"@graview/skills": patch
---

A host that keeps smaller copies of its pictures can serve them to the views that draw them. `HostFiles.picture(href, width)` answers a copy's address and, where the host knows it, what it weighs (`ServedPicture`, `{ src, bytes? }`); a worker or frame view asks it for each picture it draws, at the width it fetches that picture at in device pixels, and fetches the copy, or the original where the copy does not load yet. Only drawing asks: the full-screen viewer, a file link and a download still go where `files.src` says, to the original. The pictures budget counts the copy's bytes, so a view of ten 4 MB phone photographs drawn at 600 pixels and served as 250 KB copies is under it rather than over, and a picture too heavy to fetch is judged by its copy; a headless run (`picture` on its options) reckons alike. A view's definition may say its own `picture`, as it may its `file`; one that says its own `file` is not handed the page's host's copies. `pictureWidthOf` and `pictureNeedOf` (the width a view's pictures are fetched at) are on `@graview/guest/host/views`, so no page carries them up front, and the graview-host-page and graview-view-drawing skills say how a copy is served and counted.

Compatibility: unchanged for a host that answers no `picture`: its views fetch and count each file as before. `HostFiles.picture`, `ServedPicture`, `PictureServedAt` and the two width helpers are new; nothing is renamed or taken away.
