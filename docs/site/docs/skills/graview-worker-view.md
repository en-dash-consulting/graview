# graview-worker-view

`graview-worker-view` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Write a Graview worker view — one plain script, no imports and no build, that draws HTML, SVG and CSS for a kind or the home through the graview global — with a manifest the host enforces, its registration, limits, gestures, shared script and keyboard, and prove it runs rather than assuming it does.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A worker view

A worker view is for what the declared blocks cannot draw: a chart, a grid of cards, a front page with a figure and a ring. It is one plain script. The host runs it in a hardened worker with no network, no storage and no DOM of its own, and draws what it says into a shadow root inside a region the host owns. **What it may draw is broad; what it may reach is not.** Write it against one global, `graview`. There is nothing to import and nothing to build; the word `import` may not appear in it at all, even in a comment, and nor may `export`.

### The manifest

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

A manifest that names a kind, an edge or an act the app does not declare is refused before the view starts.

### The global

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

`props` holds `node`, the record a view of one is drawn for, and `nodes`, the records a view of many is drawn for and those it reads. A record is plain data: `id`, `kind`, `label`, and each field and computed value by name (`props.node.draft`), as the viewer sees it; no `fields` key. A view of one finds its record in `node`, never in `nodes`. A choice holds its option's id; draw the label `props.choices` gives by kind, field and option: `props.choices.actor.motive[node.motive]`. Who made a record: `node.$mine` is `true` on what the viewer made (the `own` sight's judgment), on every seat, and absent otherwise — split Mine from Everyone's with `nodes.filter((n) => n.$mine)`. `node.$by` is `{ name }` only to a seat that sees every record of the kind, where its Activity names the maker ("Sent by ${node.$by.name}"); a seat shown only its own is told no one else, so draw nothing where it is absent. Never an id or an email. Then `edges` (`{ kind, from, to }` among them), `label` (its title), `acts` (`{ name, title }`, those the viewer may run), `places` (`{ as, title }`), `theme` (`scheme`, `accent`, `ink`, `radius` …, the app's `name`, `logo` and `description`), and `locale` and `timeZone`: say a kept instant with `new Intl.DateTimeFormat(props.locale, { timeZone: props.timeZone, hour: "numeric", minute: "2-digit" })`, the clock the rest of the app says it on, never your own zone or today (`graview.today`, `graview-locale`). Cited: `graview.cite`. `render` keeps what it can, by element and by `data-key` or `id`, so give repeated rows a `data-key`: a field being typed in keeps its text across a push. An event is `{ type, target, element }` and carries `value`, `checked`, `key`, `pressed` for a bound press, and `element`, what the selector matched: read its `data-*`. Elements lack `closest`, `matches` and `dataset`. `props.unseen`: what the seat cannot see (`graview-sight`).

### Drawing

HTML, SVG and stylesheets, drawn with the app's `--graview-*` tokens so light and dark follow the app's toggle; nothing that loads or escapes. What the host keeps, the tokens and faces are `graview-view-drawing`; images, a video and files dropped on it are its `examples/` (`images.md`, `video.md`, `drop.md`). What the host leaves out it lists in `refused`.

### Links, buttons and writes

Go somewhere with `<a data-record="offer:7">`, `<a data-place="the-packages">` or a card with `data-record` (`graview-view-links`); do something with a `<button>`, never a `<div>` heard only by `graview.on("click")`, which no keyboard reaches (`examples/accessibility.md`). An act must be in the manifest. Where every member sees every record, `graview.act` applies it as given; anywhere else, an app that links another app's records included, **only a press applies an act**: a person's click on a `data-act`, or a field of theirs that saves. How those are written and heard is `graview-view-forms`.

### Limits

256 kB of source, 120 messages a second, 1 000 ms a push, 100 ms a second of drawing (fitted to a slow device). Past any, the view stops and its records' plain face is drawn, with why; past 25 000 nodes, what fits. Draw summaries, and divide a big view into parts that fail alone (`graview.part`): `examples/limits.md`. A long list of rows is `<ol data-window>`, which the host fills only near the screen (`graview-view-drawing`). Read a large kind a page of 200 at a time, as the seat sees it, with `graview.kind` and `graview.count`: `examples/paged-reads.md`.

### Shared code

What several views work out alike goes once in the app's shared script, `views/_shared.js`, run first in each view's worker: `examples/shared-script.md`.

### Worked examples

`examples/offers-list.js` is a list lens: rows linking to their records, and a note typed and pressed in. `examples/front-page.js` is a home: a headline, a figure, an SVG ring and cards linking to a place. `examples/a-record.js` is a view of one record: a deliverable's draft read off `props.node`, and "Edit draft" prefilled. `examples/a-map-that-pans-and-zooms.js` is an SVG map a wheel and a pinch zoom at the pointer, and a drag pans (`examples/gestures.md`). `examples/shared.js` is an app's shared script. Each opens with its manifest.

### Registering it

```ts
import { registerWorkerView } from "@graview/guest/host/views";
views: (schema, registry) => registerWorkerView(registry, { manifest, worker: { source } }),
```

A view with `attach: "home"` is the home's own view, the page the app opens on. The home, code fetched when first drawn, and what a definition opens to a view (origins, assets, faces, limits) are `examples/host.md`. A whole HTML page (a frame view) is put on an app with `graview view push`, never typed: `graview-embed/examples/frame-view.md`.

### Then find out whether it worked

1. `graview check` the app the view names. `checkManifest(manifest, store)` (`@graview/guest/host/manifest`) and `checkViewSource(source)` (`@graview/guest/host/views`) must both say nothing.
2. Run it headless, with no network, as each seat, over a seed: `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats` (`--roles <role>`, one; `--shared views/_shared.js`). It says what it drew, said as `graview describe` says a place, or why it will not do: `error` (what it threw), `nodes`, `flood`, `slow`, `act` (an act its manifest does not name), `manifest` or `source`. A view of one record runs over the first of its kind the seat sees, or `--record <id>`. It presses each control (`graview-view-forms`). In code, `runWorkerViewHeadless` and `runWorkerViewForEachSeat` from `@graview/guest/headless` do the same in an isolate you supply.
3. Open the place as that member, as a page and on the Map. Is anything shown that they should not see? Does the region carry no `data-worker-view-failed`? `start` there means it never ran: the note under the plain face names what the page's Content-Security-Policy lacks (`examples/host.md`).
4. Toggle to dark: does it restyle?
5. Follow each link, and tap each card on a phone, as `graview-view-links` says. A view that writes is pressed as `graview-view-forms` says; a revision is judged as `graview-view-drawing` says.

### What the check cannot see

`graview check` judges the declaration, not the script. It cannot see a view that throws on an empty graph, draws the wrong number, or takes too long on a big one. Only running it does: `graview view check` on an empty app, a full one, and a member with narrow sight. A headless run is one push, timers unfired, nothing laid out: an animation or a layout that breaks at 390 is the faces' to show. Nor can it see a view that misleads. The host keeps it from reaching or leaking anything, not from arranging what the person may see badly.

### A worker view anybody can use

A worker view (`graview-worker-view`) draws into a region the host owns, and the host does much of the keyboard's work for it: it gives a link the host made and a bound press the keyboard, Enter and Space, and a ring.

**Draw what a thing is — a link to go, a button to do — and the host does the rest; draw a `<div>` that only looks pressable, and nobody on a keyboard or a screen reader can use it.**

#### Links and buttons, by default

To go somewhere, `<a data-record="offer:7">`, `<a data-place="the-packages">` or a card with `data-record`, where the viewer may see (`graview-view-links`); to do something, a `<button>` (`data-act` to run an act, `graview-view-forms`). Style either freely: the host resets both to the words around them at no specificity, and your class wins. A `<div>` or `<span>` with only `graview.on("click")` is reached by no keyboard and named nothing: do not draw one. A list of records is a list of `<a data-record>`, never `graview.on("click", "[data-id]", … navigate)`.

#### A control of your own

A control you hear yourself keeps its role and state, and every `aria-*`: `<span role="checkbox" aria-checked="true" tabindex="0">`, `switch`, `aria-pressed`, `aria-expanded` with `aria-controls` naming an id you drew, tabs, `slider`. Given `role="button"`, `"checkbox"`, `"switch"` or `"tab"`, `aria-pressed` or `aria-expanded`, the host gives it the keyboard where it has none and hears Enter or Space on it as the key and then a `click`, with the page not scrolled. Say the state again each time you draw: a toggle that changes only a class says nothing to a screen reader. Hear Space and Enter on `keydown` for a slider or tabs' arrows.

#### What a view never says

A view never speaks as the app's chrome. `nav`, `header`, `footer`, `aside` and `search` are drawn as `div` and `output` as `span`, each keeping what it holds; they lose their landmark or status role, and a selector for them still matches. A `section` is named only by a heading it draws: `<section aria-labelledby="h">` with its own `<h2 id="h">`. `role` takes no landmark or notice's role (`navigation`, `status`, `alert`, …) but a named `region`.

#### The ring, and words for a screen reader

The keyboard shows the host's ring, in the app's accent. Restyle it with `--graview-focus-color` (a plain opaque color: a hex or a name), `--graview-focus-width` (2–8px) and `--graview-focus-offset`; never `outline: none`, which the host's rule outlasts anyway. `class="graview-sr"` is words for a screen reader alone: an icon button's name, a chart's figures. An `<img>` needs `alt` (`alt=""` for decoration). An `<svg>` with no role, `aria-label` or `<title>` is hidden from a screen reader; one that means something is `role="img"` with a name. A box that scrolls by itself takes `tabindex="0"`, `role="region"` and a name, or flows with the page.

#### Then find out whether it worked

1. `graview check` the app the view names, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: both must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role> --audit` holds what it drew to the keyboard and screen-reader rules, as the host draws it: a `<div>` heard only by `graview.on("click")`, a control or link with no name, a toggle with no state, a button inside a card that opens, an `<img>` with no alt, an SVG with a role and no name, a scrolling box the keyboard cannot reach. Each comes with its WCAG criterion and a one-line fix, and the check fails on what the view must fix. Contrast and the ring need a browser: add `--browser` (the project's Playwright and its Chromium) to measure them.
3. Open the place at a desk and Tab through the view: every link and button is reached, with a ring you can see in both schemes, and Tab leaves the view at its end. Enter on a card opens it; Space on a toggle turns it.
4. Turn on a screen reader (VoiceOver: Command-F5) and walk the view: each control says what it is, its name and its state.

#### What the check cannot see

The audit holds markup to rules; it cannot hear whether a name says what the control does ("Button" and "Click here" are names), whether the order Tab takes makes sense, or whether a chart's `graview-sr` words carry what the picture does. A keyboard trap needs keys pressed in a browser. Only using the view from the keyboard, and listening to it, does.

*From `examples/accessibility.md`.*

### Gestures in a worker view

A worker view (`graview-worker-view`: its manifest and its global; `examples/limits.md`: its limits) hears clicks, keys and fields by default. A wheel, a drag and a pinch are the page's — the page scrolls under them — until the view asks for them.

**Ask in the manifest, and listen only where you draw what moves.**

#### Ask for them

```js
{ name: "map", title: "Architecture map", attach: "zone", cardinality: "many",
  reads: { edges: ["dependsOn"] }, gestures: true }
```

With `gestures: true`, `graview.on("wheel" | "drag" | "pinch", selector, fn)` hears them over what the selector matches, at most once a frame, with the deltas summed over that frame. A view that listens for one without the flag hears nothing, and the check says so.

#### What each carries

Every one carries `x`, `y`, where the pointer is in CSS pixels from the top left of the element the selector matched, and that element's `width` and `height`, so a zoom can keep the point under the pointer still.

- **`wheel`**: `deltaX`, `deltaY`, how far it scrolled since the view last heard, in `deltaMode`'s units (0 pixels, 1 lines, 2 pages), and `ctrlKey`, `metaKey`, whether Control or Meta was held.
- **`drag`**: `phase` (`start`, `move`, `end`), `pointerId`, the `button` it went down with, `pressure` (0 to 1), and `dx`, `dy`, how far it moved since the view last heard of that pointer.
- **`pinch`**: `phase` (`start`, `change`, `end`), `scale`, the factor it grew by since the view last heard (above 1 apart, below 1 together), and `rotation` in degrees. A trackpad's pinch is a wheel with Control held: where the view listens for `pinch`, it is heard as one, Safari's too.

#### Keep the page usable

The page scrolls everywhere else, so a person on a phone is never caught in the view. Say `touch-action: none` on what drags, and only on that, so a finger there moves the drawing and not the page. A click that ends a drag is still a click: count how far the drag went and ignore a click that follows a real one, as the example does. Give what the gesture does a keyboard way too — buttons that zoom in, out and back — since a wheel is no one's only way in.

#### Worked example

`graview-worker-view`'s `examples/a-map-that-pans-and-zooms.js` is an architecture map: every zone a circle, every dependency a line, in one SVG that a wheel zooms around the pointer, a pinch zooms (a trackpad's, or Safari's) and a drag pans, by moving its `viewBox`. A click on a zone that was not the end of a drag opens it. It opens with its manifest.

#### Then find out whether it worked

1. `graview check` the app the view names, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: it must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>`: it says what the view drew, that it listens for a gesture its manifest does not ask for (the page would scroll under it), or that its manifest asks and it listens for none.
3. Open the place at a desk: wheel over the drawing and see it zoom at the pointer; drag and see it pan; wheel beside it and see the page scroll. Pinch on a trackpad, in Safari as well as Chromium.
4. On a phone, 390 pixels wide with touch: drag the drawing with one finger and pinch with two; then drag beside it and see the page scroll. Tap a record after a drag and see it open only when you did not drag.

#### What the check cannot see

`graview check` judges the declaration, and a headless run hears no gesture: nothing is laid out and no pointer moves. Whether a zoom keeps the point under the pointer still, whether a drag feels like it holds the drawing, and whether a phone's page can still be scrolled past the view are only seen by doing them, on a phone and at a desk.

*From `examples/gestures.md`.*

### Registering worker views in a host

A worker view (`graview-worker-view`) is a script and a manifest. The host — the code that builds the app's page — registers it, and decides what the view may reach beyond the records it is shown. **Everything a view may load is the host's choice, said on its definition; nothing is open by default.**

#### Registering one

```ts
import { registerWorkerView, workerHome } from "@graview/guest/host/views";
views: (schema, registry) => registerWorkerView(registry, { manifest, worker: { source } }),
pages.surface("home", workerHome({ manifest: front, worker: { source: frontSource } }));
```

A view with `attach: "home"` given to `registerWorkerView` is the home's own view: the routed home's body, the page the app opens on — full width under the bar on a desk too — and the app's declared home is drawn if it fails. `workerHome` puts one on a design's own home surface, with a `fallback` component drawn if it fails. `mountWorkerView` (`@graview/guest/host/worker`) mounts one into an element of a page of your own.

A host with many views hands each one's code as a function (`worker: () => fetch(url).then((r) => r.text()).then((source) => ({ source }))`): the manifest registers the place, and the code is fetched only when the view is first drawn. The app's shared script goes beside it as `shared` (`examples/shared-script.md`).

#### What a definition opens

Each is off until the definition says it, and a headless run takes the same options, so `graview view check` judges what the page will do:

- **`asset`**: where an image the app holds (`/graview/assets/<sha256>.<ext>`) is loaded from, so a view may draw it by that path; **`file`**: where a record's file is fetched for the pictures a view is handed, for a host serving the app under a base (`graview-view-drawing/examples/images.md`).
- **`images: { origins }`**: the `https:` origins its images may come from by address. **`fonts: { origins }`**: those the faces the app lends may come from, none taken from `images` (`graview-view-drawing`).
- **`links: { origins }`**: the `https:` origins its links may go to beyond what a record handed it (`graview-view-links`).
- **`embeds`**: the providers it may play a video from — YouTube and Vimeo unsaid, none for `{ providers: [] }` (`graview-view-drawing/examples/video.md`).
- **`ownFaces: false`**: none of the view's own `data:` faces is drawn, each said as refused, while the faces the app lends still draw.
- **`limits`**: the host's own numbers (`examples/limits.md`).
- **`author`**: who made it, said under it ("Made by Claude for Nick").
- **`onFailure`** and **`onProblem`**: hear a view stop, and each thing it was refused, to say them where the host keeps its problems.

#### The page's own policy

A view runs in a worker the page starts from a `blob:` address. A page with a Content-Security-Policy says `worker-src blob:`, and `frame-src` for the origin its frame views are served from and the video providers it allows, and nothing wider; without them the view never starts, and the note under its plain face names what the policy lacks.

#### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` (`@graview/guest/host/manifest`) and `checkViewSource(source)` (`@graview/guest/host/views`) for each view: all must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats`, handed the origins your definition opens, says what each view drew and what it would be refused.
3. Open the host's real page, with its real policy, as a member: each view's region carries no `data-worker-view-failed`. `start` there means it never ran; read the note for what the policy lacks.
4. Open a place whose view is fetched when drawn, and see the code asked for only then (the network panel).

#### What the check cannot see

`graview check` judges the declaration, not the host. Whether an origin the host opened is one it trusts, and whether a fallback says enough when a view fails, are the host's to judge; only the real page, under its real policy and its real base, shows that the views start at all.

*From `examples/host.md`.*

### A worker view within its limits

A worker view (`graview-worker-view`) runs on the person's device, in a worker the host watches. A view that takes too long or says too much is stopped, and its records' plain face is drawn in its place, with why.

**Draw what a person can take in — summaries, not every row — and divide the view so a failing part costs only that part.**

#### What the host holds a view to

- **256 kB of source** (the app's shared script has 256 kB of its own: `examples/shared-script.md`). Longer, and it never starts (`source`).
- **120 messages a second.** More, and it is stopped (`flood`).
- **1 000 ms a push**: from what it is shown to what it draws. Longer, and it is stopped as `slow`.
- **100 ms a second of the page's time drawing it.** More, and it is `slow`.
- **5 s silent.** The host's heartbeat is answered by the runtime, not your code; a worker that blocks its own event loop that long is stopped (`silent`). Timers go untimed, but a worker busy under the heartbeat spends the person's CPU and battery: never spin, never poll.

The two times are fitted to the device once the worker has started, up to fourfold on a slow one; the counts and the bytes never. A host may give its own numbers (`limits` on the view's definition).

A view has one push in its hands at a time: what changes while it draws one comes as one push once it has answered, as it stands then, so never count pushes to count changes. A view stopped as `slow` or `silent` soon after its page is shown again (a phone waking the app) is started once more before the plain face is drawn; once only.

Past **25 000 nodes** drawn at once, what fits stays drawn with a "too large" notice; the view is not stopped, but what is past it is not seen.

#### Parts that fail alone

```js
graview.render(graview.html`<main>
  ${graview.part("vendors", () => graview.html`<ul>${vendors.map(row)}</ul>`)}
  ${graview.part("totals", () => graview.html`<p>${total(vendors)}</p>`, { as: "p" })}
</main>`);
```

A part (a `<div data-part>`; `{ as: "li" }` for another element) that throws, or takes a quarter of the push, is a note instead, the rest drawn, and why is said in the console. A slow part rests three pushes, then runs again. Name each part apart; a loop's same-named rows are told apart by their order. Only the runtime marks a part failed: a `data-part` your markup writes is never taken for one.

#### Drawing less

- **Summaries first.** A count, a figure, the five that matter, and a link to the list narrowed (`graview-view-links`), rather than every record.
- **Read what is worked out.** A computed field is on the record already (`graview-view-specs`); summing it again in the view costs every push.
- **Give repeated rows a `data-key`**, so `render` keeps what it can and a push redraws only what changed.
- **Read `reads` narrowly.** A view is handed only the kinds and edges its manifest names; each one more is more to walk every push.

#### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: both must say nothing.
2. Run it over a full graph, not the seed: `graview view check view.js --app <app> --manifest manifest.json --seed <full.json> --seats`. It says what it drew, or why it will not do: `error`, `nodes`, `flood`, `slow`, `manifest` or `source`.
3. Run it again on an empty app: a view that throws on nothing to draw is the commonest failure.
4. Open the place on a phone, and with the CPU slowed (Chromium's performance panel, 4x): does it draw, and does the region carry no `data-worker-view-failed`? `slow` there is the same view on a desk's budget.

#### What the check cannot see

A headless run is one push with no layout, timed on the machine it runs on: it cannot see a view that is fast on a desk and stopped on a four-year-old phone, a push that grows with the graph past the seed, or a summary that leaves out what the person came for. Only opening it on a slow device, over the real graph, does.

*From `examples/limits.md`.*

### Reading a kind a page at a time

A worker view (`graview-worker-view`) is handed every record of the kinds its manifest reads in `props.nodes`. On a large app that is too many to walk on every push, and an app served through its storage port hands a page a window at a time: at most **200 records a page**. Read a kind in pages, and a view draws the same on both.

```js
let asked = 0;
graview.onProps(async () => {
  const mine = ++asked;
  const building = await graview.kind("feature", { where: { stage: "building" }, order: "-updatedAt", page: 50 });
  const shipped = await graview.count("feature", { where: { stage: "shipped" } });
  if (mine !== asked) return; // a later push asked again: draw what it read
  graview.render(graview.html`<main>
    <h2>Building (${building.total.count})</h2>
    <ol>${building.nodes.map((one) => graview.html`<li data-key=${one.id}><a data-record=${one.id}>${one.label}</a></li>`)}</ol>
    ${building.cut ? graview.html`<p>The first ${building.nodes.length} of ${building.total.count}.</p>` : ""}
    <p>${shipped.exact ? "" : "At least "}${shipped.count} shipped</p>
  </main>`);
});
```

- **`graview.kind(kind, { where, order, page, after })`** answers a page: `nodes`, the `edges` of `reads.edges` from or to them, `total` (how many the ask reaches; `exact: false` is "at least"), `cut` (more are left), `asOf`, and `more`, the cursor for the next page. Ask for it with the same kind, `where`, `order` and `page`, and `after: page.more`. No record is handed twice along one chain of cursors, and one that did not change is never skipped; `moved` says the app changed since the cursor was handed. `where` takes at most 200 values a key.
- **`graview.count(kind, { where })`** answers `{ count, exact, asOf }`.
- **`where`** narrows by a field's value (`{ stage: "building" }`), any of several (`{ stage: ["idea", "building"] }`), or a relation by the id of the record it links to (`{ release: "release:0-4" }`). Every key holds at once. **`order`** is a field's name, `-name` the other way, or a list of them; unsaid, the order the records were added in. **`page`** is at most 200, and 200 when unsaid.
- **Only what the seat sees.** Every page and every count is read as the person looking is served the app: a record their sight hides is never handed or counted, a field kept from them matches nothing, and a kind kept from them is answered as none, the same as a kind the app does not have.
- **Only what the manifest reads.** The kind must be the view's own or one in `reads.kinds`; anything else rejects with the sentence saying why, as does a field or relation the kind does not have, or a cursor handed for another ask or another person.
- **Only the fields it lists.** `reads: { kinds: ["offer"], fields: { offer: ["label", "stage"] } }` hands each offer with its id, its kind, its name and those two fields, here and in the props, its name worked out from the fields it lists alone (list what the kind's label reads to be handed the name its pages say): a computed value or who made it (`createdAt`, `updatedBy`) is a field to list too, and a computed value is handed only with the fields it is worked out from listed as well; where an act's sentence read a record it lists some fields of, the view is told the act's title. A `where` or an `order` on any other field is refused, as is a field the host would fill (`data-prefill`) or a file it would hand. A kind it lists nothing for is handed as before. The manifest's check names a kind it lists and is not handed, and a field the kind does not have.
- **Read again on each push.** A change to a kind the view reads pushes it again; read in `onProps`, and what it draws stays current.
- A headless run (`graview check`) answers from what the props hold, a page at a time, and refuses nothing.

A React view reads the same with `useKind`, `useCount` and `useRecord` from `@graview/react/windowed`: `useKind` answers `{ records, count, more, loading, next() }`.

*From `examples/paged-reads.md`.*

### The app's shared view script

Several worker views (`graview-worker-view`) of one app often work the same thing out: who is on today, which covers stand, what a day holds. Each with its own copy, the copies drift and the pages disagree with the records.

**Write it once, in the app's shared script, and let each view only draw.**

#### Where it lives and how it runs

`views/_shared.js`, beside the views. The host hands every view of the app the same script — `shared: { source }`, or a function answering it, beside `worker` on `registerWorkerView` and `mountWorkerView` — and each view runs it first, in its own worker, against the same `graview` global. A view calls what it declares, and may declare a name of its own over one.

It draws nothing itself, and is held to what a view's source is held to: nothing loaded, nothing exported, no `import` even in a comment, and `maxSharedBytes` (256 kB) of its own, while a view's 256 kB counts only its own script. A refusal or a throw as it first runs names "The app's shared view script"; one that returns before the view begins is said, not drawn as nothing. A new shared script draws every view that runs it anew.

#### Read what the app declares before working anything out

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

#### A host that serves the whole script

A host may hand the shared script as a function too, fetched when the first view is drawn (`examples/host.md`). One that serves the whole script itself joins the two with `viewScript(source, shared)` from `@graview/guest/host/views` (and `headlessScript(source, shared)` from `@graview/guest/headless` for a headless run).

#### In a template

A template says `sharedViewScript: true` and keeps the script beside its views as `views/<template id>/_shared.js`. `graview create --template` writes it to `views/_shared.js`, hands it to every worker view it registers, and runs it with each in `npm run check`; a template that says it shares a script it does not carry is refused.

#### Then find out whether it worked

1. `graview check` the app; `checkSharedViewSource(source)` from `@graview/guest/host/views` must say nothing of the script.
2. Run each view with it: `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats --shared views/_shared.js`. A script that does not parse, throws, or returns early is said as the shared script's, not the view's; a day it pins is said as its own. `runWorkerViewHeadless` and `runWorkerViewForEachSeat` take `shared` too.
3. Open two views that show the same thing — a week and today, say — as the same seat, and see them agree with each other and with the records.

#### What the check cannot see

`graview check` judges the declaration, and a headless run judges one view's push. Neither sees that a helper is right: who covers a shift when two covers overlap, a day across a time zone's change. Work one record out by hand and compare. Nor can it see a view that still carries its own copy of what the script says.

*From `examples/shared-script.md`.*

---

Write a Graview worker view — one plain script, no imports and no build, that draws HTML, SVG and CSS for a kind or the home through the graview global — with a manifest the host enforces, its registration, limits, gestures, shared script and keyboard, and prove it runs rather than assuming it does.

The page: https://graview.dev/docs/skills/graview-worker-view.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
