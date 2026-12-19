# A view of your own, in a frame

Somebody's HTML page drawn inside the app as a view of a kind or as the
home, in a frame sandboxed to scripts alone. Register
it with `guestView` from `@graview/guest/host`:

```ts
views.register("package", { cardinality: "many", fidelity: "full" },
  guestView({ url, name: "prices", title: "The price sheet", reads: { kinds: ["offer"], edges: ["includes"] } }),
  { title: "The price sheet" });   // a place, by its title
views.home(guestView({ url: frontUrl, name: "front", reads: { kinds: ["package"] } }));
```

Or keep it by a manifest, as a script view's: `registerFrameView(views, { url,
manifest })`, `attach` a kind or `"home"`, judged first by `checkFrameView`
(`@graview/guest/host/views`). `bleed`, `heading: "own"` and `create: false`
(no add forms) say its place as a script view's do (`graview-worker-view`);
`guestView` takes them too. `present: true` opens a place as a deck: the
client shows one of the frame's own `data-slide`s at a time, stepped by the
host's keys or keys in the frame, and says which, so the count agrees. The
guest reads `props.deck` and opens it with `guest.present(n)`.

`FRAME_VIEW_OPTIONS`, beside `checkFrameView`, lists every option a manifest
takes, with what each does and its values.

**Put a finished page on an app with `graview view push`.** Never paste its
HTML into a tool call: the command sends the file.

```sh
graview view push page.html --app <address> --manifest manifest.json --declaration <app>
```

`{ "name": "front", "attach": "home", "cardinality": "many", "bleed": "full" }`
is the home, edge to edge. It is checked first and nothing is sent when that
fails (leave `--declaration` out when you have no copy of the app: its host
then judges the kinds and roles, and keeps nothing it refuses). The same
`name` replaces the view. `--check` keeps nothing. The token is
`GRAVIEW_TOKEN`'s, or piped in with `--token-stdin`, never a flag. To try
it here, push to the address `graview preview` printed and load its page
again.

The page needs no build. Inline `@graview/guest/client.js` (or serve it at
a path of your own) and connect:

- `GraviewGuest.connect()` returns the guest. `guest.subscribe(fn)` is
  called with every push of `props`.
- `props.nodes` holds the records it is drawn over and those of the kinds
  it `reads`, each with `id`, `kind`, `label` and its fields; `props.edges`
  the links among them (`{ kind, from, to }`). Only what the viewer may see.
- A relation to another app's kind in `reads.edges` hands each record it
  links as the viewer reads it there: `guest.linked(node, "person")` is
  the list, each its `label` and `fields`, or `{ denied: true }` (say
  "no access") or `{ unread: true }`, pushed again once read
  (`graview-linked-records`).
- `props.theme` is the app's look: `scheme`, colors, `fontDisplay`,
  `radius`, `name`, and `logo` (a `data:` image; serve with `img-src
  data:`). Paint from it; it is pushed again when the app's toggle or brand
  changes, whatever the system prefers.
- `guest.act(name, args)` asks for an act; it is applied as the viewer,
  `via: "view:<name>"`, and resolves `{ ok, intent }` or `{ ok: false,
  message }`, the policy's own sentence. `props.acts` lists what they may run.
  Where not everybody sees every record, or a kind links another app's, the
  person first confirms it in the host's own dialog, which shows the act and
  every value: ask from a button they press, once, with what they chose, and
  read the answer (`reason: "declined"` is their no).
- `guest.navigate(id)` goes to a record; `guest.navigate({ place: slug })`
  to one of `props.places`.
- `guest.size(px)` asks for a height; the frame takes it, up to
  `limits.maxHeight` (4,000px by default). `guest.autoSize()` asks for
  each height the document grows to.
- A frame the host keeps across pages (`guestView({ keeps: true })`) is
  told it is off the page and back: the client pauses its playing
  `<video>` and `<audio>`, and `guest.onAway(fn)` hears it for a sound of
  its own making.

`examples/price-sheet.html` is a whole one: each package with its offers,
painted from the theme, a press that notes something, links to the offers,
and its own height. It runs under `default-src 'none'; script-src
'unsafe-inline'`, the policy Graview Cloud serves an uploaded view with.

The page that draws it says where a frame on it may load from: serve it
with `Content-Security-Policy: frame-src <the origin your views are on>`
(and the video players' it allows), and keep it that narrow.

A view written as one plain script in a worker instead, drawn by the host
from what it returns, is `graview-worker-view`; the faces a frame view is
lent are in `graview-view-drawing`.

## Worked examples

- `examples/price-sheet.html` — the whole frame above
- `packages/guest/README.md` — every message the client and the host
  trade, the limits and the keeping of a frame

## Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
```

`graview check` judges the declaration the frame reads; it does not open
the frame. Judge its manifest with `checkFrameView(manifest, store)`
(`@graview/guest/host/views`): it returns each sentence the host would
refuse it with — a kind or an edge the app lacks, a role the policy does not
know, a `bleed`, `heading`, `flows`, `create` or `present` said on a view
that is not a place — and nothing when it is whole. Then
open the place: the frame draws under the app's theme in both schemes,
a press applies as the viewer and is undone by undo, a seat without the
act sees it refused with the policy's sentence, and a link lands on the
record.

## What the check cannot see

- What the page does with what it is handed. It is somebody else's code:
  the host gives it only what the viewer may see and applies only acts
  the viewer may take, but whether it draws them truly is for a person to
  look at.
- The page's own policy. A host that serves the frame decides its
  Content-Security-Policy; `default-src 'none'; script-src
  'unsafe-inline'` is the one the example runs under.
- A height it never asks for. A frame that does not call `size` or
  `autoSize` stays at the height it was given.
