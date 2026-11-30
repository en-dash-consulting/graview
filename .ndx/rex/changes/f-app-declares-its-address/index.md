---
id: "8470bb41-8900-4d1b-af7f-8f92d53b12a5"
type: "change"
title: "An app declares its address"
slug: "f-app-declares-its-address"
intent: "From HQ feature:f-app-declares-its-address (FR-243), the first of the Graverse's four pull requests: an app says `@<space>/<app>` in its own files, `address` in `defineApp` and in the document, one namespace with Graview Cloud's workspaces. The address is a claim the host may override: the local hub takes it, and a host of many apps (Cloud) gives each app the address it has there, so a document cannot claim another workspace's. `graview check` says `address-*`, `graview create` writes one and `package.json#graview` (entry and data), `graview describe` says it, and `@graview/core/app-address` reads, writes and tidies one for the hub. Mapping the address to a checkout, and two checkouts as one app, is the hub's (PR 2); the feature closes there."
acceptanceCriteria:
  - "An address that is not @<space>/<app> is refused by graview check with the address it should be (test)"
  - "Every address an app may declare is a target LINKED_TARGET accepts (test)"
  - "A relation naming the app's own address is a warning that names the local kind (test)"
  - "An app that declares no address checks exactly as it did (test)"
  - "graview create writes the address and the entry, and graview check passes on what it wrote (test; smoke:create theAddressIsWrittenAndChecks)"
  - "The address is said to be a claim a host may override, in the findings, the docs and the skill; nothing in core routes by it"
priority: "high"
tags:
  - "graview"
  - "core"
  - "graverse"
  - "hq:feature:f-app-declares-its-address"
source: "Graview HQ feature:f-app-declares-its-address; graview-cloud docs/design/graverse.md (Decided, 2026-11-30); HQ brief:b-cloud-2026-11-30-universehost-answer (must-have B)"
---
