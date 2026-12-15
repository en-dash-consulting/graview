---
id: "6f1d2c84-9a7e-4b52-8c31-2e4f0a9b7d15"
type: "change"
title: "The Graverse app: bookmarks, collections, saved searches and links across apps; then cleanup and plans that change several apps as one piece of work"
slug: "f-graverse-app-and-plans"
intent: "From HQ feature:f-graverse-app-and-plans (FR-247, the Graverse's second pass). What a person keeps across apps is an ordinary Graview app kept in ~/.graview/graverse/, made by the hub: bookmarks of any record in any app (the @* reference), collections, saved searches run again through findEverywhere, and links between records of two apps, on the Graverse page and for an agent through the hub's tools. Cleanup across apps (fix, merge duplicates, bulk-edit) and moves of a kind's records to another app keeping their ids land as ordinary acts in the app that owns each record. A change to several apps is a plan record applied app by app through the universe's write path, resumable, each app's part marked done, failed or pending and taken back alone."
acceptanceCriteria:
  - "The hub makes the Graverse app in Graview's folder on the first keep and registers it as personal (test)"
  - "A found record is bookmarked from the Graverse page and opens in its own app (harness graverse-app)"
  - "A saved search runs again across every app from the page (harness graverse-app)"
  - "A plan applies across two apps, each part an ordinary act of that app (test, harness graverse-app)"
  - "A plan stopped by one app's refusal resumes from that part (test, harness graverse-app)"
  - "One app's part of a plan is taken back alone (test, harness graverse-app)"
  - "A move keeps each record's id, sets the original aside and repoints the Graverse's bookmarks (test)"
  - "An agent reaches all of it through the hub's tools (test, harness graverse-app)"
priority: "high"
tags:
  - "hub"
  - "graverse"
  - "hq:feature:f-graverse-app-and-plans"
source: "Graview HQ feature:f-graverse-app-and-plans"
---
