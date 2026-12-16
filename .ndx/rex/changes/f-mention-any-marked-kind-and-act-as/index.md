---
id: "03853f72-b47a-4033-9431-a50c4112291a"
type: "change"
title: "Chat can @-name more than people: a persona kind, kinds marked mentionable, mention resolvers, and acting as a persona"
slug: "f-mention-any-marked-kind-and-act-as"
intent: "From HQ feature:f-mention-any-marked-kind-and-act-as: mentionablesOf offered only the people kind. A default persona kind an app turns on (personaKind: name, owner, rules, who acts as it now); any kind marked mentionable is offered beside the people, grouped and badged; a developer or a host registers a mention resolver that says whom naming a record reaches (defaults: a person that person, a persona its holder else its owner, a role its holders); a seat claims a persona as a lease (graview:act-as, one holder, expires) and posts as it, saying whose agent it is. Naming an agent grants nothing."
acceptanceCriteria:
  - "graview check accepts a marked kind and refuses a mentionable kind with no label (test)"
  - "A mention of a persona with a holder, with no holder, and of a role each reach the right recipient (test)"
  - "A custom mention resolver is registered and asked first (test)"
  - "The rooms harness shows the @ picker offering people and personas with their badges (theAtPickerOffersPeopleAndAgents)"
priority: "medium"
tags:
  - "graview"
  - "core"
  - "rooms"
  - "hq:feature:f-mention-any-marked-kind-and-act-as"
source: "Graview HQ feature:f-mention-any-marked-kind-and-act-as"
---
