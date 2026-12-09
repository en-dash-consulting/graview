# @graview/skills

`@graview/skills` is one of the 16 npm packages of Graview, a TypeScript framework that derives an app’s interface, permissions and agent tools from one declaration. Skills that teach an assistant the authoring moves, each ending in a real graview check verdict.

```sh
pnpm add @graview/skills
```

Entry points: `@graview/skills`, `@graview/skills/cli`

## What it is

Skills that teach an assistant how to build with Graview — and, more usefully, how to find out whether it worked.

```sh
npx graview skills install .    # into .claude/skills and .agents/skills
npx graview skills list
```

The command line is the `graview` package; this one ships the skills and the move, and `graview skills` dispatches here.

### Why this framework is worth having skills for

Most skills end in a claim: "you have added a node kind." That is worth very little, because the assistant writing it is the same one that just decided it was done.

Graview can answer the question itself. `graview check` reads the declaration and reports an edge to a kind nobody wrote, an invariant scoped to a kind that does not exist, a repair naming a mutation nobody registered, a lens role bound to a missing field, a mutation with no title, a palette pair that fails WCAG AA, a role that may do nothing. So every skill here **ends in a check and reports the real verdict** — including when the verdict is bad.

A skill that cannot verify its own outcome says so. That is the rule, and the skills say which parts of their work the checker cannot see.

### The skills

| Skill | The move it teaches |
| --- | --- |
| `graview-node-kind` | Add a node kind: fields, edges, plural, roles, verbs, and what renders for free |
| `graview-view-specs` | Say a kind's card, row and page as data, and the values worked out from others that they show |
| `graview-lists` | Keep lists usable as an app grows: filters, order and groups, cards at a glance, several at once, a list exported as CSV |
| `graview-tidying` | Set records aside instead of deleting them, merge a duplicate, and let the app's own actor link and prune by suggestion |
| `graview-invariant` | Write a rule that names the mutations that would repair it |
| `graview-lens` | Build a lens that binds roles rather than field names, so another domain can reuse it |
| `graview-shipped-lens` | Declare a lens the framework ships as a titled place, with the options it takes and what the checker and `add-lens` refuse |
| `graview-agent-seat` | Wire an agent seat that shares the interface's actions rather than shadowing them |
| `graview-permissions` | Declare who may do what, once, and let the strip and the seat narrow themselves |
| `graview-brand` | Put someone's name on an installation without forking a package |
| `graview-locale` | Say money, days and times the way the app's people do: a currency, a locale and a time zone, once |
| `graview-logo` | Put a client's logo and page icon on an app: one for each scheme, an inverted fallback only when asked, an emoji icon |
| `graview-new-app` | Start a product on Graview in its own repository, with the CI that keeps it honest |
| `graview-ship` | Deploy: persistence, op-log-native migrations, export and health |
| `graview-sync` | Keep an app in step with another system: a snapshot projected from it, a sync back, an MCP remote, and what a declared connection lands through |
| `graview-pages` | The routed face: derived pages, one page in the app's words, and the door to a product design |
| `graview-pages-design` | A product design over every surface of the routed face: its own shell, its tabs lit from a kind's section, a trail that says where a person is, and Find and the way back in its own bar at its own height |
| `graview-embed` | Put an app on somebody else's page, its theme scoped to one element |
| `graview-host-page` | Host an app as the page itself: the address bar, a chat's widget, the host's menu and news |
| `graview-port-app` | Port an existing application onto Graview, deciding what is a node and what is a field |
| `graview-studio` | Open the declaration as a graph, change it with acts, check before applying, migrate, and write it back as the scaffold's files |
| `graview-worker-view` | Write a worker view: one plain script with a manifest the host enforces, its limits, and a headless run |
| `graview-view-links` | Link from a worker view to a record, a place or a list: an `<a>`, or a whole card or row that opens on a click, a phone's tap and Enter, narrowed and to a section |
| `graview-view-forms` | Let a worker view change records: a bound press, a record's text filled to edit, a field that saves as it is typed, and hearing what became of each |
| `graview-view-drawing` | Draw in a worker view: what the host keeps, the app's tokens and brand, a lent web face, and how tall and wide it draws |
| `graview-acts` | Give a kind its acts: what each creates, writes, connects and sets, when it may run, and the acts the framework derives |
| `graview-rule-language` | Write a value or a condition in the rule language, and let the checker type it |
| `graview-computed-values` | Declare a value worked out from others once, read everywhere like a field |
| `graview-people` | Say who the app's people are: the people kind, a person's own links, users and invitations, a shared screen, a joining account bound |
| `graview-field-sight` | Keep some fields of a shown record from a role |
| `graview-proposals` | Let people who may not make a change vote on it or propose it |
| `graview-learn` | Let the app suggest changes to its own declaration, learned from use, each accepted by a person |
| `graview-repeats` | Keep a date that repeats as one record with its rule |
| `graview-static-pages` | Draw a place where the live app does not run: a page with no script, or a fixed e-ink screen |
| `graview-switch-lens` | Let the owner flip a list or a place between other ways to show it |
| `graview-arrange-places` | Arrange the bar, the landing place, the home and a list arranged as a link |
| `graview-typed-together` | Let two people type one record's prose at once |
| `graview-kit` | Dress what the scene draws: kind colors, lines, captions, the grid, tags and marks |
| `graview-make-it-yours` | Turn a scaffolded app into a product, in the order that pays |
| `graview-product-ci` | Keep a product honest in CI: tsc, graview check, rule tests, accessibility in both schemes, one release |
| `graview-serve` | Serve the store over HTTP, let an agent in under its seat, run off Node, compile a document app once |
| `graview-publishing` | Let editors work live while readers are served what was last published |
| `graview-google-calendar` | Keep a kind in step with a Google calendar, declared as a connection |
| `graview-notion` | Keep a kind in step with a Notion database, declared as a connection |
| `graview-run-workflows` | Run an app's workflows from your own host, metered, held and given to an owner's seat |
| `graview-app-ai` | Let people ask the app's AI where they are: the quick ask, the app's conversation, a change to the app in words |
| `graview-host-talk` | Decide as a host how an app's people talk: standard rooms, visitors' requests, your own staff, chat off |
| `graview-frame-view` | Draw somebody's HTML page inside an app as a view in a sandboxed frame |
| `graview-picture-places` | Wait for a place to draw, open a view proposed and not kept, and photograph places |
| `graview-view-shared-script` | Write once, in the app's shared view script, what several worker views work out alike |
| `graview-view-host` | Register worker views in the host's code, and what a definition opens to a view |
| `graview-view-limits` | Keep a worker view within the host's limits on a big graph and a slow phone |
| `graview-view-gestures` | Let a worker view hear a wheel, a drag and a pinch |
| `graview-view-accessibility` | Make a worker view work from the keyboard and a screen reader, proved by the audit |
| `graview-view-cards` | Make a whole card or row in a worker view open its record |
| `graview-view-press-check` | Press every control a worker view draws before it is kept |
| `graview-view-remember` | Let a worker view remember small values per viewer with graview.mine |
| `graview-view-images` | Show the logo, the app's images and the pictures on records in a worker view |
| `graview-view-video` | Play a record's video, the reel, or a YouTube or Vimeo video in a worker view, full screen too |
| `graview-view-drop` | Let a person drop photos, videos or files onto a worker view |
| `graview-sight` | Say who sees which records and which of their fields, so a seat is served only what it may see |
| `graview-chat` | Let an app's people talk inside it: rooms, a thread on each record, mentions and unread counts |
| `graview-desk` | Put a model inside a product: photographs or words in, a plan reviewed before it touches the graph |
| `graview-linked-records` | Link a record in one app to a record in another, read there as whoever is looking |
| `graview-seed` | Get an app from a blank graph to a useful one, in the order the declaration states |
| `graview-software-factory` | Start an app that runs a software project's loop from the Software Factory starter, and take its add-ons |
| `graview-todoist` | Keep a kind in step with a Todoist project, declared as a connection |
| `graview-visitor-forms` | Open one act to people who never join the app, as a form drawn alone |
| `graview-workflows` | Have an app do something on its own, declared as a workflow and proven by a dry run |

The worked examples live in `apps/` in the framework repository. The skills point at them rather than restating them — a skill that copies an example goes stale the moment the example changes.

## What it exports (6)

Read off the package's own barrel, so this is what is there today.

`readSkills`, `SKILL_DESTINATIONS`, `SKILLS_BEGIN`, `SKILLS_DIR`, `SKILLS_END`, `withSkillsListed`

---

Skills that teach an assistant the authoring moves, each ending in a real graview check verdict.

The page: https://graview.dev/docs/packages/skills.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
