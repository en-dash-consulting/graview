---
id: "54eb26c0-f8c1-4b59-82f9-20c1c9587884"
type: "change"
title: "0.3.12: A page opens on the copy it kept and fetches only what changed since, and a page coming back after a gap is sent only what it missed."
slug: "release-0-3-12"
intent: "What 0.3.12 shipped, recorded after the release from its entry in apps/site/releases.json: #1031; batch #1032. Tracked on Graview HQ as feature:f-page-keeps-its-copy and feature:f-reconnect-sends-missed-ops."
acceptanceCriteria:
  - "**A page opens on the copy it kept**, one per app and person, and asks only for the changes since: an app of 400 records with a day's changes reopens with about 5 KB instead of 68 KB gzipped."
  - "**It draws from the copy only once the server says the copy holds**, so nobody is shown anything their whole open would not show them."
  - "**A page coming back after a gap is sent only what it missed.**"
  - "**Anything doubtful opens whole, as before**: a role or a sight that changed, a hidden field, a record leaving sight, another person on the same browser, an app that changed, or a copy more than 300 changes behind."
  - "**Signing out drops the copy in every tab.**"
shippedIn: "0.3.12"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.12"
---
