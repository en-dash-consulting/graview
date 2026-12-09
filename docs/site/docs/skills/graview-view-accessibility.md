# graview-view-accessibility

`graview-view-accessibility` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Make a Graview worker view work from the keyboard and a screen reader — links and buttons by default, a control of your own that keeps its role and state, the host's focus ring restyled and never removed, words for a screen reader alone — and prove it with the view check's audit rather than assuming a view that looks right is reachable.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A worker view anybody can use

A worker view (`graview-worker-view`) draws into a region the host owns, and the host does much of the keyboard's work for it: it gives a link the host made and a bound press the keyboard, Enter and Space, and a ring.

**Draw what a thing is — a link to go, a button to do — and the host does the rest; draw a `<div>` that only looks pressable, and nobody on a keyboard or a screen reader can use it.**

### Links and buttons, by default

To go somewhere, `<a data-record="offer:7">`, `<a data-place="the-packages">` or a card with `data-record`, where the viewer may see (`graview-view-links`); to do something, a `<button>` (`data-act` to run an act, `graview-view-forms`). Style either freely: the host resets both to the words around them at no specificity, and your class wins. A `<div>` or `<span>` with only `graview.on("click")` is reached by no keyboard and named nothing: do not draw one. A list of records is a list of `<a data-record>`, never `graview.on("click", "[data-id]", … navigate)`.

### A control of your own

A control you hear yourself keeps its role and state, and every `aria-*`: `<span role="checkbox" aria-checked="true" tabindex="0">`, `switch`, `aria-pressed`, `aria-expanded` with `aria-controls` naming an id you drew, tabs, `slider`. Given `role="button"`, `"checkbox"`, `"switch"` or `"tab"`, `aria-pressed` or `aria-expanded`, the host gives it the keyboard where it has none and hears Enter or Space on it as the key and then a `click`, with the page not scrolled. Say the state again each time you draw: a toggle that changes only a class says nothing to a screen reader. Hear Space and Enter on `keydown` for a slider or tabs' arrows.

### What a view never says

A view never speaks as the app's chrome. `nav`, `header`, `footer`, `aside` and `search` are drawn as `div` and `output` as `span`, each keeping what it holds; they lose their landmark or status role, and a selector for them still matches. A `section` is named only by a heading it draws: `<section aria-labelledby="h">` with its own `<h2 id="h">`. `role` takes no landmark or notice's role (`navigation`, `status`, `alert`, …) but a named `region`.

### The ring, and words for a screen reader

The keyboard shows the host's ring, in the app's accent. Restyle it with `--graview-focus-color` (a plain opaque color: a hex or a name), `--graview-focus-width` (2–8px) and `--graview-focus-offset`; never `outline: none`, which the host's rule outlasts anyway. `class="graview-sr"` is words for a screen reader alone: an icon button's name, a chart's figures. An `<img>` needs `alt` (`alt=""` for decoration). An `<svg>` with no role, `aria-label` or `<title>` is hidden from a screen reader; one that means something is `role="img"` with a name. A box that scrolls by itself takes `tabindex="0"`, `role="region"` and a name, or flows with the page.

### Then find out whether it worked

1. `graview check` the app the view names, and `checkManifest(manifest, store)` from `@graview/guest/host/views`: both must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role> --audit` holds what it drew to the keyboard and screen-reader rules, as the host draws it: a `<div>` heard only by `graview.on("click")`, a control or link with no name, a toggle with no state, a button inside a card that opens, an `<img>` with no alt, an SVG with a role and no name, a scrolling box the keyboard cannot reach. Each comes with its WCAG criterion and a one-line fix, and the check fails on what the view must fix. Contrast and the ring need a browser: add `--browser` (the project's Playwright and its Chromium) to measure them.
3. Open the place at a desk and Tab through the view: every link and button is reached, with a ring you can see in both schemes, and Tab leaves the view at its end. Enter on a card opens it; Space on a toggle turns it.
4. Turn on a screen reader (VoiceOver: Command-F5) and walk the view: each control says what it is, its name and its state.

### What the check cannot see

The audit holds markup to rules; it cannot hear whether a name says what the control does ("Button" and "Click here" are names), whether the order Tab takes makes sense, or whether a chart's `graview-sr` words carry what the picture does. A keyboard trap needs keys pressed in a browser. Only using the view from the keyboard, and listening to it, does.

---

Make a Graview worker view work from the keyboard and a screen reader — links and buttons by default, a control of your own that keeps its role and state, the host's focus ring restyled and never removed, words for a screen reader alone — and prove it with the view check's audit rather than assuming a view that looks right is reachable.

The page: https://graview.dev/docs/skills/graview-view-accessibility.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
