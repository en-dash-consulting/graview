---
id: "8a423ac8-4913-4b26-aad9-f099d7fa1eda"
type: "change"
title: "A page keeps its copy and asks only for what changed, and long text arrives after the first draw"
slug: "f-page-keeps-its-copy"
intent: "From HQ feature:f-page-keeps-its-copy, asked by Nick, in the shape Graview Cloud's brief of 2026-12-11 asked for. Part 2, long text arrives after the first draw, shipped in 0.3.11: a large app's open carried every long text (Graview HQ: 380 KB gzipped against 82 KB without). Part 3, the page keeps its copy (Graview Cloud's brief of 2026-12-12, changes since on open): an open says what its copy is of (`since`, `doc`, `sight`, the key `sightKeyOf` computes from the store), and the host answers the ops since when they bring the copy to exactly what the seat is served now, else the whole state with why (`horizon`, `doc`, `sight`, `published`); the page keeps its copy in IndexedDB per app and person (`keptCopies`, `openRemote({ copy })`), draws from it only once the answer says it holds, drops it on a sight change, and `forget()` drops every copy on sign-out. Part 3 code: packages/core/src/sight-key.ts; packages/ship/src/live-protocol.ts, kept-copy.ts, indexed-entries.ts, remote.ts, handler.ts. Code: packages/core/src/deferred.ts, held-back.ts, store.ts, graph/graph.ts, seen.ts, document/computed-values.ts, list-csv.ts; packages/ship/src/live-protocol.ts, handler.ts, fields-path.ts, remote.ts, cli.ts; packages/react/src/context.tsx and whole-text.ts; packages/pages/src/form.tsx, router.tsx, page-search.tsx, page-list.tsx; packages/primitives/src/editable.tsx and find.tsx; packages/tools/src/agent/tools.ts."
acceptanceCriteria:
  - "With openDeferAbove, /graview/state and a fresh welcome send long strings as previews and name them; ops are whole; unset, nothing changes (ship unit test)"
  - "GET /graview/fields answers the whole values under the seat's own sight, held to it with two seats and a sight that changes (ship unit test)"
  - "The store reads previews, says isDeferred, fills as no op, and never acts on a preview as the value: undo, a merge of the server's ops, an edit form saved on a preview, typing elsewhere, and a seat whose sight changes mid-session (core and ship unit tests)"
  - "A rule or computed value that reads a deferred field is pending until filled (core unit test)"
  - "The shell asks for the rest after its first draw; a record's page, an edit form, a search, an export and an agent's tools ask for theirs first (pages and tools unit tests; first-load, hosted and pages harnesses)"
  - "A served app with openDeferAbove opens with fewer bytes (ship unit test: 765 KB to 62 KB gzipped on 300 long briefs); graview serve takes --defer-long-text"
  - "Part 3: an open on a kept copy is answered the ops since when nothing narrowed, and the whole state with its reason for a role dropped, a binding moved, a record that left a follows, via or own-field sight, a reader of what was published, a field hidden, the horizon passed, the declaration changed and another person on the same browser (ship unit tests, each shown to fail without its guard)"
  - "Part 3: openRemote keeps one copy per app and person, opens on it with only the ops since, never reads it into a store before the answer, drops it when the seat's sight moved, and forget() drops every copy (ship unit test)"
  - "Part 3: a repeat open of an app shaped like HQ (400 records, a day's 150 ops) is answered with a small part of a whole open's bytes (ship unit test: 400 KB, 68 KB gzipped, to 56 KB, 5 KB gzipped)"
priority: "high"
source: "Graview HQ feature:f-page-keeps-its-copy"
tags:
  - "core"
  - "ship"
  - "pages"
  - "hq:feature:f-page-keeps-its-copy"
---
