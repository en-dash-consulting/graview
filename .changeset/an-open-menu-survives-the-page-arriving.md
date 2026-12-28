---
"@graview/react": patch
"@graview/pages": patch
"@graview/embed": patch
---

An app menu, the inbox or any panel open while the routed page is still arriving stays open once it arrives. The page moved into the one face then, and a browser that moves an element by taking it out of the page closed what stood open in it without telling its owner: the menu's button still said open, the panel was nowhere, the keyboard fell to the page's body and the next press did nothing. What stood open in the top layer under a moved page is shown again after the move, before the keyboard goes back into it, a panel the browser closed that is in the page again while its owner says open is shown again, and one that cannot be shown again is closed, its button told and the keyboard back on it.

Compatibility: additive. `keepTopLayerAcross(subtree, move)`, `TOP_LAYER_KEPT` and `TOP_LAYER_LOST` are new on `@graview/react` and `@graview/react/provider`.
