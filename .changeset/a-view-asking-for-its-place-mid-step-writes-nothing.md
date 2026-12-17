---
"@graview/pages": patch
---

A worker view that asks to keep its place (`graview.here`) while the face is on its way to another page writes nothing onto the page being left. A press that opened a record and asked for a place in the same breath wrote the place onto the page it left, as a new entry over the step the person had just taken. Now the face waits until it is drawn at an address before it writes from there. And a view's waiting place is written before every step the routed face takes, including a step an embed's host steers (its own bar, a `path` it hands back) and the one face's own, so the entry they leave says what was last typed too.

Compatibility: nothing a host or a view calls changes. A worker view's place is held around everything `PagesApp` draws in its router, where it was held around its pages alone; `PagesRoutes` drawn by itself holds its own as before.
