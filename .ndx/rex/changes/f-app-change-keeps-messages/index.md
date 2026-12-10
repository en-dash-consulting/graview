---
id: "19c7ac2f-56d5-4555-a8c1-2686c742c60a"
type: "change"
title: "A change to an app keeps its comments and its conversations with the AI, and does not call itself breaking because they are there"
slug: "f-app-change-keeps-messages"
intent: "From HQ feature:f-app-change-keeps-messages: planMigration (core document/migrate.ts) removed every record whose kind the new document does not declare, and message, the framework's own kind the store folds in, is never in a document. Once an app had a comment, every change to it previewed as breaking (\"1 message record removed with their kind\"), even a reworded summary, and accepting it would have deleted the comments and the conversations with the AI. Keep the framework's own records through a change, with their links; keep an app's own kind named message migrating as before; keep a message about a record whose kind is removed, and say so."
acceptanceCriteria:
  - "A test changes an app that has comments and an AI conversation: the plan removes none of them and is not breaking"
  - "A message about a record whose kind the change removes is kept, and the plan says so in its words"
  - "An app that declares its own kind named message migrates it, and removing that kind removes its records and is breaking (unit test)"
priority: "high"
tags:
  - "core"
  - "hq:feature:f-app-change-keeps-messages"
source: "Graview HQ feature:f-app-change-keeps-messages"
---
