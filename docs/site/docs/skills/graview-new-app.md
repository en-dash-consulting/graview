# graview-new-app

`graview-new-app` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Start a product on Graview in its own repository — the shape of the declaration, the shell that comes for free, the order that turns a scaffold into a product, and the CI that keeps it honest afterwards.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Start a product on Graview

Graview ships as packages that share one version. A product built on it lives in **its own repository** and depends on them the way any other consumer does. This is the setup that gets you from nothing to something that can tell you when you have broken it.

### Start with the scaffolder

```sh
# from anywhere: the packages are on npm
npm create graview@latest my-app        # or: pnpm create graview my-app
# or from a framework checkout, consuming it by path:
pnpm install && pnpm build
pnpm graview create ../my-app --link . --name "My App" --kind thing
```

Put the product BESIDE the framework, never inside its git tree; `--link` names it relative to where you run the command. `--workspace` writes the layout every real product ends up with (a root, the app under `app/`, the harnesses beside it); `--merge` starts in a repository that already has a README, naming collisions rather than writing over them.

It claims an address, `address: "@<space>/<app>"` (`--space`, else the git remote's owner): two checkouts claiming one are one app; a host of many apps may give it another.

It writes exactly the shape below — one kind with `creates`, `connects`, `writes` and a `lifecycle`, one rule with its repair, the one routed face at `/`, a headless test, a CI workflow — installs it, installs these skills into it, and makes the first commit ("My App, on Graview"; staged instead when git has no identity). `AGENTS.md` at the root says the loop, the rules and the skills, and `CLAUDE.md` imports it; `verify` rewrites `docs/agents.md` and `docs/llms.txt`, which are committed. Run its `verify`, then replace the first kind with the product's own. The rest of this skill is what each part is for.

A public website kept as an app starts from `--template site`: the design at `/` for visitors, the owner's desk at `/desk`, one store, every word a record (`graview-pages`, "A site"). Built in TypeScript and moving to a host that takes documents, `graview document src/domain/app.ts --out app.json` writes the declaration and lists what it cannot say (code acts, rules judged in code and their repairs). A JSON file the face rightly reads as an asset (survey geometry, map data) is marked in package.json with its reason, `"graview": { "assets": { "src/site/lot.json": "why" } }`, and `graview check` stops calling it content beside the graph.

### The shape

```text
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

`graview check` reads `defineApp`; a React import in `domain/` would drag a UI package into the checker.

**Or as one JSON document:** `app.json` (`"format": "graview-document"`, `$schema` `node_modules/@graview/core/dist/document.schema.json`, which types lenses and view blocks), then `graview check --document app.json`, `graview describe --document app.json`, `graview preview app.json --seed seed.json`. Kinds, acts and rules are kebab-case (`tool-note`), fields and relations camelCase (`supersededBy`). `preview --data` holds its folder: stop it to `sync-seed --apply`. In a framework checkout, `pnpm graview:link` puts `graview` on PATH.

### Do this

1. **Install.** The scaffold already did.

1. **Declare one kind, one mutation, one rule.** Not the whole domain. The loop you want on day one is: declare → `graview check` → look → declare more.

1. **Open it empty before you believe in it.** `graview describe ./dist/domain/app.js` reads out what a blank installation meets; `<Begin>` is that as a surface, wired into the scaffolded home. See `graview-seed`.

1. **Declare the seams that make the interface smart.** These are one-line declarations on mutations and kinds, and every derived surface reads them: - `creates: ["<kind>"]` on every mutation that adds a kind — the chain `Begin` and `graview describe` read, and the empty card's own way in. - `connects: [...]` / `severs: [...]` naming the edge kinds a mutation makes or breaks — what makes drawn LINES selectable, offers the act from either end, and hides a severing act with nothing to sever. - `lifecycle: { field, retired }` on kinds whose members expire — counts say "+N past". - `subject: { kinds, arg }` on every mutation that acts on a thing.

1. **Take the face.** `main.tsx` renders one `<PagesApp context={{ store, brand, views: views(), settings }} />` from `@graview/pages` at `/`, and it is everything not about your domain: the one app bar (the name and its menu, the places, Find, the inbox, the standing, the person), a gallery of the app's pictures — every kind a card until you title a lens — a list, a record and a form per kind, the problems, at phone widths, the quick ask (⌘K, where the host gives a model) and the acts at the pointer. It is the one face: the page over the Scene's own city, and `Page · Nearby · Map` at the bottom left moves the same page out onto it. Hand it the `views`, or it has no pictures and no city. `sceneUnderPages: false` keeps the pages alone (see `graview-pages`). `firstLook` (`true` or `{ seen, onDone, steps }`) points a newcomer at the app's own controls once; write no tour. Find answers `/` or ⌘K from anywhere; nothing is declared per kind. `Shell` (`@graview/primitives`) is the Scene's own face, for a product that wants the picture alone; its parts (`AppBar`, `Inspector`, `Standing`, `Inbox`, `Trail`) are exported.

1. **Register default views first, override later.** `registerDefaultViews` means a new kind renders sensibly at all three fidelities before you write anything. Write a custom view for a kind when the generic one is genuinely wrong, not on principle.

1. **Keep content in the graph.** What a page shows — a pitch's sections, a chart's tags — is records of a kind, seeded, never a JSON file a view imports: `graview check` names a face module that reads one (`face-reads-content-beside-the-graph`). A declaration change that loses nothing is made without asking; git keeps the way back.

1. **Add the check to your build.** `"check": "graview check ./dist/domain/app.js"`, and a `verify` that runs typecheck, test, build and check in that order. The scaffold writes both; the CI around them, and the browsers it holds to, are `examples/product-ci.md`.

### What to make yours next

The scaffold is deliberately the framework's own face. What a product replaces, in order — who it is for, its words, a named lens, its pages, a seat and a policy, a brand and shipping — is `examples/make-it-yours.md`.

### Then find out whether it worked

```sh
pnpm verify        # typecheck, tests, build, graview check
graview doctor     # one Graview release everywhere; React's pair; PATH from a checkout
```

Run the project's own `graview`, not `npx -y graview@<pin>`: inside a pnpm workspace holding the release, npx finds no bin.

**After upgrading Graview, run `graview migrate`.** It runs every migration the release brought, in order: each declaration document and template is rewritten in place (a second run changes nothing), and what it cannot rewrite — a `defineApp` in TypeScript, a module that mounts the app — it names file by file, each change at its line with the text to write. Make those, then `graview migrate --check` (exits 1 while anything is due; put it in CI). `--dry-run` prints the diff first; `graview doctor` and `graview check` say when one is due.

Report the real output. On a new app the useful early findings are `mutation-untitled`, `mutation-undescribed`, `edge-without-inverse` and `required-invariant-unregistered` — things that look fine until somebody reads the interface or an agent reads a tool schema.

### What the check cannot see

- Whether your kinds are the right kinds. The test for each: does anything point AT it, and does it have a life of its own? A color is a field. A fixture is a kind.
- Whether your mutations are the acts a person would name. They are the labels in the strip and the instructions in an agent's tool schema, so an opaque one costs twice.
- Whether the interface is any good. Run it at the size it will have: seed a real catalog, not a dozen rows. The scene groups a relation too long for its band or closes it on "+N more", so a thousand records are a picture; whether the groups are the ones a person would ask for is yours to judge.

### Make the scaffold yours

`graview create` (`graview-new-app`) writes a working app that is deliberately the framework's own face: one kind, one act, one rule, the derived pages. A product replaces it a step at a time, and the order matters — each step makes the next cheaper, and a brand on an app whose edges say nothing is paint on a form.

#### In this order

Each step has a skill and a worked chapter in `apps/seedbed` behind it:

1. **Who it is for.** `purpose: { for, jobs }` on `defineApp` or the document: the questions its people bring, each a `kind`, a rule-language `where`, a `sort` and the next `act`. `graview check` holds each (`job-*`); describe and the seat read them (`@graview/core/jobs`). While the home is your own, each job is a place on the bar: a long question there takes `bar: "Easy carols"`, a short name the bar says instead, or `bar: false` to keep it off the bar (its page stays).
2. **The words.** Every edge gets `description` and `inverse` — how it reads from each end — or `graview check` says `edge-without-inverse` and the far end is captioned with the edge kind's name. Every mutation gets a `title` and `description`; they are the button and the tool schema. (`graview-node-kind`.)
3. **A lens with a name.** A lens registered over a group with a `title` is a PLACE — a tab on the app bar, one press from anywhere. Start from the three that ship; write your own when the domain has a picture of itself, the way the garden has a map. (`graview-lens`, chapters 10-13.)
4. **The pages.** One page in the product's words first, then, when the product needs to look like a product, every surface: the shell, the home, the lists, the records, the problems — over the same store, acts, rules and permissions. (`graview-pages`, chapters 9 and 13.)
5. **A seat and a policy.** Who may do what, declared once; the strip, the pages and the agent's tools all narrow from it. (`graview-permissions`, `graview-agent-seat`, chapters 5 and 7.)
6. **A brand, and shipping.** The name, the mark, the typefaces, the palette the checker holds to AA; a version and a migration so a stored graph is carried forward. (`graview-brand`, `graview-ship`, chapters 8 and 12.)

Work with an agent beside the declaration: describe a kind, let it draft, run `pnpm verify`, look, declare more.

#### Then find out whether it worked

```sh
pnpm verify        # typecheck, tests, build, graview check
```

Run it after every step, not at the end. The findings that say a step is not done: `job-*` for a job the app cannot answer, `edge-without-inverse` and `mutation-undescribed` for words still missing, a lens's findings for a picture that cannot draw, `theme-contrast-below-aa` for a palette. Then look at the step in the app, at a phone's width and at a desk's, before taking the next.

#### What the check cannot see

- Whether the order fits this product. It is the order that has paid for the products built so far; a product whose people live in one picture may want its lens before its pages.
- Whether each step is finished. The check says what is missing, not whether what is there is good; the person who will use it decides that.

*From `examples/make-it-yours.md`.*

### The CI a product on Graview needs

A product lives in its own repository (`graview-new-app`), and nothing in the framework's CI sees it. `graview create` writes a `verify` script — typecheck, test, build, check, in that order — and a workflow that runs it. This is what each step is for, and what to add as the product grows.

#### What earns its place

Copy the shape from the framework's own `.github/workflows/ci.yml`, minus the packaging steps you do not need. What earns its place:

- **`tsc`** — an edge to an undeclared kind is a typecheck failure, so this catches a whole class before anything runs.
- **`graview check`** — everything `tsc` cannot see: a repair naming a mutation nobody registered, a lens role bound to a missing field, a role that may do nothing, a palette pair below AA. **Fail the build on errors.** Warnings are a judgment call; errors are not.
- **Headless tests** — the domain tier has no DOM in it. Test that your rules fire on graphs that break them and that their repairs resolve them; that is the test that catches a real regression.
- **An accessibility run, in BOTH schemes.** Copy `apps/todo/scripts/run-a11y.mjs`: the real accessibility tree through CDP, plus axe-core. A light palette that clears AA in the dark is what it catches.

#### Supported browsers

Chromium, WebKit and Firefox, all verified (`pnpm engines`); the floor is `document.adoptedStyleSheets` (Safari 16.4+, Firefox 101+, Chromium 99+). The altitude morph rides `@property` and cuts cleanly where it is missing — write no fallback. `ai.onDevice` needs WebGPU or Chrome's Prompt API, else the seat says AI isn't available. The GPU is never a requirement.

#### Then find out whether it worked

```sh
pnpm verify        # typecheck, tests, build, graview check
graview doctor     # one Graview release everywhere; React's pair; PATH from a checkout
```

Run the project's own `graview`, not `npx -y graview@<pin>`: inside a pnpm workspace holding the release, npx finds no bin. Then break it on purpose once: point an edge at an undeclared kind and see `tsc` fail; name a repair nobody registered and see `graview check` fail the job; and see the job red, not a warning in a log nobody reads.

#### What the check cannot see

- Whether the tests test anything. A rule test that never builds a graph that breaks the rule passes forever; make each one fail first.
- Whether a warning matters. Errors fail the build; a warning is a judgment the product makes, and one ignored for months is a decision.
- A browser the run does not open. The accessibility run covers the engines it starts; a phone's own browser is seen only on a phone.

*From `examples/product-ci.md`.*

---

Start a product on Graview in its own repository — the shape of the declaration, the shell that comes for free, the order that turns a scaffold into a product, and the CI that keeps it honest afterwards.

The page: https://graview.dev/docs/skills/graview-new-app.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
