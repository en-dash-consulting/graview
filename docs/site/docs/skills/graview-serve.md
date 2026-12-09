# graview-serve

`graview-serve` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Serve a Graview app's store over HTTP with the op log as the wire, let an agent act against it under the seat its request carries, run it off Node in a Worker, compile a document app once on the server, and look at a document with Graview's own faces and no product — and verify the server believes only the seats it should.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Serve an app, and let an agent in

`graview serve` puts the store `graview-ship` opens behind HTTP, so pages, agents and other processes act on one graph. The same routes answer off Node, and a host serving many document apps compiles each once. Putting an app on a page is `graview-host-page`; on somebody else's page, `graview-embed`.

### Do this

1. **Serve it, and let an agent in.** `graview serve <entry> --data ./data` puts the store behind HTTP with the op log as the wire; `graview mcp <entry> --remote-url <url>` and `graview apply … --remote-url <url>` are the same commands an agent uses against a folder, now against the server, judged under the seat the request carries. Put `serve` and `mcp` in the app's scripts. The routes are `WIRE`, exported and pinned by a test, and `serveStore({ seatOf })` is where a host reads its own credential from the `Request` — `openRemote({ headers })` carries whatever it asks for. Off Node (a Worker, a Durable Object, Deno), `createStoreHandler` from `@graview/ship/runtime` answers the same routes as `handle(request)`. A store believes the seat headers the framework's clients send only with `trustSeatHeaders: true` (`graview serve` sets it on 127.0.0.1 and refuses another `--host` without `--trust-seat-headers`); with neither, it answers 401. On 127.0.0.1 it answers only its own origin, and a page on another one `--allow-origin` names (a dev server's app that opens the store with `openRemote`), and no header there names the system's seat. Each run there mints a key and believes only a request carrying it, so another account on the machine cannot claim a seat: hand `openRemote`, `--remote-url` and a page's own server parameter the address it printed, whole (`?graview_key=…`); health answers without it.

1. **A host serving document apps compiles once, on the server.** Send `serializeCompiled(compileDocument(document))` beside the document, and build the app in the page with `appFromOrCompile({ compiled, document })` from `@graview/core/compiled` — never `@graview/core/document`, which brings the compiler back into the first chunk. A compiled app of another format (`graview-compiled@1` today), or made from another document than the one beside it, is not built and the document is compiled instead; `pnpm verify hosted` says what the page carries.

1. **Look at a document with no product.** `graview preview <document.json> --seed <snapshot.json>` is `serve` with Graview's own faces over the store — the scene and Pages, in memory unless `--data` says where, which it then holds: `sync-seed --apply` and `apply` refuse until it stops (Ctrl-C or `kill` stops it within seconds, open pages or not; a hold whose process died is taken over, and says so) — and `graview shots … --places home,overview --out shots` photographs named places headless (Playwright is yours to install). Like `serve`, each preview run mints a key and every address it prints carries it: open one of those, since nothing but health answers without it. Prove a change to an emitted document with these, not hand-written screenshots. In a test, `compileDocumentFiles(path, { seed })` from `@graview/core/testing` reads the document where it lives — no fixture copy to drift.

### Then find out whether it worked

```sh
npx graview check ./src/domain/app.ts
```

Then serve it and act against it: `graview mcp <entry> --remote-url <url>` with the address `serve` printed, take one act, and read that the store's log carries it under the seat the request named. Ask once without the key and once from another origin, and read the 401 and the refusal. For a document app, `pnpm verify hosted` says what the page carries up front.

### What the check cannot see

- Whether the host's `seatOf` maps a credential to the right principal: the store judges whatever seat it is handed. Test it with two people.
- Whether `--trust-seat-headers` is safe where you set it: it is the whole boundary between a request and a seat, so set it only behind something that strips those headers from the outside.
- Whether the routes are reachable where the deployment puts them: a proxy that rewrites a path breaks `WIRE` quietly. Curl health through it.

---

Serve a Graview app's store over HTTP with the op log as the wire, let an agent act against it under the seat its request carries, run it off Node in a Worker, compile a document app once on the server, and look at a document with Graview's own faces and no product — and verify the server believes only the seats it should.

The page: https://graview.dev/docs/skills/graview-serve.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
