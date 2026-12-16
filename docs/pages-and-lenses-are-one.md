# Pages and lenses are one: the view

Status: design note for the Pages+Scene unification (Graview HQ
feature:f-page-zooms-out-to-the-city). The one face shipped in 0.2.0 as a
host option, `sceneUnderPages`, off unless a host gave it. Since
one-face-by-default (Graview HQ feature:f-one-face-by-default), it is what
a routed face that owns its page draws: a `PagesApp` handed `views` is the
one face unless its host says `sceneUnderPages: false`, and `graview
create` and the example (Things, `apps/todo`) open on it at `/`. Since
embed-one-face-in-a-box, an embedded face (`@graview/embed`) is the one
face too unless its host says `sceneUnderPages: false`: held to its box on
somebody else's page, against the window under `routing: "address"`.
Pre-1.0: no shims, no aliases. The format upgrade does the moving.

## What a person sees on the one face

On a routed face that owns its page, there is one face. A routed page is read over the Scene's own city, and one
camera moves the page itself between three levels, every step drawn, the
same element all the way:

| Level | Name on the control | What it is |
|---|---|---|
| 0 | Page | The page, the whole window under the bar. |
| 1 | Nearby | The same page as a panel (a sheet from the foot on a phone), the city beside it, a line from each part of the page that shows a record to that record's building, and a Connected list grown into its foot. |
| 2 | Map | The whole city. Every page and view of the app stands as a view on its district (a view of several kinds, or of none, on the plaza at the city's back edge). The page you came from shrinks into its own. |

- The bar (the app's name and menu, Find, the inbox, the standing, the
  person) stays fixed at the window's top at every level.
- One control at the bottom left, `Page · Nearby · Map` and a Key, says
  where you are and goes to any level. Alt+↑ and Alt+↓ move one level.
  Escape comes down a level from Nearby, and on the Map it lets go of the
  chosen view.
- A wheel with ctrl, or a pinch, scrubs between Page and Nearby on the page.
  On the Map the camera is free: it zooms toward the pointer and never
  goes down a level. Going down a level is choosing something.
- Anything chosen on the Map (a view, a building, a Find result) lands at
  Nearby for that view or record.
- The Scene's own record "drive-in" (the dark card with "Why this is here" /
  "The list it is on" tiles, the district shelf, Up and Key) is not drawn on
  this face. A record chosen in the city is its own page. What the drive-in
  showed under the record, its related records by relation, is the Connected
  list at Nearby, each row with its line. The district shelf is dropped,
  because the city's districts are the shelf.
- While the app's history is played, a building rises out of the ground as
  the scrub passes the change that made it, and sinks as it passes the one
  that removed it. It is the same element throughout, and reverses if the
  scrub turns back. Views rise and sink the same way. The timeline stands
  beside the control at every level.

## The declaration: one concept, `views`

Today a kind has derived routed pages (its list at `/<plural>`, a record at
`/<plural>/<id>`) and, separately, lenses declared as places (`lenses[]`
with a `title`, at `/places/<as>`). Both are now the same thing to the face:
each is a view that stands on the Map and comes down to Nearby and Page. The
level system and the control read the bar's places (`barPlaces`), so lists
and lenses are handled alike. Nothing is special-cased per face.

The declaration converges on one list:

```jsonc
"views": {
  "items": [
    // A kind's list: what was derived, now said (and still derived when unsaid).
    { "id": "tasks", "title": "Tasks", "of": "task", "draws": "list" },
    // What was a lens.
    { "id": "the-week", "title": "The week", "of": "task", "draws": "calendar", "options": { "range": "week" } },
    // A blocks view (what `name: "blocks"` lenses were).
    { "id": "at-a-glance", "title": "At a glance", "draws": "blocks", "options": { "blocks": [/* … */] } }
  ],
  "home": [/* unchanged */],
  "task": {/* card, row, page specs: unchanged, still by kind */}
}
```

(As shipped, `items` sits beside `home` and the kinds' own specs under
`views`, as `home` already did, rather than moving the specs under a
`kinds` key: a kind's card, row and page are not places, and leaving them
where they were keeps every format-1 view spec as it was.)

- `id` is the address word (`/places/<id>` today; `/<id>` once lists and
  views share one namespace). `of` is the kind (or kinds) it stands on in the
  city. `draws` is `list`, a shipped lens name, `blocks`, or `view:<name>`
  for a host's worker view.
- `hidden`, `export`, `create`, `arrangedBy`, `bindings` and `on` keep their
  meanings and move onto the item unchanged.
- A kind with no `list` item still gets its derived list. Only a
  `hidden: true` list item hides it, so a declaration written the old way
  keeps working through the upgrade.
- `pages.scene` / `pages.pages` (the switch's words, FR-137) go: there is no
  switch on the one face. `pages.order`, `primary`, `first` and `hide` name
  views by `id`.

## Format 2 (shipped)

`FORMAT_VERSION` is 2. In code, `defineApp({ viewItems: [...] })` is the
same list; `lenses` keeps only the untitled ones, and `pages` lost
`lists`, `scene` and `pages`. `appViews(app)` (`@graview/core`) is the
ordered list a nav reads: each kind's list (said or derived), then every
other view in `viewItems` order.

- `compileDocument` reads a format-1 document by upgrading it in memory:
  it opens unmigrated, and nothing is written back.
- A host persists the upgrade per app by one explicit call,
  `upgradeDocument(stored)` (`@graview/core/document`), keeping its
  `document` as a new version authored by the system. It is pure and
  idempotent: a format-2 document comes back as it was.
- `editDocument` upgrades the document it is handed, writes format 2,
  says so first in `said` (and names each titled place folded into a
  kind's list, where it went and that its address still lands), and
  reports `upgraded: 1`, so an edit to an unmoved app moves it.
  `upgradeDocument` answers the same folds as `folded`.
- `viewsOfDocument` and `lensViewsOfDocument` (`@graview/core`) read a
  document of an older format as it upgrades, in memory, so a host needs
  no reader of its own. `upgradeDocument` stays on
  `@graview/core/document`: it reaches no checker or compiler, but
  re-exported from `@graview/core`, which a hosted page imports up front,
  it rode into the page's first chunk, since every lazy part that upgrades
  shares its module; the page reads views through the step alone
  (`asFormat2`).
- A format-2 document that still says `pages.lists`, a titled lens,
  `pages.scene` or `pages.pages` is refused at its path
  (`pages-lists-moved`, `lens-is-a-view`,
  `pages-switch-gone`) with the item to write instead.
- The edits act on `views.items` and say its words: `add-view` writes an
  item (`draws` and `of` as the item says them; its `id` may be given; a
  retitle keeps it, so its address stands), `remove-view`,
  `set-view-hidden`, `set-view-export` and `set-view-roles` take a view by
  its `title` (and `of` where two share one) or a kind's list, `set-view`
  takes a blocks view by its `title`, and `arrange-pages` writes a list's
  filters, sort, group and `opens` onto the list item. `arrange-pages` no
  longer takes `scene`, `pages` or `overview`. These were `add-lens`,
  `remove-lens`, `set-lens-hidden`, `set-lens-export` and
  `set-lens-roles` (`lens` and `on`) before 0.3.0, renamed outright: no
  stored thing keeps an edit (a document is stored as a document, and an
  op log replays its primitives), so there is nothing to migrate.
- `of`, where a view does not say it, is the kinds its bindings name, by
  one rule (`lens-stands-on.ts`) that the upgrade and `add-view` both
  write it by.
- An item's `aliases` are older address words it answers: a blocks place
  folded into a kind's list still lands.

Held by
`packages/core/tests/document/a-format-1-document-upgrades-to-one-list-of-views.test.ts`,
which upgrades every example app's format-1 declaration and finds every
place it had at its address.

## The migration (format 1 → 2)

`@graview/core/document`'s `upgradeDocument` gets its first step,
`UPGRADES[1]`, a pure function from format 1 to format 2. The host records
the result as a new version authored by the system, so the upgrade is
history like any other change and can be compared and rolled back:

1. Each titled `lenses[i]` becomes `views.items[]`: `{ id: placeSlug(title),
   title, of: on ?? bound kinds, draws: name, options, bindings,
   arrangedBy, hidden, export, create }`.
2. A lens that duplicates a kind's list (a `blocks` lens of exactly one
   `{ list: "all('<kind>')" }`) becomes that kind's `list` item, keeping its
   title, its `id` recorded in `aliases` so old links resolve — the first
   such lens of a kind; a second is a view of its own, so no title is
   lost. Two lenses that draw the same picture under two titles stay two
   views: each is a titled place somebody made, and which to keep is theirs
   to say. The checker's `view-duplicates-another` names the pair, says
   which to keep and offers the `remove-view` edit; an upgrade that folded
   them took that choice and a place on the bar from them without a word.
3. `pages.scene` and `pages.pages` are dropped. `pages.order/primary/first/
   hide` entries that named a lens by title are rewritten to its `id`.
4. Untitled lenses (bindings the checker holds, no place) stay in `lenses`.

Stored data is untouched: views are declaration, not records, so no
op-log migration of the graph is needed. The op log of a hosted document
gains one system-authored version.

## The duplicate finding (shipped now)

`graview check` reports `view-duplicates-another` (warning) when:

- a view is only a kind's list (a `blocks` lens whose one block is
  `{ list: "all('<kind>')" }`). The message says to keep the kind's list
  page.
- two views draw the same lens of the same kinds with the same bindings,
  options and arrangement under two titles. The message says to keep the
  one the arrangement names, else the one said first.

Each finding carries `edits: [{ "op": "remove-view", "title": "…" }]`, the
mechanical fix a host applies (Cloud's `apply_change`, the studio, `graview
check` prints it as `edit:`). When the arrangement (`pages.first` or
`pages.primary`) names the duplicate, it is a note instead, with no edit: point
the arrangement at the list first. Tested in
`packages/core/tests/document/two-views-that-show-the-same-thing-are-found.test.ts`
and held by `pnpm verify one-face` (`aDuplicateViewIsFound`).

## What Graview Cloud changes

1. Since one-face-by-default, a `PagesApp` it mounts itself with `views`
   is the one face unless it says `sceneUnderPages: false`: pass `false`
   for every app not yet moved. Since embed-one-face-in-a-box the same
   holds for `@graview/embed`: `mount` and `<Embed>` draw the one face
   unless told `sceneUnderPages: false`, so pass `false` for every app
   Cloud mounts and has not moved. One it hosts as the page itself
   (`routing: "address"`) stands against the window; one it embeds in a
   box is held to the box.
2. Format 2 reads a stored format-1 document as it is, upgraded in memory.
   To move an app, call `upgradeDocument(stored)` and record the
   `document` it returns as one system-authored version; an edit through
   `editDocument` moves it too and says `upgraded: 1`. No hand migration of
   users' documents.
3. Surface `view-duplicates-another` with its `edits` as a one-press fix,
   the way it surfaces other findings with edits.
4. Its document builder writes `views.items` instead of `lenses` and stops
   writing `pages.scene` / `pages.pages` once format 2 ships.
5. Links Cloud keeps to `/places/<as>` keep working: `as` is the item's `id`.

## What breaks for a host

- `PagesApp` handed `views`, unless its host says `sceneUnderPages: false`
  (since one-face-by-default; with `sceneUnderPages: true` before it): the bar has no Scene/Pages switch, no
  "In the scene" link, and no Up on the bar. The page's bar is portaled to a
  fixed slot at the window's top. A `pages-design` shell that measured the
  bar inside its own flow sees a spacer of the bar's height in its place.
- `@graview/embed` (since embed-one-face-in-a-box): `mount` and `<Embed>`
  draw the one face unless told `sceneUnderPages: false`. Under memory
  routing it is held to the embed's element, whose root is the containing
  block of every layer (`contain: layout paint`), `height` tall (`"auto"`:
  `AUTO_SCENE_HEIGHT`); under `routing: "address"` it stands against the
  window. `sceneUnderPages: false` keeps the routed face, its switch and
  the scene and the Graview as faces.
- Format 2: `lenses` with titles move to `views.items` (`viewItems` in
  code), `pages.lists` becomes each kind's list item, and `pages.scene` /
  `pages.pages` are gone. Code declarations (`defineApp`) change by hand,
  guided by the check; documents by `upgradeDocument`.

## Upgrading to 0.2

(As 0.2.0 shipped it. Since one-face-by-default, above, a `PagesApp` that owns its page is the one face unless its host says `sceneUnderPages: false`; the embed is as below.)

0.2.0 makes the one face available and changes nothing for an app that does
not ask for it. `sceneUnderPages` is off unless a host gives it, and an app
without it draws exactly as in 0.1: the routed face with its Scene/Pages
switch, and the Scene at its own address. No stored format changes, and
nothing is rewritten when a document is read.

**An author on the dev kit** (`graview create`, a code declaration):

1. Nothing is required. To try the one face, give the `PagesApp` that owns
   its page `views` (the registry the Scene draws with) and
   `sceneUnderPages: true`. If the app also serves the Scene's own face at
   `/`, send people to the one face instead (Things and the discography send
   a person, not a driven browser, to `/pages/`), and drop any link of your
   own to "the scene": the face has no switch.
2. Run `graview check`. A `view-duplicates-another` warning names a view
   that shows only what a kind's list page already shows, or two views of
   the same picture, and says which to keep. It never fails the check. In a
   code declaration, delete the lens it names. The finding's `edit:` line is
   the same change for a document.
3. Nothing to migrate in your data. Views are declaration, not records.

**Graview Cloud** (documents, hosted for strangers) moves one app at a time,
when staff choose:

1. **Leave every app as it is.** `upgradeDocument(stored)` (from
   `@graview/core/document`) still runs on every read, in memory. In 0.2.0 it
   has no format step, so it returns the document as stored, and it is
   idempotent. It is not written back. An app Cloud has not moved draws as
   it did in 0.1.
2. **See what moving an app would do.** `compileDocument(document).findings`
   includes `check:view-duplicates-another`, a warning. Each finding carries
   `edits` (for example `[{ "op": "remove-view", "title": "Root causes" }]`)
   and says which view stays. A note without `edits` means the arrangement
   names the duplicate: point `pages.first` or `pages.primary` at the list
   first.
3. **Move one app.** Two steps, each its own act:
   - Turn on `sceneUnderPages` for that app where Cloud hosts it as the page
     itself (a per-app setting of Cloud's, not of the document). Since
     embed-one-face-in-a-box an embed draws the one face unless told
     `sceneUnderPages: false`, in a box as against the window.
   - Apply the app's `view-duplicates-another` edits as one new version
     authored by the system ("one view per picture, 0.2"):
     `findings.filter((f) => f.code === "check:view-duplicates-another").flatMap((f) => f.edits ?? [])`,
     through Cloud's own change path (`apply_change`, or
     `editDocument(document, edits)` and store the result). Applying it again
     finds nothing and changes nothing.
4. **Take it back** by turning the setting off, and by reverting that
   system-authored version in the app's history, as for any change. Records
   are untouched either way.
5. **A moved app and an unmoved app run side by side** on the same host and
   the same 0.2.0 packages.

When format 2 ships (a later version), the edits of step 3 become
`UPGRADES[1]` in `upgradeDocument`. The staged rule stays the same:
upgraded in memory on read, persisted per app by an explicit host call.

**What breaks:**

- Nothing, for an app without `sceneUnderPages` (in 0.2.0; since one-face-by-default, for an app whose host says `sceneUnderPages: false`, or an embed that does not say `true`).
- With it, on that app's routed face: the bar has no Scene/Pages switch, no
  "In the scene" link and no Up. The bar is portaled to a fixed slot at the
  window's top, so a `pages-design` shell that measured the bar inside its
  own flow sees a spacer of the bar's height in its place. The Scene's record
  drive-in is not drawn; a record chosen in the city is its own page.
- The face positions the page and the city against the window (`position:
  fixed`), so it is not drawn inside a host's box: `@graview/embed` keeps
  drawing the routed face with its faces in 0.2.0.
- While the history is played, the Scene's buildings rise and sink on every
  face, the option or not.

Held by
`packages/core/tests/document/a-staged-move-to-one-view-per-picture.test.ts`:
an unmoved app compiles with the folds as warnings, a moved and an unmoved
app compile side by side, and reading a document twice changes nothing.

## One face by default (done)

The one face is the default for a routed face that owns its page
(`onTheOneFace(context)` in `@graview/pages`: handed `views`, not
`embedded`, and not `sceneUnderPages: false`). `sceneUnderPages` stays, as
the host's way out (`false`) and an embed's way in (`true`). What 0.2.0's
first try found, and where it went:

- The routed-face unit tests that read a page before the city's part had
  come, or read the whole document (where jsdom does not leave out the city
  drawn out of sight under the page, and so found every board twice), wait
  for the one face now and read the page alone
  (`packages/pages/tests/unit/on-the-one-face.ts`): the boards, the menus
  under the cursor, a record drawn as a link under a base.
- A page drawn to a string where a document is shimmed (jsdom's
  `renderToStaticMarkup`) took the browser's path and suspended; it draws
  the page as the fallback does, as on a server.
- The claims about the record's way to the Scene ("In the scene", Seen in's
  arrow, a worker view's head) hold on the routed face alone, where the link
  is drawn, and say so; on the one face the city is the camera rising, and a
  test holds that no link is drawn there.
- The hosted budgets did not move: Cloud's hosted page is the embed, which
  stays the routed face alone unless asked.
- `graview create` writes one `PagesApp` at `/`: no `/pages`, no
  `src/ui/app.tsx` (the Scene's own face, its Studio button and its starter
  seat), and the record page in your words has no "See it in the scene".
  Things serves the one face at `/`; the Scene's own face stays at
  `/scene/` only for the Scene's own harnesses
  (scene-harnesses-onto-the-one-face, below). Every example does the same:
  Things, the roster, the garden, the discography and the gauntlet serve
  the one face at `/`, the three the desk opens from a `src/ui/face.tsx`
  of their own, and the desk (`apps/launcher`) is one face too: its home
  lists the examples, "What each app exercises" is a view in its city, and
  it mounts each example's one face in place at `/<id>/`, never the
  Scene's own.
- The seat and the studio stand on the one face's bar where the Scene's own
  face had them (f-studio-and-seat-on-the-one-face): the agent's seat in the
  bell's Activity, with its calls, and the studio in the person's menu under
  "Keeping this app". `PagesApp` takes them as `seat` and `studio` on its
  context, and `graview create` writes both in `src/ui/seat.tsx`.

## Deferred past 0.2.0 (named follow-ups)

- **close-up-live-views**: a view up close on the Map as its live,
  interactive page.
- **format-2**: `views.items` in the stored format, done by `UPGRADES[1]`.
- **scene-harnesses-onto-the-one-face**: the Scene-face harnesses
  (navigation, scene-hands, drive-in, chrome, menu, seat and others) still
  drive the Scene's own face, at `/scene/` on Things. A person at the root of
  the discography is sent to the one face; a driven browser is not.
- **show-installation-on-the-one-face**: the Scene's own face put "Show the
  installation" beside the studio under "Keeping this app"; the one face's
  person's menu holds the studio alone.
- **district-views-menu**: the district label's legacy menu of views is not
  drawn on the one face (each view stands as its billboard); removing it from
  the Scene's own face goes with the Scene's own face.
- **worker-view-lines**: lines from a worker view's `data-record` parts,
  reported by the guest host through the frame.
- **custom-view fixtures** through the harness: a worker view, a product
  React view, and a pages-design app.
- **calendar-labels**: the calendar's time labels, and building names that
  collide at Nearby.
- **crowded-cities**: the Map with many views (rota, the discography) on a
  phone draws the city small, and a district's name may go unsaid there.
  (A phone's view standing nearer the wrong district is fixed in 0.2.0: the
  layout holds the room under each district's name for its views.)
- **one-face-ring-targets**: the rings at a line's end are 16 pixels; where
  two lines end close together, the watch finds them small and touching.

## Not done in this pass

- A view up close in the city is a live sign (its title and its records'
  names, drawn as text, crisp at any zoom). It is not yet the interactive
  page in place. Mounting the real page (or a worker view's frame) inside a
  sign near the camera, interactive once it is drawn at about 60% or more of
  its natural size, is the next step.
- Worker views (sandboxed frames) are not yet read for lines. The line
  finder reads the record marks in the host's own DOM (`data-graview-pick`,
  `data-graview-record`, `data-record`). A frame's parts need the guest host
  to report part rects, mapped through the frame's transform.
- The calendar's time labels can still collide (10:00 and 10:30), and record
  names over the buildings can still overlap at Nearby. Those are fixes in
  the calendar lens and in the Scene's `namesWithRoom`.
- On a phone, an app with many views (rota, 13) needs more room than the city
  beside them: the Map fits all of it and the city is drawn small.
