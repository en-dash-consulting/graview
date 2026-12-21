---
name: graview-ship
description: Deploy a Graview app — persistence, op-log-native migrations, export and health, the store served over HTTP to pages and agents, and edits that reach readers only once published — with one declaration and one adapter, self-hosted or behind a service.
---

# Ship a Graview app

`@graview/ship` holds what every deployment needs. One `defineApp`
declaration plus one persistence adapter is a running deployment; nothing
here requires a service. A graph projected from another system, or synced back
to it, is `graview-sync`; serving it over HTTP is `examples/serve.md`.

## Do this

1. **Open the store through ship**, not by hand:

   ```ts
   import { createFileAdapter, openStore } from "@graview/ship";

   const opened = await openStore({ app, adapter: createFileAdapter("./data") });
   // opened.store is an ordinary Store; every applied diff is appended to
   // the log and the snapshot rewritten, serialized in order. Hand off with
   // `await opened.flush()` before close/exit — writes are async.
   // One writer per scope: opening it twice interleaves and clobbers.
   ```

   The file adapter is deliberately readable: `snapshot.json`, append-only
   `log.jsonl`, `meta.json` with the stored schema version. The core's
   sqlite adapter is the scale answer.

   **In the page, with no server**, the browser adapter stores the same
   three things in IndexedDB (localStorage only where IndexedDB will not
   open; a store localStorage already holds is carried forward on its first
   open). An edit is kept when `apply` returns, not when IndexedDB commits:
   a journal in localStorage holds what IndexedDB has not yet, and the next
   open puts it back, so a page left at once loses nothing. It slots into the same call — import it from
   `@graview/ship/browser` so the bundler never meets `node:fs`:

   ```ts
   import { browserStartsFresh, createBrowserAdapter, forgetFreshParam, openStore }
     from "@graview/ship/browser";

   const opened = await openStore({
     app, adapter: createBrowserAdapter(), seed,
     fresh: browserStartsFresh(),   // Start fresh (freshHref) asks; a driven browser gets it unless ?remember=1
   });
   forgetFreshParam();              // the seed is the FIRST load, not every load
   ```

   Reopened, the store carries its persisted history: earlier edits are in
   the activity, attributed, and undoable. Give the person a visible way
   back — `StartFresh` from `@graview/primitives`, or `remembers: true` on
   the pages context — because a demo that can be edited into a corner with
   no exit teaches distrust. The sample apps' `main.tsx` files are the
   worked examples; `pnpm remember` is the harness that holds them to it.

   **The seed is read once**, into an empty store. When the default content
   moves afterwards, do not delete the store to see it — diff and land it:

   ```sh
   graview sync-seed ./dist/domain/app.js --seed ./src/data/example.json --data ./data
   graview sync-seed ./dist/domain/app.js --seed ./src/data/example.json --data ./data --apply
   ```

   The first prints the content steps — `task t-van is put`, `today is
   patched: label`, `today holds t-van is tied` — and writes nothing, or
   exits 1 naming every record, field and declared limit the store would
   refuse (`Step: Too big: expected number to be <=4`); the
   second lands them as one operation authored `system · ship:sync-seed`,
   logged, undoable, leaving what people made alone unless `--prune` says
   otherwise. The same five steps (`put-node`, `patch-node`, `drop-node`,
   `put-edge`, `drop-edge`) go in `migrations[]` through `stepsMigration`
   when every installation should get them.

2. **Version the declaration, and migrate in primitives.** When the schema
   changes shape:

   ```ts
   defineApp({
     ...,
     version: 2,
     migrations: [{
       from: 1, to: 2,
       title: "size words become bed counts",
       apply: (snapshot) => snapshot.nodes
         .filter((node) => node.kind === "plot")
         .map((node) => ({ op: "patch-node", id: node.id,
           before: { size: node.size, beds: undefined },
           after:  { size: undefined, beds: node.size === "large" ? 6 : 2 } })),
     }],
   })
   ```

   A migration answers in the op log's own five words, so running one appends
   ordinary operations — authored `system · ship:migration`, stating intent,
   undone like any other. `openStore` runs the pending chain on load.
   `graview check` refuses a chain with a hole or a multi-version jump
   (`migration-gap`, `migration-not-single-step`) before deploy time finds it.
   `openStore` also renames profiles' people an earlier version kept.
   `graview serve <entry> --dry-run` says what opening would migrate,
   writing nothing (`profilePeopleCount` per store).

3. **Export is the exit.** `exportBundle(app, store)` — graph, attributed
   history and version in one JSON shape; `assertBundle` refuses someone
   else's app or a newer version, plainly. A tenant who cannot leave was
   never a customer.

4. **Health is coherence, not liveness.** `health(store)` reports sizes,
   standing and dangling edges — poll it per deployment, curl it self-hosted.

   **Limits are data.** How much an app may hold and one change may carry,
   and how far a read pages, is `AppLimits` on `@graview/core/limits`, with
   `DEFAULT_LIMITS` (20,000 records, 10,000 primitives and 4 MB an op, a
   seat's host window of 500). Hand your plan's numbers, any part of the
   shape, as `limits` to `serveStore` or `createStoreHandler` (or
   `StoreOptions.limits`): a change over them is refused whole, `limit`
   (413), in a sentence naming the limit. With none, nothing is refused
   for its size. `limitsUsage(store)` measures what the app holds;
   `describeApp(app, { usage })` says it.

   **Files are yours to store.** An `image`/`file` field keeps a `FileValue`;
   its `href` is your path; a document's `preview: { src }`, a
   picture of it. Hand `mount` `files: { upload, maxBytes, kinds }`
   (dev: `devFiles()`; under a base, `filesAt(base + "/graview/files")`).
   Serve each as its bytes' type, `nosniff`, a `sandbox` CSP on all but a
   PDF (an SVG runs script otherwise), only to a seat that `seesId` a record
   holding it. A page with a CSP allows the files route in `object-src`,
   or a PDF is its one line, Open / Download, and no box.

5. **Serve it, and let an agent in** — over HTTP, off Node, or as a
   document app a host compiles once — is `examples/serve.md`. Edits that
   reach readers only when published are `examples/publishing.md`.
   A host that runs its own sockets (`liveProtocol`) keeps one `LivePeer`
   per socket for the socket's whole life, the same object to `receive`
   and `publish`: one built afresh per publish is a page the protocol
   knows nothing of, sent (where a sight follows another record or reads
   the clock) its whole state on every write. After
   hibernation, rebuild it once from the socket's attachment and keep it.

6. **A public app is found by search and AI.** Served signed out, each page
   gets its title, description, canonical address, share card and
   schema.org data, with a sitemap, robots rules, `llms.txt` and each page
   as Markdown — all read as the signed-out seat, so nothing kept from a
   visitor is in any of it. Say how in one key, `findable` (`false` turns
   it off: every page `noindex`); `graview check` holds it
   (`findable-*`). The declaration, the outputs and the call a host makes
   (`answerFound`) are `examples/found.md`.

## Then find out whether it worked

Write, close, reopen, and read: the graph must survive the round trip and
the persisted log must carry your ops with their authors. The framework's
own rehearsal (`pnpm smoke`) does exactly this from packed tarballs —
`theDeploymentShipped` is the verdict to mimic.

## What the check cannot see

- Whether your migration is the RIGHT transform — the chain being unbroken
  says nothing about the data arriving meaningful. Migrate a copy of real
  data and read it before shipping the step.
- Whether the adapter's storage location survives your deployment story
  (containers with ephemeral disks lose a file adapter's whole point).
- Whether the export round-trips: rehearse an import into a fresh
  deployment, the way the framework's smoke run does — do not assume it.

## The boundary

Anything ONE deployment needs belongs in ship: the op log, the snapshot,
migrating on open, the wire, a principal on every apply, the seed at first
install, content steps, the agent's door on the dev server (`localIntelligence`,
taught in `graview-desk`), connections (`graview-sync`).
Tenancy, provisioning, billing, quotas and fleet upgrades belong to the
operator of many — a service consuming ship like any customer, with its own
`seatOf` mapping people and keys to principals. The concern table is in
`@graview/ship`'s README; a third party can stand up their own host from
it without forking anything.
