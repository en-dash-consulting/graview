# graview-brand

`graview-brand` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Put an installation's own name, mark, typeface and palette on a Graview app without forking a package, and dress what its scene draws (kind colors, lines, captions, tags) on the brand's kit, and let graview check measure the contrast rather than trusting it.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Brand an installation

Every primitive reads a custom property and `themeCss(scheme, brand)` emits them, so a brand is a DECLARATION rather than a fork. The part worth getting right is that a custom palette can be wrong in ways nobody notices until somebody with a bright office files a bug — so the framework measures it.

### Do this

1. **Declare the brand in your domain layer**, so `graview check` reads it:

```ts import { brandFromAccent, DARK, LIGHT, type Brand } from "@graview/core";

const derived = brandFromAccent({ accent: "#7a4bd0", base: { dark: DARK, light: LIGHT } }); if (!derived.ok) { throw new Error(`Needs ${derived.missing.join(", ")} — ${derived.why}`); }

export const brand: Brand = { name: "Acme Bids", // Inline SVG using currentColor: one file works in both schemes. // A client's picture on white wants one for each scheme: graview-logo. logo: '<svg viewBox="0 0 24 24" ... stroke="currentColor">...</svg>', typography: { body: '"Inter", ui-sans-serif, system-ui, sans-serif' }, schemes: derived.schemes, }; ```

1. **Expect the refusal path to be real.** No single color can be accent TEXT in both schemes — 4.5:1 on white needs a lightness under about 0.18 and 4.5:1 on a dark panel needs one over about 0.24, and those do not overlap. So `brandFromAccent` keeps the hue and saturation, which are the brand's, and moves the lightness the smallest distance that clears AA. When that distance is far enough that the color has stopped being theirs, it refuses and names what to supply. **Do not catch that and carry on with a guess** — shipping a color they did not choose under their own name is worse than asking.

1. **Hand it to `themeCss` and to the provider.** `sheet.replaceSync(themeCss(scheme, brand))` for the tokens; `<GraviewProvider brand={brand}>` so the app bar and anything else that asks can read the name and the mark.

1. **Declare it on the app too:** `defineApp({ ..., brand })`.

1. **Color the kinds and dress the lines** — `brand.accents`, a hue per kind, and `brand.kit`, everything the scene draws that is not a view — are `examples/kit.md`.

1. **Say its money and its days** on the brand too: `currency`, `locale` and `timeZone`, and a field kept as money, are `graview-locale`.

### A document's brand

A document (`graview-document@1`) holds the same brand as data, every key optional, and an edit for each — `set-brand` (`null` clears a key), `set-name`, `set-description` (drawn as the line under the name; a home view with its own hero keeps it off with `set-brand` `subtitle: false`, and the description stays in listings and on the name's hover):

```json
"brand": {
  "name": "En Dash", "accent": "#0f6e5c", "ground": "#eef3f8",
  "logo": { "src": "/graview/assets/<sha256>.svg", "alt": "En Dash Consulting" },
  "favicon": "/graview/assets/<sha256>.svg",
  "typography": { "display": "system-serif", "body": "system-sans" },
  "shape": { "radius": 6, "density": 0.9 },
  "accents": { "workshop": 168 }, "scheme": "dark",
  "views": { "motion": "fade" }, "splash": { "style": "editorial" }
}
```

- **One theme for every view** is `views`: `css`, which wins over a view's own rules (`*{margin:0}` beats every view's margins), held to the rules of the open kit (`brand-views-css`); `fonts` lent to views (`graview-view-drawing`); `motion: "fade"`, a view fading as the record it shows changes.

- **A mark** — the logo, one for each scheme, and the page icon, an emoji among them — is `graview-logo`: inline SVG or a path on the app's own host, drawn as given, and one that could act refused (`brand-mark`).
- **A face** is `system-serif`, `system-sans`, `system-mono`, a face every system has (Georgia, Menlo), or a web font on `DOCUMENT_FONTS`; one named by its address is refused (`brand-font`). The host decides where web fonts load from.
- **An accent** must read as given in light: `set-brand` refuses one that does not with the pair, its ratio and the shade that would pass — "#e6c200 text on #f6f4f0 is 1.5:1; 4.5:1 is needed — #836e00 would pass." Send the shade it names. It is judged on the ground it is drawn on: gold on a black ground is kept, and gold on paper is also answered with the dark page it reads on. A logo is not measured.
- **A ground** is the page background, so apps stop sharing one off-white: `"#eef3f8"`, or `{ "light": "#f4efe6", "dark": "#1a1612" }`; `null` goes back to Graview's. Cards, the edge and floating sheets are drawn from it; a light one alone gets a dark ground of its hue, and a dark one for light is drawn as a dark page. One where any pair `graview check` holds (faint ink on a card too) drops short is refused like an accent, with a shade that passes all of them — "Muted ink #586174 on the ground #9a9a94 is 2.1:1; 4.5:1 is needed — #dcdcda would pass." In TypeScript, `brandFromAccent({ accent, base: groundSchemes("#eef3f8") })`.

- **An opening screen** (`splash`) shows until a place has drawn: `style` `plain`, `editorial`, `ascii` or `shader` (a shipped name, `drift`, `ripple`, `veil` or `caustics`, light through water, never code; else `brand-splash-shader`), with an `image`, `title` and `kicker`, in the brand's `scheme` or its own (`light`, `dark`, `device`). A host inlines `splashHtml`.

### Styling by conversation

This skill is built to be DRIVEN IN NATURAL LANGUAGE — "warmer", "more editorial", "our green is #1B4332", "make people amber and money green" — because the whole look is one serializable declaration:

- **palette** → change `accent` (or supply explicit scheme tokens) and let `brandFromAccent` move lightness the minimum distance that clears AA;
- **lines** and **kind colors** → `kit` and `accents` (`examples/kit.md`);
- **feel** → `shape.radius` (square = formal) and `shape.density` (tight = dense) — one number each;
- **voice** → `typography.body/display/mono` with real fallback stacks (unset, each is the framework's: `SHAPE` and `TYPOGRAPHY` in `@graview/core`; a page outside the app dressed to match reads `shapeOf(brand)`, `typographyOf(brand)` and `isoShade(scheme)`, never copied numbers); a page's sizes are one scale the theme writes as `--graview-text-small`, `-body`, `-heading` and `-title` — "larger pages" sets those in the app's stylesheet, never a component's size;
- **per-kind layout** → register a view over the registry cell, the same authoring move as everything else (see graview-view-specs).

The loop for each request: edit ONLY the declaration file, run `pnpm check` (the framework measures contrast rather than trusting either of you), then `pnpm survey` and show the before/after screenshots from `docs/survey/` side by side. Never edit a component to achieve a look a token can carry — if a look genuinely needs one, that is a missing token to raise, not a fork to make.

### Worked example

- `apps/todo/src/domain/brand.ts` — "Things" from one accent, one mark and one typeface, with the refusal path left live

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

`theme-contrast-below-aa` names the exact token pair as colors, the scheme, its ratio and where it is drawn — "a field name", "text on a filled accent" — and the shade of that ink that would pass, because "your theme has a contrast problem" is not something anyone can act on. `theme-token-unreadable` reports a value the checker could not parse rather than passing it silently, which is the failure mode a contrast check exists to prevent.

**And look at it, in both schemes.** The checker measures contrast and nothing else. Run the app with `?theme=light` and `?theme=dark`, and run axe against both — the framework's harnesses do this and report zero violations, which is the bar a branded installation should also clear.

### What the check cannot see

- Whether it looks like the brand. Contrast is measurable; taste is not.
- Whether the typeface is loaded. A declared face with no `@font-face` and no web font silently falls back, and the fallback is usually fine — which is why nobody notices for months.
- Anything about a value it cannot parse. It says so; believe it.

### Dress the scene: kind colors and the kit

The brand (`graview-brand`) is the name, the mark, the typeface and the palette. Everything else the scene draws that is not a view — the color of each kind, the lines between records, their captions, the ground's grid, the tags and the marks — is declared beside it, on `brand.accents` and `brand.kit`, any part at a time, the rest as shipped. Like the rest of the brand it is a declaration rather than a fork.

#### Do this

1. **Color the kinds themselves.** Every surface that colors by kind — chips, districts, calendar spans, rosters — reads `brand.accents`, a hue in degrees per kind, before falling back to the stable hash:

```ts accents: { gardener: 28, plot: 42, planting: 122, rule: 210 }, ```

`graview check` refuses an accent naming a kind nobody declared (a typo would otherwise silently hash) and a value that is not a number. A document says the same, `"accents": { "workshop": 168 }`.

1. **Dress the lines: the kit.** Everything the scene draws that is not a view is declared on `brand.kit` — any part, the rest as shipped:

```ts kit: { connectors: { all: { route: "orthogonal" }, // curve | straight | orthogonal byEdge: { "tended-by": { color: "#1d3f8a", pattern: "dashed" }, "grows-in": { visible: false } }, }, captions: { visible: true }, grid: { visible: false }, lattice: { size: 46 }, tags: { visible: true }, emphasis: { dim: 0.34 }, marks: { flag: "⚠" }, }, ```

A route or a pattern is a named strategy, one case in one file (`@graview/react` `routes.ts`, `@graview/render` `connectors.ts`), so the next one is one more case. `graview check` holds an explicit line color to 3:1 against both grounds in both schemes (`kit-contrast-below-aa`); a kind kept quiet is still on the inspector.

1. **Know what the kit dresses.** It dresses the lines on the ground. From altitude one manner means one thing and the Key says which: a relation is a ribbon between two districts, as wide as its links; a chosen record's links are drawn in the accent and labeled in the kind's words. `visible: false` keeps a relation's ribbon off the map too.

1. **Change it live where it is embedded.** An embed's `handle.setBrand({ ...brand, kit })` re-dresses it without a remount (`graview-embed`).

#### Styling by conversation

Driven in natural language, as the brand is: "right-angled lines", "hide the grows-in lines", "make tended-by dashed and navy", "no grid", "make people amber and money green". Each is one key — `kit.connectors.all`, `kit.connectors.byEdge`, `kit.grid`, `accents` — so edit ONLY the declaration, run `pnpm check`, then `pnpm survey` and show the before and after from `docs/survey/` side by side.

#### What a capsule means

One rule across the faces: a capsule (a pill) is a choice the reader can make — a range, a setting, a seat, where the one chosen wears it — or a record's state badge. Nothing else is one. A record is a card (a chip has a card's corners), a field is its label and its value, the places are text tabs on the app bar with the current one underlined, a district's name is text on its plot, a drive-in says its showings by name, and the scene's "Down to …", zoom and the seat's suggestions are quiet. A badge whose context already says it is not drawn: no card wears its own board column's status, no row its group's heading. Names wrap before they are cut, and a badge or a progress label never truncates. Do not brand your way back to a row of capsules: a host styling the old markup finds `nav[data-testid= "places"]` holding `button.graview-place-tab` (no "More" select), and a kind's mark is its plot in miniature, not a dot.

#### Worked example

- `apps/seedbed/src/domain/brand.ts` — the garden's kinds colored by hue (chapter 8)
- `apps/rota/src/domain/brand.ts` — straight lines, and one relation dressed in its own color, width and arrow

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

`kit-contrast-below-aa` names the relation's line, the scheme, the ground it crosses and the ratio it reached; `kit-color-unreadable` a color it could not read, rather than passing it. An accent naming no kind is `brand-accent-unknown-kind`, one that is not a number `brand-accent-not-a-hue`. Then look at the scene in both schemes (`?theme=light`, `?theme=dark`): the lines you dressed are the ones that changed, and the ones you hid are gone from the ground and the map alike.

#### What the check cannot see

- Whether the colors mean anything. A hue per kind is legible only when kinds that are read together are told apart; that is a person's call.
- Whether a hidden relation was worth hiding. `visible: false` takes a line off the picture, not out of the graph; a reader who needed it finds it only on the inspector.
- A color it was not given. A line left as shipped is the framework's, and already measured.

*From `examples/kit.md`.*

---

Put an installation's own name, mark, typeface and palette on a Graview app without forking a package, and dress what its scene draws (kind colors, lines, captions, tags) on the brand's kit, and let graview check measure the contrast rather than trusting it.

The page: https://graview.dev/docs/skills/graview-brand.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
