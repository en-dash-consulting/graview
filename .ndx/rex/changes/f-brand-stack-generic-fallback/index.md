---
id: "374914da-219e-47bf-8367-9b0444644545"
type: "change"
title: "A brand's face named alone falls back to its generic family"
slug: "f-brand-stack-generic-fallback"
intent: "A brand font given as just one family has a generic family to draw in while it loads, without the stored brand being rewritten."
acceptanceCriteria:
  - "typographyOf adds sans-serif to a body, the body's generic (else sans-serif) to a display, and monospace to a mono that names no generic family (unit)"
  - "A stack that already names a generic family is unchanged (unit)"
  - "The theme's sheet writes a brand of only Montserrat as Montserrat, sans-serif (unit)"
  - "The stored document and brand are not rewritten (unit)"
priority: "medium"
tags:
  - "core"
  - "theme"
  - "hq:feature:f-brand-stack-generic-fallback"
source: "Graview HQ feature:f-brand-stack-generic-fallback"
---
