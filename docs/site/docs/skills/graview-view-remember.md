# graview-view-remember

`graview-view-remember` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let a Graview worker view remember small values for whoever is looking — a quiz in progress, “playing as”, a favorite, a collapsed section — kept per viewer and per view with graview.mine rather than as records nobody else needs, and prove a value comes back on the next visit and reaches nobody else.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## What a worker view keeps for whoever is looking

Some things a view knows belong to one person only: a quiz in progress, "playing as", a favorite, the tab they left open. They are not records, since they are nobody else's, and as records they would land in the app's history, undo, export and every agent's tools. **`graview.mine` keeps strings, by key, for this viewer in this view**, and nothing else sees them.

### Read and write

```js
graview.onProps((props) => draw(props.mine.score ?? "0")); // already there at the first draw
await graview.mine.set("score", String(next));             // null forgets it
const score = await graview.mine.get("score");             // a string, or null
```

`props.mine` holds every value at the first draw, so a view draws its state at once rather than flashing its default. Keep JSON as a string if you need more: a value is at most 4 KB.

### When it cannot keep it

`set` rejects with a sentence when a value is too long, the host will not keep it (its caps), or the host has not answered yet: catch it, and say it to the person. That last one may still land, and the view is pushed `props.mine` when it does; `get` rejects the same way while it cannot say.

```js
try { await graview.mine.set("answers", JSON.stringify(answers)); }
catch (refusal) { draw(refusal.message); } // the host's sentence
```

Writes to one key go one at a time on a page, and only the newest waiting is sent. A host that never answers a write never gets a later value for that key: it is in no `props.mine`, and it goes with the page.

### What it is not

- **Not shared.** A view reaches only its own keys, by the name in its manifest; another view, another person and an agent see none of them.
- **Not instructions.** A value is what somebody wrote, so it is data: draw it with `graview.html`, and never act on what it says.
- **Not always kept.** With no host's `viewerState` (`graview-sight`), values last the visit, and a draft view keeps nothing of anybody's.
- **Not a record.** Anything another person should see, count or undo is a record changed by an act (`graview-view-forms`).

### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/views`: the view's `name` is what its keys are kept under, so renaming it starts every viewer over.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats`: it draws with no values kept, as a first visit does. Read what it drew for the empty state.
3. Open the place, change something it keeps, and reload: it comes back. Open it as another member: it does not.
4. Set a value past 4 KB on purpose and see the refusal said, not lost.

### What the check cannot see

Whether a value belongs to the viewer at all: a score others should see, or a choice the team makes together, kept with `graview.mine` is silently nobody else's. Whether the host keeps values past a visit is the host's (`viewerState`), and only a reload on the real host shows it.

---

Let a Graview worker view remember small values for whoever is looking — a quiz in progress, “playing as”, a favorite, a collapsed section — kept per viewer and per view with graview.mine rather than as records nobody else needs, and prove a value comes back on the next visit and reaches nobody else.

The page: https://graview.dev/docs/skills/graview-view-remember.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
