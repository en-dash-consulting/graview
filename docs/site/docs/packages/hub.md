# @graview/hub

`@graview/hub` is one of the 15 npm packages of Graview, a TypeScript framework that derives an app’s interface, permissions and agent tools from one declaration. The local hub: one process on this machine that knows the Graview apps a person registered, opens each at its address and lets an agent act in each under that app's own rules. Experimental.

```sh
pnpm add @graview/hub
```

Entry points: `@graview/hub`, `@graview/hub/cli`

## What it is

The local hub: one process on this machine that knows the Graview apps a person registered with it, opens each at its address, and lets an agent act in each under that app's own rules. Experimental.

```sh
graview hub start               # on 127.0.0.1:4977; prints the address to open and the line for an agent
graview hub add .               # register this checkout, at the address its declaration says
graview hub list                # each app, whether it can be read now, and its checkouts
graview hub open @neumo/pricing # print (and open) where an app opens
graview hub stop
```

The command line is the `graview` package; `graview hub` dispatches to this one's `./cli`. Nothing here is a product's dependency.

### What it keeps

Graview's folder is `~/.graview`, or the folder `GRAVIEW_HOME` names (every test and harness names one, so a person's own is never touched):

| File | What |
| --- | --- |
| `hub.json` | The registry: each app by its address (`@<space>/<app>`), with its checkouts and the one that is current |
| `hub.lock` | Who runs the hub and where it answers, in a store hold's shape; a lock left by a process that died is taken over |
| `hub/hub.log` | What the hub did |
| `door-key` | This machine's user's key, which the dev servers' doors ask for |
| `hub-key` | The hub's own key, made from `door-key` and written when the hub starts; the hub asks for this one, and nothing else does |

### Registering

Explicit, always: `graview hub add`, or **Register with local hub** in the profile menu of an app's own page (`graview preview`, or a dev server with `devHub()` from `@graview/ship/dev`). `graview serve --hub` registers as it starts. A second checkout of an address already registered is added beside the first when the two share git history, and the first stays current until `graview hub use` chooses another; a folder that declares the same address with no shared history is refused, unless `--same-app` says it is a copy.

### What it serves

| Path | What |
| --- | --- |
| `/` | The apps registered here, each linked |
| `/@<space>/<app>/` | The app's own page: through the `serve` or `preview` that holds its store, or served by the hub when nobody does. It never opens a store another process holds. |
| `/@<space>/<app>/mcp` | The app's own tools, as `graview mcp` gives them, over Streamable HTTP, acting under the app's rules and what its seat may see |
| `/mcp` | The hub's own tools: `describe_universe` lists the apps, `open_app` says where one opens and where its tools are |
| `/hub/apps`, `/hub/health` | Registering, removing and listing; health |

It listens on 127.0.0.1 only and answers only this machine's user: a program sends the hub's key as `Authorization: Bearer`, and a page is given a cookie, good until the hub stops, for opening the address `graview hub start` printed. An app's own server sends the key only once the listener at the lock's address has proved it holds it.

An app served on `localhost` is told to the hub at `127.0.0.1` when it listens there (`graview serve` and `graview preview` do by default): a browser counts the two names as different sites, and a link from the hub's page would otherwise arrive without the app's cookie.

```sh
claude mcp add --transport http graview http://127.0.0.1:4977/mcp --header "Authorization: Bearer $(cat ~/.graview/hub-key)"
```

### The main entry

For a host or a test that runs the hub in its own process: `startHub`, `registerFolder`, `listApps`, `readRegistry` and the rest. `./cli` is `hub(argv)` and `HUB_USAGE`.

License: Elastic License 2.0.

## What it exports (28)

Read off the package's own barrel, so this is what is there today.

`addCheckout`, `addressOfPath`, `currentOf`, `emptyRegistry`, `formatAddress`, `gitFacts`, `hasStore`, `holderOf`, `HUB_PERSON`, `HUB_PORT`, `hubFiles`, `hubHome`, `hubPathOf`, `listApps`, `parseAddress`, `readCheckout`, `readRegistry`, `registerFolder`, `removeFrom`, `sayApp`, `slugOf`, `startHub`, `stateOf`, `storeOf`, `unregister`, `useCheckout`, `useFolder`, `writeRegistry`

---

The local hub: one process on this machine that knows the Graview apps a person registered, opens each at its address and lets an agent act in each under that app's own rules. Experimental.

The page: https://graview.dev/docs/packages/hub.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
