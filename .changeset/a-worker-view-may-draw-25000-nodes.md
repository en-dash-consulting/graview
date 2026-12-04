---
"@graview/guest": patch
"@graview/skills": patch
---

A worker view too large to draw in full keeps the page usable, and may draw 25,000 nodes at once by default, up from 5,000. Past `maxNodes` the view used to be stopped and its plain face drawn. Now what it drew up to the cap stays drawn and usable, what it drew past the cap is left out, and a notice above it says the view is too large to show in full. The notice goes once everything the view draws fits again, and `onProblem` hears the new code `view-too-large`. Every text node counts toward the cap, so 5,000 stopped a list of about 1,500 rows; the cap was a round guard, not a measurement. What keeps a large view from holding the page up is its time (`pushMs`, `drawMs`), which is unchanged. A view that takes out what it drew and draws anew in one batch at the cap now draws the new: what it took out no longer counts. A host still sets its own cap with `limits.maxNodes`. A headless run (`graview check`, a proposed view) still says a view that draws past the cap.

Compatibility: `WorkerViewFailure` no longer has `"nodes"`: a view past `maxNodes` is not stopped, so `onFailure` never hears it; count `onProblem`'s `view-too-large` instead. A view that drew between 5,000 and 25,000 nodes is now drawn.
