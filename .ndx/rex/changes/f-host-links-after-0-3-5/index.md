---
id: "6c1f0a52-8e3b-4d7a-9b61-2f4e0c7d3a15"
type: "change"
title: "A linked host record reads the same in and out of the seat's window, the page-only switch is enforced, and find_linked on a server reads host links"
slug: "f-host-links-after-0-3-5"
intent: "Left by PR #991 (a record kept here links a host record by id). A link to a host record past the seat's window of 500 read as not read: read the linked ids into the seat's window, as the seat, so it reads by name or \"no access\". hostLinksJudgedByServer is documented as page-only: refuse it on a store that holds the host, judges links or serves others. An agent's find_linked on a server read every host link as no access: answer it from the host read as the seat, as the page does."
acceptanceCriteria:
  - "A linked host record past the cut reads by its name where the seat is served it, as one within the window does, and \"no access\" where the host doesn't answer it for the seat or the sight keeps it, never its name (packages/ship/tests/unit/a-linked-host-record-reads-the-same-in-and-out-of-the-seats-window.test.ts)"
  - "A store made with hostLinksJudgedByServer throws when served by a handler, handed the host's judge, handed refusesLinkTo, or handed the host for a workflow run (same test, and packages/tools/tests/unit/find-linked-on-the-server-reads-a-host-link-as-the-page-does.test.ts)"
  - "find_linked on the server answers each host link as the seat's page reads it (packages/tools/tests/unit/find-linked-on-the-server-reads-a-host-link-as-the-page-does.test.ts)"
priority: "medium"
tags:
  - "core"
  - "ship"
  - "tools"
  - "hq:feature:f-host-links-after-0-3-5"
source: "HQ feature:f-host-links-after-0-3-5, left by PR #991"
---
