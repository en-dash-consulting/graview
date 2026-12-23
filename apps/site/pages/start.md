# Start a Graview app (for the agent)

You are a coding agent. Someone has asked you for a Graview app. It is one
of three asks, and this page is the procedure for all of them:

- **Map this repo and show me what is in it.** The repository is the
  subject and the part is yours to choose (step 3 says how): map it, then
  show the person the app and report.
- **An app from a named part of the repository**: its docs, its
  decisions, its dependencies, its issues.
- **An app for something named in words**: a volunteer rota, a community
  garden, a tender response.

Follow the steps in order, run every command, and report what each command
actually printed.

Graview is a TypeScript framework. An app is one declaration: the kinds of
record, their fields and relations, the acts that change them, and the rules
they have to keep. Graview derives the interface, the permissions and a typed
tool for every act from that declaration. You write the declaration and the
records. You never write a screen.

You need Node 22.22 or later (Node 24 from March 2027), npm, and access to the npm registry. If your
sandbox blocks the network, ask the person to allow it for npm.

## 1. Scaffold

From the repository root (or, with no repository, an empty folder):

```sh
npm create graview@latest graview-app -- --no-git
cd graview-app
```

This writes a Graview project into `graview-app/`, installs it, and installs
the authoring skills. `--no-git` is there because the repository already has
git; leave it off in an empty folder. Do everything below inside `graview-app/`, and change nothing outside
it. If `graview-app/` already exists, pick another name. Don't pass `--force`.

## 2. Read the root file and the skills

Read `AGENTS.md`. It says how the project is checked and what an agent may
not do. Then read the skills it lists, in `.claude/skills/` (Claude Code) or
`.agents/skills/` (Codex, Cursor and the others). Before you declare
anything, read at least these three:

- `graview-node-kind`: a kind, with its fields, edges, label and plural.
- `graview-invariant`: a rule that names the act that repairs it.
- `graview-seed`: getting from a blank graph to a useful one.

## 3. Declare

`AGENTS.md` and the skills describe the declaration as TypeScript in
`src/domain/`, checked by `npm run check`. For this first pass, write the
same declaration as a document instead: one JSON file that needs no build,
and that `graview check` and `graview preview` read as it is. Leave
`src/domain/` and its starter `item` kind alone; `npm run check` and
`npm run verify` judge that TypeScript app, not your document. The skills'
ideas carry over unchanged: `defineNode` is an entry under `kinds`,
`defineMutation` one under `acts`, an invariant one under `rules`.

- `app.json` is the declaration. It holds `"format": "graview-document"`,
  `"formatVersion": 1`, a `name`, a `description`, and then `kinds`, `acts`
  and `rules`. Its JSON Schema is at
  `node_modules/@graview/core/dist/document.schema.json`.
- `seed.json` holds the records, as `{ "nodes": [...], "edges": [...] }`.
  Each node is `{ "id", "kind", ...its fields }`. Each edge is
  `{ "id", "kind", "from", "to" }`, where `kind` is the edge's name and
  `from` is a record of the kind that declares it. An id is any string,
  unique across the whole seed; a readable one such as `module-search` or
  `adr-0004` makes the problems easier to read. `graview check` does not
  read the seed: `graview preview` and `graview mcp` load it, and say what
  is wrong with it.

Decide in this order:

1. **If the task is to map the repository, choose the part first.** Look
   around before you design: the top-level folders, the workspace and
   package manifests, CODEOWNERS, `docs/`, decision records, the issue
   templates. Choose the one part that maps most clearly: things a person
   would point at, two to four kinds of them with relations between them
   (modules, their owners and the docs that cover them is a common one;
   decisions and the modules they affect is another), and a gap the
   repository really has, so a rule has something to find. Prefer a part
   with tens of records over one with thousands; seed what is there, not a
   sample you made up. Say what you chose and why, in a sentence, before
   you declare it, and again in the report.
2. **Read the part of the repository the task names (or you chose) before you design
   anything.** The records come from what is actually there: file paths,
   headings, CODEOWNERS, status lines, versions in `package.json`. Invent
   nothing. Where the repository says nothing, leave the field empty and let
   a rule say so. If the task names a domain in words instead, the domain
   comes from the person: ask what they track and what goes wrong, if they
   haven't said, and seed a small set of plainly made-up example records
   (say so in the report) that leave at least one rule broken, so the app
   opens with a problem and its repair.
3. **A kind for each thing a person would point at.** A field for each fact
   about it, and an edge for each relation between two of them. Give every
   edge a `description` (what it means read forward) and an `inverse` (read
   backward).
4. **A rule for each thing that should be true and isn't always.** A rule
   goes `over` a kind, can take a `when`, has a `require` expression and a
   `says` sentence, and lists `repairs`: the acts that fix it. A gap the
   repository really has should show up as a problem with a way out.
5. **An act for each change a person would make.** Creating each kind,
   making and unmaking each relation (`connects` and `severs`), setting each
   status (`"sets": { "status": "accepted" }`, one act per status), and
   every act a repair names.
6. **A repair acts on the record the rule is about.** A rule `over` a doc
   offers acts that are `on` a doc. If the fix is a relation declared on
   another kind, declare a second act `on` the rule's kind that `connects`
   that same edge from its far end; `graview check` does not catch a repair
   whose act is on the wrong kind, and the problem then offers a fix that
   refuses.

The rule language, in brief: a field or a one-to-one edge by its bare name
(`status`, `ownedBy`); `present(x)` for a value that is set;
`out('edge')` and `in('edge')` for the records an edge reaches forward and
backward; `exists(set)`, `count(set)`, `every(set, condition)` and
`some(set, condition)`; `set where condition` (inside `where`, `every` and `some`, bare names are
the member's, not the outer record's; `$subject.status` is always the outer
record's own); `==`, `!=`, `<`, `&&`, `||` and `!`;
a one-to-one edge followed to a field (`pins.version`); `today()` and
`days(from, to)` for whole days between two dates. A `says` sentence fills
`{field}` from the record. In an act's `allowedWhen` and `refusal`, a bare
name is the call's argument by that name where it gave one, else the
record's field; `$subject.status` is the record's own and `$arg.status` the
argument (nothing outside an act), and `graview check` warns where a bare
name is both (`act-name-means-both`). An act's `"set": { "assignee": null }`
clears an optional field (a required one cannot be cleared); only a literal
null clears, and an argument cannot carry one.

A small document that compiles:

```json
{
  "format": "graview-document",
  "formatVersion": 1,
  "name": "Modules",
  "description": "The repository's modules and who owns each.",
  "kinds": {
    "module": {
      "noun": "module", "plural": "modules", "label": "{path}",
      "description": "A directory with its own package.json.",
      "fields": {
        "path": { "type": "string", "required": true },
        "status": { "type": "enum", "options": ["active", "retired"], "default": "active", "required": true }
      },
      "edges": {
        "ownedBy": { "to": ["person"], "cardinality": "one", "description": "who reviews it", "inverse": "what they own" }
      }
    },
    "person": {
      "noun": "person", "plural": "people", "label": "{handle}",
      "description": "Someone CODEOWNERS names.",
      "fields": { "handle": { "type": "string", "required": true } }
    }
  },
  "acts": {
    "add-module": { "creates": "module", "title": "Add a module", "description": "Record a module." },
    "add-person": { "creates": "person", "title": "Add a person", "description": "Record someone who owns code." },
    "give-to": { "on": "module", "connects": "ownedBy", "title": "Give it an owner", "description": "Say who reviews this module.", "fromTheOtherEnd": "Give them a module" },
    "take-from": { "on": "module", "severs": "ownedBy", "title": "Take its owner off", "description": "Say nobody reviews this module now.", "fromTheOtherEnd": "Take a module off them" },
    "retire": { "on": "module", "sets": { "status": "retired" }, "title": "Retire it", "description": "Say this module is no longer used." }
  },
  "rules": {
    "module-has-owner": {
      "title": "Every module has an owner",
      "over": "module",
      "when": "status == 'active'",
      "require": "present(ownedBy)",
      "says": "{path} has no owner",
      "repairs": [{ "act": "give-to", "label": "Give it an owner" }]
    }
  }
}
```

There are three finished examples, each made by following this page. Each
one has an `app.json` and a `seed.json`:
[the docs](https://graview.dev/recipes/docs/app.json),
[the decisions](https://graview.dev/recipes/decisions/app.json) and
[the dependencies](https://graview.dev/recipes/dependencies/app.json).

## 4. Check

```sh
npx graview check --document app.json
```

Fix what it reports, and run it again until it exits 0 with no line
starting with `!`. An error stops the document compiling; a warning (`!`)
is a real problem in it, so treat warnings as work too. A note (`·`) is
advice: read it, and leave it if it doesn't apply. A rule that reads
`today()` always leaves one, saying the store judges it again each day.
With no notes left, check prints `✓ the document compiles and checks
clean`. Then read the app back the way a person would meet it:

```sh
npx graview describe --document app.json
```

## 5. Preview

```sh
npx graview preview app.json --seed seed.json --port 5180
```

It prints an address and keeps serving until it is stopped, so run it in the
background. Open the address in a browser, or hand it to the person. If you
can't look at a page yourself, photograph it instead. That needs Playwright
first (`npm i -D playwright && npx playwright install chromium`):

```sh
npx graview shots app.json --seed seed.json --out shots
```

To read the problems the rules found in the seed, ask the store through its
MCP server (`get_violations`). The store is kept in `data/` (the scaffold's
`.gitignore` already leaves it out) and reads `seed.json` only when that
folder is new, so delete `data/` whenever you change the seed:

```sh
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"sh","version":"0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_violations","arguments":{}}}' \
  | npx graview mcp --document app.json --seed seed.json --data data
```

The answer is a page of twenty: the JSON inside `result.content[0].text`
holds `data.violations`, and says how many more there are. Ask again with
`"arguments":{"offset":20}` (then 40, and so on) until you have them all.

## 6. Design

Until you say otherwise, Graview draws every app the same way: the same
face, the same navy, and a home that counts every kind. An app looks made
when its look comes from its subject. Read the `graview-brand`,
`graview-logo` and `graview-view-specs` skills, then add `brand` and
`views` to `app.json`. The three finished examples above each do it
differently.

- **`brand`, from the subject.**
  - `typography`: a `display` face for the headline and titles, a `body`
    face for everything else, and a `mono` face if the records hold paths,
    versions or code. Display and body are two different faces. The body is
    one made for reading on a screen at 14px: Inter, Source Sans 3, IBM
    Plex Sans, DM Sans, Work Sans, Manrope, Source Serif 4 or Literata. The
    display may be any face `graview check` accepts. Choose both from the
    subject, not from an example: the examples' pairings are theirs, and
    Space Grotesk, IBM Plex and Inter together are what every startup's
    dashboard wears. A serif reads as something written; a mono as a
    ledger of code. If `check` refuses a face, it lists the faces it takes.
  - `accent`: one color, `"#rrggbb"`, that belongs to the subject. It is the
    only color you choose: links and the current place wear it.
    `check` says when it can't be read on the page, and names a shade that
    can. `ground` is optional: a page color near white, each pair of
    hex digits `e8` or more (`"#f7f4ee"`, paper).
  - `logo`: inline SVG with a 24 by 24 `viewBox`, drawn in strokes of
    `stroke="currentColor"` so it reads in both schemes, with two to four
    shapes and no text. A page, a seal, a box:
    something that stands for the subject. `favicon`: `{ "emoji": "📖" }`.
  - `shape.radius`: 2 to 4 for a precise subject (code, money, records),
    8 to 12 for a soft one. Add `"subtitle": false` when the home's own
    line says what the app is.
- **`views.home`: one thing to read first.** Begin with exactly one
  `headline`. It is a sentence about the thing that most needs doing, with
  its count in words, for example
  `"{count(all('module') where !exists(out('documentedIn')))|words|capital} of {count(all('module'))|words} modules have no doc."`.
  It is never a count of every kind, and stays under 90 characters. Follow
  it with one `text` sentence that says what the app is, never how to use
it ("every row opens…"). Then add the
  `list` that answers the headline (`"as": "row"`, with an `empty`
  sentence for when nothing is left). Then the rest of the home: a `title`
  block over each list, with a list grouped by a choice field
  (`"group": { "by": "status", "headings": { … } }`) where it has one,
  each heading in the subject's own words. Add `figure` blocks only where
  the subject is numbers, put them in one `group` with
  `"direction": "row"`. A count the page shows is said once: never again
  in a figure, the line under the headline or a heading. `check`
  warns of a second headline (`design-home-unfocused`).
- **`views.<kind>.row`: the record at a glance**, for each kind the home
  lists (`"views": { "module": { "row": [ … ] } }`). Begin with a `title` that names the record the way people
  say it; a number it is known by is a `field` of its own before it
  (`{ "field": "number" }, { "title": "{title}" }`), never joined into the
  title's words. Then one or two facts, each a block of its own. In a list
  of one kind's rows on the home, at a desk's width, each block is a
  column the whole list shares, so the facts line up down the page; on a
  phone they go under the name. A date or a number is a `field`
  (`{ "field": "date" }`), drawn without the field's name and on the right
  edge. Words are `text` with `"lines": 1`. Add `"mono": true` to a path,
  a version or code, one value to a block (`{ "text": "{pinned}", "mono": true }`):
  it is set in the `mono` face, shown whole, and a column of versions
  stands on the right like a number. A
  `badge` is for a state a person acts on, at most one to a row, and
  never for a fact. Leave out `divider`: space and titles separate things.
- **A lens where a list can't say it** (`graview-shipped-lens`), in
  `views.items`: `coverage` for which records of one kind link to which of
  another (`{ "id": "coverage", "title": "Which doc covers which module", "of": "module", "draws": "coverage", "create": false, "bindings": { "rows": { "kind": "module" }, "columns": { "kind": "doc" }, "link": { "edge": "documentedIn" } } }`),
  `calendar` or `timeline` for dated records, `columns` for a stage.
  Otherwise the list is right.

Run `npx graview check --document app.json` until it is clean again. Stop
the preview, delete `data/`, start it again, and take the photographs at a
phone's width and a desk's, in both schemes:

```sh
npx graview shots app.json --seed seed.json --out shots --width 390,1280 --scheme both
```

Open every `home-*.png` and check each of these. Fix what fails, and
photograph again.

- The headline is the largest thing on the page, it is in the display
  face, and nothing else on the first screen competes with it.
- The first screen at 390 shows the headline and the start of the list
  that answers it.
- Under the bar, nothing you declared draws a box: no border around a
  record or a fact, only the hairlines between rows.
- At 1280, each fact starts at the same x down a list, and dates and
  numbers end on the right edge.
- At 1280, a row's facts sit within a hand's reach of its title.
- Only the accent, the ink and a badge's tone carry color. A row has at
  most one badge.
- No text is cut mid-word, unless `lines` cuts it at the end of a line.
  A path or a name is never cut where it differs from the rows beside it:
  `lines` does not cut a `mono` text, so set paths and names in mono.
- The dark photographs show the same page, with the accent still easy to
  read.
- Cover the app's name and logo: you can still tell what the app is about
  from its typefaces, color and headline. If it could be any app, change
  the faces or the accent, not more boxes.

## 7. Report back

Show the person the app first: give them the preview's address to open,
or, if they can't open it, the photographs `graview shots` took. Then tell
them, briefly:

- which part of the repository you mapped and why you chose it, if the
  choice was yours;
- the identity you gave it, and why it fits the subject: the faces, the
  accent, the mark and what the headline leads with;
- what you declared: the kinds, and each rule in one sentence;
- how many records the seed holds, and where in the repository each kind
  came from (or that they are made-up examples);
- what `graview check` printed, word for word;
- the problems the rules found, each with its sentence and the repair it
  offers (a repair that still needs a value, `"missing": ["to"]`, is one a
  person finishes by choosing the record);
- the preview's address, and whether it is still running;
- what you left out, and why.

From here, the person can keep the document as it is, or make it a full
product: `src/domain/app.ts` can compile `app.json` (see the
`graview-new-app` skill), and `npm run dev` serves it. Everything about
Graview is at https://graview.dev/llms.txt.
