---
id: "ab529769-79fe-4800-83b3-845de93ee1b7"
type: "change"
title: "0.3.14: A big app trims its history in a fraction of the time and stays quick while others work in it, and the Graverse says what its lines join and draws at once."
slug: "release-0-3-14"
intent: "What 0.3.14 shipped, recorded after the release from its entry in apps/site/releases.json: #1041, #1042, #1043, #1044 and #1045; batch #1048. Tracked on Graview HQ as feature:f-large-apps-framework (phase 1; it continues in 0.4), feature:f-hq-feels-laggy, feature:f-graverse-legible, feature:f-large-app-suite, feature:f-bar-search-corner-cases, feature:f-verify-on-github-downloads-retry and feature:f-host-window-rereads-bounded."
acceptanceCriteria:
  - "**A big app trims its history in a fraction of the time.** Saving a checkpoint costs what changed, not the whole app: on an app of 20,000 records, a checkpoint went from 11 seconds to 0.2."
  - "**A change someone else makes redraws only what it reaches.**"
  - "**The Graverse is calmer and says why its lines are there.**"
  - "**The Graverse draws at once, then again from where you left it.**"
  - "**The bar's search keeps what you typed**, however fast you type and wherever the page's address is kept."
  - "**A link to a host's record past the first 500 is read again within a bound**, and reads by its name right after a publish."
  - "**A hosted page carries 9.0 KB more up front.**"
shippedIn: "0.3.14"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.14"
---
