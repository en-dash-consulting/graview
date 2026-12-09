# graview-view-cards

`graview-view-cards` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Make a whole card or row in a Graview worker view open its record — on a click, a phone's tap anywhere inside it and Enter — while a button, a field or a badge's own press inside it stays its own, with one link for the keyboard and a line to the record's building in the city; and prove each card opens by tapping it on a phone rather than assuming it does.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A card that opens

A worker view's links (`graview-view-links`) go somewhere on a click, a tap and Enter. A card or a row is a bigger target than its title, and on a phone a person taps wherever their thumb lands. **Mark the card with `data-record`, put an `<a>` to the same record on its heading, and the host does the rest.** Do not work around it.

### The card

Any element with `data-record` or `data-place` is a link, not only an `<a>`:

```html
<div class="card" data-record="threat:7">
  <h3><a data-record="threat:7">Invoice phishing</a></h3>
  <span class="badge">critical</span><span class="badge">new</span>
  <p>Forty mailboxes got the fake invoice.</p>
  <button data-more="threat:7">More</button>
</div>
```

The heading's `<a>` is the keyboard's and the screen reader's link; the card, a `<div>` or an `<li>` alike, takes no role and no tab stop of its own, and is a bigger target: the host draws it with a pointer, `touch-action: manipulation` and a faint tap highlight, and follows it on a click and a phone's tap anywhere inside it — its heading, a badge, a line — unless the press lands on something with a press of its own: a button, a field, a `data-act`, a lightbox, a drop target, a control's `role`, another link. So "More" above toggles and opens nothing, and the audit finds no link inside a link.

A card with no such `<a>` is given the keyboard and `role="link"` itself (a list's item keeps its role; a table's row gives the keyboard to its first cell); then it may hold no button, and a heading that links elsewhere is a link inside a link.

### When a card is not a link

It is no link when it is a press scope: a `fieldset` or `role="group"` (the record a form's acts are done to), an element with `data-act`, `data-lightbox`, `data-drop` or `data-field`, a field, or an element that holds a field to type into or pick from (a checkbox inside leaves its row a link). Link such a card's title instead: `<h3><a data-record="…">`.

Do not work around it: no `data-open` with `graview.on("click", …, graview.navigate)`, no `pointer-events: none` on a card's children, no `touch-action` of your own. A card that should do something of its own on a press carries `data-key`, not `data-record`, and `graview.on`.

### Its line to the city

The same mark draws a line: at Nearby on the one face, each `data-record` element in sight has one from the page's edge to that record's building, as a built-in page's rows do — none for an id that is no record or one the seat cannot see — and a view of one record that marks nothing still has its one line, to that record. A `data-record` element counts as shown even when hidden, so the Connected list does not say it again.

### How a tap reaches the view

A phone makes a tap a `click` on what the finger landed on; iOS does so only on what looks pressable, which is why the host draws every link with a pointer. The host hears it on the view's shadow root, follows a link first, then tells the view, which hears `click` as it hears a mouse's: `graview.on("click", ".card", (e) => …)` is handed `e.target`, what the finger landed on, and `e.element`, the element the selector matched at or above it, so a tap on a card's heading hands the card.

### Then find out whether it worked

1. `graview check` the app the view links into: a card is only as sound as the record it names.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` says each `data-record` that names nothing the seat was shown, and presses each card. `--press ".card h3"` presses there and says where the host would go, or that the press is a button's of its own; `--audit` finds a button inside a card that opens (`graview-view-accessibility`).
3. Open it on a phone, 390 pixels wide with touch: tap a card's heading and a badge inside it, and see the record's page; tap a toggle inside it, and see it toggle and stay.
4. On a desk, Tab through the view: each card's link is reached once, with a ring; Enter opens it, and Cmd-click on its `<a>` opens it in a new tab. At Nearby, each card in sight has its line.

### What the check cannot see

A headless run lays nothing out, so it cannot see a card covered by something drawn over it, a card too small to tap, or one that looks like it opens and holds a field. Only tapping it on a phone does.

---

Make a whole card or row in a Graview worker view open its record — on a click, a phone's tap anywhere inside it and Enter — while a button, a field or a badge's own press inside it stays its own, with one link for the keyboard and a line to the record's building in the city; and prove each card opens by tapping it on a phone rather than assuming it does.

The page: https://graview.dev/docs/skills/graview-view-cards.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
