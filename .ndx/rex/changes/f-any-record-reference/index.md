---
id: "9c69722b-13cc-4100-b5f2-6f64c47f1eeb"
type: "change"
title: "A field can reference any record in any app, and a shared app cannot point at a personal one"
slug: "f-any-record-reference"
intent: "From HQ feature:f-any-record-reference (FR-246), the first piece of the Graverse's second pass: the Graverse app keeps bookmarks, collections and saved searches across apps, and a bookmark needs a field that names any record in any app. A relation whose one target is @* keeps each record named whole (@<app address>/<kind>:<id>), read through LinkedRecords as the viewer, drawn, written by the record's edit, in the JSON and tool schemas, and validated as a well-formed address. An app in a shared repository may not reference one personal to this machine: the declaration cannot know where apps live, so graview check reads the local hub's registry (linked-personal) and serve, preview and the hub hand their store refusesLinkTo."
acceptanceCriteria:
  - "A document's relation to [\"@*\"] and linkedRecordField(\"@*\") compile to a field whose values name each record whole, and a value that names no well-formed app address is refused (test)"
  - "Such a record is read through LinkedRecords as the viewer: one they may not see reads as no record, an app they may not open as denied (test)"
  - "It is drawn on a record's card, written by the record's edit, said in describe_app and the edit's tool schema with a pattern, and found by find_linked in the app's kind named (tests)"
  - "graview check, told where apps live by the local hub's registry, refuses a shared app's relation to a personal app (linked-personal) (tests)"
  - "A store handed refusesLinkTo refuses an act that links a record of a personal app from a shared one (test)"
priority: "high"
tags:
  - "core"
  - "hub"
  - "hq:feature:f-any-record-reference"
source: "Graview HQ feature:f-any-record-reference"
---
