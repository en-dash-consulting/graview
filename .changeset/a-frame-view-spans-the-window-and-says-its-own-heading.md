---
"@graview/guest": patch
"@graview/core": patch
"@graview/react": patch
"@graview/skills": patch
---

A frame view can span the window, draw its own heading and leave off the add form, as a script view can. A view drawn in a sandboxed frame stood only in the page's column, under its place's title, count and list link, and over the kind's add form, while a script view could say `bleed: "full"` and `heading: "own"`. `guestView` now takes `bleed`, `heading` and `create`, and sets the same marks a script view's manifest sets, so the pages face honors both kinds of view the same way. A host that keeps a frame view by a manifest registers it with `registerFrameView(views, { url, manifest })` (`@graview/guest/host`): `attach` is a kind or `"home"`, so a frame view can be the home's body too. `checkFrameView` (`@graview/guest/host/views`) judges that manifest in the same sentences as `checkManifest`. A script view's manifest and a frame view's both take `create: false`, the word a lens uses: the view's place ends with none of its kind's add forms, and the kind's list and the bar still offer them. Only a view that is a place, with a title and cardinality many, may say it. A template's `frameViews` take `bleed`, `heading`, `create` and `flows`, and `graview check` on a template refuses `heading`, `create` or `flows: false` on a frame view that is not a place.

Compatibility: additive. `GuestViewOptions.bleed`, `.heading` and `.create`, `WorkerViewManifest.create`, `registerFrameView`, `checkFrameView`, `placeProblems`, `markViewPlace` (`@graview/react`) and the `FrameViewManifest`, `FrameViewDefinition` and `ViewPlaceMarks` types are new; a view that says none of them is drawn as before.
