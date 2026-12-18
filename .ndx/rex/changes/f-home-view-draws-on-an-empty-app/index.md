---
id: "47e60fe5-9e4b-4931-80f4-6a4fa4bd7683"
type: "change"
title: "A home view draws on an app with no records, and describe_place names the view that draws the home"
slug: "f-home-view-draws-on-an-empty-app"
intent: "From HQ feature:f-home-view-draws-on-an-empty-app. A frame view put on the home of an app with no records is applied, but the home shows \"Nothing here yet.\" and describe_place answers drawnBy \"derived\" with no mention of the view; once a record exists, describe_place still answers drawnBy \"blocks\" and lists the block home's parts. packages/pages/src/page-home.tsx draws a home view only when `anything` is seen; a view the host keeps of the home draws on an empty app too (a design may have its own empty state), the way in kept for a home of blocks. packages/core/src/document/describe-place.ts answers view:<name> for a host-kept view attached to the home, ahead of app.home blocks. Also: the home's \"Original\" link under a home view is drawn only for a seat that may change the app."
acceptanceCriteria:
  - "On an app with no records, a host-kept home view draws on the routed home (jsdom unit test, failing first)"
  - "describe_place answers drawnBy view:<name> for a home a host-kept view draws, with records and without (unit test, failing first)"
  - "A home of blocks on an empty app still opens on the way in (existing tests hold)"
  - "The Original link is not drawn for a seat that cannot change the app (unit test)"
priority: "high"
tags:
  - "pages"
  - "core"
  - "hq:feature:f-home-view-draws-on-an-empty-app"
source: "Graview HQ feature:f-home-view-draws-on-an-empty-app, brief:b-framework-2026-12-18-frame-views-and-sites"
---
