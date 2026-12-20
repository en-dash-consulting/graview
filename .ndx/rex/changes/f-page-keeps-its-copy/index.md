---
id: "8a423ac8-4913-4b26-aad9-f099d7fa1eda"
type: "change"
title: "Long text arrives after the first draw: an open sends previews, the page fetches the rest under the same sight"
slug: "f-page-keeps-its-copy"
intent: "From HQ feature:f-page-keeps-its-copy, asked by Nick, in the shape Graview Cloud's brief of 2026-12-11 asked for. This change is part 2 of that feature only: long text arrives after the first draw. A large app's open carried every long text (Graview HQ: 380 KB gzipped against 82 KB without). Code: packages/core/src/deferred.ts, held-back.ts, store.ts, graph/graph.ts, seen.ts, document/computed-values.ts, list-csv.ts; packages/ship/src/live-protocol.ts, handler.ts, fields-path.ts, remote.ts, cli.ts; packages/react/src/context.tsx and whole-text.ts; packages/pages/src/form.tsx, router.tsx, page-search.tsx, page-list.tsx; packages/primitives/src/editable.tsx and find.tsx; packages/tools/src/agent/tools.ts."
acceptanceCriteria:
  - "With openDeferAbove, /graview/state and a fresh welcome send long strings as previews and name them; ops are whole; unset, nothing changes (ship unit test)"
  - "GET /graview/fields answers the whole values under the seat's own sight, held to it with two seats and a sight that changes (ship unit test)"
  - "The store reads previews, says isDeferred, fills as no op, and never acts on a preview as the value: undo, a merge of the server's ops, an edit form saved on a preview, typing elsewhere, and a seat whose sight changes mid-session (core and ship unit tests)"
  - "A rule or computed value that reads a deferred field is pending until filled (core unit test)"
  - "The shell asks for the rest after its first draw; a record's page, an edit form, a search, an export and an agent's tools ask for theirs first (pages and tools unit tests; first-load, hosted and pages harnesses)"
  - "A served app with openDeferAbove opens with fewer bytes (ship unit test: 765 KB to 62 KB gzipped on 300 long briefs); graview serve takes --defer-long-text"
priority: "high"
source: "Graview HQ feature:f-page-keeps-its-copy"
tags:
  - "core"
  - "ship"
  - "pages"
  - "hq:feature:f-page-keeps-its-copy"
---
