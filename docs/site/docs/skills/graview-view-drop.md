# graview-view-drop

`graview-view-drop` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let a person drop photos, videos or files onto a Graview worker view — a day of a calendar, a job's card — and have each become a record or land on one, with the host owning the drop, the picker on a phone and the upload; and prove a drop makes what it says rather than assuming the files arrived.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Files a person drops on a worker view

A worker view (`graview-worker-view`) never reads a file's bytes and never uploads: it has no network. **The host owns the drop**: it draws the target while files are dragged over it, says what dropping does, holds each file to the field its type fits and to the host's files, and stores it. On a phone the same element is a tap that opens the picker.

### Say where files go

Say which fields files become, in the manifest:

```js
accepts: [{ kind: "moment", field: "photo" }, { kind: "moment", field: "clip" }]
```

and mark the element they are dropped on:

```html
<section data-drop="moment" data-drop-connect="takenOn:${day.id}">…</section>
```

It is a target only where this seat may make that kind and the host takes files. `data-drop-field` narrows a target to one field.

### What becomes of them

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

Keep a picture in an `image` field (what `add_image` stores), never its bytes as words: a `data:` URI in a text field is cut at 20,000 characters. How a view then draws the pictures is `graview-view-images`.

### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/views`: it refuses an `accepts` that names a kind or field the app lacks.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` says each drop target the host would not offer: a kind or a `data-drop-field` its `accepts` does not name, or a `data-drop-connect` that is not `<relation>:<record id>` or names a record this seat was not shown.
3. Open the place at a desk and drop a photo and a video on a target: see the records made and linked, then undo once and see them all gone. Drop a file no field takes and see it said.
4. On a phone, tap the target: the picker opens, and a picked photo lands as a dropped one does. Open it as a seat that may not make the kind: no target.

### What the check cannot see

Whether a drop does what the person expects — a photo landing on the day they dropped it on, not today — and whether a large upload on a phone's connection is said while it goes. Only dropping real files, at a desk and on a phone, shows that.

---

Let a person drop photos, videos or files onto a Graview worker view — a day of a calendar, a job's card — and have each become a record or land on one, with the host owning the drop, the picker on a phone and the upload; and prove a drop makes what it says rather than assuming the files arrived.

The page: https://graview.dev/docs/skills/graview-view-drop.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
