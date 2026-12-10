# Graview — Claude Code notes

The project guidance is in `AGENTS.md` and is shared with every assistant:

@AGENTS.md

What is specific to Claude Code:

- **Skills.** The `graview-*` authoring skills in `.claude/skills/` are the
  ones a product installs with `graview skills install .`; here they are the
  source under `packages/skills/skills/`, copied by `pnpm skills`, and a test
  asserts the copies are current. The `ndx-*` skills drive the PRD workflow
  (`/ndx-work`, `/ndx-plan`, `/ndx-status`). Edit a skill at its source,
  never the copy. `dev-sync` (`.claude/skills/dev-sync/`, its own source)
  is one pass of the whole loop against Graview HQ: briefs and requests in,
  HQ corrected, PRD ingested, built, released, booked back; run it with
  `/dev-sync` or `/loop /dev-sync`. Workers lock work with HQ's leases.
- **MCP.** With `ndx start .` running, rex and sourcevision are at
  `http://localhost:3117/mcp/rex` and `/mcp/sourcevision`. When several
  projects are registered on that server the endpoint answers 409 and asks
  for `/p/<id>/...`; that is a connection problem to fix, not a missing tool.
- **Harnesses in a session.** They hold ports; run one chain at a time per
  checkout. Iterate with `pnpm verify <name>`, `--failed` and `--quick`;
  on a branch `pnpm verify` runs only what the change reaches
  (`--changed`, `--dry-run` to see which and why), and `--all` is the
  whole chain, for the end of a piece of work. A chain's extra workers take
  hundreds from 6000 up, so keep 6000–8999 free of anything else. A subagent runs the
  unit tests and `pnpm verify <name> --quick` locally, and every full
  harness with `pnpm verify:github <names>` (push the branch first): it
  runs on GitHub's runners, downloads the verdicts into `docs/` and
  prints each failing claim by name, so the laptop stays free. In a
  worktree the agent's guard can refuse a command line naming
  `verify:github`, so a subagent there runs the script itself as
  `GRAVIEW_GH_USER=dnaniel node scripts/verify-on-github.mjs <names>`, a
  command of its own with no `$(…)` and nothing chained to it. A dispatched
  run takes byte budgets as CI takes them on that branch: a warning on a
  build's, a failure on main and `batch/*`. A subagent in a
  worktree runs every harness with `GRAVIEW_PORT_BASE=5600` (any free
  hundred), which puts all its servers on 5600–5699, never 5190–5289; a
  harness names what it serves and asks `scripts/lib/ports.mjs` for the
  port, never writing one itself. Don't edit
  package sources while a chain runs — its dev servers serve them live.
  Playwright's WebKit hangs on `newPage` past 1.49.1 on this macOS, which
  is why the pin exists.
- **Verdicts are files.** After a harness, read `docs/<name>.json` and report
  the claim that failed by name rather than summarizing the log.
- **Changesets.** Write one with every package change, `patch` unless told
  otherwise, in the same voice as the existing ones in `.changeset/`.
