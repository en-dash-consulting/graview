---
"@graview/core": patch
"@graview/pages": patch
"@graview/react": patch
"@graview/primitives": patch
"@graview/guest": patch
---

A page reads what a message is and which records it names only once somebody says one. The intent guess (`guessIntent`) and the reader of a message's `@` mentions and links (`touchesIn`) are no longer in what a hosted page loads up front: a room's composer, editing a message in place and the AI desk keeping a conversation fetch them as the message is said (`readTalk` on `@graview/core/rooms`; `talkReading` says whether they have arrived), and a page that never says anything never fetches them. Outside a page — a server, a worker, a test — they are fetched as soon as the rooms are, so every message there is read as before. The post, edit and keep acts stay synchronous: one applied on a page before the readers arrive keeps the message without an `intent`, and what it names is read when somebody asks (`touchpointsOf`).

Compatibility: the JavaScript API — additive (`readTalk`, `talkReading` and `TalkReading` on `@graview/core/rooms`, an optional `ready()` on the AI desk's `AiKeeper`). Ops, primitives and stored formats — unchanged; a message posted on a page by a host's own `store.apply` before `readTalk` has resolved carries no `intent` and no `touches`, which earlier ones read as already. What breaks for a host: nothing; a host that posts on a page by hand and wants the guess awaits `readTalk()` first. What Graview Cloud does: nothing; its server reads every message as before.
