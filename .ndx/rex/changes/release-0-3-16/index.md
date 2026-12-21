---
id: "f6bf95e7-075f-43c0-a8a4-f2517cb8f2a6"
type: "change"
title: "0.3.16: A change costs what it touches, so a large app acts and previews in milliseconds; a count says how many a seat sees; and a view of many is told where it was cut."
slug: "release-0-3-16"
intent: "What 0.3.16 shipped, recorded after the release from its entry in apps/site/releases.json: #1055, #1058, #1053, #1056 and #1057; batch #1059. Tracked on Graview HQ as feature:f-store-and-wire-split-by-concern, feature:f-live-write-costs-what-it-touches, feature:f-guest-views-know-the-cut, feature:f-sighted-count and feature:f-storage-port-as-code."
acceptanceCriteria:
  - "**A change costs what it touches, not the whole app.** At 1,000,000 records an act went from about 330 ms to about 6 ms, and a preview from about 10 s to about 7 ms."
  - "**A count says how many records a seat sees, and when it is \"at least\".**"
  - "**A view of many records is told the total and where it was cut, and can ask for more.**"
  - "**A storage port a host can implement and test.**"
  - "**The store and the live wire are reorganized for the work ahead.**"
  - "**A hosted page carries 13.3 KB more up front (4.6 KB more gzipped).**"
shippedIn: "0.3.16"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.16"
---
