# Other ways to show this

Declaring a lens chooses the picture in advance (`graview-shipped-lens`).
Often the person who knows which picture fits is the one using the app:
the owner flips between a few and keeps the one that reads. Writing a
picture of your own is `graview-lens`.

## Do this

A lens need not be chosen in advance. On a routed page, "Other ways to show
this" (the page's menu, under More… or by typing) offers whoever may change
the app two to four ways to show a kind's list or a place: a board where a
choice has values, a calendar where a date has them this month, a grid where
a link joins two kinds, cards, rows, and the places the kind already has.
They are drawn ahead in real records, so a flip is instant, and nothing is
written until Keep, which is one change with one Undo. It needs
`onProposeChange` and `composeChange` from the host, and no model.

A place that keeps to some records (`where`, a `limit`, hidden columns, a `cap`) or says
more than them is offered none. Kept on a place, the lens is drawn in the
place's own title. Kept on a list,
it is a view off the bar and the kind's list item's `opens` (the view's
id), which you may also declare yourself:

```json
"views": { "items": [{ "id": "tasks", "of": "task", "draws": "list", "opens": "tasks-by-status" }] }
```

`arrange-pages` sets it (`"opens": { "task": "Tasks by status" }`, its title or id; `null`
gives the list back). The list's address then draws that place under the
list's heading; `?drawn=built-in` is the list itself, as is an address that
narrows it (`?q=`, `?archived=`, a relation). `list-opens-no-place`
warns of one that is no view over the kind.

A design that replaces a kind's list page (`graview-pages-design`) is offered
no other ways there, since a kept one would not change its page; a place still
is. It may read the list item's `opens` to honor one set elsewhere.

A host adds options and hears the choice with `displayOptions`: `offers(asked)`
hands in lenses (`{ id, label, lens: { lens, title, bindings, options }, weight }`),
judged like the rest; `chosen()` adds what it remembers; `onChoice(heard)` is
told what was kept and when that is undone.

## Then find out whether it worked

```sh
npx graview check --document app.json
```

It warns `list-opens-no-place` of a list that opens on a title that is no
lens over the kind. Report what it said.

Then open a kind's list as its owner, choose "Other ways to show this",
flip between two, and read that nothing was written; Keep one, read the
list's address draw it, and Undo: the list is back as it was. Sit as a
seat that may not change the app and read that it is not offered.

## What the check cannot see

- Whether the way kept is the one the people who read it would choose:
  the owner chose it from their own seat. Open it as a reader.
- Whether a host's offered lenses are good ones: they are judged like the
  rest for drawing, not for sense.
- Whether a kept lens still fits as the records grow: a calendar kept in
  a busy month draws an empty one later. Look again when the list has.
