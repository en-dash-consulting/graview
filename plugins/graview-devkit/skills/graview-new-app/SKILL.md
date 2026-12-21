---
name: graview-new-app
description: Start a product on Graview in its own repository — the shape of the declaration, the shell that comes for free, the order that turns a scaffold into a product, and the CI that keeps it honest afterwards.
---

# Start a product on Graview

Graview ships as packages that share one version. A product built on it lives in **its own
repository** and depends on them the way any other consumer does. This is the
setup that gets you from nothing to something that can tell you when you have
broken it.

## Start with the scaffolder

```sh
# from anywhere: the packages are on npm
npm create graview@latest my-app        # or: pnpm create graview my-app
# or from a framework checkout, consuming it by path:
pnpm install && pnpm build
pnpm graview create ../my-app --link . --name "My App" --kind thing
```

Put the product BESIDE the framework, never inside its git tree; `--link`
names it relative to where you run the command. `--workspace` writes the
layout every real product ends up with (a root, the app under `app/`, the
harnesses beside it); `--merge` starts in a repository that already has a
README, naming collisions rather than writing over them.

It claims an address, `address: "@<space>/<app>"` (`--space`, else the git
remote's owner): two checkouts claiming one are one app; a host of many
apps may give it another.

It writes exactly the shape below — one kind with `creates`, `connects`,
`writes` and a `lifecycle`, one rule with its repair, the one routed
face at `/`, a headless test, a CI workflow — installs it, installs these skills
into it, and makes the first commit ("My App, on Graview"; staged instead
when git has no identity). `AGENTS.md` at the root says the loop, the rules
and the skills, and `CLAUDE.md` imports it; `verify` rewrites `docs/agents.md`
and `docs/llms.txt`, which are committed. Run its `verify`, then replace the
first kind with the product's own.
The rest of this skill is what each part is for.

A public website kept as an app starts from `--template site`: the
design at `/` for visitors, the owner's desk at `/desk`, one store, every
word a record (`graview-pages`, "A site"). Built in TypeScript and moving
to a host that takes documents, `graview document src/domain/app.ts --out
app.json` writes the declaration and lists what it cannot say (code acts,
rules judged in code and their repairs). A JSON file the face rightly
reads as an asset (survey geometry, map data) is marked in package.json
with its reason, `"graview": { "assets": { "src/site/lot.json": "why" } }`,
and `graview check` stops calling it content beside the graph.

## The shape

```
src/
  domain/            # No React in here. This is what `graview check` reads.
    schema.ts        # defineNode × n, createSchema (z comes from @graview/core)
    mutations.ts     # defineMutation × n — every change is a named, typed act
    invariants.ts    # defineInvariant × n — rules that name their repairs
    policy.ts        # who may do what, if anyone
    brand.ts         # name, mark, typeface, palette
    app.ts           # defineApp({ ... }) — one object, the whole surface
  ui/
    views.tsx        # registerDefaultViews, then your own where you care
    pages.tsx        # your own pages over the derived ones
    seat.tsx         # the agent's seat and the studio, on the bar
  main.tsx           # one PagesApp at /: the one face
```

`graview check` reads `defineApp`; a React import in `domain/` would drag a
UI package into the checker.

**Or as one JSON document:** `app.json` (`"format": "graview-document"`,
`$schema` `node_modules/@graview/core/dist/document.schema.json`, which
types lenses and view blocks), then `graview check --document app.json`,
`graview describe --document app.json`, `graview preview app.json --seed seed.json`. Kinds, acts and rules are
kebab-case (`tool-note`), fields and relations camelCase (`supersededBy`).
`preview --data` holds its folder: stop it to `sync-seed --apply`.
In a framework checkout, `pnpm graview:link` puts `graview` on PATH.

## Do this

1. **Install.** The scaffold already did.

2. **Declare one kind, one mutation, one rule.** Not the whole domain. The
   loop you want on day one is: declare → `graview check` → look → declare
   more.

3. **Open it empty before you believe in it.** `graview describe
   ./dist/domain/app.js` reads out what a blank installation meets; `<Begin>`
   is that as a surface, wired into the scaffolded home. See `graview-seed`.

4. **Declare the seams that make the interface smart.** These are one-line
   declarations on mutations and kinds, and every derived surface reads them:
   - `creates: ["<kind>"]` on every mutation that adds a kind — the chain
     `Begin` and `graview describe` read, and the empty card's own way in.
   - `connects: [...]` / `severs: [...]` naming the edge kinds a mutation
     makes or breaks — what makes drawn LINES selectable, offers the act from
     either end, and hides a severing act with nothing to sever.
   - `lifecycle: { field, retired }` on kinds whose members expire — counts
     say "+N past".
   - `subject: { kinds, arg }` on every mutation that acts on a thing.

5. **Take the face.** `main.tsx` renders one `<PagesApp context={{ store,
   brand, views: views(), settings }} />` from `@graview/pages` at `/`, and
   it is everything not about your domain: the one app bar (the name and
   its menu, the places, Find, the inbox, the standing, the person), a
   gallery of the app's pictures — every kind a card until you title a lens
   — a list, a record and a form per kind, the problems, at phone widths,
   the quick ask (⌘K, where the host gives a model) and the acts at the
   pointer. It is the one face: the page over the Scene's own city, and
   `Page · Nearby · Map` at the bottom left moves the same page out onto
   it. Hand it the `views`, or it has no pictures and no city.
   `sceneUnderPages: false` keeps the pages alone (see `graview-pages`).
   `firstLook` (`true` or `{ seen, onDone, steps }`) points a newcomer at
   the app's own controls once; write no tour. Find answers `/` or ⌘K from
   anywhere; nothing is declared per kind. `Shell` (`@graview/primitives`)
   is the Scene's own face, for a product that wants the picture alone; its
   parts (`AppBar`, `Inspector`, `Standing`, `Inbox`, `Trail`) are exported.

6. **Register default views first, override later.** `registerDefaultViews`
   means a new kind renders sensibly at all three fidelities before you write
   anything. Write a custom view for a kind when the generic one is genuinely
   wrong, not on principle.

7. **Keep content in the graph.** What a page shows — a pitch's sections, a
   chart's tags — is records of a kind, seeded, never a JSON file a view
   imports: `graview check` names a face module that reads one
   (`face-reads-content-beside-the-graph`). A declaration change that loses
   nothing is made without asking; git keeps the way back.

8. **Add the check to your build.** `"check": "graview check
   ./dist/domain/app.js"`, and a `verify` that runs typecheck, test, build
   and check in that order. The scaffold writes both; the CI around them,
   and the browsers it holds to, are `examples/product-ci.md`.

## What to make yours next

The scaffold is deliberately the framework's own face. What a product
replaces, in order — who it is for, its words, a named lens, its pages, a
seat and a policy, a brand and shipping — is `examples/make-it-yours.md`.

## Then find out whether it worked

```sh
pnpm verify        # typecheck, tests, build, graview check
graview doctor     # one Graview release everywhere; React's pair; PATH from a checkout
```

Run the project's own `graview`, not `npx -y graview@<pin>`: inside a pnpm
workspace holding the release, npx finds no bin.

**After upgrading Graview, run `graview migrate`.** It runs every migration
the release brought, in order: each declaration document and template is
rewritten in place (a second run changes nothing), and what it cannot
rewrite — a `defineApp` in TypeScript, a module that mounts the app — it
names file by file, each change at its line with the text to write. Make
those, then `graview migrate --check` (exits 1 while anything is due; put it
in CI). `--dry-run` prints the diff first; `graview doctor` and `graview
check` say when one is due.

Report the real output. On a new app the useful early findings are
`mutation-untitled`, `mutation-undescribed`, `edge-without-inverse` and
`required-invariant-unregistered` — things that look fine until somebody
reads the interface or an agent reads a tool schema.

## What the check cannot see

- Whether your kinds are the right kinds. The test for each: does anything
  point AT it, and does it have a life of its own? A color is a field. A
  fixture is a kind.
- Whether your mutations are the acts a person would name. They are the labels
  in the strip and the instructions in an agent's tool schema, so an opaque one
  costs twice.
- Whether the interface is any good. Run it at the size it will have: seed a
  real catalog, not a dozen rows. The scene groups a relation too long for
  its band or closes it on "+N more", so a thousand records are a picture;
  whether the groups are the ones a person would ask for is yours to judge.
