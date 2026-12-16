---
id: "63c38332-ed64-48e3-8c8f-a55f1565616d"
type: "change"
title: "Graverse plans are safe on a host: a part lands once by its own key, is taken back by its own batch alone, and a call reads within its reach under one admission"
slug: "f-graverse-plans-safe-on-hosts"
intent: "From HQ feature:f-graverse-plans-safe-on-hosts (Cloud's brief b-cloud-2026-12-16-graverse-plans-safe, Graverse step 5 on 0.2.45): security and reliability fixes for plans across apps. A part's status the Graverse app did not keep is carried again and found by the part's key on the next apply; each part carries a stable key and a timed-out part is unknown; taking a part back takes back only that plan's part; a suggested part is withdrawn; a call reads only within the reach it is given; a call is admitted once."
acceptanceCriteria:
  - "A part whose status the Graverse app did not keep is found landed by its key on the next apply, with the batch it made, and made once (test)"
  - "Every try of a part carries its plan's and its part's key; a part whose app answered after the deadline is unknown, stays pending, and lands once when applied again (test)"
  - "Taking a plan's part back takes back only what that plan's part made there, for the same person (test)"
  - "A suggested part is withdrawn from its app's Suggested tray when taken back (test)"
  - "A reading within a narrowed reach keeps only what is kept of those apps, says how many were left out and reads no other app; a change outside it is refused (test)"
  - "A Graverse tool call is admitted once (test)"
priority: "high"
tags:
  - "graview"
  - "hub"
  - "graverse"
  - "hq:feature:f-graverse-plans-safe-on-hosts"
source: "Graview HQ feature:f-graverse-plans-safe-on-hosts"
---
