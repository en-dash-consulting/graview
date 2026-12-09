# graview-frame-view

`graview-frame-view` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Draw an HTML page somebody wrote inside a Graview app — a view of a kind or the home, in a frame sandboxed to scripts alone, painted from the app's theme, asking for acts and links it may take, kept by a manifest (guestView, registerFrameView, checkFrameView) — and prove it draws and its press applies as the viewer rather than assuming the frame works.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A view of your own, in a frame

Somebody's HTML page drawn inside the app as a view of a kind or as the home, in a frame sandboxed to scripts alone. Register it with `guestView` from `@graview/guest/host`:

```ts
views.register("package", { cardinality: "many", fidelity: "full" },
  guestView({ url, name: "prices", title: "The price sheet", reads: { kinds: ["offer"], edges: ["includes"] } }),
  { title: "The price sheet" });   // a place, by its title
views.home(guestView({ url: frontUrl, name: "front", reads: { kinds: ["package"] } }));
```

Or keep it by a manifest, as a script view's: `registerFrameView(views, { url, manifest })`, `attach` a kind or `"home"`, judged first by `checkFrameView` (`@graview/guest/host/views`). `bleed`, `heading: "own"` and `create: false` (no add forms) say its place as a script view's do (`graview-worker-view`); `guestView` takes them too. `present: true` opens a place as a deck: the client shows one of the frame's own `data-slide`s at a time, stepped by the host's keys or keys in the frame, and says which, so the count agrees.

The page needs no build. Inline `@graview/guest/client.js` (or serve it at a path of your own) and connect:

- `GraviewGuest.connect()` returns the guest. `guest.subscribe(fn)` is called with every push of `props`.
- `props.nodes` holds the records it is drawn over and those of the kinds it `reads`, each with `id`, `kind`, `label` and its fields; `props.edges` the links among them (`{ kind, from, to }`). Only what the viewer may see.
- `props.theme` is the app's look: `scheme`, colors, `fontDisplay`, `radius`, `name`, and `logo` (a `data:` image; serve with `img-src data:`). Paint from it; it is pushed again when the app's toggle or brand changes, whatever the system prefers.
- `guest.act(name, args)` asks for an act; it is applied as the viewer, `via: "view:<name>"`, and resolves `{ ok, intent }` or `{ ok: false, message }`, the policy's own sentence. `props.acts` lists what they may run.
- `guest.navigate(id)` goes to a record; `guest.navigate({ place: slug })` to one of `props.places`.
- `guest.size(px)` asks for a height; the frame takes it, up to `limits.maxHeight` (4,000px by default). `guest.autoSize()` asks for each height the document grows to.
- A frame the host keeps across pages (`guestView({ keeps: true })`) is told it is off the page and back: the client pauses its playing `<video>` and `<audio>`, and `guest.onAway(fn)` hears it for a sound of its own making.

`../graview-embed/examples/price-sheet.html` is a whole one: each package with its offers, painted from the theme, a press that notes something, links to the offers, and its own height. It runs under `default-src 'none'; script-src 'unsafe-inline'`, the policy Graview Cloud serves an uploaded view with.

A view written as one plain script in a worker instead, drawn by the host from what it returns, is `graview-worker-view`; the faces a frame view is lent are in `graview-view-drawing`.

### Worked examples

- `../graview-embed/examples/price-sheet.html` — the whole frame above
- `packages/guest/README.md` — every message the client and the host trade, the limits and the keeping of a frame

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
```

`graview check` judges the declaration the frame reads; it does not open the frame. Judge its manifest with `checkFrameView(manifest, store)` (`@graview/guest/host/views`): it returns each sentence the host would refuse it with — a kind or an edge the app lacks, a relation to another app (only a script view is handed those), a role the policy does not know, a `bleed`, `heading`, `flows`, `create` or `present` said on a view that is not a place — and nothing when it is whole. Then open the place: the frame draws under the app's theme in both schemes, a press applies as the viewer and is undone by undo, a seat without the act sees it refused with the policy's sentence, and a link lands on the record.

### What the check cannot see

- What the page does with what it is handed. It is somebody else's code: the host gives it only what the viewer may see and applies only acts the viewer may take, but whether it draws them truly is for a person to look at.
- The page's own policy. A host that serves the frame decides its Content-Security-Policy; `default-src 'none'; script-src 'unsafe-inline'` is the one the example runs under.
- A height it never asks for. A frame that does not call `size` or `autoSize` stays at the height it was given.

---

Draw an HTML page somebody wrote inside a Graview app — a view of a kind or the home, in a frame sandboxed to scripts alone, painted from the app's theme, asking for acts and links it may take, kept by a manifest (guestView, registerFrameView, checkFrameView) — and prove it draws and its press applies as the viewer rather than assuming the frame works.

The page: https://graview.dev/docs/skills/graview-frame-view.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
