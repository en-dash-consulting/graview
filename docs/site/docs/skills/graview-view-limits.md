# graview-view-limits

`graview-view-limits` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Keep a Graview worker view within the host's limits on a big graph and a slow phone — what stops a view and what it falls back to, parts that fail alone (graview.part), summaries rather than every row — and prove it holds on a full app rather than assuming a view that drew on a seed will draw on the real thing.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A worker view within its limits

A worker view (`graview-worker-view`) runs on the person's device, in a worker the host watches. A view that takes too long or says too much is stopped, and its records' plain face is drawn in its place, with why.

**Draw what a person can take in — summaries, not every row — and divide the view so a failing part costs only that part.**

### What the host holds a view to

- **256 kB of source** (the app's shared script has 256 kB of its own: `graview-view-shared-script`). Longer, and it never starts (`source`).
- **120 messages a second.** More, and it is stopped (`flood`).
- **1 000 ms a push**: from what it is shown to what it draws. Longer, and it is stopped as `slow`.
- **100 ms a second of the page's time drawing it.** More, and it is `slow`.
- **5 s silent.** The host's heartbeat is answered by the runtime, not your code; a worker that blocks its own event loop that long is stopped (`silent`). Timers go untimed, but a worker busy under the heartbeat spends the person's CPU and battery: never spin, never poll.

The two times are fitted to the device once the worker has started, up to fourfold on a slow one; the counts and the bytes never. A host may give its own numbers (`limits` on the view's definition).

Past **25 000 nodes** drawn at once, what fits stays drawn with a "too large" notice; the view is not stopped, but what is past it is not seen.

### Parts that fail alone

```js
graview.render(graview.html`<main>
  ${graview.part("vendors", () => graview.html`<ul>${vendors.map(row)}</ul>`)}
  ${graview.part("totals", () => graview.html`<p>${total(vendors)}</p>`, { as: "p" })}
</main>`);
```

A part (a `<div data-part>`; `{ as: "li" }` for another element) that throws, or takes a quarter of the push, is a note instead, the rest drawn, and why is said in the console. A slow part rests three pushes, then runs again. Name each part apart; a loop's same-named rows are told apart by their order. Only the runtime marks a part failed: a `data-part` your markup writes is never taken for one.

### Drawing less

- **Summaries first.** A count, a figure, the five that matter, and a link to the list narrowed (`graview-view-links`), rather than every record.
- **Read what is worked out.** A computed field is on the record already (`graview-view-specs`); summing it again in the view costs every push.
- **Give repeated rows a `data-key`**, so `render` keeps what it can and a push redraws only what changed.
- **Read `reads` narrowly.** A view is handed only the kinds and edges its manifest names; each one more is more to walk every push.

### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/views`: both must say nothing.
2. Run it over a full graph, not the seed: `graview view check view.js --app <app> --manifest manifest.json --seed <full.json> --seats`. It says what it drew, or why it will not do: `error`, `nodes`, `flood`, `slow`, `manifest` or `source`.
3. Run it again on an empty app: a view that throws on nothing to draw is the commonest failure.
4. Open the place on a phone, and with the CPU slowed (Chromium's performance panel, 4x): does it draw, and does the region carry no `data-worker-view-failed`? `slow` there is the same view on a desk's budget.

### What the check cannot see

A headless run is one push with no layout, timed on the machine it runs on: it cannot see a view that is fast on a desk and stopped on a four-year-old phone, a push that grows with the graph past the seed, or a summary that leaves out what the person came for. Only opening it on a slow device, over the real graph, does.

---

Keep a Graview worker view within the host's limits on a big graph and a slow phone — what stops a view and what it falls back to, parts that fail alone (graview.part), summaries rather than every row — and prove it holds on a full app rather than assuming a view that drew on a seed will draw on the real thing.

The page: https://graview.dev/docs/skills/graview-view-limits.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
