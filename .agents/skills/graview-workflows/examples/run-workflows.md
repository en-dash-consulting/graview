# Run an app's workflows from a host

A declaration is not a cron. `graview-workflows` says how an app declares
what it does on its own; this is the host's half: what calls each workflow
on its clock, keeps its runs, meters it, and lets it reach another app.
`graview serve` and Graview Cloud already do it; a host of your own does it
with these.

## Do this

1. **Call each workflow on its clock.** `nextRunAt(workflow, after,
   zone)` and `triggeredBy(workflow, commit, app)` from
   `@graview/core/workflows` say when, `runWorkflow` from
   `@graview/tools/workflows` runs one, and its `WorkflowLog` keeps the runs
   (`memoryWorkflowLog()` in a test; `graview serve` keeps them beside the
   store in `workflow-runs.json`).

2. **Meter from what the run says.** A run says what its model steps spent
   (`spent`: calls and tokens, by step and in all) — meter from that, never
   by wrapping the model.

3. **Pass a trigger's `by`** (the workflow whose run fired it) into the
   run: it carries its `chain`, and one deeper than `chainLimit` (3) is held
   and says so, so two workflows that wake each other stop.

4. **Reach another app only through the host.** A step that names
   another app's kind or act reaches it only through the host's `farApps`
   (`FarApps.otherApp(address, origin)` → `{ shape, read, act }`), as the
   workflow's actor; a dry run lists each far act in `run.far`, naming the
   app, and keeps nothing there; a real one runs it there with the run's
   lineage, so that app's log says which run made it. Each far act carries
   a key and is made there once: with an act step's `key`, it is keyed by
   the step and the change here it answers, so a retried run makes it once
   and a later change, a value set back included, is made again; one that
   did not answer in time is `unknown`, never refused. A host with none
   refuses the step: "this host does not let workflows reach other apps".
   A host refuses in its own words by answering `{ refused: "sentence" }`;
   the step says that sentence. `farAppsOver({ "@self/graview-public":
   { store, name, refuses } })` is that host over stores in memory.

5. **Tell people what a nudge says.** `runWorkflow({ …, tell, member })`:
   `tell(ask)` delivers one nudge — one a record and person — and answers
   `"told"`, `"already"` (it had `ask.key`: the workflow, the step's place,
   record, person and day, each part URI-encoded) or `"refused"`; a throw
   is refused and the run partial. `member(person)` says
   who the person is now, with their roles, or undefined for one who is
   not a member; the run tells only one who, as that member, sees the
   record. Without `member` a person holds no roles; without `tell` the
   step is skipped and says so. A dry run, or a step not on `"apply"`,
   tells nobody; `run.told` counts it all. `ask.says` is the owner's
   text: escape it wherever you draw it.

6. **Let the owner see and steer them.** From altitude the Scene draws
   each workflow in the street beside the district it writes, wired to
   what it reads and writes, a paused one dimmed, saying its last run when
   the host hands `workflowRuns` (counts, `made: 3`, as well as ids). An
   owner's seat runs, pauses and resumes one through `run_workflow`,
   `pause_workflow` and `resume_workflow` when its host hands
   `seatWorkflows(…)` (`graview mcp --workflows`); Graview Cloud's chat does
   it through `propose_change` with `add-workflow`, `set-workflow`,
   `pause-workflow`, `resume-workflow`.

## Then find out whether it worked

```sh
npx graview check                     # the workflow-* findings, each with its fix
npx graview workflow ./app.json next-weeks-events --data ./data --dry --now 2026-11-01T18:00:00
```

`graview check` refuses another app's name that is not `@<address>/<name>`
(`workflow-far-reference`); whether that app has the kind or act is known
only to a host that passes `resolveFarApp` (`workflow-far-app-unknown`,
`workflow-far-args`). Report what it said.

Then, in a test with `farAppsOver` and `memoryWorkflowLog()`: a dry run
lists each far act in `run.far` and keeps nothing there; a real run's far
act is in that app's log with the run's lineage; a fake `tell` is asked
once a record and person, never on a dry run, and never for one who cannot see the record; a run fired by a run
fired by a run past `chainLimit` is held; and `spent` names each model
step's calls.

## What the check cannot see

- **That your host calls it at all.** Nothing tells a workflow its clock
  was missed; read `nextRunAt` against the last run in the log.
- **Whether a far app's owner wants this app acting in it.** `farApps` is
  the host's grant; keep it to the apps and acts the workflow names.
- **What a run cost in money.** `spent` is calls and tokens; the price is
  the model's.
