---
id: "1bd89dc8-ae3a-445b-88c6-34916158af73"
type: "change"
title: "0.2.36: Linked records hold up further out: a walk on from another app's record is checked everywhere it can be written, and the Software Factory reopens a shipped feature when a new request folds in."
slug: "release-0-2-36"
intent: "What 0.2.36 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-fold-reopens-shipped-feature, feature:f-linked-records-in-views-follow-ups: #852, #849; batch #853."
acceptanceCriteria:
  - "**Walks on from a linked record, checked everywhere**: a view spec and a job's `where` take `in('owner')` from a record of another app, as computed values and rules already did, and `graview check` no longer refuses one the evaluator reads. A walk that can't be read names the link of this app it went through."
  - "**A page keeps what it read only while it holds**: `forget(ref)` drops every walk that started at that record or passed through it, and a kept view is drawn anew where a record of another app it showed is no longer the viewer's to open."
  - "**The Software Factory reopens shipped work**: folding a request into a shipped feature puts the feature back to building in the same act, so nobody files a duplicate. A published release stays true when a feature it shipped is reopened."
shippedIn: "0.2.36"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.36"
---
