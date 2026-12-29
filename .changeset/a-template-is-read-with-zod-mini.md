---
"@graview/core": patch
---

A template's shape is built with the framework's zod/mini, as the document format's is, rather than with classic zod. It was the one classic schema the names Cloud's worker imports reached, and one is enough to keep classic zod's methods and the JSON Schema writer every classic schema carries: the worker comes to 1,962,969 bytes minified and 671,642 gzipped, 66,130 and 19,281 fewer, and a test holds it to carrying none of classic zod. A template reads, refuses and says why exactly as before.

Compatibility: the template format, its findings and every check code are unchanged. `TemplateSpec` from `@graview/core/document` is now a zod/mini schema: `parse` and `safeParse` read as before, and a host that chained classic methods on it (`.optional()`, `.array()`) wraps it with zod's functions instead (`z.optional(TemplateSpec)`).
