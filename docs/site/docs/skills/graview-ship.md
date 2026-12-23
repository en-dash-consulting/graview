# graview-ship

`graview-ship` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Deploy a Graview app — persistence, op-log-native migrations, export and health, the store served over HTTP to pages and agents, and edits that reach readers only once published — with one declaration and one adapter, self-hosted or behind a service.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Ship a Graview app

`@graview/ship` holds what every deployment needs. One `defineApp` declaration plus one persistence adapter is a running deployment; nothing here requires a service. A graph projected from another system, or synced back to it, is `graview-sync`; serving it over HTTP is `examples/serve.md`.

### Do this

1. **Open the store through ship**, not by hand:

```ts import { createFileAdapter, openStore } from "@graview/ship";

const opened = await openStore({ app, adapter: createFileAdapter("./data") }); // opened.store is an ordinary Store; every applied diff is appended to // the log and the snapshot rewritten, serialized in order. Hand off with // `await opened.flush()` before close/exit — writes are async. // One writer per scope: opening it twice interleaves and clobbers. ```

The file adapter is deliberately readable: `snapshot.json`, append-only `log.jsonl`, `meta.json` with the stored schema version. The core's sqlite adapter is the scale answer.

**In the page, with no server**, the browser adapter stores the same three things in IndexedDB (localStorage only where IndexedDB will not open; a store localStorage already holds is carried forward on its first open). An edit is kept when `apply` returns, not when IndexedDB commits: a journal in localStorage holds what IndexedDB has not yet, and the next open puts it back, so a page left at once loses nothing. It slots into the same call — import it from `@graview/ship/browser` so the bundler never meets `node:fs`:

```ts import { browserStartsFresh, createBrowserAdapter, forgetFreshParam, openStore } from "@graview/ship/browser";

const opened = await openStore({ app, adapter: createBrowserAdapter(), seed, fresh: browserStartsFresh(), // Start fresh (freshHref) asks; a driven browser gets it unless ?remember=1 }); forgetFreshParam(); // the seed is the FIRST load, not every load ```

Reopened, the store carries its persisted history: earlier edits are in the activity, attributed, and undoable. Give the person a visible way back — `StartFresh` from `@graview/primitives`, or `remembers: true` on the pages context — because a demo that can be edited into a corner with no exit teaches distrust. The sample apps' `main.tsx` files are the worked examples; `pnpm remember` is the harness that holds them to it.

**The seed is read once**, into an empty store. When the default content moves afterwards, do not delete the store to see it — diff and land it:

```sh graview sync-seed ./dist/domain/app.js --seed ./src/data/example.json --data ./data graview sync-seed ./dist/domain/app.js --seed ./src/data/example.json --data ./data --apply ```

The first prints the content steps — `task t-van is put`, `today is patched: label`, `today holds t-van is tied` — and writes nothing, or exits 1 naming every record, field and declared limit the store would refuse (`Step: Too big: expected number to be <=4`); the second lands them as one operation authored `system · ship:sync-seed`, logged, undoable, leaving what people made alone unless `--prune` says otherwise. The same five steps (`put-node`, `patch-node`, `drop-node`, `put-edge`, `drop-edge`) go in `migrations[]` through `stepsMigration` when every installation should get them.

1. **Version the declaration, and migrate in primitives.** When the schema changes shape:

```ts defineApp({ ..., version: 2, migrations: [{ from: 1, to: 2, title: "size words become bed counts", apply: (snapshot) => snapshot.nodes .filter((node) => node.kind === "plot") .map((node) => ({ op: "patch-node", id: node.id, before: { size: node.size, beds: undefined }, after: { size: undefined, beds: node.size === "large" ? 6 : 2 } })), }], }) ```

A migration answers in the op log's own five words, so running one appends ordinary operations — authored `system · ship:migration`, stating intent, undone like any other. `openStore` runs the pending chain on load. `graview check` refuses a chain with a hole or a multi-version jump (`migration-gap`, `migration-not-single-step`) before deploy time finds it. `openStore` also renames profiles' people an earlier version kept. `graview serve <entry> --dry-run` says what opening would migrate, writing nothing (`profilePeopleCount` per store).

1. **Export is the exit.** `exportBundle(app, store)` — graph, attributed history and version in one JSON shape; `assertBundle` refuses someone else's app or a newer version, plainly. A tenant who cannot leave was never a customer.

1. **Health is coherence, not liveness.** `health(store)` reports sizes, standing and dangling edges — poll it per deployment, curl it self-hosted.

**Limits are data.** How much an app may hold and one change may carry, and how far a read pages, is `AppLimits` on `@graview/core/limits`, with `DEFAULT_LIMITS` (20,000 records, 10,000 primitives and 4 MB an op, a seat's host window of 500). Hand your plan's numbers, any part of the shape, as `limits` to `serveStore` or `createStoreHandler` (or `StoreOptions.limits`): a change over them is refused whole, `limit` (413), in a sentence naming the limit. With none, nothing is refused for its size. `limitsUsage(store)` measures what the app holds; `describeApp(app, { usage })` says it.

**Files are yours to store.** An `image`/`file` field keeps a `FileValue`; its `href` is your path; a document's `preview: { src }`, a picture of it. Hand `mount` `files: { upload, maxBytes, kinds }` (dev: `devFiles()`; under a base, `filesAt(base + "/graview/files")`). Serve each as its bytes' type, `nosniff`, a `sandbox` CSP on all but a PDF (an SVG runs script otherwise), only to a seat that `seesId` a record holding it. A page with a CSP allows the files route in `object-src`, or a PDF is its one line, Open / Download, and no box.

1. **Serve it, and let an agent in** — over HTTP, off Node, or as a document app a host compiles once — is `examples/serve.md`. Edits that reach readers only when published are `examples/publishing.md`. A host that runs its own sockets (`liveProtocol`) keeps one `LivePeer` per socket for the socket's whole life, the same object to `receive` and `publish`: one built afresh per publish is a page the protocol knows nothing of, sent (where a sight follows another record or reads the clock) its whole state on every write. After hibernation, rebuild it once from the socket's attachment and keep it.

1. **A public app is found by search and AI.** Served signed out, each page gets its title, description, canonical address, share card and schema.org data, with a sitemap, robots rules, `llms.txt` and each page as Markdown — all read as the signed-out seat, so nothing kept from a visitor is in any of it. Say how in one key, `findable` (`false` turns it off: every page `noindex`); `graview check` holds it (`findable-*`). The declaration, the outputs and the call a host makes (`answerFound`) are `examples/found.md`.

### Then find out whether it worked

Write, close, reopen, and read: the graph must survive the round trip and the persisted log must carry your ops with their authors. The framework's own rehearsal (`pnpm smoke`) does exactly this from packed tarballs — `theDeploymentShipped` is the verdict to mimic.

### What the check cannot see

- Whether your migration is the RIGHT transform — the chain being unbroken says nothing about the data arriving meaningful. Migrate a copy of real data and read it before shipping the step.
- Whether the adapter's storage location survives your deployment story (containers with ephemeral disks lose a file adapter's whole point).
- Whether the export round-trips: rehearse an import into a fresh deployment, the way the framework's smoke run does — do not assume it.

### The boundary

Anything ONE deployment needs belongs in ship: the op log, the snapshot, migrating on open, the wire, a principal on every apply, the seed at first install, content steps, the agent's door on the dev server (`localIntelligence`, taught in `graview-desk`), connections (`graview-sync`). Tenancy, provisioning, billing, quotas and fleet upgrades belong to the operator of many — a service consuming ship like any customer, with its own `seatOf` mapping people and keys to principals. The concern table is in `@graview/ship`'s README; a third party can stand up their own host from it without forking anything.

### A public app is found by search and AI

An app its host serves to people signed out can be found by search engines, answer engines and AI assistants. Everything they are told is read as the seat a signed-out visitor is served — its sights, its hidden fields, and in an app that publishes only the last publish — so a record or a field a visitor may not see is in none of it. Serving the app is `graview-ship` and `examples/serve.md`; who sees what is `graview-sight`.

#### Do this

1. **Say how, in one key.** Absent, a public app is found with defaults.

```ts findable: { title: "Lions under-tens", // a search result's name; else the brand's, else the app's description: "Saturday games and what parents ask.", // else purpose.for ai: false, // AI crawlers kept out, no llms.txt or Markdown hide: { kinds: ["note"], places: ["the-week"], records: ["game:called-off"] }, kinds: { game: { is: "event", fields: { startDate: "kickoff", location: "pitch" } }, question: { is: "faq", fields: { answer: "answer" } }, }, } ```

`findable: false` turns it off: every page says `noindex`, no sitemap, no structured data, no `llms.txt`. A hidden kind, place or record is still opened by a visitor who may; it is left out of the sitemap and `llms.txt`, and its page says `noindex`.

1. **What each kind is.** `is` is one of `event`, `place`, `product`, `article`, `person` and `faq`; `fields` names the field that fills each property (`startDate`, `endDate`, `location`, `organizer` for an event; `address`, `geo`, `telephone`, `openingHours` for a place; `price`, `sku`, `brand` for a product; `datePublished`, `author`, `articleBody` for an article; `jobTitle`, `email`, `telephone`, `worksFor` for a person; `answer` for a question), and `name`, `description` and `image` for any. A property left out is guessed — the kind's date, a place field, its first picture, a field named for it — never a phone or an email, which only a declaration fills. A relation fills `location`, `organizer`, `author`, `worksFor` and `brand` with the name of the record it reaches. A kind that says no type is a web page with its name, its describe line and its picture.

1. **What a host serves.** `@graview/pages/found` (no React, Node or a Worker): `answerFound(store, app, path, { site, public?, seat?, files?, pages? })` answers `/robots.txt`, `/sitemap.xml`, `/llms.txt`, a page's Markdown (`/games/game-1.md`, the home's `/index.md`) and, with `pages: true`, a page's plain HTML at its address, as `{ status, type, body, headers }`; undefined for anything else. `foundHead(store, app, address, options)` is a page's head alone — `html` to write after a host's own `<title>`, with `title`, `index` and `jsonLd`. `site` is the absolute address the app is at (`https://example.com/a/lions`); `public` defaults to whether the app's own policy shows the signed-out seat (`SIGNED_OUT`, or the `seat` a host serves visitors as) any record — an app with no policy is not public. `graview serve` answers them all (`--site` names the address; unsaid, the one it listens on), whatever seat a request's headers name. A page a visitor may not open is left to the host.

#### Then find out whether it worked

`graview check` says a malformed `findable` (`findable-shape`; one that reaches a host is read as off), and names a kind, place, property or field it names that the app has not got (`findable-kind`, `findable-place`, `findable-property`, `findable-field`), and warns of a question with no answer (`findable-answer`) and a title or description longer than a result shows (`findable-long`). Then fetch the sitemap and open every address in it as a visitor, and grep every output for a value you keep from visitors: it must be in none.

*From `examples/found.md`.*

### Edits reach readers when somebody publishes them

By default an app is live: every edit reaches every seat as it is made. An app with editors and readers — a menu, a schedule, a handbook — often wants the editors' half-done work kept from the readers until somebody says it is ready. That is one declaration, and the store keeps both. Storing and serving the app is `graview-ship` and `examples/serve.md`.

#### Do this

1. **Edits reach readers when published, if you say so.** `publishing: { mode: "on-publish", working: ["editor"] }` on the declaration (absent, `"live"`: as they are made). The working roles, and an agent acting for one, edit the head live; every other seat — a visitor, an embed, a static page, a linked read — is served the last publish. A publisher (`publishers`, else `working`) runs the built-in `publish` act; undoing it takes readers back. Writes always land on the head: a visitor's answer reaches readers with the next publish. `?as=published` shows a collaborator what readers see, and `unpublished(store)` from `@graview/core/history` says what is waiting. A server loads `@graview/core/publishing` (ship does). Hand `app.publishing` to any store you make yourself — `openStore` and the embed do — and prove it by opening the app as a visitor.

1. **Publish on a clock.** End a workflow's steps (`graview-workflows`) with `{ "publish": "head" }`: every draft, as the step reaches it, under the same `approve`. `"run"` publishes only through what the run read and made; asked, a yes publishes the drafts as they stand then. The dry run says "It would publish 3 changes (seqs 0 to 2)", and `run.published` names the count and the seqs. In a live app the step is `workflow-publish-live`.

#### Then find out whether it worked

```sh
npx graview check --document app.json
```

It refuses a publishing app no role works on (`publishing-nobody-working`), a working role or a publisher the policy does not name (`publishing-unknown-role`), and an act of the app's own called `publish` (`publishing-act-taken`), which would keep readers where they are for good; it warns a publisher who is not a working role (`publishing-publisher-not-working`), who would publish what they cannot see. Report what it said.

Then try it: edit as a working role, open the app as a visitor and read that the edit is not there; publish, and read that it is; undo the publish and read that it is gone again. `?as=published` shows the same from the editor's own seat.

#### What the check cannot see

- Whether the roles that work on the app are the right ones: a role named in `working` is served the head, half-done edits and all.
- Whether a store you made yourself was handed `app.publishing`: without it, every seat is served the head and nothing says so. Open it as a visitor.
- Whether readers should see a visitor's own answer at once: it lands on the head and waits for the next publish.

*From `examples/publishing.md`.*

### Serve an app, and let an agent in

`graview serve` puts the store `graview-ship` opens behind HTTP, so pages, agents and other processes act on one graph. The same routes answer off Node, and a host serving many document apps compiles each once. Putting an app on a page is `graview-host-page`; on somebody else's page, `graview-embed`.

#### Do this

1. **Serve it, and let an agent in.** `graview serve <entry> --data ./data` puts the store behind HTTP with the op log as the wire; `graview mcp <entry> --remote-url <url>` and `graview apply … --remote-url <url>` are the same commands an agent uses against a folder, now against the server, judged under the seat the request carries. Put `serve` and `mcp` in the app's scripts. The routes are `WIRE`, exported and pinned by a test, and `serveStore({ seatOf })` is where a host reads its own credential from the `Request` — `openRemote({ headers })` carries whatever it asks for. Off Node (a Worker, a Durable Object, Deno), `createStoreHandler` from `@graview/ship/runtime` answers the same routes as `handle(request)`. A store believes the seat headers the framework's clients send only with `trustSeatHeaders: true` (`graview serve` sets it on 127.0.0.1 and refuses another `--host` without `--trust-seat-headers`); with neither, it answers 401. On 127.0.0.1 it answers only its own origin, and a page on another one `--allow-origin` names (a dev server's app that opens the store with `openRemote`), and no header there names the system's seat. Each run there mints a key and believes only a request carrying it, so another account on the machine cannot claim a seat: hand `openRemote`, `--remote-url` and a page's own server parameter the address it printed, whole (`?graview_key=…`); health answers without it.

1. **A host serving document apps compiles once, on the server.** Send `serializeCompiled(compileDocument(document))` beside the document, and build the app in the page with `appFromOrCompile({ compiled, document })` from `@graview/core/compiled` — never `@graview/core/document`, which brings the compiler back into the first chunk. A compiled app of another format (`graview-compiled@1` today), or made from another document than the one beside it, is not built and the document is compiled instead; `pnpm verify hosted` says what the page carries.

1. **Look at a document with no product.** `graview preview <document.json> --seed <snapshot.json>` is `serve` with Graview's own faces over the store — the one face (Page, Nearby, Map), in memory unless `--data` says where, which it then holds: `sync-seed --apply` and `apply` refuse until it stops (Ctrl-C or `kill` stops it within seconds, open pages or not; a hold whose process died is taken over, and says so) — and `graview shots … --places home,overview --out shots` photographs named places headless (Playwright is yours to install). Like `serve`, each preview run mints a key and every address it prints carries it: open one of those, since nothing but health answers without it. Prove a change to an emitted document with these, not hand-written screenshots. In a test, `compileDocumentFiles(path, { seed })` from `@graview/core/testing` reads the document where it lives — no fixture copy to drift.

1. **Let an automation tool in.** `graview serve` answers the host API Graview Cloud answers too: the acts a seat may run with their arguments' JSON Schema (`/api/apps/{app}/acts`), its records (`/records`), an act run (`POST …/acts/{act}` with `{ args }`), and webhooks a client makes for itself (`POST /api/hooks` with `{ app, url, events }`), each judged as the seat that made it sees the app, signed with the secret it was shown once. The n8n node `n8n-nodes-graview` is that client: its Graview API credential takes the address `serve` printed and its key as the token (set `GRAVIEW_SERVE_KEY` so a restart keeps it), and its trigger fires on a new message, a record added or changed, or a field reaching a value. Off Node, hand `createStoreHandler` `hostApi: hostApi()`.

#### Then find out whether it worked

```sh
npx graview check ./src/domain/app.ts
```

Then serve it and act against it: `graview mcp <entry> --remote-url <url>` with the address `serve` printed, take one act, and read that the store's log carries it under the seat the request named. Ask once without the key and once from another origin, and read the 401 and the refusal. For a document app, `pnpm verify hosted` says what the page carries up front.

#### What the check cannot see

- Whether the host's `seatOf` maps a credential to the right principal: the store judges whatever seat it is handed. Test it with two people.
- Whether `--trust-seat-headers` is safe where you set it: it is the whole boundary between a request and a seat, so set it only behind something that strips those headers from the outside.
- Whether the routes are reachable where the deployment puts them: a proxy that rewrites a path breaks `WIRE` quietly. Curl health through it.

*From `examples/serve.md`.*

---

Deploy a Graview app — persistence, op-log-native migrations, export and health, the store served over HTTP to pages and agents, and edits that reach readers only once published — with one declaration and one adapter, self-hosted or behind a service.

The page: https://graview.dev/docs/skills/graview-ship.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
