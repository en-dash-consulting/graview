# graview-embed

`graview-embed` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Put a Graview app on somebody else's page — a picture in an article, a chapter in the docs, a live demo in a landing page — with its own theme scoped to one element, and nothing on the host touched; and the other way round, somebody's HTML page drawn inside the app in a sandboxed frame.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## The embed: an app on somebody else's page

`@graview/embed` mounts an app into any element on any page. It brings its own theme scoped to that element, the brand's fonts, and one app bar — no `Shell`, no router, nothing of the host's styled or listened to. The same declaration, store and acts as the app; only the frame is the host's.

```ts
import { mount } from "@graview/embed";

const handle = mount(el, {
  app, store,                     // or `seed`, and one is made
  views,                          // the app's own registry, in its own schema
  stop: "#focus=agg:plot",        // where it opens: the plots' list (or `path: "/plots"`)
  scheme: "auto",                 // the host's data-theme, else the system's
  label: "Chapter 13",            // names every landmark inside
});
handle.setPath("/plots/plot-2"); handle.unmount();
```

`graview create` writes this as `src/embed.tsx` and an `embed.html` host, so the project's `pnpm typecheck` covers the embed from day one.

### The moves

1. **Say where it opens with the path or the stop, not with code.** An embed draws the one face: each page over the app's own city, the control at the box's bottom left moving it Page · Nearby · Map. `path` is the page it opens at; with none, `stop` — the fragment the app writes — names it: `#overview=1` the Map, `#focus=plot-2` that record's page, `#focus=agg:plot` the plots' list, `#view=the-week` that place. Else the home. A link copied from the app is an embed's starting point.
2. **It is held to its box.** In somebody else's page the bar stands at the box's top, Page, Nearby and Map are the box's rect, the page scrolls inside it, nothing is drawn over the host, and the level keys work only while the keyboard is in it. Give the element a height (or `height`). Only `routing: "address"`, a host whose page IS the app, stands it against the window (`graview-host-page`); `routing: "hash"` does the same for a page that is one file (opened from disk, an export), its path after the `#`: links are `#/…`, and Back, Forward and a reload land where the reader was. One app bar: the name, the place you are on opening the rest, Find, one inbox, the people, the standing, the one menu at its right end; `bar: false` drops it, `bar: { name: false }` (and `heading: false`) under a product's own bar. `face: "picture"` is ONE lens alone (`stop: "#view=the-week"`), no bar. `sceneUnderPages: false` draws the routed face alone instead, with `"scene"`, `"graview"` and `"pages"` faces and a Scene/Pages switch.
3. **Name it.** Two embeds on one page carry the same landmarks — the relation key, the inspector, the pages' navigation — and a landmark must be unique by role and name. `label` names every one of them after the embed.
4. **Let the host decide the look.** `scheme: "auto"` follows the host's `data-theme` stamp; `setScheme` follows a host toggle; `fonts: false` when the host already loads them; `brand` / `setBrand` to dress it. Where the host keeps a person's Appearance, `schemeChoice: { value: "system" | "light" | "dark", onChoose }` draws the three in the one menu, the host's value pressed. A press only calls `onChoose`: keep the choice, stamp `data-theme`, then `handle.setSchemeChoice({ value, onChoose })` moves the press (`undefined` takes it off).
5. **Make the policy felt, if the page is about it.** `seats` lists the principals a reader may take — each a label and a `Principal` — in the one menu; the acts and the pages narrow the moment one sits down, and `setSeat` does it from the host. See `graview-permissions`.
6. **Many on one page: mount when near.** `mountWhenNear(elements, mountOne)` mounts each as the reader scrolls toward it, so a page of sixteen chapters costs one at a time. Share a `store` only between embeds meant as one app seen twice.
7. **Presence is opt-in.** An embed broadcasts nothing and draws nobody unless handed a `presence` channel: a graph on a page does not tell its readers about each other.
8. **Register only what differs.** `views(schema, registry)` is handed the framework's own view for every cell, with the declaration's `viewSpecs` already drawn; register onto it the cells you want different, and the rest stay. The same registry draws every face — the gallery's card, the list's row (one × glyph), the record's page (one × full). A view that adds to the default draws it inside itself with `<DefaultView {...props} />` (`@graview/primitives`); on the record page, which is the default, that draws nothing. `@graview/embed/pages` takes `views` too.
9. **Say its name at the right level.** The bar says the app's name once, as a heading: `heading: 1` when the page is the app (and `height: "viewport"`, re-measured as a phone turns), the default `2` inside an article, `false` when your heading already says it.
10. **Say your address for a page, or none.** Inside your page the app keeps its pages in memory, so `/tasks/t1` is no address of yours, and a view's link, a bar's place and the Scene's Open carry no `href` — a link by its role and the keyboard. Give `hrefOf: (path) => "/notes?open=" + encodeURIComponent(path)` and they carry yours, so Cmd-click opens your page there; open it on that `path`.
11. **Read only? Say so, not with a policy.** `readOnly: true` opens the store it makes read-only: nothing is written, and no act, add form, field to edit or way in is drawn. A worker view's `props.acts` is empty, so its own `data-act` buttons can hide. A role nobody holds instead draws every act to be refused. Hand your own `store` opened with `readOnly: true`.
12. **Serving no site? Say `site: false`.** An app whose `pages.site` is declared draws a visitor the design alone. Where you serve no site for it (a private app, a site turned off), `mount({ site: false })` draws them the app; a `site` you hand stands for the declaration's. A seat `siteFaceFor(…).themed` is false for gets no theme stylesheet.

A host whose page IS the app — a service that serves it, a chat's widget, the address bar, its own menu, knowing when a place has drawn, a view proposed and not kept, and pictures of places — is `graview-host-page`.

An app shipped as one file — compiled on your server, handed in with `appFrom` (`@graview/core/compiled`), no model — mounts from `@graview/embed/offline`: the same `mount` less `ai` and `studio`, every face a reader sees, and a one-file build carries no compiler, checker, studio, AI or agent tools (2.25 MB minified where the whole embed is

3.6 MB).

### A view of your own, in a frame

The other way round — somebody's HTML page drawn inside the app as a view, in a sandboxed frame (`guestView`, `registerFrameView`) — is `examples/frame-view.md`.

A worker view (`registerWorkerView`) runs in a worker the host starts from a `blob:` URL, so a host page with a Content-Security-Policy says `worker-src blob:` and `style-src 'unsafe-inline'`. Without them each view draws its plain face, `onFailure` hears `start` naming the directive, and the console says so once. A host that allows no `blob:` serves `viewScript` from its own origin and passes `worker: { url }` (the guest README).

### Worked examples

- `apps/seedbed/src/site-embed.ts` — the docs site's chapters, many to a page, mounted as the reader nears them, the rota's seats in the one menu
- `apps/rota/src/embed.ts` — two embeds of one app on one host page, each named for what it shows
- `packages/core/src/scaffold/ui.ts` — what `graview create` writes

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
pnpm typecheck                                          # the embed takes the app's own views, no casts
```

Then open the host page at a phone's width and with two embeds on it: each names its own landmarks, neither pushes the page sideways, and pressing a place in one moves only that one. `packages/embed/tests/unit/embed.test.ts` holds the contracts; copy its shape for a host of your own.

### What the check cannot see

- Whether the host's CSS reaches in. The embed scopes its own theme, and every rule of it stays inside its element, so the host's own buttons, headings and code keep the host's look; but a host rule like `button { … }` on the whole page still applies inside the embed, and only looking at the page finds it.
- Whether the stop still lands. A stop names ids and places; rename a place or seed different ids and an embed opens somewhere it resolves to rather than where the article says it does.

### A view of your own, in a frame

Somebody's HTML page drawn inside the app as a view of a kind or as the home, in a frame sandboxed to scripts alone. Register it with `guestView` from `@graview/guest/host`:

```ts
views.register("package", { cardinality: "many", fidelity: "full" },
  guestView({ url, name: "prices", title: "The price sheet", reads: { kinds: ["offer"], edges: ["includes"] } }),
  { title: "The price sheet" });   // a place, by its title
views.home(guestView({ url: frontUrl, name: "front", reads: { kinds: ["package"] } }));
```

Or keep it by a manifest, as a script view's: `registerFrameView(views, { url, manifest })`, `attach` a kind or `"home"`, judged first by `checkFrameView` (`@graview/guest/host/manifest`). `bleed`, `heading: "own"` and `create: false` (no add forms) say its place as a script view's do (`graview-worker-view`); `guestView` takes them too. `present: true` opens a place as a deck: the client shows one of the frame's own `data-slide`s at a time, stepped by the host's keys or keys in the frame, and says which, so the count agrees. The guest reads `props.deck` and opens it with `guest.present(n)`.

`FRAME_VIEW_OPTIONS`, beside `checkFrameView`, lists every option a manifest takes, with what each does and its values.

**Put a finished page on an app with `graview view push`.** Never paste its HTML into a tool call: the command sends the file.

```sh
graview view push page.html --app <address> --manifest manifest.json --declaration <app>
```

`{ "name": "front", "attach": "home", "cardinality": "many", "bleed": "full" }` is the home, edge to edge. It is checked first and nothing is sent when that fails (leave `--declaration` out when you have no copy of the app: its host then judges the kinds and roles, and keeps nothing it refuses). The same `name` replaces the view. `--check` keeps nothing. The token is `GRAVIEW_TOKEN`'s, or piped in with `--token-stdin`, never a flag. To try it here, push to the address `graview preview` printed and load its page again.

The page needs no build. Inline `@graview/guest/client.js` (or serve it at a path of your own) and connect:

- `GraviewGuest.connect()` returns the guest. `guest.subscribe(fn)` is called with every push of `props`.
- `props.nodes` holds the records it is drawn over and those of the kinds it `reads`, each with `id`, `kind`, `label` and its fields; `props.edges` the links among them (`{ kind, from, to }`). Only what the viewer may see.
- A relation to another app's kind in `reads.edges` hands each record it links as the viewer reads it there: `guest.linked(node, "person")` is the list, each its `label` and `fields`, or `{ denied: true }` (say "no access") or `{ unread: true }`, pushed again once read (`graview-linked-records`).
- `props.theme` is the app's look: `scheme`, colors, `fontDisplay`, `radius`, `name`, and `logo` (a `data:` image; serve with `img-src data:`). Paint from it; it is pushed again when the app's toggle or brand changes, whatever the system prefers.
- `guest.act(name, args)` asks for an act; it is applied as the viewer, `via: "view:<name>"`, and resolves `{ ok, intent }` or `{ ok: false, message }`, the policy's own sentence. `props.acts` lists what they may run. Where not everybody sees every record, or a kind links another app's, the person first confirms it in the host's own dialog, which shows the act and every value: ask from a button they press, once, with what they chose, and read the answer (`reason: "declined"` is their no).
- `guest.navigate(id)` goes to a record; `guest.navigate({ place: slug })` to one of `props.places`.
- `guest.size(px)` asks for a height; the frame takes it, up to `limits.maxHeight` (4,000px by default). `guest.autoSize()` asks for each height the document grows to.
- `guest.onViewport(({ top, height, width }) => …)` says which part of the frame a person sees, in its own pixels, as the page scrolls: place a bar at `top`. Or say `height: "window"` in the manifest of a place or the home: the frame is the visible area and scrolls inside itself, so `position: sticky` pins. At Nearby it is told the side panel's height, embedded the box's, so `guest.size(viewport.height)` fills either.
- `guest.scrollTo(element)` brings a part of the frame into sight from a press: an in-page link, a tour's step. With no press nothing moves.
- `guest.open({ record: id, field: "site" })` opens the link, email, phone or file that record holds. The frame cannot open a tab or say an address.
- `guest.submitForm("rsvp", values)` sends the app's visitor form (`graview-visitor-forms`), and `guest.openForm("rsvp")` opens its page; name it in the manifest, `forms: ["rsvp"]`. The answer is `{ ok: true, said, next }` or `{ ok: false, message }`: show it. Opening and sending are done from a button's press, one thing a press.
- For somebody who has not joined, `guest.act` runs only the acts the manifest lists in `visitorActs`, each granted `visitor` by name, from a press. An answer that only makes a record is a visitor form's job.
- `guest.file(id, "prices")` hands a file's bytes, `{ ok, name, type, data }`, where the manifest says `files: ["stall.prices"]`; 10 MB at most, and a file the app keeps (`/graview/files/…` or `/graview/assets/…`).
- On a host older than these each answers `{ ok: false, reason: "unsupported" }`, and `onViewport` says nothing: see the sentinels below.
- A frame the host keeps across pages (`guestView({ keeps: true })`) is told it is off the page and back: the client pauses its playing `<video>` and `<audio>`, and `guest.onAway(fn)` hears it for a sound of its own making.

`examples/price-sheet.html` is a whole one: each package with its offers, painted from the theme, a press that notes something, links to the offers, and its own height. It runs under `default-src 'none'; script-src 'unsafe-inline'`, the policy Graview Cloud serves an uploaded view with.

The page that draws it says where a frame on it may load from: serve it with `Content-Security-Policy: frame-src <the origin your views are on>` (and the video players' it allows), and keep it that narrow.

**A view that draws WebGL names a still.** The browser that pictures a place (`describe_place`'s picture, a cover, a share card) has no WebGL, so a frame drawing a globe or a scene there is a blank. Name a still in its manifest, `"poster"`: an image field of its kind (`"cover"`) on a view of one, or a picture the app holds (`"/graview/assets/<sha256>.png"`). Where the frame asks for a WebGL context and is given none, the host draws the still in its place, and the place is described with "this view asked for WebGL, which pictures can't draw". Put the client before your own scripts and ask for the context before `autoSize`. `graview view check` warns of a page that asks for WebGL and names none; a poster that is no image field is refused.

**How much it may weigh.** On Graview Cloud an app's views total 8 MB, all of them together; a push past it is refused, with the most as `max`. Keep pictures and files on records, not inlined in the page.

**The scroll position on an older host.** Where `onViewport` is never called, lay sentinels down the page, each 70 px tall and 100 in all for 7,000 px (`position: absolute`, no pointer events), and watch them with one `IntersectionObserver` of 101 thresholds (0 to 1 by hundredths). A frame's observer sees the page's window: the first sentinel in sight and how much of it say the top, to about a pixel. Its `rootBounds` is null in a frame from another origin.

A view written as one plain script in a worker instead, drawn by the host from what it returns, is `graview-worker-view`; the faces a frame view is lent are in `graview-view-drawing`.

#### Worked examples

- `examples/price-sheet.html` — the whole frame above
- `packages/guest/README.md` — every message the client and the host trade, the limits and the keeping of a frame

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
```

`graview check` judges the declaration the frame reads; it does not open the frame. Judge its manifest with `checkFrameView(manifest, store)` (`@graview/guest/host/manifest`): it returns each sentence the host would refuse it with — a kind or an edge the app lacks, a role the policy does not know, a `bleed`, `heading`, `flows`, `create`, `present` or `height` said on a view that is not a place, a `files` entry that is no file field, a form the app does not declare, a `poster` that is no image field — and nothing when it is whole. `graview view check page.html --app <app> --manifest manifest.json` makes each call the page makes of its host once, on the seed, and fails what would be refused. Then open the place: the frame draws under the app's theme in both schemes, a press applies as the viewer and is undone by undo, a seat without the act sees it refused with the policy's sentence, and a link lands on the record.

#### What the check cannot see

- What the page does with what it is handed. It is somebody else's code: the host gives it only what the viewer may see and applies only acts the viewer may take, but whether it draws them truly is for a person to look at.
- The page's own policy. A host that serves the frame decides its Content-Security-Policy; `default-src 'none'; script-src 'unsafe-inline'` is the one the example runs under.
- A height it never asks for. A frame that does not call `size` or `autoSize` stays at the height it was given.

*From `examples/frame-view.md`.*

---

Put a Graview app on somebody else's page — a picture in an article, a chapter in the docs, a live demo in a landing page — with its own theme scoped to one element, and nothing on the host touched; and the other way round, somebody's HTML page drawn inside the app in a sandboxed frame.

The page: https://graview.dev/docs/skills/graview-embed.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
