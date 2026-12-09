---
id: "63523279-6164-432b-9373-b64147f5d390"
type: "change"
title: "A view's served brand font carries its weights and italics, and the checker warns a frame view it isn't lent"
slug: "f-view-served-font-weights-and-frames"
intent: "From HQ feature:f-view-served-font-weights-and-frames (left from f-view-brand-fonts, 0.2.32): a face named by family alone always asks the web-font service for weights 400-700 and no italic, whatever the brand's weight and style say; and a frame (sandboxed iframe) view is told at runtime the face is not lent (face-not-lent) while graview check says nothing."
acceptanceCriteria:
  - "The served font link asks for the weights and italics the brand's typography names (unit test on the link)"
  - "graview check (and graview view check) warns a frame view that names a brand face it will not be lent, with the fix"
priority: "medium"
tags:
  - "guest"
  - "embed"
  - "check"
  - "hq:feature:f-view-served-font-weights-and-frames"
source: "Graview HQ feature:f-view-served-font-weights-and-frames"
---
