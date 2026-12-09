---
id: "d74fed78-824f-4a88-8ce2-e4982920b497"
type: "change"
title: "Folding a request into a shipped feature reopens it at building"
slug: "f-fold-reopens-shipped-feature"
intent: "From HQ feature:f-fold-reopens-shipped-feature: in the Software Factory starter, fold-into on a feature whose stage is shipped only left a rule flagging it, and people filed a duplicate feature instead. The act language already sets a field on the record an act connects (setsOther, an expression read on that record), so the starter's fold-into sets the feature's stage to building when it is shipped and leaves it otherwise; the published-notes rule stops calling a reopened feature's release untrue."
acceptanceCriteria:
  - "Folding a request into a shipped feature leaves that feature at building, in the one act (starter unit test)"
  - "Folding a request into a considering, planned or building feature leaves its stage unchanged (starter unit test)"
  - "The release that shipped a reopened feature is not flagged by notes-tell-the-truth, and a published release listing a planned feature still is (starter unit test)"
  - "The starter's readme, the graview-software-factory skill and the dev-sync add-on describe fold-into as it now behaves"
priority: "medium"
tags:
  - "core"
  - "skills"
  - "hq:feature:f-fold-reopens-shipped-feature"
source: "Graview HQ feature:f-fold-reopens-shipped-feature"
---
