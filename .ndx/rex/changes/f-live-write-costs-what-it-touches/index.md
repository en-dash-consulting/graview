---
id: "cbe21207-6c79-40a0-ac89-8a5f8c5f1498"
type: "change"
title: "A live write is previewed without copying the graph, judged only where it reached, and saved as what changed"
slug: "f-live-write-costs-what-it-touches"
intent: "From HQ feature:f-live-write-costs-what-it-touches, 0.4 larger apps (docs/larger-apps.md section 7 item 3, D13, D6): an act on a large app cost what the whole graph costs. The graph keeps a journal of each run of writes (Graph.begin: a trial), so a preview is the change made on the live graph and put back from it, never a copy, and an act, an undo, a received op and a rebase are put back from it when refused. The store judges each rule over each record once and keeps the verdict with what it read (Graph.readsOf, KeptJudgment); a change has judged again the judgments whose reads it wrote, its dependents up to the fan-out limit (StoreOptions.fanOut, 1,000), the rest marked still being checked and judged in a sweep (Store.sweep) or when a record is asked for, said in words (Checking). A rule with no declared reads, and a rule over the whole graph, is judged whole at every change. A change is said row by row (GraphTrial.touched, the store's subscribers' third argument), and an adapter that can (PersistenceAdapter.saveTouched: memory, SQL and sqlite, file) saves those rows rather than the whole graph; openStore saves whole the first change, one it cannot say row by row and the one after a failed save. A host's flush is handed the rows its ops reached (rowsTouchedBy)."
acceptanceCriteria:
  - "A preview of one change copies nothing of the graph and leaves it as it was (packages/core/tests/unit/a-live-write-costs-what-it-touches.test.ts)"
  - "A change has judged again only the judgments that read what it wrote (packages/core/tests/unit/a-store-judges-its-rules-again-only-for-a-change-they-can-read.test.ts)"
  - "Past the fan-out limit the rest are said to be still being checked, and a sweep or a read judges them"
  - "Over seeded walks of acts, undos, previews and refusals the store answers what a store opened on its graph answers, past a limit of one too, and the rows each change touched fold into the graph"
  - "saveTouched writes only the rows a change touched, and every adapter that has it loads what a whole save loads (adapter contract, file adapter, SQL statements)"
  - "The differential oracle, every existing rule test and the whole unit suite pass"
  - "An act at 100k and 1M is well under its base (node scripts/large-apps.mjs)"
  - "The harnesses that read the store and the wire hold: hosted, rooms, remember, typed-together, offline, large-app"
priority: "high"
tags:
  - "core"
  - "ship"
  - "larger-apps"
  - "hq:feature:f-live-write-costs-what-it-touches"
source: "Graview HQ feature:f-live-write-costs-what-it-touches; docs/larger-apps.md section 7 item 3, D13, D6"
---
