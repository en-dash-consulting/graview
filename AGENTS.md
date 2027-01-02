# Graview

A framework for building applications where a typed context graph **is** the
interface rather than the backing store. A product declares its node kinds —
fields, edges, views, mutations, invariants, roles — once, in TypeScript, and
the framework derives the spatial scene, the routed pages, the legal actions,
the agent tool surface and the accessibility labels from that declaration.

`graview` is the tool a person installs. `@graview/*` is the framework a
product imports. All sixteen packages share one version.

## How work flows

The loop from an ask on Graview HQ to npm and Graview Cloud, its gates and
who acts at each, is [`docs/process.md`](docs/process.md). The rules every
agent follows on every change are [`.ndx/rex/workflow.md`](.ndx/rex/workflow.md),
whether it was started by `ndx work`, by the `dev-sync` pass, or from a brief
by hand. Read both before your first commit.

## Layout

```
packages/
  graview/         graview              the one CLI: create, add-on, check, types, document, doctor, migrate, docs, describe, lens, figure, serve, preview, shots, mcp, skills, hub; carries the preview page and the Graverse page, built
  create-graview/  create-graview       `npm create graview` — a three-line door to `graview create`
  core/            @graview/core        schema, graph, invariants, op log, adapters, the checker, the scaffolder
  layout/          @graview/layout      positions and planes — headless, pure
  tools/           @graview/tools       derived affordances, one agent tool surface
  render/          @graview/render      DOM renderer (ships); GPU capture path behind ./gpu (experimental)
  react/           @graview/react       the only UI binding, deliberately thin
  primitives/      @graview/primitives  view primitives, the lenses, the workbench, the Shell
  pages/           @graview/pages       the routed face, derived from the same declaration
  ship/            @graview/ship        persistence, op-log-native migrations, export, health, `serve`
  studio/          @graview/studio      the declaration itself as a graph, edited in Graview's own interface
  embed/           @graview/embed       mount an app into any element without the Shell
  guest/           @graview/guest       a view somebody else wrote, in a sandboxed frame that can only ask
  skills/          @graview/skills      the authoring skills an assistant installs into a product
  hub/             @graview/hub         the local hub: one process that knows the apps registered on this machine, opens each at its address, and finds and routes across them (./runtime, no node: builtin) (experimental)
  graverse/        @graview/graverse    the Graverse page: every app a hub reaches as one space, a plain page that works from the keyboard and without WebGL, and a lazy ./space drawing that carries three (experimental)
integrations/
  n8n-nodes-graview/  n8n-nodes-graview  the n8n community node: a trigger and actions against any Graview host's host API (versioned and published on its own)
apps/
  todo/            THE EXAMPLE — the one the docs teach from
  seedbed/         the garden: opens planted (Start empty or ?empty=1 for a blank graph), and the chapters on docs/site
  rota/            a volunteer rota: the served store, the calendar, three seats
  launcher/        the desk — a Graview app whose subject is the other apps
  promo/           the promotional site
  site/            graview.dev and its docs, as a Graview app: app.json, the design renderPlace writes every page with, the hand-designed pages
  spike/           platform capability validation against a real browser
scripts/           verify-*.mjs browser harnesses, smoke-*.mjs packaging rehearsals, site-*.mjs docs build
docs/              harness verdicts (*.json), the docs site (site/), walkthrough findings
```

**The packages are what ships. The apps are examples and fixtures** —
changesets ignores them, and a real product lives in its own repository and
consumes the packages the way a stranger would.

## Dependency rules

These are pinned by tests, not by convention:

- **The domain tier must not import React.** A declaration (`defineApp`,
  `defineNode`, mutations, invariants) runs in Node for `graview check` and
  in a page alike. Pictures are a separate module (`--views`).
- **`@graview/render`'s main entry is pure geometry.** Only `./gpu` touches
  WebGPU, so importing render does not inherit a WebGPU type dependency.
- **`@graview/ship/browser` reaches no `node:` builtin and no shebang**
  (`packages/ship/tests/unit/the-browser-entry.test.ts`). The Node half —
  file adapter, server — is reached only from the main entry and `./cli`.
- **`@graview/hub/runtime` reaches no `node:` builtin, and its in-app end
  (`./runtime/in-app`) reaches none of the fan-out**
  (`packages/hub/tests/unit/hub-runtime-reaches-no-node-builtin.test.ts`):
  Cloud runs the universe in a Worker and `answerInApp` in an app room. No
  page carries `@graview/hub` (`NO_PAGE_CARRIES`, `scripts/lib/bundle-budget.mjs`).
  Ship does not import the hub: `graview` hands `answerInApp` to `serve`
  and `preview` (`HandlerOptions.universe`).
- **No app's page carries `@graview/graverse` or `three`.** The Graverse
  page is the hub's, built into `graview`'s `dist/graverse/`
  (`scripts/build-graverse-page.mjs`); `three` is reached only from its
  lazy `./space` entry, which the page fetches where WebGL is there. Both
  are in `NO_PAGE_CARRIES` (`scripts/lib/bundle-budget.mjs`), and a test
  walks everything the embed depends on
  (`tests/no-app-page-carries-the-graverse.test.ts`).
- **An AI door names no AI module; what draws the AI lends it.** The quick
  ask, the inline AI, "Make this better", a panel the AI drew, the hover
  chips and the keeper fetch through `aiChunk` (`primitives/src/ai-chunks.ts`),
  and `mount`, `<Embed>`, `@graview/embed/pages`, `PagesApp` and the Shell
  lend `EVERY_AI_CHUNK`. `@graview/embed/offline` lends no AI and no studio,
  and built as one file it carries none of the modules `OFFLINE_LEAVES_OUT`
  names (`scripts/lib/bundle-budget.mjs`,
  `tests/the-offline-embed-carries-only-what-a-reader-sees.test.ts`). A new
  AI door asks `aiChunk` and joins `AiChunks`, never `import()`s its part.
- **Products never install zod.** `@graview/core` re-exports `z`; a second
  copy makes every kind's fields a nominally different type and tsc exhausts
  its heap instead of saying so.
- **Every subcommand lives in the package whose concern it is.** `graview`
  (`packages/graview/src/index.ts`) only dispatches: `serve` to
  `@graview/ship/cli`, `skills` to `@graview/skills/cli`, `hub` to
  `@graview/hub/cli`, everything else to `@graview/core/cli`. Do not add a
  bin to core, ship, skills or hub.
- **A helper a test or a page needs lives in a module that imports no
  CLI.** No test pins this one, and the failure does not say why: a vitest
  file under `@vitest-environment jsdom` that imports
  `packages/guest/src/cli.ts` fails with a bare "Expected ident". The
  frame check the CLI shares is `frame-check.ts`, which a test imports alone.
- **A linked project needs every package in `LINKED_PACKAGES` built**
  (`packages/core/src/scaffold/project.ts`) — that is `GRAVIEW_PACKAGES`
  plus `skills`, `hub` and `graview`. Add a package a product depends on to
  `GRAVIEW_PACKAGES`; the scaffolder writes it into new projects.
- **`@graview/core` and `@graview/core/document` carry only what a page
  draws with.** A hosted page imports both up front, so the checker
  (`checkApp`, `compileDocument`, `describeApp`) lives on
  `@graview/core/check`, the city and `sceneThumbnail` on `/scene` (the map alone, which the scene lays out with, on `/city`), the
  shipped drawings on `/figures`, a view's block resolver on `/blocks`,
  a status board's reach and `resolveFor` on `/describe`, arranging a list on `/arrange`, a kind's list as its page shows it (`shownList`) on `/shown`, a kind read a page at a time as the seat sees it (`judgeKindAsk`, `orderedKind`, `readKind`, `countKind`, `WINDOW_PAGE_MOST`), which `useKind` and a worker view's `graview.kind` read, on `/kind-pages`, a list written as a spreadsheet (`toCsv`, `listCsv`) on `/csv`, an app's head on a home screen (`homeScreenOf`, `themeColorsOf`) on `/head`, where a view's navigate goes as an address (`narrowedPath`) on `/navigate`, a link's provenance on `/provenance`, the app as it stood (`pastOf`, `pastAt`, `seqAt`) on `/past`, the timeline around it (ticks, what "Restore to here" takes back) on `/history`, another app's records read as the viewer (`linkedRecordsOver`, `recordLinkedChange`) on `/linked`, an act's form on `/forms`,
  the matcher on `/search`, a record and an argument said in words on `/words`, what the seat and
  the seeding read (`answerSeenBy`, `placesOf`, `beginning`) on `/seat`, the app's
  own actor's suggestions (`suggest`, `suggestions`, `acceptSuggestion`, `declineSuggestion`, `withdrawSuggestion`, `declined`, `tidyingOf`, Activity's digest) on `/tidying`,
  what the inline AI may pick from, the state a model reads and an AI
  interaction's entry (`catalogOf`, `aiContextOf`, `AiInteraction`) on `/catalog`,
  what a person asked to be told of, matched against a commit under their
  sight and said in words (`matchSubscriptions`, `watchSubscriptions`,
  `subscriptionWords`, `subscriptionProblem`) on `/subscriptions` — the
  shapes and the page's own store (`memorySubscriptions`) stay on the main entry,
  an app's jobs resolved and answered as a seat sees it (`jobsOf`, `jobsFor`,
  `answerJob`) on `/jobs` — the `purpose` shape stays on the main entry,
  what the app does on its own and when — the `workflows` shape, its step
  kinds (`STEP_KINDS`), `workflowsOf`, `nextRunAt`, `triggeredBy`, the
  checker's `workflow-*` — on `/workflows`, on no page,
  what people looked for and could not do — kept, counted across people, said
  to a model, and the one door a page records through (`frictionEvent`,
  `frictionOf`, `ownFriction`, `frictionDigest`, `recordFriction`) on `/friction`,
  one design proposed whole from the declaration (`composeDesign`,
  `inferJobs`, `accentFor`, and a seat's reading composed as edits, `composeReshape`, and a change to the app checked by the checker, `composeAppChange`) on `/compose`, on no page — a change to the app composed with the compile a page already has and the checks a change made on a page can fail, the whole checker left to the host that keeps it (`composeAppChange`, `compileForAChange`), on `/composer`, which an owner's or an editor's page fetches — the trait
  vocabulary and a document's reading alone (`TRAITS`, `TRAIT_WORDS`, `TRAIT_BRINGS`, `traitsOfDocument`) on `/traits`, which a page may fetch,
  the screens a device offers and the checker's words for one it cannot
  (`deviceScreensOf`, `screenPlaceOf`, `deviceFindings`) on `/devices`, on no page,
  what each kind fills in schema.org's words and the checker's words for `findable`
  (`findableFieldsOf`, `findableFindings`) on `/findable`, on no page,
  what a change broke, said with the change (`compareViewRevision`,
  `picturedCoverage`, `problemsMade`, `beyondAsked`) on `/revisions`, on no page,
  binding a joining account to the person entered for it (`bindPerson`) on `/binding`, on no page,
  the declaration as one seat may see it (`declarationSeenBy`, `keepsTheDeclaration`) on `/declaration-seen`, on no page,
  kinds the host keeps — the host's mark on its own declarations (`systemDeclaration`, `declarationHash`, `compiledAsItsHostsOwn`), the `KindHost` shapes and what the checker says of them (`hostKindFindings`) — on `/host`, on no page,
  where a view drawn where the page cannot read shows its records (`judgeRecordBoxes`, `recordBoxesOf`, the one face's lines) on `/record-boxes`,
  how many records of a kind a seat sees (`countSeen`, `countedSeen`, `readSeen`, `seenCountSaid`, `COUNT_BUDGET`) on `/count`, which a page that counts fetches,
  what a host judges a drawn view by — the relations it is never handed, whether its code asks for acts, whether every member sees every record whole, who made each record, the roles a place's list names (`unhandedEdges`, `unhandedEdgeProblems`, `farKindKey`, `farKindsRefused`, `actsFromCode`, `everyKindSeenWhole`, `madeByFor`, `declaredRolesOf`, `rolesListFindings`) — on `/view-host`, which the guest host fetches,
  the address an app claims, read, written and tidied (`parseAppAddress`, `formatAppAddress`, `normalizeAppAddress`) on `/app-address`, which a page may fetch,
  the storage port, its key codec and the index layouts over it, the named seams and what a windowed read answers (`StoragePort`, `encodeKey`, `layout`, `memoryPort`, `sqlitePort`, `Page`, `Count`, `NeedRecords`) on `/storage` with the store a host serves through (`openPortStore`: open, page, count, act), its parts each on an entry of its own — the windows and the live protocol's server end (`portWindows`, `windowAskOf`) on `/storage/windows`, finds and history (`find`, `historyPage`) on `/storage/history`, offers and previews (`mayRun`, `preview`) on `/storage/preview`, suggestions answered on `/storage/suggestions`, a fill from a checkpoint on `/storage/fill`, a trim on `/storage/trim`, a migration (`beginPortMigration`, `comparePortShapes`) on `/storage/migrate` and the rebuilds (`stepIndexRebuild`, `rebuildFieldIndex`, `rebuildFarEnds`) on `/storage/rebuild`, none of which `/storage` carries (`STORAGE_PARTS`, `scripts/lib/bundle-budget.mjs`) — and the port's conformance suite (`conformanceSuite`) on `/storage/conformance`, on no page,
  an app's limits as data — `AppLimits`, `DEFAULT_LIMITS`, a host's tier over them (`limitsOf`, `holdToLimits`), the refusal of a change over them (`LimitError`), what an app holds against them (`limitsUsage`) — on `/limits`, on no page: loading it fills the store's hooks (`limits-hook.ts`), and a host that hands a store `limits` imports it,
  what a project is due when Graview moves on — the migrations each breaking release adds, a declaration moved by them, what a source file must change by hand (`MIGRATIONS`, `migrateDocument`, `handChanges`) — on `/migrate`, on no page,
  what only a store that serves seats runs — a seat served the app as it is
  now on `/serving/present`, a log that keeps a record as Busy on
  `/serving/busy`, both on `/serving` — side-effect entries ship's server
  entries, `/storage` and the hub's runtime load, and without whose piece
  such a store refuses to serve those seats (`ServingPartNotLoaded`, which
  names the piece; a store `openRemote` made serves what it holds),
  and a kind's JSON Schema and an act's tool schema on `/json-schema`
  (`packages/core/tests/unit/the-main-entry-carries-only-what-a-page-draws-with.test.ts`).
  A page compiling a document (`compileDocumentWithoutCheck`) judges only
  what the app it builds relies on and what guards it; a check that tells
  an author what to fix goes in `document/judge.ts`, which the checked
  compile, the composer and `readDocument` ask and no page reaches
  (`tests/a-checker-code-adds-nothing-to-a-hosted-page.test.ts`).
  A page its host hands a compiled app imports `@graview/core/compiled`
  and nothing from `/document` up front, which would bring the compiler
  back (`pnpm verify hosted`).
  Likewise what only a drawn view uses is `@graview/react/drawing`'s, not
  `/provider`'s, the paged reads (`useKind`, `useRecord`, `useCount`) are
  `@graview/react/windowed`'s alone, and `@graview/tools/edit`'s, not `/frame`'s
  (`packages/react/tests/unit/the-provider-carries-only-what-the-frame-draws-with.test.ts`).
  The hosted page's first load has a budget (`tests/a-hosted-page-keeps-to-its-budget.test.ts`).

## Commands

```sh
pnpm install && pnpm build     # the framework; apps typecheck against dist/
pnpm test                      # vitest, headless: no GPU, no browser
pnpm typecheck                 # packages, apps, and every package's tests (tsconfig.tests.json)
pnpm check                     # graview check against every app's declaration
pnpm verify                    # on main, a batch or CI: every browser harness; on any other branch: --changed
pnpm verify --all              # every browser harness, wherever it runs: a pool a worker a core wide (up to sixteen), each worker on ports of its own
pnpm verify --changed          # only the harnesses this branch's change can reach (docs/watch/coverage.json), and a smoke set; --dry-run says which and why
pnpm verify <name> [<name>]    # only these harnesses (pnpm verify --list)
pnpm verify --failed           # only what failed last time
pnpm verify --quick            # fewer widths, schemes and seats where a harness sweeps them
GRAVIEW_SLOW=4 pnpm verify <name>  # every page's CPU throttled like the nightly's runner
pnpm verify:github <name> [<name>] [--quick] [--ref <branch>]  # the same harnesses on GitHub's runners (verify.yml): the branch pushed, the verdicts downloaded into docs/, each failing claim printed by name; no names for the whole chain
export GRAVIEW_GH_USER=<login>  # once, in the shell's profile: with GH_TOKEN unset, verify:github asks `gh auth token --user <login>` itself, so no token is typed before the command

pnpm dev                       # apps/todo → http://localhost:5193
ANTHROPIC_API_KEY=… pnpm dev   # the same, its seat lent a model by the dev server — or XAI_API_KEY or OPENAI_API_KEY (aiDevProxy; GRAVIEW_AI_PROVIDER when several, GRAVIEW_AI_MODEL to choose; TYPESAFE_API_KEY makes Jev the Fast slot; never in a build, never in a harness)
pnpm apps                      # the desk → http://localhost:5199 (opens the others in place)
pnpm graview -- <args>         # the CLI from this checkout
pnpm graview:link              # `graview` on PATH from this checkout (pnpm link --global for packages/graview; `pnpm setup` once if pnpm has no global bin)

pnpm pack:inspect              # what goes in each tarball (docs/pack.json)
pnpm smoke                     # install the tarballs into a scratch app and build it
pnpm smoke:create              # graview create → install → its own verify → a real browser
pnpm site:build:all            # regenerate docs/site (css, numbers, docs pages)
pnpm skills                    # install the authoring skills into .claude/skills and .agents/skills
```

**A build agent runs the full harnesses on GitHub, not on the laptop**:
unit tests and `pnpm verify <name> --quick` locally while iterating, and
`pnpm verify:github <names>` for a harness's whole verdict (`--slow 4` for
the nightly's throttle, `--renderer gpu` for the GPU leg). Three local
chains beside each other's agents loaded the machine past ten, a wait
that holds on a quiet machine timed out as a failure, and one full
harness took four and a half hours. The run checks out the branch as
pushed, and runs that branch's own `verify.yml`: a branch cut before it has
none, so rebase onto main first.

The harnesses drive dev servers on fixed ports, so run **one harness chain
at a time** per checkout; a second checkout (a worktree) runs its servers
outside 5190–5289 by setting `GRAVIEW_PORT_BASE` (5600 puts todo on 5603:
every port moves to base + (port − 5190), through `scripts/lib/ports.mjs`,
and no harness writes a port of its own; the apps' vite configs move
with it, and the desk links to and probes the moved ports), and a harness only borrows a
server whose process runs in its own checkout's app directory (`scripts/lib/serve.mjs`); when another directory's server holds one of its ports, `pnpm verify` moves the whole run onto a free hundred and says so, stopping nothing. Within a chain, `pnpm verify` runs a pool of workers (`--jobs=N`, `GRAVIEW_VERIFY_JOBS`; a worker a core by default, up to sixteen, `--serial` for one): the first on the run's own block, each other on a free hundred from 6000 up, locked for the run (`scripts/lib/pool.mjs`), each keeping its own dev servers warm for the run; the eight that time frames or a time-to-live run beside the rest but never two at once, and the longest run in parts side by side (`scripts/lib/parts.mjs`: `quiet` an engine and a section a part, `address`, `drawn-once`, `playback` and `scene-hands` an engine a part; `pnpm verify quiet.firefox-boxes` runs one). Each harness and each part has a time limit of its own, three times what it last took and never under ten minutes (`scripts/lib/stopped-browser.mjs`); a browser that closes under one with no claim yet false, or a unit past its limit, is `stopped`, not failed by a claim: it is run once more at once (past its limit, with twice that limit; not at all when it could not end before the job's `GRAVIEW_CHAIN_DEADLINE`, which Nightly and `verify.yml` set; `scripts/lib/looks.mjs`), held then is `restarted` (kept in `last-run.json`, its verdict's `timing.stops` and `docs/flakes.json`), and stopped twice fails the run. A claim that came out false takes the second look alone (`scripts/lib/second-look.mjs`) as before. A run records each harness's wall time, CPU, server start-up, set-up before its first browser and fixed waits in its verdict (`timing`) and in `docs/watch/last-run.json`, slowest first, and what each read in `docs/watch/coverage.json`, which `--changed` reads (`scripts/lib/changed.mjs`). Each writes its verdict to `docs/*.json` as named claims; when one
fails it names the claim that stopped being true. Every page every harness
opens is also judged by the watch (`scripts/lib/watch.mjs`) — the keyboard
never left on `<body>`, no declared id shown to a person, no act offered
then refused, no page error — and the ledger (`docs/watch/ledger.json`)
keeps each problem once across harnesses and runs: a run ends by saying
what is new, still open, fixed, and back after a fix. `tests/site.test.ts`
checks that `docs/site` matches the tree — after changing package
descriptions or skills, run `pnpm site:build:all`. The test count on the
landing page is not a pull request's to write: the release step
(`pnpm release:prepare`, or the Version packages step) and the Pages deploy fill it in (`site-numbers.mjs --release`), so a PR never
touches `docs/site/index.html` or the sitemap just because it added tests.
Every byte budget's limit is one entry in `scripts/sizes.json`
(`scripts/lib/sizes.mjs`), with a short reason: 5% over its size at 0.4.18,
or 8 KB over if that is more; a hosted page's first load 2% over; Cloud's
worker Cloud's own 3,000 KiB gzipped, with a warning from 2,800. A limit
stays put: no build and no batch raises one to the size of the day, and
there are no raise files. The release step (`pnpm release:prepare`, or the Version
packages step, through `scripts/write-sizes.mjs`) writes each budget's measured size and keeps the
last release's beside it, and never writes a limit. A pull request that
moves an entry's base, limit or raise, adds one or takes one away (a rename
is both), carries a changeset that names each entry in quotes or backticks
and says its bytes, a new one's limit, or that it is removed
(`scripts/require-changeset.mjs`), on a build's branch and a batch alike. A new budget gets its entry with `node scripts/write-sizes.mjs
--add`, which refuses a name main's file had. When a batch is over a limit,
cut the bytes, or ask the owner on HQ and, with his approval, write
`raised: { limit, why, by }` beside the rule's limit (at least the rule's;
`by` names who approved it): the owner is the one asked when something
would pass these limits, and a base is never written higher instead. On a
pull request into main or into a `batch/*` branch whose head is not
`batch/*`, CI sets `GRAVIEW_BUDGET=warn`, so a limit it is over is a warning
in the job's summary and an annotation, not a failure; on a push to main
too, whose job summary lists every entry over its limit. The `batch/*`
branch fails while one is over, as the Version packages branch, Nightly (on
main too) and the release do, so nothing over a limit reaches npm. What a
budget guards against a mistake (a package a bundle must not carry, one left
in a lazy chunk that must load at once, the studio or a compiler up front,
zod's share, a chunk count) fails everywhere (`scripts/lib/budget-mode.mjs`,
`tests/a-size-over-its-limit-warns-but-a-forbidden-module-fails-in-every-mode.test.ts`).

Run `npx playwright install chromium webkit firefox` once. Playwright is
pinned at 1.49.1 on purpose.

## Conventions

- **Every change under `packages/` carries a changeset** (`pnpm changeset`;
  CI refuses a pull request without one). **Bumps default to `patch`.** The
  packages are one changesets `fixed` group.
- **Verify before claiming.** A skill or a change that says "it works" runs
  `graview check`, the tests, and the harness that covers the claim, and
  reports what they actually said.
- **Names say what a thing is.** Commit messages, changesets and harness
  claims are sentences a stranger can read (see `git log`); tests are named
  for the claim they hold.
- **Pre-1.0 the shape changes outright.** No compatibility shims or
  deprecated aliases for a package nobody depends on yet; the changelog
  records the change.
- **Public API is `src/index.ts` → `exports` in `package.json`**, with the
  entries listed there (core's `./document`, `./compiled`, `./retry`, `./check`, `./migrate`, `./scene`, `./city`, `./provenance`, `./history`, `./past`, `./linked`, `./tidying`, `./catalog`, `./jobs`, `./devices`, `./findable`, `./workflows`, `./compose`, `./composer`, `./traits`, `./subscriptions`, `./friction`, `./learn`, `./told`, `./revisions`, `./kind-pages`, `./head`, `./record-boxes`, `./count`, `./view-host`, `./app-address`, `./limits`, `./storage`, `./storage/windows`, `./storage/history`, `./storage/preview`, `./storage/suggestions`, `./storage/fill`, `./storage/trim`, `./storage/migrate`, `./storage/rebuild`, `./storage/conformance`,
  `./figures`, `./blocks`, `./describe`, `./arrange`, `./shown`, `./csv`, `./navigate`, `./forms`, `./json-schema`, `./search`, `./words`, `./markdown`, `./field-sight`, `./serving`, `./serving/present`, `./serving/busy`, `./publishing`, `./binding`, `./host`, `./typing`, `./seat`, `./declaration-seen`, `./typed`, `./sync`, `./import`, `./snapshot`, `./conformance`, `./scaffold`,
  `./lines`, `./testing`, the `./document.schema.json` the build writes and `./starters/*` (a starter's template, views and add-ons, as `graview create --template` reads them); layout's `./view`, `./sizes` and `./view-moves`; guest's `./host/frame` and `./host/manifest` (a view's manifest judged with no page, as a server judges it, and none of the React `./host/views` registers with); react's `./provider`, `./drawing` and `./windowed`; studio's `./kept` (what the studio keeps and will not change, without its interface);
  tools' `./frame`, `./edit`, `./suggest`, `./derive`, `./go`, `./draft`, `./keep`, `./turn`, `./several`, `./inline-ai`, `./reshape` (a seat's words read as a change to the app) and `./tidy` (the app's own actor's judges and `dream`, on no page); embed's `./pages`, `./form` (a visitor's form alone), `./offline` (an app handed compiled and no model: every face a reader sees, and no studio, compiler or AI, built as one file), `./host-bar` (the app's bar on a page of the host's own, with no app and no store; primitives' `./host-bar` is the component) and `./first-draw` (what a face's first draw opens, for a host's build); pages' `./static` (a place, or the whole app as one file, as static HTML, no React), `./device` (a place on a fixed e-ink screen with what each region does, no React), `./found` (what search and AI are told of a public app, read as the signed-out seat: a page's head and structured data, the sitemap, robots rules, `llms.txt` and each page as Markdown, no React) and `./visitor-form`;
  hub's `./runtime` (the universe: `UniverseHost`, `describeUniverse`, `findEverywhere`, `route`, `universeTools`, `shapeOf`, `shapeSeenBy`; across apps `universeLinkedRecords`, `tellLinkers`, `readForLinks`, `universeFarApps`, `actInApp`) and `./runtime/in-app` (`answerInApp` alone);
  `./cli`, `./browser`, `./dev`, `./gpu`, `./sqlite` and the rest). `files` is an allowlist and
  `scripts/inspect-pack.mjs` asserts against the real tarball.
- **Node 22.22+, with Node 24 required from March 2027.** Top-level await
  in the scaffolded app, and `>=22.22.0` in the engines field on every
  package and the scaffold (react-router 8 asks for that much). From the first
  version after `NODE_24_REQUIRED_AFTER` (`packages/core/src/node-floor.ts`)
  the floor is 24; until then `graview doctor` and `graview create` say so on
  older Node. CI runs the tests, the packages and the scaffold on 22.22.0 and 24; `.nvmrc` is 24
  (`tests/graview-runs-on-node-22-and-warns-of-24.test.ts`).

## Dependencies

A version waits a week before the lockfile takes it: `.npmrc` sets
`minimum-release-age=10080` (pnpm counts minutes), so `pnpm install` and
`pnpm update` resolve nothing published in the last seven days. Every pull
request and the release job run `node scripts/dependency-check.mjs`, which
fails on a high or critical advisory reaching a published package's own
dependencies (examples, scripts, dev tooling and a package's devDependencies
are reported, not failed) and lists the lockfile versions that changed, and
`node scripts/dependency-check.mjs signatures`, which runs
`npm audit signatures` over every package the lockfile installs.

**An urgent fix taken sooner** is one package, in its own pull request: add
`minimum-release-age-exclude[]=<name>` to `.npmrc`, update that package
alone, and name the package, the version and the advisory it fixes in the
pull request's body. Take the line out again in the next change that touches
the lockfile once the version is a week old.

## Releasing

**A batch carries its own release.** Once a `batch/0-2-N` branch has its last
build merged in, `pnpm build && pnpm release:prepare`
(`scripts/release-prepare.mjs`) spends the changesets (`changeset version`:
the fixed group's next version, every changelog's section,
`FRAMEWORK_VERSION`), keeps or scaffolds that version's record in
`apps/site/releases.json`, and runs `site-numbers.mjs --release` and
`pnpm site:build:all`. A scaffolded record says `WRITE ME` until a person
rewrites it — headline, plain-words summary, and a compatibility line that
leads with what breaks for a host — and a test fails until it does; then
`pnpm site:build:all` again. It refuses a branch that already carries a
version main lacks: revert that commit and run it once. The batch PR's CI and
its Nightly, dispatched on its head after the last push, are the release's
gates (`scripts/require-changeset.mjs` reads the spent changesets from the
branch's history, and fails a release PR that leaves one unspent).

**The Claude Code plugin is versioned and written by the release.**
`.claude-plugin/marketplace.json` lists one plugin, `graview-devkit`
(`plugins/graview-devkit/`), which carries every `graview-*` skill of
`packages/skills/skills/` at the framework's version, so
`/plugin marketplace add en-dash-consulting/graview` gives an assistant the
skills without a project. Nobody edits it: `scripts/plugin-devkit.mjs`
writes its `skills/` and its manifest's `version`, `pnpm release:prepare`
(and `version-packages`) runs it after `changeset version`, and
`pnpm skills` runs it, so a skill edit carries the plugin in the same PR.
`tests/the-devkit-plugin-carries-the-skills-at-the-frameworks-version.test.ts`
fails while it drifts. It is no npm package and carries no MCP server; Cloud
comes through the Graview Cloud connector.

**Main publishes what it has.** `.github/workflows/release.yml` asks
`scripts/release-state.mjs` on every push to main (the rules are
`scripts/lib/release.mjs`'s, held by
`tests/a-release-runs-only-when-its-gates-hold.test.ts`). With nothing
pending and a version npm lacks, the `publish` job runs, but only when a
green Nightly ran on the same tree (`git rev-parse HEAD^{tree}` against the
tree of the commit that Nightly ran on), so a merge of a green batch that
conflicts with nothing counts. Without one, the run fails and says to
dispatch Nightly on main (`gh workflow run nightly.yml --ref main`) and
re-run it. The `publish` job **waits in the `npm` environment for its
required reviewer to approve it once in GitHub** — that one approval releases
all sixteen packages; Nick approves it, and nothing else needs him. It then
asks the gate again (`release-state.mjs --gate`), builds, runs `pnpm
typecheck` and `pnpm test` only when no green CI run, every `test` job of it
green, is on the same tree (`release-state.mjs --ci`, which names the run it
relied on), publishes
each package by npm trusted publishing (`scripts/release-publish.mjs`), tags
`<name>@<version>` and writes a GitHub release each. Re-running the job
finishes a release that stopped part way; neither path publishes a version
older than npm's `latest`. No Version packages pull request is
opened for a batch, and one still open once nothing is pending is closed.

**A changeset merged outside a batch is never stranded.** While a changeset
is pending on main, release.yml opens or updates the "Version packages" pull
request. Write its release record there, run `pnpm site:build:all`,
dispatch CI on `changeset-release/main` once (`gh workflow run ci.yml --ref
changeset-release/main`, since a pull request the workflow's own token opens
starts none, and nothing dispatches it on each bot push) and Nightly there
(or on main after the merge), and merge it; it is then published like a batch.

Each package's trusted publisher on npmjs.com names repository
`en-dash-consulting/graview`, workflow `release.yml`, environment `npm`, and
allows publish; `pnpm release:trust --apply` (npm 12, logged in as an owner)
sets that. A brand-new package can't have a trusted publisher until it
exists, so its first version is published by hand.

**An integration is not one of the sixteen.** `integrations/n8n-nodes-graview` is in the
workspace, so a changeset may name it and `changeset version` bumps it, but it is outside
the `fixed` group, has its own version, and no script that walks `packages/` (the release,
`inspect-pack`, `smoke`, the dependency check's published set) reaches it. Its first version
is published by hand, as every new package's is; until release.yml publishes it, each version after is too
(`pnpm --filter n8n-nodes-graview build`, then `npm publish` in its folder).

Nothing publishes while a changeset is pending, so a version merged and
followed by more changesets is released with the next one: 0.1.13 was
versioned and never published, and ships inside 0.1.14. Each GitHub
release's notes carry the changelog sections of the versions before it that
npm never had. A `Compatibility:` line on every changeset that touches a
surface (`scripts/lib/surfaces.mjs`) is what `docs/stability.md` promises a
host, and `capabilities().shipped` names the FR ids the changesets announce.

`main` is protected by a ruleset: changes arrive by pull request, `verify`
and `changeset` must pass, and nothing force-pushes or deletes it.
License: Elastic License 2.0, at the root and in every tarball of the sixteen. The one exception is
`integrations/n8n-nodes-graview`, which is MIT, as n8n asks of a community node; it talks to a
Graview host over its host API and carries no Graview code.

## Key files

| Path | Purpose |
|------|---------|
| `packages/graview/src/index.ts` | The CLI dispatcher — the only place subcommands are wired |
| `packages/core/src/cli/` | `check`, `create`, `add-on`, `types`, `document`, `doctor`, `migrate`, `docs`, `describe`, `lens`, `figure` |
| `packages/core/src/scaffold/` | What `graview create` writes; `project.ts` holds the manifest and the package lists |
| `packages/skills/skills/*/SKILL.md` | The authoring skills a product installs |
| `scripts/verify-all.mjs` | The harness chain: the pool (`lib/pool.mjs`), what each cost (`lib/timing.mjs`), what a change reaches (`lib/changed.mjs`, `lib/coverage.mjs`) |
| `scripts/lib/tarballs.mjs` | Pack and pin the workspace as a stranger would receive it |
| `docs/site/` | The docs site, rendered from the records of `apps/site/app.json` by `scripts/site-docs.mjs` (never edited by hand); `docs/site/chapters.js` is built from `apps/seedbed` |
| `docs/walkthrough.md` | The stage-by-stage walk from `graview create` to a seamless app, with findings |
| `.changeset/README.md` | The versioning convention |
| `docs/stability.md` | What a version may change on the five surfaces a host holds it to |
| `scripts/lib/ports.mjs` | Every port a harness serves on, moved together by `GRAVIEW_PORT_BASE` |

## Project management tooling (n-dx)

This repository is developed with [n-dx](https://github.com/en-dash-consulting/n-dx)
(0.8, the `.ndx/` layout):
the PRD, the analysis and the run history live in the tree and are part of
the project's record. They are not published — no package's `files` reaches
them — but they are the context for what was built and why.

| Path | What it is |
|------|------------|
| `.ndx/rex/product/` | The PRD's product layer (v2): areas, capabilities and constraints, what the product does |
| `.ndx/rex/changes/` | The PRD's change layer (v2): one directory per change, an `index.md` and a `state.yaml`, placed on the product layer. `release-0-1-NN` records what a release shipped |
| `.ndx/rex/workflow.md` | Project-specific task-execution rules appended to the n-dx workflow |
| `.ndx/config.json`, `.ndx/rex/config.json`, `.ndx/hench/config.json` | Tool configuration (model, guard, ports) |
| `.ndx/hench/runs/*.json` | One record per autonomous run: task, status, summary, token usage |
| `.ndx/sourcevision/` | Static analysis: zones, imports, findings, `CONTEXT.md` |
| `.claude/skills/`, `.agents/skills/` | Installed skills: the `graview-*` authoring skills plus the `ndx-*` workflow skills |

Commands: `ndx status .` (progress), `ndx plan .` (analyze and propose PRD
updates), `ndx work .` (execute the next task), `ndx start .` (dashboard and
MCP endpoints on port 3117). Rex and sourcevision expose MCP servers; over
HTTP once `ndx start` is running, or over stdio via
`node <n-dx>/packages/rex/dist/cli/index.js mcp .` — Codex reads
`.codex/config.toml`, which `ndx init` writes with machine-specific paths and
which is therefore gitignored.

**Rex MCP tools** — read: `get_prd_status`, `get_next_task`, `get_item`,
`get_recommendations`, `get_token_usage`, `health`, `facets`,
`get_capabilities`, `get_product`; write: `place_change`, `claim_task`, `release_task`, `update_task_status`,
`add_item`, `edit_item`, `move_item`, `merge_items`, `append_log`,
`verify_criteria`, `reorganize`, `sync_with_remote`.

**Sourcevision MCP tools** — read: `get_overview`, `get_next_steps`,
`get_zone`, `get_findings`, `get_file_info`, `search_files`, `get_imports`,
`get_classifications`, `get_route_tree`; write: `set_file_archetype`.

Rules that matter here:

- **One PRD writer at a time.** MCP writes and CLI commands that rewrite
  the tree (`plan`, `reorganize`, `prune`, `reshape`) must not overlap; the
  last writer wins silently.
- **One task per autonomous run.** Pick it with `get_next_task` and hold it
  with `claim_task` (another worktree's agent then skips it), read its
  parent chain and acceptance criteria, implement with a failing test first
  where possible, run `pnpm test` and the relevant harness, mark it done,
  `append_log` what was decided, commit, exit.
- **Keep machine identifiers out of the tree.** Run records and analysis
  output are committed; hostnames and home-directory paths are not. If a
  tool writes one, scrub it before committing.
- **Do not re-run `ndx init` here** without restoring this file and
  `CLAUDE.md` afterwards: n-dx 0.8.0's init overwrites both with n-dx's own
  monorepo guidance (its packages, gateways and zone rules), which does not
  describe this project. Keep the `ndx-*` skills it refreshes; restore these
  two files from git and carry over only new tool names.
