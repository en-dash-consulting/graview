---
id: "a31b3ae0-70d1-4548-b52d-8ae94707d1ef"
type: "change"
title: "The store and the live wire are split into modules by concern, with nothing a host reads changed"
slug: "f-store-and-wire-split-by-concern"
intent: "From HQ feature:f-store-and-wire-split-by-concern, 0.3.x priming for larger apps (docs/larger-apps.md, 'How many builders work on it' item 4 and section 7 item 6): store.ts and live-protocol.ts carry most of the whole-app snapshot calls, so each is split by concern before 0.4's storage work fans out, and two builders no longer edit one file. Code moves verbatim and nothing behaves differently. Store stays one class with the same public members: each moved method is written in packages/core/src/store/<concern>.ts as a method of an object (acts, people, links, preview, writes, limits, undo, sync, rules, sight, held-back, log, modules), said on the class by an interface of the same name, and put on its prototype not enumerable, as a class method is (methodsOn); a private member the modules read is internal, left out of the declarations (stripInternal), and the helpers beside the class are store/common.ts, exported again from store.ts. live-protocol.ts keeps liveProtocol's closure where it writes the flush state; its top-level shapes and functions move to packages/ship/src/live/<concern>.ts (shape, copies, presence, batches, wire, sockets) and three closure groups to factories liveProtocol makes once (pagesHeldOf, copiesOf, hostWindowsOf). Every public export keeps its name and entry."
acceptanceCriteria:
  - "Every public member of Store and every export of @graview/core and @graview/ship keeps its name, entry and type (typecheck of every package, app and test; the declarations' public class members compared before and after)"
  - "The whole unit suite, the differential oracle and graview check pass unchanged"
  - "The census of whole-app reads keeps every package's count, and the inventory points at the files the code is in now (tests/the-whole-app-reads-only-go-down.test.ts, tests/the-larger-apps-inventory-is-current.test.ts)"
  - "No composer bundle carries the store's new modules (tests/the-composer-alone-carries-no-store.test.ts, tests/the-composer-a-hosted-page-fetches-keeps-to-its-budget.test.ts)"
  - "The large-app suite at 100k is no slower than its base beyond noise (node scripts/large-apps.mjs --sizes 100k)"
  - "The hosted page's up-front bytes stay within a few hundred bytes of the base, and no mistake guard fails (budget tests)"
  - "The harnesses that read the store and the wire hold: hosted, rooms, remember, typed-together, offline, large-app (pnpm verify:github)"
priority: "high"
tags:
  - "core"
  - "ship"
  - "larger-apps"
  - "hq:feature:f-store-and-wire-split-by-concern"
source: "Graview HQ feature:f-store-and-wire-split-by-concern; docs/larger-apps.md, 'How many builders work on it' item 4 and section 7 item 6"
---
