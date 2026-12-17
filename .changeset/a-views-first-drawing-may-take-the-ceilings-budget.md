---
"@graview/guest": patch
---

A worker view's first drawing is no longer stopped as slow on a device whose page draws slower than its worker started. The device's pace is read off how long the view's worker took to start, on a thread of its own, while the host draws what the view sends on the page's main thread; where that thread was slower than the start said, a long list's first drawing went past `drawMs` and the view fell back to the app's own page (a changelog of 1,200 releases, on a CPU four times slower). What a view sends before it has answered its first push may now take `drawMs` times the pace ceiling to draw (400 ms by default), as on the slowest device, on a budget of its own; what it draws after is held to `drawMs` as fitted, and is not charged for what the first drawing spent. A first drawing past that is still stopped as slow, and its sentence names the budget: "What it first drew took this page longer than the 400 ms a view's first drawing may take."

Compatibility: a host's `limits.drawMs` now holds a view's first drawing to four times its value; `onFailure`'s detail for a slow first drawing is the new sentence above. Nothing else a host sets or hears changes.
