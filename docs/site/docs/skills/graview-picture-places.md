# graview-picture-places

`graview-picture-places` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Picture a Graview app's places honestly — wait for data-graview-drawn or onDrawn rather than a timer, open a page on a view proposed and not kept (draftView, setDraftView), and photograph places with graview preview and graview shots (--places, --view, --manifest) — and look at each picture rather than assuming a settled place is the right one.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Picture a place once it has drawn

A host that serves an app (`graview-host-page`), a chat that proposes a view, a test or a docs build all need one thing: to know when a place can be read or photographed, and to photograph it. A timer is a guess that is wrong on a slow machine and wasteful on a fast one; the embed says when it is done.

### Knowing when a place has drawn

Once the place the reader is on has drawn and settled — every part drawn on it arrived or said it did not, the fonts and images loaded, each worker view drawn or stopped (what stands in its place drawn), and nothing moving for 200 ms — the embed's root wears `data-graview-drawn` (`DRAWN_ATTRIBUTE`), its value the place's path, and `mount`'s `onDrawn(place)` is told where it is as `where()` says it (`EmbedWhere`: face, path, stop). A move to another page, stop or face takes the attribute off in the commit that moves, and the next place puts it back as it settles; a place that never stops moving is said drawn after ten seconds all the same. A worker view's region says `data-worker-view-drawn` once it has drawn what it was last shown. A React host that wants the face committed, not settled, passes `onFaceDrawn` to `<Embed>`.

Picture a place by waiting for the attribute, never a timer:

```ts
await page.waitForSelector(`[data-graview-drawn="/places/the-week"]`);
```

An inlined opening screen says the page's own words over the brand's: `splashHtml(brand, { title, kicker, fade? })`.

### A view proposed and not kept

A chat that proposes a worker view can try it headless and be told what it drew in words; to see it at a phone's width in dark it had to keep it first. `draftView` (`EmbedDraftView`) draws one for the seat at the keyboard without keeping it — its `manifest` and its `source` (or `worker`, and anything else a `WorkerViewDefinition` takes but `draft`):

```ts
mount(root, { app, remote, routing: "address", draftView: { manifest, source, author: "Proposed by Claude" } });
```

It is drawn where its manifest attaches — the home, a kind's list at the place its title names (`/places/<title>`), each record's page — under one line, "Draft — <title> · Not kept", in a group named "Draft: <title>" (`[data-graview-draft-view="<name>"]`). A kept view of the same name is the one it stands in for: it is drawn nowhere beside the draft. A draft that is stopped says why in its place rather than standing the kind's own face there. Nothing of it is kept: it is registered under no name, so the place menu offers no Hide or Delete and `keptViews` is asked nothing; the store is not written; the next page, handed no draft, has none. A host that registers one itself passes `draft: true` to `registerWorkerView`. To picture several proposals, swap them on the same page with `handle.setDraftView(next)` (`null` goes back to the app's own views): the attribute comes off and returns once the new draft has settled, and `onDrawn` is told again. The pages alone (`@graview/embed/pages`) take the same `draftView`, `onDrawn` and `setDraftView`. A framed guest view holds the attribute back until it has drawn, or until `limits.readyMs` passes. Writing the view itself is `graview-worker-view`.

### Pictures of places, with no product

`graview preview <document.json>` serves the store and Graview's own faces over a document, at the address it prints (it carries the run's key, which the page trades for a cookie; nothing but health answers without it); `graview shots <document.json> --places a,b --scheme both

--width 390,1280` photographs places to PNGs, waiting for `data-graview-drawn` before each. Both take an app declared in code as `graview check` does (`./dist/domain/app.js`): the store runs it, and the page is handed its module bundled with the project's esbuild. Both take a proposed view as `--view <view.js> --manifest <manifest.json>`, drawn as a draft where it attaches; `shots` takes its place by its title, as a kept view's (`--places "The week"`), and lists it among the places.

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
graview shots app.json --view view.js --manifest manifest.json --places "The week" --scheme both --width 390
```

`graview check` judges the declaration the pictures are of; it does not take them. Read `data-graview-drawn` before and after a move: off in the commit that moves, back with the new path. Open a draft and see its line, and reload without it and see none. Then look at every shot `graview shots` wrote, in both schemes and at a phone's width.

### What the check cannot see

- Whether the picture is the right one. `data-graview-drawn` says the place settled, not that it shows what the article or the proposal says; look at each shot.
- Whether a draft is worth keeping. Drawn is not good; the person decides.
- A place that never stops moving. It is said drawn after ten seconds all the same, so a picture of it may catch it mid-move.

---

Picture a Graview app's places honestly — wait for data-graview-drawn or onDrawn rather than a timer, open a page on a view proposed and not kept (draftView, setDraftView), and photograph places with graview preview and graview shots (--places, --view, --manifest) — and look at each picture rather than assuming a settled place is the right one.

The page: https://graview.dev/docs/skills/graview-picture-places.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
