---
name: graview-worker-view
description: Write a Graview worker view — one plain script, no imports and no build, that draws HTML, SVG and CSS for a kind or the home through the graview global — with a manifest the host enforces, its registration, limits, gestures, shared script and keyboard, and prove it runs rather than assuming it does.
---

# A worker view

A worker view is for what the declared blocks cannot draw: a chart, a grid
of cards, a front page with a figure and a ring. It is one plain script.
The host runs it in a hardened worker with no network, no storage and no
DOM of its own, and draws what it says into a shadow root inside a region
the host owns. **What it may draw is broad; what it may reach is not.**
Write it against one global, `graview`. There is nothing to import and
nothing to build; the word `import` may not appear in it at all, even in a
comment, and nor may `export`.

## The manifest

Every view comes with a manifest the host enforces:

```js
{ name: "packages", title: "The packages", attach: "package", cardinality: "many",
  reads: { kinds: ["offer"], edges: ["includes"] },
  acts: ["set-summary", { act: "set-standing", as: "recommend", constants: { standing: "recommended" } }] }
```

- `name` is lower-case letters, digits and hyphens. Acts are recorded `via: "view:<name>"`.
- `title` makes it a named place, with the slug `placeSlug(title)` (`"the-packages"`).
- `attach` is a kind, or `"home"` for the front page's body (cardinality `many`).
- `reads` lists the other kinds and the edges it is shown. Nothing else is handed to it. `fields: { offer: ["label", "stage"] }` hands an offer with only those (and its id and name): `examples/paged-reads.md`. A view of one reading an edge from its kind to its kind (rock `becomes` rock) is handed the records linked to it. An edge to a kind it is not handed brings nothing, and the check says so.
- `acts` lists the acts it may ask for, by name. An entry with `as` and `constants` is another name for the same act with arguments the view cannot change.
- A view of one record (`cardinality: "one"`) is drawn above the kind's page blocks and the record's own fields, which stay editable. `replaces: "page"` draws it alone, and the page blocks never (`graview-view-specs`). On a view of many, it is its kind's list page (`/<plural>`).
- `gestures: true` hears wheels, drags and pinches (`examples/gestures.md`). How tall and wide it draws — `flows`, `scene`, `bleed`, `heading`, `create` — is `graview-view-drawing`'s.
- `forms: ["rsvp"]` names the app's visitor forms it sends, each from a `<button data-form="rsvp">` (`graview-visitor-forms`).
- `pictures: true` hands each picture on a record at an address the host made from its bytes, never its path, and lets the view place a record's video (`graview-view-drawing`'s `examples/`).

A manifest that names a kind, an edge or an act the app does not declare is
refused before the view starts.

## The global

```js
graview.style(css)              // a stylesheet, after any before it
graview.onProps((props) => …)   // every push of what it is shown (and at once)
graview.props                   // the last push
graview.render(markup)          // draw: a string, graview.html`…`, or nodes
graview.html`<li>${x}</li>`     // markup; every value put in is escaped
graview.part("vendors", () => graview.html`…`)   // fails alone (Limits)
graview.on("click", ".card", (event) => …)   // also input, change, keydown, toggle, acted, drop
graview.act(name, args)         // ask for an act: resolves { ok, intent } or { ok: false, reason, message }
graview.navigate("offer:7")     // a record, else a place or a kind's list by slug
graview.navigate({ place: "features", where: { stage: "building" }, section: "Shipping soon" })
graview.here("members")         // its own place (a tab, an open record) in the address; props.here hands it back (graview-view-links)
```

`props` holds `node`, the record a view of one is drawn for, and `nodes`,
the records a view of many is drawn for and those it reads. A record is
plain data: `id`, `kind`, `label`, and each field and computed value by
name (`props.node.draft`), as the viewer sees it; no `fields` key. A
view of one finds its record in `node`, never in `nodes`. A choice holds
its option's id; draw the label `props.choices` gives by kind, field and
option: `props.choices.actor.motive[node.motive]`. Who made a record:
`node.$mine` is `true` on what the viewer made (the `own` sight's
judgment), on every seat, and absent otherwise — split Mine from
Everyone's with `nodes.filter((n) => n.$mine)`. `node.$by` is `{ name }`
only to a seat that sees every record of the kind, where its Activity
names the maker ("Sent by ${node.$by.name}"); a seat shown only its own
is told no one else,
so draw nothing where it is absent. Never an id or an email. Then `edges`
(`{ kind, from, to }` among them), `label` (its title), `acts` (`{ name,
title }`, those the viewer may run), `places` (`{ as, title }`), `theme`
(`scheme`, `accent`, `ink`, `radius` …, the app's `name`, `logo` and
`description`), and
`locale` and `timeZone`: say a kept instant with `new
Intl.DateTimeFormat(props.locale, { timeZone: props.timeZone, hour:
"numeric", minute: "2-digit" })`, the clock the rest of the app says it
on, never your own zone or today (`graview.today`, `graview-locale`).
Cited: `graview.cite`. `render` keeps what it
can, by element and by `data-key` or `id`, so give repeated rows a
`data-key`: a field being typed in keeps its text across a push. An event is
`{ type, target, element }` and carries `value`, `checked`, `key`, `pressed` for a bound press, and
`element`, what the selector matched: read its `data-*`. Elements lack
`closest`, `matches` and `dataset`. `props.unseen`: what the seat cannot see
(`graview-sight`).

## Drawing

HTML, SVG and stylesheets, drawn with the app's `--graview-*` tokens so
light and dark follow the app's toggle; nothing that loads or escapes.
What the host keeps, the tokens and faces are `graview-view-drawing`;
images, a video and files dropped on it are its `examples/` (`images.md`,
`video.md`, `drop.md`). What the host leaves out it lists in `refused`.

## Links, buttons and writes

Go somewhere with `<a data-record="offer:7">`, `<a data-place="the-packages">`
or a card with `data-record` (`graview-view-links`); do something with a
`<button>`, never a `<div>` heard only by `graview.on("click")`, which no
keyboard reaches (`examples/accessibility.md`). An act must be in the
manifest. Where every member sees every record, `graview.act` applies it
as given; anywhere else, an app that links another app's records
included, **only a press applies an act**: a person's click
on a `data-act`, or a field of theirs that saves. How those are written
and heard is `graview-view-forms`.

## Limits

256 kB of source, 120 messages a second, 1 000 ms a push, 100 ms a second
of drawing (fitted to a slow device). Past any, the view stops and its
records' plain face is drawn, with why; past 25 000 nodes, what fits.
Draw summaries, and divide a big view into parts that fail alone (`graview.part`):
`examples/limits.md`. A long list of rows is `<ol data-window>`, which the
host fills only near the screen (`graview-view-drawing`). Read a large
kind a page of 200 at a time, as the seat sees it, with `graview.kind`
and `graview.count`: `examples/paged-reads.md`.

## Shared code

What several views work out alike goes once in the app's shared script,
`views/_shared.js`, run first in each view's worker: `examples/shared-script.md`.

## Worked examples

`examples/offers-list.js` is a list lens: rows linking to their records,
and a note typed and pressed in. `examples/front-page.js` is a home: a
headline, a figure, an SVG ring and cards linking to a place.
`examples/a-record.js` is a view of one record: a deliverable's draft read
off `props.node`, and "Edit draft" prefilled.
`examples/a-map-that-pans-and-zooms.js` is an SVG map a wheel and a pinch
zoom at the pointer, and a drag pans (`examples/gestures.md`).
`examples/shared.js` is an app's shared script. Each opens with its
manifest.

## Registering it

```ts
import { registerWorkerView } from "@graview/guest/host/views";
views: (schema, registry) => registerWorkerView(registry, { manifest, worker: { source } }),
```

A view with `attach: "home"` is the home's own view, the page the app
opens on. The home, code fetched when first drawn, and what a definition
opens to a view (origins, assets, faces, limits) are `examples/host.md`.
A whole HTML page (a frame view) is put on an app with `graview view push`,
never typed: `graview-embed/examples/frame-view.md`.

## Then find out whether it worked

1. `graview check` the app the view names. `checkManifest(manifest, store)`
   (`@graview/guest/host/manifest`) and `checkViewSource(source)`
   (`@graview/guest/host/views`) must both say nothing.
2. Run it headless, with no network, as each seat, over a seed:
   `graview view check view.js --app <app> --manifest manifest.json --seed
   <seed.json> --seats` (`--roles <role>`, one; `--shared views/_shared.js`).
   It says what it drew, said as `graview describe` says a place, or why
   it will not do: `error` (what it threw), `nodes`, `flood`,
   `slow`, `act` (an act its manifest does not name), `manifest` or
   `source`. A view of one record runs over the first of its kind the seat
   sees, or `--record <id>`. It presses each control
   (`graview-view-forms`). In code, `runWorkerViewHeadless` and
   `runWorkerViewForEachSeat` from `@graview/guest/headless` do the same
   in an isolate you supply.
3. Open the place as that member, as a page and on the Map. Is anything shown that
   they should not see? Does the region carry no `data-worker-view-failed`?
   `start` there means it never ran: the note under the plain face names
   what the page's Content-Security-Policy lacks (`examples/host.md`).
4. Toggle to dark: does it restyle?
5. Follow each link, and tap each card on a phone, as `graview-view-links`
   says. A view that writes is pressed as `graview-view-forms` says; a
   revision is judged as `graview-view-drawing` says.

## What the check cannot see

`graview check` judges the declaration, not the script. It cannot see a
view that throws on an empty graph, draws the wrong number, or takes too
long on a big one. Only running it does: `graview view check` on an empty
app, a full one, and a member with narrow sight. A headless run is one
push, timers unfired, nothing laid out: an animation or a layout that
breaks at 390 is the faces' to show. Nor can it
see a view that misleads. The host keeps it from reaching or leaking
anything, not from arranging what the person may see badly.
