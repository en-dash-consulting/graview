---
id: "247e69fe-110f-4f20-b841-7df6f821dddd"
type: "change"
title: "Personas with less setup: an edit op to switch mentionable on a kind, and a people kind made with the persona kind when an app has none"
slug: "f-personas-mentionable-edit-and-people-kind"
intent: "set-mentionable switches whether a kind may be named in chat on an existing kind, and add-persona-kind declares the persona kind with a people kind where the app has none, so an app gets personas in one change."
acceptanceCriteria:
  - "set-mentionable switches @ on and off for a kind with a name, said as diffDocuments says it (unit)"
  - "set-mentionable is refused for a kind whose records have no name, as mention-kind-unlabeled (unit)"
  - "add-persona-kind in an app with no people makes the people with the persona kind, with no mention finding, and the app compiles (unit)"
  - "add-persona-kind owns a persona by the people an app already has, and refuses a kind that is not the people (unit)"
  - "set-mentionable is an editor's on a kind nothing short of everything reaches, and refused on one that is reached; add-persona-kind is the owner's (unit)"
priority: "high"
tags:
  - "core"
  - "document"
  - "edits"
  - "rooms"
  - "hq:feature:f-personas-mentionable-edit-and-people-kind"
source: "Graview HQ feature:f-personas-mentionable-edit-and-people-kind"
---
