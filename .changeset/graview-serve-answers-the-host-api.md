---
"@graview/ship": patch
---

`graview serve` answers the host API an automation tool speaks, in the shape Graview Cloud does, so the n8n node works against a host on this machine. `GET /api/apps/{app}/acts` lists the acts the seat may run with their arguments as JSON Schema, `GET /api/apps/{app}/records` finds records by kind, words and exact values, `POST /api/apps/{app}/acts/{act}` runs an act as the seat through the wire, and `/api/hooks` makes, lists and removes the seat's own webhooks. A hook is sent each new message in a room the app declared, each record made and each record changed (with what changed and what it held before), as its owner sees them now, signed with the secret it was shown once and tried again under the same delivery id when it is not answered. `hostApi()`, `fileHooks()` and the handler's `hostApi` option turn it on for any host; `graview serve` keeps hooks in `hooks.json` beside the data, and also takes its run's key as `Authorization: Bearer <key>`.

Compatibility: additive. The wire's routes, ops, stored formats and the declaration are unchanged; `/api/` routes answer only where a host passes `hostApi`, and `graview serve` now does. A store whose host passes none answers them 404, as before.
