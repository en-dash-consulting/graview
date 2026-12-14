---
id: "3e887dfc-36d4-47fe-88cc-9423ffad23b1"
type: "change"
title: "A host can serve a view's pictures as sized copies: a picture fetch apart from the viewer and downloads, and a budget that counts the copy"
slug: "f-view-pictures-budget-counts-served-copy"
intent: "From HQ feature:f-view-pictures-budget-counts-served-copy (Cloud's brief b-cloud-2026-12-14-pictures-budget-served-copy). In @graview/guest 0.2.42 one file(href) seam fetches pictures to draw, the full-screen viewer's image and <a data-file>/download links, so a host that answers sized copies shrinks the viewer and makes a download save a copy. Give the seam a purpose (picture, view, download) or a picture-only fetch used for drawing at pictures.width; count the pictures budget against what the host serves at that width rather than the original's bytes; export pictureWidthOf and the budget's need from @graview/guest/host."
acceptanceCriteria:
  - "A host can answer pictures drawn at a width with a sized copy while the full-screen viewer and a download get the original (test)"
  - "A view drawing ten 4 MB photos at 600 px, whose host serves about 250 KB copies, is under the pictures budget (test)"
  - "pictureWidthOf and the budget's need are exported from @graview/guest/host (test or pack check)"
priority: "high"
tags:
  - "guest"
  - "hq:feature:f-view-pictures-budget-counts-served-copy"
source: "Graview HQ feature:f-view-pictures-budget-counts-served-copy"
---
