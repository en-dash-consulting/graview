---
"@graview/graverse": patch
"graview": patch
---

The Graverse page fits a host that is not the local hub. `mountGraverse(root, options)` takes five more options, and a page mounted without them is the page the hub serves: `manage: false` leaves out "Apps on this machine" and asks nothing of `/hub/*`; `kept: false` leaves out "Kept across apps", Save this search, Bookmark and Choose, and calls no Graverse tool; `words` gives the host's own `loading`, `empty` and `unreachable`, said as plain text (`hubClient` takes `unreachable` as its third argument, and `HUB_UNREACHED` is the hub's sentence); and `controls` is a node the page places in a slot after the find box and keeps across every drawing of the index. The page now follows describe's `after` to the end, up to `describeCalls` more calls (64 unless told) and while each call counts something new, so every app gets its counts and recency rather than the first few pages' worth; past it the index says how many apps are not counted yet, with Count the rest. An app whose host facts carry a `folder` (`CloudFacts.folder`) is listed under that folder in its space.

The page's outline goes h1, h2, h3 (the index has a heading of its own, "Every app", for a screen reader), and the hint on moving around the drawing is a landmark of its own, so nothing on the page sits outside one wherever a host mounts it. The Graverse harness holds both with axe, on the hub's page and mounted in a plain element.

Compatibility: no surface changes. `GraverseOptions` gains optional `manage`, `kept`, `describeCalls`, `words` and `controls`; the describe answer and `ReachedApp` are unchanged (`CloudFacts.folder` was already there). A page mounted with none of them draws as before, except that it now asks describe until every app is counted.
