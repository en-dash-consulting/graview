# graview-kit

`graview-kit` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Dress what a Graview app's scene draws that is not a view — each kind's color, the lines between records (route, color, pattern, hidden), captions, the grid, tags and marks — on the brand's kit, and let graview check hold a line's color to contrast rather than trusting it; and keep a capsule to a choice or a state.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Dress the scene: kind colors and the kit

The brand (`graview-brand`) is the name, the mark, the typeface and the palette. Everything else the scene draws that is not a view — the color of each kind, the lines between records, their captions, the ground's grid, the tags and the marks — is declared beside it, on `brand.accents` and `brand.kit`, any part at a time, the rest as shipped. Like the rest of the brand it is a declaration rather than a fork.

### Do this

1. **Color the kinds themselves.** Every surface that colors by kind — chips, districts, calendar spans, rosters — reads `brand.accents`, a hue in degrees per kind, before falling back to the stable hash:

```ts accents: { gardener: 28, plot: 42, planting: 122, rule: 210 }, ```

`graview check` refuses an accent naming a kind nobody declared (a typo would otherwise silently hash) and a value that is not a number. A document says the same, `"accents": { "workshop": 168 }`.

1. **Dress the lines: the kit.** Everything the scene draws that is not a view is declared on `brand.kit` — any part, the rest as shipped:

```ts kit: { connectors: { all: { route: "orthogonal" }, // curve | straight | orthogonal byEdge: { "tended-by": { color: "#1d3f8a", pattern: "dashed" }, "grows-in": { visible: false } }, }, captions: { visible: true }, grid: { visible: false }, lattice: { size: 46 }, tags: { visible: true }, emphasis: { dim: 0.34 }, marks: { flag: "⚠" }, }, ```

A route or a pattern is a named strategy, one case in one file (`@graview/react` `routes.ts`, `@graview/render` `connectors.ts`), so the next one is one more case. `graview check` holds an explicit line color to 3:1 against both grounds in both schemes (`kit-contrast-below-aa`); a kind kept quiet is still on the inspector.

1. **Know what the kit dresses.** It dresses the lines on the ground. From altitude one manner means one thing and the Key says which: a relation is a ribbon between two districts, as wide as its links; a chosen record's links are drawn in the accent and labeled in the kind's words. `visible: false` keeps a relation's ribbon off the map too.

1. **Change it live where it is embedded.** An embed's `handle.setBrand({ ...brand, kit })` re-dresses it without a remount (`graview-embed`).

### Styling by conversation

Driven in natural language, as the brand is: "right-angled lines", "hide the grows-in lines", "make tended-by dashed and navy", "no grid", "make people amber and money green". Each is one key — `kit.connectors.all`, `kit.connectors.byEdge`, `kit.grid`, `accents` — so edit ONLY the declaration, run `pnpm check`, then `pnpm survey` and show the before and after from `docs/survey/` side by side.

### What a capsule means

One rule across the faces: a capsule (a pill) is a choice the reader can make — a range, a setting, a seat, where the one chosen wears it — or a record's state badge. Nothing else is one. A record is a card (a chip has a card's corners), a field is its label and its value, the places are text tabs on the app bar with the current one underlined, a district's name is text on its plot, a drive-in says its showings by name, and the scene's "Down to …", zoom and the seat's suggestions are quiet. A badge whose context already says it is not drawn: no card wears its own board column's status, no row its group's heading. Names wrap before they are cut, and a badge or a progress label never truncates. Do not brand your way back to a row of capsules: a host styling the old markup finds `nav[data-testid= "places"]` holding `button.graview-place-tab` (no "More" select), and a kind's mark is its plot in miniature, not a dot.

### Worked example

- `apps/seedbed/src/domain/brand.ts` — the garden's kinds colored by hue (chapter 8)
- `apps/rota/src/domain/brand.ts` — straight lines, and one relation dressed in its own color, width and arrow

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

`kit-contrast-below-aa` names the relation's line, the scheme, the ground it crosses and the ratio it reached; `kit-color-unreadable` a color it could not read, rather than passing it. An accent naming no kind is `brand-accent-unknown-kind`, one that is not a number `brand-accent-not-a-hue`. Then look at the scene in both schemes (`?theme=light`, `?theme=dark`): the lines you dressed are the ones that changed, and the ones you hid are gone from the ground and the map alike.

### What the check cannot see

- Whether the colors mean anything. A hue per kind is legible only when kinds that are read together are told apart; that is a person's call.
- Whether a hidden relation was worth hiding. `visible: false` takes a line off the picture, not out of the graph; a reader who needed it finds it only on the inspector.
- A color it was not given. A line left as shipped is the framework's, and already measured.

---

Dress what a Graview app's scene draws that is not a view — each kind's color, the lines between records (route, color, pattern, hidden), captions, the grid, tags and marks — on the brand's kit, and let graview check hold a line's color to contrast rather than trusting it; and keep a capsule to a choice or a state.

The page: https://graview.dev/docs/skills/graview-kit.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
