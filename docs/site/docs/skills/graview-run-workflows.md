# graview-run-workflows

`graview-run-workflows` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Run a Graview app's workflows from your own host — on their clocks and triggers, a run kept and metered by what its model steps spent, two workflows that wake each other held, a step into another app reached only through the host — and give an owner's seat the tools to run, pause and resume one; verified with graview check and a dry run before a run is kept.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Run an app's workflows from a host

A declaration is not a cron. `graview-workflows` says how an app declares what it does on its own; this is the host's half: what calls each workflow on its clock, keeps its runs, meters it, and lets it reach another app. `graview serve` and Graview Cloud already do it; a host of your own does it with these.

### Do this

1. **Call each workflow on its clock.** `nextRunAt(workflow, after, zone)` and `triggeredBy(workflow, commit, app)` from `@graview/core/workflows` say when, `runWorkflow` from `@graview/tools/workflows` runs one, and its `WorkflowLog` keeps the runs (`memoryWorkflowLog()` in a test; `graview serve` keeps them beside the store in `workflow-runs.json`).

1. **Meter from what the run says.** A run says what its model steps spent (`spent`: calls and tokens, by step and in all) — meter from that, never by wrapping the model.

1. **Pass a trigger's `by`** (the workflow whose run fired it) into the run: it carries its `chain`, and one deeper than `chainLimit` (3) is held and says so, so two workflows that wake each other stop.

1. **Reach another app only through the host.** A step that names another app's kind or act reaches it only through the host's `farApps` (`FarApps.otherApp(address, origin)` → `{ shape, read, act }`), as the workflow's actor; a dry run lists each far act in `run.far`, naming the app, and keeps nothing there; a real one runs it there with the run's lineage, so that app's log says which run made it. A host with none refuses the step: "this host does not let workflows reach other apps". A host refuses in its own words by answering `{ refused: "sentence" }`; the step says that sentence. `farAppsOver({ "@self/graview-public": { store, name, refuses } })` is that host over stores in memory.

1. **Let the owner see and steer them.** From altitude the Scene draws each workflow in the street beside the district it writes, wired to what it reads and writes, a paused one dimmed, saying its last run when the host hands `workflowRuns` (counts, `made: 3`, as well as ids). An owner's seat runs, pauses and resumes one through `run_workflow`, `pause_workflow` and `resume_workflow` when its host hands `seatWorkflows(…)` (`graview mcp --workflows`); Graview Cloud's chat does it through `propose_change` with `add-workflow`, `set-workflow`, `pause-workflow`, `resume-workflow`.

### Then find out whether it worked

```sh
npx graview check                     # the workflow-* findings, each with its fix
npx graview workflow ./app.json next-weeks-events --data ./data --dry --now 2026-11-01T18:00:00
```

`graview check` refuses another app's name that is not `@<address>/<name>` (`workflow-far-reference`); whether that app has the kind or act is known only to a host that passes `resolveFarApp` (`workflow-far-app-unknown`, `workflow-far-args`). Report what it said.

Then, in a test with `farAppsOver` and `memoryWorkflowLog()`: a dry run lists each far act in `run.far` and keeps nothing there; a real run's far act is in that app's log with the run's lineage; a run fired by a run fired by a run past `chainLimit` is held; and `spent` names each model step's calls.

### What the check cannot see

- **That your host calls it at all.** Nothing tells a workflow its clock was missed; read `nextRunAt` against the last run in the log.
- **Whether a far app's owner wants this app acting in it.** `farApps` is the host's grant; keep it to the apps and acts the workflow names.
- **What a run cost in money.** `spent` is calls and tokens; the price is the model's.

---

Run a Graview app's workflows from your own host — on their clocks and triggers, a run kept and metered by what its model steps spent, two workflows that wake each other held, a step into another app reached only through the host — and give an owner's seat the tools to run, pause and resume one; verified with graview check and a dry run before a run is kept.

The page: https://graview.dev/docs/skills/graview-run-workflows.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
