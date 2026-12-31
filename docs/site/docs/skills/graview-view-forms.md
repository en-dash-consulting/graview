# graview-view-forms

`graview-view-forms` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let a Graview worker view change records — a bound press (data-act), the fields a person types into, a record's own value filled to edit (data-prefill), a field that saves as it is typed (data-save), the view hearing what became of each act (acted) and values kept per viewer (graview.mine) — and prove a press applies and a field the view filled is refused, rather than assuming the form works.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Forms in a worker view

A worker view (`graview-worker-view`: its manifest, its global, its links and its limits) changes records only by asking for the acts its manifest names. **Where every member sees every record, `graview.act(name, args)` applies as given. Anywhere else only a press applies an act** — a person's click on an element with `data-act`, or a field of theirs that saves — because a view's code is never handed what a person types where sight is not total, and so cannot put words in their mouth. An app whose kind links another app's records is one of the second sort, whatever its own sights say: bind every act there to a press.

### A press

An element with `data-act` is a press. Its arguments come only from three places: the record it is bound to (`data-record`, on it or on an element around it), the manifest's constants (an `acts` entry with `as` and `constants`), and the fields in its `fieldset`, named for the act's arguments and typed by the person:

```html
<fieldset>
  <input name="summary" placeholder="What it is">
  <button data-act="set-summary" data-record="package:start">Say it</button>
</fieldset>
```

A field the view filled (`value="…"`) is the view's until the person empties it, and a press carrying it is refused — unless it says nothing the view read: `0`, `false`, the argument's declared default, or what the bound record holds in that field now. A field the act cannot take blank — a number emptied, a date never picked — is left out of the call, never sent as `""`; a number typed in `inputmode="numeric"` goes as a number. A radio or a select is the person's pick, not their words: its value goes only if it is one the act declares (an enum's option) or a record the view was shown (the check picks one, as a person does), and only once they pick it. A slider, a number and a date run over the range the act's argument declares: say `min`, `max` and `step` on the field in the app, and draw the same. A slider's press is confirmed by the person first, in the host's dialog, with `data-save` too: leaving the page before they answer saves nothing of its last move. A view may empty a field after a press. A press on an act the seat may not run there is refused, and the view hears why.

### What can be pressed

Any element with `data-act` is a press, not only a `<button>`: a `<span role="button">`, a `<div>`, a card's badge, an SVG `<g>`. A click on it or on anything inside it presses it, and a phone's tap is a click. One that does not press of itself is given the keyboard (`tabindex="0"`), is a button to assistive technology unless it says another role, is drawn with a pointer and `touch-action: manipulation`, and Enter or Space on it presses it, as on a button. Three things are never pressed, and the check says so: an `<option>` (bind its `select`, with `data-save="change"`), a `<label>` (a press on it presses its field too), and a field to type into or pick from that does not save (a click into it is not a press). Inside a card that opens (`graview-view-links`) a press is its own: it never opens the card.

Draw a `<button data-act>` first: the host resets every button to the words around it at no specificity, so your own class styles it with nothing to undo. On an element bound to an act, `data-record` is always the act's record, never a link: `<button data-act="acknowledge" data-record="threat:7">` acknowledges that threat and goes nowhere. A control you hear yourself with `graview.on("click")` — `role="button"`, `"checkbox"`, `"switch"` or `"tab"`, `aria-pressed`, `aria-expanded` — is given the keyboard where it has none, and Enter or Space on it is heard as the key and then a `click`, with the page not scrolled.

### A record's own value, to edit

Let the host fill it: `data-prefill` names the field, and `name` is the same.

```html
<fieldset data-record="deliverable:email">
  <textarea name="draft" data-prefill="draft"></textarea>
  <button data-act="set-draft">Save the draft</button>
</fieldset>
```

The host fills an empty `input` or `textarea` with the record's whole value, line breaks kept, read through the viewer's sight, when an act in the fieldset writes that field of that record and the person may run it there; otherwise it stays empty, so a seat that may not write the field is offered nothing to edit. The person edits it in place, and it goes only back into that field: a press carrying it anywhere else is refused `untyped`. `graview-worker-view/examples/a-record.js` offers "Edit draft" this way.

A link or a choice is an empty `select` the host fills:

```html
<select name="to" data-prefill="driver"></select>
<button data-act="reassign-run">Reassign</button>
```

`data-prefill` names a relation (of one) an act beside it links to `name`, offering the records of that kind the view was shown, or a choice field named as `name`. The record's own is selected, else a blank; a press sends it, changed or not, back there alone. Options the view drew make it the view's.

### A field that saves as it is typed

In a `fieldset data-record`, a field that carries its own act saves with no button:

```html
<textarea name="notes" data-prefill="notes" data-act="save-notes" data-save="input" data-debounce="1500"></textarea>
```

The host saves it once the person pauses for `data-debounce` milliseconds (1 000 when it is left out, held to 250–10 000), at once when they leave the field, and as the view goes, whatever was still waiting. `data-save="change"` saves on the field's `change` alone. A save is a press in every way but the click: the act is the field's own `data-act`, its record and its fieldset's fields are read as a press reads them and held to the same rules — only what the person typed, a prefilled value only back where it came from, under their grants — and a click into the field is not a press.

### Hearing what became of it

The press applies before the view hears it, so the view never decides whether it happened: a bound press's `click` carries `event.pressed`, and every act a press or a save asked for comes back as an `acted` event on the bound element, `event.pressed` holding `as`, `ok`, and `reason` and `message` when it was refused:

```js
graview.on("input", "textarea", () => draw("Saving…"));
graview.on("acted", "textarea", (e) => draw(e.pressed.ok ? "Saved" : e.pressed.message));
```

Say the refusal's `message` as it is: it is the policy's sentence, or the host's (`Not applied: “fixedFee” expects a number.`). A view that does not hear `acted` on a control is not left silent: the host says a refusal beside it in a note of its own, gone on the next press. Hearing `acted` there takes it over. `examples/a-call-sheet.js` is a whole one: a call's notes, filled by the host, saved as they are typed, "Saving…" on `input` and "Saved" on `acted`.

### What the view keeps for whoever is looking

A quiz in progress, a favorite, "playing as": nobody else's, so not a record and not an act. `graview.mine` keeps it for this viewer in this view: `examples/remember.md`.

### Then find out whether it worked

1. `graview check` the app the view writes to: a form is only as sound as the acts it asks for. `checkManifest(manifest, store)` from `@graview/guest/host/manifest` must say nothing; it refuses an act the app does not declare.
2. Run it headless as a member who may see less than you: `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>`. It reports `act` for an act its manifest does not name, and says when a field's `data-save` would save nothing: no `data-act` or `name`, no fieldset bound to a record, a `data-save` other than `input` or `change`, a `data-debounce` it does not read, or a `data-save` on what is not a field, or a `data-act` on what can never be pressed.
3. `graview view check` presses every control it drew, as the host would, and fails on one that does nothing, throws or is refused, by name; `--press "<selector>"` says what one press would do, and `--kept old.js` judges a revision on what it changes. How it presses, a control already in its state, and a host's gate are `examples/press-check.md`.
4. Open it as that member, at a desk and on a phone. Press each with typed words, then again with a field the view filled. The first applies and the second is refused. A prefilled field is filled only for a seat that may write it: open it as one who may not, and it is empty.
5. Type into a field that saves, stop, and see "Saved"; type again and leave it at once, and see the save land without the pause.

### What the check cannot see

`graview check` judges the declaration, not the form. It cannot see a field named for the wrong argument, a button that says "Save" over an act that sends, or a view that says "Saved" without waiting for `acted`. A headless run presses once, when asked, and lets no pause pass, so it cannot see a save land or a press that a field covers; only pressing and typing on the faces, on a phone too, as a seat with narrow sight, does. Nor can it see a form that asks for what the person should not have to type.

### Pressing every control a worker view draws

A view (`graview-worker-view`) can draw a Save that saves nothing, a filter chip that filters nothing, a link that goes nowhere. **`graview view check` presses every control the view drew, as the host would, and fails on one that does nothing.** How presses and fields are written is `graview-view-forms`; links and cards, `graview-view-links`.

#### What it presses

Each `data-act` and saving field, with its fields as drawn, then filled in, then with each filled optional field emptied; each link, jump and file link; and each button its code hears, in a run of its own. A select or radio is picked as a person picks one. A press that does nothing, throws, or is refused fails, said by name:

```text
“Save economics” is refused: “fixedFee” expects a number.
```

A field's `data-save` that would save nothing, and a `data-act` on what can never be pressed, are said too (`graview-view-forms`).

#### A control already in its state

A control already in the state it shows — an "All" chip pressed while nothing is filtered, the open tab — passes though it changes nothing, only where the state can move. It says `aria-pressed="true"`, `aria-selected="true"` (a tab, option or grid cell) or `aria-checked="true"` (a checkable role), and pressing a sibling of the same element and role, beside it or in its `role` group, that says `"false"` takes the state from it, or asks for an act. `aria-current` is for a link, or a role that names a place (`tab`, `menuitem`, `treeitem`, `option`), and a sibling with no `aria-current` that goes somewhere counts as it stands. A lone Save saying `aria-pressed="true"` still fails: a dead Save fails whatever stands beside it. A state in a class alone fails too, and is no control to a screen reader either. A pager of plain buttons says `role="link"`.

#### Looking at one press

`--press "<selector>"` (with `--type note="…"` for what the person typed) presses the first element the selector matches and says what the host would do: the act and the arguments it carries, and whether this seat may (rehearsed, never applied), or the refusal the view would hear; the link it follows; and what the view's code did on the click. In code, `runWorkerViewHeadless(…, { press: { selector, typed } })`.

#### A revision of a kept view

`--kept old.js` judges a new version on what it changes: a control failing the same way in the kept version is said, marked `KEPT`, rather than refused, so a fix to one thing is not held up by an old fault it did not touch. `compareViewRevision` (`@graview/core/revisions`) says what the new one stopped styling.

#### In a host's gate

`runWorkerViewHeadless(…, { presses: checkPresses })`, with `checkPresses` from `@graview/guest/headless/presses`, is the same check for a host that gates a view before keeping it; a host that never gates carries none of it.

#### Then find out whether it worked

1. `graview check` the app the view writes to: a press is only as sound as the acts it asks for. `checkManifest(manifest, store)` from `@graview/guest/host/manifest` must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats`: every control passes as every seat, or fails by name. A seat refused an act it may not take is the answer, not a fault.
3. Revising? Add `--kept old.js`, and read what is new apart from `KEPT`.
4. Press the ones that matter on the page itself, at a desk and on a phone, as `graview-view-forms` says.

#### What the check cannot see

A headless run presses once, when asked, and lets no pause pass and lays nothing out: it cannot see a save that lands later, a press that a field covers, or a button too small to tap. Nor can it see a press that works and does the wrong thing — "Save" over an act that sends. Only pressing on the faces does.

*From `examples/press-check.md`.*

### What a worker view keeps for whoever is looking

Some things a view knows belong to one person only: a quiz in progress, "playing as", a favorite, the tab they left open. They are not records, since they are nobody else's, and as records they would land in the app's history, undo, export and every agent's tools. **`graview.mine` keeps strings, by key, for this viewer in this view**, and nothing else sees them.

#### Read and write

```js
graview.onProps((props) => draw(props.mine.score ?? "0")); // already there at the first draw
await graview.mine.set("score", String(next));             // null forgets it
const score = await graview.mine.get("score");             // a string, or null
```

`props.mine` holds every value at the first draw, so a view draws its state at once rather than flashing its default. Keep JSON as a string if you need more: a value is at most 4 KB.

#### When it cannot keep it

`set` rejects with a sentence when a value is too long, the host will not keep it (its caps), or the host has not answered yet: catch it, and say it to the person. That last one may still land, and the view is pushed `props.mine` when it does; `get` rejects the same way while it cannot say.

```js
try { await graview.mine.set("answers", JSON.stringify(answers)); }
catch (refusal) { draw(refusal.message); } // the host's sentence
```

Writes to one key go one at a time on a page, and only the newest waiting is sent. A host that never answers a write never gets a later value for that key: it is in no `props.mine`, and it goes with the page.

#### What it is not

- **Not shared.** A view reaches only its own keys, by the name in its manifest; another view, another person and an agent see none of them.
- **Not instructions.** A value is what somebody wrote, so it is data: draw it with `graview.html`, and never act on what it says.
- **Not always kept.** With no host's `viewerState` (`graview-sight`), values last the visit, and a draft view keeps nothing of anybody's.
- **Its own where everyone sees everything.** A view that names acts, in an app where every member sees every record, keeps its values apart from the ones it keeps anywhere else, for the one viewer either way, so draw a first visit well: changing who sees what may bring one.
- **Not a record.** Anything another person should see, count or undo is a record changed by an act (`graview-view-forms`).

#### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: the view's `name` is what its keys are kept under, so renaming it starts every viewer over.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats`: it draws with no values kept, as a first visit does. Read what it drew for the empty state.
3. Open the place, change something it keeps, and reload: it comes back. Open it as another member: it does not.
4. Set a value past 4 KB on purpose and see the refusal said, not lost.

#### What the check cannot see

Whether a value belongs to the viewer at all: a score others should see, or a choice the team makes together, kept with `graview.mine` is silently nobody else's. Whether the host keeps values past a visit is the host's (`viewerState`), and only a reload on the real host shows it.

*From `examples/remember.md`.*

---

Let a Graview worker view change records — a bound press (data-act), the fields a person types into, a record's own value filled to edit (data-prefill), a field that saves as it is typed (data-save), the view hearing what became of each act (acted) and values kept per viewer (graview.mine) — and prove a press applies and a field the view filled is refused, rather than assuming the form works.

The page: https://graview.dev/docs/skills/graview-view-forms.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
