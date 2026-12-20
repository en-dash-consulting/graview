# graview-view-links

`graview-view-links` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Send a person from a Graview worker view to a record, a place or a list — an <a data-record> or <a data-place>, a whole card or row that opens on a click, a phone's tap and Enter, a link out to an address a record holds, a jump to a section, a tab or an open record of the view's own kept in the address so Back returns to it — narrowed and to a section, and prove each lands by pressing it on a phone as well as a desk rather than assuming a link the describer lists goes where it says.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Links in a worker view

A worker view (`graview-worker-view`: its manifest and its global; `graview-worker-view/examples/limits.md`: its limits) writes no address of the page's: an `href` it built is never drawn. What it may link to is a record, a named place or a kind's list of this app, and the host makes that a link and follows it, on its page and in the city, only to what the viewer may see.

**Go somewhere with a link, do something with a button.** `<a data-record>` or `<a data-place>` to go; `<button>`, or `<button data-act>` (`graview-view-forms`), to do. Style both as you like: the host resets a button and a link it made to the words around them at no specificity, so your own class always wins. A `<div>` or `<span>` with a `graview.on("click")` handler is reached by no keyboard and is nothing to a screen reader: do not draw one. A list of records is a list of `<a data-record>`, never `graview.on("click", "[data-id]", … navigate)`.

### A link

`<a data-record="offer:7">` and `<a data-place="the-packages">` are links the host follows. On the routed pages the host gives each the address it goes to as its `href` (`/a/<app>/offers/offer%3A7`), so it shows on hover, copies, and opens in a new tab on Cmd- or Ctrl-click or a middle click; a plain click, a tap and Enter stay in the app. On the scene, which has no addresses, it is given the keyboard and a link's role instead — and so in an embed whose host keeps its own addresses (memory routing), unless the host says its address for a page with the embed's `hrefOf`. A `<button data-record>` goes there too. `<a href>` goes out only to an address a record was handed — its own url, `mailto:`, `tel:` (below). A destination is a record's id, else a place by its slug or its title (`data-place="songs-by-writer"` or `"Songs by writer"`), else a kind's list (`features` or `feature`); any other says why, naming the places. A titled view of many is a place too, at `/places/<its title as a slug>`: `data-place="live-threats"` reaches the view "Live threats", and the check knows it when its host hands the views it keeps. The Scene and the home are places by name as well: `data-place="overview"` (or the Scene's own title, "The map") goes to the Scene's overview — on the pages its own address, on the Scene everything from above — and `data-place="home"` to the front page; a lens goes by its slug, `data-place="the-board"`. The check and the page read one vocabulary (`placeNamesOf` on `@graview/core/navigate`), so a name the check passes the page follows. From code, `graview.navigate("offer:7")` and `graview.navigate("overview")` go by the same rules. A place or a view whose manifest says `roles: ["coach", "visitor"]` is a place only to those roles: any other seat is not offered it and its address lands nowhere. A view of many that says `present: true` opens its place full screen, a `data-slide` at a time: arrows and Page Up/Down step, F goes full screen, Escape leaves. After Leave the place is drawn in the page with every slide shown, unless the view draws otherwise: `examples/a-deck.js` draws thumbnails that open it (`props.deck`, `graview.present(n)`); `a-talk.js` leads. A slide about one record is named by its id alone (`data-slide="${task.id}"`), never its title or a name built around the id: a follower who may not see that record is told no name, and holds where they are. Name any other slide in the manifest (`slides: ["opening", "close"]`: lower-case letters, digits and hyphens); one it does not list is followed by its number where not everybody sees every record.

In SVG the same `<a data-record>` is a link — a timeline's dot, a map's pin — with its address, the keyboard and Enter: `<svg role="group" aria-label="…"><a data-record="amendment:19" aria-label="19th, 1920"><circle …/></a></svg>`. It takes no `href` of yours; a link out is an HTML one.

### Links out

`<a href="${node.url}">` is drawn where the address is one a record the view was shown holds, as it holds it — an `https:` page, a `mailto:`, a `tel:` — or an `https:` address on an origin the host lists (`links: { origins }` on the view's definition and a headless run). The host opens it in a new tab, no opener, no referrer, marked ↗. An address you build, `javascript:`, `data:` or `http:` is refused: a link a view made could carry what it reads out.

A page of your own in a frame draws no link out: it calls `guest.open({ record, field })` from a press, and the host opens what the record holds, showing the person an address first unless another person wrote it (`graview-embed`, its frame-view example).

### A card that opens

A whole card or row with `data-record` opens its record on a click, a phone's tap anywhere inside it and Enter, with an `<a>` to the same record on its heading for the keyboard; a button or field inside keeps its own press. How, and what makes a card no link: `examples/cards.md`.

### Narrowed, and to a section

A list or a lens may be gone to **narrowed**: `where: { stage: "building" }` in navigate, `data-filter="stage:building"` on a link — the words the list's own arranging line writes, so the address is `/features?filter= stage%3Abuilding` and can be shared. A lens narrows the records it is handed; a blocks lens lists what its own `where` says. Any destination may take a **section**, a heading's words or an element's id (`section: "Every feature"`, `data-section`): the page scrolls there and gives it the keyboard (`#every-feature`). On the scene a list is the kind's stop narrowed (`in.filter`); a section is looked for there too. A filter on a field the kind lacks, or a choice it lacks, goes nowhere and says why (`Features have no field "stag" to filter by; they filter by …`), so link to the list narrowed rather than to a lens per filter; a lens kept only as a link target can be hidden (set-view-hidden, `graview-pages/examples/arrange-places.md`).

### A jump, what is in sight, and a file

`<a href="#eras">` jumps to an element of the view's own: the host scrolls it to the top, below its own sticky bar, gives it the keyboard and leaves the address alone. A scroll margin on it (scroll-margin-top) clears a sticky header you draw. The elements jumps name, and any with `data-sight`, are watched as the page scrolls: the one in sight is `data-in-sight`, its jumps `aria-current="location"`, and the view hears `sight` on it (`graview.on("sight", "section", …)`). `<a data-file="${node.id}" data-field="contract">` opens a record's file in a tab of its own; `data-download` downloads it under its own name.

### Its own place, kept in the address

A view with tabs, a record opened in itself or a search keeps where it is in one short string: `graview.here("members")` is a new entry in the browser's history, `graview.here("members|ada", { replace: true })` writes in place (what a person types), `graview.here(null)` keeps none. The host hands it back as `props.here` on every push: after the call, on first load, after Back and Forward, a reload, a copied link (`/?view.here=members`, or `index.html#/?view.here=members`). Draw from `props.here` alone and keep no copy in a variable: a tab kept in a variable is what Back skips. A new entry follows something a person did in the view (a click, a key, something typed), and one press is one entry: called twice in a handler, on a timer, or on the first push to choose a default, it is written in place. At most 512 bytes, not beginning with `~` (the host's mark), ids and words, never a record's text; read it as a guess, since anyone can type one (an unknown tab is the first tab). Only the view drawn as its page's own (a home, a list, a record's page, a place) is in the address; a card or a preview keeps its place while it is drawn. `examples/tabs.js` is a home with tabs, an open record and a search.

### A column the menu knows

Mark a region that holds one value of a field `data-column="status:doing"` (and `data-column-kind="task"` where the place is not that kind's; a heading's words in `data-column-label`). A right-click there offers "Add a task in Doing" — the add act with `status` given — and "Show only Doing"; on a card, "Move to Done" (`examples/columns.js`).

### Then find out whether it worked

1. `graview check` the app the view links into: a link is only as sound as the records and places it names.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` says every `data-record` or `data-place` that names nothing the seat was shown and no place, and every filter that goes nowhere, and presses each link, jump and file link: one that goes nowhere fails. `--press ".card h3"` presses there and says where the host would go, or that the press is a button's of its own. `--audit` holds what it drew to the keyboard and screen-reader rules (`graview-worker-view/examples/accessibility.md`). `--here "offers|offer:7"` runs it at a place of its own, as a copied link would.
3. Open it on a phone, 390 pixels wide with touch, and tap each link and card (`examples/cards.md`). On a desk, Tab through the view: every link is reached, with a ring; Enter follows it, and Cmd-click on an `<a data-record>` opens it in a new tab.
4. Follow each link narrowed and to a section, and see it land where it says. Where the view keeps its place: change tabs, press Back, reload.

### What the check cannot see

`graview check` judges the declaration, not the view. A headless run lays nothing out, so it cannot see a link covered by something drawn over it, or one too small to tap. Only tapping it on a phone does. Nor can it see a link that goes somewhere true but unhelpful.

### A card that opens

A worker view's links (`graview-view-links`) go somewhere on a click, a tap and Enter. A card or a row is a bigger target than its title, and on a phone a person taps wherever their thumb lands. **Mark the card with `data-record`, put an `<a>` to the same record on its heading, and the host does the rest.** Do not work around it.

#### The card

Any element with `data-record` or `data-place` is a link, not only an `<a>`:

```html
<div class="card" data-record="threat:7">
  <h3><a data-record="threat:7">Invoice phishing</a></h3>
  <span class="badge">critical</span><span class="badge">new</span>
  <p>Forty mailboxes got the fake invoice.</p>
  <button data-more="threat:7">More</button>
</div>
```

The heading's `<a>` is the keyboard's and the screen reader's link; the card, a `<div>` or an `<li>` alike, takes no role and no tab stop of its own, and is a bigger target: the host draws it with a pointer, `touch-action: manipulation` and a faint tap highlight, and follows it on a click and a phone's tap anywhere inside it — its heading, a badge, a line — unless the press lands on something with a press of its own: a button, a field, a `data-act`, a lightbox, a drop target, a control's `role`, another link. So "More" above toggles and opens nothing, and the audit finds no link inside a link.

A card with no such `<a>` is given the keyboard and `role="link"` itself (a list's item keeps its role; a table's row gives the keyboard to its first cell); then it may hold no button, and a heading that links elsewhere is a link inside a link.

#### When a card is not a link

It is no link when it is a press scope: a `fieldset` or `role="group"` (the record a form's acts are done to), an element with `data-act`, `data-lightbox`, `data-drop` or `data-field`, a field, or an element that holds a field to type into or pick from (a checkbox inside leaves its row a link). Link such a card's title instead: `<h3><a data-record="…">`.

Do not work around it: no `data-open` with `graview.on("click", …, graview.navigate)`, no `pointer-events: none` on a card's children, no `touch-action` of your own. A card that should do something of its own on a press carries `data-key`, not `data-record`, and `graview.on`.

#### Its line to the city

The same mark draws a line: at Nearby on the one face, each `data-record` element in sight has one from the page's edge to that record's building, as a built-in page's rows do — none for an id that is no record or one the seat cannot see — and a view of one record that marks nothing still has its one line, to that record. A `data-record` element counts as shown even when hidden, so the Connected list does not say it again.

#### How a tap reaches the view

A phone makes a tap a `click` on what the finger landed on; iOS does so only on what looks pressable, which is why the host draws every link with a pointer. The host hears it on the view's shadow root, follows a link first, then tells the view, which hears `click` as it hears a mouse's: `graview.on("click", ".card", (e) => …)` is handed `e.target`, what the finger landed on, and `e.element`, the element the selector matched at or above it, so a tap on a card's heading hands the card.

#### Then find out whether it worked

1. `graview check` the app the view links into: a card is only as sound as the record it names.
2. `graview view check view.js --app <app> --manifest manifest.json --seed <seed.json> --roles <role>` says each `data-record` that names nothing the seat was shown, and presses each card. `--press ".card h3"` presses there and says where the host would go, or that the press is a button's of its own; `--audit` finds a button inside a card that opens (`graview-worker-view/examples/accessibility.md`).
3. Open it on a phone, 390 pixels wide with touch: tap a card's heading and a badge inside it, and see the record's page; tap a toggle inside it, and see it toggle and stay.
4. On a desk, Tab through the view: each card's link is reached once, with a ring; Enter opens it, and Cmd-click on its `<a>` opens it in a new tab. At Nearby, each card in sight has its line.

#### What the check cannot see

A headless run lays nothing out, so it cannot see a card covered by something drawn over it, a card too small to tap, or one that looks like it opens and holds a field. Only tapping it on a phone does.

*From `examples/cards.md`.*

---

Send a person from a Graview worker view to a record, a place or a list — an <a data-record> or <a data-place>, a whole card or row that opens on a click, a phone's tap and Enter, a link out to an address a record holds, a jump to a section, a tab or an open record of the view's own kept in the address so Back returns to it — narrowed and to a section, and prove each lands by pressing it on a phone as well as a desk rather than assuming a link the describer lists goes where it says.

The page: https://graview.dev/docs/skills/graview-view-links.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
