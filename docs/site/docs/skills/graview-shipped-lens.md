# graview-shipped-lens

`graview-shipped-lens` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Declare one of the lenses Graview ships — a calendar, a status board, a coverage, a timeline, a board, a plan, a map, a blocks place — as one of the app's views, a place with its bindings and options, let the owner switch a list between them, and read what graview check and add-view refuse (an option the lens does not take, a lens that cannot draw, a title taken) rather than drawing a lens that quietly ignores a key.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Declare a shipped lens

Most pictures an app wants are already written. A view the app lists (`viewItems` in code, `views.items` in a document) that a shipped lens `draws` is a PLACE the framework draws with no registration — a tab, a name on its district, a page at `/places/<id>`:

```ts
viewItems: [
  { id: "the-month", title: "The month", of: "task", draws: "calendar", bindings: { task: { start: "due" } }, options: { range: "month" } },
  { id: "the-board", title: "The board", of: "task", draws: "columns", bindings: { task: { column: "status" } }, options: { cap: 50 } },
]
```

The `id` is its address word and stays when it is retitled; the arrangement (`pages.primary`, `order`, `first`, `hide`) names it by id. The same list holds each kind's list (`draws: "list"`), so it is the one ordered source of what the app shows. A `lenses` entry has no place: it is bindings the checker holds, for a lens the app wrote.

Writing a lens of your own, one that binds roles so another domain can reuse it, is `graview-lens`. **Declare before you write**: a shipped lens is data, so a document, a chat and `add-view` can all say it.

### The lenses and what each takes

`options` are data, and each lens takes only its own (`SHIPPED_LENSES[name].options` on `@graview/core`); read that table rather than guessing a key:

| Lens | Binds | Roles | Options |
| --- | --- | --- | --- |
| `timeline` | fields | `start`, `end` | `columns`, `extent`, `tick`, `minWindow`, `arranging` |
| `calendar` | fields | `start` | `today`, `range`, `weekStartsOn`, `perCell`, `horizon`, `arranging`, `search`, `filters` |
| `columns` | fields | `column` | `sort`, `search`, `filters`, `move`, `collapsed`, `cap`, `hidden` |
| `coverage` | entities | `rows`, `columns`, `link` | `rowRef`, `rowGroup`, `groupOrder`, `requiredGroups`, `requiredVia`, `badge`, `columnGroup`, `sort`, `columnSort`, `search`, `filters` |
| `board` | entities | `slots`, `x`, `y`, `fill` | `fillFrom`, `slotCode`, `zones`, `aspect`, `emptyLabel`, `pickTarget`, `arranging`, `arrange` |
| `plan` | entities | `regions`, `outline` | `hues`, `aspect`, `undrawnLabel`, `strayLabel`, `draw`, `place`, `help` |
| `map` | fields | — | `search`, `filters`, `arranging` |
| `reach` | nothing | — | — |
| `blocks` | nothing | — | `blocks` |

A **fields** lens binds a kind's own fields onto its roles (`bindings: { task: { start: "due" } }`); an **entities** lens binds roles onto whole kinds and edges (`{ rows: { kind: "skill" }, columns: { kind: "person" }, link: { edge: "develops" } }`). `of` names the kind a place stands on when the bindings do not (reach; a coverage over its columns).

- **A status board** (`columns`) draws a kind's records in columns by one choice field, in its declared order. A card moves only by an act setting that field (`book` where its `allowedWhen` holds): dragged, carried by the keyboard (Space, arrows, Space) or from its menu's "Move to ›". `search` names the fields Find looks in (past 20 cards Find shows unasked), `filters` the chips, `collapsed` columns open shut, `hidden` ones are not drawn, `cap` keeps each column to its newest (1 to 500), and `move: true` puts a Move button under each card.
- **A calendar** opens at `range` — `day`, `week`, `month`, `quarter`, `year`, `years` or `agenda` — on `today` (`"YYYY-MM-DD"`, else the day it is drawn). `range: "years"` with `horizon: { years: 30, title: "The career" }` spans its records, first to last, as well as `years` from `today`; `from` and `to` (years: 1962, 2023) pin its ends.
- **A timeline** lays out spans by number — minutes of a day, 0 to 1440 — so `start` and `end` are number fields, and it needs columns: named in `columns`, or read from the choices of the field its `column` role is bound to. Over dates it draws nothing, and `add-view` refuses it (`lens-cannot-draw`); spans of dates are a calendar's, `{ start, end }`.
- **A coverage**'s `sort` orders its rows and `columnSort` its columns; a status board's `sort` orders its cards: a field or `{ by, direction }`, `label` the name, held to the kind. A coverage with no columns, or no link over its relation, says so ("No genres yet: link songs to genres.") and lists no rows.
- **A map** pins each record where it is: `bindings: { trip: { place: "where" } }`, a place field (bound to nothing, the kind's first place field), or `{ stop: { lat: "lat", lng: "lng" } }`, two number fields. The framework never looks a place up: the host keeps the point it found beside the words, `"whereGeo": { "lat": 51.4787, "lng": -0.2956 }`, through the kind's edit act; no form asks for it, a worker view reads it, and a sight that hides the place hides it. Nothing is fetched: the ground is drawn in Web Mercator with lines of latitude and longitude, and a host may hand tiles (`MapTilesContext`). Each pin is a link to its record (pins at one spot are set out around it); Find and the chips arrange its first bound kind; records with no point are said ("2 trips have no place yet"). Over a kind with neither it does not draw: `lens-no-coordinates`. In code, declare the point beside the place: `whereGeo: placeGeoField()`.
- **A blocks place** is drawn from the closed block set (headline, figure, list — `graview-view-specs`), each record by its own row or card: `{ id: "what-we-heard", title: "What we heard", of: "signal", draws: "blocks", options: { blocks: [{ list: "all('signal')", group: "type", as: "row" }] } }`. Nothing in it runs; a chat can write it. Write code only for what blocks cannot say: a grid of cells, positions. Its page already has a header: the place's title, then a line (how many it holds), then "All … as a list →". Do not open with a headline repeating either. A first `headline` becomes that line, in place of the count, and is not drawn again; open with `text` for an intro. Groups head with label and count, rows sit on the title's edge, and a row's `{status} · {type} · on {date}` draws its choices as chips.

Any place may say `create: false` when it is read, not written (its page drops the forms that add one), `hidden: true` to keep it off the lists while it stays a link target, `roles: ["coach", "visitor"]` to draw it only for those roles (any other seat is not offered it nor told of it, and the checker refuses a role the app does not declare; `{ op: "set-view-roles" }` changes them on a lens already declared, and on a kind's own list (the page only: its records stay the sights'), `null` for everybody), and `arrangedBy` in the grammar (`{ group: "held-at" }`) for how it opens, held to the bound kind.

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

The checker holds every view a lens draws and says, at its path (`views.items.<i>`), what it will not draw and what it ignores:

- `lens-option-unknown` — a key the lens does not take, in one sentence and its fix: "The columns lens takes no option "shade", so "Work" ignores it." / "Use one of: sort, search, filters, move, collapsed, cap, hidden." A declaration carrying one still compiles, with the warning; **`add-view` refuses it** at `edits.<i>.options.<key>`, and a change sent as a JSON patch or a whole document is judged by `lensOptionsRefused(stored, proposed)` (`@graview/core/document`): an error for each such key the same lens did not already carry.
- `lens-no-coordinates` — a map over a kind with no place field and no latitude and longitude; `add-view` refuses it.
- `lens-cannot-draw` — it binds no kind, its board's column field is not a choice, its timeline has no columns or binds a field that is not a number (its fix names the bindings a timeline takes, and the calendar), its calendar's `today` is not a date or its `range` not one it opens at, it stands on what is not a kind, or its title has nothing to make an address of.
- `view-draws-unknown` — `draws` names no list, shipped lens or host's view; `view-id-taken` — two views at one id, so one address. `add-view` names the lens that holds the title, hidden or not (hiding frees no title); `"replace": "<that title>"` draws yours in its place, kept off the lists if that one was, until set-view-hidden shows it; `lens-options-not-an-object`, `lens-sort`, `lens-horizon`, `lens-create` and `lens-is-a-view` (a titled `lenses` entry, which belongs in the views) say the rest.
- The bindings themselves: `lens-role-unbound`, `lens-binding-missing-field` and `lens-binding-undeclared-kind`.

`graview describe` lists the places that draw, saying which are hidden. Report the output, then open each place, as a page and on the Map, and look.

A lens need not be chosen in advance: "Other ways to show this", which lets the app's owner flip a list or a place between lenses and keep one, is `examples/switch-lens.md`.

### What the check cannot see

- Whether the place is the right picture. A calendar of what has no date that matters, or a board over a field nobody moves, draws without a finding; open it and ask whether a person would reach for it.
- Whether its options read well. `cap`, `collapsed` and `sort` are held to the kind, not to what a person needs first; look at it full.
- Whether a card can be moved by the seat who needs to. The board moves by the acts the seat may run; sit as them and try it (`graview-permissions`).

### Other ways to show this

Declaring a lens chooses the picture in advance (`graview-shipped-lens`). Often the person who knows which picture fits is the one using the app: the owner flips between a few and keeps the one that reads. Writing a picture of your own is `graview-lens`.

#### Do this

A lens need not be chosen in advance. On a routed page, "Other ways to show this" (the page's menu, under More… or by typing) offers whoever may change the app two to four ways to show a kind's list or a place: a board where a choice has values, a calendar where a date has them this month, a grid where a link joins two kinds, cards, rows, and the places the kind already has. They are drawn ahead in real records, so a flip is instant, and nothing is written until Keep, which is one change with one Undo. It needs `onProposeChange` and `composeChange` from the host, and no model.

A place that keeps to some records (`where`, a `limit`, hidden columns, a `cap`) or says more than them is offered none. Kept on a place, the lens is drawn in the place's own title. Kept on a list, it is a view off the bar and the kind's list item's `opens` (the view's id), which you may also declare yourself:

```json
"views": { "items": [{ "id": "tasks", "of": "task", "draws": "list", "opens": "tasks-by-status" }] }
```

`arrange-pages` sets it (`"opens": { "task": "Tasks by status" }`, its title or id; `null` gives the list back). The list's address then draws that place under the list's heading; `?drawn=built-in` is the list itself, as is an address that narrows it (`?q=`, `?archived=`, a relation). `list-opens-no-place` warns of one that is no view over the kind.

A design that replaces a kind's list page (`graview-pages-design`) is offered no other ways there, since a kept one would not change its page; a place still is. It may read the list item's `opens` to honor one set elsewhere.

A host adds options and hears the choice with `displayOptions`: `offers(asked)` hands in lenses (`{ id, label, lens: { lens, title, bindings, options }, weight }`), judged like the rest; `chosen()` adds what it remembers; `onChoice(heard)` is told what was kept and when that is undone.

#### Then find out whether it worked

```sh
npx graview check --document app.json
```

It warns `list-opens-no-place` of a list that opens on a title that is no lens over the kind. Report what it said.

Then open a kind's list as its owner, choose "Other ways to show this", flip between two, and read that nothing was written; Keep one, read the list's address draw it, and Undo: the list is back as it was. Sit as a seat that may not change the app and read that it is not offered.

#### What the check cannot see

- Whether the way kept is the one the people who read it would choose: the owner chose it from their own seat. Open it as a reader.
- Whether a host's offered lenses are good ones: they are judged like the rest for drawing, not for sense.
- Whether a kept lens still fits as the records grow: a calendar kept in a busy month draws an empty one later. Look again when the list has.

*From `examples/switch-lens.md`.*

---

Declare one of the lenses Graview ships — a calendar, a status board, a coverage, a timeline, a board, a plan, a map, a blocks place — as one of the app's views, a place with its bindings and options, let the owner switch a list between them, and read what graview check and add-view refuse (an option the lens does not take, a lens that cannot draw, a title taken) rather than drawing a lens that quietly ignores a key.

The page: https://graview.dev/docs/skills/graview-shipped-lens.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
