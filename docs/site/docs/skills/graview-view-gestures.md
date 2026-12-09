# graview-view-gestures

`graview-view-gestures` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let a Graview worker view hear a wheel, a drag and a pinch — a map that zooms at the pointer and pans, a timeline dragged along, a chart pinched closer — with gestures declared in the manifest and the page still scrolling everywhere else, and prove each gesture reaches the view rather than assuming it does.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Gestures in a worker view

A worker view (`graview-worker-view`: its manifest and its global; `graview-view-limits`: its limits) hears clicks, keys and fields by default. A wheel, a drag and a pinch are the page's — the page scrolls under them — until the view asks for them.

**Ask in the manifest, and listen only where you draw what moves.**

### Ask for them

```js
{ name: "map", title: "Architecture map", attach: "zone", cardinality: "many",
  reads: { edges: ["dependsOn"] }, gestures: true }
```

With `gestures: true`, `graview.on("wheel" | "drag" | "pinch", selector, fn)` hears them over what the selector matches, at most once a frame, with the deltas summed over that frame. A view that listens for one without the flag hears nothing, and the check says so.

### What each carries

Every one carries `x`, `y`, where the pointer is in CSS pixels from the top left of the element the selector matched, and that element's `width` and `height`, so a zoom can keep the point under the pointer still.

- **`wheel`**: `deltaX`, `deltaY`, how far it scrolled since the view last heard, in `deltaMode`'s units (0 pixels, 1 lines, 2 pages), and `ctrlKey`, `metaKey`, whether Control or Meta was held.
- **`drag`**: `phase` (`start`, `move`, `end`), `pointerId`, the `button` it went down with, `pressure` (0 to 1), and `dx`, `dy`, how far it moved since the view last heard of that pointer.
- **`pinch`**: `phase` (`start`, `change`, `end`), `scale`, the factor it grew by since the view last heard (above 1 apart, below 1 together), and `rotation` in degrees. A trackpad's pinch is a wheel with Control held: where the view listens for `pinch`, it is heard as one, Safari's too.

### Keep the page usable

The page scrolls everywhere else, so a person on a phone is never caught in the view. Say `touch-action: none` on what drags, and only on that, so a finger there moves the drawing and not the page. A click that ends a drag is still a click: count how far the drag went and ignore a click that follows a real one, as the example does. Give what the gesture does a keyboard way too — buttons that zoom in, out and back — since a wheel is no one's only way in.

### Worked example

`graview-worker-view`'s `examples/a-map-that-pans-and-zooms.js` is an architecture map: every zone a circle, every dependency a line, in one SVG that a wheel zooms around the pointer, a pinch zooms (a trackpad's, or Safari's) and a drag pans, by moving its `viewBox`. A click on a zone that was not the end of a drag opens it. It opens with its manifest.

### Then find out whether it worked

1. `graview check` the app the view names, and `checkManifest(manifest, store)` from `@graview/guest/host/views`: it must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>`: it says what the view drew, that it listens for a gesture its manifest does not ask for (the page would scroll under it), or that its manifest asks and it listens for none.
3. Open the place at a desk: wheel over the drawing and see it zoom at the pointer; drag and see it pan; wheel beside it and see the page scroll. Pinch on a trackpad, in Safari as well as Chromium.
4. On a phone, 390 pixels wide with touch: drag the drawing with one finger and pinch with two; then drag beside it and see the page scroll. Tap a record after a drag and see it open only when you did not drag.

### What the check cannot see

`graview check` judges the declaration, and a headless run hears no gesture: nothing is laid out and no pointer moves. Whether a zoom keeps the point under the pointer still, whether a drag feels like it holds the drawing, and whether a phone's page can still be scrolled past the view are only seen by doing them, on a phone and at a desk.

---

Let a Graview worker view hear a wheel, a drag and a pinch — a map that zooms at the pointer and pans, a timeline dragged along, a chart pinched closer — with gestures declared in the manifest and the page still scrolling everywhere else, and prove each gesture reaches the view rather than assuming it does.

The page: https://graview.dev/docs/skills/graview-view-gestures.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
