# @graview/guest

`@graview/guest` is one of the 16 npm packages of Graview, a TypeScript framework that derives an app’s interface, permissions and agent tools from one declaration. Guest views: somebody else's React or plain script in a sandboxed frame, or a hardened classic worker drawing a component kit, shown only what the viewer may see, able only to ask for acts the viewer's seat then applies.

```sh
pnpm add @graview/guest
```

Entry points: `@graview/guest`, `@graview/guest/react`, `@graview/guest/host`, `@graview/guest/host/frame`, `@graview/guest/host/worker`, `@graview/guest/host/views`, `@graview/guest/host/manifest`, `@graview/guest/headless`, `@graview/guest/headless/presses`, `@graview/guest/host/pressing`, `@graview/guest/headless/pressed-here`, `@graview/guest/headless/node`, `@graview/guest/worker`, `@graview/guest/worker/view`, `@graview/guest/audit`, `@graview/guest/build`, `@graview/guest/cli`, `@graview/guest/client`, `@graview/guest/client.js`

## What it is

A view somebody else wrote — a recipe card, a bespoke dashboard, React or plain script — drawn in an iframe that can see only what the viewer may see and can only ask. The host pushes the view's props as the viewer sees them; the guest asks for an act by name, and the host applies it as the viewer, so the policy refuses on the guest's behalf exactly as it would refuse a click. The rail says the act came through the view.

### In the host

```ts
import { guestView } from "@graview/guest/host";

views.register("recipe", { fidelity: "full", cardinality: "one" },
  guestView({ url: "https://cards.example/recipe.html", name: "recipe-card" }));

// Or without React, into any element (`guestView` fetches this as it is first drawn):
import { mountGuestView } from "@graview/guest/host/frame";
const frame = mountGuestView(element, { url, view: "recipe-card", store, principal, input: () => ({ node: { id } }) });
frame.update();   // the input moved
frame.dispose();
```

`mountGuestView` gives the frame `sandbox="allow-scripts"` and never `allow-same-origin`, so its origin is opaque and no cookie, storage or store of the host's is reachable from it. A `guest-ready` is answered only from that frame's own window and from the opaque origin, with a fresh nonce and a MessageChannel; every request over the port carries the nonce. Acts are rate-limited per frame (30 a minute by default, `limits`), their arguments plain values alone (at most 200,000, and 12 million characters), and a flood of messages past 120 a second is dropped unread. `createGuestHost` is the same host without the DOM. Where the frame is served from, and its CSP, are the host's business: a separate registrable domain with `connect-src 'none'` is the shape the protocol assumes. It matters where the host's session rides a cookie: in Firefox and WebKit a guest with no CSP can send a credentialed request to the host that carries a cookie without SameSite. It cannot read the answer, but the request is made. Set the cookie SameSite=Lax or Strict, or serve guests with `connect-src 'none'` (`scripts/guest-sandbox.mjs` checks both in all three engines).

The frame says when the guest has drawn, so a page that says it has drawn (the embed's `data-graview-drawn`) can wait for it: `data-guest-view-drawn` once the guest has said it is ready, been handed what it shows (and the pictures it asked for) and asked for its height — or stayed quiet for a moment after, if it never asks — and `data-guest-view-failed="silent"` when it does not say it is ready in `limits.readyMs` (eight seconds by default). It is `aria-busy` until one or the other; a guest that says it is ready after all is drawn then. A frame that loads its page again — taken out of the page and put back where the browser cannot move it as it is (no `Element.moveBefore`), as the one face does taking in the page it is on — loses its mark and is busy again until the new page has drawn.

### In the guest

```ts
import { connectGuest } from "@graview/guest";

const guest = connectGuest();
guest.subscribe((props) => render(props.node, props.acts));
const answer = await guest.act("mark-cooked", { recipeId: props.node.id });
if (!answer.ok) show(answer.message);   // the policy's own sentence, or that the person said no
guest.navigate(id);
guest.autoSize();

pin.onclick = () => guest.open({ record: stall.id, field: "site" });   // from a press
send.onclick = async () => say(await guest.submitForm("coming", { label, people }));
const prices = await guest.file(stall.id, "prices");                   // { ok, name, type, data }
guest.onViewport(({ top, height, width }) => place(bar, top));
```

Where the app's sight is total (`sightIsTotal`), an act applies as it is asked for. Anywhere else the person confirms it first, in the host's own dialog: the act, the record it is done to and every value it would write, in words and whole, with the keyboard on Cancel and Escape for no. Its text is composed (NFC) as it is shown and as it is written. It stands where the host mounts the app, a shadow root too, and while it stands the page's root element carries `data-graview-asking`, and the page's own notices wait. An act the store would refuse is refused unasked. A no answers `declined`, and the view waits before it may ask again, as every view on the page does, of every app on it: longer after each no, and after three, until the person presses in it (a frame's view, while another frame stands on the page, until the page is loaded again, and the person is told so). So ask from a button the person presses, once, with the values they chose, and read the answer. A host that calls `createGuestHost` itself passes `confirm`, or such an act answers `press-only`.

The frame takes each height it asks for, up to `limits.maxHeight` (4,000px by default); a height past it is given that most, and the host's `{ onProblem }` is told once (`taller-than-allowed`). Its place flows with the page, as tall as the frame, as a worker view's does; `guestView({ flows: false })` keeps the place's frame, most of the window tall and scrolling inside itself, for a fixed canvas. A page sized by its own frame (`height: 100vh`) asks for a little more each time the frame grows. A height that tracks the frame's own a few times running is refused for a moment: content that grows asks another meanwhile and is taken; otherwise the height is given after all, and a guest that then asks again by the same step is held, the frame wears `data-guest-view-held`, and the host's `{ onProblem }` is told why. A gallery whose last picture lands just there keeps its whole height. Size the page by its content. `guestView({ onSize })` is told each height the frame takes.

#### Where the browser gives it no WebGL

A browser that pictures a page (a host's pictures, covers and share cards) often has no WebGL, and a frame whose page asks a canvas for `webgl2` or `webgl` there is handed `null`. The frame's client watches its own canvases ask, and says once, over its port, that none was given (`{ type: "not-drawn", asked: ["webgl"] }`; a page that falls back to WebGL 1 in the same turn has drawn, and a canvas that already holds a 2D context is not counted). The page is handed the very context it would have been. The host wears it on the frame (`data-guest-view-not-drawn="webgl"`, and `frame.notDrawn`), tells `{ onProblem }` (`webgl-not-drawn`), and where the view names a still it is drawn as — `poster` in its manifest, or `guestView({ poster })`: an image field of the record a view of one is drawn over, or a picture the app holds (`/graview/assets/<sha256>.png`), read as the viewer and served where `file` or `asset` say — hides the frame and draws the still in its place, said drawn once the still has loaded (a still that does not load stands as its words, the frame still hidden). A host that pictures a place hands what the frame wore to `describePlace` (`asked: frame.notDrawn` on the view, and `poster` where the still drew), so the place is said with "this view asked for WebGL, which pictures can't draw". The client sees what its own document's canvases ask once it has loaded: put it before the page's own scripts, ask for the context before the first height is asked for (a frame said drawn before is drawn again as its still), and a canvas in a worker or a nested frame is not watched. `checkFrameView` refuses a poster that is no image field, and `frameViewCheck` warns of a page that asks for WebGL and names none (`frame-webgl-no-poster`).

#### The window it is seen through

A frame as tall as its content is scrolled by the page, so its own `position: sticky` pins to nothing. `guest.onViewport(fn)` says which part of it a person sees, in the frame's own pixels: `top` (below zero while the frame starts lower than the window), `height` and `width`. It is said as the page scrolls and is resized, once an animation frame at most, and only while some of the frame is in sight. What the page holds stuck over the top, the one bar, is not counted as seen; a bar fixed to the bottom is.

What it is told is what scrolls the frame, wherever it is drawn: on a page, the window less the bar; at Nearby, the side panel beside the city, its own height, and not the frame's; embedded in another page, the box it is mounted in, as much of it as is in the window. So a frame that sizes itself to what it is told (`guest.size(viewport.height)`) fills the panel at Nearby and holds still there.

Or the frame is the window's height: a manifest's `height: "window"` (a place or the home, `guestView({ height: "window" })`) stands it at exactly what is seen, follows a resize, and lets it scroll inside itself, where `sticky` pins as on any page. What it asks for by `size` is then left alone.

#### What it asks its host to do

A frame opens no tab, sends no form and loads no file. It names what it wants and the host does it, or answers in a sentence: `{ ok: false, reason, message }`.

- `guest.open({ record, field, index? })` opens what a record it was handed holds there: a `url` (http or https) and a file in a tab of its own, with no opener and no referrer; an email and a phone in the person's own app. The frame never says an address, and the sandbox gains no `allow-popups`.
- `guest.openForm(form)` opens a visitor form's own page, and `guest.submitForm(form, values)` sends one, as its page does: by the form's own fields, as a visitor made for that answer, under the host's limits. It is answered `{ ok: true, said, next? }`, what the form's page says, and nothing of the record. A form is named in the manifest's `forms`.
- `guest.file(record, field, index?)` hands a file's bytes, an array buffer of the frame's own. A field is named in the manifest's `files`, as `"stall.prices"`. At most 10 MB a file and 40 MB a minute (`limits.fileBytes`, `limits.filesBytes`), read with the page's session and from its own origin alone; one that could not be read counts toward the minute's. Only a file the app keeps is opened or handed: one at `/graview/files/<name>`, `/graview/assets/<name>` or the dev door's `/__graview/files/<name>`, as the record holds it.

- `guest.scrollTo(element)`, or `guest.scrollTo({ top })` in the frame's own pixels, brings that part of the frame to the top of what is seen: an in-page link, a tour's next step. A page that scrolls inside itself is scrolled there first; then the host scrolls whatever scrolls the frame — the window, the panel at Nearby, the box it is embedded in — held to the frame's own box. A frame as tall as the window has nothing more done. It never names an element of the host's, and with nothing pressed it answers `no-press`, and nobody is asked.

Opening and sending are done from a person's press in the frame, and one press does one thing. With none they answer `no-press`. Where the page cannot tell that the press was this frame's, just now — another frame is drawn on it or has just left it, the view itself was come to in the last five seconds, or the page was pressed a moment ago — the person is shown what would be opened or sent in the host's own dialog first; and so is a member sending a form where not everybody sees every record, since what the view fills in is the view's. An address (a link, an email, a phone) is shown before it is opened unless the app's log says that another person wrote it, and through no view: one the viewer wrote, one a view wrote, one a visitor sent, and one the log does not say, such as a seed's, is shown. What is too long to be read there (200,000 characters) is refused. A record the viewer may not see and one that is not there are refused alike.

The host says what it does in its hello (`asks`), so against an older host each call answers `unsupported` at once. A host that mounts the app hands the forms in: `forms: { href?, submit?, declared? }` (`HostForms`) to `mount`, `<Embed>`, `GraviewProvider` or the pages, which hand them to every view; `mountGuestView` and `mountWorkerView` take `hostForms: () => forms`. `remoteForms({ url })` from `@graview/ship/browser` sends them to a store `serveStore` serves. With none handed in, a form answers `unsupported`.

#### Acts its host answers

A frame's act (`guest.act`) is the viewer's own click: the page's store applies it as them. A host that sends a press through its own door — a signed-out visitor's, past its tickets and its limits — says which acts it answers in its own code, never the frame's or its manifest's: `mountGuestView(element, { hostActs: { takes, run(calls, by) } })`, or `registerFrameView(views, { manifest, url, hostActs })`; `takes(name)` says which, by name. Each is judged here first, as any act is, and only if the seat's own grants allow it — from a press for a visitor or a person on the link — and then handed to `run`, which answers in its own time `{ ok: true, intent? }` or `{ ok: false, reason?, message }`, and the frame is told it. At most four wait at once; once the view is gone `by.signal` is aborted and its answer is told nobody.

For somebody who has not joined, a frame runs only the acts its manifest lists in `FrameViewManifest.visitorActs`, each granted `visitor` by name (a grant whose roles list `"visitor"`; one to `"*"` with `visitors: true` is not enough, and `checkFrameView` says so), and each only from their press. Any other is refused `undeclared`, and they are told of those alone (`props.acts`). Where all a visitor does is send an answer that makes a record, a visitor form (`forms`) is enough.

A worker view sends the same form with `<button data-form="coming">`: the fields beside it, by their names, with `forms: ["coming"]` in its manifest. What came of it is said beside the button, and to the view as `acted`.

In React, `useGuest()` from `@graview/guest/react` is the same connection: `{ props, act, navigate, size }`, re-rendering on every push. The guest entries import nothing of the framework, so a guest bundle carries none of it.

`GuestProps` is the plain-data half of `ViewProps` — `node`, `nodes`, the `edges` among them, `label`, `fidelity`, `cardinality`, `mode`, `selected`, `implicated`, `flagged` — and `acts`, the acts the viewer may run. A record the viewer may not see is in none of them. A record is plain data: its `id`, `kind` and `label`, and each of its fields on it by name — a deliverable's draft is `node.draft`, its status `node.status` — with no `fields` key. A view of one record finds it in `node`; `nodes` are the members of a view of many, and the records a view reads beyond its own. Every record's `label` is filled as the host labels it, and `theme` and `places` are the app's.

#### What a frame guest reads, its look, and its place

```ts
views.register("package", { cardinality: "many", fidelity: "full" },
  guestView({ url, name: "prices", title: "The price sheet", reads: { kinds: ["offer"], edges: ["includes"] } }),
  { title: "The price sheet" });
views.home(guestView({ url: frontUrl, name: "front", reads: { kinds: ["package"] } }));
```

A guest is handed what it is drawn over and the edges among those records. With `reads` it is also handed every record of the kinds it reads and every edge of the edges it reads between the records it holds, as the viewer sees them (`readAcross`, the rule a worker view's manifest uses too). A guest over packages that reads `offer` and `includes` gets each package's offers, and an offer the viewer may not see is in none of it. Drawn as the home (`views.home`), a guest is drawn over nothing and sees what it reads: it is the routed home's body, the page the app opens on (FR-136).

A finished page is put on an app whole with `graview view push page.html

--app <address> --manifest manifest.json`: its manifest is checked first and nothing is sent when that fails, then the file goes to the app's host (`POST /api/apps/{app}/views`), which checks it again and keeps it under its name. The token is read from the environment (`GRAVIEW_TOKEN=…`) or stdin. What a manifest may say is one list, `FRAME_VIEW_OPTIONS` on `@graview/guest/host/manifest`: each option's name, title, what it does, what it takes, and what is wrong with it, which `checkFrameView` reads in order and a host's settings form can draw itself from.

A relation to another app's kind among the edges it reads (`"to": ["@nick/org/person"]`) hands each record it links as the page's reader says it for the viewer (`linkedReads`, passed by `guestView` and `registerFrameView` from the provider, or `MountGuestViewOptions.linked`): an edge `{ kind: "person", from, to: "@nick/org/person:p1" }` and `props.linked[to]`, the record as its own app tells the viewer, `{ denied: true }` where they may not open that app, or `{ unread: true }` until it is read. `guest.linked(node, "person")` reads them from a record. A record's computed values are handed beside its fields, a link to another app walked through the same reader. A computed value is worked out over everything the viewer may see, so it may count or name records of kinds the frame does not read, as a script view's do.

Its props carry `theme`, a `GuestTheme`: the scheme, the accent, ground, panel, ink, muted ink and edge colors, the body, display and mono fonts and the radius, read off the element the frame is drawn in; and the brand's `name` and `logo` (FR-127). The logo is a `data:` image the host made from the brand's inline SVG, or from an address on the page's own origin it fetched (another origin's logo is not handed), so the guest loads nothing; its policy needs `img-src data:` to show it. The scheme is the app's own (the embed's `data-graview-scheme`), not the system's, and the host pushes again when the app's toggle or brand changes. `mountGuestView` takes `reads`, `theme`, `brand` and `places` too.

The app's reel reaches a frame as it reaches a worker view: `reel` on `mountGuestView` (and, for `guestView`, the reel the provider, the Shell or the routed face was handed) puts its facts in `props.theme.reel` — `{ name, caption, type, duration, poster, playable, width, height, aspect }` — and never its address, its poster's or its captions'. They are pushed again when the host hands another, and are gone when it hands none. A frame is another origin, so it places no player of the host's: it reads what the reel is, and says so in its own words.

The faces the brand lends its views (`brand.views.fonts`) are lent to a frame as well: the host reads each file — the app's own where `asset` serves it, or one on an origin `fonts.origins` lists — at most 2 MB, the last lent winning a shared name, and hands it as a `data:` font the client puts in the frame's document. A guest names the family (`font-family: "Rock Face", serif`) and loads nothing; its policy needs `font-src data:`. Frames in one brand share one reading of its faces. The frame says it has drawn once they are read, or after two seconds, saying which did not come. What is not lent is said to the host's `{ onProblem }` (`guestView` says it in the console).

`title` names the frame for assistive technology. Registered with the same title, the guest is a place: listed by `placesOf`, at `/places/the-price-sheet` as a page, and standing on its district on the Map (`#view=the-price-sheet` on the Scene's own face). `props.places` lists the app's places, and `guest.navigate({ place: "the-packages" })` goes to one.

#### One client, served or inlined

`@graview/guest/client.js` is the frame guest's client as one prebuilt classic script (4.0 kB). It leaves one global, `GraviewGuest`, and `GraviewGuest.connect()` is `connectGuest()`. A host serves it at a path of its own, or inlines its text where a frame's policy allows inline script alone, as Graview Cloud serves an uploaded view (`script-src 'unsafe-inline'`). `GUEST_CLIENT` from `@graview/guest/client` is that text, and `GUEST_CLIENT_SHA256` its hash for a policy that names it.

```html
<main id="app"></main>
<script>/* GUEST_CLIENT */</script>
<script>
  const guest = GraviewGuest.connect();
  guest.subscribe((props) => {
    document.body.style.background = props.theme.panel;
    app.replaceChildren(...props.nodes.map((node) => Object.assign(document.createElement("p"), { textContent: node.label })));
    guest.size(document.documentElement.scrollHeight);
  });
</script>
```

How to write one, with a worked example, is the `graview-embed` skill (`examples/frame-view.md`). `guest-sandbox --transport=client` serves a guest of a few lines under that policy and finds it renders, acts, navigates, resizes and follows the app's toggle in Chromium, WebKit and Firefox.

### In a worker

Where a frame cannot be nested — a chat's widget, whose sandbox will not frame another origin — the same guest runs in a classic Web Worker the host starts from a `blob:` URL, and draws in the host's page from a component kit.

```ts
import { mountGuestWorker } from "@graview/guest/host/worker";

const guest = mountGuestWorker(element, { worker: { script }, view: "recipe-card", store, principal,
  onFailure: (reason, detail) => showTheTierOneCard(reason) });   // start, silent, slow or budget

views.register("recipe", { fidelity: "full", cardinality: "one" },
  guestView({ worker: { script }, name: "recipe-card" }));
```

`mountGuestWorker` starts the worker without `type: "module"`, which a `blob:` URL in an opaque origin cannot start, from the script's text or a URL it is given. It speaks the frame's protocol: one `guest-ready`, answered with a fresh nonce and a MessageChannel; the props as the viewer sees them; acts applied as the viewer, `via: "view:<name>"`, under the same limits. A second ready from the same worker is dropped. Once it is ready, the host sends a heartbeat over the port and the worker's runtime answers it; a worker that goes `limits.silentMs` (5 000 by default) without an answer — a guest spinning in `while (true)` — is terminated, and the host is told `silent`. A worker that never says ready — the page refused it, it failed before its first line ran, or it was not ready in `limits.readyMs` — is `start` (see "What the host page allows"). A guest that is busy but yields is kept. The host also counts its own time drawing what the guest sends. Over any one second it spends at most `limits.drawMs` (100 by default). Past it, the rest of the batch is left undrawn, the worker is terminated, and the host is told `slow`. What the guest draws comes over the port as Remote DOM mutation records, and the host draws only the kit (`GUEST_KIT`), with `createKitRenderer`. Both are `@graview/guest/host/worker`, apart from the frame's host, so a page that draws only frames loads none of it, and `guestView` fetches it only when it draws a worker.

In the guest, `connectGuest` from `@graview/guest/worker` is the frame guest's API with a `root` to draw into:

```ts
import { connectGuest } from "@graview/guest/worker";

const guest = connectGuest();
guest.subscribe((props) => {
  const card = document.createElement("gv-card");
  const title = document.createElement("gv-title");
  title.textContent = props.node?.label ?? "";
  const cook = document.createElement("gv-button");
  cook.textContent = "Cooked it";
  cook.addEventListener("press", () => guest.act("mark-cooked", { recipeId: props.node!.id }));
  card.append(title, cook);
  guest.root.replaceChildren(card);
});
```

The kit is one declaration for both sides: each component's host element, typed properties, events and children. The worker's remote elements are made from it, and the host draws from it alone. An element outside it, a property or event it does not declare, a value of another type, and a link that is not an absolute `https:` URL are not drawn, and `refused` says why. A link opens with `rel="noopener noreferrer"` and no referrer, in a new tab unless the kit says `target: "_self"`; a host that passes `links: { origins: ["https://recipes.example"] }` draws a link only to one of those origins, and any other with no `href`.

Before the guest runs, the worker entry hardens the worker's global: every name outside `GUEST_GLOBALS` goes, from the global and every prototype on its chain — the network, storage, channels, nested workers, importScripts, `eval` and every function constructor — and what is left is frozen. A name that will not go stops the worker before any guest code runs. `hardening` says what was removed.

Build the guest with `buildGuestBundle` from `@graview/guest/build` (Node, with esbuild installed): one strict classic script, the worker entry first and the guest after it, with nothing to load at run time.

```ts
import { buildGuestBundle } from "@graview/guest/build";

const { script, sha256 } = await buildGuestBundle({ entry: "src/recipe-card.ts" });
```

A guest that writes `import()` or importScripts is refused at build, and `checkGuestBundle` says the same of a script built elsewhere. Hardening holds only for a bundle whose first module is the worker entry, so a host that runs guests it did not build checks them, or better, builds them itself.

The worker entry carries Remote DOM (`@remote-dom/core` and its polyfill, MIT, pinned); the frame guest and the host do not.

### A worker view on the open kit

A view that needs more than the kit's components — a card grid, a chart, an animated ring — draws plain HTML, SVG and stylesheets instead. What keeps it safe is what it can reach, not what it can draw: it runs in the same hardened classic worker, and the host draws what it says into a shadow root inside a region of the host's own — `contain: layout paint style`, `isolation: isolate`, `overflow: clip` — keeping only what the open kit allows. The view is one plain script with no imports and no build; the host puts the view's runtime in front of it.

```ts
import { mountWorkerView } from "@graview/guest/host/worker";

const view = mountWorkerView(element, { manifest, worker: { source }, store, principal,
  onFailure: (reason, detail) => showTheTierOneFace(reason, detail) });
```

In the worker, the view has one global, `graview`:

```js
graview.style(`.grid { display: grid; gap: 12px } .card { background: var(--graview-panel) }`);
graview.onProps((props) => graview.render(graview.html`
  <section class="grid">${props.nodes.map((n) => graview.html`<article class="card"><h3>${n.label}</h3></article>`)}</section>`));
graview.on("click", ".card", (event) => { /* … */ });
```

A delegated listener is handed `event.element`, the element its selector matched at or above what was pressed (`event.target`), so it reads that element's `data-*`:

```js
graview.on("click", "button[data-more]", (event) => toggle(event.element.getAttribute("data-more")));
```

To go somewhere, draw `<a data-record>` or `<a data-place>` rather than hearing a click and navigating; to do something, a `<button>`. The region resets a button and a link the host made to the words around them at no specificity, so a view's own class always wins. A control the view hears itself — `role="button"`, `"checkbox"`, `"switch"` or `"tab"`, `aria-pressed`, `aria-expanded` — is given the keyboard where it has none, and Enter or Space on it is told to the view as the key and then a `click`. Whatever has the keyboard shows the host's ring, in the app's accent, which a view restyles with `--graview-focus-color` (a plain opaque color: a hex or a name, never `transparent`), `--graview-focus-width` (2–8px) and `--graview-focus-offset` (-2–8px), and cannot take away with `outline: none`, in a sheet or a `style` attribute, or by its own `--graview-accent`, or hold back with a transition (it can still hide the control itself, and a ring the color of its ground is the view check's to say); `class="graview-sr"` is words for assistive technology alone; an `<svg>` with no role, `aria-label` or `<title>` is hidden from it; and an element with a `data-key` keeps the keyboard when the view draws it again elsewhere.

Each `graview.style(css)` adds a sheet after the ones before it — the app's shared design system first, then the view's own — and every one is drawn, in that order, on the page and in a headless run alike. Each is judged on its own, so one left open swallows nothing after it, and all of them share one budget (64 000 characters); a sheet given again is the one already there, so a view that styles on every push adds nothing.

The worker's elements are Remote DOM's polyfill, which has no `closest`, `matches` or `dataset`; calling one throws a sentence that names `event.element` as the way.

What may be drawn is one declaration, read by both sides: most of HTML's sectioning, text, lists, tables, `details`, buttons, fields and `img`; SVG's shapes, paths, text, gradients, clip paths, masks, markers and `use` of `#id`; and CSS for layout, grid, flex, color, type, transitions, keyframes, media and container queries, with the app's theme tokens (`--graview-*`) inherited, light or dark as the app is. The stylesheet, every `style` attribute and every SVG paint are read with the CSS Syntax tokenizer and parser — escapes decoded, comments gone — and written afresh from what was kept: `url()` only as `url(#id)` on a paint, no `@import`, `@font-face` or other at-rule but `@media`, `@supports`, `@container` and `@keyframes`, only the functions on the list (no `image-set()`, `attr()`, `cross-fade()`, `element()` …), `position` only static, relative or absolute, and no selector that reaches out of the shadow tree (`:host`, `::slotted`). An image is a `data:` image or a `blob:` of the page's own; an SVG image in an `img` runs no script and loads nothing. No `<script>`, `<iframe>`, `<object>`, `<embed>`, `<link>`, `<meta>`, `<base>`, `<style>`, `<form>`, SVG `<image>` or `<foreignObject>`, no `src`, `srcset`, `formaction` or `on*` attribute, and no `href` but a link out to an address the view was handed (below), is drawn; what is not drawn is in `refused`, with why. A view never speaks as the app's chrome. `<nav>`, `<header>`, `<footer>`, `<aside>` and `<search>` are drawn as `<div>`, and `<output>` as `<span>`. Each holds what it held and is marked `data-graview-as`, and the view's selectors for those names are read as that attribute. A `<section>` is never named, and `role` takes no landmark or notice's role. Every other role and every `aria-*` state and property is kept, so a view builds the controls a person reaches by keyboard and assistive technology — `<span role="checkbox" aria-checked="true" tabindex="0">`, a `switch`, `aria-pressed`, `aria-expanded` with `aria-controls` naming an id it drew, tabs, a radio group, a `slider` — and a headless run draws them element for element as the page does, refusing what the page refuses. `guest-sandbox --transport=open` serves a page with no content security policy, tries every way out, and finds no request leaving it in Chromium, WebKit or Firefox; and it reads a view's own controls back from each engine's accessibility tree with their states.

#### One theme for every view

Each view carried its own copy of the stylesheet, so a polished home and the record pages drifted apart. An app's brand now names what every worker view inherits, `brand.views` in a document and `Brand.views` in a declaration: `css`, a stylesheet the host draws in each view's region in a cascade layer after the view's own — the same sanitizer, the same 64,000 characters (`@graview/core/css`), so nothing in it reaches further than a view's could. Its rule wins wherever it and a view's style the same element, whatever the specificity; only a view's `!important` and a `style` attribute on the element go past it. A reset such as `*{margin:0}` overrides every view's own margins. `fonts`, faces lent to views, each a family and one file, loaded into the page from where a view's images may come from, and `motion`, `"fade"` to fade a view's drawing out and in when the record it shows changes (nothing moves where the person asked for less motion; a shared-element transition between records is not this). The brand's typeface and scheme tokens reach a view as they always did. The view is never told: the host dresses it, and dresses it again when the brand changes. `graview check` says what of the stylesheet the open kit leaves out (`brand-views-css`), and a headless run (`runWorkerViewHeadless`'s `brand`) draws it in the same layers in its `css`, so a picture of the view is dressed as the page dresses it.

A view may also declare a face of its own, an `@font-face` whose source is a `data:` font, which the host loads into the page from its bytes, under a name of the view's own. A host that lends its views only the faces it lists says `ownFaces: false` on `mountWorkerView` or on a registered worker view's definition (a draft's too), and `runWorkerViewHeadless` takes the same option. Then each such `@font-face` is refused and said once, to the view's console and to `onProblem`, naming the face and what a view is drawn in instead (`view-font-face-host`). Nothing of it is loaded, and the rest of the view's sheet is drawn as before. The faces the brand lends still draw. `sanitizeStylesheets(sheets, max, { faces: { refused: true } })` is the open kit's half of this. Without the option, a view's own faces draw as they always did.

#### A link out goes only where the view was handed

`<a href="${record.url}">` is drawn where its address is one a record the view was shown holds, as the record holds it — an `https:` page, a `mailto:`, a `tel:` — and, where the host lists origins for links (`links: { origins: ["https://nvd.nist.gov"] }` on `mountWorkerView`, a registered view's definition and a headless run), any `https:` address on one of them. The host draws it to open in a new tab, `rel="noopener noreferrer"` with no referrer, so the page is never navigated, the tab it opens has no hold on it and is told nothing of it, and it marks the link with an arrow and "(opens in a new tab)" in its accessible name. Anything else — an address the view built, `javascript:`, `data:`, `http:` — is drawn with no `href` and said once, in the view's console and to the host's problems, as a headless run says it.

Why handed, and not any `https:` address: a view reads what the seat sees and can write any string, so a link it made is a way out — `https://elsewhere.example/?d=` and whatever it read, one press away, however the link looks. An address the view was handed carries nothing the view chose but which of them it links. A list of origins is the host's choice for the place, as it is for images; a manifest cannot widen it, since the manifest is the view author's own word.

#### A worker view is a place

A worker view says what it is and what it may touch in a manifest the host enforces:

```ts
import { registerWorkerView, workerHome } from "@graview/guest/host/views";

const packages = {
  manifest: { name: "packages", title: "The packages", attach: "package", cardinality: "many",
    reads: { kinds: ["offer"], edges: ["includes"] }, acts: ["set-standing"] },
  worker: { source },
  author: "Made by Claude for Nick",
};
views: (schema, registry) => registerWorkerView(registry, packages),   // the embed's views
pages.surface("home", workerHome(frontPage));                         // a view of the home
```

A host with many views need not fetch every one's code before the page draws. `worker` may be a function answering the code — `worker: () => fetch(sourceUrl).then((r) => r.text()).then((source) => ({ source }))` — asked only when the view is first drawn, beside the worker's host, once however often it is drawn and again after it rejected. The manifest is what registers the view, as a place and in every menu, so only the places a person opens fetch their code. What arrives is judged as handed code is; code that never arrives is refused `source` ("Its code did not arrive: …") and the kind's own face is drawn.

It is handed the viewer's sight and nothing more, cut to the kind it attaches to (the members the face hands it, or every one the viewer sees) and the kinds and edges it reads: a record the viewer may not see is in none of it, and a kind it did not ask to read is not handed to it however visible. Every record's `label` is filled as the host labels it — for a frame guest too. A titled view is a named place, by its title, as a page and on the Map; whatever the registry drew for that kind before is drawn if the view fails. A view of one record (`cardinality: "one"`) is drawn above the record's own fields, which stay editable: on the scene the record drawn at full is the view and then the record's fields, each editable where an act writes it; on Pages the record's page is its heading, the view, then its facts and what can be done (FR-149). With `replaces: "page"` in its manifest it is drawn alone in their place — on the scene the view only, on Pages the view under the heading with what is wrong and what has happened — and the record is then changed only through what the view offers. A view of many (`cardinality: "many"`) with `replaces: "page"` is its kind's list page (FR-203): `/<plural>` draws it under the list's heading in place of the list, and the kind's own face if it fails; left out, the list page is the app's own, and a titled view of many is drawn at its own place only. `checkManifest` refuses `replaces` on the home's view. With `attach: "home"`, `registerWorkerView` makes it the home's own view (FR-81). That is the routed home's body — the page the app opens on, full width on a desk as on a phone (FR-136) — in place of the home the app declared, which is drawn if the view fails. `workerHome` makes it the routed face's whole home surface instead. Its props carry the app's look as a `GuestTheme` — the scheme, the accent, ground, panel, ink, muted ink and edge colors, the body, display and mono fonts and the radius — read off the region it is drawn in, with the brand's `name` and `logo` (FR-127): a `blob:` URL of the host's page the host made from the logo, or a `data:` image where the page's policy refuses `blob:` images (ChatGPT's does), so `<img src="${props.theme.logo}">` loads nothing. The host pushes again when the app's own toggle changes the scheme, whatever the system prefers, and when the brand changes, revoking the last logo's URL. `checkManifest` says what in a manifest names a kind, an edge or an act the app does not declare, and the host refuses to start such a view (`onFailure` hears `manifest`).

A view proposed is held to more than that: `checkProposedManifest` also refuses a relation it reads (`reads.edges`) whose far kind it is never handed, naming the relation and the kind to add ("\"phase-board\" reads the relation \"inPhase\", from chunk to step, and is handed no chunk, so no link of it reaches the view: add \"chunk\" to its manifest's reads.kinds."). A headless run (`runWorkerViewHeadless`, `graview view check`) is that check and refuses it `manifest`, as `mountWorkerView` does a `draft`. A relation to any kind (`to: "*"`) names no kind to add, and stays a problem said beside the drawing. A view already kept is still drawn: its page says the fault to `onProblem` as `far-kind-not-handed`, with a `key` of the view, the relation and the kind (`far-kind-not-handed:phase-board:inPhase:chunk`, `farKindKey`; kinds sorted and joined by `|` where any of several would hand it) that is the same in every version of the app while the relation joins the same kinds, so a host files it once however often it is opened; a headless run with `standing: true` judges a kept view so, and lists the fault among its problems with the same `key`, as `graview view check --standing` does.

#### Writes that cannot leak

A view runs for every member with that member's sight, and its author is not the member, so the danger is a view reading what this viewer may see and writing it where somebody else may. An act must be named in the manifest. Where the app's sight is total — no sight is declared, or every kind is seen whole by everybody, no kind links another app's records or is kept by the host, and the view reads no conversation (`sightIsTotal`) — an act the view asks for from its code applies with its arguments as given. Otherwise it applies only from a press the host itself saw:

```html
<fieldset>
  <input name="summary" placeholder="What it is">
  <button data-act="set-summary" data-record="package:start">Say it</button>
</fieldset>
```

A trusted click on an element with `data-act` is judged and applied in the click's own handler, before the view hears of it (it hears `pressed`). Its arguments come only from the record the element is bound to (`data-record`, one the view was shown), the manifest's constants for the act (`{ act, as, constants }`), and the fields in the press's `fieldset` the host read itself — each one the viewer's: its last change a trusted `input`, and nothing the view wrote in it since. A field the view filled is the view's until the viewer empties it; a `change` a browser raises when such a field loses focus is not typing; a view that says back what a field shows, or empties it, takes nothing away. Either way an act is applied as the viewer, `via: "view:<name>"`, within the view's allowance, and undoable.

A slider, a number and a date in a press's `fieldset` run over the range the act's argument declares, where sight is not total: the host draws `min`, `max` and `step` from the field's own in the declaration, whatever the view drew, and a date keeps none but today. So say the range on the field (`"score": { "type": "integer", "min": 0, "max": 10 }`) and draw the view over the same; `graview view check` says where the two differ. With one end declared, a slider runs on from it. A press that carries a slider shows the person the act and its number in the host's dialog, and applies once they confirm it.

A view cannot fill a field, so to offer a record's own text to change — a three-thousand-character draft — it asks the host to (FR-150):

```html
<fieldset data-record="deliverable:email">
  <textarea name="draft" data-prefill="draft"></textarea>
  <button data-act="set-draft">Save the draft</button>
</fieldset>
```

After each batch the view draws, the host fills an empty `input` or `textarea` whose `data-prefill` and `name` name the same field with that field of its bound record (`data-record` on it or around it, else the one record the acts in its `fieldset` are bound to), read through the viewer's sight, whole and with its line breaks — when the record is one the view was shown, and an act in the `fieldset` is named in the manifest, is done to that record, takes the field, writes it (its `writes`, or, declaring none, an argument named like the field), writes no other record's fields, and may be run there by this viewer (`store.permits`). Otherwise the field stays empty; a seat that may not write the field is never handed it to edit. The value filled is the viewer's, as if typed, and what they type after it is theirs; but a press carries it only to an act that writes that field of that record, and any other press carrying it is refused `untyped`. A field the view drew words into, or writes into after the host filled it, is the view's, as ever. Nothing leaks by it: the value is a field of a record the view was already shown, and it can only be saved back where it came from, by an act the viewer may run there.

A field can save itself as the viewer types, with no button (FR-191): it carries its act, and says when it saves.

```html
<fieldset data-record="call:todd">
  <textarea name="notes" data-prefill="notes" data-act="save-notes"
            data-save="input" data-debounce="1500"></textarea>
</fieldset>
```

With `data-save="input"` the viewer's typing (a trusted `input`) saves it once they pause for `data-debounce` milliseconds — 1 000 when it is left out, held to 250–10 000 — and leaving the field (its trusted `change`) saves at once what was still waiting, as does the view going away; `data-save="change"` saves on the `change` alone. A save is a press in every way but the click: the act is the field's own `data-act`, its record and its `fieldset`'s fields are read as a press reads them, and it is held to the same rules. A click into the field is not a press. The view's code holds nothing and can start nothing; it hears what became of each act a press or a save asked for as an `acted` event on the bound element — `graview.on("acted", "textarea", (event) => …)`, with `event.pressed` holding `as`, `ok`, and `reason` and `message` when it was refused — so it can say "Saving…" on `input` and "Saved" on `acted`. A headless run says when a field's `data-save` would save nothing: no `data-act`, no `name`, outside a `fieldset` bound to a record, or a `data-debounce` it does not read.

#### Links stay in the app

A worker view links to a record or a named place of this app, or out to an address it was handed, and nowhere else. `<a data-record="offer:coaching">` and `<a data-place="the-packages">` are made links by the host — focusable, a link to assistive technology — and followed by it on a press or Enter, to a record the viewer may see or a place the app has. `graview.navigate("offer:coaching")` and `graview.navigate({ place: "the-packages" })` are held to the same. A bare string is a record the viewer may see first, then a place by that slug, so `graview.navigate("the-packages")` goes to the place. The Scene and the home are places by name too (FR-235): `data-place="overview"` goes to the Map (the Scene's overview) and `data-place="home"` to the front page, on every face; a kind's list by its slug. What a view may name is one vocabulary, `placeNamesOf` on `@graview/core/navigate`, read alike by the headless check and the page. A destination that is neither goes nowhere and says why — in the view's console, and to the host's problems (the onProblem option on `mountWorkerView` and on a registered view's definition) — naming the places there are. The props list the app's places (`places`, each with its slug and title). On the Scene's own face a record is focused and chosen and a place is drawn; on the routed face each goes to its own address — through `useGoTo` in `@graview/react`, which the routed face provides — and an `<a data-record>` or `<a data-place>` carries that address as its `href` (`GoTo.href`, or the address option on `mountWorkerView`): a plain click, a tap and Enter are followed in the app, and a click with Cmd, Ctrl or Shift, or a middle click, opens it as the browser opens any link. Where there is no address (the scene), the host gives the link the keyboard and a link's role instead. The kit's `gv-link` keeps `links.origins`: it is the kit's one deliberate way out, to the origins a host lists, and an open-kit view has none.

#### A view of many is told the cut, and may ask for more

A worker view is handed at most `limits.records` records at once (its own kind's members and every record of the kinds it reads, in the order it is handed them; 20,000 by default, as many as an app holds by default), and every view's props say how that stands:

```ts
props.total; // { count: 2340, exact: true }: what the seat's sight holds; exact: false where count is "at least"
props.cut;   // true: fewer were handed than that
props.asOf;  // the seq of the app's log what it was handed is as of
props.more;  // a cursor for the next page, where one is left
```

`exact` is false where the host holds only the first of a kind's records (a kind its host keeps, whose window was cut): there `cut` is true and no `more` is offered. Where `more` is there, `await graview.more()` (or `graview.more(cursor)`) answers the next page, at most `limits.moreRecords` (500 by default) records, read as the seat sees the app now, through the same sight as the first page: `{ nodes, edges, total, cut, asOf, more?, moved? }`, with the `choices`, `occurrences`, `cites` and `linked` of its records. `moved: true` says the app changed since the cursor was handed, and the page is as of the new `props.asOf` seq: a record that did not change is never repeated or skipped. A cursor is minted by the view's host for that view and its seat, and kept nowhere else; one it did not mint, one too old, or one minted for another seat is refused, the promise rejecting with the sentence. Each page asked for stays handed, so the next push hands them all. A view that never asks draws as it did. A frame guest is told `props.total`, `props.cut` and `props.asOf` of what its face handed it; a headless run hands no page after its props.

#### A view's own place, kept in the address

A view that has tabs, opens a record's detail in itself or searches keeps where it is in one short string of its own, and the host keeps that string in the page's address:

```js
// Which tab shows is the view's place. It draws from props.here alone.
graview.onProps((props) => {
  const tab = props.here === "members" ? "members" : "overview";
  graview.render(graview.html`
    <div role="tablist" aria-label="What to show">
      <button role="tab" id="overview" aria-selected="${tab === "overview" ? "true" : "false"}">Overview</button>
      <button role="tab" id="members" aria-selected="${tab === "members" ? "true" : "false"}">Members</button>
    </div>
    <p>${tab === "members" ? "The members" : "The overview"}</p>`);
});
// A new entry in the browser's history: Back returns to the tab before.
graview.on("click", "[role=tab]", (event) => graview.here(event.element.id === "overview" ? null : event.element.id));
```

`graview.here(value)` writes the string as a new entry in the browser's history, and `graview.here(value, { replace: true })` writes it in place, for what changes as a person types; `null` keeps none. The host hands it back as `props.here` on every push: after the call, on first load, after Back and Forward, after a reload and from a link somebody copied. So a view draws from `props.here` and keeps no copy beside it, and Back needs no code of its own.

A new entry follows something a person did in the view: a click, a key, something typed or dropped allows one, so one press is one entry. `graview.here(value)` called with nothing done since the last new entry (a second time in one handler, on a timer, on the first push to choose a default tab) is written in place, so a view cannot fill a person's history and Back is never held on its page by entries nobody made.

A place does not begin with `~`: that is the host's own mark, which it writes before the place of a view read as its seat and takes off before handing it back, so a view in an app where some records are read only by some members finds its place as it wrote it. A host that compares the address word with a place it knows reads past a leading `~`.

On the routed face the string is the address word `view.here` (`VIEW_HERE`, `@graview/pages`): `/?view.here=members`, and `index.html#/?view.here=members` where the route is in the fragment (`PagesApp`'s `hash`, a page shipped as one file). An embed whose host keeps the address (memory routing) is told it in `onNavigate`, as any other step. The rest of the address stays as it was. The view is the same view through all of it: one worker, pushed again, never drawn anew. A jump within the view (`<a href="#eras">`) still scrolls and adds no entry.

The host stores and returns the string and reads nothing in it. It is at most 512 bytes (`HERE_MOST_BYTES`, `@graview/guest/host/views`): an id, a word, a few typed characters, never a record's text, since an address is copied, logged and sent. A value that is no string, is longer, or holds half a character (a surrogate without its pair, which no address carries) is not kept, the view's console says why, and the host's problems say `place-not-kept`. A string in the address is whatever somebody typed there, so read it as a guess: an unknown tab is the first tab, an id the viewer may not see opens nothing. A browser allows a page only so many writes to its history, so writes made faster than a few a second are handed back to the view at once and written to the address shortly after, the last one winning. What waits is written before the face steps to another page or back through its history, and as the page is left for another site or closed, so the entry left behind says what was last typed. The browser's own Back or reload pressed within that half second finds the address a few letters behind.

A search box drawn from `props.here` (`<input value="${q}">`, written in place on `input`) loses no letter to fast typing. A view is never handed a place older than the one it last asked for: until the host has heard its latest ask, its runtime hands it its own. And in a view that keeps its place, a drawing made before the view heard the person's last keystroke in a field leaves what that field holds: the field's value is the person's until a drawing comes that the view made after hearing what they typed, and the view's from then on. A view that never calls `graview.here` has its fields drawn as they always were.

Only the view drawn as its page's own keeps its place in the address: a home (`workerHome`), a kind's list, a record's page, a place. A card, a row, a preview, a draft, a view on the Scene and one mounted by hand with no `here` option are handed their place back the same way and keep it only for as long as they are drawn, and so is a view drawn beside the page's own (the address holds one view's place). A host that mounts views by hand and has an address lends it with `mountWorkerView`'s `here` option, and calls the view's `update()` whenever that address moves, its own write included; a face of its own provides `ViewHereContext` (`@graview/react`), whose `value` says what was set from the moment `set` returns. A view that never calls `graview.here` is handed no `here`, and its page's address and history are as they were. A headless run hands a place back as the page does, and `graview view check --here members` runs a view at one.

#### A record's video, and the full-screen viewer

A worker view may not draw `<video>` (it fetches) or cover the app (`position: fixed`, the top layer), and is never handed the host's path to a file. So it names what it wants and the host draws it, from the records the view was last shown, for a view whose manifest says `pictures`:

```html
<graview-video data-record="moment:dusk" data-field="clip"></graview-video>
<button data-lightbox data-record="moment:dusk" data-field="photos" data-index="1">See it full screen</button>
```

In a `<graview-video>` (the open kit's one element the host draws for a view: it names a file and holds nothing) the host plays that record's video in a shadow root of its own — the poster first, the browser's own controls, `preload="metadata"`, captions where the value carries them, sized from the value — fetched where the host serves files (`file`, else the page's `files.src`). The view's stylesheet sizes the box and reaches nothing inside it, and the view hears nothing pressed there. A viewer's own press (a click, or Enter or Space on what is not a button) on a `data-lightbox` element opens the host's full-screen viewer for that picture or video: a modal dialog over the app, closed by Escape or its Close button, with the keyboard given back to what opened it. The view's code cannot open it. A record the view was not shown, a field that holds no such file, or a view without `pictures` draws nothing and says why, in the view's console and to the host's problems. A video is handed to the view as its facts (`name`, `type`, `bytes`, `width`, `height`, `caption`, `duration`, and `poster: true` where it has one), never an address; a headless run says a placed video as "The waves at dusk, a 45-second video". A frame guest places none: its frame is another origin.

A video plays as a hero background (Roadmap f-video-hero) where the view asks for one:

```html
<graview-video autoplay cover data-record="moment:dusk" data-field="clip"></graview-video>
```

`autoplay` is muted, looping, inline and without controls — autoplay without muted never plays, so the one word means all of it — and `cover` fills the box the view sized (`object-fit: cover`; the view's stylesheet rounds and clips the box). Where the person asked for less motion (`prefers-reduced-motion: reduce`) the background stands still at its poster, fetching only its metadata, and is let go when they stop asking. The host draws a Pause and Play button over its corner, which the keyboard reaches; a person's pause holds, and their Play plays even where they asked for less motion. The source, the poster and the controls stay the host's: `src`, `poster` and `controls` on a `<graview-video>` are refused. A headless run's description carries `videos`, one per placed `<graview-video>` — the record and field, what it shows, its `source` (the media type), its `duration`, whether it has a `poster`, `autoplay` and `cover`, and `playable`: a source every browser plays (MP4, WebM or Ogg, what a host's upload transcodes to) with a poster to stand at, with `why` when it is not — so an agent confirms a hero plays without opening a browser; `placeText` says each in one line under "Videos:".

##### The app's reel

A host that keeps one video for the whole app — the reel its share preview plays — hands it as `reel` (an `AppVideo`: `href`, `poster`, `duration`, `playable`, and optionally `type`, `name`, `caption`, `captions`, `width`, `height`) to `mountWorkerView`, `GraviewProvider`, the Shell, the routed face, `mount` or `<Embed>`, and to a headless run; `mountGuestView` takes it too, for a frame guest's facts alone. A view plays it without naming any address:

```html
<graview-video data-app="reel" autoplay cover></graview-video>
```

The view reads its facts in `props.theme.reel` — `{ name, caption, type, duration, poster, playable, width, height, aspect }`, never `href`, `poster` or `captions` — and they are pushed again when the host hands another. It is the app's, not a record's, so a view whose manifest asks for no pictures places it too. With no reel handed, the element draws nothing and `onProblem` says why; a headless run says the same among its problems, and lists a reel it plays in `videos` with `app: "reel"` in place of `record` and `field`.

##### A video on YouTube or Vimeo

A view names the video, by provider and id or by its watch address, and the host draws all of it (HQ f-view-video-embeds):

```html
<graview-video data-provider="youtube" data-video="dQw4w9WgXcQ" data-start="1m30s" title="The keynote" poster="${talk.photo.src}"></graview-video>
<graview-video data-watch="${talk.link}" title="${talk.label}"></graview-video>
```

The providers are a closed list (`EMBED_PROVIDERS`: YouTube's no-cookie player and Vimeo's). What the view says is read down to a checked id — an unlisted Vimeo video's key after a slash — and whole seconds to start at, and the host builds the only address the player may have (`https://www.youtube-nocookie.com/embed/<id>`, `https://player.vimeo.com/video/<id>`); the rest of a watch address is dropped. Anything else draws nothing and is said to `onProblem` as `embed-refused`, and by a headless run among its problems with the same `code`.

A poster and a play button stand first: the host's own ground with the `title`, or `poster`, a picture the view may draw already, judged as an `<img src>` is. Nothing is asked of the provider until a person presses play. Then the player is a sandboxed frame (its scripts and its own storage) in the box the poster stood in, `data-shape` `16:9` (a Short `9:16`), `4:3`, `1:1` or `9:16`, so nothing moves; it is told the page's origin alone, which YouTube's player needs. It plays on across the view's redraws, and goes back to its poster when another plays, or when it is hidden or off the page. A link out stands below it throughout, and printed it is the poster and the address. In the Scene's card it is the poster and the link.

A host serves its page with a `frame-src` that lists the origin its frame views come from and the two players' (`frame-src https://views.example https://www.youtube-nocookie.com https://player.vimeo.com`, `EMBED_ORIGINS`), and no wider: it is what says which addresses load in a frame on the page; where it does not, a pressed video says so and keeps its link, and `onProblem` hears `embed-not-allowed`. `embeds: { providers: ["vimeo"] }` on `mountWorkerView`, a registered view's definition or `runWorkerViewHeadless` plays from that one alone, and `{ providers: [] }` from none: a provider turned off is drawn as its link. A headless run lists each in `videos` with `provider` and `link`. A frame guest has no `<graview-video>`; what its own document frames is its sandbox's and its own policy's to allow.

##### On its own, and several in turn

A home banner plays one highlight and moves on to the next when it ends, pressed by nobody (HQ f-view-video-autoplay-playlist):

```html
<graview-video autoplay muted loop title="Highlights" data-watch="https://youtu.be/<id> https://vimeo.com/<id>"></graview-video>
<graview-video autoplay muted data-record="moment:dusk moment:dawn" data-field="clip"></graview-video>
```

`autoplay` (with `muted`, which it always is) starts a video on YouTube or Vimeo at once, muted, where the browser's policy allows — never where the person asked for less motion, and never in the Scene's card — and leaves the keyboard where it was. A Pause and Play button of the host's stands beside its link. Several ids (`data-video`), watch addresses (`data-watch`), records (`data-record`) or one record's files (`data-index="0 1"`), apart by spaces, play in turn in the one player, 50 at most; `loop` starts the list over. One alone with `autoplay` loops: a record's clip by the browser's own loop, which never ends, and a provider's video from its start, saying `ended` each time round. A person's Pause holds across the view's redraws; where the player does not answer its API, Pause takes it back to its poster.

The view hears each end:

```js
graview.on("ended", "graview-video", (event) => {
  // event.index: which of the list ended, from 0; event.last: whether it was the last.
});
```

The host hears a provider's player through that provider's own API, posted to and from the frame on the provider's one origin: YouTube's player is asked for with `enablejsapi=1` and the page's origin. No script of a provider's is loaded by the page or the view. A video whose owner lets it play on no other site is passed over in a list, or, the last, stands as its link, and `onProblem` hears `embed-not-allowed`. A page with no origin of its own plays the list's first video but cannot hear YouTube's end. A host that frames the whole app lets that frame autoplay (`allow="autoplay; fullscreen; encrypted-media; picture-in-picture"`).

#### Files a person drops on it

A worker view takes files a person drops on what it drew (FR-193). Its manifest says which fields files become, and it marks the element:

```html
<!-- manifest: accepts: [{ kind: "moment", field: "photo" }, { kind: "moment", field: "clip" }] -->
<section data-drop="moment" data-drop-connect="takenOn:day:saturday">Saturday</section>
```

The host owns the rest. The element is a drop target only where this seat may make that kind (and link it to the record `data-drop-connect` names, `<relation>:<record id>`, one the view was shown) and the page's host's `files` take what the fields hold; anywhere else it is no target, and a drop there is the browser's. While files are dragged over it the host draws it with an outline of its own and says what dropping does in a status of its own; on a coarse pointer the same element is a tap that opens the picker, asking for what the fields take, and Enter or Space on it does the same. Each file goes to the field its type fits (a picture to an image field, a video to a video field, else a file field), is held to the kinds and the size the host's files take, and is stored through `files.upload`; what was refused is said, a sentence a file. `data-drop-field` narrows a target to one of its kind's accepted fields.

A view that does not hear `drop` gets a record of the kind per file, its file on its field, linked as `data-drop-connect` says — by an act on the dropped-on record that makes one linked, where the app has one, else the act that makes the kind and the relation's connect, naming the record just made with `{ $made: n }` — all in one change one undo takes back. A view that hears it is told once, and makes what it will:

```js
graview.on("drop", "[data-drop]", (event) => {
  // event.files: [{ href, name, type, bytes, width, height, poster, duration, at, field }]; event.refused: sentences.
  graview.act("add-moment-to-day", event.files.map((file) => ({ id: "day:saturday", [file.field]: file })));
});
```

`graview.act(name, [args, …])` runs several of one act as one change. An act's argument takes a file only as the host handed it — in a drop, or on a record the view was shown — and it goes as the host kept it; any other `href` is refused `malformed`. Where sight is not total, an act from the view's code applies only from a press, as ever, except one whose every argument is a drop's file, the record the drop was bound to (its `data-drop-connect`, or the `data-record` it was drawn in), or a record the same change makes — and each dropped file goes in one act, once. A headless run says a `data-drop` its manifest does not accept, and a `data-drop-connect` that names no record the view was shown.

Every event a view hears is `{ type, target, element }` and what that event carries: `value` and `checked` (`input`, `change`), `key` (`keydown`), `pressed` (a press on `data-act`, and `acted`), `files` and `refused` (`drop`), and a gesture's fields (`wheel`, `drag`, `pinch`).

#### A wheel, a drag and a pinch

A view whose manifest says `gestures: true` hears a wheel, a drag and a pinch over what it listens on — a map it pans and zooms, a timeline it scrubs:

```js
graview.on("wheel", ".map", (e) => zoom(e.x, e.y, Math.exp(-e.deltaY / 500)));
graview.on("pinch", ".map", (e) => zoom(e.x, e.y, e.scale));
graview.on("drag", ".map", (e) => e.phase !== "start" && pan(e.dx, e.dy));
```

Each carries where the pointer is, `x` and `y` in CSS pixels from the top left of the element the selector matched, and that element's `width` and `height`, since a worker has no layout to ask. A `wheel` has `deltaX`, `deltaY`, `deltaMode`, `ctrlKey` and `metaKey`. A `drag` — `pointerdown`, `pointermove`, `pointerup` on what it listens on, the pointer captured there — has `phase` (`start`, `move`, `end`), `pointerId`, `button`, `pressure`, and `dx` and `dy` since the view last heard of that pointer. A `pinch` — Safari's `gesturestart`, `gesturechange` and `gestureend`, or a trackpad's pinch, which every engine says as a wheel with Control held — has `phase` (`start`, `change`, `end`), `scale`, the factor since the view last heard, and `rotation` in degrees. A Control-wheel goes as a `pinch` where the view listens for one there, and as a `wheel` with `ctrlKey` where it does not.

The host sends at most one of each an animation frame, the deltas between summed (a pinch's scale multiplied); a drag's start and end go at once. It takes a wheel and a gesture from the page (`preventDefault`) only over an element the view listens on for it, so the page scrolls and zooms everywhere else, and a view that did not opt in changes nothing about the page at all. A drag takes nothing: a view that drags on a phone says `touch-action: none` in its stylesheet. The runtime tells the host where it listens (`{ type: "gestures", bound: [{ event, selector }] }`) whenever that moves; the host fetches its gestures only for a view that opted in and listens for one. A view that listens for a gesture without the flag is told in its console, and its headless run says so, as it says a flag with nothing to hear.

#### What the host page allows

A worker guest, on the kit or the open kit, starts from a `blob:` URL the host makes of its script. The page's Content-Security-Policy has to allow that, and an open-kit view's stylesheet:

```text
worker-src blob:; style-src 'unsafe-inline'
```

With no `worker-src`, the browser reads `script-src` instead (and `default-src` with neither), so a page that says `script-src 'self'` and no `worker-src` refuses every view. Nothing else is needed for the worker: it runs none of the page's scripts and has no network to allow. An open-kit view's stylesheet is a `<style>` in its region's shadow root, and the kit's CSS one in the page's head, hence `style-src 'unsafe-inline'`. An image a view draws is a `data:` image or a `blob:` of the page's own, so `img-src data: blob:` if views draw images.

A page that refuses the worker is told so. Chromium and WebKit throw from `new Worker` and Firefox fires `error` on it. Either way `onFailure` hears `start` once for each view, with a sentence naming the directive (`it needs worker-src blob:`). The plain face is drawn in the view's place, and the page's console is told once however many views it refuses. `start` is also a worker that failed before it said ready, or was not ready in `limits.readyMs` (5 000 by default). Each runtime says ready before a line of the view runs, so a worker with no ready never started. `silent` is a worker that said ready and then stopped answering. `registerWorkerView` takes `onFailure` too, for a host that reports it.

A host that will not allow `blob:` serves each view's whole script from its own origin under `worker-src 'self'`, and passes `worker: { url }`:

```ts
import { checkViewSource, viewScript } from "@graview/guest/host/views";

// On the server: the runtime, then the view, as the host would have made it.
if (checkViewSource(source).length === 0) serve(`/views/${name}.js`, await viewScript(source));
// On the page:
mountWorkerView(element, { manifest, worker: { url: `/views/${name}.js` }, store, principal });
```

The server checks the source then, since the page never holds its text, and `maxSourceBytes` is the server's to keep. A kit guest takes `worker: { url }` the same way. `guest-sandbox --transport=limits` serves all three pages in Chromium, WebKit and Firefox: the policy above draws, a page without it reports `start` once a view, and the served script draws under `worker-src 'self'`.

#### Limits, and what is drawn in a view's place

The host caps a view's code (`maxSourceBytes`, 256 000 by default), the messages it sends (`messages` in `messageWindowMs`, 120 a second) and the time it takes over each push of what it is shown (`pushMs`, 1 000 ms: the view's listeners as its runtime times them, and the wait for the runtime to say it drew, as the host times it), beside the heartbeat's `silentMs`, and the page's own time drawing what the view sends (`drawMs`, 100 ms of any second). Past any of them the worker is terminated, the plain face of what the view was shown — its title and each record by its label, drawn by the host — is drawn in the region, and `onFailure` hears why: `source`, `flood`, `slow`, `silent`, `error` (it threw before it drew), `start` (it never started) or `manifest`, with a sentence saying it, once. A host draws its own in its place with `fallback`; the React registrations draw whatever the registry drew for the kind before.

A view that draws too much is not stopped. Past the nodes it may draw at once (`maxNodes`, 25 000 by default, every element and text counted) what it drew stays drawn and usable, what it drew past them is left out, and a notice above it says the view is too large to show in full; `onProblem` hears `view-too-large`. The notice goes once everything the view draws fits again. What keeps a large view from holding the page up is its time.

The time budgets fit the device. `pushMs` and `drawMs` are what a fast device is held to: the page measures how long its first view's worker took to start — from `new Worker` to its runtime's ready, which is the device making a thread and parsing and running the runtime — once, and keeps it. Every view on the page is given its base times that pace: 1 for a start of 60 ms or under (a laptop keeps today's guard), rising to a ceiling of 4 for a start of 240 ms or more, so a car's browser that draws a home view in two seconds keeps it where it fell back before. A host's own numbers scale the same way and never past four times; the counts — `messages`, `maxNodes`, `maxSourceBytes` — never scale, so a flood is a flood on any device. The sentence a stopped view is given names the budget it was actually held to ("It took longer than 2,400 ms…"), `pace` on the mounted view says the page's pace once its worker is ready, and the page keeps whatever it shows — the drawing before, or nothing — until the view draws or that budget runs out; nothing is drawn in its place and then swapped. The headless runner's `pushMs` is the server's and stays fixed. A start the network slowed — `worker: { url }` answered late — reads as a slow device too; a view on a slow link gets a slow device's time, and no more of anything else.

A view's first drawing — what it sends before it has answered its first push, however long the host takes to draw it — may take `drawMs` times the ceiling whatever the pace, as on the slowest device: the pace is read off the worker's thread, and the page's main thread, which draws, can be slower than that start says. It has a budget of its own, so what it spent is not charged to what the view draws next, which is held to `drawMs` as fitted. A view that waits for something before it first draws has answered by then, and has no such allowance. A first drawing past the ceiling's budget is stopped as slow, its sentence naming that budget.

What is left: work a view schedules with timers between pushes is not timed per push. A view that busies its own worker for just under `silentMs`, answers the heartbeat, and does it again can hold a core of the reader's machine for as long as it is shown. That is the worker's thread, not the page's; the page stays responsive.

#### A page left and gone back to

A view registered with `registerWorkerView`, `workerHome` or `guestView` and drawn as a page of its own is kept as its page is left and put back as it is gone back to, before the page is painted: no new worker, and nothing asked of the host again. What the person typed and where it was scrolled are as they were. What changed meanwhile is pushed and drawn in place; a press made before that is drawn waits for it, and is applied only where its control still asks for the same thing.

The provider keeps at most six, for five minutes after each page was left, in memory alone. One is taken back only for the same definition, store and seat, and every one is let go as the store, the seat, the registry or being signed in changes and as the provider goes. One is let go of by itself where it fails and where a record it shows is no longer its seat's to see, and a view is drawn anew where anything it stood with would not be handed to it now. While its page is away the view is handed nothing (a frame is kept up), an act it asks for and a value it would keep are refused, and a navigate of its goes nowhere. A draft, a preview on the Scene and a view that has not drawn are not kept.

A face says which view is its page's own (`PageOfItsOwn`, the routed face and the one face do); a row, a card or a panel is never kept. A frame is kept only where its host says it may be (`guestView({ keeps: true })`), since its document runs on out of sight, and where the browser can move one without loading it again (`Element.moveBefore`: Chrome 133, Firefox 144); elsewhere it is loaded again. A kept frame is told it is off the page and back (`{ type: "away", away }` over its port): the client pauses the `<video>` and `<audio>` in its document that are playing and plays them again on return, and the guest's code hears both, for a sound of its own making (Web Audio, a `new Audio()` never put in the document, media in a shadow root):

```ts
guest.onAway((away) => (away ? music.suspend() : music.resume()));
```

What a view keeps (`graview.mine`) is kept per viewer, by the view's name, and never reaches another person. A view that names acts, files it accepts or a deck, in an app where every member sees every record, keeps its values there under `<name>:apart`, apart from those it keeps under `<name>` anywhere else: they are one viewer's own like any other. So such a view begins with its defaults the first time it is drawn on this version, as on a first visit. A host's store takes a name of up to 69 characters: lower-case letters, digits, hyphens and that colon.

A host that mounts views by hand has the same in `rest` and `wake` on what `mountWorkerView` and `mountGuestView` answer. A first visit waits for the view's code and for what its host keeps for the viewer (`graview.mine`). Both are fetched ahead where a person comes to a link or a bar place by a pointer, a finger or the keyboard, and the code of the first four places once the page is idle: each view once, at most 24 a page, only what the seat may go to, and nothing where the browser says to save data. Nothing of the view runs ahead of its page.

#### What a view's host says went wrong, by a code

Every problem a view's host reports is a sentence for a person and, beside it, what it is: `onProblem(said, { code, part })` on `mountWorkerView`, a registered worker view's definition, `mountGuestView` and `guestView`, and `onHeld(said, height, { code })` on `createGuestHost`. A frame guest's navigate that goes nowhere is told to `onLost` as before, and to `onProblem` as `link-goes-nowhere`. Count problems by `code`, never by the words: a sentence may be reworded in any version, a code may not, and a new kind of problem gets a new one. `part` names the part for `part-failed`. `key`, where a problem has one, names that one fault the same in every version of the app — for `far-kind-not-handed`, the view, the relation and the kind — so a host files a standing fault once. The list is `VIEW_PROBLEM_CODES` (with the types `ViewProblemCode` and `ViewProblem`), exported from `@graview/guest/host/frame`, `/host/worker` and `/host/views` (the types also from `/host`):

| Code | What went wrong |
| --- | --- |
| `part-failed` | A part (`graview.part`) threw or took too long; its note is drawn in its place. |
| `held-by-growth-guard` | A frame guest grew only with its own frame, and is held at a height. |
| `taller-than-allowed` | A frame guest asked to be taller than its host allows (`limits.maxHeight`), and is drawn at that height. |
| `far-kind-not-handed` | A relation the view reads joins a kind its manifest never hands it. |
| `views-stylesheet-draws-nothing` | The app's stylesheet for its views draws nothing in the open kit. |
| `face-not-lent` | A face the app lends its views is not lent: past the most, a name it may not take, or from nowhere this host serves faces. |
| `face-not-loaded` | A lent face's file failed, is too large, or is not a font. |
| `face-late` | A face lent to a frame did not arrive in time; the frame is drawn without it until it does. |
| `face-several-files` | One name is lent from several files; this says which draws. |
| `own-face-refused` | A face the view's own stylesheet declares was refused by the open kit. |
| `own-face-not-loaded` | A face the view's own stylesheet declares could not be read as a font. |
| `picture-left-out` | A picture on a record the view is handed was left out: too heavy, past the most, or not loaded. |
| `pictures-over-budget` | The pictures the view chose come to more than it is handed in one draw (12,000,000 bytes by default): in a worker view, those in sight past it wait for room; in a frame, those past it are left out. A headless run says it once, naming them (`problems`, and `audit.pictures`). |
| `picture-thumb-unsound` | The thumb the host asked pictures be made at is no sound one. |
| `image-refused` | An image the view drew by address was refused. |
| `link-refused` | A link out the view drew goes nowhere it was handed or the host lists. |
| `link-goes-nowhere` | A link or `graview.navigate` names no record the viewer sees and no place. |
| `jump-goes-nowhere` | A jump within the view names no element it drew. |
| `file-link-goes-nowhere` | A file link is not followed: it is not an `<a>`, names no record the view was shown, or names no field holding a file. |
| `media-not-drawn` | A record's video or the full-screen viewer is not drawn. |
| `embed-refused` | A video on a provider the view named is refused: a provider not on the list, or no id of a video. |
| `embed-not-allowed` | The page's policy allows no frame from the provider's player, so the video's link stands alone. |
| `drop-not-offered` | A drop target the view drew is not offered. |
| `gestures-not-declared` | The view listens for a gesture its manifest does not say it hears. |
| `press-refused` | A press was refused, and the note beside it could not be drawn. |
| `viewer-state-refused` | What the view keeps for its viewer (`graview.mine`) could not be read or kept. |
| `place-not-kept` | The place the view asked to keep in the address (`graview.here`) was refused: no string, or longer than a place may be. |
| `host-part-not-loaded` | A part of the host the view needs (its player, its drop, its jumps) could not be loaded. |
| `view-too-large` | The view drew more than `maxNodes` at once: what fits stays drawn, the rest is left out, and a notice above it says so until it fits again. |
| `webgl-not-drawn` | A frame asked for a WebGL context and the browser gave none: where its manifest names a `poster`, that still is drawn in its place. |

#### A view with no build

A view is handed over as its plain source, `{ source }`: one script against the `graview` global, with no imports, no bundler and no copy of the protocol. The host puts the view's runtime in front of it — Remote DOM's polyfill, the hardening, the channel and the global, which the host holds as one classic script and fetches only when it first starts a view — and runs both as one strict classic worker. A module worker is not an option: a `blob:` one is refused in an opaque origin. The hardened worker has no `eval`, no function constructor and no `importScripts`, so the one way left to load code is `import()`, which is syntax: a source whose text says `import` anywhere, even in a string or a comment, is refused before it runs (`checkViewSource` says why), and so is one that exports. `{ script }` still takes a whole worker script built against `@graview/guest/worker/view`. How to write one — the manifest, what may be drawn, the theme's tokens, the write rules, links and limits, with a list lens and a home worked through — is the `graview-worker-view` skill (`graview skills install`).

#### Run a view headless, and say what it drew

Before a view is applied, a host can run it once with no network and no DOM, against one member's sight, and be told what it drew in the words `describePlace` says a place in (`@graview/core/describe`): its headings, text, figures and fields, and its lists with each record's title and what its row or card says. Or it is told why the view will not do.

```ts
import { runWorkerViewHeadless } from "@graview/guest/headless";

const result = await runWorkerViewHeadless({ manifest, source, store, principal, run });
if (result.ok) say(result.description.text);       // "The packages (/places/the-packages) — as partner …"
else say(result.reason, result.detail);            // "act": It asks for the act "buy", which its manifest does not name.
```

The reasons are the page's (`source`, `manifest`, `error`, `nodes`, `flood`, `slow`; never the page's `start`, as nothing is started in a worker) and three of a headless run's own: `refused`, the isolate could not be hardened or something called the script's entry before the host did; `act`, an act asked for from the view's code or bound to a press (`data-act`) that its manifest does not name; and `isolate`, the host's isolate could not run it. Nothing is applied: an act the view asks for is written down in the transcript and answered with a refusal.

Hand a run what the live page is handed, so it judges images as the page does: `images` (the `https:` origins listed), `asset` (where the app's own images live: the path `add_image` answers is drawn, and so is that path under the app's base or by `origin`'s address for it) and `origin` (the page's origin). Nothing is loaded in a run. A view whose manifest asks for `pictures` is handed each picture with a stand-in `src`, a blank image, so its `<img>` is drawn and judged as it will be once the page has the bytes. The page draws a picture it handed at any size, as handed; one it would leave out before fetching it — heavier than the host fetches, or past the most the view said — comes with no `src` and the page's sentence in `left`, said among the problems at `pictures` (FR-192).

A worker view's pictures load as they come into sight (Graview HQ f-view-pictures-lazy). Each picture it chose is handed a `src` (and `thumb`) at once: a token of the page's own, `blob:<origin>/graview-picture-<n>`, that loads nothing and names no path. The page draws a token as a blank of the picture's size until the picture is fetched; it fetches it once an element the view drew it on is within a screen of sight (an intersection observer on what scrolls the view), draws it on that element in place, and lets it go — its address revoked, its bytes off the budget — once none is. The budget counts the pictures in sight: one in sight past it waits for room, said by `pictures-over-budget`. `data-worker-view-drawn` waits for the pictures in sight. A token stands only for a picture its view was handed; any other draws a blank. A headless run has no scroll: it reckons the budget for the pictures a desk screen (1,280 by 800) and the one below it hold, each drawn as wide as the view draws one, so a long list is not over its budget and a first screen that is, is. A frame view is handed every picture at once, as a `data:` image, and says each past its budget to `onProblem`.

A document's preview is a picture too (HQ f-file-values-carry-a-preview). Where the host made one and keeps it on the file's value (`preview: { src, thumb?, width?, height? }`, paths on the host), a view that asks for `pictures` is handed the document with `src` (and `thumb`) made from the preview's bytes, and its shape, as a picture field's is. Asking for pictures takes nothing from a document: a file that is not an image or a video comes as the record keeps it, `href` included, so a view can still hand it to an act; the preview's own path stays the host's.

A picture says its shape, so a view crops it well (HQ f-view-picture-shape). Each `GuestFile` that is a picture carries `width` and `height`, as the record says them or as the host measured the picture it hands, and `aspect`, the first over the second. It carries `cutout: true` when the picture sits on no ground of its own: a quarter of its edge transparent, or nearly all its edge one plain color. Draw such a picture whole, with `object-fit: contain`, on the view's own ground, and crop only the rest. It also carries `focus { x, y }` from 0 to 1, where the subject is, as the record keeps it. A host may work that out or a person may set it on the file value (`FileValue.focus`), and a view crops around it with `object-position: ${x * 100}% ${y * 100}%`. The record's own `cutout` wins over the host's reading of the pixels. A headless run reads no pixels, so it hands what the record says of each.

A view never runs in the host's own context. The host supplies the isolate: `run` is handed one script and one JSON string (`HeadlessPayload`), loads the script into an isolate of its choosing, calls the global it leaves (`graviewHeadless`) with the string, and hands back the string it resolves with. Nothing but text crosses. There is no default, and without a `run` the helper throws. The script is the headless runtime, then the view. It makes the isolate a worker's before the view is read: the same `graview` global over a transcript, a console that writes to it, timers that never fire, and everything outside the worker's allowlist taken from the global. Then the view's top line runs and it is pushed what it is shown, once. What it sent is judged again in the host's context, from the transcript alone, by the open kit's own renderer drawing into a tree of plain objects (`drawTranscript`, `describeDrawing`), so the isolate's word is not taken for what the view drew.

`nodeIsolate` from `@graview/guest/headless/node` is a `run` for Node: a worker thread with a heap ceiling and a context made from nothing (no `process`, `require`, `fetch` or timers; no code from strings), with a deadline that covers the microtasks the view queues. In workerd, the script is one module of a worker of its own with no outbound network, and the host's module, loaded first, keeps `Response` to answer with:

```js
// before.js
const Made = Response; export const answer = (text) => new Made(text);
// host.js
import { answer } from "./before.js"; import "./view.js";   // view.js is payload.script
const run = globalThis.graviewHeadless;
export default { async fetch(request) { return answer(await run(await request.text())); } };
```

`graview view check view.js --app app.js --manifest manifest.json --seed seed.json --roles partner` does the same from a terminal, with `nodeIsolate`.

#### Audit what a view drew

`auditView(root)` from `@graview/guest/audit` holds a drawn view to what a person on a keyboard or with a screen reader meets, and says each problem as a repair: its rule, its WCAG 2.2 criterion, how bad, where (a selector from the nearest `data-key`), a one-line fix, and `automatic` when the framework is the one to fix it rather than the view.

```ts
import { auditView } from "@graview/guest/audit";

const audit = auditView(region.shadowRoot, { clicked: ["[data-more]"] });
for (const one of audit.problems) say(`${one.rule} (WCAG ${one.wcag}) at ${one.at}: ${one.fix}`);
say(audit.skipped);                                  // what did not run here, and why
```

It is judged as the host draws it: a link, a press and a control the view drew itself take the keyboard on a page, so none is a problem, and a `<div>` the view only hears a click on (`clicked`) is. The rules a drawing alone shows run anywhere: `keyboard`, `role`, `name`, `toggle-state`, `nested-interactive`, `img-alt`, `svg-name` and `scroll-region`. The ring the keyboard shows (`focus-visible`) and text `contrast` run only where the root is in a browser that lays it out, and say how many elements they measured; elsewhere they are in `skipped`, never passed. A keyboard trap needs keys pressed, which a harness's Tab walk does (`pnpm verify a11y`). `AUDIT_RULES` lists each rule, its criterion and what it needs. On a page a worker view is drawn in, `clicked` need not be handed: the view's runtime tells its host where it hears a click, and the audit reads it off the region.

A headless run audits what it drew when asked (`runWorkerViewHeadless({ …, audit: true })` answers with `audit`), with the elements its view listens on for a click, and `graview view check … --audit` says it and fails on what the view must fix. With `--browser` the command lays what the view drew out in Chromium and runs every rule there: the ring, text contrast, and Tab from before the view through it and out. It uses the project's own Playwright, an optional peer of this package, and says what to install when there is none.

## What it exports (7)

Read off the package's own barrel, so this is what is there today.

`connectGuest`, `GUEST_PROTOCOL`, `GUEST_SANDBOX`, `isGuestReady`, `isHostHello`, `navigateRequest`, `OPAQUE_ORIGIN`

---

Guest views: somebody else's React or plain script in a sandboxed frame, or a hardened classic worker drawing a component kit, shown only what the viewer may see, able only to ask for acts the viewer's seat then applies.

The page: https://graview.dev/docs/packages/guest.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
