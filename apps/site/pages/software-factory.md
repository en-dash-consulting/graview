# From nothing to a running factory

A Software Factory is an app a software project runs its loop in. People ask for things; somebody decides; a worker builds it, ships it in a release, and leaves the next worker a brief. With several agents doing that at once, the loop needs a place where every step is a record and every change is an act that a person or an agent can see and take back. Graview's own development runs this way, in an app of this shape.

## 1. Make the app

```sh
npx graview create my-factory --template software-factory
cd my-factory
```

`software-factory` is a starter the CLI carries by name: one `graview-template` file, the same shape Graview Cloud lists, so a factory made on your machine and one made there start from the same declaration. The project keeps it as `src/domain/app.json`, with `template.json` beside it, and `graview create` installs the packages and the authoring skills for Claude Code and Codex.

## 2. Run it

```sh
npm run dev
```

That is the app, at the address it prints, with its pages, its map and a seat for an agent. To set up a store that a program shares, with a few example records in it, and serve it:

```sh
npm run apply-template -- --examples          # the example records, into ./data
npx graview serve src/domain/app.json --data data
```

Every act in the declaration is also a typed tool: `npx graview mcp src/domain/app.json --data data` hands an agent the same acts a person has, over MCP, held to the same rules.

## 3. Take an add-on when you need it

```sh
npx graview add-on --list
npx graview add-on workers
npm run check
```

An add-on brings its kinds, acts and rules into the declaration, and its skill into `.claude/skills/` and `.agents/skills/`, only when it is taken. It is judged by the compiler and `graview check` before anything is written, and changes nothing already declared. The starter alone carries none of them, so a project starts small, and an assistant reads only what the app has.

## Where it goes from here

- Rename what a brief's `from` and `to` say to the workers you have, and write your first job's steps.
- Take `dev-sync` when the loop should run pass after pass: it takes `workers` first, and its skill is one pass, written down.
- The `graview-software-factory` skill tells your assistant the starter and its add-ons exist; it is installed with the others.
