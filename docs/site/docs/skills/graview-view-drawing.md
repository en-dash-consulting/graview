# graview-view-drawing

`graview-view-drawing` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Draw in a Graview worker view — the HTML, SVG and CSS the host keeps of it, the app's tokens and brand, a lent web face, how tall and wide it draws, a long list drawn near the screen, the images a view may show (the app's logo, the app's own images, the pictures on records), a record's video, the app's reel or a YouTube or Vimeo video the host plays and its full-screen viewer, files a person drops on it — and find out what the host refused rather than assuming it drew.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Drawing in a worker view

A worker view (`graview-worker-view`: its manifest, its global, its writes and its limits) draws by saying markup; the host draws what the open kit keeps of it into a shadow root it owns, and lists the rest. **What it may draw is broad; what it may load is only what the host chose.** Images are `examples/images.md` (12,000,000 bytes of pictures in sight: `examples/pictures-budget.md`), a video `examples/video.md`, files a person drops `examples/drop.md`, the keyboard and a screen reader `graview-worker-view/examples/accessibility.md`.

### What it may draw

HTML's sectioning, headings, text, lists, tables, `details`/`summary`, `button`, `input`, `select`, `textarea`, `label`, `fieldset`, `meter`, `progress` and `img`. SVG's `svg`, `g`, shapes, `path`, `text`, gradients, `clipPath`, `mask`, `marker`, `pattern`, `symbol`, `use href="#id"`, `filter` and its `fe*`. Attributes: `id`, `class`, `style`, `title`, `role`, `aria-*`, `data-*`, and each element's own. CSS for layout, grid, flex, columns and `break-inside`, color, type, `mask-image`, scroll margins, transitions, `@keyframes`, `animation-timeline`, `@media`, `@supports` and `@container`; reduced motion holds motion still. Every property kept is in `CSS_PROPERTIES` (functions `CSS_FUNCTIONS`, at-rules `CSS_AT_RULES`) on `@graview/core/css`. Each `graview.style(css)` adds a sheet after the last (a shared design system's, then the view's own), each judged alone; a sheet given again is not added twice: say what changes per push in a class or `style`.

Never drawn: `script`, `iframe`, `object`, `embed`, `link`, `meta`, `base`, `style`, `form`, `video` (place a `graview-video`: `examples/video.md`), `canvas`, SVG `image`, `feImage`, `foreignObject` and SMIL; any `srcset` or `on*` attribute; `href` but a link out (`graview-view-links`); `src` on anything but `img`, and on `img` any address but those `examples/images.md` names. In CSS: `url()` except `url(#id)` on `fill`, `stroke`, `clip-path`, `marker` or `filter`; `@import`; `@font-face` but a `data:` one (below); `@property`; `image-set()`, `attr()` and other unlisted functions; `position: fixed`; `:host`. `position: sticky` is kept — a header held in place sticks within the view, whose region is painted contained — and `all` takes its keywords (`all: unset` takes a button's chrome off). What the host leaves out it lists in `refused` (below). `summary::marker` and `::-webkit-details-marker` style a disclosure's triangle.

A view never speaks as the app's chrome: `nav`, `header`, `footer`, `aside` and `search` are drawn as `div` and `output` as `span`, keeping what they hold and their selector, and `role` takes no landmark. A control of your own keeps its role, state and every `aria-*` (`graview-worker-view/examples/accessibility.md`).

### The app's look

**Draw with the app's tokens**, so light and dark follow the app's own toggle: `var(--graview-panel)`, `--graview-ground`, `--graview-ink`, `--graview-ink-muted`, `--graview-edge`, `--graview-accent`, `--graview-font-body`, `--graview-font-display` (headings), `--graview-font-mono`, `--graview-radius`. Presentation attributes do not take `var()`; put paints in the stylesheet. `props.theme` says the same tokens as values, with `scheme`, `name` and `logo`, pushed again when the brand or the toggle changes, and `description`: what the app is in a line, the brand's own line under its name (shown on the home or not), else who the app is for (`purpose.for`), absent where it has neither. A frame and a worker view alike are handed `props.me`, who is looking: `{ id, name }` with their record of the people kind, `{ name }` without one, absent for a signed-out visitor. Greet them by `me.name`; never an account's id.

Shared rules go in `brand.views.css` (`graview-brand`), drawn before each view's own. **The theme wins**: it is in a cascade layer after the view's own sheets, so where both style one element its rule wins whatever the view's specificity. A view's `!important` and a `style` attribute go past it; a theme rule on an ancestor is only inherited.

**A web face** is the brand's to lend, never the view's to load: `views.fonts: [{ family: "Merriweather" }]` names one the host serves, in the `weight` and `style` given; `{ family: "Baloo 2", src: "/graview/assets/<sha256>.woff2" }` a file of 2 MB at most (subset it), or on an origin in `fonts.origins`, the only kind a frame view gets. Then `font-family: "Baloo 2", var(--graview-font-body)`. Neither takes a system or brand face's name; of two files under one name, the last lent draws. **The view's own face** is a `data:` font: `@font-face { font-family: "Shout"; src: url(data:font/woff2;base64,…) }`, 50 KB a face, 200 KB a view, decoded; never an address or `local()`. It draws in this view alone; under a lent face's name, the app's draws. A host may draw none (`ownFaces: false`) and says so: lend it instead. Refusals are said, with a code.

### How tall, how wide

A view is as tall as it draws, measured by the host: set no height. On Pages it flows with the page; `flows: false` in the manifest keeps it a frame. On the Scene it is a card held to its box, with a fade and More where it is cut and Open to its page; `scene: { maxHeight }` holds the card lower (80–4000px).

On Pages a view draws in the page's column, within its box (a negative margin is clipped, not widened). Beside the city your root has `data-graview-in-panel` and `var(--graview-gutter, 20px)` is 16px: space by `@container`, never `vw`. `bleed: true`: on a phone (680px or less) it takes the gutter back, keeping the safe areas, so a hero is the phone's width; at a desk it is the column's. `bleed: "full"`: the window's width at every width. A home (or a place with `heading: "own"`) starts flush under the bar, below any trail; `create: false` leaves off a place's add forms.

### A long list

A list of many rows — every release, every brief — marks the element that holds them `data-window`: `<ol data-window>`, one child a row, each with a `data-key`. The host keeps every row in the page, so its count and order are the list's, but fills only those within a screen of the window; every other row stands empty at the height it last drew, and fills again as it comes near. Draw every row, with no paging of your own: nothing is asked of the view, and it is told nothing. The row the keyboard is in and two either side stay filled, so Tab goes row by row; Cmd/Ctrl-F and printing fill every row. Under 60 rows it draws them as they are. A far row is empty: hide nothing by `:empty`.

Past what one push holds (`limits.records`, as many as the app holds by default), the view is handed the first of them and told so: `props.total` is `{ count, exact }` (`exact: false`: at least `count`), `props.cut` whether fewer were handed, `props.asOf` the seq. Say "the first 500 of 2,340" from `nodes.length` and `total`, never as if that were all. Where `props.more` is there, `await graview.more()` hands the next page as the seat sees it (`nodes`, `edges`, `total`, `more`, and `moved` where the app changed since); the next push hands every page asked for, so draw from props.

### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: both must say nothing. A face the brand lends that cannot be loaded is `brand-views-font`.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` says what it drew, and what the host would refuse of it.
3. Open the place and read the view's `refused` (`WorkerView.refused`, or `graview.refused` in its console): every element, attribute, rule and address the host left out, and why.
4. Toggle the app to dark; change the brand. Does the view follow, logo, faces and all?
5. Open it as a page and on the Map, beside the city, at 390 and on a desk: does it keep to its box, and does a `bleed` reach the edges it says?
6. Revising one? Hand both to `compareViewRevision` (`@graview/core/revisions`): it names what the new one stopped styling.

### What the check cannot see

`graview check` judges the declaration, and `refused` judges the markup; neither sees whether the drawing reads. A token used for a meaning it does not carry, a chart whose colors fail in dark, a face that does not suit the words: only looking does, as a page and on the Map, at 390 and on a desk, in both schemes.

### Files a person drops on a worker view

A worker view (`graview-worker-view`) never reads a file's bytes and never uploads: it has no network. **The host owns the drop**: it draws the target while files are dragged over it, says what dropping does, holds each file to the field its type fits and to the host's files, and stores it. On a phone the same element is a tap that opens the picker.

#### Say where files go

Say which fields files become, in the manifest:

```js
accepts: [{ kind: "moment", field: "photo" }, { kind: "moment", field: "clip" }]
```

and mark the element they are dropped on:

```html
<section data-drop="moment" data-drop-connect="takenOn:${day.id}">…</section>
```

It is a target only where this seat may make that kind and the host takes files. `data-drop-field` narrows a target to one field.

#### What becomes of them

A view that does not hear `drop` gets a record of the kind per file, its file on its field, linked as `data-drop-connect` says, in one change one undo takes back. One that does hear it is told once, and decides:

```js
graview.on("drop", "[data-drop]", (event) => {
  const day = event.element.getAttribute("data-day");
  // event.files: [{ href, name, type, bytes, width, height, poster, duration, at, field }], never bytes
  // event.refused: a sentence for each file the host would not take
  graview.act("add-moment-to-day", event.files.map((file) => ({ id: day, [file.field]: file })));
});
```

`field` is the field of the `data-drop` kind each file is for, by its type (a picture to the image field, a video to the video field); `at` is when the file was made, as the upload read it. `graview.act(name, [args, …])` is several as one change. Hand an act a file only as you were handed it; any other `href` is refused. Say `event.refused` to the person: a file too large or of a type no field takes is not silently lost.

Keep a picture in an `image` field (what `add_image` stores), never its bytes as words: a `data:` URI in a text field is cut at 20,000 characters. How a view then draws the pictures is `examples/images.md`.

#### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: it refuses an `accepts` that names a kind or field the app lacks.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` says each drop target the host would not offer: a kind or a `data-drop-field` its `accepts` does not name, or a `data-drop-connect` that is not `<relation>:<record id>` or names a record this seat was not shown.
3. Open the place at a desk and drop a photo and a video on a target: see the records made and linked, then undo once and see them all gone. Drop a file no field takes and see it said.
4. On a phone, tap the target: the picker opens, and a picked photo lands as a dropped one does. Open it as a seat that may not make the kind: no target.

#### What the check cannot see

Whether a drop does what the person expects — a photo landing on the day they dropped it on, not today — and whether a large upload on a phone's connection is said while it goes. Only dropping real files, at a desk and on a phone, shows that.

*From `examples/drop.md`.*

### Images in a worker view

A worker view (`graview-worker-view`; what else it may draw is `graview-view-drawing`) loads nothing of its own: it has no network. An `<img>` is drawn only when its `src` is one of the addresses below, which the host chose, so a view can never send what it reads anywhere. **Any other address is refused, and said once in the view's console and to the host, with the address.** SVG `image`, `feImage`, `srcset` and CSS `url()` to an image are never drawn.

#### The images a view may show

- **A `data:` image** the view holds: PNG, GIF, JPEG, WebP, AVIF, BMP or SVG, at most 512,000 characters as its URL.
- **The app's logo**: `<img src="${props.theme.logo}">`, which the host made from the brand's mark (`graview-logo`); absent when it has none.
- **An image the app holds**, by the content address it was stored at: `/graview/assets/<sha256>.<ext>` (what Graview Cloud's `add_image` answers) — or that path under the app's base, or by the page's own address for it, each the same image. It is drawn only where the host says where those live (`asset` on the view's definition, and on a headless run), and refused elsewhere.
- **An `https:` image on an origin the host lists** — `images: { origins: ["https://upload.wikimedia.org"] }` on the view's definition (and on a headless run), asked for with no referrer. The view never chooses an origin: an open list would let it send what it reads anywhere. Unlisted, a URL on a record is refused.
- **A picture on a record**, below.

#### A picture on a record

Say `pictures: true` in the manifest; the kinds whose pictures it draws, `["circuit"]`; or `{ width: 400 }`, the widest it draws one in CSS pixels, with the fields it draws them from by kind (`{ circuit: "photo" }`). Each picture on a record it is handed is then

`{ name, type, bytes, width, height, aspect, cutout, focus, caption, src, thumb, left }`

in its field, never the host's path to it.

- **Size a tile by `aspect`.** Draw a `cutout` (transparent, or on a plain ground) whole (`object-fit: contain`), and crop the rest (`cover`) at `object-position: ${x*100}% ${y*100}%` of `focus`, where its subject is.
- **`src`** is the host's address for it, made from its bytes, fetched as the reader and made smaller to `width`; absent on the first push, with a push following when it is ready. **`left`** says why one never will: past one picture's budget or the view's, or what the host answered.
- **An SVG** has no `src`; **a document** keeps its `href`, plus `src` where its host made a `preview`. Show its name, type and size.
- **The pictures budget: 12,000,000 bytes per view, in sight.** They load as they near the screen; the chosen ones in sight count, each at `width` (and `thumb`). Past it, they wait, named by a problem (code pictures-over-budget). Stay under: `width`, `thumb`, kinds, `records: { subject: true }` (its record and what links to it) or `{ ids }`, and `most: 12` (`examples/pictures-budget.md`).
- **Two sizes.** `thumb: 240` (less than `width`) adds a smaller `thumb` where one is smaller: draw `thumb || src`. `{ width: 240, aspect: 1 }` crops the thumb to that shape around `focus`, and keeps a cutout whole.

```js
const photos = (job.photos || []).map((photo) => photo.src
  ? graview.html`<img data-key="${photo.name}" src="${photo.thumb || photo.src}" alt="${photo.caption || photo.name}">`
  : graview.html`<p data-key="${photo.name}">${photo.left || photo.name}</p>`);
```

Without `pictures`, a record's file comes as the record keeps it: its `href` draws only where it is the app's own image (`/graview/assets/…`). `<button data-lightbox>` opens one full screen (`examples/video.md`).

#### Keep a picture as a file

Keep a picture in an `image` field, which holds the uploaded file (what `add_image` stores), never its bytes as words: a `data:` URI in a text field is cut at 20,000 characters, and in the view's source it counts against its size. Files a person drops on the view are `examples/drop.md`.

#### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: it says what is wrong with `pictures` (a kind the app lacks, or whose records the view is not handed).
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>`: headless, a picture comes with a stand-in `src`, so its `<img>` is drawn and judged; one the page would leave out comes with `left`, said among the problems.
3. Open the place and read the view's `refused` (`WorkerView.refused`, or `graview.refused` in its console): every address the host left out, and why.
4. As each seat (`--seats`): are the pictures on records it may not see absent, not merely hidden? A kind in `props.unseen` gets a sentence, not a hole.

#### What the check cannot see

Whether an image says what it shows (`alt`), whether a crop keeps the subject's face, and whether a picture drawn full width on a phone is worth its bytes. Look at 390 and on a desk, in both schemes.

*From `examples/images.md`.*

### A view's pictures budget, and staying under it

The pictures one view is handed in one draw may come to **12,000,000 bytes** together (the guest's `picturesBytes`; a host may set another). It is per view: another view on the same page, or the same view on another record, has its own. An app's or workspace's pictures are otherwise held only to its storage.

#### As they come into sight

A worker view's pictures load as they come into sight. Every picture it chose comes with a `src` at once (a token the host draws, which loads nothing on its own), so lay the grid out from `aspect` or the record's size. The page fetches a picture once the element drawn with it is within a screen of sight, and lets it go once it is further away; until it arrives, an `<img>` draws a blank as large as the picture will be. So the budget counts the pictures **in sight**, a screen above and below: a long roster scrolls through every one. Up to the budget's worth that left sight is kept besides, so scrolling back draws them at once. Use `src` and `thumb` as they are handed; a changed one is judged like any image the view makes.

A frame view is at another origin: it is handed every picture at once, and the budget counts them all, as below.

#### What counts

- Only the pictures the view **chose**: every picture on the records it is handed under `pictures: true`, else only the kinds and fields it names, the records it names (`records`), and no more than `most`. A picture it did not choose is never fetched and costs nothing.
- Each is reckoned **before it is fetched, as its record says it**: its `bytes`, made smaller by the square of how much narrower it is drawn than it is wide, at `width` (1,200 by default) times the screen's pixel ratio, up to two. Each size of a picture counts at most 1,500,000. A record that says no width is counted at its full bytes. A document's preview counts 250,000. Where the host serves a smaller copy at that width and says what it weighs (`HostFiles.picture`), the copy is what is fetched and counted: ten 4 MB phone photographs drawn at 600 pixels, served as 250 KB copies, count 2,500,000.
- A `thumb` is counted beside its `src`, the same way at the thumb's width, unless the picture is no wider than the thumb and the thumb is no crop (`{ width, aspect }` crops all but a cutout).
- They are counted in the order the view is handed its records: its own record first, then the rest. In a worker view, one in sight that does not fit in what is left of the budget waits, blank, until others leave sight. In a frame, it comes with `left` and no `src`, and is never fetched; a smaller one after it may still fit. A picture over 40,000,000 bytes is never fetched at all, and counts nothing.

#### What says so

On the page, each picture past the budget is said with the code `pictures-over-budget`. `graview view check` (a headless run) says it once for the view: a problem at `pictures` with code `pictures-over-budget`, key `pictures-over-budget:<view>`, and `pictures` listing each one past it by `record`, `field`, `name` and the `bytes` it was reckoned at. With `--audit`, the audit carries the same finding as `audit.pictures`. The check has no scroll: it reckons the pictures a desk screen (1,280 by 800) and the one below it would hold, in order, each drawn as wide as the view draws one (its `thumb`, where it asks for one). A long list is not over; a grid whose first screen is, is. It reckons for two device pixels to a CSS pixel, the most the page reckons for, so it names what a sharp screen leaves waiting; a plainer screen may leave fewer.

#### Staying under it

Ninety-six portraits, each 2,000,000 bytes and 4,000 pixels across, handed all at once (a frame, or one screen that holds them all):

| Manifest `pictures` | Each counts | Handed |
| --- | --- | --- |
| `true` (`width` 1,200, so 2,400 device pixels) | 720,000 | 16 of 96 |
| `{ width: 480 }` (960 device pixels) | 115,200 | all 96 |
| `{ width: 480, thumb: 160 }` | 115,200 + 12,800 | 93 of 96 |
| `{ thumb: 160, records: { subject: true } }` | the subject's and its linked records' | only those |

- **`width`**: the widest the view draws a picture, in CSS pixels. The largest saving: a grid of 200-pixel tiles that says nothing is counted as if each were 1,200 across.
- **`thumb`**: a second, smaller size for a chip or a grid. It is counted too, so ask for it only where the view draws both.
- **Kinds and fields**: `["hero"]`, or `{ hero: "portrait" }`, so a heavy kind the view never draws spends nothing.
- **`records`**: `{ subject: true }` for a view of one record and what is linked to it, or `{ ids: [...] }`.
- **`most`**: the most pictures it is handed, in order: `most: 12` for a "latest twelve" strip.
- Smaller files help where the record says its width: a portrait kept at 480 pixels as a JPEG is counted at what it weighs.

#### Drawing what was left out

A picture too heavy to fetch, past `most`, or (in a frame) past the budget comes with `left` and no `src`. Draw `left` in its place, or the record's name; never an empty frame:

```js
const photos = (job.photos || []).map((photo) => photo.src
  ? graview.html`<img data-key="${photo.name}" src="${photo.thumb || photo.src}" alt="${photo.caption || photo.name}">`
  : graview.html`<p data-key="${photo.name}">${photo.left || photo.name}</p>`);
```

*From `examples/pictures-budget.md`.*

### Video in a worker view

A worker view (`graview-worker-view`) never draws `<video>`, an `iframe` or `position: fixed`: it has no network and owns nothing outside its box.

**It names the video, and the host draws the player** — poster first, its controls, captions — from the records it was shown. The view sizes the box in its stylesheet (`graview-video { width: 100% }`); nothing inside it is the view's to style or hear.

#### What it may name

- **A record's video**: `<graview-video data-record="${node.id}" data-field="clip">` (and `data-index` in a list of files), for a manifest that says `pictures` (`examples/images.md`). The host plays that record's video — poster first, the browser's controls, captions where the value has them. The view is handed its facts, `{ name, type, bytes, width, height, caption, duration, poster }`, never a `src`: draw its length beside it if you like.
- **The app's reel**: `<graview-video data-app="reel">`, the video its host keeps, with no `pictures` needed. Its facts are in `props.theme.reel` — `{ name, caption, type, duration, poster, playable }`, never an address; absent, the host handed none, so draw without it.
- **A YouTube or Vimeo video**: `<graview-video data-provider="youtube" data-video="dQw4w9WgXcQ" title="The keynote">` (or `vimeo`, or `data-watch="${node.link}"` with a watch address of either): a poster and a play button, its player once pressed, and always a link out to it. `poster` is a picture you may show; `data-start="1m30s"`; `data-shape` is 16:9, 4:3, 1:1 or 9:16. Any other provider is refused (`embed-refused`): draw an `<a>` to it instead. No script of a provider's is loaded by the page or the view.

#### On its own, and several in turn

- **`autoplay muted`** starts it on its own where the browser allows — never where the person asked for less motion, and never in the Scene's card — with a Pause and Play button of the host's that the keyboard reaches. `cover` fills the box. One clip alone with `autoplay` loops, as a background does, still at its poster under reduced motion. A muted start neither stops a video a person is watching nor is stopped by one.
- **Several in turn**: ids (`data-video`), watch addresses (`data-watch`), records (`data-record`) or one record's files (`data-index="0 1"`), apart by spaces, play one after another in the one player, 50 at most; `loop` starts over from the first.
- **Hear each end**: `graview.on("ended", "graview-video", (e) => …)`, with `e.index` and `e.last`. A video whose owner bars it from other sites is passed over in a list, or, the last, stands as its link.

A record the view was not shown, a field with no video, a view without `pictures`, or a reel the host did not hand draws nothing, and says why.

#### The full-screen viewer

`<button data-lightbox data-record="${node.id}" data-field="photos" data-index="0">`: the viewer's press opens the host's full-screen viewer for that picture or video, over the app; Escape closes it, and the keyboard comes back to the button. The view's code cannot open it: only a person's press does.

#### A host that frames the app

A page with a content security policy allows the two players' frames (`frame-src`). A host that frames the whole app in a page of its own lets that frame autoplay (`allow="autoplay; fullscreen; encrypted-media; picture-in-picture"`) and sends no `Permissions-Policy` that turns `autoplay` off.

#### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/manifest`: both must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` lists each video it placed and whether it is playable — MP4 or WebM, with a poster to stand at — and why not, and says a list plays in turn. Confirm each there.
3. Open the place at a desk and on a phone: press play; let an `autoplay` one start, Pause it from the keyboard; let a list play through and see the view hear `ended`.
4. Turn on reduced motion (the system's setting): nothing starts on its own, and each stands at its poster.

#### What the check cannot see

Whether the video is worth its weight on a phone, whether a caption says what is said, and whether a provider still lets the video play on other sites today: a headless run judges the source's type and the poster, not the provider's answer. Only playing it, on a phone too, shows that.

*From `examples/video.md`.*

---

Draw in a Graview worker view — the HTML, SVG and CSS the host keeps of it, the app's tokens and brand, a lent web face, how tall and wide it draws, a long list drawn near the screen, the images a view may show (the app's logo, the app's own images, the pictures on records), a record's video, the app's reel or a YouTube or Vimeo video the host plays and its full-screen viewer, files a person drops on it — and find out what the host refused rather than assuming it drew.

The page: https://graview.dev/docs/skills/graview-view-drawing.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
