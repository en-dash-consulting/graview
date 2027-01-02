# graview

## 0.4.21

### Patch Changes

- 603c1e3: A composer says who reads what is sent, above its box and before the first word: where people who open the app's link may read the room, the room's composer, a record's thread, a reply's box and Talk's composer say "People who open this app's link can read this, with your name.", and the field is described by it. The host says who comes by the link as `linkSeat` on the page's context and on `mount`'s options (`LinkSeat` from `@graview/core`: the seat signed-out visitors share, the seat of a signed-in person on the link with the role the link gives, a list of both, or `null` where only members come in), and the notice follows it and the declaration as either changes. Unsaid, it errs toward telling: the framework's own rule is that the link's people read, so only a room whose readers the link's seats hold no role of, a thread on a kind no sight shows them, and a room to the owners say nothing. `graview preview` hands its page `null` on this machine alone and says nothing where other machines reach it (`linkSeat` on its options). An agent that posts for a member into such a room is told so in the act's answer (`readers`, one line; `linkSeat` on the tool runtime's options).
  
  A composer closed to the seat no longer says "Only  may post here." to a visitor: a visitor, a person on the link whatever role it gives, or a room that names no roles, is told "Only the app's members may post here." A page handed only its seat's view judges that seat. A member kept out of a room is still told who may post.
  
  An act no role can take is marked on its refusal (`Refusal.noRoleCan`), and a record's and a list's page, a problem's repairs, the Inspector's struck acts and the first screen's way in say it only to a seat that may change the app (one the declaration lets, or a member the host handed the studio's door). A refusal names the roles that could take an act to members only: a visitor or a person on the link is told "only the app's members may", in the words and in the struck act's mark (`data-withheld="members"`).
  
  Compatibility: stored data, the wire and declarations are unchanged; the derived tool names and input schemas are unchanged, and the answer to post-message may carry `readers`. `linkSeat` is a new optional field on a page's context, `mount`'s and the preview's options and the tool runtime's options, and a refusal that carries `noRoleCan` says the same sentence as before.
- Updated dependencies [36b482f]
- Updated dependencies [6717dfc]
- Updated dependencies [1bcf528]
- Updated dependencies [603c1e3]
- Updated dependencies [d5f17ca]
- Updated dependencies [7cff602]
  - @graview/core@0.4.21
  - @graview/ship@0.4.21
  - @graview/tools@0.4.21
  - @graview/guest@0.4.21
  - @graview/hub@0.4.21
  - @graview/skills@0.4.21

## 0.4.20

### Patch Changes

- Updated dependencies [438ff0f]
- Updated dependencies [cd65c8b]
- Updated dependencies [cd65c8b]
- Updated dependencies [62f93e9]
- Updated dependencies [62f93e9]
- Updated dependencies [39c3241]
- Updated dependencies [cd65c8b]
- Updated dependencies [f8c17c1]
- Updated dependencies [0057270]
- Updated dependencies [0fa5b91]
  - @graview/core@0.4.20
  - @graview/ship@0.4.20
  - @graview/guest@0.4.20
  - @graview/hub@0.4.20
  - @graview/tools@0.4.20
  - @graview/skills@0.4.20

## 0.4.19

### Patch Changes

- Updated dependencies [0cce064]
- Updated dependencies [b293543]
- Updated dependencies [a4f8de4]
- Updated dependencies [6ec7172]
  - @graview/core@0.4.19
  - @graview/guest@0.4.19
  - @graview/tools@0.4.19
  - @graview/hub@0.4.19
  - @graview/ship@0.4.19
  - @graview/skills@0.4.19

## 0.4.18

### Patch Changes

- Updated dependencies [298dbe4]
- Updated dependencies [1a0db8d]
- Updated dependencies [e5bfcb2]
- Updated dependencies [e013509]
- Updated dependencies [d1d2176]
- Updated dependencies [2c99058]
- Updated dependencies [1a5f6b2]
  - @graview/ship@0.4.18
  - @graview/core@0.4.18
  - @graview/guest@0.4.18
  - @graview/skills@0.4.18
  - @graview/hub@0.4.18
  - @graview/tools@0.4.18

## 0.4.17

### Patch Changes

- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [743633e]
- Updated dependencies [e9c5da6]
- Updated dependencies [2dbf26c]
- Updated dependencies [06abea3]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
  - @graview/guest@0.4.17
  - @graview/core@0.4.17
  - @graview/ship@0.4.17
  - @graview/skills@0.4.17
  - @graview/hub@0.4.17
  - @graview/tools@0.4.17

## 0.4.16

### Patch Changes

- Updated dependencies [5dc3bb7]
- Updated dependencies [637c1b0]
- Updated dependencies [66f7287]
- Updated dependencies [8f6d613]
- Updated dependencies [c79486d]
- Updated dependencies [bfd8a48]
- Updated dependencies [850d635]
- Updated dependencies [876e077]
  - @graview/core@0.4.16
  - @graview/guest@0.4.16
  - @graview/ship@0.4.16
  - @graview/tools@0.4.16
  - @graview/hub@0.4.16
  - @graview/skills@0.4.16

## 0.4.15

### Patch Changes

- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [beec11c]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
- Updated dependencies [3d6be16]
  - @graview/core@0.4.15
  - @graview/ship@0.4.15
  - @graview/tools@0.4.15
  - @graview/skills@0.4.15
  - @graview/guest@0.4.15
  - @graview/hub@0.4.15

## 0.4.14

### Patch Changes

- Updated dependencies [180612e]
- Updated dependencies [180612e]
- Updated dependencies [38e6c03]
- Updated dependencies [180612e]
- Updated dependencies [1d08ab1]
- Updated dependencies [6becb4c]
- Updated dependencies [9a68395]
- Updated dependencies [915d1dc]
- Updated dependencies [6fb1bdd]
- Updated dependencies [80ae110]
- Updated dependencies [38e6c03]
- Updated dependencies [d754b79]
- Updated dependencies [3da4aa3]
- Updated dependencies [d754b79]
- Updated dependencies [df8db48]
- Updated dependencies [d754b79]
- Updated dependencies [38e6c03]
- Updated dependencies [8ad942c]
  - @graview/guest@0.4.14
  - @graview/core@0.4.14
  - @graview/tools@0.4.14
  - @graview/ship@0.4.14
  - @graview/skills@0.4.14
  - @graview/hub@0.4.14

## 0.4.13

### Patch Changes

- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [67b61ed]
  - @graview/core@0.4.13
  - @graview/tools@0.4.13
  - @graview/guest@0.4.13
  - @graview/ship@0.4.13
  - @graview/hub@0.4.13
  - @graview/skills@0.4.13

## 0.4.12

### Patch Changes

- Updated dependencies [9e126b2]
- Updated dependencies [5ff3a38]
- Updated dependencies [591085a]
- Updated dependencies [4880533]
  - @graview/core@0.4.12
  - @graview/ship@0.4.12
  - @graview/tools@0.4.12
  - @graview/guest@0.4.12
  - @graview/hub@0.4.12
  - @graview/skills@0.4.12

## 0.4.11

### Patch Changes

- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [9ffcbb0]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [1a23d09]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
- Updated dependencies [c7d9d31]
  - @graview/core@0.4.11
  - @graview/guest@0.4.11
  - @graview/skills@0.4.11
  - @graview/ship@0.4.11
  - @graview/hub@0.4.11
  - @graview/tools@0.4.11

## 0.4.10

### Patch Changes

- Updated dependencies [c8a0867]
- Updated dependencies [01a0322]
- Updated dependencies [32726b1]
- Updated dependencies [0cd67a2]
- Updated dependencies [f0089ff]
- Updated dependencies [f0089ff]
- Updated dependencies [629c350]
- Updated dependencies [07b67cf]
- Updated dependencies [c8a0867]
- Updated dependencies [c86c82c]
- Updated dependencies [4d0e035]
  - @graview/core@0.4.10
  - @graview/ship@0.4.10
  - @graview/guest@0.4.10
  - @graview/tools@0.4.10
  - @graview/skills@0.4.10
  - @graview/hub@0.4.10

## 0.4.9

### Patch Changes

- Updated dependencies [95ee284]
- Updated dependencies [9d97661]
- Updated dependencies [4da6518]
- Updated dependencies [d4384ec]
  - @graview/core@0.4.9
  - @graview/guest@0.4.9
  - @graview/ship@0.4.9
  - @graview/hub@0.4.9
  - @graview/tools@0.4.9
  - @graview/skills@0.4.9

## 0.4.8

### Patch Changes

- Updated dependencies [fb11874]
- Updated dependencies [39d66bd]
- Updated dependencies [ed48f2e]
- Updated dependencies [e541d73]
- Updated dependencies [bc0fc48]
- Updated dependencies [aadba55]
  - @graview/core@0.4.8
  - @graview/guest@0.4.8
  - @graview/hub@0.4.8
  - @graview/ship@0.4.8
  - @graview/tools@0.4.8
  - @graview/skills@0.4.8

## 0.4.7

### Patch Changes

- Updated dependencies [6c01a69]
- Updated dependencies [7d3215e]
- Updated dependencies [1eacc3b]
- Updated dependencies [b425bf6]
- Updated dependencies [b179ce6]
- Updated dependencies [38265e5]
- Updated dependencies [87bdac3]
  - @graview/core@0.4.7
  - @graview/guest@0.4.7
  - @graview/hub@0.4.7
  - @graview/ship@0.4.7
  - @graview/tools@0.4.7
  - @graview/skills@0.4.7

## 0.4.6

### Patch Changes

- Updated dependencies [1ef09d8]
- Updated dependencies [3a04c50]
- Updated dependencies [1ef09d8]
- Updated dependencies [60980ec]
- Updated dependencies [1767fd4]
- Updated dependencies [ef52b8e]
- Updated dependencies [2fe3b2e]
- Updated dependencies [2fe3b2e]
- Updated dependencies [0e8f8ae]
- Updated dependencies [90b1794]
- Updated dependencies [db8b147]
- Updated dependencies [c2d1095]
- Updated dependencies [1ef09d8]
- Updated dependencies [eab42fe]
- Updated dependencies [5008266]
- Updated dependencies [ede7faa]
- Updated dependencies [ee4a5b6]
- Updated dependencies [93253e7]
- Updated dependencies [ede7faa]
- Updated dependencies [792840d]
- Updated dependencies [2b86ce7]
  - @graview/core@0.4.6
  - @graview/guest@0.4.6
  - @graview/skills@0.4.6
  - @graview/tools@0.4.6
  - @graview/ship@0.4.6
  - @graview/hub@0.4.6

## 0.4.5

### Patch Changes

- Updated dependencies [6cbf655]
- Updated dependencies [7fabf21]
- Updated dependencies [c6635b5]
- Updated dependencies [fc74f0b]
- Updated dependencies [017ab26]
- Updated dependencies [bca8dd4]
- Updated dependencies [686bb87]
- Updated dependencies [2b0e815]
- Updated dependencies [65b7f97]
- Updated dependencies [6cc6306]
  - @graview/core@0.4.5
  - @graview/ship@0.4.5
  - @graview/guest@0.4.5
  - @graview/hub@0.4.5
  - @graview/tools@0.4.5
  - @graview/skills@0.4.5

## 0.4.4

### Patch Changes

- Updated dependencies [c812533]
- Updated dependencies [bc81143]
- Updated dependencies [e64e291]
- Updated dependencies [ec73bc9]
  - @graview/core@0.4.4
  - @graview/ship@0.4.4
  - @graview/skills@0.4.4
  - @graview/guest@0.4.4
  - @graview/hub@0.4.4
  - @graview/tools@0.4.4

## 0.4.3

### Patch Changes

- Updated dependencies [558c52b]
  - @graview/core@0.4.3
  - @graview/ship@0.4.3
  - @graview/guest@0.4.3
  - @graview/hub@0.4.3
  - @graview/tools@0.4.3
  - @graview/skills@0.4.3

## 0.4.2

### Patch Changes

- Updated dependencies [77642eb]
- Updated dependencies [33b985b]
- Updated dependencies [e47b187]
- Updated dependencies [df73b91]
- Updated dependencies [6d4963a]
- Updated dependencies [d1211f2]
- Updated dependencies [1f6271b]
- Updated dependencies [2e139fa]
- Updated dependencies [e6eb04a]
- Updated dependencies [6664976]
- Updated dependencies [ec2e726]
- Updated dependencies [02b5d78]
- Updated dependencies [75dcce7]
- Updated dependencies [bf4b3e1]
- Updated dependencies [c7499d1]
- Updated dependencies [4e62b79]
  - @graview/core@0.4.2
  - @graview/ship@0.4.2
  - @graview/tools@0.4.2
  - @graview/guest@0.4.2
  - @graview/skills@0.4.2
  - @graview/hub@0.4.2

## 0.4.1

### Patch Changes

- eee467a: `graview preview` draws the one face, as every embed has since 0.2.17: each place's page over the app's city, with Page, Nearby and Map. Its page drew the routed face, with the old Scene and Pages in the menu, unless its address said `?graview-one-face=1`, so the first app a stranger met through graview.dev's start prompt (`npx graview preview app.json --seed seed.json`) was the face an embed no longer draws. Now the page asks for the one face unless its address says `?graview-one-face=0`, as a host says `sceneUnderPages: false`; `?graview-one-face-panel` and `?graview-host-top` are read without `=1`. The hub's page for an app nobody else holds is the same page, and draws the same face. `graview shots` photographs the one face: a full-page picture of a place the window scrolls, as the one face's page is, now grows the window to the whole place rather than stitching it, so the level control stands at the picture's foot and not partway down the place. `graview shots --faces scene` pictures each place's stop on the routed face's Scene (`?graview-one-face=0`), since the one face takes the overview's address to its Map and keeps no stop. The home's "Original" link is a target 24 pixels tall, as it can stand by the level control at the window's foot.
  
  Compatibility: the pages `graview preview`, `graview shots` and the hub serve draw the one face where they drew the routed face; `?graview-one-face=0` on the address draws the routed face as before, and `?graview-one-face=1` still draws the one face. A harness or script that opened the preview for the routed face's Scene and Pages in the menu passes `?graview-one-face=0`. Shots of a place taller than the window are taken with the window grown to it. The word is taken off the address once read, so a reload of a page opened with `=0` draws the one face. A new project's AGENTS.md and `graview preview --help` say the one face.
- Updated dependencies [261c25c]
- Updated dependencies [81e8ea4]
- Updated dependencies [eee467a]
  - @graview/core@0.4.1
  - @graview/ship@0.4.1
  - @graview/skills@0.4.1
  - @graview/guest@0.4.1
  - @graview/hub@0.4.1
  - @graview/tools@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [471e78e]
- Updated dependencies
- Updated dependencies [7c23ead]
- Updated dependencies [953f262]
  - @graview/core@0.4.0
  - @graview/guest@0.4.0
  - @graview/hub@0.4.0
  - @graview/ship@0.4.0
  - @graview/tools@0.4.0
  - @graview/skills@0.4.0

## 0.3.16

### Patch Changes

- Updated dependencies [14e3676]
- Updated dependencies [c000c8d]
- Updated dependencies [37c96bb]
- Updated dependencies [2a2c6df]
- Updated dependencies [d57ccd4]
  - @graview/core@0.3.16
  - @graview/hub@0.3.16
  - @graview/ship@0.3.16
  - @graview/tools@0.3.16
  - @graview/guest@0.3.16
  - @graview/skills@0.3.16

## 0.3.15

### Patch Changes

- 9fda420: A site: an app whose home is a public website (Graview HQ feature:f-site-starter-and-site-mode). `graview create --template site` writes one, a small agency's homes and the words on its page as records: one store, the design at `/` (its worker view, `views/site.js`, the home's view at the page's whole width) and the owner's desk, the derived pages, at `/desk`. The declaration says it once, `pages: { site: { desk, mark, members, theme } }`, and every face reads the same answer for a seat through `siteFaceFor(pages, principal)` (on `@graview/core` and `@graview/pages`): a visitor (nobody signed in, a host's shared seat, a `visitor`, or a seat holding none of `members`) is drawn the design alone, and a member the app as it always was. `PagesApp` draws a visitor no bar, Find, way back or trail, routes them only the home and the app's own routes (any other address lands home), and hands their page only what a design draws with: the store, the seat, the app, its words and look, a visitor's forms and the sign-in, never the AI, the people, who is here, kept views, exports, files, history, the seat or the studio a host may put on the same context. With `mark: true` and a desk it draws one small "Desk" link at the corner. The face is how a page is drawn; what a seat may see and change is still the policy's. The starter, as scaffolded, is a preview in one browser: the address says which face is drawn, and the store is the browser's until a host serves it. A host leaves the theme's stylesheet off a visitor's page where `themed` is false, as the starter's `src/main.tsx` does; `theme: true` keeps it. `PagesApp` takes `site` too, to say it for a code app, or `false` to draw everybody the app's face.
  
  Page copy needs no act: a kind marked `content: { editableBy: "owner" }` (a word or a list of roles, in a document or on `defineNode`) has its derived edit, `edit-<kind>`, granted to those roles on that kind (never an act of the app's own by that name), and `graview check` no longer warns that nothing can change its fields (`content-role-unknown` names a role the policy has nowhere). A project marks a JSON file its face rightly reads as an asset in its `package.json`, by path with its reason (`"graview": { "assets": { "src/site/lot.json": "the lot's survey, drawn as the plan" } }`, a folder ending in `/`), and `face-reads-content-beside-the-graph` stands down for it; a mark with no reason silences nothing and says so. `graview document <entry> [--out <file>] [--json]` writes a code app's declaration as a document, compiled first (with `--json` it prints the document and what it left out, and still writes `--out`), and lists what it left out, each at its path, a rule judged in code now naming the repairs it works out.
  
  Compatibility: additive. `PagesArrangement` and a document's `pages` take `site`, a kind takes `content`, `PagesAppProps` takes `site`, and `siteFaceFor`, `siteOf`, `isSiteMember` and `SITE_VISITOR_WITHOUT` are new exports; an app that declares neither draws and checks as before. A folded app's policy carries one more framework grant per content kind, which `toDocument` writes back as the kind's `content`. `graview document` is a new command, and `create --template site` a new starter. Ops, stored formats and the wire are unchanged.
- Updated dependencies [97d7658]
- Updated dependencies [e3d4848]
- Updated dependencies [9fda420]
- Updated dependencies [72f3842]
- Updated dependencies [3c74ab0]
  - @graview/core@0.3.15
  - @graview/guest@0.3.15
  - @graview/skills@0.3.15
  - @graview/ship@0.3.15
  - @graview/hub@0.3.15
  - @graview/tools@0.3.15

## 0.3.14

### Patch Changes

- Updated dependencies [d5f1e29]
- Updated dependencies [8a2952e]
- Updated dependencies [a491d35]
- Updated dependencies [a096edc]
  - @graview/core@0.3.14
  - @graview/guest@0.3.14
  - @graview/tools@0.3.14
  - @graview/ship@0.3.14
  - @graview/hub@0.3.14
  - @graview/skills@0.3.14

## 0.3.13

### Patch Changes

- Updated dependencies [425ec13]
- Updated dependencies [f6bc49a]
- Updated dependencies [03fd217]
  - @graview/core@0.3.13
  - @graview/skills@0.3.13
  - @graview/ship@0.3.13
  - @graview/tools@0.3.13
  - @graview/guest@0.3.13
  - @graview/hub@0.3.13

## 0.3.12

### Patch Changes

- Updated dependencies [89e027d]
  - @graview/core@0.3.12
  - @graview/ship@0.3.12
  - @graview/guest@0.3.12
  - @graview/hub@0.3.12
  - @graview/tools@0.3.12
  - @graview/skills@0.3.12

## 0.3.11

### Patch Changes

- 637ec34: A public app is found by search engines, answer engines and AI assistants. Each page says what it is: its title, description, canonical address, share card and schema.org data. A sitemap and robots rules list only what a signed-out visitor may open, `llms.txt` lists the app's public places for an assistant, and each public page is readable as plain HTML or as Markdown (`.md`) without running the page. Everything is read as the seat a signed-out visitor is served, so a record or a field a visitor may not see, or an edit not yet published, is in none of it. One key in the declaration, `findable`, says how: a title and description of the app's own, whether AI crawlers may read it, the kinds, places and records to leave out (hide holds on every page), and what each kind is (`event`, `place`, `product`, `article`, `person` or `faq`) with the field that fills each property; `findable: false` turns it off and every page says noindex. `graview check` names what it points at that the app has not got (`findable-kind`, `findable-place`, `findable-property`, `findable-field`) and warns of a question with no answer and a title or description too long for a result. `@graview/pages/found` answers every route (`answerFound`) and writes a page's head alone (`foundHead`) for a host of its own; `graview serve` answers them for an app whose policy shows signed-out visitors its records, at the address `--site` names. The found pages are answered from a cache until the app changes or publishes. `@graview/core/findable` holds the properties each type fills and the checker's words.
  
  Compatibility: additive. `findable` is a new optional key of the declaration and the document (`false` or an object), carried by the studio; an app that says none is found with defaults only where its host serves it signed out. `graview serve` now answers `/robots.txt` for every app, and, for one whose own policy shows the signed-out seat a record, `/sitemap.xml`, `/llms.txt`, a page's Markdown and a page's plain HTML at its address, where it answered 404 before; the store's own routes are unchanged. `renderPlace` takes `head` (a title and markup for its head). New entries `@graview/core/findable` and `@graview/pages/found`.
- Updated dependencies [637ec34]
- Updated dependencies [958acb3]
- Updated dependencies [e014673]
  - @graview/core@0.3.11
  - @graview/ship@0.3.11
  - @graview/tools@0.3.11
  - @graview/guest@0.3.11
  - @graview/hub@0.3.11
  - @graview/skills@0.3.11

## 0.3.10

### Patch Changes

- e6b154c: A frame view hears the window it is seen through, and asks its host to open a link, send a form and hand it a file (HQ feature:f-frame-view-window-open-form-file). `guest.onViewport(fn)` is told which part of the frame a person sees, once an animation frame at most and only while it is in sight, and a manifest's `height: "window"` makes a place or a home exactly the visible area, scrolling inside itself, so `position: sticky` pins. `guest.open({ record, field })` opens the link, email, phone or file a record holds and `guest.openForm(form)` the app's visitor form, from a person's press; `guest.submitForm(form, values)` sends that form from inside the view as its own page does, as does `<button data-form>` in a worker view; and `guest.file(record, field)` hands a declared file's bytes. The frame never names an address, its sandbox stays `allow-scripts` and its `connect-src 'none'`. `graview view check` makes each call a page makes of its host.
  
  A host hands the forms in as `forms: { href?, submit?, declared? }` (`HostForms`) on `mount`, `<Embed>`, `GraviewProvider` and the pages, and `hostForms` on `mountGuestView` and `mountWorkerView`; `remoteForms({ url })` from `@graview/ship/browser` sends them to a served store, which takes them at `POST /graview/forms/<name>` where `createStoreHandler({ forms })` says so: `true`, or a function asked of each form that may also answer `{ retryAfter }`. `graview serve` and `graview preview` do. An answer is sent as `application/json` and counts as whoever sent it: `limit` and `admit` are asked of it with the asking seat, and a host with no `limit` takes 30 a minute from one seat and 120 from everybody signed out together. Too many is a 429 as `/graview/ops` says one, `{ error, busy: true, retryAfter }` in milliseconds beside `Retry-After`. Both servers keep the view a change came through in the log (`view:<name>`).
  
  An address is shown to the person, in the host's own dialog, before it is opened, unless the log says another person of the app's wrote it: one the viewer wrote, a view wrote, a visitor sent or a seed holds is shown each time. So is anything a press in a view's first five seconds asks for. What is longer than 200,000 characters is refused rather than shown. A hosted page carries 0.5 KB more up front.
  
  Security and reliability fixes.
  
  Compatibility: an act from a view takes plain values alone (objects, lists, text, numbers, yes or no, and nothing), at most 200,000 of them and 12 million characters; a date or a list of bytes in its arguments is refused as `malformed`. `createStoreHandler` and `serveStore` record the view a change came through (`via: "view:<name>"`) where `viaClaimed` is unsaid; a host that gives its own should keep `view:` names. The guest protocol stays 1 and the changes to it are additive. The hello may carry `asks`, what the host does; a client answers `unsupported` at once where an older host's does not; an older guest is sent nothing new. A manifest takes `height`, `files` and `forms`, each optional. The wire gains `/graview/forms`, which takes no answer unless the host's `forms` says it does.
- Updated dependencies [e6b154c]
- Updated dependencies [04aaa28]
  - @graview/core@0.3.10
  - @graview/guest@0.3.10
  - @graview/ship@0.3.10
  - @graview/skills@0.3.10
  - @graview/hub@0.3.10
  - @graview/tools@0.3.10

## 0.3.9

### Patch Changes

- Updated dependencies [7825dd6]
- Updated dependencies [9274d4c]
  - @graview/core@0.3.9
  - @graview/guest@0.3.9
  - @graview/hub@0.3.9
  - @graview/ship@0.3.9
  - @graview/tools@0.3.9
  - @graview/skills@0.3.9

## 0.3.8

### Patch Changes

- bfc2c2f: Security and reliability fixes: a view's writes are held more closely.
  
  In an app where some records are read only by some members, a view changes a record by a person's press or by their confirmation. What a view's author does:
  
  - **A script view** binds each act to a button (`data-act`). `graview.act` from its own code applies only where every member sees every record, no kind links another app's records or is kept by the host, and the view reads no conversation.
  - **A frame view** calls `guest.act` as before. Where not every member sees every record, the host shows the person the act and every value it would write in its own dialog, and the act applies once they confirm it. A no answers `declined`, and every view on the page waits before it may ask again; after three noes a view asks again once the person presses in it. Ask from a button the person presses, once, and read the answer.
  - **A slider, a number or a date** in a press's form runs over the range the act's argument declares. Say `min`, `max` and `step` on the field in the declaration, and draw the view over the same. With one end declared, a slider runs on from it. Where some records are read only by some members, a press that carries a slider shows the person the act and its number first, and applies once they confirm it. A slider saved as it moves (`data-save`) is confirmed too, so its last move is not saved where the person leaves the page before they answer.
  - **A view that presents** lists its slides' names in its manifest (`slides: ["intro", "close"]`). A slide is followed by a listed name or by a record's id, and any other by its number. Where a deck stands is said as the person steps it from the keys or the buttons the host draws.
  - **What a view keeps** (`graview.mine`) is kept per viewer and never reaches another person. A view that names acts, in an app where every member sees every record, keeps its values and its place there apart from those it keeps anywhere else, and begins with its defaults on this version. A place does not begin with `~`, the host's mark.
  - **While a person is asked** about a change, the page stays where it is: a view's `navigate`, `present` and full screen are for after they answer.
  
  A host's page says `frame-src` with the one origin its frame views are served from, and the video players' it allows.
  
  `graview check` says which views need a press (`view-acts-from-code`) and which the person confirms (`frame-acts-confirmed`), for the views a pictures module registers as well as a host's; `graview view check` says them too, with a field drawn over another range and a slide its manifest does not list. Both read a script's code alone, not its comments or its words, and know a frame's guest by the names it is commonly given, for a view of any size; `graview check` counts a view that reads a conversation. A password shown and hidden again keeps what was typed. A hosted page loads 6.0 KB more up front, with this, Chat on the bar and the bar a host's own pages wear.
  
  Compatibility: **a script view in an app with a kind that links another app's records, or a kind its host keeps, or one that reads a conversation, needs a press (`data-act`) for each of its acts: `graview.act` from its code answers `press-only` there.** Where not every member sees every record, `guest.act` from a frame view or a kit worker view waits for the person's answer and may be answered `declined`, a refusal code new in this version; a host calling `createGuestHost` itself passes `confirm`, or such an act answers `press-only`. In those same apps a slider, a number and a date are drawn over the argument's declared range, and a slide its view's manifest does not list is followed by its number. **A view with `acts`, `accepts` or `present`, where every member sees every record, keeps `graview.mine` under `<name>:apart`**, per viewer like any other value, so its kept values begin afresh; a host's `viewerState` takes names of up to 69 characters, with a colon; where some records are read only by some members, the address word `view.here` begins with `~`, which the host takes off before the view reads it. Everything else works as it did where every member sees every record. The stored formats, the declaration, ops and tool schemas are unchanged; `view-acts-from-code` is now also a finding of `graview check`, and `frame-acts-confirmed` is a new warning.
- 3033dea: `graview view push <page.html> --app <address> --manifest <manifest.json>` puts a finished frame view on an app, its home included, as the file it is, so no model has to type its HTML. It is checked as `graview view check` checks it and nothing is sent when that fails (`--declaration <app>` judges the kinds, relations and roles it names here too); then the page and its manifest go to `POST {host}/api/apps/{app}/views`, the route Graview Cloud and `graview serve` both answer, and the command says the page's size against the most the host takes, what the host answered, and where to look. The same name replaces a view and a new one adds it; `--check` keeps nothing. The token is read from `GRAVIEW_TOKEN` or stdin, never a flag, and is never printed; the address `graview serve` printed carries that run's own key.
  
  `graview serve` and `graview preview` answer the route: who may add a view is who may hide and delete one, a page is at most 2 MB, and the whole check is run there whatever the client checked. Both keep what was pushed beside the data, and `graview preview --data` now keeps what was hidden or deleted from the place menu in the same `views.json` `graview serve` does, and `graview preview` draws it where its manifest attaches it. A host of its own turns it on with `hostApi({ frameViews: { store, check, max } })`.
  
  `FRAME_VIEW_OPTIONS` (`@graview/guest/host/views`) is the one list of what a frame view's manifest takes — the home among what it attaches to, the width, heading, height, add forms, roles, slides, what it reads and its pictures — with the words and values a settings form needs, and `checkFrameView` is that list read in order. A frame view's manifest may now say `pictures`, as a worker view's does, and `graview view check` warns of a key nothing reads.
  
  Compatibility: additive on the wire; `/api/apps/{app}/views` answers only where a host passes `frameViews`, which `graview serve` and `graview preview` now do, and `graview preview` answers the rest of the host API with it. `checkFrameView` now also refuses a frame view's manifest whose `reads` is not two lists of names or whose `pictures` names what the app has not got; neither was read before; and `heading` on a frame view of one record is refused whatever else the manifest says. Stored formats, ops and the declaration are unchanged.
- Updated dependencies [79b301b]
- Updated dependencies [bfc2c2f]
- Updated dependencies [dc98013]
- Updated dependencies [f9281e1]
- Updated dependencies [3033dea]
- Updated dependencies [ab92e1f]
  - @graview/core@0.3.8
  - @graview/tools@0.3.8
  - @graview/guest@0.3.8
  - @graview/skills@0.3.8
  - @graview/ship@0.3.8
  - @graview/hub@0.3.8

## 0.3.7

### Patch Changes

- Updated dependencies [9287f44]
- Updated dependencies [427c49b]
- Updated dependencies [9287f44]
  - @graview/core@0.3.7
  - @graview/skills@0.3.7
  - @graview/tools@0.3.7
  - @graview/guest@0.3.7
  - @graview/hub@0.3.7
  - @graview/ship@0.3.7

## 0.3.6

### Patch Changes

- Updated dependencies [425f1c3]
- Updated dependencies [425f1c3]
- Updated dependencies [425f1c3]
- Updated dependencies [425f1c3]
- Updated dependencies [5b6bac4]
  - @graview/core@0.3.6
  - @graview/ship@0.3.6
  - @graview/tools@0.3.6
  - @graview/guest@0.3.6
  - @graview/skills@0.3.6
  - @graview/hub@0.3.6

## 0.3.5

### Patch Changes

- Updated dependencies [a784d94]
- Updated dependencies [85dca11]
- Updated dependencies [ddca83d]
- Updated dependencies [ba8e77b]
- Updated dependencies [41e110f]
  - @graview/core@0.3.5
  - @graview/ship@0.3.5
  - @graview/tools@0.3.5
  - @graview/guest@0.3.5
  - @graview/skills@0.3.5
  - @graview/hub@0.3.5

## 0.3.4

### Patch Changes

- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [7dd651e]
- Updated dependencies [d67c6d4]
  - @graview/ship@0.3.4
  - @graview/skills@0.3.4
  - @graview/core@0.3.4
  - @graview/hub@0.3.4
  - @graview/tools@0.3.4
  - @graview/guest@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies [85db49c]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
  - @graview/core@0.3.3
  - @graview/ship@0.3.3
  - @graview/guest@0.3.3
  - @graview/skills@0.3.3
  - @graview/hub@0.3.3
  - @graview/tools@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [ef42a41]
- Updated dependencies [60001d9]
- Updated dependencies [de0ae8c]
  - @graview/core@0.3.2
  - @graview/tools@0.3.2
  - @graview/skills@0.3.2
  - @graview/ship@0.3.2
  - @graview/guest@0.3.2
  - @graview/hub@0.3.2

## 0.3.1

### Patch Changes

- Updated dependencies [ee717b4]
  - @graview/hub@0.3.1
  - @graview/core@0.3.1
  - @graview/guest@0.3.1
  - @graview/ship@0.3.1
  - @graview/skills@0.3.1
  - @graview/tools@0.3.1

## 0.3.0

### Minor Changes

- 94e51d4: Graview 0.3.0, a minor version: the declaration's views are one list, the bar has one menu, and an app says how its nav is drawn. What breaks for a host: a document is now format 2, where every place the app shows (each kind's list and every lens) is one ordered list, `views.items`; a stored format-1 document still opens and is upgraded in memory, `upgradeDocument` keeps it as format 2, and `graview migrate` rewrites a project's own declaration. The app menu and the person's menu are one menu at the bar's right end: a host's `appMenu` (`AppMenuRow[]`) and `hostActions` (`HostAction[]`) become one `menu: BarMenu`, `handle.setAppMenu` and `handle.setHostActions` become `handle.setMenu`, and `Profile` and `HostAction` are no longer exported. The edits on views say view words, with no alias for the old names: `add-lens` is `add-view`, `remove-lens` is `remove-view`, and `set-lens-hidden`, `set-lens-export` and `set-lens-roles` are `set-view-hidden`, `set-view-export` and `set-view-roles`; a host's kept views tidy a declared view through `KeptViews.declared` (it was `lens`), handed a `DeclaredViewEdit`, what the host allows is `may.declared`, and `POST /graview/views` takes `{ declared: <edit> }`. A host that applies acts and is not one this repository ships (`graview serve`, `preview`, `mcp`, the dev server, `createStoreHandler`, the hub) calls `loadPersonas()` from `@graview/core/rooms` for an app's personas to act. The hub's link shapes are renamed with security and reliability fixes. `seatMark` arrived in 0.2.46 and is unchanged.
  
  Compatibility: breaking for a host. Stored documents are format 2 once written (`views.items`; format 1 is read and upgraded, never refused); `AppMenuRow`, `HostAction` and `Profile` give way to `BarMenu`, `menu` and `setMenu`; the edits `add-lens`, `remove-lens`, `set-lens-hidden`, `set-lens-export` and `set-lens-roles` are `add-view`, `remove-view`, `set-view-hidden`, `set-view-export` and `set-view-roles`, and an old name is refused; `KeptViews.lens` and `KeptViewsMay.lenses` are `declared`, `LensTidyEdit` is `DeclaredViewEdit`, and `POST /graview/views` takes `{ declared: <edit> }` for `{ lens: <edit> }`; personas act only where `loadPersonas()` is loaded or in a host this repository ships; `StoreOptions.refusesLinkTo` is handed a `LinkWrite` and may answer with a promise, `linkerSeat` is `writerSeat`, `LinkedNotice.reader` is `writer`, `FarWrite.key` is required, and the in-app answer's walk returns `{ walkable, found }`; every Graverse function takes `GraverseOptions` last, and a workflow's far act names its change as `FarActCall.source` (`FarStepChange.source`), with `FAR_BATCH`, `isFarBatch` and `farMade` new on `@graview/core/linked`. Ops and primitives are unchanged; derived tool names are unchanged but for the studio's acts, which follow the renamed edits.

### Patch Changes

- 94e51d4: `graview migrate` brings a product up to the framework's current shapes, and is the command to run after every upgrade (Graview HQ feature:f-graview-migrate). It runs every migration the project is due, in the order the releases made them: each declaration document and template is rewritten in place, keeping its key order, its indent and its final newline, so a format-1 `app.json` becomes format 2 on disk rather than only in memory, and a key renamed within a format is written by its current name. A second run changes nothing. What it cannot rewrite safely it names file by file, each change at its line with the exact text to write: a `defineApp` whose titled `lenses` are `viewItems` now (each with its `id`, `draws` and `of`, comments kept), its `pages.lists` as each kind's list view, its arrangement's lens titles as view ids, and a module that hands the bar `hostActions` or `appMenu` where it hands one `menu` now. `--check` writes nothing and exits 1 while anything is due, for CI; `--dry-run` prints each rewrite as a diff and writes nothing; `--document <file>` migrates one file; `--list` says every migration this graview knows. It refuses a project whose installed `@graview/core` is another release, and a document a later Graview wrote. `graview doctor` says when a migration is due and names the command (a source in a changed shape is a problem; a declaration read only in memory is a note), and `graview check` warns of it (`migration-due`) with the command that does it. The migrations are one registry, `MIGRATIONS` on the new `@graview/core/migrate` entry, beside `migrateDocument` and `handChanges`: a breaking release adds one entry, what it moves in a document and what it names in code. The graview-new-app skill says to run it after upgrading.
  
  Compatibility: a new command, a new entry (`@graview/core/migrate`) and a new warning code (`migration-due`, from `graview check` on a declaration or project that is due a migration); nothing breaks. Ops and primitives, stored formats, the wire, the declaration's shape and derived tool names and input schemas — unchanged.
- 94e51d4: One menu at the top right, in place of the app menu and the person's menu (HQ feature:f-one-menu-top-right). The bar had two: a chevron beside the app's name that held the scene and the pages, History, a host's rows and the scheme, and the person's letter at the right end that held who you are, a host's own actions, the keeper's ways in, the seats and your settings. Now the bar's right end has one control — the host's mark where the host gives one, else the person — and its menu reads from the nearest thing to the farthest: search first, then This app (its logo and name; the scene and the pages, History, the host's rows about the app, the scheme, the keeper's ways in, the reader's settings), This workspace (the host's rows), and Global (headed by the host's mark: who you are and the seats, then the host's rows, Sign out among them). A section with no rows is not drawn, and the app's name on the left only names the app. What is typed in the menu's search goes to the bar's own Find for this app, never a second search; a host's `search` takes the same words beyond the app. On a phone the same menu opens as a sheet. The control is named for what the menu holds ("Graview Cloud — menu: search, Homeflow, Okafor household and Graview Cloud"), the keyboard lands in the search when it opens, each section is a group a screen reader names by its head, and Escape gives the keyboard back. `OneMenu` stands the whole menu on a host's own bar, as the desk's does, and `menuSections` says which sections a menu draws.
  
  Held by a test of the sections a host hands (`the-one-menu-holds-a-hosts-sections-in-order`) and of a host's rows across them (`a-hosts-rows-are-in-the-one-menus-sections`), and in a browser by `verify chrome` (`oneMenuAtTheTopRightHoldsSearchThenThisAppThisWorkspaceAndGlobal` at a desk's, a tablet's and a phone's width: one control at the bar's end, no second menu, the keyboard in its search first, the sections in order) and `verify screen-reader`.
  
  Compatibility: the JavaScript API — a host's `appMenu` (`AppMenuRow[]`) and `hostActions` (`HostAction[]`) become one `menu: BarMenu` — `{ mark?, search?, app?, workspace?, global? }`, each section `{ label?, rows: MenuRow[] }`, each row `{ label, icon?, href?, target?, onSelect? }`, `mark` `{ icon, label }` and `search` `{ label, onSearch(words) }` — on `mount`, `<Embed>`, the pages' `mount`, `PagesApp`'s `PageContext` and the `Shell`; put rows about the app under `app`, the workspace's under `workspace`, and the person's (account settings, Sign out) under `global`. `handle.setAppMenu` and `handle.setHostActions` become `handle.setMenu`. The person's menu is folded into the one menu's Global: `Profile` and `HostAction` are no longer exported from `@graview/primitives`, and a host's own bar draws `OneMenu` instead. The menu's control is the host's `menu.mark` where given, at the bar's right end, and `[data-testid="app-menu-open"]` for every menu: `profile-button`, `[data-testid="profile"]` and `host-action` are gone (a host's rows are `app-menu-row`), and the `profile` popover leaves `POPOVERS`. Ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged.
- 94e51d4: The Graverse page fits a host that is not the local hub. `mountGraverse(root, options)` takes five more options, and a page mounted without them is the page the hub serves: `manage: false` leaves out "Apps on this machine" and asks nothing of `/hub/*`; `kept: false` leaves out "Kept across apps", Save this search, Bookmark and Choose, and calls no Graverse tool; `words` gives the host's own `loading`, `empty` and `unreachable`, said as plain text (`hubClient` takes `unreachable` as its third argument, and `HUB_UNREACHED` is the hub's sentence); and `controls` is a node the page places in a slot after the find box and keeps across every drawing of the index. The page now follows describe's `after` to the end, up to `describeCalls` more calls (64 unless told) and while each call counts something new, so every app gets its counts and recency rather than the first few pages' worth; past it the index says how many apps are not counted yet, with Count the rest. An app whose host facts carry a `folder` (`CloudFacts.folder`) is listed under that folder in its space.
  
  The page's outline goes h1, h2, h3 (the index has a heading of its own, "Every app", for a screen reader), and the hint on moving around the drawing is a landmark of its own, so nothing on the page sits outside one wherever a host mounts it. The Graverse harness holds both with axe, on the hub's page and mounted in a plain element.
  
  Compatibility: no surface changes. `GraverseOptions` gains optional `manage`, `kept`, `describeCalls`, `words` and `controls`; the describe answer and `ReachedApp` are unchanged (`CloudFacts.folder` was already there). A page mounted with none of them draws as before, except that it now asks describe until every app is counted.
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [d031716]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
  - @graview/core@0.3.0
  - @graview/hub@0.3.0
  - @graview/tools@0.3.0
  - @graview/ship@0.3.0
  - @graview/skills@0.3.0
  - @graview/guest@0.3.0

## 0.2.46

### Patch Changes

- Updated dependencies [1ca1cc1]
- Updated dependencies [7e951d3]
  - @graview/core@0.2.46
  - @graview/ship@0.2.46
  - @graview/guest@0.2.46
  - @graview/hub@0.2.46
  - @graview/tools@0.2.46
  - @graview/skills@0.2.46

## 0.2.45

### Patch Changes

- a40a8c0: A field can reference any record in any app, and a shared app cannot point at a personal one (FR-246). A relation whose one target is `@*` — `"bookmarks": { "to": ["@*"], "cardinality": "many" }`, or `linkedRecordField("@*")` in TypeScript — keeps each record named whole, the app's address, the kind and the id: `"@nick/house/house:h1"` (`linkedKeyOf`, read back by `parseLinkedKey`, a well-formed address only). It is read through the host's `LinkedRecords` as the viewer like any linked record, so a record the viewer may not see reads as no record and an app they may not open as "linked record (no access)"; it is drawn on a record's page and card, walked by name, set by the record's own edit, kept in history when the far record changes, and said in `describe_app` and the edit's tool schema, which carries the value's pattern. The picker first asks which app's kind to look in, and `find_linked` takes it as `in`. `@*` stands alone in a relation (`linked-any-alone`).
  
  An app in a repository travels with it; one outside any, like the Graverse app in `~/.graview/graverse/`, is this machine's alone, and a link from the first to the second breaks for everyone else. The declaration cannot know where apps live, so the local hub's registry says (`@graview/hub/places`, `appPlacesFor`): `graview check` refuses a shared app's relation to a personal app's kind (`linked-personal`), and `graview serve`, `graview preview` and the hub hand their store `refusesLinkTo`, so an act that links a record of a personal app from a shared one is refused in words. A host of its own judges the same with `personalLinks` and `personalLinkRefusal` from `@graview/core/check`. The graview-linked-records skill says how. `capabilities().shipped` gains FR-246.
  
  Compatibility: the declaration gains `"to": ["@*"]` and the store's options `refusesLinkTo`; a relation to one app's kinds keeps its `kind:id` values, its schema and its words. `LinkedRelation.address` is `"*"` and its `kinds` empty for a relation to any app, so a host that reads a relation's address should read `isAnyRecordRelation` first. `@graview/hub` gains the `./places` entry. Ops, stored formats and the wire are unchanged.
- 366b5b1: What a person keeps across apps is an app of its own, and a change to several apps is a plan applied app by app (FR-247). The Graverse app is an ordinary Graview app at `@me/graverse`, kept in `~/.graview/graverse/`, outside any repository, and made and registered by the hub the first time something is kept (`GRAVERSE_DOCUMENT`, `GRAVERSE_KINDS`). Its kinds are a bookmark (any record in any app, through an `@*` reference, gathered in collections), a collection, a saved search, a link (two records of any apps and what joins them), a plan and a plan's part. `@graview/hub/runtime` keeps and reads it over any `UniverseHost`: `keptIn` says what is kept, each record read as the seat, there, gone or not theirs to see, and `bookmarkRecord`, `makeCollection`, `saveSearch`, `runSavedSearch` (which runs `findEverywhere` again and counts what it found), `linkRecords` and `forgetKept` change it. A find across every app leaves the Graverse app out unless `app:` names it, so a bookmark is not found beside its record.
  
  A plan (`planChange`) is a list of parts, one app's acts each, previewed in each app and kept before anything changes. `applyPlan` applies the parts in order, each as one batch of that app's own acts through the host's `act` door as that app's seat, applied where the seat may change it and suggested where it may not, and marks each part done, suggested, failed or pending as it goes, keeping each applied batch on the part. It stops at the first part that fails, in that app's words, and applying it again resumes from there. `undoPlanPart` takes back one app's part, or every part in turn, through the store's own undo. Cleanup is planned the same way: `planMerge` merges duplicates into the record that stays, `planBulkEdit` sets fields on chosen records, and `planMove` makes a kind's records, or the ones chosen, in another app with the same ids, sets the originals aside and repoints what the Graverse kept to them; the target must already declare the kind. `graverseTools` gives an agent all of it as thirteen tools, and `universeTools(…, { graverse: true })` adds them after the universe's three; the local hub's MCP endpoint serves them, and the Graverse page asks them at `POST /universe/graverse`.
  
  The Graverse page bookmarks a found record with a press, saves a find and runs a saved one again, lists what is kept under "Kept across apps", and lets a person choose results to link, merge, edit together or move to another app as a plan they apply, resume after a failure and take back one app's part of; the part that draws it is fetched once the page is up. The local hub changes only an app it opened itself with a store of its own, and says why it will not change one another process holds or one that is only a seed. The graview-linked-records skill says how. `capabilities().shipped` gains FR-247.
  
  Compatibility: every new `UniverseHost` member is optional. A host carries the Graverse app by implementing `graverse(seat, { make })` (the seat's Graverse app's address, made where `make` is true, a `Refused`, or null where there is none yet), its `act` door honoring a `FarWrite`'s `also` (more acts in the same batch, all or none) and `undo` (batches to take back instead of acting) and answering `FarWritten.batch` for what it applied, and by serving `graverseTools`. `UniverseCall` gains `graverse`. `actInApp` accepts a write `via` `plan:<id>` and `graverse`. `UniverseToolDefinition.name` names the Graverse's tools and `readOnly` is a `boolean`. A local hub's MCP `tools/list` now lists the Graverse's tools after `route`.
- Updated dependencies [a40a8c0]
- Updated dependencies [0685a8a]
- Updated dependencies [a746c6f]
- Updated dependencies [75f4276]
- Updated dependencies [ab97581]
- Updated dependencies [0bf13ff]
- Updated dependencies [366b5b1]
- Updated dependencies [4b5255c]
- Updated dependencies [1ed174f]
- Updated dependencies [7e33c23]
  - @graview/core@0.2.45
  - @graview/tools@0.2.45
  - @graview/ship@0.2.45
  - @graview/hub@0.2.45
  - @graview/skills@0.2.45
  - @graview/guest@0.2.45

## 0.2.44

### Patch Changes

- Updated dependencies [d8a5fc8]
- Updated dependencies [d30c0e1]
  - @graview/core@0.2.44
  - @graview/guest@0.2.44
  - @graview/hub@0.2.44
  - @graview/ship@0.2.44
  - @graview/tools@0.2.44
  - @graview/skills@0.2.44

## 0.2.43

### Patch Changes

- Updated dependencies [da32055]
- Updated dependencies [5b9f2f9]
- Updated dependencies [bce68c0]
- Updated dependencies [3482a92]
- Updated dependencies [2d892d0]
  - @graview/core@0.2.43
  - @graview/hub@0.2.43
  - @graview/guest@0.2.43
  - @graview/skills@0.2.43
  - @graview/ship@0.2.43
  - @graview/tools@0.2.43

## 0.2.42

### Patch Changes

- Updated dependencies [8cd4847]
- Updated dependencies [6923089]
- Updated dependencies [3179389]
- Updated dependencies [a24d570]
- Updated dependencies [9c0163f]
  - @graview/core@0.2.42
  - @graview/tools@0.2.42
  - @graview/hub@0.2.42
  - @graview/guest@0.2.42
  - @graview/ship@0.2.42
  - @graview/skills@0.2.42

## 0.2.41

### Patch Changes

- 4b08b59: Graview keeps running on Node 22: every package still asks for Node 22.22 or later, and `graview doctor` and `graview create` (and so `npm create graview`) say once, on Node older than 24, that Graview will need Node 24 from its first version after March 1, 2027. A project `graview create` writes takes vite 7 and vitest 4 where the npm that installs it can (npm 11 and later, which Node 24 ships, and pnpm), and a fresh one's `npm audit` then reports nothing; under npm 10, the npm Node 22 ships, which stops with "Cannot read properties of null (reading 'edgesOut')" installing vitest 4, it takes vite 5 and vitest 2 as before. The pair is chosen once, when the project is made, so a project on vitest 4 is installed with npm 11 or pnpm afterwards too. Its CI runs on Node 24. The framework's tests, packages and scaffold run on Node 22.22.0 and 24.
  
  Compatibility: Graview still needs Node 22.22 or later, as before; Node 24 will be required from the first version after March 1, 2027, and `graview doctor` and `graview create` say so on older Node. A new project takes vite 7 and vitest 4 unless npm 10 installs it; a project made before keeps its own vite and vitest until it moves them. Nothing in the framework's entries, the wire or a stored format changes.
- Updated dependencies [3f8baa4]
- Updated dependencies [5a66f08]
- Updated dependencies [df257c8]
- Updated dependencies [d73a547]
- Updated dependencies [f8bcf6f]
- Updated dependencies [979e1cd]
- Updated dependencies [f306b12]
- Updated dependencies [4b08b59]
- Updated dependencies [5f3d437]
- Updated dependencies
  - @graview/skills@0.2.41
  - @graview/core@0.2.41
  - @graview/guest@0.2.41
  - @graview/ship@0.2.41
  - @graview/hub@0.2.41
  - @graview/tools@0.2.41

## 0.2.40

### Patch Changes

- Updated dependencies [c09b726]
- Updated dependencies [c90ff05]
- Updated dependencies [839ce83]
  - @graview/core@0.2.40
  - @graview/tools@0.2.40
  - @graview/hub@0.2.40
  - @graview/guest@0.2.40
  - @graview/ship@0.2.40
  - @graview/skills@0.2.40

## 0.2.39

### Patch Changes

- Updated dependencies [5ce991a]
- Updated dependencies [004dff0]
- Updated dependencies [8869ed0]
- Updated dependencies [6a062a3]
  - @graview/core@0.2.39
  - @graview/ship@0.2.39
  - @graview/tools@0.2.39
  - @graview/guest@0.2.39
  - @graview/hub@0.2.39
  - @graview/skills@0.2.39

## 0.2.38

### Patch Changes

- Updated dependencies [ba159cf]
- Updated dependencies [ec36380]
- Updated dependencies [61881d4]
- Updated dependencies [d089d62]
- Updated dependencies [99d71e8]
- Updated dependencies [315f3f6]
- Updated dependencies [017e9cd]
- Updated dependencies [3d56fcc]
- Updated dependencies [7737eac]
- Updated dependencies [4c3b66a]
- Updated dependencies [14e7cfe]
  - @graview/core@0.2.38
  - @graview/guest@0.2.38
  - @graview/skills@0.2.38
  - @graview/tools@0.2.38
  - @graview/ship@0.2.38
  - @graview/hub@0.2.38

## 0.2.37

### Patch Changes

- Updated dependencies [d04e0e3]
- Updated dependencies [d12fa45]
- Updated dependencies [d1d88b6]
  - @graview/core@0.2.37
  - @graview/guest@0.2.37
  - @graview/skills@0.2.37
  - @graview/hub@0.2.37
  - @graview/ship@0.2.37
  - @graview/tools@0.2.37

## 0.2.36

### Patch Changes

- Updated dependencies [aa141b4]
- Updated dependencies [0b1e0d7]
  - @graview/core@0.2.36
  - @graview/guest@0.2.36
  - @graview/skills@0.2.36
  - @graview/hub@0.2.36
  - @graview/ship@0.2.36
  - @graview/tools@0.2.36

## 0.2.35

### Patch Changes

- df98ac7: A worker view reads a record linked in another app, and a computed value walks on from it inside that app, as whoever is looking. A departure in an HR app whose `person` links a person in an Org app (`"to": ["@nick/en-dash-org/person"]`) used to hand its view only the kept id (`"person:person-nick"`): the manifest could not name the relation in `reads.edges`, a computed value through it (`who = person.name`) came through empty in the view because the view's values were worked out without the page's reader, and `out()`/`in()` could not walk on from the person, so the departure could not list what that person owns. Now:
  
  - A view's manifest names a relation to another app's kind in `reads.edges` as it names one of its own, and the host hands each linked record beside the view's records: an edge to it (`to: "@nick/en-dash-org/person:person-nick"`) and `props.linked[to]`, the record as its own app told the viewer (`label`, `describe`, `fields`, `href`, `app`) or `{ denied: true }` / `{ unread: true }` in its place. `graview.linked(node, "person")` reads them from a record. The page hands the view its reader for the seat it sits in (`MountWorkerViewOptions.linked`, `WorkerViewPropsInput.linked`, `RunWorkerViewHeadlessOptions.linked`), and the computed values a view is handed walk the link through it. A frame view is handed none, and `checkFrameView` says so.
  - `in(person, 'owner')`, `out(…)` and a set made of them walk on from a far record inside its own app, through the host's new `LinkedRecords.walk({ from, direction, relation }, viewer)`, at most `MOST_WALKED` (200) records a walk, each as the viewer may see it there. `linkedReads` asks each walk once and answers it at once (`LinkedReader.walk`, `askWalk`); `linkedRecordsOver` walks the stores it holds, and `walkLinkedRecord` on `@graview/core/linked` is one step on a store, as a viewer. A relation a walk from a link names is the far app's, so the checker no longer refuses it (`computed-edge`, `rule-edge`); a host that cannot walk reads the walk as nothing.
  - On this machine, `graview preview` reads the far app through the local hub as its person: the page asks its own server at `/graview/linked` (`linkedRecordsAt` on `@graview/ship/browser`), which asks the hub's new `POST /universe/linked` with the hub's key (`universeLinkedRecords(...).walk`, the `linked` question's `walk`). The server answers only the seat the page sits in, and only of an app this app's relations go to; a preview run with `--as` or `--roles`, or on a host whose seat headers anyone may send, is told the far app is not open to it, never read as the hub's person. `LinkedReads.viewer` says whom a reader reads as, and a view is handed the page's reader only when that is its own seat; one handed none reads every link as not read. `@graview/ship`'s runtime entry carries the door's question (`linkedQuestionOf`, `LINKED_DOOR_PATH`, `HUB_LINKED_PATH`) for a host that answers it. The `graview-linked-records` skill teaches reading the link in a view and walking on from it. Held by unit tests of core (`a-walk-goes-on-from-a-linked-record-in-its-own-app`) and the guest (`a-view-reads-a-linked-record-in-another-app-as-its-seat`), and the `linked-apps` harness, two apps under `graview serve --hub` and `graview preview`.
  
  Compatibility: additive. The wire: `GuestProps.linked` and the `GuestLinked` type are new, and a view's props carry an edge per linked record of a relation it reads; the universe's `linked` question takes an optional `walk`, which an app on an earlier version answers with no records. The declaration and check finding codes: a document that walks a relation of the far app from a link (`in(person, 'owner')`) now compiles where it was refused by `computed-edge` or `rule-edge`; nothing that compiled stops compiling. `ExprShape.farEdges` is new. The JavaScript API: `LinkedReader` may carry `walk`, `LinkedRecords.walk` is optional, and `ComputedOn` takes the viewer's reader as a third argument.
- Updated dependencies [c4b5905]
- Updated dependencies [1f4ccbe]
- Updated dependencies [72e638f]
- Updated dependencies [c806daa]
- Updated dependencies [df98ac7]
- Updated dependencies [a4ad79b]
- Updated dependencies [198106f]
- Updated dependencies [fa54a79]
- Updated dependencies [d89707e]
  - @graview/guest@0.2.35
  - @graview/skills@0.2.35
  - @graview/core@0.2.35
  - @graview/hub@0.2.35
  - @graview/ship@0.2.35
  - @graview/tools@0.2.35

## 0.2.34

### Patch Changes

- Updated dependencies [101e757]
- Updated dependencies [5d885b6]
  - @graview/core@0.2.34
  - @graview/ship@0.2.34
  - @graview/guest@0.2.34
  - @graview/hub@0.2.34
  - @graview/tools@0.2.34
  - @graview/skills@0.2.34

## 0.2.33

### Patch Changes

- Updated dependencies [3b6f5f4]
  - @graview/core@0.2.33
  - @graview/skills@0.2.33
  - @graview/guest@0.2.33
  - @graview/hub@0.2.33
  - @graview/ship@0.2.33
  - @graview/tools@0.2.33

## 0.2.32

### Patch Changes

- Updated dependencies [b0557e0]
- Updated dependencies [c5aca39]
- Updated dependencies [518be1b]
- Updated dependencies [518be1b]
  - @graview/core@0.2.32
  - @graview/skills@0.2.32
  - @graview/guest@0.2.32
  - @graview/hub@0.2.32
  - @graview/ship@0.2.32
  - @graview/tools@0.2.32

## 0.2.31

### Patch Changes

- Updated dependencies [d3defef]
  - @graview/core@0.2.31
  - @graview/guest@0.2.31
  - @graview/tools@0.2.31
  - @graview/hub@0.2.31
  - @graview/skills@0.2.31
  - @graview/ship@0.2.31

## 0.2.30

### Patch Changes

- Updated dependencies [cebdb2d]
  - @graview/core@0.2.30
  - @graview/hub@0.2.30
  - @graview/tools@0.2.30
  - @graview/guest@0.2.30
  - @graview/ship@0.2.30
  - @graview/skills@0.2.30

## 0.2.29

### Patch Changes

- Updated dependencies [08b2b67]
- Updated dependencies [08b2b67]
- Updated dependencies [08b2b67]
- Updated dependencies [08b2b67]
  - @graview/guest@0.2.29
  - @graview/core@0.2.29
  - @graview/skills@0.2.29
  - @graview/ship@0.2.29
  - @graview/tools@0.2.29
  - @graview/hub@0.2.29

## 0.2.28

### Patch Changes

- Updated dependencies [20e04c0]
- Updated dependencies [06fbcb7]
- Updated dependencies [808f8dd]
  - @graview/core@0.2.28
  - @graview/ship@0.2.28
  - @graview/tools@0.2.28
  - @graview/skills@0.2.28
  - @graview/guest@0.2.28
  - @graview/hub@0.2.28

## 0.2.27

### Patch Changes

- Updated dependencies [86d3444]
  - @graview/core@0.2.27
  - @graview/ship@0.2.27
  - @graview/skills@0.2.27
  - @graview/guest@0.2.27
  - @graview/hub@0.2.27
  - @graview/tools@0.2.27

## 0.2.26

### Patch Changes

- Updated dependencies [19905a4]
  - @graview/core@0.2.26
  - @graview/ship@0.2.26
  - @graview/skills@0.2.26
  - @graview/guest@0.2.26
  - @graview/hub@0.2.26
  - @graview/tools@0.2.26

## 0.2.25

### Patch Changes

- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
  - @graview/core@0.2.25
  - @graview/ship@0.2.25
  - @graview/skills@0.2.25
  - @graview/guest@0.2.25
  - @graview/tools@0.2.25
  - @graview/hub@0.2.25

## 0.2.24

### Patch Changes

- Updated dependencies [e25a4a5]
- Updated dependencies [e34d509]
- Updated dependencies [e34d509]
  - @graview/core@0.2.24
  - @graview/tools@0.2.24
  - @graview/guest@0.2.24
  - @graview/ship@0.2.24
  - @graview/hub@0.2.24
  - @graview/skills@0.2.24

## 0.2.23

### Patch Changes

- Updated dependencies [55537db]
- Updated dependencies [32b799a]
  - @graview/core@0.2.23
  - @graview/tools@0.2.23
  - @graview/guest@0.2.23
  - @graview/hub@0.2.23
  - @graview/ship@0.2.23
  - @graview/skills@0.2.23

## 0.2.22

### Patch Changes

- 8f066f2: A host can make room above the one face's bar. A strip a host keeps at the window's top, as Graview Cloud keeps its staff announcements, covered the bar, since the one face laid itself out from the whole window. A host now says how tall its strip stands, as `hostTop` in pixels on `mount`, `<Embed>` and `@graview/embed/pages`, or as the custom property `--graview-host-top` on the document or around the face, in any length and changed as the strip comes and goes. The bar stands at the strip's foot; the page keeps room for both above its first words; the page as a panel, the boards, the level control and the Map are laid out under the bar in the height that is left; and nothing of the city is drawn under the strip. `graview preview` takes `?graview-host-top=48` to try it. With the 0.2.22 batch's other builds, a hosted page carries 0.1 KB more up front (75 / 40 bytes, measured against main), and 0.1 KB more handed a compiled app (87 / 39); the pages face alone 477 / 200 bytes, every face 1,873 / 601, the embed with the studio handed in 765 / 327, and Cloud's worker 867 bytes.
  
  Compatibility: additive — `FrameOptions.hostTop` and `--graview-host-top` are new; unset, the one face is as it was, and a face held to a box keeps no strip. The declaration, check finding codes, ops, primitives, stored formats, the wire and derived tool names and input schemas — unchanged. What breaks for a host: nothing.
- 82e116a: The Graverse page shows every app by its folder at the flip of one switch, and an app that declares no address is named by its project in two more layouts. "Show apps by folder", under the find box, shows each app by the name of its project's folder instead of its own name, all at once: in the index, the breadcrumb, the chosen app's detail, the drawing's labels, a search's groups, and "Apps on this machine" (what a scan found too). It changes only what is shown, never an address, works from the keyboard and without WebGL, and is remembered on this machine (`localStorage`, `graverse:names`). The hub hands the page each app's folder: `GET /hub/apps` and a folder looked at or found say `folder`, and the universe's local facts say it as `host.folder`. An app that declares no address keeps being named by its package; two layouts `graview hub add` and `graview hub scan` named by the folder the declaration happens to sit in are now named by their project: in a repository, a declaration anywhere below a folder with a generic name (`src`, `app`, `domain`, `web`, `client`, `frontend`, and now `graview`) of the package it is in is that package's, by its package.json's name or its folder (`pele-dot-wiki/src/footballer/data` lands at `@<owner>/pele-dot-wiki`, not `@<owner>/data`), unless that generic folder holds another app too, when each keeps its own name (`src/kitchen` and `src/garden` are two apps, never one address); and a folder called `graview` is named by the folder above it (`automation-helper/graview` lands at `@<owner>/automation-helper`, not `@<owner>/graview`). A package or declaration folder with a generic name is now named by the first folder above it that is neither generic nor, inside a repository, a folder of projects (`apps`, `packages`), no higher than the repository's top, rather than by the repository's top itself: `tools/app` in a repository is `tools`, and a monorepo's `apps/web` is still the repository's. Held by unit tests of the hub (`an-undeclared-app-is-named-by-its-project`), of the Graverse's labels, an integration test of `GET /hub/apps` and `/universe/describe`, and a new claim in `verify graverse` (`theSwitchShowsEveryAppByItsFolderAndBackFromTheKeyboardRememberedAfterAReloadAndNoAddressChanges`).
  
  Compatibility: the wire — additive: `GET /hub/apps` gains `folder` on each app, `POST /hub/look` and `/hub/scan` gain `folder` on a folder, and `/universe/describe` gains `folder` on a local app's `host`. The JavaScript API is additive: `folderNameOf` and `COLLECTION_FOLDERS` on `@graview/hub`, `folder` on the `ManagedApp`, `FolderLook` and `LocalFacts` shapes of `@graview/hub/runtime`, `byFolder` on `ManageOptions` and `redraw` on `Manage` in `@graview/graverse`. Ops and primitives, stored formats (`hub.json` unchanged), the declaration and check finding codes, and derived tool names and input schemas — unchanged. The address `graview hub add` makes for an app that declares none changes for a declaration below a generic folder of its package in a repository that holds no other app (`<repo>/app/admin` is now `<repo>`, not `admin`), for one in a folder called `graview` or below one, and for a generic folder below a folder of the repository other than its top or a folder of projects (`<repo>/tools/app` is now `tools`, and `<repo>/examples/web` is `examples`, both formerly `<repo>`); apps registered already keep the address the registry holds, and an app that declares its address is unchanged. What Graview Cloud does: nothing; this is the local hub's.
- Updated dependencies [7dea9c3]
- Updated dependencies [82e116a]
  - @graview/core@0.2.22
  - @graview/hub@0.2.22
  - @graview/guest@0.2.22
  - @graview/ship@0.2.22
  - @graview/tools@0.2.22
  - @graview/skills@0.2.22

## 0.2.21

### Patch Changes

- Updated dependencies [af762ed]
- Updated dependencies [41ac5b6]
- Updated dependencies [5d3aa6a]
  - @graview/core@0.2.21
  - @graview/ship@0.2.21
  - @graview/tools@0.2.21
  - @graview/skills@0.2.21
  - @graview/guest@0.2.21
  - @graview/hub@0.2.21

## 0.2.20

### Patch Changes

- 078d3d1: The local hub manages its apps from its own page, and finds the Graview apps on this machine. At the end of the Graverse's index, "Apps on this machine" lists each app registered and its checkouts: remove an app or one checkout, or make another checkout current. "Add a folder" looks at a folder first and says the address it lands at before anything is written, with a space to choose for an app that declares none, and, for a second checkout of an app already here, that it is added beside it, or, with no shared history, a box to say it is a copy. "Find Graview apps on this machine" walks the folders a person names (their home folder unless named), six deep, past hidden folders and an explicit list of folders no person's app lives in (`SCAN_SKIPS`: dependencies, build output, `docs`, test fixtures, `tmp`, `Library`), below which it looks only when one is named itself (a folder called `docs`, `fixtures`, `tests` or `tmp` is still looked at as an app itself), following no link and staying on the disk it started on, within a time limit and a count of folders; what it finds arrives as it walks, those not registered first, each added with one press; an app in several checkouts of one repository (its linked worktrees, and clones sharing its history, read from git's own files) is listed once, the repository's own checkout first and the others collapsed beside it, and a checkout named like a walk's or a batch's copy, or in a temporary folder, is marked as looking like a scratch copy, never hidden; and Cancel (or Escape) stops it. A folder is found by its manifests alone: a `package.json` naming a `graview` entry or depending on Graview beside `src/domain/app.ts`, or an `app.json` that is a Graview document, each app of a monorepo listed; the scan reads only those small files and the address and name a declaration's text says, never runs an app's code, and says back only a name, an address, a kind and a folder. Adding, which a person presses for, is what runs a declaration, as `graview hub add` does. `graview hub scan [<folder>…] [--depth <n>] [--add] [--json]` prints the same list, and `--add` registers those not registered, each by its first checkout. The hub answers `POST /hub/look`, `POST /hub/use` and `POST /hub/scan` (lines of JSON as it walks, stopped when the asker hangs up, two at once at most), admitted exactly as its other routes are; `POST /hub/apps` takes a whole path (or one starting at `~`); `GET /hub/apps` also says the home folder, so the page writes folders in it as `~/…`. A browser that opens the hub's bare address without the key is shown a short page saying to run `graview hub open`, and nothing about the hub or its apps; a program that asks for JSON is answered in JSON as before. The panel's body is fetched the first time it is opened, so the Graverse page's first load carries only its head. Held by tests of the scan (its manifests, depth, skipped folders, a repository with two linked worktrees and a clone listed as one app, links, cancel, and a spy that no declaration is ever loaded), of the hub's new routes (refused without the key or from another origin, the keyless page, looking, adding, making current, removing, a scan streamed and stopped), of `graview hub scan`, and by new claims in `verify graverse`.
  
  Compatibility: the wire — additive, with one refusal: `POST /hub/look`, `/hub/use` and `/hub/scan` are new, `GET /hub/apps` gains `home`, a keyless browser request is answered with a page instead of JSON (a request that accepts JSON is answered as before), and `POST /hub/apps` refuses a relative path, which only a caller in the hub's own folder could have meant. Ops and primitives, stored formats (`hub.json` unchanged), the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive: `scanForApps`, `SCAN_SKIPS` (and its `ScanSkip` shape), `lookAtFolder`, `folderAsked` and `folderAddress` on `@graview/hub`; the `FolderLook`, `FoundCheckout`, `ManagedApp` and `ScanEvent` shapes on `@graview/hub/runtime`; `apps`, `look`, `add`, `remove`, `use` and `scan` on the Graverse's `GraverseClient`. What Graview Cloud does: nothing; this is the local hub's.
- Updated dependencies [078d3d1]
- Updated dependencies [078d3d1]
- Updated dependencies [078d3d1]
- Updated dependencies [0d78ba1]
  - @graview/core@0.2.20
  - @graview/ship@0.2.20
  - @graview/tools@0.2.20
  - @graview/skills@0.2.20
  - @graview/hub@0.2.20
  - @graview/guest@0.2.20

## 0.2.19

### Patch Changes

- 2dd0ffa: The Graverse page, experimentally (FR-245): every app the local hub reaches, read and navigated as one page at the hub's own address. A new package, `@graview/graverse`, is that page. `mountGraverse` draws the plain page: an index of spaces and apps, a search box whose matches arrive one app at a time, grouped under their app with every field that matched, a breadcrumb, where to start, and the detail of what is chosen, with the records an app changed lately. It is the whole page with WebGL off and from the keyboard: Tab to an app, Enter to choose it, Tab to Open, and its records open the same way; `/` finds, and Escape steps back along the breadcrumb, then clears the search once nothing is chosen. Where WebGL is there, it fetches its drawing, `@graview/graverse/space`, the only module that imports `three` (0.187.0, pinned): spaces are faint grounds that firm up when pointed at or chosen; an app far away is one point of light, as bright as it is recent; come near and its records, asked of the app live as the seat (its cloud), gather into its kinds where the app's own city map puts them (`cityMap`), the point of light giving way to them. At rest one label per space shows; while a search is on, every app with matches is labeled with its count at any distance, the rest dimmed and the matches named in place. A drag keeps the grabbed point under the pointer, a zoom keeps the app under the pointer, a turn keeps the pressed point, a choice glides (a cut under reduced motion) and any input stops a glide; choosing an app again enters it, its own page through the hub. The arithmetic is `@graview/graverse/camera` (`dragTo`, `zoomAbout`, `turnAbout`, `glide`, `project`, `framing`), and the places are `@graview/graverse/layout` (`universeLayout`, `kindPlaces`, `recordPlaces`), both pure and the same every time. `graview` carries the page built in `dist/graverse/`, and `graview hub start` serves it at `/` with its files under `/graverse/`. The hub answers `POST /universe/cloud` with one app's records as the seat sees them, live and capped (`appCloud` on `@graview/hub/runtime`), and an app's cloud now says each kind's list path. No app's page carries `@graview/graverse` or `three`: both are in every page budget's guard, and a test walks everything the embed depends on. `capabilities().shipped` gains FR-245. Held by tests of the camera and the layout, of the hub's cloud and its page, and by a new harness, `verify graverse`, over three apps in two spaces in Chromium, WebKit and Firefox, at a desk and a phone, with WebGL on and off.
  
  Compatibility: the wire — additive: the hub's `/` is the Graverse page when started by `graview` (a hub started without the page still lists the apps plainly), `POST /universe/cloud` is new, an app cloud's `kinds` each carry `path`, and `capabilities().shipped` gains FR-245. Ops and primitives, stored formats, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`@graview/graverse` with `./space`, `./layout` and `./camera`; `appCloud` on `@graview/hub/runtime`; `graverse` on the hub's options). What Graview Cloud does: nothing yet; the same page over Cloud's universe is Cloud's to build (feature f-graverse-on-cloud).
- d6442ae: The local hub, and registering an app with it (FR-242). Experimental. A new package, `@graview/hub`, is one process on this machine that knows the Graview apps a person registered with it: `graview hub start` runs it on 127.0.0.1 (port 4977 unless told), `stop` and `status` say where it runs, `open` prints the address to open, and `add`, `remove`, `use` and `list` work whether it runs or not. It keeps its registry in `~/.graview/hub.json` (or the folder `GRAVIEW_HOME` names), by the address each app declares (`@<space>/<app>`); an app that declares none is given one from its folder and told the line to declare it. A second checkout of an address already there is added beside the first when the two share git history, the first staying current until `graview hub use` chooses the other, and a folder that declares the same address with no shared history is refused in a sentence (`--same-app` says it is a copy). `list` says whether each app can be read now, and when it cannot, what to run: an app with no build says the build command, and an app with only a seed is read from the seed and said to be seed-only. The hub opens each app at `/@<space>/<app>/`: through the `serve` or `preview` that holds its store, once that server has told the hub where it answers, or by serving the current checkout itself when nobody holds it. It never opens a store another process holds. An agent gets each app's own tools at `/@<space>/<app>/mcp`, the same tools `graview mcp` gives, acting under that app's own rules and what its seat may see, and the hub's `/mcp` lists the apps (`describe_universe`) and opens one (`open_app`). The hub answers only this machine's user: every request carries the hub's own key (made from the one kept in Graview's folder, written beside it as `hub-key` and used for the hub alone), as a bearer token or as the cookie a page is given for opening the address `start` printed; that cookie is good for one run of the hub and lasts the browser's session. The hub's key is kept to the hub: a dev door's key or cookie does not open it. A lock is checked before it is trusted, and the hub's key goes only to the hub: an app's own server and `graview hub open`, `status` and `stop` first ask the hub to show it is the hub. A serve on 127.0.0.1 tells the hub that address, so a link from the hub's page arrives at it as the same site. The dev doors' cookie is made anew from the door's key; a page opened before is let in again by opening the printed address once. "Register with local hub" is a new item in the profile menu of `graview preview`'s page (and "Remove from local hub" once it is there): the preview's server asks the hub, and the page never holds the key. With no hub running, the item says how to start one. The dev server gains the same door (`devHub` from `@graview/ship/dev`, and `localHubAction` from `@graview/ship/browser` for a page's menu). `graview serve --hub` registers the app as it starts; without the flag, a running hub that lists the app is told where it answers, and one that does not is named in the line that registers it. `@graview/tools` gains `mcpFetchHandler`, the stateless MCP endpoint over any tool surface a host makes for each caller; `createMcpHttpHandler` is built on it and answers as before. `capabilities().shipped` gains FR-242. Held by a test of the hub (`the-local-hub`): loopback only and the key, the hub's key kept to the hub, a cookie good for one run, a second start, a lock left by a killed process, two checkouts of one address, a refusal for two apps on one address, an app not built, an app with only a seed, an app read through the serve that holds it, the hub's own tools and registering from a page's door; by a test that the hub's key is kept to the hub (`the-hubs-key-is-kept-to-the-hub`); and by a new harness, `verify hub`, which registers an app from its preview's menu in Chromium, WebKit and Firefox and opens it from the hub's page.
  
  Compatibility: the wire — additive: a preview's or a serve's page may now be opened by a top-level link from another of this machine's pages (the hub's list), and still answers only with the run's key; its store's routes still answer only its own page. A dev server's doors no longer take the cookie an earlier version gave a page: open the address the dev server prints once more. `capabilities().shipped` gains FR-242. Ops and primitives, stored formats, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`@graview/hub`; `mcpFetchHandler` on `@graview/tools`; `graviewHome`, `localHub`, `askLocalHub`, `provenHub`, `localHubDoor`, `hubLockFile`, `HUB_HEALTH_PATH` and `checkoutOf` on `@graview/ship`; `devHub`, `hubKey`, `hubKeyFile`, `hubProof`, `HUB_KEY_PARAM` and `doorCookieValue` on `@graview/ship/dev`, whose `doorCookie` now carries the value made from the key; `localHubAction` on `@graview/ship/browser`). What Graview Cloud does: nothing yet; the hub is a local host, and Cloud's implementation of the same interface follows with FR-244.
- d6442ae: Every app a person keeps can be read as one, experimentally (FR-244): described, searched across and routed to, each app asked as the seat the person holds there. `@graview/hub/runtime` holds the universe and reaches no `node:` builtin, so a Worker runs it as a laptop does. A host implements `UniverseHost`: it admits a seat to a call and says the limits it is held to (`admit`), lists the apps the seat reaches (`reach`), keeps one shape per app (`shapes`), names the seat the person holds in each (`seatIn`), carries one question to an app's store (`ask`) and, if it has one, breaks route's ties (`tieBreak`). The framework owns the rest:
  
  - `describeUniverse` says every app's shape at once, trimmed to the seat, and what the seat sees of each now (`facts`), a bounded number of apps at a time; the apps not asked yet are named, and the cursor asks them next. Where two apps keep the same kind (by name and at least two field keys, never the framework's own kinds) it says so, and whether their records look the same; `startsOf` lists where to begin.
  - `findEverywhere` (and `findEverywhereStream`, one app at a time) takes words, `kind:`, field conditions and `app:` or `space:`. Apps whose shape cannot match are not asked, and are named when five or fewer. The rest are asked a few at a time, each under its own deadline. Every field that matched is named with the words around it. A slow app and a refused app are named, never dropped, and an opaque cursor asks the slow ones first next time. It never widens reach.
  - `route` is Graview Cloud's route, moved into the framework with its plain matching unchanged and its rankings held by Cloud's own fixtures: which app, which record and which act a sentence is about, with the act judged by the app's store as one the seat may run. A host's tie-break reorders only the close candidates; a refused one leaves plain order standing with its sentence.
  - `universeTools` gives the three as tools (`describe_universe`, `find_everywhere`, `route`), each admitted before it reads anything; `universeLinkedRecords` reads a relation to another app through the universe, as the viewer.
  - An app's shape (`shapeOf`) is the words of its declaration and nothing of its records, a superset of the summary Cloud's route kept, so a host keeps one per app. `shapeSeenBy(shape, principal)` trims it to a seat (no kind, field or act the seat's policy keeps from it) before anything of it is said.
  - `@graview/hub/runtime/in-app` is the in-app end alone: `answerInApp(store, app, principal, question)` answers one question as one seat, through the seat's own view of the store, and stops at the question's own budget with `more`. A test asks every question in two worlds that differ only in what a sight keeps and finds the answers the same. `graview serve` and `graview preview` answer it at `POST /graview/universe`, as the request's seat.
  
  Every Find box takes comparisons: `price>500`, `price<=500`, `due<2026-12-01` and `status=open`, which reads as `status:open` (`parseQuery`, `conditionWords`, and `Condition.op`). With an app's address (FR-243) beside them, a hosted page carries 0.3 KB more up front (195 / 96 bytes, measured against main), and 0.2 KB more handed a compiled app (165 / 82); the pages face alone 989 / 349 bytes, every face 3,495 / 1,125, the embed with the studio handed in 3,495 / 1,201, 1,064 bytes more before either face draws, and Cloud's worker 6,817 bytes. No page carries `@graview/hub`, which the bundle budget now holds for every page.
  
  Compatibility: the wire — additive: `POST /graview/universe` answers a question as the asking seat where the host hands an answerer (`HandlerOptions.universe`), 410 where it does not; `capabilities().shipped` gains FR-244. Ops and primitives, stored formats, derived tool names and input schemas, and the declaration and check finding codes — unchanged. What Graview Cloud does: implement `UniverseHost` over a grant's reach, its kept shapes and its app rooms (each room mounting `answerInApp`), retire its own route for `route` and `universeTools`, and keep Jev as the tie-break.
- Updated dependencies [d6442ae]
- Updated dependencies [2dd0ffa]
- Updated dependencies [d6442ae]
- Updated dependencies [d6442ae]
- Updated dependencies [d6442ae]
  - @graview/core@0.2.19
  - @graview/skills@0.2.19
  - @graview/hub@0.2.19
  - @graview/ship@0.2.19
  - @graview/tools@0.2.19
  - @graview/guest@0.2.19

## 0.2.18

### Patch Changes

- Updated dependencies [8a42929]
- Updated dependencies [8a42929]
  - @graview/core@0.2.18
  - @graview/guest@0.2.18
  - @graview/skills@0.2.18
  - @graview/ship@0.2.18
  - @graview/tools@0.2.18

## 0.2.17

### Patch Changes

- 1e43396: An embed draws the one face, held to its box. `mount` and `<Embed>` drew the routed face with its Scene/Pages switch, "Close the map", "Reset view", "From above" and the zoom unless the host said `sceneUnderPages: true`, because the one face stood against the window: its bar fixed at the window's top, the window scrolling its page. So every chapter on graview.dev's docs still showed two faces. Now an embed is the one face unless its host says `sceneUnderPages: false`, as `PagesApp` is, and where it stands is said by `routing`. Under `routing: "address"` the host's page is the app (Graview Cloud, a hosted app, `graview preview`), and the one face stands against the window as before. Under memory routing, an embed in a box of somebody else's page, it is held to the embed's element, `height` tall (`"auto"` holds it at `AUTO_SCENE_HEIGHT`). The root is the containing block of every layer (`contain: layout paint`, `data-graview-one-face-box`), so the bar stands at the box's top and Page, Nearby, Map and the panel are the box's rect. The page scrolls inside the box, nothing is drawn over the host's page, the host's page scrolls on when the pointer is outside it, and the level keys move the face only while the keyboard is in it. With no `path`, a `stop` names the page it opens at: `#overview=1` the Map, a record's focus its page, a kind's group its list, a place's view that place. `PageContext.inBox` on `@graview/pages` holds the one face to the element marked `data-graview-one-face-box` that holds it, and `onTheOneFace` no longer makes an embedded face the routed one. A face held to a box never scrolls the host's window when it moves to another page. `@graview/embed/pages` is still the routed face alone unless told `true`, and held to its box there.
  
  graview.dev mounts every chapter, recipe and demo as the one face, opened on its page (an overview stop opens the home there, the Map a level away), and its docs no longer teach the switch: chapter 9 is "An ordinary web app", and "This site, as an app" says to rise to the map. `graview create`'s `src/embed.tsx` opens on the home with no stop. `graview preview` says `sceneUnderPages: false` unless it is opened with `?graview-one-face=1`, as before. Held by `the-one-face-is-mounted-whole-with-its-bar-in-the-slot`, and by `verify-embed-one-face` on graview.dev's docs page at a desk and on a phone: the bar is inside the box, no point of the window outside the box lands on the face, Map, Nearby and Page each rest, the box scrolls its own page, the host's page scrolls outside it, and there is no Scene/Pages switch.
  
  A hosted page carries 1.4 KB more up front, the box's containing block and the level keys held to it.
  
  Compatibility: what breaks for a host — `mount` and `<Embed>` now draw the one face unless they are told `sceneUnderPages: false`. There is no Scene/Pages switch, no scene or Graview face, and a `face` other than `"picture"` is drawn as the pages. Under memory routing the face is held to the element: give the element a height (or pass `height`). `sceneUnderPages: false` keeps the routed face, its switch and its faces exactly as before. `PageContext` takes `inBox`, and `onTheOneFace` ignores `embedded`. Both are additive for a `PagesApp` that owns its page. Ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas are unchanged. What Graview Cloud does: pass `sceneUnderPages: false` to `mount` for every app it has not moved. An app it has moved needs nothing.
- Updated dependencies [6cda5ca]
- Updated dependencies [e393190]
- Updated dependencies [1e43396]
- Updated dependencies [64c3dac]
- Updated dependencies [26dc3d1]
  - @graview/guest@0.2.17
  - @graview/core@0.2.17
  - @graview/skills@0.2.17
  - @graview/ship@0.2.17
  - @graview/tools@0.2.17

## 0.2.16

### Patch Changes

- Updated dependencies [6324b60]
- Updated dependencies [45dc766]
- Updated dependencies [4aa5227]
- Updated dependencies [557dc4c]
- Updated dependencies [9b13232]
- Updated dependencies [d3a3920]
  - @graview/guest@0.2.16
  - @graview/core@0.2.16
  - @graview/ship@0.2.16
  - @graview/skills@0.2.16
  - @graview/tools@0.2.16

## 0.2.15

### Patch Changes

- @graview/core@0.2.15
  - @graview/guest@0.2.15
  - @graview/ship@0.2.15
  - @graview/skills@0.2.15
  - @graview/tools@0.2.15

## 0.2.14

### Patch Changes

- Updated dependencies [71f197c]
- Updated dependencies [71f197c]
  - @graview/core@0.2.14
  - @graview/tools@0.2.14
  - @graview/guest@0.2.14
  - @graview/ship@0.2.14
  - @graview/skills@0.2.14

## 0.2.13

### Patch Changes

- Updated dependencies [3683627]
- Updated dependencies [2b05990]
- Updated dependencies [c5c2bc6]
- Updated dependencies [0a44c5f]
- Updated dependencies [872ccac]
  - @graview/skills@0.2.13
  - @graview/core@0.2.13
  - @graview/guest@0.2.13
  - @graview/tools@0.2.13
  - @graview/ship@0.2.13

## 0.2.12

### Patch Changes

- Updated dependencies [d4458d8]
- Updated dependencies [38a66ee]
- Updated dependencies [d790010]
- Updated dependencies [b8d9cc1]
- Updated dependencies [a46f7e9]
- Updated dependencies [f541f61]
- Updated dependencies [a46f7e9]
- Updated dependencies [17512ec]
  - @graview/core@0.2.12
  - @graview/guest@0.2.12
  - @graview/skills@0.2.12
  - @graview/tools@0.2.12
  - @graview/ship@0.2.12

## 0.2.11

### Patch Changes

- Updated dependencies [0803abb]
- Updated dependencies [d2cbbc3]
  - @graview/core@0.2.11
  - @graview/guest@0.2.11
  - @graview/ship@0.2.11
  - @graview/tools@0.2.11
  - @graview/skills@0.2.11

## 0.2.10

### Patch Changes

- Updated dependencies [9895b39]
- Updated dependencies [116fa54]
  - @graview/core@0.2.10
  - @graview/ship@0.2.10
  - @graview/skills@0.2.10
  - @graview/guest@0.2.10
  - @graview/tools@0.2.10

## 0.2.9

### Patch Changes

- @graview/guest@0.2.9
  - @graview/core@0.2.9
  - @graview/ship@0.2.9
  - @graview/skills@0.2.9
  - @graview/tools@0.2.9

## 0.2.8

### Patch Changes

- Updated dependencies [682506f]
- Updated dependencies [197ee5b]
  - @graview/core@0.2.8
  - @graview/skills@0.2.8
  - @graview/guest@0.2.8
  - @graview/ship@0.2.8
  - @graview/tools@0.2.8

## 0.2.7

### Patch Changes

- Updated dependencies [c04f690]
- Updated dependencies [c04f690]
- Updated dependencies [04fe790]
- Updated dependencies [391df2a]
- Updated dependencies [c04f690]
  - @graview/core@0.2.7
  - @graview/guest@0.2.7
  - @graview/ship@0.2.7
  - @graview/tools@0.2.7
  - @graview/skills@0.2.7

## 0.2.6

### Patch Changes

- Updated dependencies [b85809b]
- Updated dependencies [48b7e0b]
- Updated dependencies [6f7e833]
  - @graview/core@0.2.6
  - @graview/skills@0.2.6
  - @graview/tools@0.2.6
  - @graview/ship@0.2.6
  - @graview/guest@0.2.6

## 0.2.5

### Patch Changes

- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
  - @graview/core@0.2.5
  - @graview/tools@0.2.5
  - @graview/guest@0.2.5
  - @graview/skills@0.2.5
  - @graview/ship@0.2.5

## 0.2.4

### Patch Changes

- Updated dependencies [e96c513]
- Updated dependencies [117f0ad]
- Updated dependencies [b3b084a]
- Updated dependencies [ffc14a8]
- Updated dependencies [e950959]
- Updated dependencies [8bc2ce9]
- Updated dependencies [982d737]
- Updated dependencies [69677d8]
  - @graview/core@0.2.4
  - @graview/tools@0.2.4
  - @graview/skills@0.2.4
  - @graview/guest@0.2.4
  - @graview/ship@0.2.4

## 0.2.3

### Patch Changes

- Updated dependencies [7059f3b]
  - @graview/tools@0.2.3
  - @graview/guest@0.2.3
  - @graview/core@0.2.3
  - @graview/ship@0.2.3
  - @graview/skills@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [9d9673b]
  - @graview/core@0.2.2
  - @graview/guest@0.2.2
  - @graview/ship@0.2.2
  - @graview/tools@0.2.2
  - @graview/skills@0.2.2

## 0.2.1

### Patch Changes

- c928319: Beside the city at Nearby the city is the hand's, the panel opens wider, and a page in the panel takes a panel's spacing (HQ features f-one-face-explore-city-beside-panel, f-one-face-wider-panel and f-one-face-panel-padding). Nick, at Nearby: "the pinch to zoom and panning should be available in the background, and work if my cursor is over that … right now the zoom in/out L0-L2 happens wherever i am". Over the city beside the page a pinch or ctrl and the wheel now zoom the camera in and out, and a drag or a two-finger scroll pans it — a scroll begun over a district too, which the Scene had left to the district — while the page and the level stay where they are every frame, the lines and the lit record following the camera; over the page a pinch (two fingers on a phone's sheet, ctrl and the wheel on a trackpad) still steps Page, Nearby and City, settling to the nearest — Safari's trackpad pinch, a gesture rather than a wheel, too — and a plain scroll scrolls the page; a scrub begun after the camera was moved leaves from where the hand left it. The level control's own stop and its key (1, 2, 3) bring the camera back to that level's framing at Nearby and the City. On a phone the city above the sheet takes a pinch and a drag the same way, and a drag begun on a board or a district's name pans at Nearby as at the City while a press opens it. A desk's panel opens at 55% of the window ("L1 can open a bit wider on a laptop screen... 50 or 60 would be better"), where it was 36% of it, never wider than 1192 pixels — the page's wide measure and its gutters, past which a wider panel gives the page only margin, so a 2560 monitor keeps 1350 of city — and never leaving the city less than 480; a width the person drags it to is kept for that app (its address and its name) in that browser and wins over it, and a phone's sheet still opens at 40%. With the city beside it narrower, the camera at Nearby on a record's page or a list stands back by as much (`besideShare`, at most to 72% of its zoom, never below 1.25), so what the record is linked to stays in sight beside the page rather than behind it, and its views' boards are drawn as much narrower there (`boardMost`, their full width at the City and every step between) so each still finds room over its district. A camera another hand wrote past the Scene's reach — Nearby framing a record beside the page — is no longer snapped back into it by the first pixel of a drag (the city leapt 145 pixels under a finger on a phone): from where it stands a hand moves it as far as it goes and back in, never further out (`@graview/react`'s pan limit). A line's end under a view's board offers no ring there, which the board covered. The embed's `mount` (and `<Embed>`, `@graview/embed/pages`) takes `panel`, the share a desk's panel opens at, held to 0.25–0.75, and `PageContext` takes it too; `graview preview` reads `?graview-one-face-panel=0.6`. In the panel the page's column keeps 16 pixels above and at its sides and 24 below, where a full page keeps 40, 20 and 96, each moving there step by step as the page narrows into the panel, and two hooks are promised to Graview Cloud: while the page is in the panel it and each worker view's root carry `data-graview-in-panel` (the host carries the word onto the view's root, which the view's own stylesheet cannot reach past), and the one face's frame sets `--graview-gutter` in both places, 20px on a full page and 16 in the panel (unset off the one face: read it as `var(--graview-gutter, 20px)`) — the gutter the framework called `--graview-page-gutter` until now, renamed, as a view that bleeds on a phone already took it back. `docs/stability.md` and the view-drawing skill say both and recommend `@container` queries on a view's own box over `vw` for its spacing there; the todo example's design takes a panel's spacing the same way. Held by new claims in `one-face` — `atNearbyAPinchOverTheCityZoomsItAndThePanelAndTheLevelStay`, `atNearbyADragOrAScrollOverTheCityPansIt`, `atNearbyTheLevelControlAndItsKeyBringTheCameraBackToNearby`, `atNearbyAPinchOverThePanelStepsTheLevelAndAScrollScrollsThePage`, `onAPhoneTheCityAboveTheSheetTakesAPinchAndADrag`, `aDesksPanelOpensAt55PercentHeldTo1192AndKeepsTheWidthDragged`, `thePageInThePanelTakesAPanelsGutterAndSaysSo` and `aViewsRootSaysItIsInThePanelAtNearbyAndNotOnAFullPage`, with `aDragBegunOnABoardPansTheCityAndAPressOpensTheView` held at Nearby as well as the City — and in `embed-one-face` by `thePanelOptionSetsTheDesksPanel`; and by unit tests of the panel's width and the frame's spacing (`the-panel-opens-wider-and-keeps-the-width-dragged`) and of a view's root in the panel (`a-view-in-the-panel-says-so-on-its-root`).
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`FrameOptions.panel`, `PageContext.panel`). The look (not a surface): the page's gutter property is `--graview-gutter`, no longer `--graview-page-gutter`, set by the one face's frame at 20px on a full page and 16px in the panel; `data-graview-in-panel` on `[data-graview-one-place]` and on each worker view's `[data-graview-view-root]` while the page is in the panel, kept and said here when they move. A width a person had dragged a desk's panel to before is not read again: it was kept for every app at once, and is kept per app now. What Graview Cloud does: mount with `panel` if it wants other than 55%, and space a view in the panel by `[data-graview-in-panel]`, `--graview-gutter` and `@container` queries rather than `vw`.
- 57deebd: The embed's `mount` takes `sceneUnderPages` and puts its bar in the one face's bar slot (FR-239), HQ feature:f-embed-mount-takes-scene-under-pages. Graview Cloud draws every app's page through `mount`, and 0.2.0's one face — Pages and the Scene as one place, Page, Nearby and City — was reachable only through `PagesApp`'s context, so Cloud patched the embed to carry it. `FrameOptions` (so `mount`, `<Embed>` and `@graview/embed/pages`) now takes `sceneUnderPages`: the routed face stands over the Scene's own city, drawn with the `views` the embed already has. There is then no scene face: the bar offers no Scene or Pages, a `face` other than a picture is drawn as the pages (and `where()` and `drawn()` say the pages), and the overview's address is the City over the home, on memory routing as on the address bar (`handle.setPath("/places/overview")` rises to the City there). A desk fetches no other face while it is idle: the one face draws none. An `<Embed>` that turns the option off later is drawn the face it would have opened on. The embed's bar, which stood in the frame's flow and was covered by the city at Nearby and City, stands in the one face's bar slot, fixed at the window's top above every layer of the face: the app's name, its places, Find, the inbox, a host's Share and the person are seen and pressed at every level, and the page keeps its room under the bar. The bar is drawn once into an element the frame owns, and that element is what moves into the slot when the one face's part arrives and back when it suspends, so the keyboard, a word typed in Find and an open menu stay as they were. The slot carries a public attribute, `data-graview-one-face-bar`, beside its test id `one-place-bar`, and `PageContext` gains `onBarSlot`, which hands a host that draws the bar itself the slot once it is drawn. On the one face the page is in the window's flow: the embed's content box scrolls nothing of its own and its root holds no fixed height and clips nothing, so the window scrolls the page and the embed is as tall as it, at least its `height`; the root is still its own stacking context. The keys 1, 2, 3, `[` and `]` move the levels on an embed-mounted page as on the routed face. Without the option every face draws as before. `graview preview` draws the one face at an address given `?graview-one-face=1`, which it takes off the address once read. The embed's test (`the-one-face-is-mounted-whole-with-its-bar-in-the-slot`) holds it, and a new harness, `embed-one-face`, mounts it whole as Cloud does over `graview preview` and holds, at 1280 and 390 wide, `drawsTheOneFace`, `barStandsInTheSlot`, `pageKeepsItsRoomUnderTheBar`, `theWindowScrollsThePage`, `barVisibleAndPressableAtPage`, `…AtNearby` and `…AtCity` (every control of the bar inside the window, a press at its middle landing on it, the person's menu opening from it) `keysMoveTheLevels` and `keysTypedInFindLeaveTheLevel` ("1", "3" and "]" typed into Find in the slot at Nearby are words, and the level stays). The embed's README and `docs/stability.md` say the option and the slot. A hosted page carries 1.5 KB more up front (1_553 bytes minified, 526 gzipped; handed a compiled app, 1_553 and 518), its budget 1.4 KB more up front past the headroom it had, under raises named `the-embed-mounts-the-one-face-*` in `scripts/budget-raises/`, with the pages face alone 1_261 / 356, every face 1_756 / 613 and the studio handed in 515 gzipped; the scene face before it draws measured 1_157_339 B (1131 KB). Said as shipped: `capabilities().shipped` gains FR-239.
  
  Compatibility: ops and primitives, stored formats, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The wire: unchanged; `capabilities().shipped` lists FR-239. The JavaScript API is additive (`FrameOptions.sceneUnderPages`, `PageContext.onBarSlot`). The look (not a surface): on the one face the bar's slot is `[data-graview-one-face-bar]` (and `[data-testid="one-place-bar"]`), kept and said here when it moves. What Graview Cloud does: drop its interim patch of the embed (INTERIM(FR-239)) and mount with `face: "pages"` and `sceneUnderPages: true`; `bar: { faces: false }` is no longer needed for the one face.
- Updated dependencies [e50ba5e]
- Updated dependencies [eaba7d8]
- Updated dependencies [87cf987]
- Updated dependencies [c928319]
- Updated dependencies [57deebd]
  - @graview/core@0.2.1
  - @graview/guest@0.2.1
  - @graview/skills@0.2.1
  - @graview/ship@0.2.1
  - @graview/tools@0.2.1

## 0.2.0

### Minor Changes

- 1011294: Pages and the Scene can be one face, as a host option: `sceneUnderPages`. A routed face given it stands over the Scene's own city, and the same page moves on one camera from Page to Nearby (the page beside its place in the city, with a line from each record it shows to that record's building) to City (every page and view of the app standing on its district). On that face the Scene/Pages switch is gone. So is the Scene's record "drive-in" (a record chosen in the city is its own page, with what it is linked to listed under it at Nearby), and so are Up and Down: one control at the bottom left, Page · Nearby · City, says where you are and goes to any level. An app without the option draws as it did. The move is staged: a host turns the option on app by app (Graview Cloud as it moves each one), and the one face becomes the default in 0.2.1. Pages and lenses are becoming one thing, a defined view. `graview check` names two views that show the same thing and carries the edit that removes one (`view-duplicates-another`), and docs/pages-and-lenses-are-one.md sets out the declaration, the format upgrade that will move a stored document, and what a host does to move an app.
  
  A hosted page carries 0.3 KB more up front, and one handed a compiled app 0.3 KB more up front: the routed face asks the one face for the city where the city stands under its pages.
  
  Compatibility: a routed face given `sceneUnderPages` is the one face, with no switch; a face without it is unchanged. While the history is played, the Scene's buildings rise and sink on every face. The JavaScript API is additive (`PageContext.sceneUnderPages`, `SceneCamera`, `LayoutOptions.standing` and `plaza`, `ONE_FACE_LAYERS`). Ops and primitives are unchanged. Stored formats are unchanged in this version; the move of titled lenses into views is the format upgrade the design note describes. The wire is unchanged. The declaration and check finding codes are additive (`view-duplicates-another`). Derived tool names and input schemas are unchanged.

### Patch Changes

- Updated dependencies [1011294]
- Updated dependencies [6fdaeb5]
  - @graview/core@0.2.0
  - @graview/guest@0.2.0
  - @graview/ship@0.2.0
  - @graview/skills@0.2.0
  - @graview/tools@0.2.0

## 0.1.74

### Patch Changes

- Updated dependencies [35bad5d]
- Updated dependencies [690dde3]
- Updated dependencies [4454bd8]
  - @graview/core@0.1.74
  - @graview/guest@0.1.74
  - @graview/skills@0.1.74
  - @graview/tools@0.1.74
  - @graview/ship@0.1.74

## 0.1.73

### Patch Changes

- Updated dependencies [a254c2d]
- Updated dependencies [09306b4]
- Updated dependencies [9e45c01]
- Updated dependencies [2799441]
- Updated dependencies [2d94b0c]
- Updated dependencies [b4a48f3]
- Updated dependencies [2799441]
- Updated dependencies [09306b4]
- Updated dependencies [9303a2a]
  - @graview/core@0.1.73
  - @graview/guest@0.1.73
  - @graview/skills@0.1.73
  - @graview/ship@0.1.73
  - @graview/tools@0.1.73

## 0.1.72

### Patch Changes

- Updated dependencies [0c2fcdd]
- Updated dependencies [91fb1c5]
- Updated dependencies [77f6eb6]
- Updated dependencies [20bc373]
  - @graview/guest@0.1.72
  - @graview/skills@0.1.72
  - @graview/core@0.1.72
  - @graview/ship@0.1.72
  - @graview/tools@0.1.72

## 0.1.71

### Patch Changes

- Updated dependencies [8abdab2]
- Updated dependencies [9962251]
- Updated dependencies [7c87feb]
- Updated dependencies [72118ce]
- Updated dependencies [a3e5861]
  - @graview/core@0.1.71
  - @graview/skills@0.1.71
  - @graview/guest@0.1.71
  - @graview/tools@0.1.71
  - @graview/ship@0.1.71

## 0.1.70

### Patch Changes

- Updated dependencies [6314fbe]
- Updated dependencies [c759184]
- Updated dependencies [7393d79]
- Updated dependencies [7393d79]
- Updated dependencies [78f4c9c]
- Updated dependencies [d8d0d74]
- Updated dependencies [7393d79]
- Updated dependencies [74fbee0]
- Updated dependencies [476cd4e]
- Updated dependencies [716879f]
- Updated dependencies [80a3c75]
  - @graview/skills@0.1.70
  - @graview/core@0.1.70
  - @graview/guest@0.1.70
  - @graview/ship@0.1.70
  - @graview/tools@0.1.70

## 0.1.69

### Patch Changes

- Updated dependencies [5705484]
  - @graview/core@0.1.69
  - @graview/guest@0.1.69
  - @graview/ship@0.1.69
  - @graview/tools@0.1.69
  - @graview/skills@0.1.69

## 0.1.68

### Patch Changes

- Updated dependencies [cc22c49]
  - @graview/tools@0.1.68
  - @graview/guest@0.1.68
  - @graview/core@0.1.68
  - @graview/ship@0.1.68
  - @graview/skills@0.1.68

## 0.1.67

### Patch Changes

- Updated dependencies [c1b5755]
- Updated dependencies [4fc856f]
- Updated dependencies [29b8e03]
- Updated dependencies [0532aaa]
- Updated dependencies [bb7e4d7]
- Updated dependencies [755d603]
  - @graview/core@0.1.67
  - @graview/tools@0.1.67
  - @graview/skills@0.1.67
  - @graview/guest@0.1.67
  - @graview/ship@0.1.67

## 0.1.66

### Patch Changes

- ff3453d: An app's opening screen can be photographed (Roadmap f-framework-small-fixes-0-1-66): every picture of a place is taken after the screen has gone, so a host could not show the first second a reader sees. `splashPage(brand)` on `@graview/pages/splash` is the screen alone as a page of its own, held — `splashHtml`'s new `hold` keeps it up, since no place will draw under it — and its script marks the screen `data-settled` once it stops moving (`SPLASH_SETTLED`): its image loaded, the ascii field filled and its title typed, the shader's reveal done. Under reduced motion its one still frame is that settled frame, where it was the first. `graview preview` serves it at `/graview/opening-screen` (`OPENING_SCREEN_PATH`) and prints the address; `graview shots --opening-screen` photographs it light and dark, moving and under reduced motion, as `opening-screen[-reduced-motion]-<scheme>-<width>.png`, alone or beside the places `--places` names, and refuses an app with no screen by name; `shootOpeningScreen` on `@graview/ship` is the same for a host with Playwright. Tests: `an-opening-screen-is-photographed-at-its-settled-frame`; harness: `verify-preview`'s `shotsPicturesTheOpeningScreenSettledLightAndDark`.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — a preview answers `/graview/opening-screen`; nothing `graview serve` serves changes. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
  
  What Graview Cloud does: call the opening-screen pictures from describe_place and set_opening_screen — load `splashPage(brand, { assetsAt })` in its browser at each width, with the reader's `colorScheme` light and dark and `reducedMotion` "reduce" and "no-preference", wait on `SPLASH_SETTLED`, and return the pictures.
- Updated dependencies [ff3453d]
- Updated dependencies [e3ce13d]
- Updated dependencies [a1d5a55]
- Updated dependencies [e3ce13d]
- Updated dependencies [3acbbf2]
- Updated dependencies [e04f59d]
- Updated dependencies [ff3453d]
- Updated dependencies [45f9947]
- Updated dependencies [f00ad0f]
- Updated dependencies [ff3453d]
- Updated dependencies [ff3453d]
- Updated dependencies [ff3453d]
- Updated dependencies [2fd0867]
  - @graview/core@0.1.66
  - @graview/tools@0.1.66
  - @graview/guest@0.1.66
  - @graview/skills@0.1.66
  - @graview/ship@0.1.66

## 0.1.65

### Patch Changes

- Updated dependencies [5b2e969]
- Updated dependencies [afcacf2]
- Updated dependencies [d14b044]
- Updated dependencies [f13e21c]
- Updated dependencies [79f309e]
- Updated dependencies [181d9fb]
  - @graview/core@0.1.65
  - @graview/ship@0.1.65
  - @graview/skills@0.1.65
  - @graview/tools@0.1.65
  - @graview/guest@0.1.65

## 0.1.64

### Patch Changes

- Updated dependencies [bdacd47]
- Updated dependencies [bdacd47]
- Updated dependencies [553f3d7]
- Updated dependencies [61c632e]
- Updated dependencies [6cdf5a5]
  - @graview/core@0.1.64
  - @graview/skills@0.1.64
  - @graview/tools@0.1.64
  - @graview/guest@0.1.64
  - @graview/ship@0.1.64

## 0.1.63

### Patch Changes

- 696afa4: An app's workflows are seen and set up where the app is: on the Scene's map, from a shell and from an owner's seat, Roadmap f-jobs-declared (the Scene's part) and f-jobs-authoring-guide. A workflow said what the app does on its own, and nothing showed it: not the map a person reads the app from, not the command line a developer runs it from, not the tools an agent sets an app up with.
  
  From altitude each workflow now stands on the map as the app's own actor at work: in the street along the right edge of the district it writes first, a cell out from the curb and a cell apart from another beside it, never on a district's ground, wired solid to the districts its steps write and dashed to those it only reads — what its steps name (`over`, `reads`, `from`, `act`, `acts`, `generate`, `archive`) and what starts it on a change, nothing guessed. Under its title it says how its last run went when the host hands its log of runs: `workflowRuns` on the provider and the embed (a `WorkflowLog`, or anything with its `last(name)`) — "Last ran 2 hours ago: made 28", "Last ran yesterday: nothing new", "Last ran 5 minutes ago, as a dry run: would make 4", "Has not run yet". A paused one is drawn dimmed and says "Paused". Each is a group a screen reader is told in words — "Workflow: Fill out next week's events. Reads routines; writes events. Last ran 2 hours ago: made 28." — the kinds by what they are called. Dreaming, built in and at work on every district, is not drawn. The pieces are `@graview/core/scene`'s, read off the declaration's shape only, so the Scene carries no checker and no runner: `workflowsOnTheMap(app, declaredWorkflows(app), acts)`, `workflowSpots(workflows, plots)`, `lastRunWords(run, now)` and `agoWords`. The layer is fetched with the ground it stands on, and drawn only for an app that declares a workflow.
  
  `graview workflow <entry> [<name>] [--dry] [--now <iso>] [--data <dir> | --sqlite <file>] [--json]` is a command of `@graview/tools`, dispatched by `graview`. Without a name it lists the app's workflows — each in a sentence, active or paused, when it next runs on the app's clock and how its last run went, dreaming among them as built in. With one it runs it once by hand as the app's own actor (`workflow:<name>`, named by its title) against the store on disk and prints the run; the runs are kept beside the store (`workflow-runs.json`), so the next reads on from the last, the first after a change is dry and the next is kept. `--dry` keeps nothing. A remote store is sent to its server, and `dreaming` to `graview dream`.
  
  An owner's seat runs, pauses and resumes them: `run_workflow` (`{ name, dryRun? }`), answered with the run, and `pause_workflow` and `resume_workflow` (`{ name }`), which write the edit through the host and answer the edit that takes it back. A runtime lists them only for an app that declares workflows and only when its host hands `workflows` (`{ declared, run, edit? }`) — `seatWorkflows({ app, store, log, ai?, edit? })` from `@graview/tools/workflows` makes one, the pause and resume only with `edit` — and never on a read-only seat; `toolDefinitions` takes `workflows: { names, manage? }`; `graview mcp --workflows` hands its seat the runs beside the store and, for a document entry, a pause written into the document, checked first. The runner is the host's to bring, so a seat on a page carries none of it.
  
  The workflows harness (`scripts/verify-workflows.mjs`) mounts a household's routines, plan items, events and grocery lists with three workflows and a log of runs, in three engines and both schemes: eachWorkflowStandsBesideTheDistrictItWritesWiredToWhatItReadsAndWrites, noWorkflowStandsOnADistrictsGround, aPausedWorkflowIsDrawnDimmedAndSaysSo, aWorkflowSaysItsLastRunInWords and aScreenReaderIsToldWhatEachWorkflowReadsWritesAndDid. `a-workflow-stands-on-the-map-beside-what-it-writes.test.ts`, `an-owners-seat-runs-pauses-and-resumes-a-workflow.test.ts` and `graview-workflow-lists-and-runs-the-apps-workflows.test.ts` hold the rest. The new graview-workflows skill sets up the four workflows a person asks for in one sentence, each checked with `graview check` and a dry run.
  
  A hosted page carries 0.1 KB more up front (91 bytes minified, 41 gzipped; handed a compiled app, 0.1 KB: 91 and 51): the provider and the embed handing on `workflowRuns`, and the scene's door to the layer — under raises naming this changeset; no workflow code rides it, the layer coming with the ground it stands on and the seat's tools reading the workflows' names from what the host hands. The pages face alone 97 / 42 more, the embed without the studio 97 / 56, every face 9_882 / 3_356, the embed with the studio handed in 3_814 / 1_098 and Cloud's worker 5_071 bytes, each under a raise of its own (`scripts/budget-raises/a-workflow-stands-on-the-map-*.json`).
  
  Compatibility: ops and primitives, stored formats and the declaration and check finding codes — unchanged. The wire — unchanged. Derived tool names and input schemas — three new tools a host opts into (`run_workflow`, `pause_workflow`, `resume_workflow`), listed only when it hands `workflows` (or `toolDefinitions` is told `workflows`), so a surface that did not ask keeps its tools and its hash; an act can no longer take any of the three names. The JavaScript API — additive: `workflowRuns` on `GraviewProviderProps` and the embed's options (`WorkflowRuns`), `workflowsOnTheMap`, `workflowSpots`, `lastRunWords` and `agoWords` on `@graview/core/scene`, `seatWorkflows` and `WorkflowTools` on `@graview/tools/workflows`, `workflows` on `ToolRuntimeOptions` and `ToolDefinitionsOptions`, and `workflow` and `WORKFLOW_USAGE` on `@graview/tools/cli`. What Graview Cloud does: hands the Scene its log of runs as `workflowRuns`, hands an owner's chat seat `seatWorkflows` with its store, its log and an `edit` that writes the document through its own propose path, and offers Run now, Dry run and Pause on a workflow from its settings through the same three tools.
- Updated dependencies [c91af18]
- Updated dependencies [4fa4e62]
- Updated dependencies [c85bcc0]
- Updated dependencies [511184d]
- Updated dependencies [e92448c]
- Updated dependencies [ac514dc]
- Updated dependencies [52aed08]
- Updated dependencies [bd2a06c]
- Updated dependencies [db91f9f]
- Updated dependencies [53c5090]
- Updated dependencies [696afa4]
- Updated dependencies [013977e]
- Updated dependencies [57575e1]
- Updated dependencies [affa912]
- Updated dependencies [d6edd89]
- Updated dependencies [45a60d6]
  - @graview/core@0.1.63
  - @graview/tools@0.1.63
  - @graview/skills@0.1.63
  - @graview/ship@0.1.63
  - @graview/guest@0.1.63

## 0.1.62

### Patch Changes

- 7d85f11: An app's opening screen is in its declaration, Roadmap f-splash-in-document. Graview Cloud kept what a page shows in its first second — while the app's code loads, gone the moment a place has drawn — as a setting of its own, so an export, a remix into a self-hosted app and an import all arrived without it. Now it is the document's: `brand.splash` is `{ "style", "image"?, "title"?, "kicker"?, "shader"? }`, the style one of `plain` (the ground, the app's mark and its name), `editorial` (the image full-bleed, the title very large at the foot), `shader` (the image drifting through one of the shaders the renderer ships — `drift`, `ripple` or `veil`, named by `shader`, never written in a document: data is never code) or `ascii` (the image as characters in the accent, the title typing on); the image a mark as the logo takes one (inline SVG, or a path on the app's own host), the title in place of the app's name, the kicker one small line over it. It is judged where the rest of the brand is: `brand-splash-image` refuses an image that could act or lives on another origin, `brand-splash-shader` a shader the renderer does not ship (naming the ones it does) and warns of one named on a style that draws none, and `brand-splash-style` an edit's style off the list (a document's shape refuses it first). `set-brand` takes `splash` whole and `null` clears it, saying "The app opens on an editorial screen while it loads."; `diffDocuments` says the same. Cloud's `custom` style — a fragment shader of the owner's own — stays Cloud's: the framework never stores code in a declaration, so a remix of an app with a custom screen lands on the editorial one.
  
  The renderer is `@graview/pages/splash`: `splashHtml(brand, { scheme?, name? })` answers `{ html, css, script }` — one element, a stylesheet scoped to it and a plain script — with no import at all, not React and nothing of the framework, bundling to under 14 KB (a test holds it, and runs it in a bare context), so a host inlines the three in its first HTML before the app's root and the first paint never waits on the bundle the screen covers for. The script takes the screen away once a place says `data-graview-drawn` (FR-188's signal), or the page fails with an alert, or fifteen seconds pass, and under reduced motion at once and with nothing moving; WebGL refused, the shader screen is the editorial one. `graview preview` draws it: `servePreview` takes `splash` (the renderer) and serves the page with the screen inlined for a document whose brand has one, and the page as built for one that has none or for a visitor's form; the `graview` tool bundles the renderer beside the page it already carries (`dist/preview/splash.js`), so it takes no dependency on the pages face. The preview harness holds that the screen is in the first HTML, on the page when the document has parsed and gone once the place has drawn, for the shader and the ascii styles; the core tests hold that an export (the document as JSON), an import (compiled again) and a remix (the compiled app written back as its document) keep it. The brand skill says the shape.
  
  Reading the shape costs a hosted page 0.1 KB more up front (144 bytes minified, 65 gzipped), under a raise naming this changeset; every face 1_946 / 722 more and Cloud's worker 3_799 bytes, each under a raise of its own; a page handed a compiled app, the pages face alone, a visitor's form and the guest host are unchanged.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged; a compiled app does not carry the screen, which is a host's first HTML's, drawn from the document. The wire — unchanged. The declaration and check finding codes — the brand gains the key `splash`, which a build that predates it refuses by path (`brand.splash`); `brand-splash-image`, `brand-splash-shader` and `brand-splash-style` are new and judge only the new key; every other code is unchanged. Derived tool names and input schemas — unchanged. What Graview Cloud does: stores the opening screen in the document's `brand.splash` through `propose_change` with `set-brand` in place of its own setting, keeps its `custom` style and its default `graview` frame as settings of its own, and inlines `splashHtml(document.brand, { name: document.name })` from `@graview/pages/splash` in the first HTML its shell serves.
- Updated dependencies [c8ac8e8]
- Updated dependencies [055b1eb]
- Updated dependencies [8f990e3]
- Updated dependencies [f4da101]
- Updated dependencies [24638b9]
- Updated dependencies [55649fe]
- Updated dependencies [7d85f11]
- Updated dependencies [b5ced87]
- Updated dependencies [d9d288c]
- Updated dependencies [509832a]
- Updated dependencies [1d2b75a]
- Updated dependencies [0e74201]
  - @graview/core@0.1.62
  - @graview/ship@0.1.62
  - @graview/skills@0.1.62
  - @graview/tools@0.1.62
  - @graview/guest@0.1.62

## 0.1.61

### Patch Changes

- Updated dependencies [c9fd45a]
- Updated dependencies [9ffaf81]
- Updated dependencies [24926eb]
- Updated dependencies [fddebfd]
- Updated dependencies [208702c]
- Updated dependencies [5ec4dcf]
- Updated dependencies [ce470d9]
- Updated dependencies [166cf1d]
- Updated dependencies [869c28c]
- Updated dependencies [cab3b1d]
- Updated dependencies [0cf3524]
- Updated dependencies [08d4b4c]
- Updated dependencies [1483a93]
- Updated dependencies [8d7cecc]
- Updated dependencies [b80b6de]
  - @graview/core@0.1.61
  - @graview/tools@0.1.61
  - @graview/guest@0.1.61
  - @graview/ship@0.1.61
  - @graview/skills@0.1.61

## 0.1.60

### Patch Changes

- 4e41a99: A loopback `graview serve` or `graview preview` believes a seat only from a request carrying its run's key. Each kept a page on another origin out, and a name rebound to 127.0.0.1, but another account on this machine, or any program that is no browser, sends no `Origin` at all, and it was believed as any seat but the system's: it read the whole store, records the policy hides included, and wrote to it as any member — or, on a preview, as the page's own seat. Now each run of `graview serve`, `graview preview` and `graview shots` on loopback mints a key (32 random bytes, `mintServeKey` in `@graview/ship/cli`; `serveKey` takes `GRAVIEW_SERVE_KEY` instead when it is set and at least 16 characters, for a harness that starts its own server) and says it only in its terminal, in every address it prints (`address: http://localhost:5196/?graview_key=<key>`; the preview's page, scene and forms lines too). A request is believed only when it carries the key: in `x-graview-key` from a program, in the `graview_key` query parameter on a page's WebSocket (which cannot set a header) or a page's leave beacon, or in the cookie a browser is given for opening a printed address (`graview_key_<port>`, named for the server's port because a browser sends a cookie to every port of a host; `HttpOnly`, `SameSite=Strict`; a value made from the key rather than the key; and the address tidied by a 303), each compared in constant time (`sameKey` and `tradeKey`, shared with the dev server's doors). Without it every route but health answers 401 with where the key is, and so does the live wire's upgrade; a browser's preflight passes, and the key is never written into an answer, nor handed past the door to a route or a host's `answer`. A new run is a new key. `serveStore({ key })` and `servePreview({ key })` turn it on for any host, and a preview's `address` carries it; `SERVE_KEY` names the header, parameter and cookie, and `servedAddress` takes a printed address apart into where the store is and its key, from the main, browser and runtime entries. `openRemote`, `remoteFriction`, `remoteSubscriptions` and `remoteViews` take the printed address whole and send its key as the header, so `graview mcp --remote-url` and `graview apply --remote-url` do too, and say where they act without the key. `graview shots` opens each page at its address with the key. The AGENTS.md `graview create` writes says to open the Pages address `graview preview` prints, since it carries the key. A request for an address no URL parses (`//[`) is refused rather than ending the server.
  
  The rota page's `?server=` takes the printed address; opened without the key — as the desk's "Data in a folder you can open" stop opens it, since the desk never starts the server nor knows its key — it says what the server said and asks for the address `pnpm serve:rota` printed, and opens the roster from it, and the desk's stop says so beside its link. The architecture face recipe's dev server takes the preview's printed address as `GRAVIEW_PREVIEW` and carries the key on what it proxies, handing its page only where the preview is.
  
  `a-loopback-serve-believes-a-seat-only-with-its-runs-key.test.ts` holds that a program with no Origin and no key claiming a member's seat is refused, that the header, the query and the traded cookie are believed, that the live wire keeps to the same rule, that `openRemote` opens live from the printed address, that the key appears in no answer, and that an unparseable address is refused; `a-loopback-preview-believes-its-page-only-with-its-runs-key.test.ts` that a keyed preview answers nothing but health without the key, lets its page in by the cookie named for its port, serves the key in neither its page nor its document, and takes `GRAVIEW_SERVE_KEY`. The harnesses that start a served store or a preview (served, desk, preview with shots, date-inputs, scene-at-scale, typed-together, face-recipe) name the run's key, send it from Node and let their browsers in by the printed address, as a person would (`scripts/lib/serve-key.mjs`, which every harness browser is wrapped in); the served harness says a seat without the key, or with another run's, is refused, the desk harness that its stop asks for the printed address and opens the roster from it, and `pnpm smoke` that the installed `graview preview` refuses a request without the key. The graview-ship, graview-agent-seat, graview-host-page and graview-visitor-forms skills say how.
  
  A hosted page carries 0.5 KB more up front, minified, with or without a compiled app handed it (498 and 500 bytes, 178 gzipped): `openRemote` taking the printed address apart and carrying its key.
  
  Compatibility: the wire — a loopback `graview serve` or `graview preview` answers 401 on every route but health, and on the live wire, to a request without its run's key, and the store's CORS answer allows the `x-graview-key` header; `servePreview` and `serveStore` ask for no key unless handed one; `graview serve --trust-seat-headers` behind a trusted network, and a host with its own `seatOf`, are unchanged. Ops and primitives, stored formats, the declaration and check finding codes, derived tool names and input schemas — unchanged.
- Updated dependencies [613489b]
- Updated dependencies [4eda24b]
- Updated dependencies [4e41a99]
- Updated dependencies [4affb32]
- Updated dependencies [b253ca8]
- Updated dependencies [3e2d346]
  - @graview/core@0.1.60
  - @graview/ship@0.1.60
  - @graview/skills@0.1.60
  - @graview/tools@0.1.60
  - @graview/guest@0.1.60

## 0.1.59

### Patch Changes

- Updated dependencies [26a8127]
- Updated dependencies [83fe4cb]
- Updated dependencies [c33c732]
- Updated dependencies [85f0794]
- Updated dependencies [adb3bdc]
- Updated dependencies [5bf24ba]
- Updated dependencies [350fc01]
- Updated dependencies [f65e007]
- Updated dependencies [d7d58b8]
- Updated dependencies [d4360ef]
- Updated dependencies [6b5d16f]
- Updated dependencies [cf757d1]
- Updated dependencies [fd6c21a]
- Updated dependencies [85f9fc3]
- Updated dependencies [bd67c9b]
- Updated dependencies [ee5a7c0]
- Updated dependencies [6d09126]
- Updated dependencies [0dba129]
- Updated dependencies [5002b90]
- Updated dependencies [1c210c5]
- Updated dependencies [f14058b]
- Updated dependencies [419b8e8]
- Updated dependencies [d14a1f9]
- Updated dependencies [4a8ecdf]
- Updated dependencies [aba4773]
- Updated dependencies [2471cc2]
- Updated dependencies [e3566ea]
- Updated dependencies [5301cbe]
- Updated dependencies [58da61a]
- Updated dependencies [d1d4e11]
- Updated dependencies [359b324]
- Updated dependencies [b8624ae]
- Updated dependencies [6bc7bb0]
- Updated dependencies [71d262d]
- Updated dependencies [b336f0e]
  - @graview/ship@0.1.59
  - @graview/core@0.1.59
  - @graview/skills@0.1.59
  - @graview/guest@0.1.59
  - @graview/tools@0.1.59

## 0.1.58

### Patch Changes

- Updated dependencies [aa50c1d]
- Updated dependencies [039af05]
  - @graview/core@0.1.58
  - @graview/ship@0.1.58
  - @graview/skills@0.1.58
  - @graview/guest@0.1.58
  - @graview/tools@0.1.58

## 0.1.57

### Patch Changes

- Updated dependencies [6e51c72]
- Updated dependencies [2173a1e]
- Updated dependencies [67e4b0d]
- Updated dependencies [4104b12]
- Updated dependencies [67e4b0d]
- Updated dependencies [994bfe2]
- Updated dependencies [3eaff17]
- Updated dependencies [dda9073]
- Updated dependencies [6a43f94]
- Updated dependencies [3e9d537]
  - @graview/core@0.1.57
  - @graview/skills@0.1.57
  - @graview/tools@0.1.57
  - @graview/guest@0.1.57
  - @graview/ship@0.1.57

## 0.1.56

### Patch Changes

- Updated dependencies [c7bdc23]
- Updated dependencies [3149e79]
- Updated dependencies [d97578e]
- Updated dependencies [d97578e]
- Updated dependencies [d97578e]
- Updated dependencies [3149e79]
- Updated dependencies [8e25c9f]
- Updated dependencies [5bb8e6e]
- Updated dependencies [605a44f]
- Updated dependencies [d97578e]
  - @graview/core@0.1.56
  - @graview/skills@0.1.56
  - @graview/ship@0.1.56
  - @graview/guest@0.1.56
  - @graview/tools@0.1.56

## 0.1.55

### Patch Changes

- a2c056b: Apps improve from use: the app's own actor suggests changes to the app itself, accepted or declined like any suggestion (Roadmap f-learned-suggestions). The actor suggested changes to records, and the friction log kept what people could not do, but nothing turned the one into the other. `@graview/core/learn` is a new entry: `learnFromUse({ document, friction, log, records, declined, opens, minPeople })` reads and writes nothing and answers `AppSuggestion[]`, each `{ key, edits, said, why, evidence: { people, times } }`, offered only when at least `minPeople` (3, never fewer than 2) distinct people show it — an agent counted as the person it acts for, the app's own actor and the system as nobody. Six judges: another word for a kind or a field (words several people searched with and found nothing that nothing in the app is called, aimed at the field people changed next, within ten minutes, or the kind they changed or searched in: `add-alias`); a choice field (a text field whose values across six or more records are two to eight values each written twice, by enough people: `retype-field` to a choice of them); a date field (three in five of a text field's values carry a date in words: `add-field` of a date beside it, and nothing is moved); one act for a sequence (two acts one person takes within five minutes on one record, composed into one `add-act` when both are document acts that only set fields of the same kind and share none, the second with no condition of its own — otherwise said in `learningFrom(…).skipped` with why: an act that is code or derived, one that creates or links, two that set the same field); a clearer description for an act agents call wrongly (`tool-invalid` events with the form that worked: `add-act` with `replace` and the form said in its description, for a document act only); and a place nobody opens, from counts a host passes as `opens` (the framework sees no place open): `set-lens-hidden`, so it is still reached by its address. `key` is the same on every run, so `declined` — keys, or the decisions `declineAppSuggestion` makes — keeps a suggestion from being offered again however the evidence grows. `acceptAppSuggestion(document, suggestion)` applies its edits through `editDocument` as one change and answers the document, what the editor said, the fills, the lineage `{ basis: why, suggestion: key, actor: "learns from use" }` and the decision to keep; an edit that no longer applies is refused with the editor's findings. `memoryLearned` keeps decisions in memory, one per key.
  
  To keep another word, a kind and a field take `aliases` (up to twelve, each up to three lower-case words): in a document `kinds.<kind>.aliases` and `kinds.<kind>.fields.<field>.aliases`, in `defineNode` `aliases` and `fieldAliases: { <field>: [...] }`. Search finds a kind by its alias; `aiContextOf`'s schema digest says a kind's `aliases` and its fields' `fieldAliases` (a field the seat may not read is not named); `graview describe` says them under "Other words people use"; the friction digest no longer counts an alias as an unknown word; `toDocument` writes them. Two edits change them — `add-alias { kind, field?, alias }` and `set-aliases { kind, field?, aliases | null }` — and the checker refuses an alias another kind is called (its id, noun, plural or alias), one another field of the same kind is called (its name, label or alias), one said twice, and in TypeScript a `fieldAliases` naming a field the kind does not have: `alias-taken` and `alias-field`, errors, in a document at `kinds.<kind>[.fields.<field>].aliases.<n>` and in TypeScript at `defineNode("<kind>").aliases[<n>]`.
  
  Declines live beside the store, not in the op log: the log holds changes to the records, and its decline is an undo of a suggested call, while a declaration suggestion changes nothing to undo and its acceptance is the document's next version, kept wherever the host keeps those. `graview serve`'s directory keeps `learned.json` beside `friction.json` (`fileLearned`, `learnedFileOf` on `@graview/ship`); Graview Cloud keeps its own beside an app's document versions and passes them as `declined`. `graview learn <entry> [--data | --sqlite | --remote-url] [--friction] [--opens] [--min-people] [--json]` (in `@graview/tools/cli`, dispatched by `graview`) reads the store's log and records, `friction.json` and `learned.json`, and prints each suggestion with its edits and key, and what it saw and could not suggest; `--decline <key>` keeps the answer, and `--accept <key>` applies a document entry's edits through the editor, checks the app it makes and writes the file (a TypeScript app is told to make them in its source). `graview mcp` on a store on disk lists `list_app_suggestions`, a read, for a runtime handed `learned` (`ToolRuntimeOptions.learned`, `toolDefinitions(…, { learned: true })`); a seat's context never carries them. The ship README says what the app learns from the friction log and where its answers are kept, and the graview-tidying skill teaches it.
  
  Core's tests hold that one person searching a word a hundred times suggests nothing, that a declined alias is never suggested again, that learning changes nothing and accepting applies one change with its lineage, that a choice one person wrote and values that do not repeat suggest nothing, that dates are never moved, that a sequence the act language cannot compose is skipped and said, that a place is hidden only from counts while another is opened, that a tool's description is suggested only for a document act, and that aliases are read, said, edited, checked and written back alike in a document and in `defineNode`; ship's keeps a decline in `learned.json` across processes; tools' runs `graview learn` to print, decline and accept, and lists the seat's read only when handed it. A hosted page carries 0.3 KB more up front (342 bytes, 119 gzipped; handed a compiled app 0.1 KB, 146 and 50) — the document shape's `aliases` and a compiled kind's — under raises filed for them (`scripts/budget-raises/apps-improve-from-use-*.json`), as do the pages face alone (53, 33; search finding a kind by its alias) and a visitor's form handed a compiled app (146, 46).
  
  Compatibility: ops and primitives, the wire — unchanged. The declaration — additive: `aliases` on a document kind and field and on `defineNode` (with `fieldAliases`), and `add-alias` and `set-aliases` among the edits. Check finding codes — additive: `alias-taken`, `alias-field`. Derived tool names and input schemas — unchanged; a runtime handed `learned` lists one more read tool, `list_app_suggestions`, and no other surface moves. Stored formats: `learned.json` beside a store on disk, outside the op log and every export. The JavaScript API — additive: the `@graview/core/learn` entry (`learnFromUse`, `learningFrom`, `acceptAppSuggestion`, `declineAppSuggestion`, `memoryLearned`, `keptDecisions`, `LEARNING_ACTOR` and their types); `aliases` and `fieldAliases` on `NodeDefinitionSpec` and `SchemaDigestKind`; `fileLearned` and `learnedFileOf` on `@graview/ship`; `learn` and `LEARN_USAGE` on `@graview/tools/cli`; `ToolRuntimeOptions.learned` and `ToolDefinitionsOptions.learned`. What Graview Cloud does: takes this build; `propose_change` takes `add-alias` and `set-aliases` through `editDocument`; it can call `learnFromUse` with an app's friction, log and records, its own decisions as `declined` and its Analytics' place opens as `opens`, show each as a suggestion to accept (through `acceptAppSuggestion`, kept as a document version with the lineage) or decline, and hand its seat's MCP the read tool through `learned`.
- Updated dependencies [3648ead]
- Updated dependencies [a2c056b]
- Updated dependencies [4fe45a2]
- Updated dependencies [b73b543]
- Updated dependencies [865d43a]
  - @graview/core@0.1.55
  - @graview/tools@0.1.55
  - @graview/skills@0.1.55
  - @graview/ship@0.1.55
  - @graview/guest@0.1.55

## 0.1.54

### Patch Changes

- Updated dependencies [57e12bc]
- Updated dependencies [cdef481]
- Updated dependencies [0270ca9]
- Updated dependencies [0270ca9]
- Updated dependencies [0270ca9]
- Updated dependencies [4a38be3]
- Updated dependencies [094255d]
- Updated dependencies [cdef481]
- Updated dependencies [7324969]
- Updated dependencies [0270ca9]
- Updated dependencies [094255d]
  - @graview/core@0.1.54
  - @graview/ship@0.1.54
  - @graview/guest@0.1.54
  - @graview/skills@0.1.54
  - @graview/tools@0.1.54

## 0.1.53

### Patch Changes

- Updated dependencies [a1acdc1]
- Updated dependencies [642145e]
- Updated dependencies [642145e]
- Updated dependencies [e30703c]
- Updated dependencies [e30703c]
- Updated dependencies [642145e]
- Updated dependencies [6afe99b]
  - @graview/core@0.1.53
  - @graview/guest@0.1.53
  - @graview/skills@0.1.53
  - @graview/ship@0.1.53
  - @graview/tools@0.1.53

## 0.1.52

### Patch Changes

- Updated dependencies [821be82]
- Updated dependencies [1a65f86]
  - @graview/core@0.1.52
  - @graview/ship@0.1.52
  - @graview/skills@0.1.52
  - @graview/guest@0.1.52
  - @graview/tools@0.1.52

## 0.1.51

### Patch Changes

- Updated dependencies [920641e]
- Updated dependencies [8fbe98f]
- Updated dependencies [0956b46]
- Updated dependencies [195aa49]
  - @graview/core@0.1.51
  - @graview/ship@0.1.51
  - @graview/guest@0.1.51
  - @graview/tools@0.1.51
  - @graview/skills@0.1.51

## 0.1.50

### Patch Changes

- Updated dependencies [1f7fd19]
- Updated dependencies [d871ec9]
- Updated dependencies [a2ae894]
- Updated dependencies [14a74ed]
- Updated dependencies [5edb2e7]
- Updated dependencies [cd50cab]
- Updated dependencies [46dc821]
  - @graview/core@0.1.50
  - @graview/ship@0.1.50
  - @graview/tools@0.1.50
  - @graview/guest@0.1.50
  - @graview/skills@0.1.50

## 0.1.49

### Patch Changes

- 4ca00a7: The app's own actor can now find what to suggest, and a host can run it on a schedule. `@graview/tools/tidy` holds three judges that read the store as the actor sees it — `duplicates` (two records of a kind with one name, or one email or code, merged into the one with more links), `links` (a record whose text names another record, linked through a relation the app already declares and only where its cardinality allows; a name two records share links neither), and `archive` (a record its kind says is finished — its lifecycle, its main choice field read as the map reads it, or a done flag — unchanged for 30 days) — each giving its calls with a basis a person reads and a confidence. `dream(store, { now, limit })` runs them once as "Graview, tidying" and suggests each, surest first: never what a person declined, never twice what already waits, never about a record left alone, changed in the last day, or of a kind or relation the app says is never tidied. It applies nothing on its own unless the host passes `applyAtLeast`, since a declaration says only where the actor may never act; a model in the Fast slot's shape may weigh each candidate, and the run stands on the judges' own word when it does not answer. It returns what it did by judge. `whileAway(store, { seq })` is the tray's line: "2 suggestions waiting · tidied 12 things while you were away". A host that judges elsewhere suggests through the new `suggest_changes` tool, listed only for a seat that says `automated: true` and refused to any other in a sentence, and `graview dream <entry> --data ./data` runs it against a folder or a SQLite file. The tidying skill says how.
  
  Compatibility: additive — a new entry, `@graview/tools/tidy`, a new `graview dream` command, and a new tool, `suggest_changes`, listed only for an automated seat; every other seat's tool names and input schemas are unchanged. Ops, stored formats and the wire are unchanged: a suggestion is the op `suggest` already writes.
- 1f80e4a: The app's own actor now leaves the judging to a System One model when the host lends one, and keeps code to finding, routing and making. `dream(store, { ai })` (or `{ model }`) puts forward far more than an exact match: two records of a kind that share a telling word, a key value or a near hit from the host's `near` ranker; a record whose text mentions another's name or one of its words; an empty choice field; an empty one-link relation. Each candidate is one request to the model, its records as named JSON as the actor may see them and every question about them together — a Score for whether two are the same thing with a Noul for the name and each key field, a Choice among the likeliest far records with "none of these" for each declared relation, a Noul for "finished or no longer relevant" with how long it has been unchanged and how its kind says it is finished, and, for the new `categorize` judge, a Choice over a field's options with "none fits". Code maps each answer to a confidence (a Score's expected level, a Choice's probability and its margin, a Noul's probability) and routes it by how much the change would undo (`BANDS`: merge 0.9 to act and 0.5 to ask, archive 0.85 and 0.55, a link or a filled choice 0.8 and 0.45; a split choice never acts): made unasked only where the host's `applyAtLeast` allows, suggested with a basis a person reads ("Jev: 0.93 that “Acme Corp” and “ACME Corporation” are the same vendor") and the model named in the lineage, or dropped. It asks six at a time within a run's budget of 60 requests and 200,000 input tokens, keeps each answer by a hash of what was asked (`memoryDreamCache`, or the host's own `DreamCache`) so an unchanged record is not asked again, and reports what it spent. Without a model, or where it failed or the budget ran out, the deterministic judges stand as the floor. `graview dream` takes `--model jev-latest` (with TYPESAFE_API_KEY), `--max-requests` and `--cache <file>`.
  
  Compatibility: additive — `@graview/tools/tidy` gains `categorize`, `missingLinks`, `BANDS`, `routeOf`, `memoryDreamCache`, `systemOneOf` and their types, a judge may say its `severity`, a run's report its `usage` and `budget`, and an outcome may be `dropped`; `graview dream` gains three flags. Ops, stored formats, the wire and every seat's tools are unchanged: a judgment is the suggestion or the lineage-carrying change `suggest` and `applyAll` already keep.
- Updated dependencies [1c1bfcd]
- Updated dependencies [81a6028]
- Updated dependencies [8993971]
- Updated dependencies [ec8c429]
- Updated dependencies [ee70d83]
- Updated dependencies [9dab8bb]
- Updated dependencies [4ca00a7]
- Updated dependencies [1f80e4a]
- Updated dependencies [908367d]
- Updated dependencies [5f1603f]
- Updated dependencies [1c1bfcd]
  - @graview/tools@0.1.49
  - @graview/core@0.1.49
  - @graview/ship@0.1.49
  - @graview/skills@0.1.49
  - @graview/guest@0.1.49

## 0.1.48

### Patch Changes

- Updated dependencies [29f5e0d]
- Updated dependencies [29f5e0d]
- Updated dependencies [04a9246]
- Updated dependencies [7c9b1ae]
- Updated dependencies [5b30150]
- Updated dependencies [7c9b1ae]
- Updated dependencies [7c9b1ae]
- Updated dependencies [29f5e0d]
  - @graview/core@0.1.48
  - @graview/skills@0.1.48
  - @graview/tools@0.1.48
  - @graview/ship@0.1.48
  - @graview/guest@0.1.48

## 0.1.47

### Patch Changes

- f772aff: `graview shots` pictures the whole of a place taller than the window, not the window's worth. Threat Watch's "By type" — fourteen threats in four groups, about 1,400 pixels on a desk — came out 900 pixels tall, cut off after the worms with Ransomware and Zero-days missing, because the page the preview serves is the app's embed: a box the window's height with the bar on top, the place scrolling inside it (`[data-embed-content]`) rather than the document, and Playwright's full-page picture measures only the document. The box is deliberate — the bar stays where it is, the scene fills the same box, and an embed on somebody else's page never takes over that page's scroll — so the fix is in `shots`: once the place says it has drawn, the window is grown by what the place's scroller still hides, measured again after the place has had the room (a few times at most, up to 16,000 pixels, Chromium's tallest picture), and then photographed. The scene face is pictured at the window as before. `ship`'s tests grow the window by what is hidden, measure again when the place drew more, leave a place that fits alone and stop at the tallest picture; `verify-preview`'s claim `aFullPagePictureOfALongPlaceShowsTheWholePlace` photographs By type at 1280 and reads the picture back: 1,408 pixels tall, its last row's ink at 1,311.
  
  Compatibility: a behavior change in `graview shots` only — a pages-face picture of a place taller than the window is taller than the window, where it was cut at the window's height. The API, the embed, the routed face, the wire, the stored formats and the derived tools are unchanged.
- Updated dependencies [6d84721]
- Updated dependencies [7478654]
- Updated dependencies [f85abad]
- Updated dependencies [ed05ba4]
- Updated dependencies [6f9bf30]
- Updated dependencies [6f9bf30]
- Updated dependencies [f85abad]
- Updated dependencies [6f9bf30]
- Updated dependencies [f772aff]
  - @graview/core@0.1.47
  - @graview/guest@0.1.47
  - @graview/skills@0.1.47
  - @graview/ship@0.1.47
  - @graview/tools@0.1.47

## 0.1.46

### Patch Changes

- Updated dependencies [15f234f]
- Updated dependencies [99d25eb]
  - @graview/core@0.1.46
  - @graview/guest@0.1.46
  - @graview/skills@0.1.46
  - @graview/ship@0.1.46
  - @graview/tools@0.1.46

## 0.1.45

### Patch Changes

- 7069188: A form for a visitor: one act of an app opened to people who never join the workspace — an RSVP, a sign-up — drawn alone, run as a visitor the host mints per answer, its answer landing as a record and nothing else of the app shown. Roadmap f-public-forms, filed by Graview Cloud: "The pieces are in place (people records, link roles, the files route); what is left is a form page per kind for a visitor with no account, a minted author per submission ('form:<token>'), abuse limits, and the plan gate." The framework's half is here; abuse limits, the plan gate and minting the token stay the host's.
  
  The declaration says the form: `forms.<name>` in a document, `forms` on `defineApp` — `act` (one that makes a record or acts on none), `title`, `intro`, `fields` (the arguments asked, in order; unsaid, every one a visitor could fill), `say` (what the visitor reads under "Received — thank you."), `submit` and `role` (`visitor`, unsaid). It is not a second permission system: a visitor is a principal holding that role, so the policy says what they may do and see as it says it for anybody — a grant lets the role run the act, and a sight that never names it keeps every record from it. `formVisitor(app, "rsvp", "form:<token>")` (`@graview/core/forms`) mints `{ kind: "human", id, name: "a visitor via the RSVP form", roles: ["visitor"] }`, so Activity names each answer for the form and never by its token (`nameOfAuthor` says "a visitor via a form" for a `form:` id that carries no name); `visitorForm(app, name)` resolves the act, the fields and the words; `formReceived` is what is said after. `graview check` holds a form to what a visitor can do: `form-unknown-act`, `form-act-on-a-record`, `form-without-sight` (no policy, or one that says nothing of who sees what, so the visitor would be served every record), `form-act-not-granted`, `form-field-unknown`, `form-omits-required` and `form-field-unfillable` (a required picker over records the visitor is not served, or a field their sight keeps from them) are errors; `form-visitor-sees` (a sight serves the visitor a kind — to everybody, or by name where no picker asks for it) and `form-visitor-may-more` (the role may run acts no form opens) are warnings.
  
  `@graview/embed/form`'s `mount(el, { app, form: "rsvp", principal: "form:<token>", remote })` draws the form alone — no bar, no lists, no record, no seat — over the store as the visitor is served it, runs the act as them, says it was received in the declaration's words with the keyboard on what it said, and tells `onSubmitted`; `principal` is the minted id or the visitor whole, and a form the declaration has not got is refused by its name. `@graview/pages/visitor-form`'s `VisitorFormPage` is the same for a React host. The derived form asks the arguments `only` names in that order. `graview preview` serves each form at `/forms/<name>`, a visitor minted per page and handed only what that visitor is served, and the page's head no longer preloads the preview seat's document there. The store, the act and the served seat needed nothing new: the visitor's seat is served nothing, its log withholds every record, and an id it guesses is refused as missing.
  
  `core`'s tests read the form from a document and give it back, resolve its fields and words, mint the visitor, run the act as them and find the record on the whole store and its author named for the form, refuse another act, serve the seat nothing before and after its answer (its answer and its log name no other record, and a guessed id is told the same as an absent one), and say every finding; `pages`' draw the RSVP alone, submit as the visitor and say it was received; `embed`'s mount it and answer it. `pnpm verify preview` opens `/forms/rsvp` over a seeded RSVP at 390 and 1440 in Chromium, WebKit and Firefox: the title and its four fields, no bar and no link, nothing sideways, the guest on the store as "a visitor via the RSVP form" with a visitor minted per page, the keyboard on "Received", and none of the records already there drawn on the page or in anything the server sent it. The `graview-visitor-forms` skill says the declaration, the grant and the mount, and `graview-permissions` points at it. A visitor's form alone is a new bundle budget, set at 373_310 / 143_118 (380_000 / 146_000), with none of the bar, the notices or the first look (the frame's store and host scheme are a module of their own, `frame-light.ts`). A hosted page carries 0.2 KB more up front (232 bytes, 87 gzipped: the document's `forms` shape and "a visitor via a form"), and the compiled page 0.1 KB (88 bytes, 45 gzipped), under a raise of each budget by that (`scripts/budget-raises/a-form-for-a-visitor-a-hosted-page*.json`); the pages face alone 93 bytes over its budget minified, none gzipped, under a raise (`a-form-for-a-visitor-pages-face.json`).
  
  Compatibility: additive for the declaration and the document format — `forms` is a new optional key, which a build before this refuses in a document as a key it does not know; the `form-*` check codes are new. Additive in the API: `@graview/embed/form` (`mount`, `FormEmbed`, `FormEmbedOptions`, `FormEmbedHandle`), `@graview/pages/visitor-form` (`VisitorFormPage`), `formVisitor`, `visitorForm`, `formReceived`, `visitorSeesKind`, `pickersIn`, `VISITOR_ROLE`, `VisitorForm` on `@graview/core/forms`, `VisitorFormDeclaration` and `GraviewApp.forms`, `themeBaseCss` on `@graview/primitives/pages`. The wire, the stored formats and the derived tools are unchanged: a visitor is a seat like any other, said in the seat headers a host already believes.
- Updated dependencies [a811afc]
- Updated dependencies [7069188]
- Updated dependencies [7814c9f]
- Updated dependencies [22e7c65]
- Updated dependencies [0ffa768]
- Updated dependencies [fccd1d4]
- Updated dependencies [d151e35]
- Updated dependencies [bbde29f]
  - @graview/guest@0.1.45
  - @graview/skills@0.1.45
  - @graview/core@0.1.45
  - @graview/ship@0.1.45
  - @graview/tools@0.1.45

## 0.1.44

### Patch Changes

- Updated dependencies [68b7837]
- Updated dependencies [f750ed3]
- Updated dependencies [10ea092]
- Updated dependencies [2f524d0]
  - @graview/core@0.1.44
  - @graview/ship@0.1.44
  - @graview/skills@0.1.44
  - @graview/guest@0.1.44
  - @graview/tools@0.1.44

## 0.1.43

### Patch Changes

- Updated dependencies [3c6b0fa]
  - @graview/core@0.1.43
  - @graview/ship@0.1.43
  - @graview/skills@0.1.43
  - @graview/guest@0.1.43
  - @graview/tools@0.1.43

## 0.1.42

### Patch Changes

- Updated dependencies [a5bbda0]
- Updated dependencies [caf67fd]
- Updated dependencies [4fe0969]
- Updated dependencies [5a68fac]
- Updated dependencies [3aff737]
- Updated dependencies [f6b5bb7]
- Updated dependencies [93fccf0]
- Updated dependencies [6809e5a]
  - @graview/core@0.1.42
  - @graview/guest@0.1.42
  - @graview/skills@0.1.42
  - @graview/ship@0.1.42
  - @graview/tools@0.1.42

## 0.1.41

### Patch Changes

- @graview/core@0.1.41
  - @graview/guest@0.1.41
  - @graview/ship@0.1.41
  - @graview/skills@0.1.41
  - @graview/tools@0.1.41

## 0.1.40

### Patch Changes

- b98303b: A face names what its first draw opens, and a hosted page on a phone draws Pages with no chunk asked for after the face's own (FR-194). Graview Cloud names in its page's head every chunk its shell's startup doors open, but a face opens doors of its own as it draws — on the pages the home's lenses, a list's arranging, the bar's Activity and a form's date box; on the scene the relations' ribbons, the city's ground, the districts' states and the way back — each found only once the face had run, a round trip after it on a phone. And what is fetched before it is wanted went out while the place was still drawing: the acts' pane, readied by the keyboard the page put on a title and drawn on every routed page for a selection it draws nothing for there, a date's editor, the other face at a desk. `pnpm verify first-load` counted 41 to 45 scripts asked for after the face on the preview's home and list before the place said `data-graview-drawn`.
  
  They stay doors — a page that never draws a lens never runs one — and `@graview/embed/first-draw`, a new entry for a host's build, names them: `firstDrawChunks(metafile, face)` reads esbuild's metafile and returns the chunks a face's first draw asks for, each door's chunk and every chunk it imports outright, and `FIRST_DRAW_DOORS` is the list it reads, each door `{ package, module }`. `graview preview`'s page asks for them from its head once the face's own chunks have arrived (named beside the face, they took a phone's bandwidth from it and the face drew 0.65 s later). What is fetched early now waits until the place has first drawn and settled (`afterFirstDraw`, `firstDrawn`, `placeWatched` and `placeDrawn` on `@graview/react` and its `/provider`, said by the embed's drawn signal; at once where nothing watches a place), the keyboard put on the page as it draws readies no menu, and the routed face no longer draws the acts' pane for a selection.
  
  Measured by `pnpm verify first-load`, three cold runs on a phone (four times slower CPU, slow 4G), before and after: the roadmap draws and settles in 4.50 s, from 4.96 s, and is interactive in 4.85 s, from 5.30 s; the tasks settle in 4.63 s, from 5.12 s; the first useful paint is unchanged (3.55 s and 3.49 s). Before the home has drawn the roadmap asks for 75 requests and 478 KB, from 78 and 495 KB, and nothing after the face, on both profiles and both apps (`…DrawsPagesWithNoChunkAskedForAfterTheFace`, a new claim of the harness, which also says the time to `data-graview-drawn`). A hosted page carries 0.3 KB more up front for it (307 bytes, 132 gzipped; the compiled page 307 and 143), under a raise of each budget by that, and the scene face 413 bytes more before it draws. `capabilities().shipped` gains FR-194.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` gains FR-194. New: the `@graview/embed/first-draw` entry (`firstDrawChunks`, `FIRST_DRAW_DOORS`, and the types `FirstDrawFace`, `FirstDrawDoor`, `FirstDrawMetafile`), and `afterFirstDraw`, `firstDrawn`, `placeWatched`, `placeDrawn` on `@graview/react` and `@graview/react/provider`. The acts' pane, a date's editor and the other face are fetched once an embed's place has first drawn rather than at the first idle moment. What Graview Cloud does: at build, `firstDrawChunks(metafile, face)` for the face the shell opens on (`"pages"` on a phone, `"graview"` at a desk), less the chunks the head already names, and asks for them once the face's own `modulepreload` links have loaded, as `graview preview`'s head does.
- 674748e: `graview shots` and `graview preview` picture an app declared in code, as they picture a document (W-245, the thirteenth walk, a camera-trap survey). Both said "a declaration document (a .json file) is required", so the survey, declared in code, could picture its contact sheet — a view proposed and not kept — only over a document written for the purpose, and a document written from the app (`toDocument`) leaves out every act, rule and label that is code. Now both take the app module `graview check` takes (`./dist/domain/app.js`, or any module whose default export or `app` is the app): the store runs the app as Node loaded it, and the page is handed its module bundled for a browser — with the project's esbuild, which a project built with vite has; without one, the command says how to add it — at `/graview/app.js`, in place of the document. The page sits as a person holding every role the app's policy declares, unless `--as` or `--roles` say who; a lens hidden from the place menu is not written back into code, so a code app's lenses are not removed from there. `servePreview` takes `code: { app, bundle }` in place of `document`, and `bundleAppForPage(entry)` makes the bundle. The `graview-host-page` skill says so, and `pnpm verify preview` photographs a code app's draft view by its title.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged. `/graview/document` on a preview of an app in code answers `{ module: "/graview/app.js", principal, state, views, draftView? }`, and a document's preview answers as it did. New: `code` on `servePreview`'s options (`document` is now optional, one of the two); `bundleAppForPage`, `findBundler`, `NO_BUNDLER` and `PREVIEW_APP_PATH` on `@graview/ship`. What Graview Cloud does: nothing — its apps are documents.
- Updated dependencies [b5c1332]
- Updated dependencies [b98303b]
- Updated dependencies [bdb45b6]
- Updated dependencies [749a684]
- Updated dependencies [686b2e4]
- Updated dependencies [9a8b622]
- Updated dependencies [4088496]
- Updated dependencies [a9502b7]
- Updated dependencies [39106b6]
- Updated dependencies [2ff7c28]
- Updated dependencies [04fe262]
- Updated dependencies [56b88e1]
- Updated dependencies [4aa429f]
- Updated dependencies [674748e]
- Updated dependencies [380c236]
- Updated dependencies [752da2b]
- Updated dependencies [ac694b7]
- Updated dependencies [6fc222b]
- Updated dependencies [68ebfd2]
- Updated dependencies [6959652]
  - @graview/core@0.1.40
  - @graview/guest@0.1.40
  - @graview/ship@0.1.40
  - @graview/skills@0.1.40
  - @graview/tools@0.1.40

## 0.1.39

### Patch Changes

- 1d365af: A page opens on a view proposed and not kept, so a proposal can be seen before it is kept (FR-187). `propose_view` tries a view headless and answers in words; an agent that wanted to see it at 390 px in dark had to keep it first, because the hosted page drew only the app's views. Now `mount` takes `draftView` (`EmbedDraftView`: a worker view's `manifest` and its `source`, or `worker`, with what else a `WorkerViewDefinition` takes) and draws it for the seat at the keyboard where its manifest attaches — the home, a kind's list at the place its title names, each record's page — under one line, "Draft — <title> · Not kept", in a group named "Draft: <title>" (`[data-graview-draft-view]`), as the seat's drawn panel is marked on `/~draft`. A kept view of the same name is the one it stands in for: whatever the host's `views` registers under that name is left out, so it is drawn nowhere beside the draft. Nothing of it is kept: it goes by no name the place menu or `keptViews` could keep it under, the store is not written, and the next page, handed no draft, has none. A draft that is stopped says why in its place instead of standing the kind's own face there, and playback draws it as proposed. With FR-188's `data-graview-drawn`, a host pictures it once it has drawn. `registerWorkerView` takes `draft: true` on the definition for a host that registers one itself. `graview preview` and `graview shots` take one as `--view <view.js> --manifest <manifest.json>`, handed to the page with the document (`servePreview`'s `draftView`). The worker's host is fetched before the embed draws, and only when a draft is handed: a hosted page carries 0.7 KB more up front for it (the compiled page too), and their budgets are raised by that; the pages face, the embed, the studio handed in and the guest host registering a view by what they measured, and every face, counted with every chunk, by the worker's host and the open kit it can now fetch. `capabilities().shipped` gains FR-187.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` lists FR-187. New: `draftView` on `mount` and `<Embed>`, `EmbedDraftView` on `@graview/embed`, `WorkerViewDefinition.draft` on `@graview/guest/host/views`, `PreviewOptions.draftView` on `@graview/ship`; `/graview/document` from `graview preview` carries `draftView` when one was given. `@graview/embed` depends on `@graview/guest`. What Graview Cloud does: serve a proposed view once — a one-time draft id on the picture's address, say, that the shell trades for the manifest and source — and pass it to `mount` as `draftView`, then picture the address where it attaches once `[data-graview-drawn]` is on the root.
- Updated dependencies [77a235a]
- Updated dependencies [e577880]
- Updated dependencies [79a3dfd]
- Updated dependencies [f3af490]
- Updated dependencies [1d365af]
- Updated dependencies [6bff55b]
- Updated dependencies [99ed9e7]
- Updated dependencies [c9c13d2]
- Updated dependencies [817aaba]
- Updated dependencies [a455281]
- Updated dependencies [3bfdf76]
- Updated dependencies [38ea99a]
- Updated dependencies [328235d]
  - @graview/core@0.1.39
  - @graview/guest@0.1.39
  - @graview/ship@0.1.39
  - @graview/skills@0.1.39
  - @graview/tools@0.1.39

## 0.1.38

### Patch Changes

- 91f5168: A view is hidden, shown, deleted and restored from the place menu. Views pile up as chats draw them, and the person annoyed by the clutter is standing at the places drop-down: now the place you are on in the bar, and each place in its drop-down, open the Pages menu — a right-click, Shift+F10 or the menu key, a finger resting on it — with Hide and Delete for a view. Hide takes it off the places, the scene's places and the home's gallery for everyone, still at its address; the drop-down's foot lists it under Hidden with Show. Delete takes it out of every face and lists it under Recently deleted with Restore, and the day it is gone for good, thirty days on; deleting the place you are on takes you to its kind's own place, else home, on Pages and the scene alike. A script view a chat drew is the host's: `mount`'s new `keptViews` (and the whole-page `Shell`'s, and `GraviewProvider`'s) (`KeptViews` from `@graview/core`: `current()`, `onChange`, `hide`, `show`, `remove`, `restore`, and `lens`) is where the page asks, and `current().may` says what this viewer may — the views a chat drew for an owner or an editor, the declaration's lenses for the owner. A declared lens is hidden with `set-lens-hidden` and deleted with `remove-lens`, handed to `lens` as a change to the declaration the host writes with its rollback. `registerWorkerView` registers a view under its manifest's `name` and `registerDeclaredLenses` marks a lens `declared`, which the menu reads; a view the app's own code registers is offered neither. A served store answers `/graview/views` (`createStoreHandler`'s `views` and `mayTidyViews`, `remoteViews` from `@graview/ship/browser` for the page), `graview serve` keeps what was tidied in `views.json` beside the store, `graview preview` writes a declared lens's change into the document it holds, and `devViews()` from `@graview/ship/dev` is the dev server's door. `memoryViews` and `placeTidying` (whether this viewer may tidy a place, and how) are on `@graview/core`, and `useTidiedViews` — the registry as the host's tidying leaves it — on `@graview/react`. A page carries only what hears the gesture and says the drop-down's foot has something to list: which place, whether a finger rested, what a press on the menu's rows does, the toast, the foot and the tidying are fetched on first use, and the registry's tidying only once the host lists something hidden or deleted. A hosted page carries 1.7 KB more up front for it (the compiled page too); their budgets are raised by that, and the pages face, the embed, every face and the guest host by what they measured.
  
  Compatibility: ops, stored records, the declaration and derived tools are unchanged. The wire: a new route, `/graview/views` (GET what is hidden and recently deleted and what the asking seat may do; POST `{ hide | show | remove | restore: name }` or `{ lens: set-lens-hidden | remove-lens }`), and `createStoreHandler` takes `views` and `mayTidyViews`; every other route answers as before. New: `KeptViews`, `KeptViewsState`, `KeptViewsMay`, `RemovedView`, `LensTidyEdit`, `memoryViews`, `placeTidying`, `NO_KEPT_VIEWS`, `REMOVED_VIEW_DAYS` and `removedLensName` on `@graview/core`; `ViewMeta`, `ViewRegistration` and `Place` take `name` and `declared`; `keptViews` on the embed, the pages embed, `Shell` and `GraviewProvider`, `GraviewContextValue.keptViews`, `KeptViewsProvider`, `useTidiedViews` and `PLACE_MENU_EVENT` on `@graview/react`; `ViewTidyingSections`, `useViewTidyingSection`, `TidyGroups`, `useTidied`, `placeAfter`, `useKeptViewsState`, `placeGesture`, `openPlaceMenu`, `placeAim` and `PLACE_MENU_EVENT` on `@graview/primitives`; `answerViews`, `keepsTheApp`, `remoteViews`, `fileViews` and `VIEWS_PATH` on `@graview/ship`, `devViews` on `@graview/ship/dev`. What Graview Cloud does: keep each app's hidden view names and its deleted views (with the definition and its versions, thirty days, then gone), answer `KeptViews` for the viewer with `may` from their share (owner and editor: views; owner: lenses), write a lens's edit as a change with its usual undo, keep registering a deleted view's definition while it is kept so Restore brings it back in place, and pass the object as `keptViews` to `mount`.
- 5bd37dc: The first load asks for nothing it does not draw again. The place menu's tidying had put a round trip and six requests in front of the first paint: the preview's page asked `/graview/views` only after the document came, and waited for the answer before it drew; the frame fetched what tidies the registry though nothing was hidden; and the routed face's first chunks carried what a press on Hide or Delete does, the drop-down's foot and the gesture's reading, while the bar's panes carried the hover chips' switch. Now `graview preview` hands the views with the document, as it hands the store's state, and `remoteViews` starts from them (`state`) without asking; `useTidiedViews` fetches `tidyViews` the first time the host lists something hidden or deleted; the menu's rows decide what they offer as the menu opens and fetch what a press does while the pointer rests on them; the foot is fetched when the drop-down opens with something to list, the gesture's reading with the bar's panes; and the person's menu fetches the hover chips' switch only where the host offers chips. On a slow phone the roadmap is useful in 3.5 s where it took 4.1 and interactive in 5.3 s where it took 5.9, on 75 requests where it took 80, as main measured it before the batch; the tasks are useful in 3.4 s where they took 4.1.
  
  `tidyViews` is no longer on `@graview/react`'s main entry, which put it in every chunk that imports that entry: a host hands `keptViews` and `useTidiedViews` does the rest. The rule for whether a viewer may tidy a place is `placeTidying` on `@graview/core` (it was `tidyingOf` on `@graview/primitives`, a name core's suggestions already use), and `PLACE_MENU_EVENT` is on `@graview/react/provider` beside the menu it opens, still re-exported by `@graview/primitives`; `useKeptViews` is gone from `@graview/primitives`. The routed face alone loads 5.4 KB (2.0 KB gzipped) less before it draws; up front, a hosted page carries 0.3 KB more for the frame following the host's views itself, and the place menu's raises are measured again.
  
  Compatibility: the preview's `/graview/document` carries `views`, the answer `/graview/views` gives its seat; `remoteViews` takes an optional `state`. Ops, stored records, the declaration and derived tools are unchanged.
- Updated dependencies [28a63eb]
- Updated dependencies [91f5168]
- Updated dependencies [5bd37dc]
- Updated dependencies [b321ddf]
- Updated dependencies [9c45f5d]
  - @graview/core@0.1.38
  - @graview/skills@0.1.38
  - @graview/guest@0.1.38
  - @graview/ship@0.1.38
  - @graview/tools@0.1.38

## 0.1.37

### Patch Changes

- Updated dependencies [a130326]
- Updated dependencies [7fa2dbc]
- Updated dependencies [cf691f4]
- Updated dependencies [d689fbc]
- Updated dependencies [9121a9c]
- Updated dependencies [862ab8c]
- Updated dependencies [f860e41]
- Updated dependencies [49d0ed8]
- Updated dependencies [7d6f521]
- Updated dependencies [f97a149]
- Updated dependencies [d689fbc]
- Updated dependencies [34fa7b9]
- Updated dependencies [0d440e2]
- Updated dependencies [e56c351]
  - @graview/core@0.1.37
  - @graview/guest@0.1.37
  - @graview/ship@0.1.37
  - @graview/skills@0.1.37
  - @graview/tools@0.1.37

## 0.1.36

### Patch Changes

- Updated dependencies [9f3e1d1]
- Updated dependencies [8536e92]
- Updated dependencies [8536e92]
  - @graview/core@0.1.36
  - @graview/ship@0.1.36
  - @graview/guest@0.1.36
  - @graview/skills@0.1.36
  - @graview/tools@0.1.36

## 0.1.35

### Patch Changes

- Updated dependencies [d33bc19]
- Updated dependencies [ac91d40]
- Updated dependencies [f2666ed]
  - @graview/core@0.1.35
  - @graview/skills@0.1.35
  - @graview/guest@0.1.35
  - @graview/ship@0.1.35
  - @graview/tools@0.1.35

## 0.1.34

### Patch Changes

- Updated dependencies [5fc86f5]
- Updated dependencies [f48b7d1]
- Updated dependencies [8f09e52]
- Updated dependencies [2324ad3]
- Updated dependencies [b320b36]
- Updated dependencies [9c79c96]
- Updated dependencies [55ab33c]
- Updated dependencies [9c79c96]
  - @graview/tools@0.1.34
  - @graview/core@0.1.34
  - @graview/skills@0.1.34
  - @graview/guest@0.1.34
  - @graview/ship@0.1.34

## 0.1.33

### Patch Changes

- Updated dependencies [01fc2ce]
- Updated dependencies [a583b18]
  - @graview/core@0.1.33
  - @graview/ship@0.1.33
  - @graview/skills@0.1.33
  - @graview/guest@0.1.33
  - @graview/tools@0.1.33

## 0.1.32

### Patch Changes

- Updated dependencies [7d1c3e1]
  - @graview/core@0.1.32
  - @graview/guest@0.1.32
  - @graview/ship@0.1.32
  - @graview/tools@0.1.32
  - @graview/skills@0.1.32

## 0.1.31

### Patch Changes

- 6009469: An app says which calendar it keeps in step with in its own declaration, rather than in code. A document's `connections.<name>` names the system (`google-calendar`), the calendar (or the environment variable holding its id), the kind its events are and which field holds each part of one, a filter (the whole calendar, one of Google's colors by name, or a title tag such as `#graview`, kept in the title or not), the direction (`read`, where the calendar owns the kind and an act here that would change one is refused with a sentence saying so, or `both`) and the conflict policy. `graview check` says each wrong shape at its place: a kind or field the app lacks, a field of the wrong type, a color Google has no name for, a tag that is not one word, and an app with no act to land an inbound change through. A `date` field is an all-day event's day, its end inclusive here; a `datetime` field a timed event's instant. Filters apply as events arrive, since Google refuses a sync token beside a search: an event that leaves the filter is gone here, and one made here carries the color or tag that keeps it in, and a private property naming the app. `graview serve` and `graview preview` run the connections beside the store, with credentials from the environment (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, or the prefix and file `auth` names), each pass credited to `google-calendar` in Activity and the cursor kept in `connections.json` beside the data; `--no-sync` or a declared `paused` leaves them off. A host runs them with `runConnections` from `@graview/ship` or `@graview/ship/runtime`, handing its own `token({ connection, refresh })` and a place to keep their state. The studio carries an app's connections through an edit, the calendar following a renamed kind.
  
  A page that draws an app reads `connections` loosely and carries none of this, so a hosted page is unchanged; the studio's checker judges them, which adds 5.6 KB (2.1 KB gzipped) to every face and to the embed with the studio handed in, and those raises are filed in `scripts/budget-raises/`.
  
  Compatibility: the declaration and check finding codes: a document may carry `connections` (until now an unknown key), and `graview check` adds `connection-kind`, `connection-field`, `connection-field-type`, `connection-when`, `connection-filter`, `connection-color`, `connection-tag`, `connection-creates`, `connection-edit` and the warning `connection-remove`; a document without `connections` compiles and checks as before. New: `GraviewApp.connections`, `connections` in `document.schema.json`, and on `@graview/core/sync` `connection`, `connectionMapping`, `creatingAct`, `inConnectionFilter`, `isDayField`, `GOOGLE_COLORS`, `CONNECTION_TAG`, `MADE_BY_GRAVIEW`, `Connection`, `ConnectionDeclaration` and `ConnectionRun`, with `GoogleCalendarOptions.keep` and `.madeHere`; on `@graview/ship` and `/runtime` `runConnections`, `sayReport`, `GOOGLE_TOKEN_URL` and their types, and on `@graview/ship` `fileConnectionState`, `readEnvFile` and `connectionsFileOf`; `PreviewOptions.connections` and `Preview.connections`; `graview serve` and `graview preview` take `--no-sync`.
- f7269b7: The first load and a page switch wait on less, and are timed (Roadmap f-perf-first-load, from "too slow to load initially and between pages"). `pnpm verify first-load` serves Graview Cloud's shell as `graview preview` builds it over a roadmap the Graview Roadmap's size and a small team's tasks, at a desk and on a slow phone, and CI holds its medians to a budget; docs/first-load.md has the numbers before and after. On the phone the roadmap is interactive in 5.2 s where it took 7.6, the tasks in 3.4 s where they took 5.1; at a desk the scene draws 37 ms after a press where it took 343.
  
  A press for the scene fetches it first and keeps the page drawn meanwhile, for at most 150 ms, rather than suspending into a placeholder that React then holds for 300 ms; at a desk the other face is fetched once the page is idle, and the bar's switch fetches a face as a hand or the keyboard reaches for it (`BarFace.reach`). A picture on the home is drawn as it comes within half a screen of the window, so a phone no longer fetches and lays out every lens before it answers a press. `openRemote` takes the store's first `state` when the host already sent it, and opens on it without asking; `graview preview` hands it with the document, and its page opens without waiting for the socket's welcome. `graview serve` and `graview preview` send their answers gzipped to a browser that takes them, and the preview's page names the chunks it needs in its head and asks for every chunk a door needs as the door is opened, rather than a level at a time.
  
  It adds 1.0 KB more up front to a hosted page (1,042 bytes, 405 gzipped), and its raises are filed in `scripts/budget-raises/`.
  
  Compatibility: the wire: a served answer is gzipped when the request accepts gzip (`content-encoding: gzip`, `vary: Accept-Encoding`), and the preview's `/graview/document` carries `state`, the answer `/graview/state` gives its seat; `openRemote` takes an optional `state`, and `RemoteState` is new on `@graview/ship`, `/browser` and `/runtime`. `BarFace` takes an optional `reach`.
- Updated dependencies [6009469]
- Updated dependencies [4784ba8]
- Updated dependencies [938721b]
- Updated dependencies [ff88015]
- Updated dependencies [6c92669]
- Updated dependencies [f7269b7]
- Updated dependencies [294f181]
- Updated dependencies [9a5e067]
- Updated dependencies [a2f741b]
  - @graview/core@0.1.31
  - @graview/ship@0.1.31
  - @graview/tools@0.1.31
  - @graview/skills@0.1.31
  - @graview/guest@0.1.31

## 0.1.30

### Patch Changes

- 412abf0: The graview command line is one line from PATH in a framework checkout. On a machine with the checkout and no published install there was no `graview` command, and every use was `node <checkout>/packages/graview/dist/cli.js`. The checkout's `pnpm graview:link` is `pnpm link --global` for `packages/graview` (after `pnpm setup` once, where pnpm has no global bin folder), written in the README's commands and AGENTS.md's; and `graview doctor`, run from a checkout with no `graview` on PATH, says so with that line and the full path to use until then — even in a folder with no package.json, which is where a document-only app lives.
  
  Compatibility: no surface changes. `graview doctor` may print one more note; its exit code is unchanged.
- Updated dependencies [6cbecc0]
- Updated dependencies [6862f3a]
- Updated dependencies [ed2a75d]
- Updated dependencies [6862f3a]
- Updated dependencies [4feaed1]
- Updated dependencies [6862f3a]
- Updated dependencies [e46f304]
- Updated dependencies [648fc05]
- Updated dependencies [6862f3a]
- Updated dependencies [37f2b3b]
- Updated dependencies [5b8ac1f]
- Updated dependencies [6862f3a]
- Updated dependencies [412abf0]
- Updated dependencies [e46f304]
- Updated dependencies [e46f304]
- Updated dependencies [37745ff]
- Updated dependencies [84ad32f]
- Updated dependencies [412abf0]
- Updated dependencies [412abf0]
- Updated dependencies [93770ac]
- Updated dependencies [6cbecc0]
- Updated dependencies [e46f304]
- Updated dependencies [6862f3a]
- Updated dependencies [5b8ac1f]
- Updated dependencies [6862f3a]
- Updated dependencies [6862f3a]
- Updated dependencies [f7c1a9e]
- Updated dependencies [1a1f996]
- Updated dependencies [6770f65]
- Updated dependencies [cf85240]
- Updated dependencies [56dbbe3]
- Updated dependencies [412abf0]
- Updated dependencies [91716ae]
- Updated dependencies [c70440c]
- Updated dependencies [c3564eb]
- Updated dependencies [412abf0]
- Updated dependencies [8ca608c]
- Updated dependencies [eb3bdb7]
- Updated dependencies [c3e789b]
  - @graview/core@0.1.30
  - @graview/skills@0.1.30
  - @graview/tools@0.1.30
  - @graview/ship@0.1.30
  - @graview/guest@0.1.30

## 0.1.29

### Patch Changes

- Updated dependencies [523149b]
- Updated dependencies [7966f5d]
- Updated dependencies [fcf84de]
- Updated dependencies [a43f829]
- Updated dependencies [55ec52b]
- Updated dependencies [dbe0a28]
- Updated dependencies [3f607a8]
- Updated dependencies [42dbfb7]
- Updated dependencies [a5c260f]
- Updated dependencies [3accacb]
- Updated dependencies [3cd624d]
- Updated dependencies [897c7bb]
- Updated dependencies [774d39c]
- Updated dependencies [933761a]
- Updated dependencies [2d3f806]
- Updated dependencies [dedefed]
- Updated dependencies
- Updated dependencies [8e09c51]
- Updated dependencies [307f2d4]
- Updated dependencies [11deba2]
- Updated dependencies [15c033b]
- Updated dependencies [3b06199]
- Updated dependencies [861b0b4]
- Updated dependencies [ed76a10]
- Updated dependencies [df64e2b]
- Updated dependencies [7bd102c]
- Updated dependencies [1076b0c]
- Updated dependencies [c893321]
- Updated dependencies [ee15ae3]
- Updated dependencies [ebabbd1]
- Updated dependencies [488aba6]
- Updated dependencies [4dbb23e]
- Updated dependencies [d8dc4c6]
- Updated dependencies [a047696]
- Updated dependencies [b61f093]
- Updated dependencies [0b722e4]
- Updated dependencies [05bac56]
- Updated dependencies [b61f093]
- Updated dependencies [3c16f27]
- Updated dependencies [4dbb23e]
- Updated dependencies [93a7636]
- Updated dependencies [73a9750]
- Updated dependencies [48b777a]
- Updated dependencies [4c545b7]
- Updated dependencies [0d585ba]
- Updated dependencies [5197748]
- Updated dependencies [952e526]
- Updated dependencies [4b12e16]
- Updated dependencies [8da8189]
- Updated dependencies [2ca4722]
- Updated dependencies [2450f9e]
- Updated dependencies [ac824fa]
- Updated dependencies [7da616c]
  - @graview/core@0.1.29
  - @graview/ship@0.1.29
  - @graview/tools@0.1.29
  - @graview/skills@0.1.29
  - @graview/guest@0.1.29

## 0.1.28

### Patch Changes

- Updated dependencies [085670c]
- Updated dependencies [10bac84]
  - @graview/core@0.1.28
  - @graview/skills@0.1.28
  - @graview/guest@0.1.28
  - @graview/ship@0.1.28
  - @graview/tools@0.1.28

## 0.1.27

### Patch Changes

- Updated dependencies [e404dd1]
- Updated dependencies [b228859]
- Updated dependencies [649dc1f]
- Updated dependencies [649dc1f]
- Updated dependencies [649dc1f]
- Updated dependencies [41c0ebc]
- Updated dependencies [b228859]
- Updated dependencies [af180f4]
- Updated dependencies [649dc1f]
- Updated dependencies [4ade99c]
- Updated dependencies [32d0c0d]
- Updated dependencies [32d0c0d]
- Updated dependencies [7fd403d]
- Updated dependencies [b228859]
- Updated dependencies [af180f4]
- Updated dependencies [b228859]
  - @graview/core@0.1.27
  - @graview/tools@0.1.27
  - @graview/skills@0.1.27
  - @graview/guest@0.1.27
  - @graview/ship@0.1.27

## 0.1.26

### Patch Changes

- Updated dependencies [cf22161]
- Updated dependencies [8b7862d]
- Updated dependencies [26dbe52]
- Updated dependencies [26dbe52]
- Updated dependencies [26dbe52]
- Updated dependencies [8b7862d]
  - @graview/tools@0.1.26
  - @graview/core@0.1.26
  - @graview/ship@0.1.26
  - @graview/guest@0.1.26
  - @graview/skills@0.1.26

## 0.1.25

### Patch Changes

- Updated dependencies [d0eb455]
- Updated dependencies [21365f6]
- Updated dependencies [21365f6]
  - @graview/core@0.1.25
  - @graview/tools@0.1.25
  - @graview/guest@0.1.25
  - @graview/ship@0.1.25
  - @graview/skills@0.1.25

## 0.1.24

### Patch Changes

- Updated dependencies [6dbad14]
- Updated dependencies [e23f631]
- Updated dependencies [9fe145e]
- Updated dependencies [56f203f]
- Updated dependencies [cfe3b7a]
- Updated dependencies [e23f631]
- Updated dependencies [9fe145e]
- Updated dependencies [108721d]
- Updated dependencies [e23f631]
- Updated dependencies [079ccec]
- Updated dependencies [129f2fa]
- Updated dependencies [5b7e4c8]
- Updated dependencies [b68d1cc]
- Updated dependencies [32c54f1]
- Updated dependencies [791fb0c]
- Updated dependencies [56f203f]
- Updated dependencies [e23f631]
- Updated dependencies [8e1f679]
- Updated dependencies [6b60219]
- Updated dependencies [fe08229]
  - @graview/core@0.1.24
  - @graview/tools@0.1.24
  - @graview/skills@0.1.24
  - @graview/ship@0.1.24
  - @graview/guest@0.1.24

## 0.1.23

### Patch Changes

- Updated dependencies [8f7e998]
  - @graview/tools@0.1.23
  - @graview/core@0.1.23
  - @graview/skills@0.1.23
  - @graview/guest@0.1.23
  - @graview/ship@0.1.23

## 0.1.22

### Patch Changes

- f25b52c: A document and a snapshot can be looked at with no product. `graview serve` was the store and drew nothing, so a stranger holding a JSON document and a seed had to build a product to see them — n-dx built one only to look at its projection, and proved every change with Playwright screenshots it scripted by hand. `graview preview <document.json> --seed <snapshot.json>` serves the same store and, beside it, Graview's own faces over it: the scene and Pages, with the bar and the address bar, so a place can be linked and reloaded. Nothing is built or installed at run time: the page is bundled once at the framework's build, as Graview Cloud's shell is, into the `graview` package's `dist/preview/` (71 files, 1.2 MB unpacked, about 430 KB of the tarball), so it rides with the tool a person runs and never with a product's dependencies. The store is in memory unless `--data` or `--sqlite` say where to keep it, and the page sits as a person holding every role the document declares unless `--as` or `--roles` say who. `graview shots <document.json> [--seed] [--places home,overview,people] [--out shots] [--scheme light|dark|both] [--width 1280,390] [--faces pages,scene]` photographs places headless to `<place>-<scheme>-<width>.png`: each place by its address word or its title, or a path such as `/people/p1`, every place when none is named; a place the app has not got is refused with the ones it has. Playwright is a peer the person installs, found beside the project first; without it the command says how to install it and the browser. `servePreview` and `previewPrincipal` are exported from `@graview/ship`, and `serveStore` takes an optional `answer(request)` that is asked before the store for every request but the live wire. `pnpm verify preview` runs the built command on Graview Cloud's org document and asks a browser for both faces, a change on the served store reaching the open page, and the shots. The ship and new-app skills say when to use them.
  
  Compatibility: ops, stored formats, wire messages and routes, the document format, the compiled format, check finding codes and tool schemas are unchanged. Added: `serveStore({ answer })`, optional; a host that passes none serves exactly as before. The hosted page loads nothing more: no module it imports changed.
- f25b52c: `graview doctor` says whether a product is on one Graview release. One release is named five times in a product — the `@graview/*` pins, `graview` beside them, the lockfile, what is installed, and each document's `formatVersion` — and React's pair makes a sixth: n-dx's face met `react` 19.2.8 beside `react-dom` 19.3.0 as a blank page, since React 19.3 refuses a mismatched pair at startup. `graview doctor [<dir>] [--document <file>] [--json]` reads the product's package.json, the nearest lockfile (pnpm, npm, yarn or bun), its node_modules and every `.json` document in it that says it is a Graview declaration, and says each problem as a sentence with its fix: two releases among the pins ("pin them all to 0.1.20"), a pin the install or the lockfile does not follow, a lockfile holding a second copy, a document of a format the installed core does not read, and the React pair to pin. A pin that is a range, a package named by a path (a checkout, a workspace or a tarball), a document of an older format and a `graview` run at another release than the one pinned are said as notes. It exits 1 on any problem. `diagnose` is exported from `@graview/core/cli` for a host that wants the findings as data. The getting-started page and the `graview` README say the npx trap: inside a pnpm workspace that already holds a release in its hidden hoist, `npx -y graview@<version>` skips the install and finds no bin (`sh: graview: command not found`) — run the project's own `node_modules/.bin/graview`.
  
  Compatibility: ops, stored formats, wire messages, the document format, the compiled format, check finding codes and tool schemas are unchanged. Added: a `doctor` command and `diagnose`, `doctor` and `DOCTOR_USAGE` on `@graview/core/cli`.
- Updated dependencies [9df7ef3]
- Updated dependencies [f25b52c]
- Updated dependencies [0f051ef]
- Updated dependencies [f25b52c]
- Updated dependencies [9154faf]
- Updated dependencies [9154faf]
- Updated dependencies [9154faf]
- Updated dependencies [0e1bafe]
- Updated dependencies [3399521]
- Updated dependencies [9154faf]
- Updated dependencies [f25b52c]
- Updated dependencies [9df7ef3]
- Updated dependencies [0e1bafe]
- Updated dependencies [6384676]
- Updated dependencies [e12c94b]
- Updated dependencies [0f051ef]
  - @graview/core@0.1.22
  - @graview/tools@0.1.22
  - @graview/ship@0.1.22
  - @graview/skills@0.1.22
  - @graview/guest@0.1.22

## 0.1.21

### Patch Changes

- Updated dependencies [5f2f3aa]
- Updated dependencies [615f368]
- Updated dependencies [eaffce3]
- Updated dependencies [25019d4]
- Updated dependencies [f062004]
- Updated dependencies [6bf435a]
  - @graview/core@0.1.21
  - @graview/skills@0.1.21
  - @graview/tools@0.1.21
  - @graview/ship@0.1.21
  - @graview/guest@0.1.21

## 0.1.20

### Patch Changes

- Updated dependencies [22c88be]
- Updated dependencies [ea77694]
- Updated dependencies [95a7248]
- Updated dependencies [95a7248]
- Updated dependencies [247506b]
- Updated dependencies [95a7248]
  - @graview/core@0.1.20
  - @graview/skills@0.1.20
  - @graview/tools@0.1.20
  - @graview/guest@0.1.20
  - @graview/ship@0.1.20

## 0.1.19

### Patch Changes

- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [a9f6971]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [41ed9af]
  - @graview/core@0.1.19
  - @graview/tools@0.1.19
  - @graview/skills@0.1.19
  - @graview/ship@0.1.19
  - @graview/guest@0.1.19

## 0.1.18

### Patch Changes

- Updated dependencies [44d109d]
- Updated dependencies [2fba4ab]
- Updated dependencies [b00d5cf]
- Updated dependencies [7f4f1bb]
- Updated dependencies [b26a186]
- Updated dependencies [ec2c73a]
- Updated dependencies [ba17b00]
- Updated dependencies [feb577a]
- Updated dependencies [33884db]
  - @graview/core@0.1.18
  - @graview/guest@0.1.18
  - @graview/tools@0.1.18
  - @graview/skills@0.1.18
  - @graview/ship@0.1.18

## 0.1.17

### Patch Changes

- Updated dependencies [cc690c4]
- Updated dependencies [b124330]
- Updated dependencies [b124330]
- Updated dependencies [b124330]
  - @graview/core@0.1.17
  - @graview/guest@0.1.17
  - @graview/skills@0.1.17
  - @graview/ship@0.1.17
  - @graview/tools@0.1.17

## 0.1.16

### Patch Changes

- Updated dependencies [340ab1e]
- Updated dependencies [1df248f]
- Updated dependencies [eefa440]
- Updated dependencies [03ad97c]
- Updated dependencies [a1da756]
- Updated dependencies [4ad451c]
- Updated dependencies [46c6734]
- Updated dependencies [0f1a4d2]
- Updated dependencies [ae891b0]
- Updated dependencies [a6d0700]
- Updated dependencies [9eaa3c9]
  - @graview/core@0.1.16
  - @graview/skills@0.1.16
  - @graview/guest@0.1.16
  - @graview/tools@0.1.16
  - @graview/ship@0.1.16

## 0.1.15

### Patch Changes

- Updated dependencies [817082f]
- Updated dependencies [d4fb72e]
- Updated dependencies [6a5fb11]
- Updated dependencies [a8b8153]
- Updated dependencies [fffebfd]
- Updated dependencies [efab5b2]
- Updated dependencies [9fc2bd8]
  - @graview/core@0.1.15
  - @graview/skills@0.1.15
  - @graview/tools@0.1.15
  - @graview/ship@0.1.15
  - @graview/guest@0.1.15

## 0.1.14

### Patch Changes

- Updated dependencies [f842422]
- Updated dependencies [fc42f1e]
- Updated dependencies [860223c]
- Updated dependencies [1e7eba5]
- Updated dependencies [9e14b97]
- Updated dependencies [5a236ea]
- Updated dependencies [cc50785]
- Updated dependencies [45842b7]
- Updated dependencies [8c43964]
- Updated dependencies [b8c4527]
- Updated dependencies [ab91f13]
- Updated dependencies [b9435aa]
- Updated dependencies [05b0a95]
- Updated dependencies [bacc303]
- Updated dependencies [6ac06de]
- Updated dependencies [bd69456]
  - @graview/core@0.1.14
  - @graview/guest@0.1.14
  - @graview/skills@0.1.14
  - @graview/tools@0.1.14
  - @graview/ship@0.1.14

## 0.1.13

### Patch Changes

- Updated dependencies [2b05a64]
- Updated dependencies [8bc3c59]
- Updated dependencies [4d3c1f9]
- Updated dependencies [ed5444b]
  - @graview/core@0.1.13
  - @graview/skills@0.1.13
  - @graview/guest@0.1.13
  - @graview/ship@0.1.13
  - @graview/tools@0.1.13

## 0.1.12

### Patch Changes

- Updated dependencies [4801c44]
  - @graview/core@0.1.12
  - @graview/tools@0.1.12
  - @graview/skills@0.1.12
  - @graview/guest@0.1.12
  - @graview/ship@0.1.12

## 0.1.11

### Patch Changes

- Updated dependencies [e6f90e0]
- Updated dependencies [e6594bb]
- Updated dependencies [fc50abf]
- Updated dependencies [31a6383]
- Updated dependencies [617b432]
- Updated dependencies [a738797]
- Updated dependencies [e567a7b]
- Updated dependencies [a190947]
  - @graview/core@0.1.11
  - @graview/skills@0.1.11
  - @graview/guest@0.1.11
  - @graview/ship@0.1.11
  - @graview/tools@0.1.11

## 0.1.10

### Patch Changes

- 4c8a2d1: A worker view can be run once, headless, and say what it drew (FR-95). Graview Cloud checks a chat's view before it applies it, and could not run one anywhere but a person's browser. `runWorkerViewHeadless({ manifest, source, store, principal, run })`, from the new entry `@graview/guest/headless`, checks the manifest against the app and the source against what a view may say. It hands the view the seat's sight cut to its manifest (FR-91), runs it with no network and no DOM, and says what it drew in `describePlace`'s shape (FR-89, `drawnBy: "view:<name>"`): headings, text, figures, fields, and lists with each record's title and what its row or card says. Or it says why the view will not do, with the page's reasons (`source`, `manifest`, `error`, `nodes`, `flood`, `slow`, `refused`) and two of its own: `act`, an act asked for from the view's code or bound to a press (`data-act`) that its manifest does not name, and `isolate`. Nothing is applied: an act the view asks for is written down and answered with a refusal.
  
  It never runs a view in the host's own context. The host supplies the isolate: `run` is handed one script and one JSON string (`HeadlessPayload`), loads the script where it chooses, calls the global the script leaves with the string, and hands back the string it resolves with. Nothing but text crosses, and without a `run` the helper throws; there is no in-process fallback. The script is a headless runtime, `headless/runtime.generated.ts`, built from `src/headless/runtime.ts` by `pnpm guest:runtime` and held current by a test, then the view. Before the view is read it makes the isolate a worker's: the same `graview` global a worker's runtime makes, now `worker/view-global.ts` and shared by both, over a transcript rather than a port; a console that writes to the transcript; timers that never fire; and everything outside the worker's allowlist taken from the global. workerd marks its global's classes with a symbol it will not let go, which holds a primitive and hands back nothing, so `harden` takes `{ primitivesStay: true }` for a headless run; a worker in a page is hardened as before. What the view sent is judged again on the host, from the transcript alone, by the open kit's own renderer drawing into a tree of plain objects (`drawTranscript`, `describeDrawing`, `judgeTranscript`).
  
  `@graview/guest/headless/node` is a `run` for Node, `nodeIsolate()`: a worker thread with a heap ceiling and a V8 context made from nothing, with code from strings and WebAssembly refused and a deadline that covers the microtasks a view queues. `graview view check <view.js> --app <app> --manifest <manifest.json> [--seed <file>] [--as <id>] [--roles a,b] [--width <px>] [--json]` runs it from a terminal, from the new `@graview/guest/cli`, which `graview` dispatches to. `graview` now depends on `@graview/guest`. A linked project made by `graview create` aliases the three new entries.
  
  A unit test writes LifeLogics' four declared lenses again as worker views and runs each headless for the owner and for the delivery partner. Each shows the records, titles and headings `describePlace` says the declared lens shows the same seat. A view that throws, draws past `maxNodes`, sends past `messages`, is longer than `maxSourceBytes`, spins at its top line or in its promise turns, takes longer than `pushMs`, or names an act or a kind its manifest or app does not have, is a failure naming it. The isolate is handed text alone, the host's global is left as it was, and the entry bundles for a browser with no way to run code in the page. A second test runs the payload in workerd through Miniflare, with every outbound request refused and written down: a LifeLogics lens says what it drew for the partner, and a view that tries `fetch`, a WebSocket and the function constructor finds none of them, and no request leaves. The `graview-worker-view` skill now says to run `graview view check` as a member with narrow sight and on an empty seed. `capabilities().shipped` names FR-95. The worker view's runtime is 59,926 B minified, 20,596 B gzipped now that its global is made over a way out the runtime hands it; its budget is raised to 60,500 and 20,750, each saying why. The headless entry is not loaded by any page.
  
  Compatibility: the declaration and check finding codes are unchanged; `PlaceDescription.drawnBy` gains `` `view:${string}` `` for a description a headless run makes. The wire: `capabilities().shipped` gains `FR-95`. Ops, stored formats and tool schemas are unchanged.
- Updated dependencies [6b7edf9]
- Updated dependencies [4ae597b]
- Updated dependencies [f9d5951]
- Updated dependencies [c3e2c1d]
- Updated dependencies [77a9fdc]
- Updated dependencies [9cba01f]
- Updated dependencies [a2c8c06]
- Updated dependencies [c9830fd]
- Updated dependencies [6809372]
- Updated dependencies [77a9fdc]
- Updated dependencies [b50f25c]
- Updated dependencies [bce0e4e]
- Updated dependencies [660dd52]
- Updated dependencies [ea06b89]
- Updated dependencies [9710a44]
- Updated dependencies [3047796]
- Updated dependencies [d4cab17]
- Updated dependencies [58f71f9]
- Updated dependencies [2e46ab9]
- Updated dependencies [4c8a2d1]
- Updated dependencies [5703a27]
- Updated dependencies [fc6ddca]
- Updated dependencies [17b908c]
- Updated dependencies [6e3b089]
- Updated dependencies [6852b7d]
- Updated dependencies [b67367a]
- Updated dependencies [7307a0c]
  - @graview/core@0.1.10
  - @graview/skills@0.1.10
  - @graview/guest@0.1.10
  - @graview/tools@0.1.10
  - @graview/ship@0.1.10

## 0.1.9

### Patch Changes

- Updated dependencies [b5a4bfc]
- Updated dependencies [e811d26]
- Updated dependencies [d953bf9]
- Updated dependencies [4e1d6e3]
- Updated dependencies [7597e22]
- Updated dependencies [1aba73e]
- Updated dependencies [e4f7b67]
  - @graview/core@0.1.9
  - @graview/skills@0.1.9
  - @graview/ship@0.1.9
  - @graview/tools@0.1.9

## 0.1.8

### Patch Changes

- Updated dependencies [afd37a3]
- Updated dependencies [0e6cccd]
- Updated dependencies [eed0b56]
- Updated dependencies [b12f49d]
  - @graview/core@0.1.8
  - @graview/ship@0.1.8
  - @graview/tools@0.1.8
  - @graview/skills@0.1.8

## 0.1.7

### Patch Changes

- Updated dependencies [361b5fa]
- Updated dependencies [8b1a5dc]
  - @graview/core@0.1.7
  - @graview/ship@0.1.7
  - @graview/tools@0.1.7
  - @graview/skills@0.1.7

## 0.1.6

### Patch Changes

- Updated dependencies [a5daad4]
- Updated dependencies [94da01b]
  - @graview/skills@0.1.6
  - @graview/core@0.1.6
  - @graview/ship@0.1.6
  - @graview/tools@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [f989024]
- Updated dependencies [97f2a0a]
- Updated dependencies [1e21d54]
- Updated dependencies [281761b]
- Updated dependencies [a83a311]
- Updated dependencies [f1fcf13]
- Updated dependencies [826e19b]
- Updated dependencies [e22a00d]
- Updated dependencies [5a2086e]
- Updated dependencies [76df9ba]
  - @graview/skills@0.1.5
  - @graview/core@0.1.5
  - @graview/ship@0.1.5
  - @graview/tools@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [56e4e95]
- Updated dependencies [df9932a]
- Updated dependencies [7fc5c32]
- Updated dependencies [745971d]
- Updated dependencies [9de42fe]
- Updated dependencies [36df620]
- Updated dependencies [a9c0f2d]
- Updated dependencies [6548504]
- Updated dependencies [75c1a26]
- Updated dependencies [7650ff1]
- Updated dependencies [e0f75bb]
- Updated dependencies [569928f]
- Updated dependencies [833e390]
- Updated dependencies [c5b36f7]
- Updated dependencies [53857e9]
- Updated dependencies [fdf82ed]
- Updated dependencies [f923330]
- Updated dependencies [368840e]
- Updated dependencies [936814b]
- Updated dependencies [f06dca9]
- Updated dependencies [98f0438]
- Updated dependencies [ba312af]
- Updated dependencies [d5a386e]
- Updated dependencies [a57ea5d]
- Updated dependencies [d5af759]
- Updated dependencies [5375e2a]
- Updated dependencies [8d9eb57]
- Updated dependencies [d774558]
- Updated dependencies [0183340]
- Updated dependencies [cc889f4]
- Updated dependencies [f75ff5b]
- Updated dependencies [35aec0c]
- Updated dependencies [5fd6380]
- Updated dependencies [c44f0d1]
- Updated dependencies [dee1fb2]
- Updated dependencies [67fbb6f]
- Updated dependencies [180452e]
- Updated dependencies [8675901]
- Updated dependencies [ba950f3]
- Updated dependencies [86baf0b]
- Updated dependencies [83448ba]
- Updated dependencies [1f260a7]
- Updated dependencies [062fe46]
- Updated dependencies [0497bbf]
  - @graview/ship@0.1.4
  - @graview/core@0.1.4
  - @graview/tools@0.1.4
  - @graview/skills@0.1.4

## 0.1.3

### Patch Changes

- Updated dependencies [c3683bb]
- Updated dependencies [1ba2ab7]
- Updated dependencies [ca3c327]
- Updated dependencies [5ea9572]
- Updated dependencies [8092097]
- Updated dependencies [a65423f]
- Updated dependencies [8e76788]
- Updated dependencies [c2ed1f8]
- Updated dependencies [5ea9572]
- Updated dependencies [50beae9]
- Updated dependencies [ca3c327]
- Updated dependencies [625ac82]
- Updated dependencies [f4a1f72]
- Updated dependencies [ca3c327]
- Updated dependencies [625ac82]
  - @graview/core@0.1.3
  - @graview/ship@0.1.3
  - @graview/tools@0.1.3
  - @graview/skills@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies [3afdd09]
- Updated dependencies [b910210]
- Updated dependencies [7f354e0]
- Updated dependencies [74c9388]
- Updated dependencies [a7fc818]
- Updated dependencies [2820fd3]
- Updated dependencies [230d9b4]
- Updated dependencies [a163197]
- Updated dependencies [4a5dadd]
- Updated dependencies [7afb9ae]
- Updated dependencies [9b2c61b]
- Updated dependencies [8990aa9]
- Updated dependencies [539d0eb]
- Updated dependencies [33c3cbb]
- Updated dependencies [95444f1]
- Updated dependencies [55f8b27]
- Updated dependencies [6ea13f7]
- Updated dependencies [a634594]
- Updated dependencies [c6cea46]
- Updated dependencies [3b36d19]
- Updated dependencies [85888f1]
- Updated dependencies [d2683c5]
- Updated dependencies [5a6f262]
- Updated dependencies [c6bd456]
- Updated dependencies [6c54eb1]
- Updated dependencies [67a7d42]
- Updated dependencies [6c62ca6]
- Updated dependencies [5e85a39]
- Updated dependencies [b2f8c22]
- Updated dependencies [984c96f]
- Updated dependencies [ca11fe8]
- Updated dependencies [b71e7c5]
- Updated dependencies
- Updated dependencies [2493564]
- Updated dependencies [c5c1c91]
- Updated dependencies [346fbe3]
- Updated dependencies [b334c25]
- Updated dependencies [9680187]
- Updated dependencies [570f9e2]
- Updated dependencies [6460336]
  - @graview/core@0.1.2
  - @graview/ship@0.1.2
  - @graview/tools@0.1.2
  - @graview/skills@0.1.2

## 0.1.1

### Patch Changes

- 89e6ba9: `graview` reads past a leading `--`. `pnpm graview -- create ../walk7` is how the repository's own notes say to run the command line from a checkout, pnpm hands the separator on to the script, and the first thing a walk typed was answered `graview: unknown command "--"`.
- Updated dependencies [e0c8cac]
- Updated dependencies [e1b9f5c]
- Updated dependencies [cbdd94a]
- Updated dependencies [097d684]
- Updated dependencies [a1859c5]
- Updated dependencies [1df48c8]
- Updated dependencies [ccfe1cd]
- Updated dependencies [c307981]
- Updated dependencies [fa8bd61]
- Updated dependencies [32ea5ac]
- Updated dependencies [d76a957]
- Updated dependencies [b535cb2]
- Updated dependencies [6b297f0]
- Updated dependencies [414ddde]
- Updated dependencies [a575ca9]
- Updated dependencies [f1cf758]
- Updated dependencies [6966a4e]
  - @graview/core@0.1.1
  - @graview/tools@0.1.1
  - @graview/ship@0.1.1
  - @graview/skills@0.1.1

## 0.1.0

### Minor Changes

- b5e95a1: The first public release, 0.1.0, under the Elastic License 2.0.
  
  `graview` is the tool and `@graview/*` is the framework. The command line is
  its own package now: `npx graview create my-app` from nothing, and inside a
  project `graview check`, `graview docs`, `graview describe`, `graview lens`,
  `graview figure`, `graview serve` and `graview skills`. The `graview-serve`
  and `graview-skills` bins are gone — `serve` and `skills` are subcommands —
  and `@graview/core` no longer carries a bin of its own. A scaffolded project
  takes `graview` as its devDependency in place of `@graview/skills`, and
  `create-graview` (what `npm create graview` runs) depends on `graview`.
  
  Every package moves in lockstep from here, so the `^<version>` range
  `graview create` writes for each `@graview/*` dependency is always one that
  exists.

### Patch Changes

- ff7de41: An agent with only a shell attaches to a live store. `graview mcp <entry>` speaks MCP over stdio — JSON-RPC, one message per line, no SDK — around `createToolRuntime` and `createMcpAdapter`, against the store where the data is: `--data <dir>` (a folder of readable JSON), `--sqlite <file>`, or `--remote-url <url>` against a running `graview serve`, with `--as` and `--roles` naming the seat and `--header` carrying whatever a host asks for. A reply waits for the write to land, or for the server's verdict against a remote, so "done" is never said before it is true; a refusal is the tool's error, in the policy's own sentence. `--list` prints the seat's tools as `tools/list` JSON without opening anything — the catalog a host registers without hand-writing a schema — and the model is told on connecting how to work here, derived from the declaration.
  
  `graview apply <entry>` is the one-shot form: `--call <name> --args '{…}'` for one act, `--plan <file>` for many as one batch (`[{ mutation, args, as? }]`, a later call naming an earlier one's node as `{ "$plan": "<as>" }`, ordered and judged by `planFrom`), `--undo <batch>` for a take-back, `--preview` to say what would happen and write nothing. Everything goes through `store.apply` under the seat's principal; what is printed afterwards is read from the log once settled, minus a remote store's provisional ops, so the ids and batch shown are the ones every other client has. Both live in `@graview/tools/cli`; the `graview` command dispatches to them. A plan whose calls carry no `why` keeps each act's own sentence as its intent, where an empty string used to silence it.
- b1fbc32: Default content moves without a wipe. The step DSL gains five content steps beside the schema ones — `put-node`, `patch-node`, `drop-node`, `put-edge`, `drop-edge` — each judged against the stored graph at the moment it runs, so a record already there is not put twice and a patch that changes nothing says nothing. `primitivesForSteps` now runs steps IN SEQUENCE, each seeing the graph as the ones before it leave it, which is what the studio already assumed when it renamed a kind and then spoke of its fields by the new name, and what a content run needs to put a record and tie it in one breath.
  
  `seedSteps(seed, live)` diffs a bootstrap seed against a live snapshot into those steps — missing records put, fields the seed sets patched, missing ties made, and nothing dropped unless `prune` is asked for by name — and `applySteps(store, steps)` lands them as ONE operation authored `system · ship:sync-seed`, logged with its inverse, so undo is the ordinary undo. `graview sync-seed <entry> --seed <file> [--data|--sqlite] [--apply] [--prune] [--json]` is the command: it prints the steps as sentences and writes nothing until `--apply`. The seed is read once, into an empty store, and the README now says so; `fresh` is a demo's way back to the example, not the redesign tool.
  
  `graview serve` and `sync-seed` parse their store flags through one `backendFrom`, and `loadApp` is exported from `@graview/core/cli` so the packages that load an entry load it the same way.
- Updated dependencies [fb781c2]
- Updated dependencies [390028c]
- Updated dependencies [bff0b71]
- Updated dependencies [400a6df]
- Updated dependencies [c7a3519]
- Updated dependencies [09a23a3]
- Updated dependencies [92a2f73]
- Updated dependencies [509162f]
- Updated dependencies [8c14e4c]
- Updated dependencies [3f86b09]
- Updated dependencies [080645e]
- Updated dependencies [188bc6e]
- Updated dependencies [1ebfd44]
- Updated dependencies [a23e496]
- Updated dependencies [e0d5026]
- Updated dependencies [41abe03]
- Updated dependencies [e165c5b]
- Updated dependencies [406b774]
- Updated dependencies [14e22ab]
- Updated dependencies [4aa0f93]
- Updated dependencies [b7f83cc]
- Updated dependencies [5b5e5a3]
- Updated dependencies [aa90b02]
- Updated dependencies [923bbfa]
- Updated dependencies [e695209]
- Updated dependencies [ccc912a]
- Updated dependencies [7c0e701]
- Updated dependencies [73e3b86]
- Updated dependencies [190c4a8]
- Updated dependencies [e59fa1f]
- Updated dependencies [f801b4d]
- Updated dependencies [8e872b5]
- Updated dependencies [9a3fe4b]
- Updated dependencies [2cc27e9]
- Updated dependencies [b90b6c7]
- Updated dependencies [8041853]
- Updated dependencies [4c4d52a]
- Updated dependencies [b9b0635]
- Updated dependencies [5e6d4e7]
- Updated dependencies [03b9c5a]
- Updated dependencies [5297528]
- Updated dependencies [ce13ec8]
- Updated dependencies [ff7de41]
- Updated dependencies [959955f]
- Updated dependencies [22e0668]
- Updated dependencies [9b3a623]
- Updated dependencies [5a00a1f]
- Updated dependencies [887d768]
- Updated dependencies [2c25067]
- Updated dependencies [b3ed5f6]
- Updated dependencies [b1fbc32]
- Updated dependencies [d907771]
- Updated dependencies [b5e95a1]
- Updated dependencies [1e773a5]
- Updated dependencies [7a61e87]
- Updated dependencies [1794980]
- Updated dependencies [a5d842b]
- Updated dependencies [2b2df36]
- Updated dependencies [a9381af]
- Updated dependencies [8976510]
- Updated dependencies [d5227b5]
- Updated dependencies [0c320d9]
- Updated dependencies [30adc63]
- Updated dependencies [0c0fa22]
- Updated dependencies [8a2fdf2]
- Updated dependencies [fb6eb5d]
- Updated dependencies [5343a1d]
- Updated dependencies [ddf1ea9]
- Updated dependencies [6e0fbb7]
- Updated dependencies [e3a7de6]
- Updated dependencies [3af8da7]
- Updated dependencies [5aa8776]
- Updated dependencies [76e50a5]
- Updated dependencies [3e719c8]
- Updated dependencies [8d43e33]
- Updated dependencies [53ad439]
- Updated dependencies [e0d5026]
- Updated dependencies [0ea3f62]
- Updated dependencies [90a3344]
- Updated dependencies [0a3504a]
- Updated dependencies [b7fa5e3]
- Updated dependencies [1d121a7]
- Updated dependencies [61d76a0]
- Updated dependencies [8894627]
- Updated dependencies [fc7103b]
- Updated dependencies [9767a5e]
- Updated dependencies [e9e495f]
- Updated dependencies [636a00d]
- Updated dependencies [7be1ad2]
- Updated dependencies [0d1fd39]
- Updated dependencies [a38a5af]
- Updated dependencies [098c784]
- Updated dependencies [315ce3b]
- Updated dependencies [d9bfdb8]
- Updated dependencies [3506c69]
- Updated dependencies [dff45ce]
- Updated dependencies [daccd55]
- Updated dependencies [6520856]
- Updated dependencies [be9fb19]
- Updated dependencies [ce13ec8]
- Updated dependencies [ccaa5f4]
- Updated dependencies [95196d7]
- Updated dependencies [55c4151]
- Updated dependencies [5856676]
- Updated dependencies [6e8a02c]
- Updated dependencies [5b401bb]
- Updated dependencies [968e1d1]
- Updated dependencies [59cef8c]
  - @graview/core@0.1.0
  - @graview/tools@0.1.0
  - @graview/skills@0.1.0
  - @graview/ship@0.1.0
