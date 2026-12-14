# A view's pictures budget, and staying under it

The pictures one view is handed in one draw may come to **12,000,000
bytes** together (the guest's `picturesBytes`; a host may set another). It
is per view: another view on the same page, or the same view on another
record, has its own. An app's or workspace's pictures are otherwise held
only to its storage.

## As they come into sight

A worker view's pictures load as they come into sight. Every picture it
chose comes with a `src` at once (a token the host draws, which loads
nothing on its own), so lay the grid out from `aspect` or the record's
size. The page fetches a picture once the element drawn with it is within
a screen of sight, and lets it go once it is further away; until it
arrives, an `<img>` draws a blank as large as the picture will be. So the
budget counts the pictures **in sight**, a screen above and below: a long
roster scrolls through every one. Up to the budget's worth that left sight
is kept besides, so scrolling back draws them at once. Use `src` and `thumb` as they are handed;
a changed one is judged like any image the view makes.

A frame view is at another origin: it is handed every picture at once, and
the budget counts them all, as below.

## What counts

- Only the pictures the view **chose**: every picture on the records it is
  handed under `pictures: true`, else only the kinds and fields it names,
  the records it names (`records`), and no more than `most`. A picture it
  did not choose is never fetched and costs nothing.
- Each is reckoned **before it is fetched, as its record says it**: its
  `bytes`, made smaller by the square of how much narrower it is drawn
  than it is wide, at `width` (1,200 by default) times the screen's pixel
  ratio, up to two. Each size of a picture counts at most 1,500,000. A
  record that says no width is counted at its full bytes. A document's
  preview counts 250,000. Where the host serves a smaller copy at that
  width and says what it weighs (`HostFiles.picture`), the copy is what is
  fetched and counted: ten 4 MB phone photographs drawn at 600 pixels,
  served as 250 KB copies, count 2,500,000.
- A `thumb` is counted beside its `src`, the same way at the thumb's width,
  unless the picture is no wider than the thumb and the thumb is no crop
  (`{ width, aspect }` crops all but a cutout).
- They are counted in the order the view is handed its records: its own
  record first, then the rest. In a worker view, one in sight that does
  not fit in what is left of the budget waits, blank, until others leave
  sight. In a frame, it comes with `left` and no `src`, and is never
  fetched; a smaller one after it may still fit. A picture over 40,000,000
  bytes is never fetched at all, and counts nothing.

## What says so

On the page, each picture past the budget is said with the code
`pictures-over-budget`. `graview view check` (a headless run) says it once
for the view: a problem at `pictures` with code `pictures-over-budget`, key
`pictures-over-budget:<view>`, and `pictures` listing each one past it by
`record`, `field`, `name` and the `bytes` it was reckoned at. With
`--audit`, the audit carries the same finding as `audit.pictures`. The
check has no scroll: it reckons the pictures a desk screen (1,280 by 800)
and the one below it would hold, in order, each drawn as wide as the view
draws one (its `thumb`, where it asks for one). A long list is not over;
a grid whose first screen is, is. It reckons for two device pixels to a
CSS pixel, the most the page reckons for, so it names what a sharp screen
leaves waiting; a plainer screen may leave fewer.

## Staying under it

Ninety-six portraits, each 2,000,000 bytes and 4,000 pixels across,
handed all at once (a frame, or one screen that holds them all):

| Manifest `pictures` | Each counts | Handed |
|---|---|---|
| `true` (`width` 1,200, so 2,400 device pixels) | 720,000 | 16 of 96 |
| `{ width: 480 }` (960 device pixels) | 115,200 | all 96 |
| `{ width: 480, thumb: 160 }` | 115,200 + 12,800 | 93 of 96 |
| `{ thumb: 160, records: { subject: true } }` | the subject's and its linked records' | only those |

- **`width`**: the widest the view draws a picture, in CSS pixels. The
  largest saving: a grid of 200-pixel tiles that says nothing is counted
  as if each were 1,200 across.
- **`thumb`**: a second, smaller size for a chip or a grid. It is counted
  too, so ask for it only where the view draws both.
- **Kinds and fields**: `["hero"]`, or `{ hero: "portrait" }`, so a heavy
  kind the view never draws spends nothing.
- **`records`**: `{ subject: true }` for a view of one record and what is
  linked to it, or `{ ids: [...] }`.
- **`most`**: the most pictures it is handed, in order: `most: 12` for a
  "latest twelve" strip.
- Smaller files help where the record says its width: a portrait kept at
  480 pixels as a JPEG is counted at what it weighs.

## Drawing what was left out

A picture too heavy to fetch, past `most`, or (in a frame) past the
budget comes with `left` and no `src`. Draw `left` in its place, or the
record's name; never an empty frame:

```js
const photos = (job.photos || []).map((photo) => photo.src
  ? graview.html`<img data-key="${photo.name}" src="${photo.thumb || photo.src}" alt="${photo.caption || photo.name}">`
  : graview.html`<p data-key="${photo.name}">${photo.left || photo.name}</p>`);
```
