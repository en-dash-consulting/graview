---
id: "c43061e3-5518-4bab-86f1-e19e202ed127"
type: "change"
title: "Every walk down a chain of agents goes through one helper"
slug: "f-every-chain-walk-capped"
intent: "Security and reliability fixes: every check that reads whom a seat acts for reads it through one helper, a person is one person however many agents stand between, and a view is handed and told only what its seat is."
acceptanceCriteria:
  - "No package's source walks a chain of agents but the helper in @graview/core, by a loop or by a function calling itself (unit: every-walk-down-a-chain-of-agents-goes-through-one-helper)"
  - "A chain that comes back to itself, or one deeper than MOST_AGENTS, is read as the least it could be and made again still too deep; a person reached through agents is that person (unit: a-chain-of-agents-is-read-at-most-sixteen-seats-deep-everywhere)"
  - "What people tell Graview and what they could not do are kept a few at a minute per person, however many agents stand between (unit: one-person-has-one-allowance-however-many-agents-stand-between)"
  - "A draft's press pressed in the page is said as its seat sees the record (unit: a-drafts-press-pressed-here-is-said-as-its-seat-sees-the-record)"
  - "To a view that lists the fields it reads, who made and last changed a record are fields like any, and a computed value worked out from another kind's value left out is left out too (unit: a-view-that-lists-a-computed-value-is-handed-it-only-with-what-it-is-worked-out-from)"
  - "A view is told a refusal and a change over the app's limits in the sentence the wire tells its seat (unit: a-view-is-told-a-refusal-in-the-words-every-surface-tells-its-seat)"
priority: "high"
tags:
  - "core"
  - "guest"
  - "ship"
  - "sight"
  - "hq:feature:f-every-chain-walk-capped"
source: "Graview HQ feature:f-every-chain-walk-capped"
---
