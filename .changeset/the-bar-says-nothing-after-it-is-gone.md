---
"@graview/primitives": patch
---

The bar says nothing into itself after it is gone. A change somebody else made is said aloud a beat after it lands, and a bar taken down in that beat was still written to, which in a test that had already ended threw `window is not defined`. The bar now stops listening when it goes, and what was on its way is dropped.

Compatibility: no surface changes. Ops, stored formats, the wire, the declaration and the JavaScript API are unchanged.
