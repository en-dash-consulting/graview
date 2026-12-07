---
id: "f53ddcae-e537-4963-b0c1-946b52b14901"
type: "change"
title: "A view can use the app's brand font: a face named by family alone, an uploaded font as its source, and the @font-face docs match the host"
slug: "f-view-brand-fonts"
intent: "From HQ feature:f-view-brand-fonts (request:views-cannot-load-brand-fonts, 2026-12-04): (1) brand.views.fonts [{family}] by family alone fails the schema (src required), and with src set to the family it is refused as not served though it is listed; (2) a view's own top-level @font-face whose srcs are base64 data: fonts is refused (view-font-face-host) though the authoring guide promises it is kept, up to 50 KB a face; (3) no route to a face outside the served list. Framework half: accept a face by family alone when the host serves that family; reconcile the guest host and the guide on a view's own data: faces (load them as documented, or stop promising it); let src be an uploaded asset path (/graview/assets/...). Cloud's half: the faces it serves."
acceptanceCriteria:
  - "set-brand with views.fonts [{ family }] naming a family the host serves is accepted and the face is lent to views (unit test)"
  - "A view's own top-level @font-face with data: srcs within the per-face limit is loaded, or the guide and the refusal say the same thing (unit test and skill text agree)"
  - "A brand font whose src is an /graview/assets/ path is accepted and lent to views (unit test)"
priority: "medium"
tags:
  - "guest"
  - "brand"
  - "views"
  - "cloud"
  - "hq:feature:f-view-brand-fonts"
source: "Graview HQ feature:f-view-brand-fonts"
---
