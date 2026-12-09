# graview-static-pages

`graview-static-pages` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Draw a place of a Graview app where the live app does not run — one self-contained page with no script for a fixed link, a Worker or a product's own markup (renderPlace), or a fixed e-ink screen on a wall whose taps the host applies as its seat (renderScreen) — and verify it with graview check and by reading the page as its viewer would.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## A place drawn without the live app

The routed face is a live app: script, a store, a seat. Some places are read where none of that runs — a link in an email, a page a Worker serves on each change, a tablet on the kitchen wall. The same declaration draws them, in the same words, under the same sight. Lists themselves are `graview-lists`.

### Do this

1. **Print a place when a fixed link wants one.** `renderPlace(store, app, "/requests", { viewer, locale })` from `@graview/pages/static` answers `{ html, css, title, found }`: one self-contained page, no script, in the app's look, under the viewer's sight, the same words the routed face says. It imports no React, so a Worker renders it on each change. A `design` puts it in the product's own markup — `records[kind](record, site)` writes a record's page, `document(page)` what goes around it — which is how graview.dev renders its pages (`apps/site/design.mjs`).

1. **Draw it on a screen on a wall.** `renderScreen(store, app, place, { profile: "eink", viewport: { width: 758, height: 1024 }, viewer })` from `@graview/pages/device` draws it at a fixed layout, its colors sixteen grays (the host quantizes the picture to its panel), a long list on pages, with `taps` — each region's rectangle and what it does (`go`, `open`, `act`, `page`, `refresh`) — and a `renderId`; `resolveTap` answers a tap with a place to render (never a URL), or an act (`{ act, args }`) the host applies as its seat, only while the screen still shows it; `notice` says how it went on the next one. Say the strip along its foot with `devices: { screens: [{ place: "tasks", label: "Tasks" }] }`, at most 4, each word 12 characters at most; `graview check` says a place it lacks (`device-screen-place`).

### Then find out whether it worked

```sh
graview check src/domain/app.ts
```

It refuses a device screen naming a place the app lacks (`device-screen-place`), one named twice (`device-screen-twice`), more than four (`device-screens-too-many`) and a label longer than a strip holds (`device-screen-label`), and warns of a screen whose word several places answer to (`device-screen-ambiguous`). Report what it said.

Then render the place as the viewer it is for, and read the `html`: the records a seat may not see are not in it, and `found` is false for a place that is not there. For a screen, render it, answer a tap with `resolveTap`, change the store, and read that a tap with the older `renderId` runs no act.

### What the check cannot see

- `renderPlace` writes no history and no acts by design; a host that wants them on paper writes them itself.
- Whether a screen is legible on its panel: the picture is sixteen grays, and the host's quantizing decides what the eye gets. Photograph one.
- Whether a static page is fresh: it is the store as it stood when it was rendered. Render on each change, or say when it was.

---

Draw a place of a Graview app where the live app does not run — one self-contained page with no script for a fixed link, a Worker or a product's own markup (renderPlace), or a fixed e-ink screen on a wall whose taps the host applies as its seat (renderScreen) — and verify it with graview check and by reading the page as its viewer would.

The page: https://graview.dev/docs/skills/graview-static-pages.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
