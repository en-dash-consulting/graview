# @graview/ship

`@graview/ship` is one of the 16 npm packages of Graview, a TypeScript framework that derives an app’s interface, permissions and agent tools from one declaration. What every deployment needs, hosted or self-hosted: persistence wiring, op-log-native migrations, export, health.

```sh
pnpm add @graview/ship
```

Entry points: `@graview/ship`, `@graview/ship/browser`, `@graview/ship/runtime`, `@graview/ship/dev`, `@graview/ship/cli`

## What it is

What **every** deployment of a Graview app needs, hosted or self-hosted: one `defineApp` declaration plus one persistence adapter is a running deployment.

- **`openStore({ app, adapter })`** — load what was stored, migrate it forward, fold it into a live `Store`, and keep the adapter current (every diff appends its operations and rewrites the snapshot).
- **`createSqlAdapter({ sql })`** (from `@graview/core`) — persistence over one synchronous `exec(sql, ...params)`: a Durable Object's `ctx.storage.sql` as it is, or better-sqlite3 through `sqlFromDatabase(db)`. The core's sqlite adapter is this adapter over better-sqlite3, so the same tests hold for both.
- **`createFileAdapter(root)`** — persistence a person can read: `snapshot.json`, append-only `log.jsonl`, `meta.json` with the stored schema version. The core's sqlite adapter is the scale answer; this is the "where is my data" answer.
- **`createBrowserAdapter()`** — the same three things in IndexedDB, for an app that runs in the page with no server (a store kept in `localStorage` before is carried forward on its first open, and `localStorage` is used only where IndexedDB will not open). An edit is kept when `apply` returns: a journal in `localStorage` holds what IndexedDB has not committed yet, and the next open puts it back, so a page left at once loses nothing. The sample apps remember their edits through it, attributed and undoable, migrations included. Import from `@graview/ship/browser` in a bundle (the root entry carries the file adapter's `node:fs`). Conventions the helpers read: `?fresh=1` returns to the seed (`openStore({ fresh })`), and a driven browser starts fresh unless it says `?remember=1` — `browserStartsFresh()`, `forgetFreshParam()`.
- **The store reopens with its history.** `openStore` hands the persisted log to the store alongside the snapshot, so what was done in an earlier session is still in the activity and still undoable — persistence is the op log, not a cache of the graph.
- **Op-log-native migrations** — a declaration carries `version` and `migrations` (`{ from, to, title, apply(snapshot) → primitives }`). Running one appends ordinary operations: authored `system · ship:migration`, stating intent, carrying their inverse. `graview check` refuses a chain with gaps or multi-version jumps before deploy time.
- **`exportBundle` / `assertBundle`** — the anti-lock-in shape: graph + attributed history + version in one JSON bundle, re-importable into any deployment of the same declaration.
- **A long-lived log compacts.** `opened.compact({ keepDays, keepOps })` makes the graph at an undo horizon a checkpoint and has the adapter archive the ops before it (the file adapter writes them to `archive/`). The next open loads the checkpoint and the tail, undo stops at the horizon and says so, and `exportBundle(app, store, { full: true })` still carries every op. The browser adapter keeps no epochs, so it keeps no checkpoint either. A host that keeps its whole log can still open a page on a short tail of it: `openTail: 200` (on `serveStore`, `createStoreHandler` or `liveProtocol`) serves the snapshot and the latest 200 ops with the horizon they begin at, and the page's undo stops there, as on a compacted store. The timeline still reaches behind the horizon when the page's host hands the archive back: `history.archived(from, to)` on the mount options (or the provider) answers the ops of that range and the epochs among them, an `ArchivedOps` that a `LogArchive` already is, asked in chunks only when somebody scrubs back that far (FR-196); without it the timeline begins at the horizon and says the changes before were archived.
- **`health(store)`** — coherence, not liveness: dangling edges, standing, sizes.
- **`serveStore` / `openRemote`** — the store behind HTTP, and the other end of the wire. A client sends CALLS, never primitives; the server applies them through an ordinary `Store` under the seat the request carries, so the policy refuses on the server exactly what it refuses in a browser. `graview serve <entry>` is the command.
- **`createStoreHandler`** — the same routes as one function from a `Request` to a `Response`, for any runtime: a Cloudflare Worker or Durable Object, Deno, Bun. `serveStore` is a thin `node:http` wrapper around it. Import it from `@graview/ship/runtime`, the entry that reaches no `node:` builtin: the store, migrations, the handler and `openRemote`, without the file adapter or the page's own storage. A host that opens, migrates and heals its own `Store` hands it over instead of an adapter: `createStoreHandler({ app, store, seatOf, flush })`.
- **Content moves as steps.** The step DSL (`stepsMigration`) has five content steps beside the schema ones — `put-node`, `patch-node`, `drop-node`, `put-edge`, `drop-edge` — each judged against the stored graph when it runs, so a default that is already there is not put twice. `seedSteps(seed, live)` diffs a bootstrap seed against a live snapshot into them; `applySteps(store, steps)` lands them as one logged, undoable operation authored `system · ship:sync-seed`. `graview sync-seed <entry> --seed <file> --data <dir> [--apply] [--prune]` is the command.

### The seed is read once

`seed` is what `openStore` puts in an EMPTY store — the first install, and never again. A store that has been opened before keeps what it has, whatever the seed file now says; that is the whole reason a person's edits survive a deploy. So a change to the default content is not a reason to delete the store (`fresh` is a demo's way back to the example, not a redesign tool): it is `graview sync-seed`, which says what would change and lands only that, under undo.

### The wire

Every route `serveStore` answers is `WIRE`, exported from the package and pinned by a test, so a host in front of it knows what it must keep answering for `openRemote`, `graview mcp

--remote-url` and `graview apply --remote-url` to work unchanged:

| Method | Path | Says |
| --- | --- | --- |
| GET | `/graview/state` | the graph, the log, the stored version and the modules on |
| POST | `/graview/ops` | calls in, the ops they produced out — or `undo`, batches to take back; a `batch` the asking seat already landed is answered with the ops it made, and one that is somebody else's or not `batch:<tag>:<n>` is refused `invalid`; 409 with the policy's sentence and a `reason` when refused, 429 with `Retry-After` when the host is busy |
| GET | `/graview/fields?ids=<id>,<id>` | the whole long text of these records (at most 200) as the asking seat is served them, and the `cursor` it was read at: what an open sent as first words where the host set `{ openDeferAbove }` on `liveProtocol` |
| GET | `/graview/since?seq=<cursor>` | the ops after the cursor that the asking seat is served — everyone else's, through the seq it is served (the head, or for a reader of an app that publishes what was published, said as servedThrough) — and the cursor after them; `reset: true` when they cannot catch it up and it takes the state |
| GET | `/graview/health` | ship's own report, plus where the data is |
| GET | `/graview/export` | the whole store as one bundle, the way out |
| POST | `/graview/here` | say where you are; answers with who else is, the ops since `seq`, and the `participant` key you are held under |
| GET | `/graview/who` | who is here right now |
| POST | `/graview/leave` | say you have gone — only ever yourself |
| GET | `/graview/subscriptions` | the asking seat's own subscriptions (Notify me); POST `{ add: { when, alsoMine? } }` keeps one for the seat's person, `{ remove: id }` takes one of theirs away; 400 with a sentence when it could never be told anything, 403 for a seat with no id |
| GET | `/graview/friction` | the asking seat's own friction and the counts across people, never who; POST `{ event }` keeps one, its author the session's: 201, 202 for a visitor (never kept), 400, 413 over 2 KB, 429 past the rate, 410 where the host keeps none |
| GET | `/graview/forms` | the names and titles of the visitor forms whose answers the host takes from inside a view (`createStoreHandler({ forms })`; none unsaid); POST `/graview/forms/<name>` `{ values }` takes one answer sent from inside a view, by the form's own fields and run as a visitor made for it, never as the asking seat, counted as whoever sent it, through the limits a change on `/graview/ops` meets (30 a minute a seat where the host has none): 200 `{ said, next? }`, what the form's page says and nothing of the record; 400 with a sentence for a field the form does not ask for, 404 for a form there is none of or that is not open, 415 for a body not said to be `application/json`, and 409, 429 and 503 as `/graview/ops` answers them |
| GET | `/graview/live` | the live wire: a WebSocket of hello/welcome, call/undo/ack/refused/conflict/busy, ops and presence, declaration and reload; 426 to a plain request |

Who is asking is the host's to say: `serveStore({ seatOf })` reads its own credential from the `Request` and returns the principal every call is judged under, or a promise of it. The framework's clients also send the seat as headers (`SEAT_HEADERS`: who, as what, by what name, and for whom), and a store believes them only when told to — `serveStore({ trustSeatHeaders: true })`, which `graview serve` sets for a server on 127.0.0.1 and says so. There it keeps to its own origin and host (`serveStore({ ownOrigin })`) and the origins `--allow-origin` names (`serveStore({ allowOrigins })`, each echoed in its CORS answer in place of `*`), and reads no `x-graview-kind: system` as the system's seat (`serveStore({ trustSystemSeat })`, which `--trust-seat-headers` turns on). And since another account on the same machine, or any program that says no origin, reaches 127.0.0.1 too, each run of `graview serve` mints a key and believes a request only when it carries it (`serveStore({ key })`): the address it prints carries it as `?graview_key=…` (`SERVE_KEY`), a page opening that address is handed a cookie for it (HttpOnly, SameSite=Strict) and sent on without it, a program sends it as `x-graview-key`, and a page's WebSocket carries it in its query. `openRemote`, `graview mcp

--remote-url` and `graview apply --remote-url` take the printed address whole and do the rest (`servedAddress` takes one apart). Without the key every route but health answers 401; the key is never written into an answer, and a new run is a new key. `graview preview` and `graview shots` hand theirs to `servePreview({ key })`, whose `address` carries it; the cookie is named for the server's port, so two stores open in one browser keep their own. A store with neither `seatOf` nor trusted seat headers answers 401 on every route but health. Whatever a host asks for rides along: `openRemote({ headers })` sends them with every request, and the framework never reads them. What a call came through (`via`: `web`, `api`, `mcp:Claude`), recorded on the op, is the host's word too: `viaOf(request, seat)` says it, or `SEAT_HEADERS.via` where the seat headers are trusted (`openRemote({ via })` sends it, `mcp` and `cli` from the commands). A `via` in a call's body or message is a claim, never read on its own: `openRemote` sends the one a call was applied with (a guest view applies with `view:<name>`), and `liveProtocol({ viaOf: (peer, claimed) => … })` lets a host judge it — asked of every change, it answers the via to record, and nothing keeps the host's own. Without any of these, a socket's calls are `web` and an HTTP call's `api`. `openRemote(...).settled()` resolves once every call sent so far has been answered — a browser never waits for it; a host that must report the server's verdict before it exits does.

### The host API

An automation tool — n8n now, through `n8n-nodes-graview` — speaks plain HTTP to a Graview host, and `graview serve` answers it in the shape Graview Cloud does, so one client works against both. `createStoreHandler({ hostApi: hostApi() })` (or `serveStore`) turns it on; `graview serve` does, keeping hooks in `hooks.json` beside the data (`fileHooks`). Every answer is as the asking seat may see and do, and every refusal is `{ error, said }`:

| Method | Path | Says |
| --- | --- | --- |
| GET | `/api/apps` | the app this host serves: its id (the declared name), name and address |
| GET | `/api/apps/{app}/acts` | the acts the seat may run, each with its arguments as JSON Schema, without one its sight never shows it |
| GET | `/api/apps/{app}/records` | records by `kind`, words (`text`, as the Find box reads them) and exact values (`where`, JSON), `limit` (up to 200) and `offset`; `total`, and `next` while there are more |
| POST | `/api/apps/{app}/acts/{act}` | `{ args }`: the act run as the seat, through the wire as a page's call is; the records it touched, or the refusal's sentence |
| POST | `/api/apps/{app}/views` | a frame view pushed whole (`graview view push`): a multipart form of `html` (the page's file) and `manifest` (its JSON), kept under the manifest's name; `?check=1` keeps nothing. 200 `{ ok, app, view, replaced, bytes, max }`, 422 with `findings`, 413 with `max`; `{app}` is its id or its address |
| POST | `/api/hooks` | `{ app, url, events }`: a webhook of the seat's own, 201 with its `secret` shown this once; `events` of `HOOK_EVENTS` (`message.created`, `record.created`, `record.changed`); 409 `too_many_here` past `HOOKS_PER_APP` (10) on one app |
| GET | `/api/hooks`, `/api/hooks/{id}` | the seat's own hooks, never their secrets |
| DELETE | `/api/hooks/{id}` | 204, or 404 for one that is not the seat's |

Each commit is judged as each hook's owner sees it now: a new message in a room the app declared (never a conversation with its AI), a record made, a record changed with the fields it changed and what they held `before`. A delivery is a POST carrying `Graview-Delivery` (the same on each retry), `Graview-Webhook` and `Graview-Signature` (`signatureOf`, keyed with the hook's secret); one not answered 2xx is tried again after 1, 5 and 30 seconds. On `graview serve` the key it printed is also taken as `Authorization: Bearer <key>`, which is how a client that sends one token carries it.

The views route is answered where the host hands `hostApi({ frameViews: { store, check, max? } })`: a store (`memoryFrameViews()`, or `fileFrameViews(folder)`) and the check, `frameViewCheck` from `@graview/guest/cli`. A view is taken only from a seat that may hide and delete one (as the handler's tidying option says, else whoever keeps the app), at most `FRAME_VIEW_MAX_BYTES` (2 MB) unless `max` says otherwise, and only when the check finds nothing wrong, whatever the client checked; it is refused to a page of another site. `graview serve` keeps them in `frame-views/` beside the data and draws none, being the store; `graview preview` keeps them there too (or in memory), draws each where its manifest attaches it, and serves its page under `FRAME_VIEW_HEADERS`: sandboxed by its own answer, loading nothing from the network. A page that draws them says `FRAME_VIEWS_PAGE_POLICY` in its Content-Security-Policy, as the preview's does.

### Notify me

A person subscribes once — from the context menu, a record's page, after an act's form, or from a chat (`subscribe`) — to an act running, a record of a kind added, a kind or one record changed, or a record reaching a condition in the app's rule language. The handler keeps them in `subscriptions` (any `SubscriptionStore`: `{ list, add, remove, onChange? }`; in memory when unsaid), serves each seat its own at `/graview/subscriptions`, and judges every commit against them as each subscriber may see it (`matchSubscriptions` from `@graview/core/subscriptions`): `onSubscriptionMatch(match)` is called once per batch per subscription that matched — never for a change to a record the subscriber cannot see, nor, unless they asked, for their own. Delivery (an email, a push) is the host's. `graview serve` keeps them in `subscriptions.json` beside the store (`fileSubscriptions`), which `graview mcp` on the same store writes too, and says each match on its output. A page reaches a served store's with `remoteSubscriptions({ url, principal })` from `@graview/ship/browser`, handed to the provider, or to the embed's `mount`, as `subscriptions`; it is a module of its own, so a page that imports it carries no rule parser.

A subscription keeps its person as they were when they subscribed, roles and all. A host whose people's roles change says who each subscriber is now with `subscriberNow(who)` — their present principal, or undefined for one it no longer knows, who is told nothing — and every commit is judged as that person is now. Unsaid, a subscription is judged with the person as they subscribed: such a host removes a person's subscriptions when it takes a role away.

Hand `people` (`[{ id, name, kind?, mentionable? }]`, or a function that answers it for whoever wrote) and everybody a chat message names is told without subscribing (`when.on: "mentioned"`): in an app that declares no people kind, these members, whom chat's `@` offers a page handed the same list.

```ts
createStoreHandler({
  app, adapter, seatOf,
  subscriptions: myUsersSubscriptions,           // the host's own storage
  subscriberNow: (who) => myUsers.principalOf(who.id),
  onSubscriptionMatch: (match) => sendEmail(match.subscription.who, match.said, match.records),
});
```

#### What people could not do

The friction log (`@graview/core/friction`) is what happened before a change, or instead of one: words searched for that found nothing (`search-miss`), a question the seat could not answer (`unanswered`), an act refused with its code (`refused`), a tool call refused as `invalid` and the form that worked after it (`tool-invalid`). A page records through `recordFriction(store, draft, by)`; `openRemote` posts each to `/graview/friction`, where the handler keeps it in `friction` (any `FrictionStore`: `{ add, list }`; in memory when unsaid; `false` keeps none) with the author the session's, at most 2 KB a post and 30 a minute from one person (`frictionPerMinute`), for `frictionRetentionDays` (90). A visitor is never recorded. A GET answers the asker's own events and `frictionOf`'s counts: across distinct people, and words fewer than two people used are not said. `graview serve` keeps it in `friction.json` beside the store (`fileFriction`), which `graview mcp` on the same store writes too; `--no-friction` keeps none, and `openRemote({ friction: false })` sends none. A page that holds its own store keeps it with `openStore({ friction: browserFriction(localStorage, { key }) })`.

**What is recorded, and who sees it.** Only those four things, in the app's own words: the words searched for on the routed face's search page that found nothing (once they stand still for a moment, never each keystroke), the name of an act that was refused and the refusal's code, a question the quick ask had no answer to and the place it was asked on, and an agent's tool call refused as invalid with its sentence and the names and types (never the values) of the call that worked after it. Never a click, a selector, a record's contents or a page's address. Each event keeps who made it as a seat's kind and id, not a name or a session. A person reads their own events; everybody else — the app's keepers, a model, Graview Cloud's Insights — reads counts across distinct people, and words fewer than two people used are not said to anybody but the person who typed them. A model's digest (`frictionDigest`, `aiContextOf({ friction })`) carries no refusal's sentence. Events are kept for 90 days unless the host says otherwise, then let go on the next write; nothing of it is in the op log or an export. A visitor — somebody answering a form who never joined the app — is never recorded, on the page, in the client or at the server. A host turns it off with `friction: false` (or `graview serve --no-friction`, `graview mcp --no-friction`).

#### What the app learns from it

The app's own actor reads the friction log, the op log and the records, and suggests changes to the app itself (`learnFromUse`, `@graview/core/learn`): another word for a kind or a field people searched with and found nothing (`add-alias`), a choice for a text field whose values repeat, a date field beside dates written into words (nothing is moved), one act for two that people take one after the other, a clearer description for an act agents call wrongly, and, from counts a host passes, a place nobody opens. Each rests on at least three distinct people, never one person's habit, and says only counts: how many people, how many times. Nothing changes until a person answers. `graview learn` prints them; `--accept <key>` applies one to a document app through the editor, as one change with its lineage, and `--decline <key>` keeps the answer in `learned.json` beside the store (`fileLearned`, `learnedFileOf`), so it is never suggested again. `graview mcp` lists them with a read (`list_app_suggestions`); a seat's context never carries them.

### The live wire

`openRemote({ live: true })` holds a WebSocket to `/graview/live`, and every op is pushed down it as it lands. Calls go down it too; while it is down the client polls and posts, reconnects, and catches up from the last op it has. Polling stays: it is the wire `curl` can drive.

**A host can watch it.** `remote.status()` is `connecting`, `online`, `offline` or `held` (`RemoteStatus`), and `remote.onStatus(listener)` is told each time it changes — an offline banner's switch. It is offline while a socket that was welcomed is down and nothing has been heard since, or when a poll or a call does not reach the server (a network failure, or a 502, 503 or 504 from a gateway); online once a welcome or any answer lands, a refusal included. A call made while the server is away is not taken back: it stays shown, `remote.pending()` counts it, and it goes again the moment the server is reached. `remote.counters()` (`RemoteCounters`) counts `reconnects`, `rebases` (the server's ops landing under pending calls), `conflicts` and `resyncs`, for a beacon. Three options shape it: `backoff`, a function of the attempt in milliseconds or `{ min, max, factor }` for the jittered default (250, 10000, 2); `presenceEveryMs`, a heartbeat down the socket opted into (by default the socket says `here` only when where the client stands changes — see below); and `visible`, a predicate — while it answers false no presence is said, and in a page it reads `document.visibilityState` unless given.

| From | Message | Carries |
| --- | --- | --- |
| client | `hello` | `seq`, the last op it has (none: the welcome carries the whole state); `protocol`; `wire` (`LIVE_WIRE`); `build`, the host's build the page runs |
| client | `call` | `cid`, `calls`, `intent`, `batch`, `base` (the revision of each field it changes), and `via`: a claim of the channel, such as a guest view's `view:<name>`, which a server records only if it accepts it |
| client | `undo` | `cid`, `batches` to take back, and a `via` claim as on `call` |
| client | `here` / `bye` | a presence, as `/graview/here` takes it; gone |
| server | `welcome` | `protocol`, `wire`, `version` (the declaration it serves), `build`, `participant` (this socket's own key, built from its seat), `seq` (the last the seat is served: the server's last, or for a reader of an app that publishes the last published, with servedThrough), and the `ops` after the client's seq — or `state` in their place when they cannot catch it up (behind the compaction horizon, or a publish taken back), which may also come unasked |
| server | `ack` | `cid`, `batch`, `seq` and the `ops` the call made |
| server | `refused` / `conflict` | `cid` and the sentence; a refusal's `reason` and, when the policy knows who could, `wouldNeed`; a conflict names each field, theirs, yours and who wrote theirs |
| server | `busy` | `cid` and `retryAfter` in milliseconds: not now, and not refused — the client sends the call again after the wait |
| server | `ops` / `presence` | everybody's ops as the seat is served them, in seq order; who is here |
| server | `declaration` | `version`: the declaration changed, and the socket is served again after a new hello |
| server | `reload` | `reason` and `protocol`, the lowest served: the hello's protocol is no longer served |

Positions are cursors — opaque strings only the server that gave them reads (`Cursor`) — as `/graview/since?seq=` takes them, never a promise that a position is the head, and `hello` and `welcome` carry `WIRE_PROTOCOL`. A host on any runtime attaches a socket with `createStoreHandler(...).connect(request, { send, close })`, which reads the seat from the upgrade and answers with the connection to hand each message to; `serveStore` does this for Node's upgrade. What a seat may not see holds on the socket as on the routes, and so does its id (FR-55): no record id the seat may not see is in anything it is sent — a welcome, ops, an ack, a conflict, a route's answer. A seen record's field that names a hidden one is cleared, or, when the record cannot do without that field, the record is withheld from the seat whole; a withheld op keeps no hidden id in any primitive. `seatLens(store, principal)` is that judgment, the one every surface reads.

A host that hibernates — a Durable Object wakes on a message with no closure left — holds each socket's state itself. `liveProtocol({ store })` (from `@graview/ship/runtime`) is the same protocol as functions over the store and one plain-JSON `LiveSocketState` per socket, `{ seat, via, cursor?, participant?, build?, hostBuild?, held? }`, the thing `serializeAttachment` keeps:

```ts
// A seat's key outlives a wake: kept in the Durable Object's storage, never only in a map in memory.
// And it is the seat's, not the tab's: seatOfTab(principal) leaves the session out, so every tab is one key.
const keyOf = (principal) => {
  const seat = seatOfTab(principal);
  const key = `seat:${sha256Hex(JSON.stringify(seat)).slice(0, 24)}`;
  ctx.storage.sql.exec("INSERT OR IGNORE INTO seats (key, seat) VALUES (?, ?)", key, JSON.stringify(seat));
  return key;
};
const seatOf = (key) => {
  const row = ctx.storage.sql.exec("SELECT seat FROM seats WHERE key = ?", key).toArray()[0];
  return row ? JSON.parse(row.seat) : undefined;
};
const live = liveProtocol({ store, version: app.version, flush, seatOf });
// On the upgrade: the seat and channel, read once (handler.seatFor(request) does this with seatOf and viaOf).
ws.serializeAttachment(live.open(keyOf(principal), "web", { build }));
// On each message, after any wake:
const peer = { ...ws.deserializeAttachment(), send: (text) => ws.send(text), close: (code, reason) => ws.close(code, reason) };
const { landed, presence } = await live.receive(peer, text, whoIsHere);
const { send, ...state } = peer;
ws.serializeAttachment(state);
if (landed) live.publish(landed, otherPeers); // each as its own seat sees them, from its own cursor
```

`publish` and `tell` make each seat's view once, however many sockets it holds: a seat key is resolved once, and each run of ops is redacted and written once and sent down every socket of that seat (200 ops to 50 sockets of 5 seats: 4.7 ms, where it was 43 ms; 50 sockets of 50 seats are still 50 views). A withheld op is served under an opaque batch, `withheld:<16 hex>`, a keyed hash of its batch — the same for every op of one batch — so a seat cannot tell which session made a change it may not see; the seat that made it is served its own. The key is drawn once per store held, so a host that wakes holds a new one; `liveProtocol({ withheldKey })` keeps it the same across wakes, and is never sent to a client.

**The attachment budget.** Cloudflare refuses an attachment over 2,048 bytes, and a seat held whole is most of that: a person with fifty roles is about 1.9 kB of state on its own. So `seat` may be a host's key (a string) — `live.open("user:6b3f…", "web")` — which `liveProtocol({ seatOf: (key) => principal })` resolves on every message. Keep what it reads where a wake does not empty it — the sketch above keeps it in the Durable Object's storage; a map in memory is empty after the first wake — and make the key from `seatOfTab(principal)`, the seat without its session: a key with the session in it is one view per tab where it would be one per seat. A key the host no longer resolves is told to open again (`{ t: "error", reopen: true }` — "The host no longer knows who this socket is…"), closed with code 4000 when the peer has a `close`, and served nothing more; `openRemote` opens a new socket, the host reads the seat from its upgrade again, and what the tab had not had answered is sent again and lands once. A call's `cid` is at most 64 characters (a longer one is refused `invalid`, in words), so `held` stays small, and the client's and the host's builds are kept to 64. The budget, held by a test: a socket's state with a seat key, a busy call held and the host's own presence beside it stays within 1 KB (measured: 350 bytes of state, 692 with a presence), half the attachment, the rest the host's.

`connect()` is this protocol with the state in memory, so there is one implementation. Every `liveProtocol` option is an option of `createStoreHandler` and `serveStore` too, so a host gets it either way: `limit`, `admit`, `build` (a string, or a function of the socket), `minProtocol`, `minHostProtocol`, `refusal` and `withheldKey` by the same names; and, where the handler already has a name that reads the request, the protocol's `viaOf` as `viaClaimed` (unsaid, the handler keeps a view's `view:<name>` and no other claim) and its `seatOf` as `seatOfKey` — with `seatKey(seat)`, handed the seat without its session (`seatOfTab`), the key a socket the handler opens keeps in its state instead of the principal.

**An ack waits for `flush`, and a failed flush is never acked.** `flush(landed)` is handed every op the protocol landed that is not durable yet, in seq order — what just landed, after any a failed flush left — so a host that writes ops to a ledger writes exactly those (and skips one it is handed again). Flushes run one at a time. When one rejects, the client is refused `unavailable` ("Your change could not be saved just now. It is kept, and sent again until it is."), keeps the change, and sends it again; the socket's cursor does not move, `receive` answers no `landed`, and the ops stay in the store but are held back from every socket until a flush holds them — the change sent again, or the next change, which hands them over first. A change sent again after a failed flush is never made twice and never acked before it is durable. `createStoreHandler({ store, flush })` takes the same `flush`.

**A change anybody else hears is a change that is written**: while an op's flush is under way it is held back from every socket — pushes, and the ops a `hello` is welcomed with — and it goes down once the flush resolves (a hibernating host publishes the `landed` that `receive` or `post` answers; `createStoreHandler` does it itself). A flush that fails was heard by nobody. A host without a `flush` pushes every op the moment it lands. A whole-state read (`/graview/state`, a hello without a seq) is the store as it stands in memory.

**A host that routes its own requests** answers the routes with meaning through the same protocol, so it keeps what `createStoreHandler` does — a batch sent again answered once, a stale write a conflict, its `limit`, a refusal's reason, the ops as the seat may see them:

```ts
// POST /graview/ops, in the host's own router, after it has said who is asking:
const { status, body, headers, landed } = await live.post(await request.text(), { seat, via: "api" });
if (landed) live.publish(landed, peers);
return Response.json(body, { status, headers });
// GET /graview/state and /graview/since?seq=<cursor>, as the seat sees them:
live.state({ seat, via: "api" });
live.since(seq, { seat, via: "api" });
```

`post` answers a `WireAnswer` — `{ status, body, headers }` — and is the handler's `POST /graview/ops`: the handler calls it, so the two answer every body the same. `WireAsked` is who asks, `{ seat, via, build? }`.

**Who is here is the server's to say.** A presence carries its `kind`, a display `name` and, for an agent, `onBehalfOf` (the person's id) and `onBehalfOfName`, all built from the seat by `presenceFrom`; a client's own claim of any of them, or of another key, is not read. A socket's key is built at `hello` and said back as `welcome.participant`, and `openRemote(...).participant()` hands it on, so a client leaves itself out of who is here. Somebody without a socket — an agent acting over MCP or an RPC, a polling tab — is announced: `handler.announce(visitorPresence(seat), ttlMs)` tells every socket and poll at once and stands until `until`. The handler does this itself for every op an agent seat lands in its store (`POST /graview/ops`, an MCP handler over the same store, the host's own loop), for `VISITOR_PRESENCE_TTL_MS`; `createStoreHandler({ announceAgents: false })` turns it off and a number sets the time. An agent that only reads lands no op, so hand `handler.onCall` to `createMcpHttpHandler`'s `onCall` (`@graview/tools`): every tool call announces the agent seat the same way, reads included. A hibernating host keeps `who` itself, with `announcePresence(who, visitorPresence(seat), ttlMs)`, and hands it to `receive` and `tell`; a visitor past its `until` is never told. `nextExpiry(who)` (from `@graview/core`) says when the next visitor goes, in epoch ms, for the host's alarm: on it, `tell` the room again and the visitor is gone from every map. The handler keeps that timer itself. Each seat is told as it may see: an agent acting for a person the seat may not see is shown without `onBehalfOf` or the name. The Shell draws it as "Claude, for Ada" (`presenceName`).

**A socket holds its presence; it needs no heartbeat.** The `here` a socket says comes back from the server stamped `held: "socket"` (a client's own claim of it is dropped), and such a presence stands for as long as the server lists it — `presenceStands` and `foldPresence` do not expire it by its `at`. The host drops it when the socket closes, at once. So `openRemote` says `here` down a socket only when where it stands changes: an idle tab says nothing, and a hibernating host is not woken to hear it. A host that rebuilds `who` from its own records cannot drop the stamp: `tell(who, peers)` — and `receive(peer, text, who, peers)`, for the presence a welcome is followed by — says `held: "socket"` on every presence whose participant one of the sockets it is handed holds, whatever the host built, and says a visitor's `until` as the host gave it. A poller is still held by time (the handler's own time to live) and says where it is with every poll. A client whose own socket dropped lets the held presences it was told go after `REMOTE_PRESENCE_TTL_MS` without a list from the server. A host that keeps a socket's presence by time can ask for the old heartbeat with `presenceEveryMs`.

**The declaration changes under open tabs.** A host that adds a field calls `handler.declarationChanged({ app })` — over an adapter the handler opens the store again with `openStore`, which migrates it; over a store the host holds it is handed `{ app, store, flush?, migrated? }`. Every socket is told `declaration`; a sleeping host makes a `liveProtocol` over the new store and calls `declared(peers)`. `openRemote` asks its `resolveApp(version)` for the app at that version (a TS app imports it; a document-declared app fetches and compiles its document), opens a new remote store on the server's migrated state and hands it to `remote.onDeclaration((next, version) => …)`. The calls still on the way are offered again there under the batch they were sent in, so one the server already made is not made twice, and one that no longer fits is refused in words on `onRefusal`. No page reloads. A host whose own store judges by more than the declaration says — an owner sight Graview Cloud adds — passes `localApp: (app) => app` to shape the app the browser's store is built from, the first one and every one `resolveApp` gives, so the browser refuses only what the server would. **The host's wiring goes with it:** every listener put on the first store — `onRefusal`, `onConflict`, `onStatus`, `onBuild`, `presence.onWho`, `onDeclaration` — is carried to each store that replaces it, and `counters()` run on, so a host writes its listeners once and only swaps which store it mounts (one added again is told twice). `presence.onWho` tells a listener added late who is here already, at once, and `remote.who()` says it any time. A polling client learns it the same way: every answer a poll reads (`/graview/state`, `/graview/since`, `/graview/here`, the `/graview/ops` answer) says the declaration `version` and the host's `build`, and `openRemote` compares it on each. `version` is the host's own monotonic number for the declaration it serves — `app.version`, or a host's document version — handed to `liveProtocol({ version })` and, on the client, to `resolveApp(version)`: it names one declaration and only ever grows. A `declaration` push or a welcome with the number a client already serves is ignored, so a host that pushes twice reopens nothing.

**Version skew.** A host says its `build` (an opaque string) in every welcome; a page that said another in its hello keeps working and `remote.onBuild(…)` is told once. A host with `minProtocol` answers an older protocol's hello with `reload`: `openRemote` writes every call not yet answered to its `carry` (`{ storage, key }`, `sessionStorage` in a page), calls `reloadPage`, and the next `openRemote` with the same `carry` offers them again. A host whose build differs per upgrade — the worker that carried the socket says which shell it serves — says it per socket: `live.open(seat, via, { build })` keeps it in the socket's state as `hostBuild`, or `liveProtocol({ build: (peer) => … })` answers it from the socket. A host that changes its own half of the wire (its routing, its auth, its shell) numbers it: `openRemote({ hostProtocol })` says the number in `hello.hostProtocol`, and `liveProtocol({ minHostProtocol })` (or `createStoreHandler`'s) answers a hello below it — absent is 0 — with `reload` carrying `hostProtocol`, so an old page reloads with its calls carried exactly as for `minProtocol`. `hello.protocol` stays `WIRE_PROTOCOL`, ship's. Two codecs on one path are told apart by `hello.wire`, and by the WebSocket subprotocol `LIVE_SUBPROTOCOL` (`graview.ship.1`): `serveStore` answers it, a Worker answers its upgrade with `liveSubprotocol(request)`, and `openRemote` sends it with `subprotocol: true` or hands it to its `socket` factory. `WIRE_PROTOCOL` stays 1: every message and field is additive.

**A stale write is a conflict, not a loss.** A field's revision is the seq of the op that last wrote it (`FieldRevisions`, derived from the log). A call that carries a `base` older than the field is refused, before anything is written, naming the field, theirs and yours. `openRemote` sends one with every call and hands the refusal to `remote.onConflict(…)`, with `conflict.keepTheirs()` and `conflict.useMine()`.

**A batch is answered only to whoever made it.** A client names the batch its call lands in, so a call sent again after a lost answer is answered with the ops it made the first time — and only ever with the asking seat's own ops: a batch that holds somebody else's (another person, or the same agent acting for somebody else) is refused `invalid` in words, and so is any batch not shaped as a `Store` mints it, `batch:<tag>:<n>` or `undo:<tag>:<n>` (`isClientBatch`). A call that names none lands in a batch the server mints outside that shape. A host's own store mints there too with `new Store({ batchIds: serverBatchIds() })`, so nothing a host lands itself — a migration, a seed, an agent's RPC — is in a batch a client could have named first; `createStoreHandler` does this for the store it opens. `authoredBy(author, seat)` is the judgment of "the same seat". A batch's tag belongs to the first seat that landed under it, so nobody names another client's next batch (`batch:<her tag>:<n+1>`) before she does: a batch under somebody else's tag is refused `invalid`, and so is one under the store's own minting tag (`store.batchTag`), so even a held store that still mints `batch:<tag>:<n>` cannot have its next batch named first. **A host holding its own store should still give it `batchIds: serverBatchIds()`**: then its batches are not in a client's shape at all, and a reader of the log can tell a client's from the host's.

**A refusal says why** (FR-46). Every `refused` on the socket, and every refusing answer of `POST /graview/ops` (409, or 413 at a host's cap), carries a `reason` from a closed set, `REFUSAL_REASONS`, which never changes meaning:

| `reason` | What it means |
| --- | --- |
| `forbidden` | the seat may not: the policy, an agent's declared acts, a module turned off (for the host's own seat); `wouldNeed` names the roles that could, when the policy knows them |
| `missing` | what the call names is not there for this seat: a record that does not exist or one it may not see — answered alike, so a refusal never tells a guessed id from a real one (FR-55) — or a batch to take back |
| `invalid` | the call as sent does not fit: its arguments, one the act does not take, a call that changes nothing, the kind, an invariant, a call before `hello` |
| `limit` | the host's hard cap: the call can never succeed as asked, however long the caller waits |
| `unavailable` | the host takes no changes for a while and cannot say how long — a room read-only while it is checked, a write to storage that failed; the one refusal that is not final |
| `refused` | the act's own rule said no to a call that was well formed: a document act's condition, a TypeScript mutation's `ActRefusal` (FR-119) |

`openRemote`'s `remote.onRefusal((sentence, refusal) => …)` is handed the reason beside the sentence, and `remote.send` throws a `RemoteRefusedError` carrying it. What a person reads is said for them (`wireRefusalOf`): arguments that do not fit field by field, in the words the form asked in ("“Add a task” was not made: Name — …"), and an act the app does not have by the name the call gave and no other ("This app has no act called “dance”."). A host words a refusal itself with `liveProtocol({ refusal: (error, calls, peer) => … })`, on the socket and through `post`: it answers the `{ reason, sentence, wouldNeed? }` to send, or nothing for ship's. The routes' other refusing answers say one too: 401 `forbidden`, 404 `missing`, 400 `invalid`.

**Busy is not refused** (FR-45). A host's `limit` option — on `createStoreHandler`, `serveStore` and `liveProtocol` — is asked of every change before it is judged, with the seat, the channel, the size in bytes and the calls. It answers nothing, `{ retryAfter }`, `{ refuse }` or `{ unavailable }`:

- **busy** — `{ retryAfter }` in milliseconds, for a rate or a queue: "not now". The socket says `busy` and HTTP answers 429 with `Retry-After`. Nothing is judged and nothing is refused: `openRemote` keeps the change shown and pending and sends it again after the wait. Every later call on that socket is busy too until the held one comes again, and HTTP posts go one at a time, so a burst lands in the order it was made.

**The units, loudly.** `retryAfter` — in `limit`'s answer, in the socket's `busy`, and in the JSON body of a 429 — is **milliseconds**. The `Retry-After` header is **seconds** (or an HTTP date), as HTTP says; ship's handler rounds the wait up to whole seconds there. `openRemote` reads each in its own unit, and a host that puts seconds in the JSON body too (`retryAfter: 2` beside `Retry-After: 2`) is caught: a JSON wait under 50 beside a header that says the same number of seconds is read as those seconds.

- **refused, `limit`** — `{ refuse }`, a sentence, for a hard cap such as a message over the size a host takes: it would be refused however long the client waited, so it is refused now and taken back.
- **refused, `unavailable`** — `{ unavailable }`, a sentence, for a spell with no known end, such as a room read-only while it is checked. The socket says `refused` with the reason `unavailable` and HTTP answers 503 with it. Nothing is judged and nothing is taken back: `openRemote` keeps the change shown and pending, and sends it again after its `backoff`, with every call made behind it, until the host takes it.

**A hold is said to the page** (FR-66). A host that holds the app read-only for a spell — a room while a repair is checked — says so rather than answering every write `unavailable` in silence: `handler.hold(sentence)` and `handler.release()` on `createStoreHandler` and `serveStore`, or `liveProtocol({ held: () => sentence })` for a host that keeps the hold itself, calling `live.heldChanged(peers)` when it starts and ends. While it stands, every change that has not already landed is refused `unavailable` in that sentence before `limit` is asked, every open socket is told `{ t: "held", sentence }` (and `sentence: null` on release), and every welcome and every answer a poll reads — the state, since, here, a post's — says `held`, so a page opened during a hold knows at once. `openRemote` says it: `remote.status()` is `held`, `remote.held()` is the sentence, and `remote.onHeld(listener)` is handed it, and `null` on release — a read-only banner's switch. A change made meanwhile stays shown and pending and waits on the hold, not on the network: it is not backed off, and it goes on release, in the order it was made. The message and the field are additive to protocol 1: a client before them ignores both and backs off on `unavailable` as it did.

`limit` is asked only of a change that has not landed: a call sent again after it did — its ack lost with the socket — is answered with the ops it made, whatever the host would say now.

**A cap on what a change would do is `admit`.** `limit` is asked before a change is compiled, so it cannot count what the change would do — how many records a call removes, how many the store would hold after it — and a host's own wrapper around its acts is gone round by the socket and `POST /graview/ops`. `admit(asked, planned)` — on `liveProtocol`, `createStoreHandler` and `serveStore` — is asked after the calls (or the undo) are compiled and applied, before anything is kept, with `limit`'s `asked` and the store's own plan of the change (`PlannedChange`, from `@graview/core`): its ops and primitives, `added`, `removed` and `changed` records and links (a removed record's links among the links removed), and `nodesAfter` and `edgesAfter`. No second rehearsal on a copy: it is the store's `applyAll` asking (`ApplyOptions.admit`). Its answers mean what `limit`'s do — `{ refuse }` refused `limit` (413), `{ retryAfter }` busy (429), `{ unavailable }` refused `unavailable` (503) — and a change it answers is put back: not kept, not flushed, not sent to anybody.

```ts
admit: (asked, planned) =>
  asked.seat.kind === "agent" && planned.removed.nodes > 25
    ? { refuse: `That would remove ${planned.removed.nodes} records; an agent may remove at most 25 in one call.` }
    : planned.nodesAfter > MAX_NODES
      ? { refuse: `This app holds ${MAX_NODES} records, the most an app may hold for now.` }
      : undefined,
```

**A preview is judged as its batch would be.** `store.previewAll(calls, { author, via, admit })` takes what `applyAll` takes and runs `applyAll`'s own path on a rehearsal of the store — its graph and log copied, nobody listening — so it refuses exactly when the apply would: the policy, the seat's sight, an act's own guard, whatever `admit` throws. Otherwise it answers the ops as the log would hold them, marked not kept (ids `preview:<n>`, `kept: false`), with the rules broken after. It writes, logs and tells nothing, and spends no id the store mints next.

```ts
const would = store.previewAll(calls, { author: seat, via, admit: (planned) => caps(seat, planned) });
```

### The framework from its sources

An app that runs Graview from a checkout in development — the framework's own apps, or a product linked to a sibling checkout by path — points its bundler at each package's `src`, so an edit to the framework is live without a build. `sourceAliases(root?)` on `@graview/ship/dev` reads those aliases from every package's own `exports`, one per entry point, so a new subpath export reaches every such app without a line in its config:

```ts
import { sourceAliases } from "@graview/ship/dev";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom"],
    // The sibling checkout; left out, the one this @graview/ship was loaded from.
    alias: sourceAliases(fileURLToPath(new URL("../graview", import.meta.url))),
  },
});
```

Each export of `./dist/<path>.js` is aliased to `src/<path>.ts` (or `.tsx`), and a file shipped as it is (`@graview/guest/client.js`, the primitives' fonts) to that file. Each alias matches its specifier exactly, so `@graview/core` never swallows `@graview/core/words`; a built file with no source (`@graview/core/document.schema.json`) is left to ordinary resolution. It is an array, so an app's own aliases follow it: `[...sourceAliases(), { find, replacement }]`. `sourceEntries(root?)` lists the same exports with the file each runs from. It is for development only: an installed `@graview/ship` carries no `src`, and `sourceAliases` throws there rather than answer an empty list.

### The hosted-store contract

A third party stands up their own host — a file store or SQLite, `graview serve`, `graview mcp` — without forking anything here. Graview Cloud is the polished multi-tenant host of the same API, and it consumes this package the way any customer would.

| Concern | In the framework | In a host (Graview Cloud, or yours) |
| --- | --- | --- |
| Op log + snapshot + migrate on open | `openStore` | runs it on the server, per deployment |
| The wire | `serveStore`, `createStoreHandler`, `openRemote`, `WIRE` | production TLS, a gateway URL, the runtime it runs in |
| Who is asking | `Principal` on every `apply`; `seatOf` reads the request | maps users, keys and agents to principals; tenancy; quotas |
| Seed | read once, on an empty store | the same |
| Default content moving | `seedSteps`, `applySteps`, `graview sync-seed` | when to run it, and for whom |
| An agent attaching | `graview mcp`, `graview apply`, `--remote-url`, `--header` | issuing the keys those headers carry |
| Schema moving | `version`, `migrations[]`, `graview check` | fleet upgrades |
| Another system kept in step (a Google calendar, a Notion database, a Todoist project) | `connections` in the declaration, `runConnections` (`graview serve`, `graview preview`; `--no-sync`), credentials from the environment (`GOOGLE_*`, and NOTION_TOKEN for Notion, TODOIST_TOKEN for Todoist), one set of links shared by every connection so a Notion relation finds the record another connection keeps | each workspace's tokens, Notion secrets and Todoist tokens, through `token({ connection, declaration, refresh })`, the calendar, database or project it keeps (`calendar`, `database`, `project`), and where the engines' state is kept |

### The boundary

Anything **one** deployment needs lives here. Anything only the **operator of many** deployments needs — tenancy, provisioning, deploy-to-URL, billing, fleet upgrades, the builder UX — lives in the `graview-cloud` repo, which consumes this package the way any customer would. If Cloud ever needs a private hook into the framework, that hook is a missing public seam to fix here first.

## What it exports (182)

Read off the package's own barrel, so this is what is there today.

`actsFor`, `announcePresence`, `answerSubscriptions`, `answerViews`, `applySteps`, `applyToSnapshot`, `askLocalHub`, `assertBundle`, `assertPhotoFits`, `authoredBy`, `backendFrom`, `BROWSER_DATABASE`, `browserFriction`, `browserStartsFresh`, `bundleAppForPage`, `checkoutOf`, `conflictSentence`, `connectionsFileOf`, `contentOperation`, `copiesIn`, `COPY_REACH`, `copyKeyOf`, `countSteps`, `createBroadcastPresence`, `createBrowserAdapter`, `createFileAdapter`, `createStoreHandler`, `Cursor`, `cursorAt`, `DELIVERY_RETRIES_MS`, `DELIVERY_TIMEOUT_MS`, `drawnFrameViews`, `eventsOf`, `exportBundle`, `FIELDS_MOST`, `FIELDS_PATH`, `fileConnectionState`, `fileFrameViews`, `fileFriction`, `fileHooks`, `fileLearned`, `filesAt`, `fileSubscriptions`, `fileTold`, `fileViews`, `findBundler`, `findRecords`, `followRemovals`, `forgetFreshParam`, `FORMS_PATH`, `FRAME_VIEW_HEADERS`, `FRAME_VIEW_MAX_BYTES`, `FRAME_VIEWS_PAGE_POLICY`, `freshHref`, `FRICTION_MAX_BYTES`, `FRICTION_PATH`, `FRICTION_PER_MINUTE`, `frictionDoor`, `frictionFileOf`, `GOOGLE_TOKEN_URL`, `graviewHome`, `health`, `HeldBack`, `heldBy`, `heldDigestOf`, `holdBackend`, `holdFileOf`, `holdStore`, `homeScreenAnswer`, `HOOK_EVENTS`, `HOOKS_PER_APP`, `HOOKS_PER_SEAT`, `HOST_DOOR_PATH`, `hostApi`, `HUB_APPS_PATH`, `HUB_HEALTH_PATH`, `HUB_LINKED_PATH`, `HUB_LOCK`, `hubLockFile`, `idsOf`, `idsQuery`, `isClientBatch`, `keepsTheApp`, `KEPT_COPIES_DB`, `keptCopies`, `KeptCopies`, `keptOf`, `keyedAddress`, `learnedFileOf`, `LINKED_DOOR_PATH`, `linkedQuestionOf`, `linkedRecordsAt`, `LIVE_PATH`, `LIVE_SUBPROTOCOL`, `LIVE_WIRE`, `liveProtocol`, `liveSubprotocol`, `localHub`, `localHubDoor`, `MAX_BODY_BYTES`, `memoryFrameViews`, `memoryHooks`, `migrateProfilePeople`, `migrateSnapshot`, `NO_BUNDLER`, `NO_LOCAL_HUB`, `OPENING_SCREEN_PATH`, `OPENING_SCREEN_SETTLED`, `openRemote`, `openStore`, `opFormatOf`, `opsFor`, `payloadOf`, `pendingMigrations`, `PHOTO_BUDGET_BYTES`, `PHOTO_MAX_BYTES`, `photosUsed`, `PhotoTooLarge`, `presenceChannelName`, `presenceFrom`, `presenceSeenBy`, `preview`, `PREVIEW_APP_PATH`, `previewPrincipal`, `primitivesFor`, `primitivesForSteps`, `PRINCIPAL_KEY`, `profilePeopleCount`, `profilePeopleRenames`, `provenHub`, `readEnvFile`, `REFUSAL_REASONS`, `rememberedPrincipal`, `remoteForms`, `remoteFriction`, `RemoteRefusedError`, `remoteSubscriptions`, `remoteViews`, `renameProfilePeople`, `runConnections`, `sayHeld`, `sayRefusals`, `sayReport`, `sayStep`, `saySteps`, `scopeDirectory`, `SEAT_HEADERS`, `seatFromHeaders`, `seatHeaders`, `seatOfTab`, `SEED_SYNC_AUTHOR`, `seedRefusals`, `seedSteps`, `seqAt`, `serve`, `SERVE_KEY`, `SERVE_USAGE`, `servedAddress`, `servePreview`, `serverBatchIds`, `serveStore`, `shootOpeningScreen`, `shots`, `signatureOf`, `stepsMigration`, `storageBytes`, `SUBSCRIPTIONS_PATH`, `subscriptionsFileOf`, `syncSeed`, `TOLD_MAX_BYTES`, `TOLD_PATH`, `TOLD_PER_MINUTE`, `toldDoor`, `toldFileOf`, `UNIVERSE_PATH`, `UniverseAnswerer`, `VIEWS_PATH`, `visitorKeyOf`, `visitorPresence`, `whoFor`, `WIRE`, `wireRefusalOf`

---

What every deployment needs, hosted or self-hosted: persistence wiring, op-log-native migrations, export, health.

The page: https://graview.dev/docs/packages/ship.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
