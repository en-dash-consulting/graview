---
"@graview/core": patch
---

An app served through its storage port takes every option the memory store takes. `openPortStore` passes talk, chat, publishing, tidying, votes, modules, the time zones, `mayAttach`, `refusesLinkTo`, `intelligence`, `readOnly` and the rest to the store every act runs on, folds the host's rooms into the app it reads, and keeps a kind whose module the log turned off from every seat but the system. `STORE_OPTION_ROUTES` names each `StoreOptions` field as passed, the port's own or refused, so a field added and named nowhere fails the build. It refuses `limits` and `hostLinksJudgedByServer`, which it cannot honor yet, and refuses a reader of an app that publishes on publish rather than serve them the head.

Compatibility: additive for a host that handed `openPortStore` only what it took before. A port written without `talk` is built again from its log to be opened with it.
