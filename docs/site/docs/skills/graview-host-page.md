# graview-host-page

`graview-host-page` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Host a Graview app as the page itself — a service that serves it, a chat's widget, the address bar handed over, the sign-in, the host's own menu, news and files inside it, a changed app that keeps the reader's place — and picture its places honestly: wait for data-graview-drawn or onDrawn rather than a timer, open a page on a view proposed and not kept (draftView), and photograph places with graview preview and graview shots.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## The host's page: when the page is the app

`graview-embed` puts an app on somebody else's page with `mount`. This is the other end of the same call: a host whose page exists to serve the app — a service that hosts apps for strangers, a chat that draws one in a widget, a desk — and so owns the address bar, the sign-in and the news, and needs to know when what it serves can be read or pictured. **The host decides the frame; the app still decides what is in it.**

### The moves

1. **When the page IS the app, hand it the address bar.** The default, `routing: "memory"`, never touches the host's `location` or `history` — right in an article. A host whose whole page is the app passes `routing: "address"` (and `basePath: "/apps/a1/"` when it is not served at `/`), and answers every address under the base with the one page: `<base>/places/<as>`, `<base>/<plural>/<id>` and the home are the routed face's pages, pushed and reloadable. `faceAtAddress(options)` is the face an address opens on, and `addressOf(place, { basePath })` (`@graview/core`) spells a place's link. A host that keeps its own history stays on memory, hears `onNavigate(path, how)` and answers its own Back with `setPath(path)`. The one face (`graview-pages`) stands against the window, its Map at `<base>/places/overview`. A product shell of its own that shows the scene at a route mounts `face: "graview"` there with `bar: { faces: false, name: false }` and `heading: false`: no second name, no switch to Graview's own pages.
2. **In a chat's widget, let the frame be sized from the embed.** `height: "auto"` with `onIntrinsicHeight` tells the host the height to give it; `hostContext: { theme }` takes the chat's theme; `pagesBelow` swaps the scene for the pages on a phone; `remote` takes an `openRemote` store, `subscriptions` the host's Notify me (`remoteSubscriptions`), `signIn` a visitor's way in.
3. **A hosted reader sits only as who signed in.** Name members through `people` (and `setPeople`), never as `seats`, which offer "sit as somebody else". Where readers cannot save a declaration, `studio: false` — or `studio: { onApply }` to keep what it applies: return `{ ok: false, sentence, findings }` when you could not (the sentence heads its panel), `offered: true` when you decided who builds, and `place: StudioPlace`, imported, when the page is the studio and should not wait for its chunk. Where only the pages are shown, import `mount` from `@graview/embed/pages` and bundle nothing else. Hand each reader the declaration as it may see it: `declarationSeenBy(document, store, seat)` (`@graview/core/declaration-seen`) compiled, whole to whoever keeps the app. A member's change to the declaration says its seat: `by` on `editDocument`, `keepLens` and `createStudio`; a declaration handed whole is judged with `changeSetBy(before, after, seat)`, and refused while `beyond` names a part.
4. **Put the host's own furniture inside the embed, never over it.** The bar holds only the app, its pages and the person's indicator (a tile holding `avatar` or their initials, and nothing else), which opens the one menu, a card: `menu: { avatar?, app?, host?, mark?, search?, omit?, banner? }` — `app: [{ label, href }]` (or `onSelect` for a press; `items` opens Rename and Move under App settings) first in the app part's grid, a `{ builtIn: "display" }` among them placing the framework's own, `omit` dropping one; `host: { label?, card?: { label, items }, items }`: the card a section of its own, then the host's part headed by `mark`, the full logo drawn whole, with words only if `label`; `search: { at?, label, onSearch, index? }` stands last in the host's part unless `at` or `index` says otherwise; `banner: { title, body, link?, rememberAs? }` stands above every part, and once folded stays so (Activity, after History, is `omit: ["activity"]` away); `setMenu` changes it. `barActions` puts a press ("Send feedback") in the menu too; `schemeChoice`, `share` and `notifications` fill the menu's Appearance, Share and the inbox, each with a `set…` on the handle; a notification with `needs: true` stands under Needs you, and is what the bell counts. Popovers are in the top layer: no `z-index` override. `quickAsk: false` draws no quick ask (⌘K). Say the host's own news through `handle.notify({ kind: "toast" | "banner", sentence, tone, action })`, not a toast of your own fixed over the app: it floats at the app's foot, moving nothing. A History in your menu is `handle.showHistory()`, the one menu's own timeline. `onReport({ message, code?, place?, record?, version })` puts a native "Report this" on the framework's own warning and error toasts (not on yours), handing you those four and the version. `firstLook: { seen, onDone, steps }` points at the app's controls once, your `steps` naming a `FIRST_LOOK_ANCHORS` control.
5. **A changed app keeps the reader's place.** `handle.setApp(app, store)`, not a remount, keeps the face, the page and the stop, and a `label` that was the app's name takes the new name. To remount, pass `handle.where()` back as `mount(…, { at })`. **Your own pages outside any app wear the same bar**, never a copy: `mountHostBar(element, { name, mark, home, tabs: [{ label, href, current }], search: { label, onSearch }, menu })` from `@graview/embed/host-bar`, changed with `set`. `menu` is the one you hand an app, plus what only an app could say: `person` (the indicator's initials) and `notifications: { href, unread }` (one row, and the badge), both ignored inside an app, so nothing doubles. Keep its element `min-height: 48px`; `scheme: "page"` wears your tokens. The Graverse page takes it as `bar: (at) => mountHostBar(at, …)`.
6. **Start what it loads before it asks.** Each face is a chunk of its own, fetched as it is first drawn: `preload(face)` starts it beside the host's own requests, and `handle.drawn()` waits for the face to be on the page. What the face opens as it first draws, your build names in the head: `firstDrawChunks(metafile, face)` from `@graview/embed/first-draw`, as `modulepreload` links. `onError` and `onReady` tell the host failures (class and module only) and the time to the first face drawn.
7. **Serve the files you keep.** `files: { upload, maxBytes, kinds }` on `mount`; serve each as its bytes' type, `nosniff`. A page with a CSP allows the files route in `object-src`, or a record's PDF is its one line — name, type, size, Open / Download — and no box. Under a base: `assetsAt`. A page that draws frame views says `frame-src` with the one origin they are served from, beside the video players', and nothing wider. Keep smaller copies of pictures? Answer `files.picture(href, width)` with `{ src, bytes }`: a view fetches that copy to draw at `width` device pixels and its pictures budget counts `bytes`, while the full-screen viewer and downloads get the original.

### Knowing when a place has drawn, and picturing it

Waiting for `data-graview-drawn` or `onDrawn` rather than a timer, a view proposed and not kept (`draftView`), and pictures of places with `graview preview` and `graview shots` are `examples/picture-places.md`.

### A view the host keeps, in the places

The declaration names a kept view as `view:<its manifest name>` in `pages.order`, `pages.first` and `pages.primary`; the page lists it among the lists where it is ordered once `registerWorkerView` has registered it under that name. The host knows its views and the declaration does not, so it hands their manifests (`HostView`: `name`, `title`, `attach`) as `views` to `editDocument` (a title resolves: `"To do"` is written `view:to-do`), `compileDocument` (a name it does not keep is a warning; unsaid, a note), `placesOf(app, { views })` (each listed with `view`), `describePlace(…, { views })` (a titled view's `/places/<slug>` described as a view's place) and `runWorkerViewHeadless({ …, views })`, whose check then knows a link to a titled view's place; unsaid, it says such a link as a doubt, not as going nowhere. Say whether the app's link lets people in signed out as `visitors` to `compileDocument` and `checkApp`, so a grant to everyone that does not say whom it reaches is asked, and an app with no policy is told its link visitors only read. A link visitor is served the app as it is now; `Principal.seesPast` says otherwise: `graview-sight/examples/the-past-a-seat-is-served.md`. A finished HTML page is delivered as a file: `graview view push page.html

--app <address> --manifest m.json` posts it to `/api/apps/{app}/views`, which your host answers with `hostApi({ frameViews: { store, check, max } })` (`@graview/ship`): who may add a view, the size and the whole check are judged there, whatever the client checked. Serve the page with `FRAME_VIEW_HEADERS` and yours that draws it with `FRAME_VIEWS_PAGE_POLICY`, register it with `registerFrameView`, and draw your settings form from `FRAME_VIEW_OPTIONS` (`@graview/guest/host/manifest`), the list `checkFrameView` reads. The place menu's Hide on a kind's list reaches `keptViews.lens` as `{ op: "set-view-hidden", title: "<kind>", hidden }`: written into `pages.hide`, as any declared lens's is.

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
pnpm typecheck                                          # the host's options, no casts
```

Then, on the host's page: reload a deep address and land on it; press Back after the switch and come back; sign in as a member and see no "sit as" in the menu; say a notice and see it at the app's foot; change the app with `setApp` and stay on the page you were on.

### What the check cannot see

- Whether the host answers every address under its base. A route the host's server does not answer is a 404 on reload that nothing in the app can see.
- Whether the host's furniture is the right furniture. A menu of the host's links, a bar of its presses and its own news are drawn as given; whether a person finds them where they look is for a person to see.
- The host's own sign-in. `people` names who may sit; whether the person signed in is the person named is the host's to prove.

### Picture a place once it has drawn

A host that serves an app (`graview-host-page`), a chat that proposes a view, a test or a docs build all need one thing: to know when a place can be read or photographed, and to photograph it. A timer is a guess that is wrong on a slow machine and wasteful on a fast one; the embed says when it is done.

#### Knowing when a place has drawn

Once the place the reader is on has drawn and settled — every part drawn on it arrived or said it did not, the fonts and images loaded, each worker view drawn or stopped (what stands in its place drawn), and nothing moving for 200 ms — the embed's root wears `data-graview-drawn` (`DRAWN_ATTRIBUTE`), its value the place's path, and `mount`'s `onDrawn(place)` is told where it is as `where()` says it (`EmbedWhere`: face, path, stop). A move to another page, stop or face takes the attribute off in the commit that moves, and the next place puts it back as it settles; a place that never stops moving is said drawn after ten seconds all the same. A worker view's region says `data-worker-view-drawn` once it has drawn what it was last shown. A React host that wants the face committed, not settled, passes `onFaceDrawn` to `<Embed>`.

Picture a place by waiting for the attribute, never a timer:

```ts
await page.waitForSelector(`[data-graview-drawn="/places/the-week"]`);
```

An inlined opening screen says the page's own words over the brand's: `splashHtml(brand, { title, kicker, fade? })`.

#### A view proposed and not kept

A chat that proposes a worker view can try it headless and be told what it drew in words; to see it at a phone's width in dark it had to keep it first. `draftView` (`EmbedDraftView`) draws one for the seat at the keyboard without keeping it — its `manifest` and its `source` (or `worker`, and anything else a `WorkerViewDefinition` takes but `draft`):

```ts
mount(root, { app, remote, routing: "address", draftView: { manifest, source, author: "Proposed by Claude" } });
```

It is drawn where its manifest attaches — the home, a kind's list at the place its title names (`/places/<title>`), each record's page — under one line, "Draft — <title> · Not kept", in a group named "Draft: <title>" (`[data-graview-draft-view="<name>"]`). A kept view of the same name is the one it stands in for: it is drawn nowhere beside the draft. A draft that is stopped says why in its place rather than standing the kind's own face there. Nothing of it is kept: it is registered under no name, so the place menu offers no Hide or Delete and `keptViews` is asked nothing; the store is not written; the next page, handed no draft, has none. A host that registers one itself passes `draft: true` to `registerWorkerView`. To picture several proposals, swap them on the same page with `handle.setDraftView(next)` (`null` goes back to the app's own views): the attribute comes off and returns once the new draft has settled, and `onDrawn` is told again. The pages alone (`@graview/embed/pages`) take the same `draftView`, `onDrawn` and `setDraftView`. A framed guest view holds the attribute back until it has drawn, or until `limits.readyMs` passes. Writing the view itself is `graview-worker-view`.

#### Pictures of places, with no product

`graview preview <document.json>` serves the store and Graview's one face (each place's page over the app's city, as an embed draws it; `?graview-one-face=0` on its address draws the routed face instead) over a document, at the address it prints (it carries the run's key, which the page trades for a cookie; nothing but health answers without it); `graview shots <document.json> --places a,b --scheme both

--width 390,1280` photographs places to PNGs, waiting for `data-graview-drawn` before each. Both take an app declared in code as `graview check` does (`./dist/domain/app.js`): the store runs it, and the page is handed its module bundled with the project's esbuild. Both take a proposed view as `--view <view.js> --manifest <manifest.json>`, drawn as a draft where it attaches; `shots` takes its place by its title, as a kept view's (`--places "The week"`), and lists it among the places.

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
graview shots app.json --view view.js --manifest manifest.json --places "The week" --scheme both --width 390
```

`graview check` judges the declaration the pictures are of; it does not take them. Read `data-graview-drawn` before and after a move: off in the commit that moves, back with the new path. Open a draft and see its line, and reload without it and see none. Then look at every shot `graview shots` wrote, in both schemes and at a phone's width.

#### What the check cannot see

- Whether the picture is the right one. `data-graview-drawn` says the place settled, not that it shows what the article or the proposal says; look at each shot.
- Whether a draft is worth keeping. Drawn is not good; the person decides.
- A place that never stops moving. It is said drawn after ten seconds all the same, so a picture of it may catch it mid-move.

*From `examples/picture-places.md`.*

---

Host a Graview app as the page itself — a service that serves it, a chat's widget, the address bar handed over, the sign-in, the host's own menu, news and files inside it, a changed app that keeps the reader's place — and picture its places honestly: wait for data-graview-drawn or onDrawn rather than a timer, open a page on a view proposed and not kept (draftView), and photograph places with graview preview and graview shots.

The page: https://graview.dev/docs/skills/graview-host-page.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
