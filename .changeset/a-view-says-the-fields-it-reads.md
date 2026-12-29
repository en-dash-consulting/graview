---
"@graview/guest": patch
"@graview/core": patch
"@graview/skills": patch
---

A view's manifest can list the fields it reads of a kind: `reads: { kinds: ["offer"], fields: { offer: ["label", "stage"] } }`. A record of a kind it lists is handed with its id, its kind, its name and those fields alone, in a worker view's props, a page of `graview.kind`, a frame's push and what a frame's asks read of a record, and only within what the seat sees. A `where` or an `order` on a field it does not list is refused, and the host fills no field it does not list (`data-prefill`). A kind it lists nothing for is handed as before, and a frame whose list names no kind of the app, or is no plain object, is handed every record cut to its id, kind and name. The manifest's check names a kind it lists and is not handed, a field the kind does not have, and a file or a picture it names of a field it does not list; a rename of the kind or the field carries the list in every kept view. The `graview-worker-view` skill says how.

Compatibility: additive. `FrameViewManifest.reads` and `HostView.reads` take `fields`, and a manifest that says it is checked as any other option is.
