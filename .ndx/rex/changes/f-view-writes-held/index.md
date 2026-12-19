---
id: "37328fbf-a781-4df3-b38f-7732e6f16081"
type: "change"
title: "A view's writes are held more closely"
slug: "f-view-writes-held"
intent: "Security and reliability fixes. Where some records of an app are read only by some members, a view changes a record by a person's press or their confirmation. An app whose kind links another app's records is such an app. A script view binds its acts to a press (data-act). A frame view's act is confirmed by the person in the host's own dialog, which says the act and every value it would write. A slider, a number and a date in a view's form run over the range the act's argument declares. A view that presents lists its slides' names in its manifest. graview check and graview view check say which views this reaches, before a person meets it."
acceptanceCriteria:
  - "A script view's act from its code applies where every member sees every record, and needs a press elsewhere, an app with a linked kind included (unit test)"
  - "A frame view's act is confirmed in the host's dialog, modal, keyboard first, closed by Escape, where not every member sees every record, and applies at once where they do (unit tests; the guest harness in three engines)"
  - "A slider, a number and a date run over the declared range of the act's argument; with one end declared a slider runs on from it, and where some records are read only by some members its press is confirmed by the person first (unit tests)"
  - "The host's dialog is the topmost thing on the page until it is answered, and the page stays where it is meanwhile (unit tests; the present harness in three engines)"
  - "What a view keeps between visits is its seat's; a view that names acts where every member sees every record keeps its own (unit tests)"
  - "A slide is said to those presenting together by a name its manifest lists or a record's id, and by its number otherwise (unit test; present-together harness)"
  - "graview check, graview view check and a change's notices name the views that need a press or are confirmed (unit tests)"
  - "The skills and the guest README say the rules and the frame-src a host serves"
priority: "high"
tags:
  - "guest"
  - "core"
  - "skills"
  - "security"
source: "Graview HQ"
---
