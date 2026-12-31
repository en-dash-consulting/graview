---
name: graview-view-drawing
description: Draw in a Graview worker view — the HTML, SVG and CSS the host keeps of it, the app's tokens and brand, a lent web face, how tall and wide it draws, a long list drawn near the screen, the images a view may show (the app's logo, the app's own images, the pictures on records), a record's video, the app's reel or a YouTube or Vimeo video the host plays and its full-screen viewer, files a person drops on it — and find out what the host refused rather than assuming it drew.
---

# Drawing in a worker view

A worker view (`graview-worker-view`: its manifest, its global, its writes
and its limits) draws by saying markup; the host draws what the open kit
keeps of it into a shadow root it owns, and lists the rest. **What it may
draw is broad; what it may load is only what the host chose.** Images are
`examples/images.md` (12,000,000 bytes of pictures in sight:
`examples/pictures-budget.md`), a video `examples/video.md`, files a person drops
`examples/drop.md`, the keyboard and a screen reader
`graview-worker-view/examples/accessibility.md`.

## What it may draw

HTML's sectioning, headings, text, lists, tables, `details`/`summary`,
`button`, `input`, `select`, `textarea`, `label`, `fieldset`, `meter`,
`progress` and `img`. SVG's `svg`, `g`, shapes, `path`, `text`, gradients,
`clipPath`, `mask`, `marker`, `pattern`, `symbol`, `use href="#id"`, `filter`
and its `fe*`. Attributes: `id`, `class`, `style`, `title`, `role`, `aria-*`, `data-*`, and
each element's own. CSS for layout, grid, flex, columns and `break-inside`,
color, type, `mask-image`, scroll margins, transitions, `@keyframes`,
`animation-timeline`, `@media`, `@supports` and `@container`; reduced motion
holds motion still. Every property kept is in `CSS_PROPERTIES` (functions
`CSS_FUNCTIONS`, at-rules `CSS_AT_RULES`) on `@graview/core/css`. Each
`graview.style(css)` adds a sheet after the last (a shared design system's,
then the view's own), each judged alone; a sheet given again is not added
twice: say what changes per push in a class or `style`.

Never drawn: `script`, `iframe`, `object`, `embed`, `link`, `meta`, `base`,
`style`, `form`, `video` (place a `graview-video`: `examples/video.md`), `canvas`, SVG
`image`, `feImage`, `foreignObject` and SMIL; any `srcset` or `on*`
attribute; `href` but a link out (`graview-view-links`); `src` on anything
but `img`, and on `img` any address but those `examples/images.md`
names. In CSS: `url()`
except `url(#id)` on `fill`, `stroke`, `clip-path`, `marker` or `filter`;
`@import`; `@font-face` but a `data:` one (below); `@property`;
`image-set()`, `attr()` and other unlisted functions; `position: fixed`;
`:host`. `position: sticky` is kept — a header held in place sticks within
the view, whose region is painted contained — and `all` takes its keywords
(`all: unset` takes a button's chrome off). What the host leaves out it
lists in `refused` (below). `summary::marker` and
`::-webkit-details-marker` style a disclosure's triangle.

A view never speaks as the app's chrome: `nav`, `header`, `footer`,
`aside` and `search` are drawn as `div` and `output` as `span`, keeping
what they hold and their selector, and `role` takes no landmark. A control
of your own keeps its role, state and every `aria-*`
(`graview-worker-view/examples/accessibility.md`).

## The app's look

**Draw with the app's tokens**, so light and dark follow the app's own
toggle: `var(--graview-panel)`, `--graview-ground`, `--graview-ink`,
`--graview-ink-muted`, `--graview-edge`, `--graview-accent`,
`--graview-font-body`, `--graview-font-display` (headings),
`--graview-font-mono`, `--graview-radius`. Presentation attributes do not
take `var()`; put paints in the stylesheet. `props.theme` says the same
tokens as values, with `scheme`, `name` and `logo`, pushed again when the
brand or the toggle changes, and `description`: what the app is in a line,
the brand's own line under its name (shown on the home or not), else who
the app is for (`purpose.for`), absent where it has neither. A frame and a
worker view alike are handed `props.me`, who is looking: `{ id, name }`
with their record of the people kind, `{ name }` without one, absent for a
signed-out visitor. Greet them by `me.name`; never an account's id.

Shared rules go in `brand.views.css` (`graview-brand`), drawn before each
view's own. **The theme wins**: it is in a cascade layer after the view's
own sheets, so where both style one element its rule wins whatever the
view's specificity. A view's `!important` and a `style` attribute go past
it; a theme rule on an ancestor is only inherited.

**A web face** is the brand's to lend, never the view's to load:
`views.fonts: [{ family: "Merriweather" }]` names one the host serves, in
the `weight` and `style` given; `{ family: "Baloo 2", src:
"/graview/assets/<sha256>.woff2" }` a file of 2 MB at most (subset it), or
on an origin in `fonts.origins`, the only kind a frame view gets. Then
`font-family: "Baloo 2", var(--graview-font-body)`. Neither takes a system
or brand face's name; of two files under one name, the last lent draws. **The view's own face** is a `data:` font: `@font-face { font-family: "Shout"; src:
url(data:font/woff2;base64,…) }`, 50 KB a face, 200 KB a view, decoded;
never an address or `local()`. It draws in this view alone; under a lent
face's name, the app's draws. A host may draw none (`ownFaces: false`) and
says so: lend it instead. Refusals are said, with a code.

## How tall, how wide

A view is as tall as it draws, measured by the host: set no height. On
Pages it flows with the page; `flows: false` in the manifest keeps it a
frame. On the Scene it is a card held to its box, with a fade and More
where it is cut and Open to its page; `scene: { maxHeight }` holds the
card lower (80–4000px).

On Pages a view draws in the page's column, within its box (a negative
margin is clipped, not widened). Beside the city your root has
`data-graview-in-panel` and `var(--graview-gutter, 20px)` is 16px: space
by `@container`, never `vw`. `bleed: true`: on a phone (680px or less) it
takes the gutter back, keeping the safe areas, so a hero is the phone's
width; at a desk it is the column's. `bleed: "full"`: the window's width
at every width. A home (or a place with `heading: "own"`) starts flush
under the bar, below any trail; `create: false` leaves off a place's add
forms.

## A long list

A list of many rows — every release, every brief — marks the element
that holds them `data-window`: `<ol data-window>`, one child a row, each
with a `data-key`. The host keeps every row in the page, so its count and
order are the list's, but fills only those within a screen of the window;
every other row stands empty at the height it last drew, and fills again
as it comes near. Draw every row, with no paging of your own: nothing is
asked of the view, and it is told nothing. The row the keyboard is in and
two either side stay filled, so Tab goes row by row; Cmd/Ctrl-F and
printing fill every row. Under 60 rows it draws them as they are. A far
row is empty: hide nothing by `:empty`.

Past what one push holds (`limits.records`, as many as the app holds by
default), the view is handed the first of them and told so:
`props.total` is `{ count, exact }` (`exact: false`: at least `count`),
`props.cut` whether fewer were handed, `props.asOf` the seq. Say "the
first 500 of 2,340" from `nodes.length` and `total`, never as if that
were all. Where `props.more` is there, `await graview.more()` hands the
next page as the seat sees it (`nodes`, `edges`, `total`, `more`, and
`moved` where the app changed since); the next push hands every page
asked for, so draw from props.

## Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from
   `@graview/guest/host/manifest`: both must say nothing. A face the brand
   lends that cannot be loaded is `brand-views-font`.
2. `graview view check view.js --app <app> --manifest manifest.json --seed
   <seed.json> --roles <role>` says what it drew, and what the host would
   refuse of it.
3. Open the place and read the view's `refused` (`WorkerView.refused`, or
   `graview.refused` in its console): every element, attribute, rule and
   address the host left out, and why.
4. Toggle the app to dark; change the brand. Does the view follow, logo,
   faces and all?
5. Open it as a page and on the Map, beside the city, at 390 and on a desk:
   does it keep to its box, and does a `bleed` reach the edges it says?
6. Revising one? Hand both to `compareViewRevision`
   (`@graview/core/revisions`): it names what the new one stopped styling.

## What the check cannot see

`graview check` judges the declaration, and `refused` judges the markup;
neither sees whether the drawing reads. A token used for a meaning it does
not carry, a chart whose colors fail in dark, a face that does not suit
the words: only looking does, as a page and on the Map, at 390 and on a
desk, in both schemes.
