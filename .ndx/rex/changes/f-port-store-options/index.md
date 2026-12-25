---
id: "cb67bc04-00f9-4c20-a90e-96283b29a94d"
type: "change"
title: "PortStore passes through every StoreOptions"
slug: "f-port-store-options"
intent: "A host opens an app served through its storage port with every option it hands the memory store, and each reaches the store every act runs on, or is refused with a sentence where the port cannot honor it yet."
acceptanceCriteria:
  - "STORE_OPTION_ROUTES names every StoreOptions field as passed, the port's own, or refused, and a field named nowhere fails the build (type-level, unit)"
  - "Each option the port passes reaches the store an act on the port runs on, one test per option (unit)"
  - "Talk's rooms are folded into the app the port reads; chat: false, readOnly and intelligence's allowlist hold on the port's acts (unit)"
  - "A kind whose module the log turned off is kept from every seat and its acts refused, and served again once the log turns it on (unit)"
  - "Under on-publish publishing a reader is refused on the port rather than served the head; limits and hostLinksJudgedByServer are refused at open (unit)"
priority: "high"
tags:
  - "core"
  - "storage"
  - "hq:feature:f-port-store-options"
source: "Graview HQ feature:f-port-store-options"
---
