---
"@graview/core": patch
"@graview/ship": patch
"@graview/tools": patch
"@graview/skills": patch
"@graview/guest": patch
---

A link to a record the app's host keeps reads the same whether or not that record is in the seat's first 500. Past the cut, the server also reads the records that the seat's own records link, each by its id as the seat and judged by the declaration's sight, and sends them with the window (`HostWindowPart.outside`). A record the seat is served reads by its name, and one it isn't reads "no access". A link made while a page is open is read the same way. On a server, an agent's `find_linked` reads a link to the host's records through the new `hostLinks` option (`hostLinksAsSeat` from `@graview/core/host`), the host read as the seat, and answers as that seat's page does. A store made with `hostLinksJudgedByServer` is refused where it would judge: when it is also handed `refusesLinkTo`, served by a live protocol or a handler, handed the host's judge in `askLinks`, or handed the host for a workflow run. With typing carried over a compacted log in the same release, a hosted page carries 1.7 KB more up front.

Compatibility: a store made with `hostLinksJudgedByServer` now throws when it is served, handed the host or handed `refusesLinkTo`; only a page's own store sets it. `Store.hostLinksJudgedByServer` can now be read. The host's window part may carry `outside`, and a page that doesn't know it reads those links as before. `ToolRuntimeOptions` and `McpHttpOptions` take `hostLinks`; without it, `find_linked` reads every link to the host's records on a server "no access", as before. Nothing changes for an app with no kind its host keeps.
