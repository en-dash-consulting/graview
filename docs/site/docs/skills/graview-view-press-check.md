# graview-view-press-check

`graview-view-press-check` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Press every control a Graview worker view draws before it is kept — each bound press, saving field, link and button its code hears, as the host would — read why one fails, look at one press closely, and judge a revision of a kept view only on what it changes; rather than assuming a view whose buttons look right does anything.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Pressing every control a worker view draws

A view (`graview-worker-view`) can draw a Save that saves nothing, a filter chip that filters nothing, a link that goes nowhere. **`graview view check` presses every control the view drew, as the host would, and fails on one that does nothing.** How presses and fields are written is `graview-view-forms`; links and cards, `graview-view-links`.

### What it presses

Each `data-act` and saving field, with its fields as drawn, then filled in, then with each filled optional field emptied; each link, jump and file link; and each button its code hears, in a run of its own. A select or radio is picked as a person picks one. A press that does nothing, throws, or is refused fails, said by name:

```text
“Save economics” is refused: “fixedFee” expects a number.
```

A field's `data-save` that would save nothing, and a `data-act` on what can never be pressed, are said too (`graview-view-forms`).

### A control already in its state

A control already in the state it shows — an "All" chip pressed while nothing is filtered, the open tab — passes though it changes nothing, only where the state can move. It says `aria-pressed="true"`, `aria-selected="true"` (a tab, option or grid cell) or `aria-checked="true"` (a checkable role), and pressing a sibling of the same element and role, beside it or in its `role` group, that says `"false"` takes the state from it, or asks for an act. `aria-current` is for a link, or a role that names a place (`tab`, `menuitem`, `treeitem`, `option`), and a sibling with no `aria-current` that goes somewhere counts as it stands. A lone Save saying `aria-pressed="true"` still fails: a dead Save fails whatever stands beside it. A state in a class alone fails too, and is no control to a screen reader either. A pager of plain buttons says `role="link"`.

### Looking at one press

`--press "<selector>"` (with `--type note="…"` for what the person typed) presses the first element the selector matches and says what the host would do: the act and the arguments it carries, and whether this seat may (rehearsed, never applied), or the refusal the view would hear; the link it follows; and what the view's code did on the click. In code, `runWorkerViewHeadless(…, { press: { selector, typed } })`.

### A revision of a kept view

`--kept old.js` judges a new version on what it changes: a control failing the same way in the kept version is said, marked `KEPT`, rather than refused, so a fix to one thing is not held up by an old fault it did not touch. `compareViewRevision` (`@graview/core/revisions`) says what the new one stopped styling.

### In a host's gate

`runWorkerViewHeadless(…, { presses: checkPresses })`, with `checkPresses` from `@graview/guest/headless/presses`, is the same check for a host that gates a view before keeping it; a host that never gates carries none of it.

### Then find out whether it worked

1. `graview check` the app the view writes to: a press is only as sound as the acts it asks for. `checkManifest(manifest, store)` from `@graview/guest/host/views` must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats`: every control passes as every seat, or fails by name. A seat refused an act it may not take is the answer, not a fault.
3. Revising? Add `--kept old.js`, and read what is new apart from `KEPT`.
4. Press the ones that matter on the page itself, at a desk and on a phone, as `graview-view-forms` says.

### What the check cannot see

A headless run presses once, when asked, and lets no pause pass and lays nothing out: it cannot see a save that lands later, a press that a field covers, or a button too small to tap. Nor can it see a press that works and does the wrong thing — "Save" over an act that sends. Only pressing on the faces does.

---

Press every control a Graview worker view draws before it is kept — each bound press, saving field, link and button its code hears, as the host would — read why one fails, look at one press closely, and judge a revision of a kept view only on what it changes; rather than assuming a view whose buttons look right does anything.

The page: https://graview.dev/docs/skills/graview-view-press-check.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
