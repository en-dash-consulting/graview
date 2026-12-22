---
id: "c6e3404f-3072-4ef9-90cb-43299465f08f"
type: "change"
title: "0.4.0: Larger apps begin: a kind can hold a million records in a storage port on SQLite, and a list page and its count read a page, not the whole kind."
slug: "release-0-4-0"
intent: "What 0.4.0 shipped, recorded after the release from its entry in apps/site/releases.json: #1060 (the tracer bullet), #1062 (name keys and link order), #1064 (the design's P1 and P2 rulings) and #1065 (the field index for where sights); batch #1066. Tracked on Graview HQ as feature:f-tracer-bullet-one-kind-at-a-million, feature:f-port-name-keys-and-link-order and feature:f-port-field-index-for-where-sights."
acceptanceCriteria:
  - "**A kind at a million records, kept in a storage port on SQLite.** Opt-in through `openPortStore` on `@graview/core/storage`; at a million tasks an act takes about 3 ms and the store holds under 30 MB."
  - "**A list page and a count read a page, not the kind.** Every person's first page at a million tasks came back in under 4 ms; a count is exact where the kept counts can say it, and says \"at least\" where it had to stop reading."
  - "**Who sees what holds as in memory.**"
  - "**Writes in groups, and a list that stays live.**"
  - "**No page loads more.**"
shippedIn: "0.4.0"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.4.0"
---
