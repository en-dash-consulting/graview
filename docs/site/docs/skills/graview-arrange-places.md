# graview-arrange-places

`graview-arrange-places` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Arrange a Graview app's places — which kinds and lenses stand on the bar and in what order, which are kept off it, where a new visit lands, what the home opens on (blocks, or the jobs its people bring) and a list arranged as a link — declared under pages, home and purpose, and judged by graview check and placesOf rather than by clicking around.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Arrange the places

The routed face (`graview-pages`) derives a place for every kind and every titled lens: a home, a list per kind, a page per named lens. Which of them a person meets first, in what order, and which stand on the bar is declared, not drawn: one `pages` key, a `home` and a `purpose`, read by every face, the city and `placesOf` alike.

### Do this

1. **Order and hide, declared.** `pages: { order: ["offer", "package"], hide: ["party"], first: "The offers" }`. `order` sorts gallery, nav, city; `hide` keeps kinds off the home and the bar's places (listed only while you are on one), each still at its address and in Find; `first` (place, kind or `"home"`) is where a new visit lands; a drawn home stays Home, on the bar and at `/`. `primary` stands on the bar. `placesOf(app)` (`/seat`) lists them.
2. **Keep a lens only a home links to off the bar.** A lens may be `hidden: true` (the set-lens-hidden edit): off the bar and the page list, still at its address; set-lens-hidden on a kind (`title: "party"`) writes `hide`.
3. **Name a view the host keeps** (a script view, by its manifest `name`) as `view:<name>` in `order`, `first` and `primary`: listed among the lists where ordered, opened on, stood up. The declaration cannot know the host's views, so `graview check` notes one not registered here ("not drawn here yet") rather than refusing it; how a host hands its manifests (`views` to `editDocument`, `compileDocument`, `placesOf`) is `graview-host-page`.
4. **Draw the home as data** (FR-81): `home`, blocks as in `graview-view-specs` (`views.home`), replaces the gallery's body, and the app opens on it (FR-136): 40 blocks at its top (a group is one; 120 in all), and a `figure` may say `emphasis: "large"`.
5. **Or let the jobs lead it.** No home, and `purpose.jobs` (the face handed `app`): the home opens on the jobs. The first with records waiting is the title, its count, five records, its `act` on each; others follow smaller, one with nothing waiting a quiet line, the gallery after. A drawn home answers a job only by listing its kind (`design-job-unanswered`). `composeDesign(document)` (`@graview/core/compose`) proposes jobs (`inferJobs`), a home, rows and glances where missing, the critic's edits and an accent, as one change.

### A list arranged is a link

A kind's list is arranged in the shared words a lens carries in its fragment — `?sort=due:desc`, `?filter=done:false`, `?group=due:month`, `?q=tape` — so an arrangement is a link somebody can send; `?by=`, `?<edge>=<id>`, `?with=` and `?past=1` still land. What a list offers to filter by and opens in is `graview-lists`.

### Worked examples

- `apps/todo/src/domain/app.ts` — the places that stand on the bar, and the jobs its home leads with
- `apps/rota/src/domain/app.ts` — a rota's kinds and the lenses on its bar
- `packages/core/src/app-places.ts` — every finding below, said in one place

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js   # or: graview check --document app.json
graview describe ./dist/domain/app.js                  # the lenses drawn as places, and their addresses
```

`graview check` says `pages-kind-unknown` for a kind `order` or `hide` names and nobody declared, `pages-first-unknown` for a `first` that is no place, `pages-first-beside-home` when a visit lands beside a drawn home, `pages-primary-unknown`, `pages-primary-hidden` and `pages-primary-many` for a bar that cannot stand what it was asked to, `pages-view-unknown` and `pages-view-not-drawn-here` for a kept view it cannot find, and `job-*` for a job it cannot answer. Each names the edit.

Then open the app as a new visitor: it lands where `first` says, the bar stands what `primary` names in `order`, a hidden kind is still at its address and in Find, and a list's arranged address, sent and opened, opens arranged.

### What the check cannot see

- Whether the order is the one people work in. It holds the names to real places; which leads is a judgment about the people.
- Whether a hidden kind is missed. Off the bar is still at its address; whether anybody finds it there is for a person to see.
- Whether the jobs are the right jobs. `inferJobs` proposes from the declaration; the questions people bring are theirs to say.

---

Arrange a Graview app's places — which kinds and lenses stand on the bar and in what order, which are kept off it, where a new visit lands, what the home opens on (blocks, or the jobs its people bring) and a list arranged as a link — declared under pages, home and purpose, and judged by graview check and placesOf rather than by clicking around.

The page: https://graview.dev/docs/skills/graview-arrange-places.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
