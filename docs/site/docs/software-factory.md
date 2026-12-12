# Software Factory

Run a software project's loop: requests, features, releases, briefs between agents, and the jobs that run it. Start from a trim starter that is small enough to read in one sitting, then take add-ons one command at a time as the project needs them.

```sh
npx graview create my-factory --template software-factory
```

Node 22.22 or later; Node 24 from March 2027. The starter is one file, [`packages/core/starters/software-factory/software-factory.template.json`](https://github.com/en-dash-consulting/graview/blob/main/packages/core/starters/software-factory/software-factory.template.json), a `graview-template` that Graview Cloud reads as it stands.

## What it starts with

6 kinds, with the acts that move each one and the rules that keep them true:

| Kind | What it is |
| --- | --- |
| `request` | Something someone asked for, or something broken, in their own words, and what became of it. |
| `feature` | A piece of the product: considered, planned, being built, or shipped. |
| `release` | A version: when it went out, what it shipped, and its notes. |
| `brief` | A message one worker leaves another: what it did, what it found, and what it asks of them. |
| `job` | A recurring piece of work a worker runs, with its steps written down so every run does it the same way. |
| `job-run` | One run of a job: when, what came of it, and what it held back. |

## Add-ons, one command each

Each one brings its kinds, acts and rules into the declaration, and its skill into the project, only when it is taken. None of it is in the starter.

- [graview add-on dev-sync](https://github.com/en-dash-consulting/graview/tree/main/packages/core/starters/software-factory/add-ons/dev-sync): **The dev-sync loop.** One pass of the loop as a job: read what came in, take the work, build it on a branch, ship it and book it back, each pass logged as a run.
- [graview add-on public-rules](https://github.com/en-dash-consulting/graview/tree/main/packages/core/starters/software-factory/add-ons/public-rules): **Public sync rules.** Rules, read in order, for what may go from this app to a public page: bring it over, keep it private, redact it, or ask a person.
- [graview add-on test-plans](https://github.com/en-dash-consulting/graview/tree/main/packages/core/starters/software-factory/add-ons/test-plans): **Test plans.** A test plan per release: the steps, what should happen, where to test it, and a rule that a published release has passed one.
- [graview add-on workers](https://github.com/en-dash-consulting/graview/tree/main/packages/core/starters/software-factory/add-ons/workers): **Leases for several workers.** A lease per piece of work, taken by one worker at a time, so several agents can run the loop at once without taking the same thing.

## From nothing to a running factory

A Software Factory is an app a software project runs its loop in. People ask for things; somebody decides; a worker builds it, ships it in a release, and leaves the next worker a brief. With several agents doing that at once, the loop needs a place where every step is a record and every change is an act that a person or an agent can see and take back. Graview's own development runs this way, in an app of this shape.

### 1. Make the app

```sh
npx graview create my-factory --template software-factory
cd my-factory
```

`software-factory` is a starter the CLI carries by name: one `graview-template` file, the same shape Graview Cloud lists, so a factory made on your machine and one made there start from the same declaration. The project keeps it as `src/domain/app.json`, with `template.json` beside it, and `graview create` installs the packages and the authoring skills for Claude Code and Codex.

### 2. Run it

```sh
npm run dev
```

That is the app, at the address it prints, with its pages, its map and a seat for an agent. To set up a store that a program shares, with a few example records in it, and serve it:

```sh
npm run apply-template -- --examples          # the example records, into ./data
npx graview serve src/domain/app.json --data data
```

Every act in the declaration is also a typed tool: `npx graview mcp src/domain/app.json --data data` hands an agent the same acts a person has, over MCP, held to the same rules.

### 3. Take an add-on when you need it

```sh
npx graview add-on --list
npx graview add-on workers
npm run check
```

An add-on brings its kinds, acts and rules into the declaration, and its skill into `.claude/skills/` and `.agents/skills/`, only when it is taken. It is judged by the compiler and `graview check` before anything is written, and changes nothing already declared. The starter alone carries none of them, so a project starts small, and an assistant reads only what the app has.

### Where it goes from here

- Rename what a brief's `from` and `to` say to the workers you have, and write your first job's steps.
- Take `dev-sync` when the loop should run pass after pass: it takes `workers` first, and its skill is one pass, written down.
- The `graview-software-factory` skill tells your assistant the starter and its add-ons exist; it is installed with the others.

---

Run a software project's loop in a Graview app: requests, features, releases, briefs between agents and the jobs that run it, from a trim starter, with add-ons taken one command at a time.

The page: https://graview.dev/docs/software-factory.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
