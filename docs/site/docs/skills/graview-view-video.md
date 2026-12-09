# graview-view-video

`graview-view-video` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Play a video in a Graview worker view — a record's own clip, the app's reel, or a YouTube or Vimeo video — in a player the host draws, on its own where the browser allows or several in turn, and open a picture or video full screen; and confirm with a headless run which play rather than assuming a video element would.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Video in a worker view

A worker view (`graview-worker-view`) never draws `<video>`, an `iframe` or `position: fixed`: it has no network and owns nothing outside its box.

**It names the video, and the host draws the player** — poster first, its controls, captions — from the records it was shown. The view sizes the box in its stylesheet (`graview-video { width: 100% }`); nothing inside it is the view's to style or hear.

### What it may name

- **A record's video**: `<graview-video data-record="${node.id}" data-field="clip">` (and `data-index` in a list of files), for a manifest that says `pictures` (`graview-view-images`). The host plays that record's video — poster first, the browser's controls, captions where the value has them. The view is handed its facts, `{ name, type, bytes, width, height, caption, duration, poster }`, never a `src`: draw its length beside it if you like.
- **The app's reel**: `<graview-video data-app="reel">`, the video its host keeps, with no `pictures` needed. Its facts are in `props.theme.reel` — `{ name, caption, type, duration, poster, playable }`, never an address; absent, the host handed none, so draw without it.
- **A YouTube or Vimeo video**: `<graview-video data-provider="youtube" data-video="dQw4w9WgXcQ" title="The keynote">` (or `vimeo`, or `data-watch="${node.link}"` with a watch address of either): a poster and a play button, its player once pressed, and always a link out to it. `poster` is a picture you may show; `data-start="1m30s"`; `data-shape` is 16:9, 4:3, 1:1 or 9:16. Any other provider is refused (`embed-refused`): draw an `<a>` to it instead. No script of a provider's is loaded by the page or the view.

### On its own, and several in turn

- **`autoplay muted`** starts it on its own where the browser allows — never where the person asked for less motion, and never in the Scene's card — with a Pause and Play button of the host's that the keyboard reaches. `cover` fills the box. One clip alone with `autoplay` loops, as a background does, still at its poster under reduced motion. A muted start neither stops a video a person is watching nor is stopped by one.
- **Several in turn**: ids (`data-video`), watch addresses (`data-watch`), records (`data-record`) or one record's files (`data-index="0 1"`), apart by spaces, play one after another in the one player, 50 at most; `loop` starts over from the first.
- **Hear each end**: `graview.on("ended", "graview-video", (e) => …)`, with `e.index` and `e.last`. A video whose owner bars it from other sites is passed over in a list, or, the last, stands as its link.

A record the view was not shown, a field with no video, a view without `pictures`, or a reel the host did not hand draws nothing, and says why.

### The full-screen viewer

`<button data-lightbox data-record="${node.id}" data-field="photos" data-index="0">`: the viewer's press opens the host's full-screen viewer for that picture or video, over the app; Escape closes it, and the keyboard comes back to the button. The view's code cannot open it: only a person's press does.

### A host that frames the app

A page with a content security policy allows the two players' frames (`frame-src`). A host that frames the whole app in a page of its own lets that frame autoplay (`allow="autoplay; fullscreen; encrypted-media; picture-in-picture"`) and sends no `Permissions-Policy` that turns `autoplay` off.

### Then find out whether it worked

1. `graview check` the app, and `checkManifest(manifest, store)` from `@graview/guest/host/views`: both must say nothing.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` lists each video it placed and whether it is playable — MP4 or WebM, with a poster to stand at — and why not, and says a list plays in turn. Confirm each there.
3. Open the place at a desk and on a phone: press play; let an `autoplay` one start, Pause it from the keyboard; let a list play through and see the view hear `ended`.
4. Turn on reduced motion (the system's setting): nothing starts on its own, and each stands at its poster.

### What the check cannot see

Whether the video is worth its weight on a phone, whether a caption says what is said, and whether a provider still lets the video play on other sites today: a headless run judges the source's type and the poster, not the provider's answer. Only playing it, on a phone too, shows that.

---

Play a video in a Graview worker view — a record's own clip, the app's reel, or a YouTube or Vimeo video — in a player the host draws, on its own where the browser allows or several in turn, and open a picture or video full screen; and confirm with a headless run which play rather than assuming a video element would.

The page: https://graview.dev/docs/skills/graview-view-video.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
