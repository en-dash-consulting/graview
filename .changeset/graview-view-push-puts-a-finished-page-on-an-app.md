---
"@graview/guest": patch
"@graview/ship": patch
"@graview/skills": patch
"graview": patch
---

`graview view push <page.html> --app <address> --manifest <manifest.json>` puts a finished frame view on an app, its home included, as the file it is, so no model has to type its HTML. It is checked as `graview view check` checks it and nothing is sent when that fails (`--declaration <app>` judges the kinds, relations and roles it names here too); then the page and its manifest go to `POST {host}/api/apps/{app}/views`, the route Graview Cloud and `graview serve` both answer, and the command says the page's size against the most the host takes, what the host answered, and where to look. The same name replaces a view and a new one adds it; `--check` keeps nothing. The token is read from `GRAVIEW_TOKEN` or stdin, never a flag, and is never printed; the address `graview serve` printed carries that run's own key.

`graview serve` and `graview preview` answer the route: who may add a view is who may hide and delete one, a page is at most 2 MB, and the whole check is run there whatever the client checked. Both keep what was pushed beside the data, and `graview preview --data` now keeps what was hidden or deleted from the place menu in the same `views.json` `graview serve` does, and `graview preview` draws it where its manifest attaches it. A host of its own turns it on with `hostApi({ frameViews: { store, check, max } })`.

`FRAME_VIEW_OPTIONS` (`@graview/guest/host/views`) is the one list of what a frame view's manifest takes — the home among what it attaches to, the width, heading, height, add forms, roles, slides, what it reads and its pictures — with the words and values a settings form needs, and `checkFrameView` is that list read in order. A frame view's manifest may now say `pictures`, as a worker view's does, and `graview view check` warns of a key nothing reads.

Compatibility: additive on the wire; `/api/apps/{app}/views` answers only where a host passes `frameViews`, which `graview serve` and `graview preview` now do, and `graview preview` answers the rest of the host API with it. `checkFrameView` now also refuses a frame view's manifest whose `reads` is not two lists of names or whose `pictures` names what the app has not got; neither was read before; and `heading` on a frame view of one record is refused whatever else the manifest says. Stored formats, ops and the declaration are unchanged.
