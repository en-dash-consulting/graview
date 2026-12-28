---
id: "ae31ced8-faae-47ca-bd50-c096627f3912"
type: "change"
title: "Security and reliability fixes for a seat served through the storage port"
slug: "fix-port-judges-days-in-the-apps-zone"
intent: "Security and reliability fixes: a seat served through a storage port is judged on the app's day, as the memory store judges it, whatever zone the machine runs in."
acceptanceCriteria:
  - "A restricted seat's list, count and records read alone through the memory and SQLite ports equal the memory store's on both sides of the app's midnight, for an app with a zone and one with none, with the runtime in UTC, Pacific/Auckland and America/Los_Angeles (unit)"
  - "A port opened with no clock of the host's judges on the machine's, as the memory store does (unit)"
  - "An open list through either port next turns where the memory store says the seat's answers next flip, and is read again then (unit)"
  - "Each zone claim failed when run against the code before this change (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "sight"
source: "Follows #1175"
---
