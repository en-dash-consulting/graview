---
id: "6ba23296-a918-47d3-8913-d168edb7aff0"
type: "change"
title: "A declared sight takes where, unless, follows and mine, so a record can stay private to its writer until a form is submitted"
slug: "f-sight-follows-record-state"
intent: "From HQ feature:f-sight-follows-record-state (Nick, building an exit-interview form in En Dash HR): about twelve answers, one record each, autosaved, hidden from owner and editor until one Submit press. The runtime Sight (core permissions/types.ts) already has where, unless, follows and mine, but the declaration SightSpec (core document/schema.ts) and so add-sight take none of them. Declare them, check them, say them in words, teach them; decide from the form whether where also needs an is-set test or a field reached through a relation."
acceptanceCriteria:
  - "SightSpec and add-sight take where, unless, follows and mine, and the compiled policy carries them to the runtime Sight (unit test)"
  - "graview check refuses a where or unless field the sight kinds lack, a follows that is not a relation of those kinds, and a mine that is not a field naming people (unit tests, each refusal with a sentence and the edit that fixes it)"
  - "The change says each new sight condition in words (sightSentence)"
  - "A test declares the exit-interview form (answers follow their interview, editors see an interview where submitted is true, the writer keeps an own sight, owner bound) and reads it as the editor before and after Submit on lists, a page, search and the agent tool surface"
  - "The graview-sight skill teaches the form as its example"
priority: "medium"
tags:
  - "core"
  - "studio"
  - "skills"
  - "hq:feature:f-sight-follows-record-state"
source: "Graview HQ feature:f-sight-follows-record-state"
---
