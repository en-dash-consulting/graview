# @graview/hub

`@graview/hub` is one of the 15 npm packages of Graview, a TypeScript framework that derives an app’s interface, permissions and agent tools from one declaration. The local hub: one process on this machine that knows the Graview apps a person registered, opens each at its address and lets an agent act in each under that app's own rules. Experimental.

```sh
pnpm add @graview/hub
```

Entry points: `@graview/hub`, `@graview/hub/runtime`, `@graview/hub/runtime/in-app`

## What it is

Experimental. Every Graview app a person keeps, read as one: describe them all, find across them, and route a sentence to the app, the record and the act it is about, each app asked as the seat the person holds there.

### The universe: `@graview/hub/runtime`

Reaches no `node:` builtin, so it runs in a Worker as it runs on a laptop.

```ts
import { describeUniverse, findEverywhere, route, universeTools, type UniverseHost } from "@graview/hub/runtime";

const found = await findEverywhere(host, { person }, "florist status=open price>10");
```

A host supplies only what is its own: which apps a seat reaches, the seat it holds in each, the shapes it keeps, how a question reaches an app's store, the limits it sets, and, if it has one, a tie-break for route. The framework owns the rest: the query, pruning, the order apps are asked in, deadlines, merging, the cursor, route's matching, and every sentence an answer says.

- `describeUniverse`: every app's shape at once, trimmed to the seat, and what the seat sees of each now, a bounded number of apps at a time.
- `findEverywhere` (and `findEverywhereStream`): words, `kind:`, field conditions (`status=open`, `price>10`, `due<=2026-12-01`), `app:` and `space:`; every field that matched; slow and refused apps named, never dropped; a cursor that never widens reach.
- `route`: which app, which record, which act a sentence is about. It changes nothing.
- `universeTools`: the three as tools, for an MCP endpoint.

### The in-app end: `@graview/hub/runtime/in-app`

`answerInApp(store, app, principal, question)` answers one question as one seat, through the seat's own view of the store, inside the question's own budget. It imports none of the fan-out, so an app's server carries only it. `graview serve` and `graview preview` answer it at `POST /graview/universe`.

Graview is source-available under the Elastic License 2.0.

---

The local hub: one process on this machine that knows the Graview apps a person registered, opens each at its address and lets an agent act in each under that app's own rules. Experimental.

The page: https://graview.dev/docs/packages/hub.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
