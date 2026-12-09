# graview-view-host

`graview-view-host` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Register a Graview app's worker views in its host's code — registerWorkerView, the home's own view and workerHome, code fetched only when a view is first drawn, and what a definition opens to a view (assets, image, font and link origins, video providers, its own faces, limits) — and prove each view starts on the host's real page rather than assuming it registered.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Registering worker views in a host

A worker view (`graview-worker-view`) is a script and a manifest. The host — the code that builds the app's page — registers it, and decides what the view may reach beyond the records it is shown. **Everything a view may load is the host's choice, said on its definition; nothing is open by default.**

### Registering one

```ts
import { registerWorkerView, workerHome } from "@graview/guest/host/views";
views: (schema, registry) => registerWorkerView(registry, { manifest, worker: { source } }),
pages.surface("home", workerHome({ manifest: front, worker: { source: frontSource } }));
```

A view with `attach: "home"` given to `registerWorkerView` is the home's own view: the routed home's body, the page the app opens on — full width under the bar on a desk too — and the app's declared home is drawn if it fails. `workerHome` puts one on a design's own home surface, with a `fallback` component drawn if it fails. `mountWorkerView` (`@graview/guest/host/worker`) mounts one into an element of a page of your own.

A host with many views hands each one's code as a function (`worker: () => fetch(url).then((r) => r.text()).then((source) => ({ source }))`): the manifest registers the place, and the code is fetched only when the view is first drawn. The app's shared script goes beside it as `shared` (`graview-view-shared-script`).

### What a definition opens

Each is off until the definition says it, and a headless run takes the same options, so `graview view check` judges what the page will do:

- **`asset`**: where an image the app holds (`/graview/assets/<sha256>.<ext>`) is loaded from, so a view may draw it by that path; **`file`**: where a record's file is fetched for the pictures a view is handed, for a host serving the app under a base (`graview-view-images`).
- **`images: { origins }`**: the `https:` origins its images may come from by address. **`fonts: { origins }`**: those the faces the app lends may come from, none taken from `images` (`graview-view-drawing`).
- **`links: { origins }`**: the `https:` origins its links may go to beyond what a record handed it (`graview-view-links`).
- **`embeds`**: the providers it may play a video from — YouTube and Vimeo unsaid, none for `{ providers: [] }` (`graview-view-video`).
- **`ownFaces: false`**: none of the view's own `data:` faces is drawn, each said as refused, while the faces the app lends still draw.
- **`limits`**: the host's own numbers (`graview-view-limits`).
- **`author`**: who made it, said under it ("Made by Claude for Nick").
- **`onFailure`** and **`onProblem`**: hear a view stop, and each thing it was refused, to say them where the host keeps its problems.

### The page's own policy

A view runs in a worker the page starts from a `blob:` address. A page with a Content-Security-Policy says `worker-src blob:`, and `frame-src` for the video providers it allows; without them the view never starts, and the note under its plain face names what the policy lacks.

### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` and `checkViewSource(source)` from `@graview/guest/host/views` for each view: all must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --seats`, handed the origins your definition opens, says what each view drew and what it would be refused.
3. Open the host's real page, with its real policy, as a member: each view's region carries no `data-worker-view-failed`. `start` there means it never ran; read the note for what the policy lacks.
4. Open a place whose view is fetched when drawn, and see the code asked for only then (the network panel).

### What the check cannot see

`graview check` judges the declaration, not the host. Whether an origin the host opened is one it trusts, and whether a fallback says enough when a view fails, are the host's to judge; only the real page, under its real policy and its real base, shows that the views start at all.

---

Register a Graview app's worker views in its host's code — registerWorkerView, the home's own view and workerHome, code fetched only when a view is first drawn, and what a definition opens to a view (assets, image, font and link origins, video providers, its own faces, limits) — and prove each view starts on the host's real page rather than assuming it registered.

The page: https://graview.dev/docs/skills/graview-view-host.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
