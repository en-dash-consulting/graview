# graview-devkit

A Claude Code plugin that carries the Graview authoring skills: add a node
kind, a lens, an invariant, a worker view, permissions, sync, workflows and
the rest, each ending in a real `graview check` verdict rather than a claim
that it worked.

## Install

In Claude Code:

```
/plugin marketplace add en-dash-consulting/graview
/plugin install graview-devkit@graview
```

or from a shell:

```sh
claude plugin marketplace add en-dash-consulting/graview
claude plugin install graview-devkit@graview
```

The skills are then offered in every session, namespaced as
`graview-devkit:<skill>` (for example `/graview-devkit:graview-node-kind`).
A release moves the plugin's version; `/plugin marketplace update graview`
and then `/plugin update graview-devkit` take it (or turn on auto-update for
the `graview` marketplace in `/plugin`).

## What it carries

- `skills/`: every `graview-*` skill in `packages/skills/skills/`, copied
  whole. They are the same skills `graview skills install .` writes into a
  project, at the version of Graview this plugin names.
- `hooks/`: one `SessionStart` hook, described below.

## A project's own skills win

A project made with `graview create`, or one that ran
`graview skills install .`, has the same skills in its own `.claude/skills/`,
at the version of Graview it depends on. Claude Code loads both: a plugin's
skills are namespaced, so `graview-node-kind` and
`graview-devkit:graview-node-kind` do not collide, and both are offered.
The hook says, at the start of a session in such a project, that the
project's own copies are the ones to follow. In a project without them it
says nothing, and the plugin's skills are the only ones there.

## Versions

The plugin's version is the framework's: all sixteen `@graview/*` packages
and this plugin share one. Nothing here is edited by hand. The release writes
the skills and the version (`scripts/plugin-devkit.mjs`, run by
`pnpm release:prepare` and by `pnpm skills`), and a test fails while the
plugin differs from `packages/skills/skills/` or from the framework's
version.

## Graview Cloud

This plugin has no MCP server and does not reach Graview Cloud. Cloud comes
through the Graview Cloud connector, listed in Claude's connector directory:
[Graview Cloud](https://claude.ai/plugins/id/plugin_01AZfSQGTHDMC4UJvDddJam8) (open it signed in to claude.ai).
[graview.cloud/connect](https://graview.cloud/connect) says how to connect it
from other clients.

## Icon

`icon.png` (512 × 512) is the Graview mark for the plugin's listing.

## License

Elastic License 2.0, like the rest of Graview: source-available. See
[`LICENSE`](../../LICENSE).
