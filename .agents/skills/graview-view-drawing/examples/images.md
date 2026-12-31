# Images in a worker view

A worker view (`graview-worker-view`; what else it may draw is
`graview-view-drawing`) loads nothing of its own: it has no network. An
`<img>` is drawn only when its `src` is one of the addresses below, which
the host chose, so a view can never send what it reads anywhere. **Any
other address is refused, and said once in the view's console and to the
host, with the address.** SVG `image`, `feImage`, `srcset` and CSS `url()`
to an image are never drawn.

## The images a view may show

- **A `data:` image** the view holds: PNG, GIF, JPEG, WebP, AVIF, BMP or
  SVG, at most 512,000 characters as its URL.
- **The app's logo**: `<img src="${props.theme.logo}">`, which the host
  made from the brand's mark (`graview-logo`); absent when it has none.
- **An image the app holds**, by the content address it was stored at:
  `/graview/assets/<sha256>.<ext>` (what Graview Cloud's `add_image`
  answers) — or that path under the app's base, or by the page's own
  address for it, each the same image. It is drawn only where the host
  says where those live (`asset` on the view's definition, and on a
  headless run), and refused elsewhere.
- **An `https:` image on an origin the host lists** — `images: { origins:
  ["https://upload.wikimedia.org"] }` on the view's definition (and on a
  headless run), asked for with no referrer. The view never chooses an
  origin: an open list would let it send what it reads anywhere.
  Unlisted, a URL on a record is refused.
- **A picture on a record**, below.

## A picture on a record

Say `pictures: true` in the manifest; the kinds whose pictures it draws,
`["circuit"]`; or `{ width: 400 }`, the widest it draws one in CSS pixels,
with the fields it draws them from by kind (`{ circuit: "photo" }`). Each picture on a record it is handed is then

`{ name, type, bytes, width, height, aspect, cutout, focus, caption, src, thumb, left }`

in its field, never the host's path to it.

- **Size a tile by `aspect`.** Draw a `cutout` (transparent, or on a
  plain ground) whole (`object-fit: contain`), and crop the rest
  (`cover`) at `object-position: ${x*100}% ${y*100}%` of `focus`, where
  its subject is.
- **`src`** is the host's address for it, made from its bytes, fetched as
  the reader and made smaller to `width`; absent on the first push, with
  a push following when it is ready. **`left`** says why one never will:
  past one picture's budget or the view's, or what the host answered.
- **An SVG** has no `src`; **a document** keeps its `href`, plus `src`
  where its host made a `preview`. Show its name, type and size.
- **The pictures budget: 12,000,000 bytes per view, in sight.** They load
  as they near the screen; the chosen ones in sight count, each at
  `width` (and `thumb`). Past it, they wait, named by a problem (code
  pictures-over-budget). Stay under: `width`, `thumb`, kinds, `records:
  { subject: true }` (its record and what links to it) or `{ ids }`, and
  `most: 12` (`examples/pictures-budget.md`).
- **Two sizes.** `thumb: 240` (less than `width`) adds a smaller `thumb`
  where one is smaller: draw `thumb || src`. `{ width: 240, aspect: 1 }`
  crops the thumb to that shape around `focus`, and keeps a cutout whole.

```js
const photos = (job.photos || []).map((photo) => photo.src
  ? graview.html`<img data-key="${photo.name}" src="${photo.thumb || photo.src}" alt="${photo.caption || photo.name}">`
  : graview.html`<p data-key="${photo.name}">${photo.left || photo.name}</p>`);
```

Without `pictures`, a record's file comes as the record keeps it: its
`href` draws only where it is the app's own image (`/graview/assets/…`).
`<button data-lightbox>` opens one full screen (`examples/video.md`).

## Keep a picture as a file

Keep a picture in an `image` field, which holds the uploaded file (what
`add_image` stores), never its bytes as words: a `data:` URI in a text
field is cut at 20,000 characters, and in the view's source it counts
against its size. Files a person drops on the view are `examples/drop.md`.

## Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from
   `@graview/guest/host/manifest`: it says what is wrong with `pictures` (a
   kind the app lacks, or whose records the view is not handed).
2. `graview view check view.js --app <app> --manifest manifest.json --seed
   <seed.json> --roles <role>`: headless, a picture comes with a stand-in
   `src`, so its `<img>` is drawn and judged; one the page would leave out
   comes with `left`, said among the problems.
3. Open the place and read the view's `refused` (`WorkerView.refused`, or
   `graview.refused` in its console): every address the host left out,
   and why.
4. As each seat (`--seats`): are the pictures on records it may not see
   absent, not merely hidden? A kind in `props.unseen` gets a sentence, not
   a hole.

## What the check cannot see

Whether an image says what it shows (`alt`), whether a crop keeps the
subject's face, and whether a picture drawn full width on a phone is
worth its bytes. Look at 390 and on a desk, in both schemes.
