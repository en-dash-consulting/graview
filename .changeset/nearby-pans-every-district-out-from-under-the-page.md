---
"@graview/layout": patch
"@graview/react": patch
"@graview/pages": patch
---

At Nearby a hand pans every district out from under the page. The page beside the city stands over the Scene without taking room from it, so the camera reached as if the whole window were the city's: with the camera closer than the city fits, a district under the page, or past the window's edge on the far side of it, could not be panned into the part the page leaves. The one face now tells the Scene that part (beside the page, under the bar and above the level control at a desk; above the sheet on a phone), and the camera reaches every edge of the city into it. A district's name a pan left cut by the window's edge is placed again beside its district, rather than held where it stood. With the page beside it, a city that already fits its side is pushed past it by a little less than before: the way over the edge a hand may take it is a share of the side, not of the window. At the City and on the page, and in a Scene with no page beside it, the camera reaches as it did.

Compatibility: `Scene` takes `seenPart`, a function that answers the part of the window a reader sees the scene in (a box in the window's coordinates, or null), asked each time a hand pans; unsaid, nothing changes. `cameraLimit`'s `visible` may say where that part stands (`x`, `y`, from the box's corner); unsaid, the corner, as before.
