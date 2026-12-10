---
id: "44f76cfb-4513-4404-8b7a-e5966b57918b"
type: "change"
title: "0.2.37: Sights say more and warn sooner: a record can stay private to its writer until a form is submitted, and a change that adds sights says what it keeps before it applies."
slug: "release-0-2-37"
intent: "What 0.2.37 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-sight-follows-record-state, feature:f-sights-sharp-edges: #860, #859; batch #861."
acceptanceCriteria:
  - "**A sight that follows what a record holds**: a declared sight takes `where`, `unless`, `follows` and `mine`, so an exit interview's answers stay with the leaver until one Submit press on the interview. `graview check` and `add-sight` refuse a field, relation or value the sight's kinds don't have, with the edit that fixes it, and the studio keeps all four."
  - "**A change to who sees what says what it keeps**: before it applies, a change names the kinds nobody will see, the kinds whose owner still sees every record, and the kept views that act from their own code and will need a press. `graview view check` flags such a view too."
  - "**Smaller fixes**: `set-lens-roles` without a title says what to send instead of a schema error, and the owner already entered among the people is used rather than made a second time."
  - "Security and reliability fixes."
shippedIn: "0.2.37"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.37"
---
