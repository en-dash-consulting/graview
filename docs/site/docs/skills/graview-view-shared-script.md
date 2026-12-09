# graview-view-shared-script

`graview-view-shared-script` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Write once what several Graview worker views work out alike — who covers a shift, which records fall on a day — in the app's shared view script, run before each view's own in the same worker, so every page reads the records the same way; and prove the views agree rather than assuming the copies did.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## The app's shared view script

Several worker views (`graview-worker-view`) of one app often work the same thing out: who is on today, which covers stand, what a day holds. Each with its own copy, the copies drift and the pages disagree with the records.

**Write it once, in the app's shared script, and let each view only draw.**

### Where it lives and how it runs

`views/_shared.js`, beside the views. The host hands every view of the app the same script — `shared: { source }`, or a function answering it, beside `worker` on `registerWorkerView` and `mountWorkerView` — and each view runs it first, in its own worker, against the same `graview` global. A view calls what it declares, and may declare a name of its own over one.

It draws nothing itself, and is held to what a view's source is held to: nothing loaded, nothing exported, no `import` even in a comment, and `maxSharedBytes` (256 kB) of its own, while a view's 256 kB counts only its own script. A refusal or a throw as it first runs names "The app's shared view script"; one that returns before the view begins is said, not drawn as nothing. A new shared script draws every view that runs it anew.

### Read what the app declares before working anything out

A computed field is on the record already (`node.hours`, as `graview-view-specs` declares it): read it, never sum it again. A repeating date's days, skips left out, are `graview.occurrences(node, "startsAt")`, from a month before `graview.today` to three months after; past that, the rule. A detached occurrence (a cover, a moved pickup) is a record of its own. Never pin a day: say today as `graview.today`.

```js
/** The shifts that fall on a day (YYYY-MM-DD). */
function onDay(day) {
  return graview.props.nodes.filter((node) => node.kind === "shift" &&
    graview.occurrences(node, "startsAt").some((at) => at.slice(0, 10) === day));
}
```

A view then only draws:

```js
graview.onProps(() => graview.render(graview.html`<ul>${
  onDay(graview.today).map((shift) => graview.html`<li>${whoCovers(shift)}</li>`)}</ul>`));
```

Each view's manifest still `reads` the kinds and edges the script reads: the script sees only what its view was handed. `graview-worker-view`'s `examples/shared.js` is a whole one.

### A host that serves the whole script

A host may hand the shared script as a function too, fetched when the first view is drawn (`graview-view-host`). One that serves the whole script itself joins the two with `viewScript(source, shared)` from `@graview/guest/host/views` (and `headlessScript(source, shared)` from `@graview/guest/headless` for a headless run).

### In a template

A template says `sharedViewScript: true` and keeps the script beside its views as `views/<template id>/_shared.js`. `graview create --template` writes it to `views/_shared.js`, hands it to every worker view it registers, and runs it with each in `npm run check`; a template that says it shares a script it does not carry is refused.

### Then find out whether it worked

1. `graview check` the app; `checkSharedViewSource(source)` from `@graview/guest/host/views` must say nothing of the script.
2. Run each view with it: `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats --shared views/_shared.js`. A script that does not parse, throws, or returns early is said as the shared script's, not the view's; a day it pins is said as its own. `runWorkerViewHeadless` and `runWorkerViewForEachSeat` take `shared` too.
3. Open two views that show the same thing — a week and today, say — as the same seat, and see them agree with each other and with the records.

### What the check cannot see

`graview check` judges the declaration, and a headless run judges one view's push. Neither sees that a helper is right: who covers a shift when two covers overlap, a day across a time zone's change. Work one record out by hand and compare. Nor can it see a view that still carries its own copy of what the script says.

---

Write once what several Graview worker views work out alike — who covers a shift, which records fall on a day — in the app's shared view script, run before each view's own in the same worker, so every page reads the records the same way; and prove the views agree rather than assuming the copies did.

The page: https://graview.dev/docs/skills/graview-view-shared-script.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
