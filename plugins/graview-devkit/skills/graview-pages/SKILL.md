---
name: graview-pages
description: Give a Graview app the routed face it wants — from the derived pages, arranged on the bar and the home, to one page in the app's own words, prose two people type at once, to the door of a product design that replaces every surface (graview-pages-design).
---

# The routed face

One face over one store: the declaration routed as a web application — a
home, a list per kind, a record per node, forms for every act, a problems
page — over the Scene's own city. Derived, then replaceable a surface at a
time, up to a design of its own (`apps/seedbed`, chapters 9 and 13).

## What comes for free

```tsx
// main.tsx — what graview create writes: one face, at /
root.render(<PagesApp context={{ store, brand, principal, views: views() }} />);
```

**Handed `views`, it is the one face**: `Page · Nearby · Map` at the bottom
left (Alt+↑, Alt+↓, a pinch) moves the page beside its records' buildings,
then onto the city. `sceneUnderPages: false` keeps the pages alone, with a
Scene/Pages switch (`onTheOneFace(context)` says which).

`PagesApp` renders with no registry at all:

- `/` — a GALLERY. The standing as the headline ("2 gardeners, 3 plots and
  1 planting." or "Nothing here yet."), then every picture as a large live
  card, the kinds as a row of counts, a line to the map, and Recently. A kind
  with no titled lens gets a contact sheet of its members, so a new app
  lands on a gallery. An empty picture names the act that fills it.
- `/<plural>` — a list per kind, marking trouble, its creating acts beneath.
- `/<plural>/<id>` — a record: its facts, changed where they stand, its
  relations in the declaration's words, what can be done, what happened.
- `/problems` — every broken rule, with repairs.

The app bar, one row over any shell (`barAbove`): the name, the place you are on — whose list
holds the home, then every view as one list in the order `views.items`
says them, with no heading (standing on a wide bar, else under More, as an
empty kind is) — Find, standing, person.
A shell with a rail of its own says `surface("shell", Shell, { without:
["places"] })`: the bar keeps all that and names no place. Each list,
record and picture opens with a trail (`nav` "You are here": the
section, the kind's list, the page itself current), its hrefs under the base.

**Arrange it, declared**: which kinds and lenses stand on the bar and in
what order, which hide, where a visit lands and what the home opens on
(blocks, or the jobs its people bring) is `examples/arrange-places.md`.

**Say how the nav is drawn**: `pages: { nav: { style, omit } }` — the
full-width `"bar"` (unsaid), a `"pill"` that ends before the menu's
control, or a `"side"` nav listing the app's views (`appViews`) at the
page's left; on a phone every style is the pill, a side nav's views a sheet
from it. `omit` leaves out `"places"`, `"people"`, `"inbox"` or `"talk"`;
`graview check` refuses any other word, and the `set-nav` edit switches it
in place: `examples/nav-styles.md`.
Lines at Nearby leave only a part marked with its record
(`data-graview-record`, `data-record`) or a link to its page:
`examples/nearby-lines.md`.

**With `views`** (plus `settings`/`presence`) the face puts the scene's
provider under its routes:

- `/places`, `/places/<as>` — every named lens as a page (fullscreen, over
  the kind's members, the beginning acts beneath unless the lens says
  `create: false`). A kind's page lists its pictures; a pick in a lens
  travels to the record. A kind's own row (one × glyph) is each line of its
  list, and its own page view (one × full) heads its record. A view whose
  manifest says `heading: "own"` has nothing drawn over it, and `create:
  false` no add forms under it (`graview-worker-view`).
- `/map` — `kindMap(store)`: every declared relation in its words with
  its live count, also a section on the home page. A kind's list says what
  it relates to; a list arranged is a link (`examples/arrange-places.md`). A
  record links back.
- `/search?q=` — the Find box's matcher: hits by kind, each with why; a
  nav box narrows a list, else lands here. Find and the way back ("Take
  back “…”", ⌘Z) are on every face: a shell places `<PageFind>` or
  `<PageUndo>` where it wants them, else they are drawn around it
  (`without: ["find"]` goes without; at a bar's height, `graview-pages-design`).
- **The quick ask** (⌘K, where `ai` gives a model): a bar and answer
  card by the page's heading, the ROUTE what "this" means.
  `context.quickAsk: false` draws none.

Everything a page shows is a derivation the scene uses too: `recordFacts`,
`deriveAffordances`, `store.permits`. **A page never decides what an act is
or who may take it** — it strikes through what the seat may not, and says why.
A record's facts are one sheet, each changed by its type — a switch, a
day and how far off, a choice's options, a relation's chips with a picker
(`graview-node-kind`) — in declared order or as `display.page` groups
them. A blank the seat's act writes says how to fill it ("Pick a day");
one nothing writes stays unsaid. An act whose whole effect is one drawn
fact is done there, not under What can be done (`actsBeyondFacts`; draw
`FactSheet` on yours, handed the `fold` that `useFactFold(id)` keeps,
and leave out of `actsBeyondFacts` the relations `relationsOutOfSight`
names, so a tie whose row waits behind "More fields" is still offered).

**Typed together.** Over a served store, hand the face `typing`
(`openRemote`'s `remote.typing`; an embed passes it) and prose is edited
live, others' carets drawn: which fields are, and the act a keystroke
rides, is `examples/typed-together.md`.

**On a phone it is the same face**: Nearby's panel is a sheet from the foot.

## Rung one: a page in the app's own words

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

**Claim a declared block, keep the rest.** A block may say `"key":
"rewrites"` (unsaid, its sort and place: `list.2`); `<BlockSlots.Provider
value={{ "change.page": { rewrites: Timeline } }}>` draws yours for it and
every other block as declared; a blocks lens is claimed by its address
(`"the-offers"`). Never pick a block by its title's words.

`.route(path, Component)` gives a page that is NOT about a kind an address —
onboarding, settings, import — matched before `/:plural`. **Every `to` is
basename-relative** (`to="/survey"`, never with the base before it), and so is
`initialPath`, so a test renders the hrefs a browser will.

Rules for a page at this rung:

1. **`PageMain`, not `<main>`** — inside an embed the host owns the one
   `main`, and a hand-written one is a duplicate landmark.
2. **`useStoreTick(store)`** at the top of every page that reads the graph,
   or it goes stale after the first act.
3. **`pageStyles`** for the parts you did not design: one face, derived or not.
4. **Prefill, never wire.** `DerivedForm` with `prefilled` is how a record
   offers an act about itself; the form asks for the rest.
5. **Read permission before drawing an act.** `store.permits({ name, args },
   principal)`, struck through with `verdict.refusal.message`. A form that
   refuses on submit is the bug this prevents.
6. **Link to a PICTURE, not only to a node**: `placeHref(as)`. `SceneLink`
   draws nothing on the one face; on the pages alone it goes to `sceneHref`.
7. **Take the act LIST from the derivation, not from the mutations.**
   `recordFacts(store, id, { principal }).actions` is the `AffordanceSet`
   the scene's strip reads: `affordances` can act here, `args` decided and
   `open` questions left; `withheld` are this seat's refusals, with the
   reason. `store.allMutations()` offers acts with nothing to act on. A **list** page asks it of a kind instead —
   `kindFacts(store, kind, { principal }).actions`, the acts that can BEGIN it.

## Rung two: a product design

Replacing every surface — the shell under the bar, the home, the problems,
each kind's list and record — is a product: `graview-pages-design`, with
its own tabs lit from the section a kind's pages are in, and Find and the way
back in its own bar.

## A site: the design for visitors, the app for members

`pages: { site: { desk: "/desk", mark: true, members: ["owner"] } }` says
the home is a public website. `PagesApp` then draws a visitor (nobody
signed in, a shared seat, a `visitor`) no bar, Find, way back or trail,
and no city, quick ask, seat or studio, and routes them only the home and
the app's own routes; a member keeps them all. It is how a page is drawn:
who may change what is still the policy's. The theme
is the host's to leave off: adopt `themeCss` only where
`siteFaceFor(app.pages, principal).themed`, or the theme's stylesheet and
the design's share one document. `graview create --template site` writes
this: the design at `/`, the desk (`basename: "/desk"`) over one store,
a preview in one browser until a host serves the store and signs the
keeper in.
Page copy is a kind with `content: { editableBy: "owner" }`: its derived
edit is granted to that role, and needs no act.

## On somebody else's page

`graview-embed` mounts the app into one element of any page: the one
face held to that box. `routing: "address"` stands it against the window.

## Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # the declaration is still whole
pnpm test                                               # render every page you registered
```

Render each registered page with `PagesApp` and `initialPath` in a test
(`apps/seedbed/tests/integration/chapters.test.ts`). Then open it: a design
that reads like an admin panel has replaced nothing.

## What the check cannot see

- Whether the design's words are the domain's. The derived pages use the
  declaration's `description` and `inverse`; a design's own sentences must
  stay true as the declaration changes.
- Whether a page gives every act `facts.actions` offers room: only a person
  can see that.
