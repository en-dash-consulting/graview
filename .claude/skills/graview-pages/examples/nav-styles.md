# Say how the nav is drawn

Every app has the one bar: its name, the places, Find, the tools and the
one menu at the right end. How it is drawn is the declaration's to say,
once, beside the rest of the arrangement (Graview HQ
feature:f-nav-styles-declared):

```ts
// code
defineApp({ …, pages: { nav: { style: "side", omit: ["people"] } } });
```

```json
// a document
{ "pages": { "nav": { "style": "pill", "omit": ["inbox", "talk"] } } }
```

## The three styles

- **`"bar"`** (unsaid): the full-width bar. The places stand on its row
  where they fit, the rest under More.
- **`"pill"`**: the same row drawn as a rounded pill that ends before the
  one menu's control (the host's mark, where the host gives one), which
  stands outside it at the bar's right end.
- **`"side"`**: a rail at the page's left, under the bar, listing Home and
  then the app's views in the order `appViews(app)` says them — each
  kind's list (in `pages.order`, then as declared), then every other view
  in `views.items` order — each with its mark, the one you are on marked
  current. The bar keeps the name, Find, the tools and the menu; the rail
  holds nothing the menu does. The one face's page and its level control
  keep clear of it.

**On a phone every style is the pill.** There is no rail on a phone: a
side nav's views are one control in the pill (the place you are on), and
they open from it as a sheet, in the same order.

## What a nav may leave out

`omit` names parts the bar draws, from a closed set (`NAV_PARTS`):

| Part | What is not drawn |
|------|-------------------|
| `"places"` | the places on the bar: Home, each list and view, More (not with `"side"`, which is its places) |
| `"people"` | who else is here, beside the tools |
| `"inbox"` | the bell: what waits for you, what has happened, what you asked |
| `"talk"` | Talk, the button that opens every conversation |

The one menu is never left out: it holds the app's search, its scheme and
who you are. A place left off the bar is still at its address, in Find
and wherever it is linked.

## Change it as an edit

An agent switches the nav with one document edit, checked as it is made:

```json
{ "op": "set-nav", "style": "side", "omit": ["people"] }
{ "op": "set-nav", "style": null, "omit": null }
```

`null` takes a part of it back; an empty `omit` draws every part. It says
what it did ("The nav is drawn as a side nav listing the app's views; on a
phone it is the pill.") and a diff says the same. A host hands the changed
app to the page (`handle.setApp`) and the bar is drawn the new way where
the reader is.

## Then find out whether it worked

`graview check` refuses, with the path and the words it knows:

- `nav-style-unknown` — a style that is not `"bar"`, `"pill"` or `"side"`;
- `nav-omit-unknown` — a part the nav does not draw (`"sidebar"`, `"menu"`);
- `nav-side-omits-places` — a side nav told to leave out its places;
- `nav-omit-not-a-list`, `nav-not-an-object` — a shape it cannot read.

Then open it at a desk's width and a phone's, in the light scheme and the
dark: the bar's `data-nav-drawn` says which style was drawn
(`pnpm verify nav-styles` holds each, with the keyboard and axe).
