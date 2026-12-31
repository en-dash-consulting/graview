# graview-pages

`graview-pages` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Give a Graview app the routed face it wants — from the derived pages, arranged on the bar and the home, to one page in the app's own words, prose two people type at once, to the door of a product design that replaces every surface (graview-pages-design).

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## The routed face

One face over one store: the declaration routed as a web application — a home, a list per kind, a record per node, forms for every act, a problems page — over the Scene's own city. Derived, then replaceable a surface at a time, up to a design of its own (`apps/seedbed`, chapters 9 and 13).

### What comes for free

```tsx
// main.tsx — what graview create writes: one face, at /
root.render(<PagesApp context={{ store, brand, principal, views: views() }} />);
```

**Handed `views`, it is the one face**: `Page · Nearby · Map` at the bottom left (Alt+↑, Alt+↓, a pinch) moves the page beside its records' buildings, then onto the city. `sceneUnderPages: false` keeps the pages alone, with a Scene/Pages switch (`onTheOneFace(context)` says which).

`PagesApp` renders with no registry at all:

- `/` — a GALLERY. The standing as the headline ("2 gardeners, 3 plots and 1 planting." or "Nothing here yet."), then every picture as a large live card, the kinds as a row of counts, a line to the map, and Recently. A kind with no titled lens gets a contact sheet of its members, so a new app lands on a gallery. An empty picture names the act that fills it.
- `/<plural>` — a list per kind, marking trouble, its creating acts beneath.
- `/<plural>/<id>` — a record: its facts, changed where they stand, its relations in the declaration's words, what can be done, what happened.
- `/problems` — every broken rule, with repairs.

The app bar, one row over any shell (`barAbove`): the name, the place you are on — whose list holds the home, then every view as one list in the order `views.items` says them, with no heading (standing on a wide bar, else under More, as an empty kind is) — Find, standing, person. A shell with a rail of its own says `surface("shell", Shell, { without: ["places"] })`: the bar keeps all that and names no place. Each list, record and picture opens with a trail (`nav` "You are here": the section, the kind's list, the page itself current), its hrefs under the base.

**Arrange it, declared**: which kinds and lenses stand on the bar and in what order, which hide, where a visit lands and what the home opens on (blocks, or the jobs its people bring) is `examples/arrange-places.md`.

**Say how the nav is drawn**: `pages: { nav: { style, omit } }` — the full-width `"bar"` (unsaid), a `"pill"` that ends before the menu's control, or a `"side"` nav listing the app's views (`appViews`) at the page's left; on a phone every style is the pill, a side nav's views a sheet from it. `omit` leaves out `"places"`, `"people"`, `"inbox"` or `"talk"`; `graview check` refuses any other word, and the `set-nav` edit switches it in place: `examples/nav-styles.md`. Lines at Nearby leave only a part marked with its record (`data-graview-record`, `data-record`) or a link to its page: `examples/nearby-lines.md`.

**With `views`** (plus `settings`/`presence`) the face puts the scene's provider under its routes:

- `/places`, `/places/<as>` — every named lens as a page (fullscreen, over the kind's members, the beginning acts beneath unless the lens says `create: false`). A kind's page lists its pictures; a pick in a lens travels to the record. A kind's own row (one × glyph) is each line of its list, and its own page view (one × full) heads its record. A view whose manifest says `heading: "own"` has nothing drawn over it, and `create: false` no add forms under it (`graview-worker-view`).
- `/map` — `kindMap(store)`: every declared relation in its words with its live count, also a section on the home page. A kind's list says what it relates to; a list arranged is a link (`examples/arrange-places.md`). A record links back.
- `/search?q=` — the Find box's matcher: hits by kind, each with why; a nav box narrows a list, else lands here. Find and the way back ("Take back “…”", ⌘Z) are on every face: a shell places `<PageFind>` or `<PageUndo>` where it wants them, else they are drawn around it (`without: ["find"]` goes without; at a bar's height, `graview-pages-design`).
- **The quick ask** (⌘K, where `ai` gives a model): a bar and answer card by the page's heading, the ROUTE what "this" means. `context.quickAsk: false` draws none.

Everything a page shows is a derivation the scene uses too: `recordFacts`, `deriveAffordances`, `store.permits`. **A page never decides what an act is or who may take it** — it strikes through what the seat may not, and says why. A record's facts are one sheet, each changed by its type — a switch, a day and how far off, a choice's options, a relation's chips with a picker (`graview-node-kind`) — in declared order or as `display.page` groups them. A blank the seat's act writes says how to fill it ("Pick a day"); one nothing writes stays unsaid. An act whose whole effect is one drawn fact is done there, not under What can be done (`actsBeyondFacts`; draw `FactSheet` on yours, handed the `fold` that `useFactFold(id)` keeps, and leave out of `actsBeyondFacts` the relations `relationsOutOfSight` names, so a tie whose row waits behind "More fields" is still offered).

**Typed together.** Over a served store, hand the face `typing` (`openRemote`'s `remote.typing`; an embed passes it) and prose is edited live, others' carets drawn: which fields are, and the act a keystroke rides, is `examples/typed-together.md`.

**On a phone it is the same face**: Nearby's panel is a sheet from the foot.

### Rung one: a page in the app's own words

`createPageRegistry(schema)` replaces pages per kind and surfaces per app:

```tsx
import { createPageRegistry, DerivedForm, kindFacts, PageMain, pageStyles, recordFacts, useStoreTick } from "@graview/pages";

function PlotPage({ context }: { context: PageContext<S> }) {
  const { store, principal } = context;
  useStoreTick(store);                                   // re-render on every op
  const id = decodeURIComponent(useParams()["id"] ?? "");
  const facts = recordFacts(store, id, { principal });   // the same derivations
  return (
    <PageMain context={context}>
      <h1 style={pageStyles.h1}>{facts.label}</h1>
      <SceneLink context={context} stop={`#focus=${id}`} />
      <DerivedForm store={store} mutation={sow} prefilled={{ plotId: id }} />
    </PageMain>
  );
}

export const pages = createPageRegistry<S, PageComponent<S>>(schema)
  .register("plot", "record", PlotPage)
  .route("/survey", SurveyDesk);   // about nothing in the schema
```

**Claim a declared block, keep the rest.** A block may say `"key": "rewrites"` (unsaid, its sort and place: `list.2`); `<BlockSlots.Provider value={{ "change.page": { rewrites: Timeline } }}>` draws yours for it and every other block as declared; a blocks lens is claimed by its address (`"the-offers"`). Never pick a block by its title's words.

`.route(path, Component)` gives a page that is NOT about a kind an address — onboarding, settings, import — matched before `/:plural`. **Every `to` is basename-relative** (`to="/survey"`, never with the base before it), and so is `initialPath`, so a test renders the hrefs a browser will.

Rules for a page at this rung:

1. **`PageMain`, not `<main>`** — inside an embed the host owns the one `main`, and a hand-written one is a duplicate landmark.
2. **`useStoreTick(store)`** at the top of every page that reads the graph, or it goes stale after the first act.
3. **`pageStyles`** for the parts you did not design: one face, derived or not.
4. **Prefill, never wire.** `DerivedForm` with `prefilled` is how a record offers an act about itself; the form asks for the rest.
5. **Read permission before drawing an act.** `store.permits({ name, args }, principal)`, struck through with `verdict.refusal.message`. A form that refuses on submit is the bug this prevents.
6. **Link to a PICTURE, not only to a node**: `placeHref(as)`. `SceneLink` draws nothing on the one face; on the pages alone it goes to `sceneHref`.
7. **Take the act LIST from the derivation, not from the mutations.** `recordFacts(store, id, { principal }).actions` is the `AffordanceSet` the scene's strip reads: `affordances` can act here, `args` decided and `open` questions left; `withheld` are this seat's refusals, with the reason. `store.allMutations()` offers acts with nothing to act on. A **list** page asks it of a kind instead — `kindFacts(store, kind, { principal }).actions`, the acts that can BEGIN it.

### Rung two: a product design

Replacing every surface — the shell under the bar, the home, the problems, each kind's list and record — is a product: `graview-pages-design`, with its own tabs lit from the section a kind's pages are in, and Find and the way back in its own bar.

### A site: the design for visitors, the app for members

`pages: { site: { desk: "/desk", mark: true, members: ["owner"] } }` says the home is a public website. `PagesApp` then draws a visitor (nobody signed in, a shared seat, a `visitor`) no bar, Find, way back or trail, and no city, quick ask, seat or studio, and routes them only the home and the app's own routes; a member keeps them all. It is how a page is drawn: who may change what is still the policy's. The theme is the host's to leave off: adopt `themeCss` only where `siteFaceFor(app.pages, principal).themed`, or the theme's stylesheet and the design's share one document. `graview create --template site` writes this: the design at `/`, the desk (`basename: "/desk"`) over one store, a preview in one browser until a host serves the store and signs the keeper in. Page copy is a kind with `content: { editableBy: "owner" }`: its derived edit is granted to that role, and needs no act.

### On somebody else's page

`graview-embed` mounts the app into one element of any page: the one face held to that box. `routing: "address"` stands it against the window.

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
pnpm test                                               # render every page you registered
```

Render each registered page with `PagesApp` and `initialPath` in a test (`apps/seedbed/tests/integration/chapters.test.ts`). Then open it: a design that reads like an admin panel has replaced nothing.

### What the check cannot see

- Whether the design's words are the domain's. The derived pages use the declaration's `description` and `inverse`; a design's own sentences must stay true as the declaration changes.
- Whether a page gives every act `facts.actions` offers room: only a person can see that.

### Arrange the places

The routed face (`graview-pages`) derives a place for every kind and every view the app lists: a home, a list per kind, a page per picture. The views are one ordered list (`viewItems` in code, `views.items` in a document): each kind's list (`draws: "list"`, written or derived) and each picture, each at its id's address. Which of them a person meets first, in what order, and which stand on the bar is declared, not drawn: one `pages` key naming views by id, a `home` and a `purpose`, read by every face, the city and `placesOf` alike (`appViews(app)` is that list in its order).

#### Do this

1. **Order and hide, declared.** `pages: { order: ["offer", "package"], hide: ["party"], first: "the-offers" }`. `order` sorts gallery, nav, city; `hide` keeps kinds off the home and the bar's places (listed only while you are on one), each still at its address and in Find; `first` (place, kind or `"home"`) is where a new visit lands; a drawn home stays Home, on the bar and at `/`. `primary` stands on the bar. `placesOf(app)` (`/seat`) lists them.
2. **Keep a view only a home links to off the bar.** A view may be `hidden: true` (the set-view-hidden edit): off the bar and the page list, still at its address; set-view-hidden on a kind (`title: "party"`) writes `hidden` on its list item.
3. **Name a view the host keeps** (a script view, by its manifest `name`) as `view:<name>` in `order`, `first` and `primary`: listed among the lists where ordered, opened on, stood up. The declaration cannot know the host's views, so `graview check` notes one not registered here ("not drawn here yet") rather than refusing it; how a host hands its manifests (`views` to `editDocument`, `compileDocument`, `placesOf`) is `graview-host-page`.
4. **Draw the home as data** (FR-81): `home`, blocks as in `graview-view-specs` (`views.home`), replaces the gallery's body, and the app opens on it (FR-136): 40 blocks at its top (a group is one; 120 in all), and a `figure` may say `emphasis: "large"`.
5. **Or let the jobs lead it.** No home, and `purpose.jobs` (the face handed `app`): the home opens on the jobs. The first with records waiting is the title, its count, five records, its `act` on each; others follow smaller, one with nothing waiting a quiet line, the gallery after. A drawn home answers a job only by listing its kind (`design-job-unanswered`). `composeDesign(document)` (`@graview/core/compose`) proposes jobs (`inferJobs`), a home, rows and glances where missing, the critic's edits and an accent, as one change.

#### A list arranged is a link

A kind's list is arranged in the shared words a lens carries in its fragment — `?sort=due:desc`, `?filter=done:false`, `?group=due:month`, `?q=tape` — so an arrangement is a link somebody can send; `?by=`, `?<edge>=<id>`, `?with=` and `?past=1` still land. What a list offers to filter by and opens in is `graview-lists`.

#### Worked examples

- `apps/todo/src/domain/app.ts` — the places that stand on the bar, and the jobs its home leads with
- `apps/rota/src/domain/app.ts` — a rota's kinds and the lenses on its bar
- `packages/core/src/app-places.ts` — every finding below, said in one place

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # or: graview check --document app.json
graview describe ./dist/domain/app.js                  # the lenses drawn as places, and their addresses
```

`graview check` says `pages-kind-unknown` for a kind `order` or `hide` names and nobody declared, `pages-first-unknown` for a `first` that is no place, `pages-first-beside-home` when a visit lands beside a drawn home, `pages-primary-unknown`, `pages-primary-hidden` and `pages-primary-many` for a bar that cannot stand what it was asked to, `pages-view-unknown` and `pages-view-not-drawn-here` for a kept view it cannot find, and `job-*` for a job it cannot answer. Each names the edit.

Then open the app as a new visitor: it lands where `first` says, the bar stands what `primary` names in `order`, a hidden kind is still at its address and in Find, and a list's arranged address, sent and opened, opens arranged.

#### What the check cannot see

- Whether the order is the one people work in. It holds the names to real places; which leads is a judgment about the people.
- Whether a hidden kind is missed. Off the bar is still at its address; whether anybody finds it there is for a person to see.
- Whether the jobs are the right jobs. `inferJobs` proposes from the declaration; the questions people bring are theirs to say.

*From `examples/arrange-places.md`.*

### Say how the nav is drawn

Every app has the one bar: its name, the places, Find, the tools and the one menu at the right end. How it is drawn is the declaration's to say, once, beside the rest of the arrangement (Graview HQ feature:f-nav-styles-declared):

```ts
// code
defineApp({ …, pages: { nav: { style: "side", omit: ["people"] } } });
```

```json
// a document
{ "pages": { "nav": { "style": "pill", "omit": ["inbox", "talk"] } } }
```

#### The three styles

- **`"bar"`** (unsaid): the full-width bar. The places stand on its row where they fit, the rest under More.
- **`"pill"`**: the same row drawn as a rounded pill that ends before the one menu's control (the host's mark, where the host gives one), which stands outside it at the bar's right end.
- **`"side"`**: a rail at the page's left, under the bar, listing Home and then the app's views in the order `appViews(app)` says them — each kind's list (in `pages.order`, then as declared), then every other view in `views.items` order — each with its mark, the one you are on marked current. The bar keeps the name, Find, the tools and the menu; the rail holds nothing the menu does. The one face's page and its level control keep clear of it.

**On a phone every style is the pill.** There is no rail on a phone: a side nav's views are one control in the pill (the place you are on), and they open from it as a sheet, in the same order.

#### What a nav may leave out

`omit` names parts the bar draws, from a closed set (`NAV_PARTS`):

| Part | What is not drawn |
| --- | --- |
| `"places"` | the places on the bar: Home, each list and view, More (not with `"side"`, which is its places) |
| `"people"` | who else is here, beside the tools |
| `"inbox"` | the bell: what waits for you, what has happened, what you asked |
| `"talk"` | Talk, the button that opens every conversation |

The one menu is never left out: it holds the app's search, its scheme and who you are. A place left off the bar is still at its address, in Find and wherever it is linked.

#### Change it as an edit

An agent switches the nav with one document edit, checked as it is made:

```json
{ "op": "set-nav", "style": "side", "omit": ["people"] }
{ "op": "set-nav", "style": null, "omit": null }
```

`null` takes a part of it back; an empty `omit` draws every part. It says what it did ("The nav is drawn as a side nav listing the app's views; on a phone it is the pill.") and a diff says the same. A host hands the changed app to the page (`handle.setApp`) and the bar is drawn the new way where the reader is.

#### Then find out whether it worked

`graview check` refuses, with the path and the words it knows:

- `nav-style-unknown` — a style that is not `"bar"`, `"pill"` or `"side"`;
- `nav-omit-unknown` — a part the nav does not draw (`"sidebar"`, `"menu"`);
- `nav-side-omits-places` — a side nav told to leave out its places;
- `nav-omit-not-a-list`, `nav-not-an-object` — a shape it cannot read.

Then open it at a desk's width and a phone's, in the light scheme and the dark: the bar's `data-nav-drawn` says which style was drawn (`pnpm verify nav-styles` holds each, with the keyboard and axe).

*From `examples/nav-styles.md`.*

### Lines at Nearby come from parts marked with their record

At Nearby the one face draws a line from each part of the page in sight to its record's building (Graview HQ feature:f-docs-nearby-lines-need-record-marks). It finds those parts by their marks, not by what they look like, so a page of your own draws no line until it marks them:

```tsx
// code: a home or page drawn in React, in the host's own page
<li data-graview-record={task.id}>
  <a href={`/tasks/${task.id}`}>{task.label}</a>
</li>
```

- **A page or home of your own** (a React page, a design's surface, a `Shell`'s home): mark each part that shows a record with `data-graview-record="<id>"`, the mark the built-in pages put on their rows, or `data-record="<id>"`. A link whose address is the record's own page (`/tasks/t1`) draws one too. A card that opens on a click handler and carries neither draws none, and Nearby's camera, which frames the records a page marks, leaves it out.
- **A worker view or a frame view** cannot be read by the page: it marks `data-record="<id>"` (`graview-view-links`), and its host reports where each marked part is, in sight or not, so the line leaves from it. A view of one record that marks nothing still has its one line, to that record.
- **The shipped lenses and a declared home's blocks** mark themselves (`data-graview-pick`, `data-graview-record`): nothing to add.

#### Then find out whether it worked

Open the page on the one face, go to Nearby, and see a line from each part in sight to its building. A part with no line is a part with no mark.

*From `examples/nearby-lines.md`.*

### Type a record's prose together

A note, a brief, an essay: two people open the same record and type. A whole-value save makes the second Save overwrite the first. A field

**typed together** sends each keystroke as a splice instead, at once, with no Save, and draws the others' carets, so both keep their words.

#### Which fields are typed together

- **By default, prose.** A Markdown field, a document's `text` field, and a string declared to hold more than 500 characters (`z.string().max(20_000)`) are typed together.
- **A short string is not**, and stays a whole value with a Save: a name or a title is changed whole, two people merging letters into one name is a worse name, and a whole write keeps its stale-write check.
- **Say otherwise where you mean it.** In TypeScript, `markCollaborative(schema, false)` (`@graview/core`) writes a long field whole, and `markCollaborative(schema)` types a short one together. A document's field says `"collaborative": false` or `true`; only a `text` or `string` field may (`field-collaborative`).

#### Do this

1. **Hand the face the store's typing.** Over a served store, give the face `typing` — `openRemote`'s `remote.typing` — in `PagesApp`'s context; an embed passes it from the `remote` it was handed. Without it every field is a whole value with a Save, which is right for a page alone over a store in memory.
2. **Give the field an act that writes it.** A keystroke rides an act that writes the field and would run on the record now — its `allowedWhen`, its `allowedOn`, or its `apply` asked — so a record the act refuses is read only to typing too, and no keystroke gets past a rule a Save would have met.
3. **Declare `allowedOn` on a TypeScript act that needs more than the record.** A keystroke gives the act its subject and the field's value and nothing else, so an act whose `apply` reads another required argument, or refuses its absence first, is asked without it — and would lend typing on a record it would refuse. `allowedOn` is its rule about the record alone, judged without the other arguments. A document's act and a derived edit are asked faithfully as they are.

#### Worked example

- `packages/pages/tests/unit/the-pages-alone-type-together-when-handed-typing.test.tsx` — an essay's body typed live with no Save, its name still saved whole
- `packages/core/tests/unit/typing-rides-an-act-only-while-its-rule-holds.test.ts` — a record the act refuses is read only to typing

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

`typing-act-without-allowed-on` names a TypeScript act that writes a field typed together and needs an argument a keystroke never gives, and says to declare `allowedOn`. A document's `"collaborative"` on a field that is neither text nor string is an error, `field-collaborative`.

Then open one record in two browsers on one served store (`graview serve`): type into the prose in both, see each other's caret and both sets of words kept, and no Save; change the name in one and see it saved whole; sit as a seat the act refuses and find the prose read only.

#### What the check cannot see

- Whether a field should be typed together. A long code or an address is a string past 500 characters only if declared so; whether people write it as prose is yours to judge.
- The network. Splices sent while a browser is offline are carried over what lands under them once it is back; how long people work apart is not something a declaration says.
- An act's rule that reads the world outside the record. `allowedOn` judges the record; a rule about something else is asked only on a Save.

*From `examples/typed-together.md`.*

---

Give a Graview app the routed face it wants — from the derived pages, arranged on the bar and the home, to one page in the app's own words, prose two people type at once, to the door of a product design that replaces every surface (graview-pages-design).

The page: https://graview.dev/docs/skills/graview-pages.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
