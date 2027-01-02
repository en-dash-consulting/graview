# @graview/react

## 0.4.21

### Patch Changes

- Updated dependencies [36b482f]
- Updated dependencies [6717dfc]
- Updated dependencies [1bcf528]
- Updated dependencies [603c1e3]
- Updated dependencies [d5f17ca]
- Updated dependencies [7cff602]
  - @graview/core@0.4.21
  - @graview/tools@0.4.21
  - @graview/layout@0.4.21
  - @graview/render@0.4.21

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
- Updated dependencies [0fa5b91]
  - @graview/core@0.4.20
  - @graview/layout@0.4.20
  - @graview/render@0.4.20
  - @graview/tools@0.4.20

## 0.4.19

### Patch Changes

- Updated dependencies [0cce064]
- Updated dependencies [b293543]
- Updated dependencies [6ec7172]
  - @graview/core@0.4.19
  - @graview/tools@0.4.19
  - @graview/layout@0.4.19
  - @graview/render@0.4.19

## 0.4.18

### Patch Changes

- e013509: Security and reliability fixes
  
  Compatibility: Some of what an app serves changes; details follow in the release notes. New on `@graview/core/catalog`: `interactionServed`, `interactionsServed`.
- Updated dependencies [1a0db8d]
- Updated dependencies [e5bfcb2]
- Updated dependencies [e013509]
- Updated dependencies [d1d2176]
- Updated dependencies [2c99058]
- Updated dependencies [1a5f6b2]
  - @graview/core@0.4.18
  - @graview/tools@0.4.18
  - @graview/layout@0.4.18
  - @graview/render@0.4.18

## 0.4.17

### Patch Changes

- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [743633e]
- Updated dependencies [06abea3]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
- Updated dependencies [b38b05d]
  - @graview/core@0.4.17
  - @graview/layout@0.4.17
  - @graview/render@0.4.17
  - @graview/tools@0.4.17

## 0.4.16

### Patch Changes

- Updated dependencies [5dc3bb7]
- Updated dependencies [66f7287]
- Updated dependencies [8f6d613]
- Updated dependencies [c79486d]
- Updated dependencies [bfd8a48]
- Updated dependencies [850d635]
- Updated dependencies [876e077]
  - @graview/core@0.4.16
  - @graview/tools@0.4.16
  - @graview/layout@0.4.16
  - @graview/render@0.4.16

## 0.4.15

### Patch Changes

- 3d6be16: Better UI outlines the part a menu is open on only while the pointer is on its button or the keyboard is in it, never just because the menu is open. A host says what Better UI does with `HostAi.betterUi`: `"inline"`, the default, is its agent as before; `"prompt"` makes the panel it opens a short prompt naming the page and the part in the words the page draws, each name quoted and kept short, with a Copy button that says "Copied", a line on pasting it into the person's own AI, and "Inline AI is coming soon" — no model is asked (words typed in the menu are judged by the words alone), the agent is never fetched, and it is offered with no model given, the menu's field then a filter as it is with no model; `"off"` draws no Better UI button, and its outline is never fetched or drawn. The menu's own field, Chat and acts are as they were in every mode. It reaches `mount`, `<Embed>`, `@graview/embed/pages`, `PagesApp` and the Shell through `ai`, as every host AI option does. The `graview-view-specs` skill says how.
  
  Compatibility: the outline over a part no longer shows as the menu opens; it shows while Better UI is hovered or focused. Additive otherwise: new `HostAi.betterUi`, the type `BetterUi`, `betterUiOf` and `betterUiOn` on `@graview/tools` and `@graview/tools/frame`, and `MenuMode.hint` on `@graview/react`.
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
  - @graview/tools@0.4.15
  - @graview/layout@0.4.15
  - @graview/render@0.4.15

## 0.4.14

### Patch Changes

- Updated dependencies [38e6c03]
- Updated dependencies [1d08ab1]
- Updated dependencies [6becb4c]
- Updated dependencies [9a68395]
- Updated dependencies [915d1dc]
- Updated dependencies [6fb1bdd]
- Updated dependencies [80ae110]
- Updated dependencies [38e6c03]
- Updated dependencies [d754b79]
- Updated dependencies [d754b79]
- Updated dependencies [df8db48]
- Updated dependencies [d754b79]
- Updated dependencies [38e6c03]
- Updated dependencies [8ad942c]
  - @graview/core@0.4.14
  - @graview/tools@0.4.14
  - @graview/layout@0.4.14
  - @graview/render@0.4.14

## 0.4.13

### Patch Changes

- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [9edac85]
- Updated dependencies [67b61ed]
  - @graview/core@0.4.13
  - @graview/tools@0.4.13
  - @graview/layout@0.4.13
  - @graview/render@0.4.13

## 0.4.12

### Patch Changes

- Updated dependencies [9e126b2]
- Updated dependencies [5ff3a38]
- Updated dependencies [591085a]
- Updated dependencies [4880533]
  - @graview/core@0.4.12
  - @graview/tools@0.4.12
  - @graview/layout@0.4.12
  - @graview/render@0.4.12

## 0.4.11

### Patch Changes

- c7d9d31: A view reads a kind a page at a time, as its seat sees it, and draws the same on a page that opens on windows as on one that holds the whole app. In React, `useKind(kind, { where, order, page })` answers `{ records, count, more, loading, next() }`, `useRecord(id)` answers `{ record, loading }` and `useCount(kind, { where })` answers `{ count, exact, asOf, loading }`, from `@graview/react/windowed`, an entry of its own so a page's first load carries none of it. A page holds at most 200 records (`WINDOW_PAGE_MOST`), a window's page; `next()` adds the next, and each change the store hears draws them again in place. `where` narrows by a field's value, any of several, or a relation by the id it links to, and a key the kind does not have is refused in a sentence (`refused`); `order` is a field's name, `-name` the other way, or a list of them. Every record and every count is the seat's: a record its sight hides is never handed or counted, a field kept from it matches nothing, and a kind kept from it is answered as none, the same as a kind the app does not declare. The hooks read a `WindowSource`, which a host hands through `WindowSourceContext`; unsaid, the provider's store (`storeWindows`). A worker view reads the same with `graview.kind(kind, { where, order, page, after })`, a page with its `total`, `cut`, `asOf` and the cursor for the next (`more`, asked back as `after`), and `graview.count(kind, { where })`, for its own kind and those its manifest reads; a headless run answers them from its props. A view drawn for one record may read the whole of a kind it reads this way, as its seat sees it. The `graview-worker-view` skill says how (`examples/paged-reads.md`).
  
  Compatibility: additive. `@graview/react/windowed` is a new entry, exporting `useKind`, `useRecord`, `useCount`, `WindowSourceContext`, `storeWindows` and `WINDOW_PAGE_MOST`; `@graview/core/kind-pages` is a new entry, exporting the readers the hooks and a worker view's host share (`judgeKindAsk`, `orderedKind`, `readKind`, `countKind`, `kindsKeptFromSeat`, `pageOf`, `WINDOW_PAGE_MOST`). The worker view's `graview` global gains `kind` and `count`, and the guest protocol the `kind`, `count`, `kind-answer` and `count-answer` messages.
- c7d9d31: An app menu, the inbox or any panel open while the routed page is still arriving stays open once it arrives. The page moved into the one face then, and a browser that moves an element by taking it out of the page closed what stood open in it without telling its owner: the menu's button still said open, the panel was nowhere, the keyboard fell to the page's body and the next press did nothing. What stood open in the top layer under a moved page is shown again after the move, before the keyboard goes back into it, a panel the browser closed that is in the page again while its owner says open is shown again, and one that cannot be shown again is closed, its button told and the keyboard back on it.
  
  Compatibility: additive. `keepTopLayerAcross(subtree, move)`, `TOP_LAYER_KEPT` and `TOP_LAYER_LOST` are new on `@graview/react` and `@graview/react/provider`.
- c7d9d31: Security and reliability fixes.
  
  Compatibility: nothing changes for a host.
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
  - @graview/layout@0.4.11
  - @graview/render@0.4.11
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
  - @graview/tools@0.4.10
  - @graview/layout@0.4.10
  - @graview/render@0.4.10

## 0.4.9

### Patch Changes

- 4da6518: Security and reliability fixes.
  
  Compatibility: a store holds the declaration it is handed (its schema, each kind's definition, its acts and its rules) as it was, so a host changes a declaration before it makes a store from it, never after. `rereadLinked(store)` tells every reader of a store, or of the store behind a seat's view, that something read beside its graph was answered.
- Updated dependencies [95ee284]
- Updated dependencies [9d97661]
- Updated dependencies [4da6518]
- Updated dependencies [d4384ec]
  - @graview/core@0.4.9
  - @graview/layout@0.4.9
  - @graview/render@0.4.9
  - @graview/tools@0.4.9

## 0.4.8

### Patch Changes

- Updated dependencies [fb11874]
- Updated dependencies [39d66bd]
- Updated dependencies [ed48f2e]
- Updated dependencies [e541d73]
- Updated dependencies [bc0fc48]
- Updated dependencies [aadba55]
  - @graview/core@0.4.8
  - @graview/layout@0.4.8
  - @graview/render@0.4.8
  - @graview/tools@0.4.8

## 0.4.7

### Patch Changes

- b425bf6: Security and reliability fixes. A seat's view (`store.seenBy(principal)`) changes the app only by that seat's own acts, and a page tells its store to read linked records again on the store itself.
  
  Compatibility: breaking for a host that calls on a seat's view what only the host does to its store — `append`, `receive`, `adopt`, `rebase`, `compact`, `fill`, `notify`, `setEnabledModules`, `tick`, `tickSight`, `sweep`, `reread`, `applyPrimitives`, `previewUndo` and the store's internal members, setting a property on the view, its graph or its log, or any member of its graph that is not a read (`begin` and `preview` with it) — or that acts there, previews, or asks `permits`, `wouldDo`, `wouldChange`, `mayUndo`, `mayPropose`, `missingFor`, `resolveRef`, `sees` or `judgedAs` as a seat other than the view's own or an agent acting for it: each now throws, and is asked of the store itself. An agent that names nobody it acts for, acting through a seat's view, acts for that seat. A judged view's graph tells its subscribers each change as the seat is served it. A view's `graph` is no longer the store's own `Graph` object while nothing is kept from the seat; it reads the same.
- Updated dependencies [6c01a69]
- Updated dependencies [7d3215e]
- Updated dependencies [1eacc3b]
- Updated dependencies [b425bf6]
- Updated dependencies [b179ce6]
- Updated dependencies [38265e5]
- Updated dependencies [87bdac3]
  - @graview/core@0.4.7
  - @graview/layout@0.4.7
  - @graview/render@0.4.7
  - @graview/tools@0.4.7

## 0.4.6

### Patch Changes

- 93253e7: Security and reliability fixes for signed-out visitors' earlier conversations. A request to the owners or a conversation with the AI that a visitor began before visitors were named by names of their own is served, on every surface, and read as whose it is, under the name `visitorAskerOf` gives that visitor now (`servedAsker` on `@graview/core`), so each visitor keeps their own conversations and nothing kept is rewritten.
  
  Compatibility: a host needs no migration. A message's `asker` is served as `servedAsker` says, whatever form it was kept in, and a conversation a visitor kept before this version is theirs again.
- Updated dependencies [1ef09d8]
- Updated dependencies [3a04c50]
- Updated dependencies [60980ec]
- Updated dependencies [1767fd4]
- Updated dependencies [ef52b8e]
- Updated dependencies [2fe3b2e]
- Updated dependencies [2fe3b2e]
- Updated dependencies [0e8f8ae]
- Updated dependencies [90b1794]
- Updated dependencies [db8b147]
- Updated dependencies [c2d1095]
- Updated dependencies [eab42fe]
- Updated dependencies [5008266]
- Updated dependencies [ede7faa]
- Updated dependencies [ee4a5b6]
- Updated dependencies [93253e7]
- Updated dependencies [ede7faa]
- Updated dependencies [792840d]
- Updated dependencies [2b86ce7]
  - @graview/core@0.4.6
  - @graview/tools@0.4.6
  - @graview/layout@0.4.6
  - @graview/render@0.4.6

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
  - @graview/layout@0.4.5
  - @graview/render@0.4.5
  - @graview/tools@0.4.5

## 0.4.4

### Patch Changes

- Updated dependencies [c812533]
- Updated dependencies [bc81143]
- Updated dependencies [e64e291]
- Updated dependencies [ec73bc9]
  - @graview/core@0.4.4
  - @graview/layout@0.4.4
  - @graview/render@0.4.4
  - @graview/tools@0.4.4

## 0.4.3

### Patch Changes

- Updated dependencies [558c52b]
  - @graview/core@0.4.3
  - @graview/layout@0.4.3
  - @graview/render@0.4.3
  - @graview/tools@0.4.3

## 0.4.2

### Patch Changes

- df73b91: A grant to everyone reaches the app's members; people who came by its link, signed in or not, are reached only by a grant that names visitors, and the shared visitor seat is judged as each visitor its host names. A grant with `roles: "*"` says whether people who came by the app's link — the seat a host serves signed-out visitors as, and a person signed in who is not a member — may run its acts too: `visitors: true` lets them, and unsaid it is the app's members. On the shared seat an act's `ctx.me` (and `meOf`, `meIn`) is the one visitor the host names, as a digest that never carries the host's key, and nobody where it names none, so an act that reads it asks that seat to sign in; an act done as its author's own record (`$me`), and an edit or a removal that rides a grant to everyone, is not offered to it and is refused in the words "sign in to do it". What is somebody's own (`own`, `self`, `ownEnd`, what they made) is a signed-in person's. A batch, a batch tag and a presence on that seat are the same visitor's alone, an op's author is served with the host's key for its visitor only to that visitor and the host, and "You" in Talk, Activity, a record's page, history and what changed since a visit is the same visitor. Subscriptions, what a seat told Graview and what it could not do are kept for people signed in, a linked read carries the visitor seat to the far app as it is, and keeping the app and changing its declaration are for the app's members. A visitor's form, an advisory vote and Talk keep their own doors. `graview check` asks of a grant to everyone in an app that lets people in by its link — its host says so with `visitors` on the check and on the checked compile, or it has a site, says how it is found, or lets visitors into Talk — which it means (`everyone-grant-visitors-unsaid`, a warning whose edits say `visitors: false` on a document's grant), and says `visitors` where nothing reads it (`grant-visitors-not-everyone`, a warning). The studio, a document and the permissions skill say `visitors` either way, as they say `ownEnd`. Security and reliability fixes.
  
  Compatibility: breaking for a host that lets people into an app by its link — signed out, as one shared seat (`Principal.shared`), or signed in without being a member (`Principal.linkVisitor`) — in the declaration's policy and the wire. A grant to everyone (`roles: "*"`) reaches them only where it says `visitors: true`, so an app whose link visitors run acts says it on those grants, and without it they only read; the grant a document is given with its first sight (`{ roles: "*", mutations: "*" }`) says no `visitors`, so a document with no policy that gains a sight keeps them to reading. Keeping the app and changing its declaration are refused to them, with a policy or without. On the shared seat `own` sights, `self` and `ownEnd` grants and what a seat made reach nothing; an act's `ctx.me` is `visitor~` and a digest of the visitor the host names, or undefined; subscriptions, tellings and friction are kept for people signed in; an undo takes back only an op whose author carries the same `visitorKey`; a batch and a batch tag are that visitor's alone; and an op's author is served without `visitorKey` to anybody but the host's seat and that visitor. `Grant.visitors`, `CheckOptions.visitors`, `CompileOptions.visitors`, `grantReaches`, `isSharedSeat`, `isVisitorSeat`, `isLinkVisitor`, `sameVisitor`, `visitorMeOf`, `isSignedOutAuthor`, `LinkedViewer`'s `shared`, `linkVisitor` and `visitorKey`, and the check code `grant-visitors-not-everyone` are new on `@graview/core`.
- de87a80: At Nearby every district in the city's side says its name, beside its own district. Beside a page the views' boards stand first and each district's name after them, beside its district or nowhere, and a district could be left with no name though all of it was in sight: on Deep Time beside a formation's page, Species at 1440, 1100 and 390 wide. At 1440 its one clear place was refused because a district's "+n" was taken for a building, with a roof of air over it, and the name stood two pixels into that air; a "+n" is now kept clear as words are. At 1100 and on a phone the views' boards had taken every place beside it: a district the first placing leaves without a name is placed again with its name standing first, in each place allowed it in turn, the views standing round it, and kept only where every view's board still stands where one is owed (a desk) and every name already said is still said. On a small window, where no view's board is owed, the name comes first. The ground's reach (`data-graview-reach`) now reads the part of the window a reader sees, as the pan does, and a zoom with no pointer (the zoom's buttons) is about the middle of that part rather than the window's, which stood under the page.
  
  Compatibility: no surface changes. `data-graview-reach` on a Scene whose host says `seenPart` now reaches into that part; with no `seenPart`, it is as before.
- 75dcce7: A host can put a few words above every part of the one menu: `BarMenu.banner` takes a title, one line and a link (its "How to use"), and draws them at the card's top, above a search box placed first too, as type over the card with a rule under it rather than a box. The title is a disclosure: it opens expanded, and once a person folds it, it stays folded for them on every page and every visit, kept in this browser under `rememberAs` (one name for every banner where the host names none); unfolded, it forgets. Its link opens in place unless the host gives a `target`. `collapsible: false` keeps it open.
  
  Activity is an item of the app's part of the one menu, right after History, on every face: the scene, the routed face and the one face. Pressed, the menu is put away and Activity hangs from the menu's control as Notifications does: what has happened, the latest changes to the app by anyone, each with its way back and the records it touched (a press on one goes there), what the agent did and its seat where the face gives one, and at its foot the way into the whole history. It lists only what the seat may see: a change kept from it whole is left out rather than said, and no record or field its sight keeps is named. What it holds is fetched as it is first opened, so a page where nobody opens it carries none of it. An app that opens on its pages had no Activity in the menu before. Activity, here and in the inbox, says a change part of which was kept from the seat by the parts it may see alone, made by "Someone": no longer in the words its maker gave the whole change, nor under its maker's name. The banner and its link are not where the keyboard lands as the menu opens: it lands on the menu's first row, as before.
  
  Compatibility: additive. `BarMenu` gains `banner` (`BarMenuBanner`, `BarMenuBannerLink`), and `BarBuiltIn` gains `"activity"`, which is shown by default right after History wherever History stands (where History is left out, where it would have stood); a host leaves it out with `omit: ["activity"]` or places it with `{ builtIn: "activity" }`. A test or script that listed the app part's items in order meets Activity after History. The popover family (`POPOVERS`) gains `"menu-activity"`. `ActivityFeed` takes `limit` and `seenOnly`, and `useRecentChanges` a second argument, `{ seenOnly }`.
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
- Updated dependencies [bf4b3e1]
- Updated dependencies [c7499d1]
- Updated dependencies [4e62b79]
  - @graview/core@0.4.2
  - @graview/tools@0.4.2
  - @graview/layout@0.4.2
  - @graview/render@0.4.2

## 0.4.1

### Patch Changes

- a24913f: At Nearby a hand pans every district out from under the page. The page beside the city stands over the Scene without taking room from it, so the camera reached as if the whole window were the city's: with the camera closer than the city fits, a district under the page, or past the window's edge on the far side of it, could not be panned into the part the page leaves. The one face now tells the Scene that part (beside the page, under the bar and above the level control at a desk; above the sheet on a phone), and the camera reaches every edge of the city into it. A district's name a pan left cut by the window's edge is placed again beside its district, rather than held where it stood. With the page beside it, a city that already fits its side is pushed past it by a little less than before: the way over the edge a hand may take it is a share of the side, not of the window. At the City and on the page, and in a Scene with no page beside it, the camera reaches as it did.
  
  Compatibility: `Scene` takes `seenPart`, a function that answers the part of the window a reader sees the scene in (a box in the window's coordinates, or null), asked each time a hand pans; unsaid, nothing changes. `cameraLimit`'s `visible` may say where that part stands (`x`, `y`, from the box's corner); unsaid, the corner, as before.
- Updated dependencies [261c25c]
- Updated dependencies [81e8ea4]
- Updated dependencies [a24913f]
- Updated dependencies [eee467a]
  - @graview/core@0.4.1
  - @graview/layout@0.4.1
  - @graview/render@0.4.1
  - @graview/tools@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [471e78e]
- Updated dependencies
- Updated dependencies [7c23ead]
- Updated dependencies [953f262]
  - @graview/core@0.4.0
  - @graview/layout@0.4.0
  - @graview/render@0.4.0
  - @graview/tools@0.4.0

## 0.3.16

### Patch Changes

- Updated dependencies [14e3676]
- Updated dependencies [c000c8d]
- Updated dependencies [2a2c6df]
- Updated dependencies [d57ccd4]
  - @graview/core@0.3.16
  - @graview/tools@0.3.16
  - @graview/layout@0.3.16
  - @graview/render@0.3.16

## 0.3.15

### Patch Changes

- Updated dependencies [97d7658]
- Updated dependencies [e3d4848]
- Updated dependencies [9fda420]
- Updated dependencies [72f3842]
- Updated dependencies [3c74ab0]
  - @graview/core@0.3.15
  - @graview/layout@0.3.15
  - @graview/render@0.3.15
  - @graview/tools@0.3.15

## 0.3.14

### Patch Changes

- Updated dependencies [d5f1e29]
- Updated dependencies [8a2952e]
- Updated dependencies [a491d35]
  - @graview/core@0.3.14
  - @graview/tools@0.3.14
  - @graview/layout@0.3.14
  - @graview/render@0.3.14

## 0.3.13

### Patch Changes

- Updated dependencies [425ec13]
- Updated dependencies [f6bc49a]
- Updated dependencies [03fd217]
  - @graview/core@0.3.13
  - @graview/tools@0.3.13
  - @graview/layout@0.3.13
  - @graview/render@0.3.13

## 0.3.12

### Patch Changes

- Updated dependencies [89e027d]
  - @graview/core@0.3.12
  - @graview/layout@0.3.12
  - @graview/render@0.3.12
  - @graview/tools@0.3.12

## 0.3.11

### Patch Changes

- 958acb3: Long text arrives after the first draw. A large app's page was sent every record's every long text on open: on a copy of Graview HQ, most of the bytes and most of a cold open on a phone. A host now says `openDeferAbove: <chars>` (on `liveProtocol`, `createStoreHandler` and `serveStore`, and `graview serve --defer-long-text <chars>`), and `GET /graview/state` and a fresh welcome send each string field longer than that that reads as words (an address or a data URL is sent whole) as its first words (about 240 characters, cut at a word, ending "…"), with `deferred` naming the fields sent so, record by record. The page fetches the rest from the new `GET /graview/fields?ids=…`, which answers the whole values under exactly the sight `/graview/state` answers under, and the cursor they were read at; neither is kept by a cache (`Cache-Control: no-store`). Ops after the open carry whole values as ever, so a write fills what it writes. On 300 briefs of long prose, the open went from 765 KB to 62 KB gzipped. With this release's other changes, a hosted page carries 8.7 KB more up front.
  
  The page's store opens on the previews: a read gives the preview, `isDeferred(id, field)` says so, and `fill(values, { seq })` puts the whole values in as no op — no undo entry, no revision, no conflict — taking a value only for a field still held back and read after it last changed. Nothing acts on a preview as if it were the value: a write made on the page over a field still held back waits for the whole text, whatever it writes, and is refused meanwhile ("That text has not finished loading here yet"), as is a call that carries a preview and typing into one; an op from the server that writes it fills it; a splice somebody else typed leaves the preview and has the whole text fetched again, and a save never writes a preview as the whole text, before or after the rest arrives. A rule, a computed value, or an act's condition or a value it works out, that reads text not here yet, on its own record or on any it reaches, is pending ("Still loading.", or the act waits) rather than judged on the first words; one that reads none is judged as ever. The shell asks for the rest after its first draw, a page at a time at idle; a record's page asks for its own record first, an edit form, an inline edit, a change asked in the scene, a view's prefilled field (whatever was put in it first) and the inline AI wait for their record's whole text and start from it, and an ask about a list or a place waits for its records' (and say so where it could not be fetched), the Find box, the search page and a list's words wait for every record's, an export reads the whole text, and an agent's tools wait before they answer. A client with no page (`graview mcp --remote-url`) fetches it all from the start; a page that asks for the state again after a gap asks it whole (`?whole=1`), and a socket's state after a gap is sent whole, so what it holds, and typing in it, never go back to previews.
  
  Compatibility: unset, nothing changes for a host or a page. Set, a host that serves its own routes adds `/graview/fields` (`protocol.fields(ids, asked)`, `FIELDS_PATH`, `idsOf`) beside `/graview/state` and passes `?whole=1` on to `state` (`WireAsked.whole`), or a page's previews are never filled and a resync sends them again; a host that reads records out of a page's store reads previews until `whenFilled(store, ids)` resolves. New on `@graview/core`: `deferLongText`, `textPreview`, `defersField`, `whenFilled`, `holdsBack`, `setDeferredFiller`, `DEFERRED_PREVIEW_CHARS`, `DEFERRED_MORE` and the store's `deferred` option, `isDeferred`, `deferredIds`, `deferredFieldsOf` and `fill`; on `@graview/core/csv`, `saveShownListWhole`; on `@graview/ship`, `FIELDS_PATH`, `FIELDS_MOST`, `idsOf`, `idsQuery` and `RemoteStore.fillDeferred`; on `@graview/react`, `useWholeTextFor`.
- Updated dependencies [637ec34]
- Updated dependencies [958acb3]
- Updated dependencies [e014673]
  - @graview/core@0.3.11
  - @graview/tools@0.3.11
  - @graview/layout@0.3.11
  - @graview/render@0.3.11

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
  - @graview/layout@0.3.10
  - @graview/render@0.3.10
  - @graview/tools@0.3.10

## 0.3.9

### Patch Changes

- Updated dependencies [7825dd6]
- Updated dependencies [9274d4c]
  - @graview/core@0.3.9
  - @graview/layout@0.3.9
  - @graview/render@0.3.9
  - @graview/tools@0.3.9

## 0.3.8

### Patch Changes

- 79b301b: A home view draws on an app with no records, and `describe_place` names the view that draws the home. A view the host keeps of the home, or one the app's code registers, was drawn only once there was a record: a view applied to an empty app was answered as applied, while the home still showed "Nothing here yet." and `describe_place` answered `drawnBy: "derived"`, and with records it answered `"blocks"` and listed the declaration's home. Now such a view is the home with records or without, saying its own empty state, and a host that hands `describePlace` its views is answered `drawnBy: "view:<name>"` with the view's part, ahead of the home's blocks, for the last home view the seat is drawn. A home written as blocks still opens on the way in while the app is empty, and so does one whose host's view fails there. What a change touches (`placesTouched`) names the same last home view. The "Original" link under a host's home view is drawn only for a seat that may change the app. `@graview/tools/derive` exports `mayChangeDeclaration` too, and `@graview/react` exports `HomeWaits`, whether the home still waits for a record.
  
  Compatibility: a host that hands `describePlace` a view attached to the home now reads `drawnBy: "view:<name>"` for the home where it read `"derived"` or `"blocks"`, and a `{ t: "view" }` part in place of the home's blocks or its derived lines. A page whose host keeps a home view draws it on an empty app where it drew the derived home. A seat that may not change the app is no longer drawn the "Original" link under a home view.
- Updated dependencies [79b301b]
- Updated dependencies [bfc2c2f]
- Updated dependencies [f9281e1]
  - @graview/core@0.3.8
  - @graview/tools@0.3.8
  - @graview/layout@0.3.8
  - @graview/render@0.3.8

## 0.3.7

### Patch Changes

- Updated dependencies [9287f44]
- Updated dependencies [427c49b]
- Updated dependencies [9287f44]
  - @graview/core@0.3.7
  - @graview/tools@0.3.7
  - @graview/layout@0.3.7
  - @graview/render@0.3.7

## 0.3.6

### Patch Changes

- 425f1c3: A sight may read the credential a seat came in on (Graview HQ feature:f-principal-names-its-grant): the one record a host let the request in by, a chat's grant or a token. The host names it on the principal, `Principal.credential` (an id; which principal a request is stays the host's), and a kind says its records may be one, `kinds.<kind>.credential: true` (`Policy.credentials` in code). A sight then asks of that record alone: `credential: true` shows only it, never another record of its kind; `reachedFrom: { kind, relation, seenBy?, credential: true }` counts only it as what reaches a record; and `whileCredential: { kind, seenBy? }` holds the sight only while it is a record of `kind` the seat sees, so a role given for one grant loses what it shows the moment the grant is revoked or runs out. Two chats of one person on different grants are two seats, each served what its own credential reaches on every surface: the graph, counts, the served log, an open socket, search, an agent's tools and linked reads. A seat that names no credential, or names a record of a kind no credential is, or one set aside, is shown nothing by any of these. An agent acting for a seat reads that seat's credential alone, never one of its own, and an op a seat writes, a publish and a vote included, keeps no credential. The seat headers carry it (`x-graview-credential`, `x-graview-for-credential`), a linked viewer keeps it, a seat's key (`seatKeyOf`) says it, and a webhook's owner is keyed as its sight is, so two seats of one account on different credentials each list, keep and are sent their own hooks.
  
  `graview check` holds each to what the declaration says, with the edit that fixes it: `sight-credential-not-a-credential` (a sight asking of a kind that is no credential), `credential-kind-unknown` (a policy in code naming a kind the app lacks), and the warning `credential-self-granted` (a role such a sight is for may make or change a record of the credential's kind). The edit `set-credential` (`{ kind, credential }`) says a kind is one, `add-sight` and `remove-sight` take the new keys, `rename-kind` carries `whileCredential.kind`, and `remove-kind` takes a sight held on that kind with it. The policy's words say it ("only while they see the agent grant they came in on"). The studio carries the kinds and the keys through its graph, and reads what it cannot parse as holding for nothing. The `graview-sight` skill teaches it with a worked chat grant.
  
  Compatibility: additive. New document keys `kinds.<kind>.credential`, `policy.sees[].credential`, `policy.sees[].whileCredential` and `policy.sees[].reachedFrom.credential`, which a build before this one refuses by path; `Principal.credential`, `Policy.credentials`, `Sight.credential`, `Sight.whileCredential`, `SightReachedFrom.credential` and the `SightWhileCredential` type on `@graview/core`; `LinkedViewer.credential`; the `credential` sight condition; the edit `set-credential`; the seat headers `x-graview-credential` and `x-graview-for-credential` on `@graview/ship`'s `SEAT_HEADERS`; and the checker codes above, none of which fires on a declaration that says none of the new keys. `seatKeyOf` of a seat that names a credential differs from the same seat's without one, and the host API keys a hook's owner by it, so a hook is listed to, and judged as, the seat that made it as it was then: its roles, the seat bounding it and its credential.
- Updated dependencies [425f1c3]
- Updated dependencies [425f1c3]
- Updated dependencies [425f1c3]
- Updated dependencies [425f1c3]
- Updated dependencies [5b6bac4]
  - @graview/core@0.3.6
  - @graview/tools@0.3.6
  - @graview/layout@0.3.6
  - @graview/render@0.3.6

## 0.3.5

### Patch Changes

- ddca83d: A record the app keeps may link a record of a kind its host keeps: a pin about an app, declared as any relation, `"edges": { "app": { "to": ["app"] } }`. The pin keeps only the far record's id (`app:a1`), never the record, so the store, its log and an export hold nothing of the host's. A server that holds the host links it only where the host answers that record for the seat linking it, read by its id as that seat and judged by the declaration's sight, and refuses it in one sentence otherwise, whether the record is another seat's or never was; taking a link off, or taking a change back, asks the host nothing. A page reads the linked record from its seat's own window: its name where the window holds it, "no access" where it does not, and not read while the host can't be reached. Another app's reader, the page's door to other apps' records and an agent's `find_linked` are never asked for one. A relation from a kind the host keeps to one kept here (`host-kind-points-at-stored`), a relation to both (`host-kind-mixed`), and a rule, a computed value, a condition, a visitor's form or a sight that reads the link (`host-kind-read-by-rule`, `host-kind-in-form`, `host-kind-followed`) stay refused.
  
  Compatibility: a declaration its host marked as its own that relates a kind kept here to a kind its host keeps now keeps that relation as a value on the record rather than a link of the graph; a store that no server holding the host stands in front of refuses such a link, and a page's store (`hostLinksJudgedByServer`) lets its server judge it. A relation to kinds kept here and kinds the host keeps at once is refused (`host-kind-mixed`). Nothing changes for an app with no kind its host keeps.
- Updated dependencies [a784d94]
- Updated dependencies [85dca11]
- Updated dependencies [ddca83d]
- Updated dependencies [ba8e77b]
- Updated dependencies [41e110f]
  - @graview/core@0.3.5
  - @graview/tools@0.3.5
  - @graview/layout@0.3.5
  - @graview/render@0.3.5

## 0.3.4

### Patch Changes

- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
  - @graview/core@0.3.4
  - @graview/tools@0.3.4
  - @graview/layout@0.3.4
  - @graview/render@0.3.4

## 0.3.3

### Patch Changes

- 300497e: A worker view keeps its own place in the address. A view that has tabs, opens a record's detail in itself or searches kept that in its own variables, so none of it reached the address: Back skipped it and left the app, a reload opened on the first tab, and a copied link said nothing of where the person was. Now `graview.here("members")` writes one short string of the view's own into the page's address as a new entry in the browser's history, `graview.here("members|ada", { replace: true })` writes it in place for what changes as a person types, and `graview.here(null)` keeps none. The host hands it back as `props.here` on every push: after the call, on first load, after Back and Forward, after a reload and from a link somebody copied. A view draws from `props.here` alone and keeps no copy beside it. A new entry follows something a person did in the view (a click, a key, something typed or dropped), and one press is one entry: asked for with nothing done since the last, a second time in a handler, on a timer or on the first push, the place is written in place, so a view cannot fill a person's history.
  
  On the routed face the string is the address word `view.here` (`VIEW_HERE`, `@graview/pages`): `/?view.here=members`, and `index.html#/?view.here=members` where the route is in the fragment (`PagesApp`'s `hash`). An embed whose host keeps the address is told it in `onNavigate` like any other step. The view is one view through all of it, pushed again and never drawn anew, and a jump within it (`<a href="#eras">`) still scrolls and adds no entry. An address that names a place in the home's view opens the home, where an app sends an arrival to another place first (`pages.first`).
  
  The host stores and returns the string and reads nothing in it. It is at most 512 bytes (`HERE_MOST_BYTES`, `@graview/guest/host/views`); a value that is no string, is longer, or holds half a character (a surrogate without its pair) is not kept, the view's console says why, and the host's problems say the new code `place-not-kept`. Writes made faster than a browser lets a page write its history are handed back to the view at once and written shortly after, the last one winning; what waits is written before the routed face steps to another page or back through its history, by its own links, its bar, its menu or a step an embed's host steers, and as the page is left for another site or closed, so the entry left behind says what was last typed. The browser's own Back or reload within that half second finds the address a few letters behind.
  
  A search box drawn from `props.here` and written in place as a person types loses no letter to fast typing, by two things that hold for it. A view is never handed a place older than the one it last asked for: the host says with each push how many of the view's asks it had heard, and until it has heard them all the view's runtime hands the view its own latest. And in a view that keeps its place, a drawing made before the view heard the person's last keystroke in a field leaves what that field holds, until a drawing comes that the view made after hearing it; from then on the field holds what the view says, as before. A view that never calls `graview.here` has its fields drawn exactly as they were.
  
  Only the view drawn as its page's own keeps its place in the address: a home, a kind's list, a record's page, a place. A card, a preview, a draft, a view on the Scene, a view drawn beside the page's own and one mounted by hand with no `here` option are handed their place back the same way and keep it for as long as they are drawn. A face of its own lends an address through `ViewHereContext` (`@graview/react`), whose `value` says what was set from the moment `set` returns, and `mountWorkerView` takes it as its `here` option; a host that lends one calls the view's `update()` as its address moves. A headless run hands a place back as the page does, so a tab that draws from `props.here` passes the press check, and takes one to start at (`here`, `graview view check --here members`). The `graview-view-links` skill says how, with a home that keeps its tab, its open record and its search (`examples/tabs.js`).
  
  Compatibility: the wire gains one message, one prop and two counts, and nothing is taken away. A worker view may send `{ type: "here", value, replace? }` over its port, and `GuestProps` may carry `here`; a view that never calls `graview.here` is handed no `here`, and its page's address, its history and its fields are as they were. A push to a view that has asked to keep a place carries `heres`, and a worker view's runtime says `heard` with each `render`; a `render` without it is drawn as before. A frame guest's host drops the message unread, and `GUEST_PROTOCOL` stays 1. The frame guest's client is the same code with two locals renamed by the build, so `GUEST_CLIENT_SHA256` changes. `VIEW_PROBLEM_CODES` gains `place-not-kept`. Ops, stored formats, the declaration and derived tool schemas are unchanged.
- 300497e: The bar is quiet and the one menu is a card, as drawn. The bar holds the app's icon and name, its pages, and at its top right the person's indicator: the Graview symbol, shortened, its top tile holding the person's picture or initials, the same on every page whatever the app's nav. It stands at the end of a full bar, just outside a pill, and on its own at the top right beside a side nav; on a phone the app's name and the page you are on are one small pill, the indicator opposite. Find, chat, notifications, sharing, who else is here and the person moved off the bar into the menu.
  
  The menu opens from the indicator as a card in two parts: the app, headed by its icon and name with the person in the corner, then a small grid of short items (the host's, Sharing, Chat, Notifications, History, Display); a divider, then the host's part, headed by the host's mark and name, with an optional nested card ("This workspace") and its own short items. Search stands in the host's part unless the host puts it elsewhere. The Graverse page draws the same indicator, free-standing at its top right, holding the person a host names (`person`).
  
  Compatibility: `BarMenu` is now `{ mark?, avatar?, app?: BarMenuItem[], host?: BarMenuHost, search?: BarMenuSearch }` (`BarMenuHost` is `{ label?, card?: BarMenuCard, items? }`, `BarMenuCard` `{ label, icon?, items }`, `BarMenuSearch` `{ at?: "host" | "app" | "first" | "none", label?, onSearch? }`, `"none"` leaving Search out of the menu with Find still on ⌘K); `workspace`, `global` and the `{ rows }` sections are gone, `MenuRow` is `BarMenuItem`, `MenuSearch` is `BarMenuSearch` (its `label` and `onSearch` now optional), `BarMenuSection` and `BarMenuSectionKey` are removed, and `menuSections` is replaced by `menuParts` and `searchAt`. `graview migrate` does not rewrite 0.3.0's sections into parts: a host moves its `app.rows` to `app`, its `workspace` to `host.card` and its `global.rows` to `host.items` by hand. `AppBar`'s `appRows` is `appItems`; `OneMenu`'s props changed with it (`appItems`, and `openFind`, `setOwn`, `actions`, `status`, `share`, `here`, `tools`, `onOpener` for what moved into the menu), and so did the lazy `MenuPartProps`. The menu opens from the person's indicator (`personIndicator`, new in `@graview/core`), not from the host's mark or the person's round initial; `mark` now heads the host's part, and `avatar` fills the indicator's tile. The menu's role is `dialog`. What stood on the bar is inside the menu, so it is reached by opening it first: Find (put away at every width until ⌘K, the menu's Search or `OPEN_FIND_EVENT` sent to the bar asks for it, drawn over the row while used, the side nav's column hidden meanwhile), Notifications (`inbox-button`), Chat (`talk-open`, named "Chat"), who else is here (`here-open`), the host's share (`app-share-open`, now opened in place, not a popover), its status (`app-status`), its buttons (`host-bar-action`, never folded, so `host-bar-actions-open` and `host-bar-actions` are gone) and the standing (`standing-link`). `POPOVERS` loses `share` and `host-actions`, so `PopoverName` is narrower.  Test ids: `app-menu-row` is `app-menu-item`, `app-menu-section-*` is `app-menu-part-*`, `app-find-open` and `app-place-line` are gone, and `profile-mark` is the indicator. `BarFind.opener` and `OPEN_FIND_EVENT` are new, a support declaration's `label` names its menu item ("Chat"; unsaid, "Chat with <title>", `supportItemLabel`), and so are the Graverse page's `person` option and `GraversePerson`. Ops, stored formats, the wire, the declaration and the checks are unchanged; the Graverse page carries about 3 KB more up front for the indicator.
- Updated dependencies [85db49c]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
  - @graview/core@0.3.3
  - @graview/layout@0.3.3
  - @graview/render@0.3.3
  - @graview/tools@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [ef42a41]
- Updated dependencies [60001d9]
- Updated dependencies [de0ae8c]
  - @graview/core@0.3.2
  - @graview/tools@0.3.2
  - @graview/layout@0.3.2
  - @graview/render@0.3.2

## 0.3.1

### Patch Changes

- @graview/core@0.3.1
  - @graview/layout@0.3.1
  - @graview/render@0.3.1
  - @graview/tools@0.3.1

## 0.3.0

### Patch Changes

- 94e51d4: Format 2: a kind's lists and the lenses are one list of views. A document says every place the app shows in `views.items`, in order: each kind's list (`{ "id": "tasks", "of": "task", "draws": "list", "options": { "filters": [...], "sort": ..., "group": ... } }`) and each picture (`{ "id": "the-week", "title": "The week", "of": "task", "draws": "calendar", "options": { "range": "week" } }`), a blocks place (`"draws": "blocks"`) or a host's view (`"draws": "view:<name>"`). An item's `id` is its address word, `/places/<id>`, and stays when it is retitled; `aliases` keep an older address landing on it. `pages.order`, `primary`, `first` and `hide` name views by id. In code the same list is `defineApp({ viewItems })`, and `appViews(app)` is the ordered list a nav reads, every kind's list said or derived. `upgradeDocument` gains its first step, from format 1 to 2: each titled lens becomes an item at the address it had, `pages.lists` becomes each kind's list item, a blocks lens that only listed a kind folds into that kind's list and a second lens of the same picture into the first (each answering its old address), and `pages.scene` and `pages.pages` go. Every example app's format-1 declaration upgrades with nothing lost. The edits that make, change and hide lenses act on `views.items`: `add-lens` writes an item (an `id` may be given), `set-lens-hidden`, `set-lens-export` and `set-lens-roles` set a view's or a kind's list's, and `arrange-pages` writes a list's filters, sort, group and what it opens as onto its list item. The example apps, the starters, the scaffold and the skills are written in format 2.
  
  Compatibility: breaking for a host that writes documents or declares lenses in code. A format-2 document that still says `pages.lists`, a lens with a `title`, `pages.scene` or `pages.pages` is refused (`pages-lists-moved`, `lens-is-a-view`, `pages-switch-gone`), as is a kind called `items`, where the views now are (`kind-name-reserved`: rename the kind), and `arrange-pages` no longer takes `scene`, `pages` or `overview`. A stored format-1 document still opens unmigrated: `compileDocument` upgrades it in memory and writes nothing back. To migrate an app, call `upgradeDocument(stored)` from `@graview/core/document` and keep the `document` it returns as one new version authored by the system; it is pure and idempotent, and a format-2 document comes back unchanged. `editDocument` upgrades the document it is handed, so its result is format 2, and says so with `upgraded: 1` and a first sentence in `said`: persist that result as you persist any edit. A document builder writes `views.items` instead of titled `lenses` and `pages.lists`, and names views by id in `pages`. In code, `GraviewApp.viewItems` replaces titled `lenses` and `pages.lists` (`LensDeclaration` has no `title`, `on`, `hidden` or `create`; `PagesArrangement` has no `lists`, `scene` or `pages`); `listSeenBy` and `listRolesOf` take the view items; a view registry's `arrange(pages, items)` takes them as its second argument; `placesFromViews` lost its `scene` option; `sceneTitle()` and `pagesTitle()` are the constants `SCENE_TITLE` and `PAGES_TITLE`. `capabilities().documentFormats` names `graview-document@1` and `graview-document@2`.
- 94e51d4: One menu at the top right, in place of the app menu and the person's menu (HQ feature:f-one-menu-top-right). The bar had two: a chevron beside the app's name that held the scene and the pages, History, a host's rows and the scheme, and the person's letter at the right end that held who you are, a host's own actions, the keeper's ways in, the seats and your settings. Now the bar's right end has one control — the host's mark where the host gives one, else the person — and its menu reads from the nearest thing to the farthest: search first, then This app (its logo and name; the scene and the pages, History, the host's rows about the app, the scheme, the keeper's ways in, the reader's settings), This workspace (the host's rows), and Global (headed by the host's mark: who you are and the seats, then the host's rows, Sign out among them). A section with no rows is not drawn, and the app's name on the left only names the app. What is typed in the menu's search goes to the bar's own Find for this app, never a second search; a host's `search` takes the same words beyond the app. On a phone the same menu opens as a sheet. The control is named for what the menu holds ("Graview Cloud — menu: search, Homeflow, Okafor household and Graview Cloud"), the keyboard lands in the search when it opens, each section is a group a screen reader names by its head, and Escape gives the keyboard back. `OneMenu` stands the whole menu on a host's own bar, as the desk's does, and `menuSections` says which sections a menu draws.
  
  Held by a test of the sections a host hands (`the-one-menu-holds-a-hosts-sections-in-order`) and of a host's rows across them (`a-hosts-rows-are-in-the-one-menus-sections`), and in a browser by `verify chrome` (`oneMenuAtTheTopRightHoldsSearchThenThisAppThisWorkspaceAndGlobal` at a desk's, a tablet's and a phone's width: one control at the bar's end, no second menu, the keyboard in its search first, the sections in order) and `verify screen-reader`.
  
  Compatibility: the JavaScript API — a host's `appMenu` (`AppMenuRow[]`) and `hostActions` (`HostAction[]`) become one `menu: BarMenu` — `{ mark?, search?, app?, workspace?, global? }`, each section `{ label?, rows: MenuRow[] }`, each row `{ label, icon?, href?, target?, onSelect? }`, `mark` `{ icon, label }` and `search` `{ label, onSearch(words) }` — on `mount`, `<Embed>`, the pages' `mount`, `PagesApp`'s `PageContext` and the `Shell`; put rows about the app under `app`, the workspace's under `workspace`, and the person's (account settings, Sign out) under `global`. `handle.setAppMenu` and `handle.setHostActions` become `handle.setMenu`. The person's menu is folded into the one menu's Global: `Profile` and `HostAction` are no longer exported from `@graview/primitives`, and a host's own bar draws `OneMenu` instead. The menu's control is the host's `menu.mark` where given, at the bar's right end, and `[data-testid="app-menu-open"]` for every menu: `profile-button`, `[data-testid="profile"]` and `host-action` are gone (a host's rows are `app-menu-row`), and the `profile` popover leaves `POPOVERS`. Ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged.
- 94e51d4: The edits on an app's views say `views.items`' words, and the format's upgrade loses no titled place. The edits are `add-view` (its `draws` and `of`, as an item says them), `remove-view`, `set-view-hidden`, `set-view-export` and `set-view-roles` (a view by its `title`, and `of` where two share a title), and `set-view` takes a blocks view by its `title`; the place menu's change to a declared view is a `DeclaredViewEdit`, handed to `KeptViews.declared`, and `KeptViewsMay` says `declared` for the views the declaration says. The upgrade from format 1 keeps two lenses that draw the same picture as two views, each at its own address, where it folded the second into the first: which to keep is the owner's, and `view-duplicates-another` names the pair and offers the `remove-view` edit. A blocks lens that only listed a kind still becomes that kind's list, keeping its title and its address; a second such lens of the same kind stays a view, and each fold is named, in `upgradeDocument`'s `folded` and in the first edit's `said`. A view added without `of` says the kinds its bindings name, by the one rule the upgrade writes `of` by. `viewsOfDocument` and `lensViewsOfDocument` read a document of an older format as it upgrades, so a host needs no reader of its own; `upgradeDocument` stays on `@graview/core/document`, since on the main entry it rode into a hosted page's first chunk. `arrange-pages` says when it keeps a `first` named by its title as the view's id. The one menu's section is `BarMenuSection`, so it no longer shares a name with the context menu's `MenuSection`. The composer a page fetches judges a view's block keys in `views.items`, where it read the titled lenses format 2 no longer keeps, so it refuses what the host's check refuses.
  
  Compatibility: breaking for a host that writes edits or tidies declared views, renamed outright with no alias. The edits: `add-lens` is `add-view`, with `lens` now `draws` and `on` now `of`; `remove-lens` is `remove-view`; `set-lens-hidden` is `set-view-hidden`; `set-lens-export` is `set-view-export`; `set-lens-roles` is `set-view-roles`, each with `on` now `of`; `set-view`'s `lens` is `title`. The studio's acts follow them: `remove-lens`, `set-lens-hidden` and `set-lens-export` are `remove-view`, `set-view-hidden` and `set-view-export`, so a studio's derived tools take those names; a studio log replays by its primitives, and an op it kept says the old act's name. An old name is refused as an edit no build knows. No stored thing keeps an edit (a document is stored as a document and an op log replays its primitives), so nothing migrates; a host that keeps edits of its own (a proposal not yet applied) rewrites those names. The place menu: `LensTidyEdit` is `DeclaredViewEdit` (`of` for `on`), `KeptViews.lens` is `KeptViews.declared`, `KeptViewsMay.lenses` is `KeptViewsMay.declared`, `placeTidying` answers `"declared"` for `"lens"`, and `POST /graview/views` takes `{ declared: <edit> }` for `{ lens: <edit> }`; a `RemovedView`'s `lens: true` and its `lens:<title>` name are stored state and stay. `@graview/tools`: `AddLensEdit` is `AddViewEdit` and `RemoveLensEdit` is `RemoveViewEdit` (`draws` and `of`), and `KeptLensEdit` is `KeptViewEdit`. `@graview/primitives` and `@graview/embed`: the bar menu's `MenuSection` is `BarMenuSection` and `MenuSectionKey` is `BarMenuSectionKey`. The format-2 upgrade no longer folds a lens into another of the same picture, so an app moved by it keeps both titled views and their addresses, where a build before this one left one with the other's id as its alias. New: `Upgraded.folded` (each fold's `title`, the list it is now, its `kind`, and whether the list took its title and its old address still lands), and `FoldedView` and `UpgradeNotes` on `@graview/core/document`; `viewsOfDocument` and `lensViewsOfDocument` answer a format-1 document's views where they answered none.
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
  - @graview/tools@0.3.0
  - @graview/layout@0.3.0
  - @graview/render@0.3.0

## 0.2.46

### Patch Changes

- Updated dependencies [1ca1cc1]
- Updated dependencies [7e951d3]
  - @graview/core@0.2.46
  - @graview/tools@0.2.46
  - @graview/layout@0.2.46
  - @graview/render@0.2.46

## 0.2.45

### Patch Changes

- a746c6f: A seat can be served bounded by another seat's sight, so an owner can view the app as a member without being shown what is kept from the owner. A host hands the member's principal with `boundBy` set to the owner's, and that seat is served only what both see: a record when both seats see it, a field kept when either seat keeps it, and a field naming a record either may not see cleared, or the record withheld where it cannot be without it. Every surface a seat is served by holds to it as the app moves: the graph and the snapshot, the log, an act's answer, the problems and the findings, Find and a name, who made and touched a record, the seat bindings, what a view is told is kept from it, another app's linked records, the live socket, a poll, the state and the export, and what the hub says of the app's shape. The bounded view is kept apart from the member's own, runs no act, proposes none, keeps or reads none of the member's subscriptions, tellings or views, and is shown to nobody as somebody here. Whether anything the member alone would see was left out is said yes or no and nothing more: `leftOut(store, principal)` on the host, `leftOut: true` on the wire, and `servedLeftOut(store)` on the page.
  
  Compatibility: adds `Principal.boundBy`, which a host sets on the principal its `seatOf` returns; a principal without it is served as before. A host's `seatKey` is not asked for a bounded seat's socket, which keeps the principal itself. Adds `leftOut` on `@graview/core/seat`, `servedLeftOut`, `isBounded`, `seatsOf` and `unbounded` on `@graview/core`, `LinkedViewer.boundBy`, the `x-graview-within` and `x-graview-for-within` seat headers a host that trusts seat headers reads, and an optional `leftOut` on the live protocol's welcome, state and `ops` messages and on a poll's answer, which a client before it ignores. Ops, stored formats and the declaration are unchanged.
- Updated dependencies [a40a8c0]
- Updated dependencies [a746c6f]
- Updated dependencies [75f4276]
- Updated dependencies [ab97581]
- Updated dependencies [366b5b1]
- Updated dependencies [1ed174f]
- Updated dependencies [7e33c23]
  - @graview/core@0.2.45
  - @graview/tools@0.2.45
  - @graview/layout@0.2.45
  - @graview/render@0.2.45

## 0.2.44

### Patch Changes

- Updated dependencies [d8a5fc8]
- Updated dependencies [d30c0e1]
  - @graview/core@0.2.44
  - @graview/layout@0.2.44
  - @graview/render@0.2.44
  - @graview/tools@0.2.44

## 0.2.43

### Patch Changes

- Updated dependencies [da32055]
- Updated dependencies [5b9f2f9]
- Updated dependencies [3482a92]
- Updated dependencies [2d892d0]
  - @graview/core@0.2.43
  - @graview/layout@0.2.43
  - @graview/render@0.2.43
  - @graview/tools@0.2.43

## 0.2.42

### Patch Changes

- Updated dependencies [8cd4847]
- Updated dependencies [6923089]
- Updated dependencies [3179389]
- Updated dependencies [a24d570]
  - @graview/core@0.2.42
  - @graview/tools@0.2.42
  - @graview/layout@0.2.42
  - @graview/render@0.2.42

## 0.2.41

### Patch Changes

- 4b08b59: Graview keeps running on Node 22: every package still asks for Node 22.22 or later, and `graview doctor` and `graview create` (and so `npm create graview`) say once, on Node older than 24, that Graview will need Node 24 from its first version after March 1, 2027. A project `graview create` writes takes vite 7 and vitest 4 where the npm that installs it can (npm 11 and later, which Node 24 ships, and pnpm), and a fresh one's `npm audit` then reports nothing; under npm 10, the npm Node 22 ships, which stops with "Cannot read properties of null (reading 'edgesOut')" installing vitest 4, it takes vite 5 and vitest 2 as before. The pair is chosen once, when the project is made, so a project on vitest 4 is installed with npm 11 or pnpm afterwards too. Its CI runs on Node 24. The framework's tests, packages and scaffold run on Node 22.22.0 and 24.
  
  Compatibility: Graview still needs Node 22.22 or later, as before; Node 24 will be required from the first version after March 1, 2027, and `graview doctor` and `graview create` say so on older Node. A new project takes vite 7 and vitest 4 unless npm 10 installs it; a project made before keeps its own vite and vitest until it moves them. Nothing in the framework's entries, the wire or a stored format changes.
- Updated dependencies [5a66f08]
- Updated dependencies [df257c8]
- Updated dependencies [d73a547]
- Updated dependencies [f8bcf6f]
- Updated dependencies [979e1cd]
- Updated dependencies [f306b12]
- Updated dependencies [4b08b59]
- Updated dependencies [5f3d437]
  - @graview/core@0.2.41
  - @graview/layout@0.2.41
  - @graview/render@0.2.41
  - @graview/tools@0.2.41

## 0.2.40

### Patch Changes

- Updated dependencies [c09b726]
- Updated dependencies [c90ff05]
- Updated dependencies [839ce83]
  - @graview/core@0.2.40
  - @graview/tools@0.2.40
  - @graview/layout@0.2.40
  - @graview/render@0.2.40

## 0.2.39

### Patch Changes

- 8fdfe22: Escape out of editing a message leaves the keyboard on the message, not on its Reply button. The message put the keyboard back on itself a frame after its edit field closed, and the rule that keeps the keyboard off `<body>` (`useTheKeyboardLandsSomewhere`), asked for a frame by an Enter a moment before, could come due in the same frame first, find the keyboard on nothing and land it on the message's first control. Now the message lands it in the same commit that closes the field, on its own element rather than the first element in the document with its id, and the rule asks after a frame rather than in it, so a surface that lands the keyboard itself in that frame goes first. Held by a unit test of react (`the-keyboard-always-lands-somewhere`, "lets a surface's own landing in the same frame go first") and by the rooms harness's `keyboardOnly`.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, derived tool names and input schemas, and the JavaScript API — unchanged. Where nothing else moves the keyboard, the rule lands it where it did before, a task later.
- Updated dependencies [5ce991a]
- Updated dependencies [004dff0]
- Updated dependencies [8869ed0]
- Updated dependencies [6a062a3]
  - @graview/core@0.2.39
  - @graview/tools@0.2.39
  - @graview/layout@0.2.39
  - @graview/render@0.2.39

## 0.2.38

### Patch Changes

- 14e7cfe: People present a deck together. Someone presenting a view whose manifest says `present: true` can press Lead; everybody else presenting the same view is told who leads and can press Follow, and their deck then stays on the lead's slide and build step as the lead presses the arrow keys. A follower who steps themselves or leaves the deck stops following, as they do when the lead stops leading, and Follow brings them back to the lead's slide. Anybody with edit access (a seat that may take any of the app's acts) can take the lead over, and the one it was taken from follows the new lead; a seat without edit access can follow but is not offered the lead, and a host drops its claim to it. Where somebody stands in a deck rides their presence and is never kept: no act, no undo and no line in history. A view names a slide with `data-slide="name"` — a record's id exactly, or fixed words, never a record's own words — and a follower's deck finds the lead's slide by that name, so a follower whose role hides some slides lands on the same one; on a slide their deck does not have, they stay where they are and are told the lead is on a slide not shown to them, and nothing of that slide is sent to them. A view marks build steps with `data-build`, speaker notes with `data-notes` and a slide's planned minutes with `data-minutes`. Notes are drawn nowhere in the view, but they are in every viewer's page, so they are no place for what the audience may not read. The deck's Presenter view button opens the same place in a second window that shows the slide, the next slide, the notes, a timer shared from the lead, and the pace against the planned minutes, and stays in step with the deck both ways. The `graview-view-links` skill names an example of a talk presented together.
  
  Compatibility: `Presence` gains `deck` (`PresenceDeck`), compared by `samePresence`; `@graview/core` adds `deckLead`, `deckOf` and `mayLeadDeck`. `presenceFrom` takes a fifth argument, `mayLead`: unsaid, a client's claim to lead is dropped, so a host that builds presence with it passes `mayLeadDeck(store, seat)` to let editors lead. `deckOf` drops a claim to lead dated more than `LEAD_AHEAD_MS` (30 s) past the host's clock. `presenceSeenBy` and `whoFor` say a slide named for a record the reader may not see as `key: ""`. A presenter view keeps a tab session of its own (`tabSession`, by its window's name). The provider's context gains `sayDeck`, and `@graview/react` adds `PresenceContext`, the presence of the provider that carries the channel. `Presenting` takes the view's `name`. A host whose presence channel drops fields it does not know carries no lead until it passes `deck` through.
- Updated dependencies [ba159cf]
- Updated dependencies [d089d62]
- Updated dependencies [017e9cd]
- Updated dependencies [7737eac]
- Updated dependencies [4c3b66a]
- Updated dependencies [14e7cfe]
  - @graview/core@0.2.38
  - @graview/tools@0.2.38
  - @graview/layout@0.2.38
  - @graview/render@0.2.38

## 0.2.37

### Patch Changes

- Updated dependencies [d04e0e3]
- Updated dependencies [d12fa45]
- Updated dependencies [d1d88b6]
  - @graview/core@0.2.37
  - @graview/layout@0.2.37
  - @graview/render@0.2.37
  - @graview/tools@0.2.37

## 0.2.36

### Patch Changes

- Updated dependencies [aa141b4]
- Updated dependencies [0b1e0d7]
  - @graview/core@0.2.36
  - @graview/layout@0.2.36
  - @graview/render@0.2.36
  - @graview/tools@0.2.36

## 0.2.35

### Patch Changes

- Updated dependencies [1f4ccbe]
- Updated dependencies [c806daa]
- Updated dependencies [df98ac7]
- Updated dependencies [198106f]
- Updated dependencies [fa54a79]
  - @graview/core@0.2.35
  - @graview/tools@0.2.35
  - @graview/layout@0.2.35
  - @graview/render@0.2.35

## 0.2.34

### Patch Changes

- Updated dependencies [101e757]
- Updated dependencies [5d885b6]
  - @graview/core@0.2.34
  - @graview/layout@0.2.34
  - @graview/render@0.2.34
  - @graview/tools@0.2.34

## 0.2.33

### Patch Changes

- Updated dependencies [3b6f5f4]
  - @graview/core@0.2.33
  - @graview/layout@0.2.33
  - @graview/render@0.2.33
  - @graview/tools@0.2.33

## 0.2.32

### Patch Changes

- Updated dependencies [b0557e0]
- Updated dependencies [c5aca39]
- Updated dependencies [518be1b]
- Updated dependencies [518be1b]
  - @graview/core@0.2.32
  - @graview/layout@0.2.32
  - @graview/render@0.2.32
  - @graview/tools@0.2.32

## 0.2.31

### Patch Changes

- d3defef: A place and a view say which roles see them, a change to who may do and see what says which views it breaks, and a deck drawn as a view presents full screen. A view attached to a kind a seat could see was drawn for that seat, so a client-facing app showed its clients the views written for its team unless each view blanked itself in its own code. A declared lens and a view's manifest (a script view's and a frame view's) now take `roles`, the roles drawn it, `"visitor"` among them for somebody who never joined: a seat holding none of them is not drawn it, is not offered it in the bar, the gallery, Find or the home, and is told nothing of it; an address that names it lands as one the app does not have, and what the kind drew before stands in a view's place. It holds on the pages, the scene and an embed's picture face (the registry a seat is drawn, `viewsSeenBy`), on the static page (`renderPlace`, `renderSite`), in `describe_place` and in what the hub says of an app's places, and `placesOf` lists for one seat where it is handed a `principal`. The `add-lens` edit takes `roles`. `graview check` refuses a roles list naming a role the app does not declare (`place-role-undeclared`, `place-roles-shape`), as `add-lens` does, and a host refuses such a view's manifest. A change to the policy or the people, edited with the host's views handed (`editDocument`, `composeAppChange`), says in its preview each view by name that loses an act it calls or a kind it reads, and for which roles (`policyBreaks`); the checker handed the host's views (`checkApp(app, { views })`) says a view whose act no seat it is drawn for may run (`view-act-refused`) or whose kind none is shown (`view-kind-unseen`), and `viewsRefusedByPolicy` and `viewsPolicyBreaks` (`@graview/core/revisions`) say the same to a host. A view whose manifest says `present: true` opens its place full screen, over the bar and the place's chrome, one slide at a time, each element it marks `data-slide`: ArrowRight, ArrowDown and PageDown step on, ArrowLeft, ArrowUp and PageUp back, Home and End to the ends, and Escape leaves with the keyboard on Present, which opens it again; the keyboard on something in a slide stepped away from goes to the deck. Held by unit tests of the core and the pages (`places-and-views-said-by-role`, `a-seat-is-drawn-only-the-places-and-views-its-role-sees`, `a-policy-change-names-the-views-it-breaks`) and by `verify-present` (`aViewPresentsFullScreenAndStepsWithTheKeys`, `aViewSaidForARoleIsDrawnOnlyForIt`). A hosted page carries 3.1 KB more up front (2,866 / 1,000 B minified and gzipped, measured against main), and 3.2 KB more handed a compiled app (2,968 / 1,034 B).
  
  Compatibility: additive. A lens's `roles`, a view manifest's `roles` and `present`, `ViewMeta.roles` and the `roles` a registration, a place, a home and a `HostView` carry are new, in the declaration and the document format; without them every seat is drawn what it was. `seesByRole`, `viewsSeenBy`, `roleSeatKey`, `declaredRolesOf`, `rolesListFindings` and `VISITOR_SEAT` are new on `@graview/core`, `placeRolesFindings` on `/check`, `viewsRefusedByPolicy` and `viewsPolicyBreaks` on `/revisions`; `placesOf` takes a `principal`, `composeAppChange` takes `views`, an edit's outcome may carry `policyBreaks`, and a place in a hub's kept shape may carry `roles`. Four check finding codes are new. The wire, stored formats, ops and primitives, and derived tool names and input schemas are unchanged.
- Updated dependencies [d3defef]
  - @graview/core@0.2.31
  - @graview/tools@0.2.31
  - @graview/layout@0.2.31
  - @graview/render@0.2.31

## 0.2.30

### Patch Changes

- Updated dependencies [cebdb2d]
  - @graview/core@0.2.30
  - @graview/tools@0.2.30
  - @graview/layout@0.2.30
  - @graview/render@0.2.30

## 0.2.29

### Patch Changes

- 08b2b67: A frame view can span the window, draw its own heading and leave off the add form, as a script view can. A view drawn in a sandboxed frame stood only in the page's column, under its place's title, count and list link, and over the kind's add form, while a script view could say `bleed: "full"` and `heading: "own"`. `guestView` now takes `bleed`, `heading` and `create`, and sets the same marks a script view's manifest sets, so the pages face honors both kinds of view the same way. A host that keeps a frame view by a manifest registers it with `registerFrameView(views, { url, manifest })` (`@graview/guest/host`): `attach` is a kind or `"home"`, so a frame view can be the home's body too. `checkFrameView` (`@graview/guest/host/views`) judges that manifest in the same sentences as `checkManifest`. A script view's manifest and a frame view's both take `create: false`, the word a lens uses: the view's place ends with none of its kind's add forms, and the kind's list and the bar still offer them. Only a view that is a place, with a title and cardinality many, may say it. A template's `frameViews` take `bleed`, `heading`, `create` and `flows`, and `graview check` on a template refuses `heading`, `create` or `flows: false` on a frame view that is not a place.
  
  Compatibility: additive. `GuestViewOptions.bleed`, `.heading` and `.create`, `WorkerViewManifest.create`, `registerFrameView`, `checkFrameView`, `placeProblems`, `markViewPlace` (`@graview/react`) and the `FrameViewManifest`, `FrameViewDefinition` and `ViewPlaceMarks` types are new; a view that says none of them is drawn as before.
- Updated dependencies [08b2b67]
- Updated dependencies [08b2b67]
- Updated dependencies [08b2b67]
  - @graview/core@0.2.29
  - @graview/tools@0.2.29
  - @graview/layout@0.2.29
  - @graview/render@0.2.29

## 0.2.28

### Patch Changes

- 20e04c0: Security and reliability fixes. An AI conversation shared with the app's editors is read by the app's members who hold an editor role, and by whoever asked it. A person signed in on a shared link who is not a member (`Principal.linkVisitor`) is not one of the app's editors for it, whatever role the link gives them. This holds on the store, through the seat headers and on a page handed the whole graph alike: the list of conversations, a record's threads, its touchpoints, Activity, an agent's `list_conversations` and the counts on a record. An agent reads with the roles it acts with, bounded by its person's. A conversation shared with everybody is read by everybody. `mayReadShared` on `@graview/core/rooms` says whether a reader is shown one, and `talkSeenBy` leaves out what it does not show. Held by unit tests of the core, ship, tools and the pages (`a-conversation-shared-with-editors-is-read-by-members`).
  
  Compatibility: a host sets `linkVisitor` on a principal signed in on a link who is not a member, as 0.2.26 asks; a principal with `linkVisitor`, or a visitor, is served a conversation shared with the app's editors only where it asked it. `talkSeenBy` leaves out a conversation shared with the app's editors for a reader who is neither its asker nor a member holding an editor role. `mayReadToOwners` and `mayReadShared` read an agent's roles bounded by its person's. `mayReadShared` is new on `@graview/core/rooms`; `interactionsOf` on `@graview/core/catalog` takes an optional reader (`{ principal, policy }`) and, handed one, reads back only what that reader may read. The wire, stored formats, ops and primitives, derived tool names and input schemas, the declaration and check finding codes are unchanged.
- Updated dependencies [20e04c0]
- Updated dependencies [06fbcb7]
  - @graview/core@0.2.28
  - @graview/tools@0.2.28
  - @graview/layout@0.2.28
  - @graview/render@0.2.28

## 0.2.27

### Patch Changes

- Updated dependencies [86d3444]
  - @graview/core@0.2.27
  - @graview/layout@0.2.27
  - @graview/render@0.2.27
  - @graview/tools@0.2.27

## 0.2.26

### Patch Changes

- Updated dependencies [19905a4]
  - @graview/core@0.2.26
  - @graview/layout@0.2.26
  - @graview/render@0.2.26
  - @graview/tools@0.2.26

## 0.2.25

### Patch Changes

- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
  - @graview/core@0.2.25
  - @graview/tools@0.2.25
  - @graview/layout@0.2.25
  - @graview/render@0.2.25

## 0.2.24

### Patch Changes

- e34d509: Security and reliability fixes for Talk's requests from signed-out visitors: each visitor's requests are kept as their own. A request a visitor sends the owners is kept under the one visitor the host names (`Principal.visitorKey`), as `visitor~<key>` (`visitorAskerOf` on `@graview/core`). The host makes the key where it forms the seat, as an id that grants nothing: `visitorKeyOf(secret, scope?)` on `@graview/ship` and `@graview/ship/runtime` digests what only the host and the visitor hold, so a page compares the key it is handed and never works one out. The seat headers carry a seat no one person holds and its visitor (`x-graview-visitor`, and `x-graview-for-visitor` for the person an agent acts for, each `<flags>:<key>`), so a store reached through them keeps each visitor's own as a store on the page does. Each visitor is served their own conversations with the owners and the owners' answers in them, and the app's owners, the people who joined it, every one; a visitor edits, removes or answers only what they said. A shared seat that names no visitor is asked to sign in ("Sign in to send the owners a request.", `SIGN_IN_TO_ASK` on `@graview/core/rooms`). A visitor's conversations with the AI, their counts on a record and in the city, their seat turns and their entries in Activity read the same key. A page handed the whole graph reads who the reader is in talk with `talkSeatOf(principal)` and `askerSeenAs(seat)` on `@graview/core/rooms`, and `mayEdit` and `mayRemove` take that seat; `talkCountsOf` and `useTalkCounts` take the principal as an optional last argument. A store keeps what it served for a bounded number of visitors at once. A hosted page carries 1.5 KB more up front (1,455 / 614 B minified and gzipped, measured against main), the same handed a compiled app. Held by unit tests of the core (`each-signed-out-visitor-keeps-their-own-requests`) and of ship (`a-served-store-keeps-each-visitors-requests-as-their-own`).
  
  Compatibility: the wire — additive: two seat headers, read only where the host trusts the seat headers and ignored by a build before; a request to the owners from a shared seat with no `visitorKey` is refused `forbidden` in the words above. Stored formats — additive: a visitor's message keeps `asker` as `visitor~<key>`, a value the field could already hold. Ops and primitives, derived tool names and input schemas, the declaration and check finding codes — unchanged. What Graview Cloud does: pass `visitorKey` on the shared seat for every signed-out visitor who may send the owners a request, made with `visitorKeyOf` from the visitor's cookie where it forms the seat (it passes one already for advisory votes).
- Updated dependencies [e25a4a5]
- Updated dependencies [e34d509]
- Updated dependencies [e34d509]
  - @graview/core@0.2.24
  - @graview/tools@0.2.24
  - @graview/layout@0.2.24
  - @graview/render@0.2.24

## 0.2.23

### Patch Changes

- Updated dependencies [55537db]
- Updated dependencies [32b799a]
  - @graview/core@0.2.23
  - @graview/tools@0.2.23
  - @graview/layout@0.2.23
  - @graview/render@0.2.23

## 0.2.22

### Patch Changes

- Updated dependencies [7dea9c3]
  - @graview/core@0.2.22
  - @graview/layout@0.2.22
  - @graview/render@0.2.22
  - @graview/tools@0.2.22

## 0.2.21

### Patch Changes

- Updated dependencies [af762ed]
- Updated dependencies [41ac5b6]
  - @graview/core@0.2.21
  - @graview/tools@0.2.21
  - @graview/layout@0.2.21
  - @graview/render@0.2.21

## 0.2.20

### Patch Changes

- Updated dependencies [078d3d1]
- Updated dependencies [078d3d1]
  - @graview/core@0.2.20
  - @graview/tools@0.2.20
  - @graview/layout@0.2.20
  - @graview/render@0.2.20

## 0.2.19

### Patch Changes

- Updated dependencies [d6442ae]
- Updated dependencies [2dd0ffa]
- Updated dependencies [d6442ae]
- Updated dependencies [d6442ae]
  - @graview/core@0.2.19
  - @graview/tools@0.2.19
  - @graview/layout@0.2.19
  - @graview/render@0.2.19

## 0.2.18

### Patch Changes

- fcd8d11: Every conversation with the app's AI is kept in the app's graph, private to whoever asked it. What a person asks the inline AI (the quick ask), what they say to the seat and what they ask "Better UI", and what the AI said back, were kept by the page or by the host beside the graph (`HostAi.interactions`); now they are records of the framework's `message` kind, in every app whether or not it declares rooms (Graview HQ feature:f-conversations-in-the-graph).
  
  - **The framework's rooms.** `defineApp` and a compiled document fold the `message` kind into every app with two rooms of the framework's own, `~asks` (the quick ask and the seat) and `~design` (Better UI), and three acts: `keep-ai-turn` keeps a finished turn as two messages, the person's words as theirs and the answer as the AI's (`authorKind: "agent"`); `settle-ai-turn` says what became of what it offered; `share-conversation` shares the conversation with the app's editors (the roles granted every act) or everybody, or keeps it to its asker again. A conversation is a thread: its first message opens it, every later one replies to it (`replyTo`), and it is `about` the record it was pointed at, or nothing (a place, a list, the app). The AI's message carries the interaction (`interaction`, `outcome`, `batches`, and the whole `AiInteraction` as `entry`). `frameworkRoomTitle(room)` on `@graview/core/rooms` names them "Questions to the AI" and "Design changes"; `isFrameworkRoom`, `ASKS_ROOM`, `DESIGN_ROOM`, `FRAMEWORK_ROOMS` and `AI_ROOM_ACTS` are there too. The acts are kept off an app's act lists and an agent's tools (`isAiRoomAct`); messages stay off lists, districts and Activity's rows. Only a finished turn is kept, and only by the app's AI acting for a signed-in person (`keep-ai-turn` and `settle-ai-turn` refuse a person's own call): streamed words never become ops, and a page nobody is signed in to keeps its conversations as before, on the page or with the host.
  - **Private by default.** A conversation in the framework's rooms is seen only by its asker, through a new sight (`Sight.mine`: only the records whose field names the seat). Nobody else sees it — an app's owner included — until its asker shares it, and shared it is seen only by those who may see the record it is about. An app that declared no policy is given one that grants and shows everything else as before.
  - **One source.** `AiInteraction` stays the shape Activity draws, read back from the AI's messages (`interactionsOf`, and `interactionTurn` for the act that keeps one, on `@graview/core/catalog`). The page's AI desk writes each turn as the app's AI acting for the person, so it is never on the person's Undo, and reads Activity's entries back from the graph as they see it, again when another seat sits down (`AiDesk.reseat`). `AiInteraction` gains `follows` (the interaction it goes on from) and `thread`. A follow-up on the quick ask's card, and every later ask of one Better UI panel, is a reply in the same conversation; Activity's "Continue" reopens a quick ask's conversation, its last turn drawn above the field. The seat's finished turns are kept the same way and read back when it opens empty (`createSeatTalk(app, { keep, restore })`, `AiDesk.keepSeatTurn`, `AiDesk.seatTurns`). An agent reads its own past conversations with the read tool `list_conversations`; somebody else's shared words come as untrusted text.
  - **The checker and describe.** `graview check` refuses a room of the app's own named with `~` (`room-id-reserved`), an act named like the framework's (`ai-act-taken`), and warns of an app's own `message` kind, which leaves its conversations on the page (`ai-room-kind-taken`). `graview describe` says where the conversations are kept and who sees them. An app that declares no room is checked as it was declared.
  
  Who may record what became of an AI turn is tightened: only the app's AI acting for whoever asked keeps or settles a turn, an interaction kept once is settled after rather than kept again, and Activity reads an interaction back as its asker's alone. A conversation with the AI is listed in its asker's Conversations place (titled "Questions to the AI" or "Design changes"), under its record's page and on the record's talk badge for them alone until it is shared, in an app that declares no room too. Held by unit tests (`every-conversation-with-the-ai-is-kept-in-the-graph`, `the-ai-desk-keeps-every-conversation-in-the-graph`, `an-agent-reads-its-own-conversations-with-the-ai`, `a-reply-folds-under-the-message-it-answers`). With replies and the Conversations place, a hosted page carries 9.7 KB more up front (9,894 / 3,336 bytes: the framework's rooms and acts folded into every app, the desk that keeps them, the place that lists them, and a seat's view that judges each record and link once a moment), 9.7 KB handed a compiled app (9,911 / 3,316), and about 9 KB more before its scene face draws; the pages face alone 4,310 / 1,794 bytes, every face 30,286 / 10,734, the embed with the studio handed in 14,760 / 5,358, the guest host 188–234 bytes, and Cloud's worker 17,615 bytes. What keeps and reads a conversation is fetched with the inline AI, never up front.
  
  Compatibility: the declaration — every app's schema has the `message` kind, and its acts and policy the framework's for it, as an app with rooms had; `toDocument` gives the declaration back without them, and an app with no policy is given one that grants and shows everything else to everybody, so `app.policy` is no longer undefined and `store.seenBy(principal)` is a view of its own for each seat; a kind of the app's own called `message` keeps its conversations off the graph. Derived tool names and input schemas — the read tool `list_conversations` is added; the three acts are no tool. The check finding codes — `room-id-reserved`, `ai-act-taken` and `ai-room-kind-taken` are added. Ops and primitives, stored formats and the wire — additive: the message records are ordinary ops of a kind every app has. What a host does: `HostAi.interactions.keep` is now called only where the graph cannot keep a conversation (an app's own `message` kind, a store opened without the framework's acts), and `load` is still asked once, for entries kept before; what Graview Cloud stored there can stay as history. A host serving a seat judges the new sight with the rest; an owner's page no longer sees another person's conversations with the AI.
- Updated dependencies [8a42929]
- Updated dependencies [8a42929]
  - @graview/core@0.2.18
  - @graview/layout@0.2.18
  - @graview/render@0.2.18
  - @graview/tools@0.2.18

## 0.2.17

### Patch Changes

- Updated dependencies [1e43396]
- Updated dependencies [64c3dac]
- Updated dependencies [26dc3d1]
  - @graview/core@0.2.17
  - @graview/layout@0.2.17
  - @graview/render@0.2.17
  - @graview/tools@0.2.17

## 0.2.16

### Patch Changes

- 6324b60: A page drawn by a view of the app's own stands at once when a person goes back to it. The view was taken down as its page was left and drawn again from nothing on the return: a new worker, what it keeps for its viewer (`graview.mine`) asked of the host again, a frame loaded again, with the page blank meanwhile. What it drew is now kept for the visit and put back as its page comes, before the page is painted, with what the person typed and where it was scrolled; what changed meanwhile is drawn in place, and a press made before that is drawn waits for it, and is applied only where the control still asks for the same thing. The page's provider keeps at most six, for five minutes after each page was left, in memory alone, for the one store and seat they were drawn for, and lets them go as the store, the seat, the registry or being signed in changes, where a view fails, and where a record one shows is no longer its seat's to see. While its page is away a view asks for no act, keeps no value and goes nowhere. A frame guest is kept where its host says it may be (`guestView({ keeps: true })`, since its document runs on out of sight) and the browser can move a frame without loading it (`Element.moveBefore`: Chrome 133, Firefox 144) and drawn anew elsewhere, as before. Drafts, previews on the Scene, rows and cards are never kept: a face says which view is its page's own (`PageOfItsOwn`). A view drawn again is also first drawn with what it was last known to keep for that viewer, and is pushed what the host says instead when it answers. `WorkerView` and `GuestFrame` gain `rest` and `wake`, for a host that mounts views by hand.
  
  Compatibility: ops and primitives, stored formats, the wire, derived tool names and input schemas, and the declaration and check finding codes — unchanged. What Graview Cloud does: nothing to call for a worker view's return. For a frame's, pass `keeps: true` to `guestView` for the frames it is content to have run on out of sight for up to five minutes. A view is kept for as long as its definition, its store and its seat are the same objects, so hand the views registry and the principal as they were across navigations. To shorten a first visit, ask for a view's code ahead of it (the `worker` function may answer from a fetch begun when the page was idle) and answer `viewerState.read` from values read with the page: a view's first draw waits for both.
- 45dc766: A page drawn by a view of the app's own comes sooner on its first visit. Where a pointer rests on a link or one of the bar's places, a finger or a pointer goes down on it, or the keyboard comes to it, the view's code, the host's halves that draw it and what it keeps for its viewer (`viewerState.read`) are fetched as the visit would fetch them, so the page waits only for its worker to start and draw; and once the page is idle, the code alone of the first four of the app's places. Each view once, at most 24 a page; none for a seat that sees nothing the view reads or is not offered the place; none where the browser says to save data or the connection is 2G. No worker is started, no record read and no act asked ahead. What a view keeps for its viewer is asked of the host once for every drawing of it that wants it at the same moment, and once for a visit asked ahead; it is forgotten as the seat, the store, the registry or being signed in changes; and a view gone back to asks again, and is pushed only what moved. A frame guest's host half is fetched ahead, its document never.
  
  Compatibility: ops and primitives, stored formats, the wire, derived tool names and input schemas, and the declaration and check finding codes — unchanged. What Graview Cloud does: nothing to call. `worker` functions and `viewerState.read` may be asked up to some ten seconds before the page that uses them, and once for a visit that is then not made; both must answer for the seat the page is signed in as, as they do now. Keep `viewerState` one object across navigations.
- df14e55: The opening screen lifts when the page has drawn, not when the one face arrives. With `sceneUnderPages` the page and its view were painted within a second and `data-graview-drawn`, which waits for the one face under the page, only once that came; the opening screen stood over a whole page meanwhile, for seconds on a slow network. The embed's root now also says `data-graview-painted` (`PAINTED_ATTRIBUTE` on `@graview/embed` and `@graview/embed/pages`): everything a place waits for before it is said drawn — its views, frame guests, fonts and images, and nothing moving — except the parts that stand under the page, and never for time alone. `@graview/pages/splash` lifts on it. Over a page that holds a frame the screen waits for the face where the browser cannot move a frame without loading it again. A page opened at the city waits for the face and its city, and is not held up by the city's own frame loop, which keeps `data-graview-drawn` waiting out its ten seconds. The screen also lifted on an alert with nothing said in it, and the embed's own live region for notices is one from its first commit, so over an embed it could lift onto an empty page; it lifts now only on an alert that says something. `lazyPart` takes `{ under: true }`, for a part the page is whole without.
  
  Compatibility: additive. `data-graview-drawn` and `onDrawn` mean what they meant, and a picture still waits for them; an opening screen still lifts on `data-graview-drawn` alone, so it lifts over a page built before this one. A host that puts an empty `role="alert"` on the page to take the screen away says words in it, or one of the marks.
- 59c67ba: The pages face says its problem count as soon as the bar's panes arrive, and its bar holds still as they do. The bell's part suspended, and React holds a suspended part's reveal back up to 300 ms after the last fallback it showed, so the bell came to a bar a person was already reading and pushed Find along the row. A lazy module's part may now say what stands in its place until it arrives (`part(draw, { meanwhile })`), and then never suspends: the bell's room is kept from the first draw and the bell drawn in it the moment it is here, and so are the count of the suggestions that wait and the way back after a change.
  
  Compatibility: unchanged; `meanwhile` is a new option of `LazyPartOptions`.
- Updated dependencies [557dc4c]
- Updated dependencies [9b13232]
- Updated dependencies [d3a3920]
  - @graview/core@0.2.16
  - @graview/layout@0.2.16
  - @graview/render@0.2.16
  - @graview/tools@0.2.16

## 0.2.15

### Patch Changes

- @graview/core@0.2.15
  - @graview/layout@0.2.15
  - @graview/render@0.2.15
  - @graview/tools@0.2.15

## 0.2.14

### Patch Changes

- 71f197c: A right-click or a long press inside a worker view opens the menu about the record under the pointer, and the menu's first frames give the keyboard back, ask the Fast slot at the press and tell each showing once. A worker view draws in a shadow root, so a face saw only the view's region under a press: the menu, its Suggested rows, its AI section and the hover chip were about the whole view wherever the pointer was.
  
  - The record under a press inside a worker view is found from the boxes the view's host measured and judged of it (`@graview/core/record-boxes`: each a record the view was handed that this seat may see), with `recordBoxAt` and, on `@graview/react/drawing`, `recordInView` and `outOfViews`. A right-click, a long press, Shift+F10 on a card, a resting pointer and the hover chip (followed from card to card by the pointer's moves, since over and out inside one shadow root never reach the page) are about that record on the pages face and the scene, and the menu is headed with its name; a press on the view's own ground stays about the place. A card the view marks for a record its host did not judge it drew is not taken on the view's word.
  - The hover chip stands beside the record the pointer rests on: to its right, level with it, where the window has room, else just below it, else just above it, and off the other records the view drew beside it (`chipPlace`). Inside a worker view it is placed by the box the view's host judged for the record, allowing for the page's scroll and scale (`recordBoxesOnPage` on `@graview/react/drawing`). It stood above the record's right edge, over the heading drawn above it.
  - Where the Fast slot was asked on a rest and was not sure enough of anything for a chip, a faint, unpressable "Nothing sure here · right-click for more" stands there instead, so a rest is never met by nothing; no pick under the chip's confidence is shown.
  - Escape pressed as a menu opens on a pick inside a card (a task on a day's clock) gives the keyboard back to the pick, never `<body>`.
  - The Suggested rows are worked out at the right button's press, or a finger held on its way to a long press, and the Fast slot is asked for their order then (`prepareSuggested`, `askSuggested`); the menu takes that call up as it draws rather than asking again. `useMenuPrepare` returns the sections it got ready.
  - Words typed in the menu, which stand the AI section down, no longer make its picks a second showing told to the host (`HostAi.onPickOutcome`): a section hidden while its menu stays open is told once, as the menu goes.
  - A Fast-only quick ask offers Find, and says Find can look (`FIND_CAN_LOOK`), only on a page with a Find box.
  - The first look's "N of M" counts the hints it shows: the menu's hint is not counted where no record is drawn.
  
  Held by unit tests of the pages (`a-right-click-inside-a-worker-view-is-about-the-record-under-the-pointer`, `the-suggested-rows-are-asked-at-the-press-and-each-showing-is-told-once`), the primitives (`a-hover-chip-stands-beside-the-record-it-is-about`, `escape-in-the-menus-first-frame-gives-the-keyboard-back`, `the-quick-ask-answers-beside-what-is-selected`) and the embed (`a-first-look-points-at-the-apps-own-controls-once`), by the `guest` harness's taps transport (a right-click on a threat card in a worker view, and a long press on one on a phone, open the menu about that threat) and by the `inline-ai` harness (`escapeInTheMenusFirstFrameGivesTheKeyboardBack`, with no wait before Escape).
  
  Compatibility: Host APIs — additive: `recordBoxAt` on `@graview/core/record-boxes`, `recordInView`, `recordBoxesOnPage`, `outOfViews`, `RecordInView` and `BoxOnPage` on `@graview/react` and `@graview/react/drawing`, and `FIND_CAN_LOOK` on `@graview/tools` and `@graview/tools/inline-ai`; `useMenuPrepare`'s function now returns the sections it got ready, where it returned nothing. Behavior a host may notice — a menu opened inside a worker view is about the card under the pointer, its `MenuTarget.on` that record's id and its heading the record's name, where it was about the view's place; the Suggested rows' Fast call starts at the press; a Fast-only answer on a page with no Find box says nothing of Find; the hover chip stands beside its record rather than above it, and a rest the Fast slot was unsure of shows a faint sign (`data-testid="hover-chip-unsure"`) where it showed nothing. The wire, stored formats, ops and primitives, derived tool names and input schemas, and the declaration and check finding codes — unchanged. What Graview Cloud does: nothing; a custom view whose cards are bound with `data-record` gets the menu about each card.
- 71f197c: The app's reel reaches every view the framework mounts, and frame guests too. A reel handed to `GraviewProvider`, the Shell or the routed face (`PagesApp`'s context) now reaches each worker view drawn under it, and follows it: where a host started or stopped handing a reel, every view under it — and the whole app with it — was drawn afresh. Each now holds the reel the same way whether one is handed or not, so a change moves the value alone and the views already drawn are pushed again; a Shell or a routed face handed no reel keeps the one the provider around it was handed. A frame guest (`mountGuestView` on `@graview/guest/host/frame`, and `guestView` with a `url`) is now handed the reel as a worker view is: its facts in `props.theme.reel` (`name`, `caption`, `type`, `duration`, `poster`, `playable`, `width`, `height`, `aspect`), never its address, its poster's or its captions', pushed again when the host hands another and gone when it hands none. `mountGuestView` takes `reel`, and `guestView` reads the one its page was handed. A frame places no player of the host's: it is another origin. Held by unit tests of the guest (`a-view-the-framework-mounts-is-handed-the-apps-reel`, `a-frame-guest-is-handed-the-apps-reel`).
  
  Compatibility: the wire — additive: a frame guest's `props.theme` carries `reel` where the host handed one, as a worker view's already did; a guest that reads none of it is drawn as before. Ops and primitives, stored formats, derived tool names and input schemas, and the declaration and check finding codes — unchanged. What Graview Cloud does: nothing new where it already hands `reel` to `mount` or `<Embed>`; a frame guest it mounts by hand with `mountGuestView` is handed the reel with `reel`.
- Updated dependencies [71f197c]
  - @graview/core@0.2.14
  - @graview/tools@0.2.14
  - @graview/layout@0.2.14
  - @graview/render@0.2.14

## 0.2.13

### Patch Changes

- 0a44c5f: A worker view can play the app's own video, not only a record's. Graview Cloud keeps one reel for each app — the video its share preview plays — and a view had no way to show it: `<graview-video>` played only a file on a record the view was shown, and a bare `<video>` is never drawn. A host now hands the reel as `reel` (an `AppVideo` on `@graview/core`: `href`, `poster`, `duration`, `playable`, and optionally `type`, `name`, `caption`, `captions`, `width`, `height`) to `mount` or `<Embed>`, `GraviewProvider`, the Shell, the routed face, `mountWorkerView`, or a headless run, and a view places it with `<graview-video data-app="reel">` — `autoplay` and `cover` as for a record's video. The host draws the player; the view reads the reel's facts in `props.theme.reel` (`GuestReel`: `name`, `caption`, `type`, `duration`, `poster`, `playable`, `width`, `height`, `aspect`) and is never handed its address. It is the app's, not a record's, so a view whose manifest asks for no pictures places it too. With no reel handed, the element draws nothing and the host's problems say why (`media-not-drawn`); a headless run says the same among its problems, and lists a reel it plays in its description's `videos` with `app: "reel"`, which `placeText` says as "(the app's reel)". `useHostReel` and `HostReelContext` on `@graview/react` read what was handed. The `graview-view-drawing` skill says how to place it. Held by unit tests of the guest (`a-view-plays-the-apps-reel`, `a-mounted-view-is-handed-the-apps-reel`), the embed (`a-host-hands-the-apps-reel`) and core (`a-place-description-lists-its-videos`).
  
  Compatibility: the wire — additive: `props.theme` carries `reel` where the host handed one; a view that reads none of it is drawn as before. A place description's video (`DescribedVideo`) — `record` and `field` are now optional, absent for the app's reel, which says `app: "reel"`; a host that reads `record` of every video reads it only where `app` is unset. Ops and primitives, stored formats, derived tool names and input schemas, and the declaration and check finding codes — unchanged. What Graview Cloud does: hand the app's reel as `reel` where it mounts or embeds an app and where it runs a view headless (`describe_place`, `propose_view`), from the same facts `describe_app`'s `reel` says.
- 872ccac: The Fast slot shows only what it is sure of, answers sooner, says plainly what it cannot answer, and tells the host how each pick ended. With the Thinking slot off, the Fast slot (Jev, `HostAi.fast`) is the only AI most people meet, and its menu showed its top three however unsure it was, asked it even where every suggestion already fitted the rows, and answered a question it could not answer in words with "These fit …" or "The AI had no answer to that here."
  
  - A pick or a fill the Fast slot is less sure of than a floor is not shown: the menu's Suggested rows, the AI section's suggestions, a record's fills, the selection bar's act and the quick ask's picks. The floor is `PICK_FLOOR` (0.2) unless the host says `HostAi.pickFloor`.
  - Where three suggestions or fewer are offered in the menu's Suggested rows, all of them fit, so the Fast slot is not asked: they are shown as they are, at once. (The AI section's suggestion, which the hover chip shares, is still ranked: the chip needs its confidence.)
  - The menu is told it is opening as the right-click is pressed, or as a finger is held on its way to a long press, before it draws: a section's `prepare` is handed why (`MenuReadying`: `"rest"`, `"keyboard"`, `"touch"`, `"open"`), and what worked here before is read then, so the Suggested rows are whole in the menu's first frame and the Fast slot is asked once, in the commit that opens the menu, rather than again when the tellings arrive. The Suggested rows keep the room they had while the menu is open, and the AI section holds its rows' room while it is fetched.
  - A resting pointer asks ahead for the AI section's suggestions where the host lets it (`HostAi.prefetchOnRest: true`; off unless said, since it is a call the reader did not ask for), once per record until it changes.
  - A quick ask the Fast slot alone cannot answer says what it can do instead (`FAST_ONLY_SAID`, `FAST_ONLY_PICKED`) and offers Find for the same words (`InlineResult.findInstead`), and a chat the host connects (`HostAi.chat`, its label and how to open it).
  - The first look points at the menu on a record — a right-click, a long press on a touch screen, and the hover chip where the host offers it — beside the first record drawn, where the host gave the app AI (the `menu` anchor). An embed hands its `ai` to the first look, which is drawn outside its provider.
  - Each pick a menu or the hover chip showed is told to the host as taken or left (`HostAi.onPickOutcome`, `PickOutcome`): where it was shown, what it said, how sure the model was and which model ranked it.
  
  Held by unit tests of the tools (`the-fast-slot-shows-only-what-it-is-sure-of-and-says-what-it-cannot-answer`), the primitives (`the-menus-suggested-rows-show-only-what-the-fast-slot-is-sure-of`, `the-quick-ask-answers-beside-what-is-selected`), the pages (`the-menu-asks-as-the-right-click-starts-and-tells-the-host-how-each-pick-ended`) and the embed (`a-first-look-points-at-the-apps-own-controls-once`), and by the `menu` harness (`theMenuAsksJevNothingForWhatFitsItsRows`, `aRestingPointerAsksAheadWhereTheHostLetsIt`, `theFirstLookPointsAtTheMenuOnARecord`).
  
  Compatibility: Host APIs — additive: `HostAi.pickFloor`, `prefetchOnRest`, `chat` and `onPickOutcome` are optional, and a host that sets none of them gets the floor, the skipped call and the honest wording with nothing else asked of it; `MenuSection.prepare` may take the new `why` argument, and one that takes none is called as before; `FIRST_LOOK_ANCHORS` gains `menu`. Behavior a host may notice — a menu whose Suggested rows hold three or fewer no longer calls the Fast slot for them, a pick under the floor is no longer shown, and a Fast-only quick ask answers in the new words with Find beside them rather than failing. The wire, stored formats, ops and primitives, derived tool names and input schemas, and the declaration and check finding codes — unchanged. What Graview Cloud does: pass `onPickOutcome` to measure the quick AI's picks, `chat` to offer its own connected chat where Jev cannot answer, `prefetchOnRest: true` to have a resting pointer ask ahead, and `pickFloor` to hold Jev to more or less; nothing is needed to take the rest.
- Updated dependencies [2b05990]
- Updated dependencies [c5c2bc6]
- Updated dependencies [0a44c5f]
- Updated dependencies [872ccac]
  - @graview/core@0.2.13
  - @graview/tools@0.2.13
  - @graview/layout@0.2.13
  - @graview/render@0.2.13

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
  - @graview/tools@0.2.12
  - @graview/layout@0.2.12
  - @graview/render@0.2.12

## 0.2.11

### Patch Changes

- 1d8637d: A building that rises or sinks while the history is played goes on from where the last frame drew it when a frame comes late, as the one face's camera already does. A transition is clocked by the wall, so on a slow machine one long frame while a building sank (230 ms on a runner's software GPU) took it from nearly full to flat at once, and it was never seen coming down. Now a gap past 34 ms between two frames is taken out of the rise or the sink under way, and a building still sinking is not taken away by the clock kept for where no sink plays.
  
  Held by one-face's `aRemovedRecordComesDown` on the GPU leg.
  
  Compatibility: the wire, stored formats, ops and primitives, derived tool names and input schemas, and the declaration and check finding codes are unchanged. What Graview Cloud does: nothing.
- Updated dependencies [0803abb]
- Updated dependencies [d2cbbc3]
  - @graview/core@0.2.11
  - @graview/layout@0.2.11
  - @graview/render@0.2.11
  - @graview/tools@0.2.11

## 0.2.10

### Patch Changes

- Updated dependencies [9895b39]
- Updated dependencies [116fa54]
  - @graview/core@0.2.10
  - @graview/layout@0.2.10
  - @graview/render@0.2.10
  - @graview/tools@0.2.10

## 0.2.9

### Patch Changes

- 7f62fdf: The one face's pinch holds on a slow machine. On a CPU four times slower than a laptop's, the view takes a zoom or a pan someone let go of a frame or more after their next gesture has begun, and two things went wrong. At Nearby, the second turn of a pinch over the city drew a line's end tens of pixels off its building until the hand let go. On a phone at the Map, a pinch let go of with a pan straight after slid every board 1 to 3 pixels a frame off its district. Now:
  
  - the Scene keeps the offset a hand has made since it let go painted when the view takes the earlier one (`useWorldShift`), where it used to take the whole transform off until the hand moved again;
  - the one face reads the city again when it is laid out anew under a hand's offset, and carries what it drew along with what the districts say moved;
  - a stall in the frames no longer counts as more than half the moment the hand must be off the city, so a zoom is never placed while the finger that starts the pan is still waiting to be heard.
  
  Held by one-face's `atNearbyAPinchOverTheCityZoomsItAndThePanelAndTheLevelStay` and `duringAPinchThatPansEveryBoardAndNameStaysFastenedToItsDistrictEveryFrame`, under `GRAVIEW_SLOW=4` and on the GPU leg.
  
  Compatibility: the wire, stored formats, ops and primitives, derived tool names and input schemas, and the declaration and check finding codes are unchanged. What Graview Cloud does: nothing.
- @graview/core@0.2.9
  - @graview/layout@0.2.9
  - @graview/render@0.2.9
  - @graview/tools@0.2.9

## 0.2.8

### Patch Changes

- e043651: A view that goes while the history plays comes down on a slow machine too, as a building does, and a building or a view taken back part way down rises from the height it reached. A board going was kept for the sink's length counted from the render that found it gone, and was drawn after every board that stays, so React moved its element and the sink under way on it was lost: on a CPU four times slower it was taken away part way down, or went flat in a frame. A board going now stays where it stood among the others (`boardsInTheirPlaces`), and is taken away by its sink's own end once it is drawn flat; a clock of twice the sink's length is only for where none plays. And a transition's clock starts at the style change that sets it off, while a scrub's render goes on in the same task after it: a building taken back at 0.72 of its height drew 0.74, then full in the next frame. Each sink, each rise back and each new rise while the history plays is now begun again from the frame that next draws it. And the slider dragged up to the Map no longer comes back down to Nearby 0.8 s after it rests, on any machine: the city took the page a scrub settles on for another place gone to at the City. And a page's own board at the City is not offered to a press where the bar or the level control stands over it (the Harbor's home, 844 wide, under the bar): a press there landed on the bar. And a finger down on the city is a hand on it: a zoom let go of is placed for only once no finger is down, so a pan put down straight after a pinch on a slow phone no longer slides the boards off their districts. And a zoom let go of goes on from where the last frame drew it on a slow machine too: the frame drawn while the view took the zoom in counted it twice, and at Nearby a board drew a fifth wider for that frame. One-face, the harness, reads a picture at rest once what the face places has come to rest rather than after a fixed wait, says so by name when it never does (`theFaceComesToRestAfterEveryMove`), waits for Find to offer what it types, judges whether a board or a name leapt by the time each frame is for rather than when the harness came to read it (on a CPU four times slower a move's frames come 17 and 33 ms apart by turns, and a board coming up as the move went on was read as leaping), and holds a new claim, `aBuildingTakenBackMidSinkRisesFromTheHeightItReached`. Nothing a host calls changes.
  Compatibility: the look — a board going sinks where it stood, all the way down, a building or a board taken back rises from where it got to, and a level scrubbed to stays. The JavaScript API, ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged.
- Updated dependencies [682506f]
- Updated dependencies [197ee5b]
  - @graview/core@0.2.8
  - @graview/layout@0.2.8
  - @graview/render@0.2.8
  - @graview/tools@0.2.8

## 0.2.7

### Patch Changes

- 391df2a: Security fixes in what the packages depend on. Every package that depends on zod now asks for `^4.6.7`, so an install no longer resolves a zod version with a published high-severity advisory (GHSA-mrhx-c7xc-m3w5) alongside Graview. Each pull request and each release now fail on a high or critical advisory reaching a published package's dependencies and check every installed package's registry signature (`scripts/dependency-check.mjs`), and the lockfile takes no version published in the last seven days.
  
  Compatibility: the look, the JavaScript API, ops and primitives, stored formats, the wire, the declaration and check finding codes, derived tool names and input schemas — unchanged. A host that pins zod below 4.6.7 next to Graview moves to 4.6.7 or later.
- Updated dependencies [c04f690]
- Updated dependencies [c04f690]
- Updated dependencies [04fe790]
- Updated dependencies [391df2a]
- Updated dependencies [c04f690]
  - @graview/core@0.2.7
  - @graview/tools@0.2.7
  - @graview/layout@0.2.7
  - @graview/render@0.2.7

## 0.2.6

### Patch Changes

- 21c343b: A record taken away while the history plays comes down on a slow machine too. Its building was kept for the sink's length counted from the render that found it gone, so where the render, the commit and the style a scrub sets off took most of that time — a CPU four times slower, as a runner's is — the building was taken away part way down, or before a frame showed it sinking (one-face's `aRemovedRecordComesDown`, under GRAVIEW_SLOW=4 on GitHub's runner). And a building going was drawn last among its village's blocks, so React moved its element, and an element moved loses the sink under way on it: it went flat in a frame. A building going now stays where it stood among the others (`inTheirPlaces`), and is taken away when its sink has played out, by the sink's own end once it is drawn flat (a rise that ends in the frame it is marked going is not its sink's end); a clock of twice the sink's length, started once the sink is on the page, is only for where none plays (less motion). `aRemovedRecordComesDown` now also asks that the building is seen part way down, not flat in a frame, and its verdict carries each building's frames when it fails. Nothing a host calls changes.
  Compatibility: the look — a building going sinks where it stood, all the way down. The JavaScript API, ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged.
- Updated dependencies [b85809b]
- Updated dependencies [48b7e0b]
- Updated dependencies [6f7e833]
  - @graview/core@0.2.6
  - @graview/tools@0.2.6
  - @graview/layout@0.2.6
  - @graview/render@0.2.6

## 0.2.5

### Patch Changes

- c50ab83: A host adds its own rows to the right-click menu. Graview Cloud wants "Make changes in your own AI" there, handed what was under the pointer. `menuItems` on `mount`, on `GraviewProvider`, on the `Shell` and on a `PagesApp`'s context takes `{ id, label, run, hint?, offered? }` rows (`HostMenuItem`). They are drawn after every row of the framework's on either face, after the host's own `menuSections` too, and are shown as the menu opens rather than waiting behind More…. Each is a button like the framework's rows: labeled, reached by the keyboard, and pressed after a phone's long press wherever the menu opens on one. A row handed twice, by the provider and by a face, is drawn once. Pressed, it is run with `HostMenuAt`: the record id, the relation or the place slug under the pointer, the kind of what was there (a record, a kind's card, a list), the whole address of what was there where it has one on the host's page, and the app's link. The link is the app's home on the host's page: the pages' own home, the host's `hrefOf("/")` where it gives one, and under `mount` the same link on the scene as on the pages; under memory routing it is the host's page and no address is handed. `offered(at)` leaves a row out where it does not apply. A menu section may now say `at: "last"`, which the host's rows use. `HostMenuItems` on `@graview/react/drawing` gives rows to every menu drawn inside it, and `menuLink` on the provider says the link where no face does. Held by unit tests of pages (`the-context-menu-opens-on-the-pages`) and primitives (`a-host-adds-its-own-rows-to-the-scene-menu`), and by the menu harness's `aHostsOwnRowComesLastAndIsRunWithWhatIsUnderThePointer`: on the pages at a desk's width with the keyboard and at a phone's with a resting finger. The scene's menu and the link a mount hands there are held by the primitives test. A hosted page carries a few dozen bytes more up front.
  
  Compatibility: the JavaScript API is additive (`menuItems` on `mount`, `GraviewProvider`, `Shell` and `PageContext`; `menuLink` on `GraviewProvider`; `"last"` for a `MenuSection`'s `at`; `HostMenuItem`, `HostMenuAt` and `HostMenuItems` on `@graview/react`). `useMenuSections` answers a `last` list beside `start` and `end`. Ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas are unchanged. What Graview Cloud does: pass its "Make changes in your own AI" as one of `menuItems` on `mount`, in place of a `menuSections` source that worked out the record itself.
- c50ab83: During a pinch that pans, every board and name on the one face stays fastened to its district. At Nearby and the Map on a phone, two fingers with one of them on a board or a district's name were two gestures: the finger on the sign panned the city's view, a layout a move, the finger on the ground dragged its picture, nothing zoomed, and the boards and names, drawn through the picture, stood still while the ground went under them and caught up on letting go. A browser moves a touch that lands beside a control onto it, so a pinch begun near a board did this too, which is what made the "two fingers apart, their middle moving" gesture come and go when it was first written. A touch on a board, a name or a line's ring is now handed to the Scene's own hand (`SceneCamera` gains `finger` and `pinching`) and read with those on the ground: two fingers anywhere over the city are one pinch that zooms and pans the picture together. A zoom the hand wrote into the view while still on the city — a pinch held still a beat, two fingers let go of and a finger's pan straight after, a wheel's zoom and then its pan — placed the boards and names again for the new zoom there and then, and they went over a settle while the hand moved the ground on under them: they are now carried by the zoom and placed for it only once the hand has been off the city a moment, each going on from where it is drawn, and a settle a hand comes on in the middle of stops where it is drawn and is placed again after. Held by a new claim in `one-face` on a phone at Nearby and the Map, `duringAPinchThatPansEveryBoardAndNameStaysFastenedToItsDistrictEveryFrame` — two fingers apart with their middle moving (and together, at Nearby), one finger on a board and one beside it, and a pinch let go of with a finger's pan straight after: every frame, each board's foot and each name within a pixel of where its district carried it — and by a unit test in `two-fingers-zoom-the-city-under-them`. A hosted page carries nothing more up front; every face grows by 1_037 / 393 bytes and the embed with the studio handed in by 241 / 109, under the raises `a-pinch-that-pans-holds-every-board-to-the-ground-every-face` and `a-pinch-that-pans-holds-every-board-to-the-ground-studio` in `scripts/budget-raises/`. A host that hands the Scene its own camera (`SceneCamera`) implements the two new members; nothing a host calls changes.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive: `SceneCamera` gains `finger` and `pinching`, which a host that hands the Scene its own camera implements. What Graview Cloud does: nothing.
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
- Updated dependencies [c50ab83]
  - @graview/core@0.2.5
  - @graview/tools@0.2.5
  - @graview/layout@0.2.5
  - @graview/render@0.2.5

## 0.2.4

### Patch Changes

- ffc14a8: A kind's list page draws the view of many that replaces it, whatever registered after it (FR-238), HQ feature:f-list-page-draws-the-replacing-view; `capabilities().shipped` gains FR-238. On a Graview Cloud app the view `deliverables-board` — of many deliverables, titled "Deliverables", its manifest saying `replaces: "page"` — was not drawn at `/deliverables`, and the plain list was: the list page asked only the view that won the kind's default cell, the last registered, and a second titled view of many on the kind, "Status", registered after it. The list page now draws the last view of many over the kind that says it replaces the page and is still registered — not kept beside the kind's pictures or off the lists, not replaced since by a later registration under its name, under its title where it has one or, where it has none, by a later untitled one in its cell, and not deleted or hidden by the host's tidying — whatever won the cell; with none, the list is the app's own, and `?drawn=built-in` still reaches it. A place that is its kind's list page offers no way to the list it already is by the same answer, and another place's "All … as a list" asks for the list itself (`?drawn=built-in`) where a view is the kind's list page. The todo example's design asks the same. `listPageViewOf(registry, kind)`, on `@graview/react` (and `/provider`) and `@graview/pages`, says which registration a kind's list page draws, or none, so a host can say so too; a registry the host's tidying leaves answers `tidied(registration)`, which `ViewRegistry` gains as an optional member. Unit tests in `@graview/react` and `@graview/pages` hold it in every registration order, with several that replace the page, a view tidied away and a view replaced since, and `verify-address` holds `aKindsListPageDrawsTheViewThatReplacesItThoughAnotherViewOfManyRegisteredAfter` on a hosted app whose host keeps its views. A hosted page carries 0.7 KB more up front (643 bytes minified, 271 gzipped; handed a compiled app, 643 and 257), its budget raised under raises named `a-kinds-list-page-draws-the-view-that-replaces-it-*` in `scripts/budget-raises/`, with the pages face alone and the studio handed in raised beside it.
  
  Compatibility: the look — a kind's list page may now draw a view that replaces it where a later view of many won the kind's cell. The JavaScript API — `listPageViewOf` is new, and `ViewRegistry` gains the optional `tidied`. Ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
- Updated dependencies [e96c513]
- Updated dependencies [117f0ad]
- Updated dependencies [b3b084a]
- Updated dependencies [ffc14a8]
- Updated dependencies [8bc2ce9]
- Updated dependencies [69677d8]
  - @graview/core@0.2.4
  - @graview/tools@0.2.4
  - @graview/layout@0.2.4
  - @graview/render@0.2.4

## 0.2.3

### Patch Changes

- 0c4cf9a: The one face's city draws through the embed as it does under `PagesApp`. Graview Cloud mounts every app with `face: "pages"` and `sceneUnderPages: true`, and at Nearby and the City large black shapes covered the ground between districts, in either scheme. `PagesApp`'s page writes `themeCss`, the frame's rules and the Scene's together; the embed's frame writes only the frame's (`themeBaseCss`), and wrote the Scene's only beside a Scene face, which the one face never draws. So the city under the page was the Scene drawn with none of its rules: each ribbon between two districts, an SVG path whose `fill: none` is the Scene's, was filled black, and the ground's gradient and the districts' plates were not drawn as they are under `PagesApp`. `PageContext` now takes `sceneRules` (`{ scheme, scope }`), and where it is said the city's part writes `sceneCss` for that scheme and scope as it is fetched, before the city's own rules, so they are never in a page's first load and a routed face without `sceneUnderPages` never carries them; the embed says it on the one face, from `mount` and from `@graview/embed/pages`, for the scheme it draws in and its own scope. A ribbon's band also says `fill="none"` on the element itself, so it is never a black shape where no sheet says otherwise; the Scene's rules say the same and win. Held by new claims in `embed-one-face` — `noRibbonIsFilledAtNearbyInLight`, `…AtCityInLight`, `…AtNearbyInDark` and `…AtCityInDark`, and `theCityDrawsAsUnderPagesAppAtNearbyInLight` and its three others, which read every element of the city, a ribbon's band, a building's faces and a district's name among them, once as the embed draws it and once with the embed's sheets put aside and `themeCss` adopted as the examples adopt it, and find them the same — and by a unit test of the embed (`the-one-faces-city-draws-with-the-scenes-rules`). A hosted page carries nothing more up front; the pages face alone grows by 403 / 635 bytes and every face by 565 / 238, by chunks fetched later only, under raises named `the-one-faces-city-draws-with-the-scenes-rules-*` in `scripts/budget-raises/`.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`PageContext.sceneRules`). The look (not a surface): the one face through the embed is drawn as under `PagesApp`; everything else is unchanged. What Graview Cloud does: nothing; the city is drawn right once it takes this version.
- Updated dependencies [7059f3b]
  - @graview/tools@0.2.3
  - @graview/core@0.2.3
  - @graview/layout@0.2.3
  - @graview/render@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [9d9673b]
  - @graview/core@0.2.2
  - @graview/layout@0.2.2
  - @graview/render@0.2.2
  - @graview/tools@0.2.2

## 0.2.1

### Patch Changes

- acbf763: The one face's City and Nearby read clean on a rich app (Graview HQ feature:f-one-face-city-reads-clean, f-one-face-nearby-shows-records). On a copy of Deep Time — eleven kinds, about three hundred records, ten worker views — the City had boards standing on district names and on districts, most districts said no name, the legend stood open over a quarter of the window, and ten views' boards each listed the first records of their kind; at Nearby each district was a near-opaque card over its own buildings, and no view stood there.
  
  Now the one face places the city's words itself (`placeSigns`), on the screen as the camera will have them, so where a move heads and what is placed once it arrives are one answer. Each kind's views stand on their own district: a card over its back, its post coming down onto the district's own ground, never on another district or in a column off to the side; the page being read stands straight over its own building, on a post as tall as it needs to clear what is round it, and a page chosen at the City leaves from there; the views of no one kind stand on the plaza. Then each district's name, beside it or under it and never over its buildings. Nothing placed stands on anything placed before it, nor under the bar, the page or the level control — after a hand's pan too, when anything brought under one of them is put away until it comes out again. Every board and name travels between levels with the camera, comes up or goes down where it has no place to come from or go to, and goes over a moment to where it is placed again once the camera is written, never jumping; a move slows through a stalled frame rather than leaping, and a page chosen at the City is drawn before it moves, so the drawing of the chosen page never lands inside the move. Placing is kept for the same city and window and carried along a pan, and stays cheap with sixty views of one kind.
  
  Each district's name is a control: it opens the district's list beside the city, and its problems, where it has any, are a chip beside it that opens them; the Scene's own district cards stand down on this face. The views stand at Nearby as at the City, where they have room, at most a fixed size on the screen. A view's board says whose view it is over its own title ("View · species", "Tree of life"), on two lines before it is cut; a list's says how many it holds and its first record. Beside the home the city is framed in the part the page leaves it. On a small window (a phone, or one turned on its side) a board's words are never under 9 pixels: the City pans rather than shrink them, and beside a page a board stands only where it can be read. A board the keyboard can reach is one that is seen. The level control shows one chosen level after the keys: a page with no title of its own takes the keyboard on its main part, not on the control. The legend is a button: closed until the Key opens it, then kept open in this browser until it is put away. A drag, a wheel or a pinch that begins on a board, a district's name, its problems or a line's ring pans or zooms the City as it would over open ground, and the press that ended a drag opens nothing; a press that does not move still opens what it is on. Where a small window beside a page leaves no clear place by a district, its name stands at the nearest place clear of every other name, board and district's "+n", or says nothing there, rather than one name over another; a line's ring under or against a board or a name is not offered, the board or the name being what is pressed. A name caught part way when a move begins again keeps its size as it goes, so it never jumps sideways, and the city is never placed again for the level a move is leaving. In the Scene, a chosen record is brought to the front of its row only where it would otherwise be one of the "+n", so a building pressed in the city stays where it is as its page opens; and a building's name keeps five pixels clear of the next (two read as one run of words) and is drawn a weight heavier, its letters reckoned a little wider for it.
  
  Tests: `the-city-says-every-name-and-stands-every-view-clear` (pages) holds that every district is named on no other district's ground, no other name and none of its buildings, that no board stands on another, a name or a district's ground and the page's own stands on its building, that each view's post comes down onto its own district, that a name inside what the camera shows slides along its district, and that sixty views of one kind among forty districts and a thousand buildings are placed in under 8 ms, and that in two hundred cities crowded into a phone's strip beside a page no district's name stands on another's. `verify-one-face` holds the same on Deep Time at its size, dark, at 1520, 1280, 768, 390 and 360 wide and 844 by 390: nothing said stands on anything else (at Nearby on the home too, where no name, count, "⚠ n" or "+n" touches another), each kind's board stands on its own district even where the page covers one, no name or title is cut off or wraps, no board's words under 9 pixels on a small window, no board or name leaps between frames, everything the keyboard reaches is seen, the level control shows one level, a district's problems open from the City and Nearby by pointer and keyboard, the home frames the city beside the page, the legend stays open once opened, every line at Nearby ends on a building, and a drag begun on a board pans the City while a press opens the view.
  
  Compatibility: the look — changed on the one face only (`sceneUnderPages`): the districts' names and their problems are the face's own controls, the views stand on their districts and at Nearby, boards say what they are, the legend starts closed, a small window's boards are larger and its City pans; a building's name in the Scene is a weight heavier and spaced wider, and a chosen record's building moves to the front of its row only where it would otherwise not be drawn. The JavaScript API — unchanged. Ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
- c928319: Beside the city at Nearby the city is the hand's, the panel opens wider, and a page in the panel takes a panel's spacing (HQ features f-one-face-explore-city-beside-panel, f-one-face-wider-panel and f-one-face-panel-padding). Nick, at Nearby: "the pinch to zoom and panning should be available in the background, and work if my cursor is over that … right now the zoom in/out L0-L2 happens wherever i am". Over the city beside the page a pinch or ctrl and the wheel now zoom the camera in and out, and a drag or a two-finger scroll pans it — a scroll begun over a district too, which the Scene had left to the district — while the page and the level stay where they are every frame, the lines and the lit record following the camera; over the page a pinch (two fingers on a phone's sheet, ctrl and the wheel on a trackpad) still steps Page, Nearby and City, settling to the nearest — Safari's trackpad pinch, a gesture rather than a wheel, too — and a plain scroll scrolls the page; a scrub begun after the camera was moved leaves from where the hand left it. The level control's own stop and its key (1, 2, 3) bring the camera back to that level's framing at Nearby and the City. On a phone the city above the sheet takes a pinch and a drag the same way, and a drag begun on a board or a district's name pans at Nearby as at the City while a press opens it. A desk's panel opens at 55% of the window ("L1 can open a bit wider on a laptop screen... 50 or 60 would be better"), where it was 36% of it, never wider than 1192 pixels — the page's wide measure and its gutters, past which a wider panel gives the page only margin, so a 2560 monitor keeps 1350 of city — and never leaving the city less than 480; a width the person drags it to is kept for that app (its address and its name) in that browser and wins over it, and a phone's sheet still opens at 40%. With the city beside it narrower, the camera at Nearby on a record's page or a list stands back by as much (`besideShare`, at most to 72% of its zoom, never below 1.25), so what the record is linked to stays in sight beside the page rather than behind it, and its views' boards are drawn as much narrower there (`boardMost`, their full width at the City and every step between) so each still finds room over its district. A camera another hand wrote past the Scene's reach — Nearby framing a record beside the page — is no longer snapped back into it by the first pixel of a drag (the city leapt 145 pixels under a finger on a phone): from where it stands a hand moves it as far as it goes and back in, never further out (`@graview/react`'s pan limit). A line's end under a view's board offers no ring there, which the board covered. The embed's `mount` (and `<Embed>`, `@graview/embed/pages`) takes `panel`, the share a desk's panel opens at, held to 0.25–0.75, and `PageContext` takes it too; `graview preview` reads `?graview-one-face-panel=0.6`. In the panel the page's column keeps 16 pixels above and at its sides and 24 below, where a full page keeps 40, 20 and 96, each moving there step by step as the page narrows into the panel, and two hooks are promised to Graview Cloud: while the page is in the panel it and each worker view's root carry `data-graview-in-panel` (the host carries the word onto the view's root, which the view's own stylesheet cannot reach past), and the one face's frame sets `--graview-gutter` in both places, 20px on a full page and 16 in the panel (unset off the one face: read it as `var(--graview-gutter, 20px)`) — the gutter the framework called `--graview-page-gutter` until now, renamed, as a view that bleeds on a phone already took it back. `docs/stability.md` and the view-drawing skill say both and recommend `@container` queries on a view's own box over `vw` for its spacing there; the todo example's design takes a panel's spacing the same way. Held by new claims in `one-face` — `atNearbyAPinchOverTheCityZoomsItAndThePanelAndTheLevelStay`, `atNearbyADragOrAScrollOverTheCityPansIt`, `atNearbyTheLevelControlAndItsKeyBringTheCameraBackToNearby`, `atNearbyAPinchOverThePanelStepsTheLevelAndAScrollScrollsThePage`, `onAPhoneTheCityAboveTheSheetTakesAPinchAndADrag`, `aDesksPanelOpensAt55PercentHeldTo1192AndKeepsTheWidthDragged`, `thePageInThePanelTakesAPanelsGutterAndSaysSo` and `aViewsRootSaysItIsInThePanelAtNearbyAndNotOnAFullPage`, with `aDragBegunOnABoardPansTheCityAndAPressOpensTheView` held at Nearby as well as the City — and in `embed-one-face` by `thePanelOptionSetsTheDesksPanel`; and by unit tests of the panel's width and the frame's spacing (`the-panel-opens-wider-and-keeps-the-width-dragged`) and of a view's root in the panel (`a-view-in-the-panel-says-so-on-its-root`).
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`FrameOptions.panel`, `PageContext.panel`). The look (not a surface): the page's gutter property is `--graview-gutter`, no longer `--graview-page-gutter`, set by the one face's frame at 20px on a full page and 16px in the panel; `data-graview-in-panel` on `[data-graview-one-place]` and on each worker view's `[data-graview-view-root]` while the page is in the panel, kept and said here when they move. A width a person had dragged a desk's panel to before is not read again: it was kept for every app at once, and is kept per app now. What Graview Cloud does: mount with `panel` if it wants other than 55%, and space a view in the panel by `[data-graview-in-panel]`, `--graview-gutter` and `@container` queries rather than `vw`.
- Updated dependencies [e50ba5e]
- Updated dependencies [eaba7d8]
- Updated dependencies [87cf987]
- Updated dependencies [57deebd]
  - @graview/core@0.2.1
  - @graview/layout@0.2.1
  - @graview/render@0.2.1
  - @graview/tools@0.2.1

## 0.2.0

### Minor Changes

- 1011294: Pages and the Scene can be one face, as a host option: `sceneUnderPages`. A routed face given it stands over the Scene's own city, and the same page moves on one camera from Page to Nearby (the page beside its place in the city, with a line from each record it shows to that record's building) to City (every page and view of the app standing on its district). On that face the Scene/Pages switch is gone. So is the Scene's record "drive-in" (a record chosen in the city is its own page, with what it is linked to listed under it at Nearby), and so are Up and Down: one control at the bottom left, Page · Nearby · City, says where you are and goes to any level. An app without the option draws as it did. The move is staged: a host turns the option on app by app (Graview Cloud as it moves each one), and the one face becomes the default in 0.2.1. Pages and lenses are becoming one thing, a defined view. `graview check` names two views that show the same thing and carries the edit that removes one (`view-duplicates-another`), and docs/pages-and-lenses-are-one.md sets out the declaration, the format upgrade that will move a stored document, and what a host does to move an app.
  
  A hosted page carries 0.3 KB more up front, and one handed a compiled app 0.3 KB more up front: the routed face asks the one face for the city where the city stands under its pages.
  
  Compatibility: a routed face given `sceneUnderPages` is the one face, with no switch; a face without it is unchanged. While the history is played, the Scene's buildings rise and sink on every face. The JavaScript API is additive (`PageContext.sceneUnderPages`, `SceneCamera`, `LayoutOptions.standing` and `plaza`, `ONE_FACE_LAYERS`). Ops and primitives are unchanged. Stored formats are unchanged in this version; the move of titled lenses into views is the format upgrade the design note describes. The wire is unchanged. The declaration and check finding codes are additive (`view-duplicates-another`). Derived tool names and input schemas are unchanged.

### Patch Changes

- 6fdaeb5: A routed page can be read over the Scene's own city as one face, the page itself moving on one camera between three levels (Graview HQ feature:f-page-zooms-out-to-the-city). A `PagesApp` handed `views` and `sceneUnderPages: true` mounts the Scene under its routes, in the provider the pages already draw with. Page is the page under the bar. Nearby is the same page as a panel beside its place in the city (a sheet from the foot on a phone), with a line from each part that shows a record to that record's building and a Connected list of what it is linked to. City is the whole city, with every page and view of the app standing on its district (the home and views of several kinds on a plaza at its back edge) and the page you came from shrunk into its own. Each step is drawn: the page is moved and scaled, never turned or sheared, and the camera is aimed once before a move and goes straight there.
  
  There is one face, so the bar offers no Scene/Pages switch, no "In the scene" link and no Up. The bar stays fixed at the window's top at every level. One control at the bottom left, Page · Nearby · City and a Key, says where you are and goes to any level. Alt and the arrows move a level, and Escape comes down one (at the City it lets go of the chosen view). Anything chosen at the City (a view, a building, a Find result) lands at Nearby. At the City the camera is free: a pinch or ctrl and the wheel move closer and back without going down. At Nearby the panel's inner edge (a phone's sheet's top) drags wider or narrower, or steps by the arrow keys, and the city follows on the same camera. The width is kept in this browser for the moves between levels. The Scene's record "drive-in" is not drawn on this face, and what it said under a record is the Connected list. While the history is played, a building rises as the scrub passes the change that made it and sinks as it passes the one that removed it, the same element throughout, and the timeline stands beside the control at every level. A line leaves the page from whatever drew the record: a page's row, a lens's event or card, or a view's link.
  
  `graview check` now names two views that show the same thing (`view-duplicates-another`): a view that is only a kind's list, or two views drawing the same picture under two titles. It says which to keep and carries the `remove-lens` edit that removes the other. docs/pages-and-lenses-are-one.md sets out how pages and lenses become one view, the format upgrade that moves a stored document, and what Graview Cloud changes.
  
  Lines keep to the city at every frame: each leaves the page's edge past whatever stands there and runs clear of the control, the legend over it and the timeline beside it, each read as its own rect in the frame that draws it; a line with no way through is not drawn, and a line's end keeps clear of the panel's edge. The City is fitted beside what stands at the foot (above it, or to its right and above the control) and fitted again when the legend is opened or put away there. A view stands on its own district at every width: under its name where that is nearest its own ground, else behind or beside it. On a phone the legend starts put away, and once opened it is kept open. The control's tooltips come on intent: after the pointer rests 600 ms, at once on the next stop for 300 ms after one has shown, at once on the keyboard's focus, and on a long press by a finger. Put away, the control is the same control made shorter: one row at its full height with the level's name (which opens the legend), a track with the thumb inside its ends, and the way back to all three levels; every target is 24 pixels at a desk and 44 on a phone. The page keeps room at its foot only where the control would stand over its words when scrolled to the end, never an empty band. The Scene's menu of a district's views is not drawn on the one face, where each view stands as its own billboard. The bar comes first in the document at every level, so Tab reaches it before the page, and a page that opens at Page leaves the keyboard where the routed face puts it; the city takes no press while it moves between levels. While the one face's own part is fetched the routed page is drawn as it always is, never a blank window, and a change made in that moment is still offered back once the one face draws it again, as Better UI asked in the scene still opens its card on the page. The legend's keys line says whether the level's single keys are on, with one button that turns them off or back on; off, it says Alt and the arrows still move a level. In the Find box the down arrow goes onto the first thing found, and Enter goes there; a result chosen after typing takes the search's place in the history, so Back goes where Find was opened. At the City that lands at Nearby on the record or place chosen.
  
  Tests: `a-page-stands-on-its-place-in-the-scenes-city` (pages) and `two-views-that-show-the-same-thing-are-found` (core). The `one-face` harness (`pnpm verify one-face`) holds the rest.
  
  Compatibility: the look is unchanged unless `sceneUnderPages` is given; Things and the discography give it, and seedbed and rota with `?city=1`. A person at the root of Things or the discography is sent to the one face. While the history is played, the Scene's buildings rise and sink on every face. At the page a pinch is the browser's own zoom, and Cmd or Ctrl with plus or minus is never taken. On every routed face, the Find box's down arrow goes onto the first result, and a result chosen after typing in the box replaces the search page in the history (Back returns to where Find was opened). The JavaScript API is additive: `PageContext.sceneUnderPages`, `SceneProps.camera` and the `SceneCamera` type, `LayoutOptions.standing` and `plaza`, and `ONE_FACE_LAYERS`. Ops and primitives are unchanged. Stored formats are unchanged. The wire is unchanged. The declaration and check finding codes are additive: `view-duplicates-another`. Derived tool names and input schemas are unchanged.
- Updated dependencies [1011294]
- Updated dependencies [6fdaeb5]
  - @graview/core@0.2.0
  - @graview/layout@0.2.0
  - @graview/render@0.2.0
  - @graview/tools@0.2.0

## 0.1.74

### Patch Changes

- 35bad5d: A bare app looks designed by default (Roadmap f-better-bare-app-defaults), from Graview Cloud building a Thanksgiving app from a chat. When nothing declares a glance, a glance leads with the kind's date — its `when` role's date or moment, else its first one that is not bookkeeping (`createdAt`, `updatedAt`), the one rule `composeDesign` uses too (`kindDateField`) — said as people say it, "Nov 26, 2026, 9:30 AM", with no field label. A glance names the zone only to a reader whose own clock is not the one it is said on (`momentAtAGlance`, beside `momentAsRead` on `@graview/core`): the person's zone a host passed, or the clock of the page they read on. Where there is no reader — a server, a static page, a description for a model (`readableFields`' `noReader`, which `describePlace` and the static pages pass) — and at an hour a clock says twice when summer time ends, the zone is named; a record's page always names it. A list of a kind with no row of its own on a home written as blocks says each record's glance after its name, as the kind's list does, leaving out what its group's heading says, and a place's description says the same line. The home says the app's description once: not again under a headline, a title or a line of its own that says the whole of it — in a group as well, though never in a `when`, which may not hold for the seat — judged the same way on the face and in `describePlace`'s masthead (`homeSaysTheLine`, `@graview/core/blocks`). An app with nothing in it yet is described as the face draws it: its way in, never a home of noughts.
  
  An accent near the warning's hue is taken when its contrast holds: pumpkin #b4532a was refused for sharing it. A document's accent is now refused only for its contrast (`accentProblem`, `set-brand`, `graview check`), and every warning carries its mark and its words: the bar's standing draws the warning's mark where a rule is broken, a line in the warning tone draws the kit's mark and says "Warning:" to a screen reader, a record a rule names on a blocks home, a calendar, a timeline or a plan says so in words beside the mark, a coverage's rows short of covered carry the mark and its empty ticks are open squares, its bar short of whole is striped, a plan's flagged ground is dashed, and the map's flagged blocks and their key are hatched. `brandFromAccent` takes `warnMayShareHue` for a brand that draws its warnings the same way; without it, it refuses as before.
  
  `composeDesign` proposes what a plain document is missing (Roadmap f-compose-home-from-declaration): where it has no home, one of a count headline and a list per kind, the dated kinds first and sorted by their date (`homeFromDeclaration`); for each kind with none, a glance and a row leading with its date and its status (`glanceFromDeclaration`, `rowFromDeclaration`), all on `@graview/core/compose`. A row is named first, then says its date as a glance says it — `{at | glance}`, a new formatter: the zone only to a reader elsewhere, a date that repeats by its rule — and its status, each only where a record holds it. A status is found by the kind's roles or by choices that end, not by a field's name alone. The composed home keeps to what each seat sees. A declared home, row or glance is kept: only what is missing is proposed, before the critic is asked, and a TypeScript app's installation kinds are left alone. The words a host composes with, `nounWords` and `pluralWords`, are on the same entry and named in docs/stability.md.
  
  A hosted page carries 1.2 KB more up front, and one handed a compiled app 1.2 KB more, under raises of their budgets. The pages face, every face, a visitor's form, the embed with the studio handed in and Cloud's worker grow with it, under raises of theirs.
  
  Tests: `a bare app looks designed by default` (core, pages), `compose proposes a home and rows for a plain document` (core); the `brand` harness's `noWarningIsToldByHueAlone`.
  
  Compatibility: the declaration and check finding codes — a template may name a new formatter, `glance`, which a build before this one refuses by name; a document's accent that shares the warning's hue and reads is no longer refused (`set-brand` takes it, `graview check` says nothing of it); no code is added or removed. `composeDesign` proposes more for a plain document: a `set-home`, and a `set-glance` and a `set-view` (row) per kind with a date or a status, each one `editDocument` takes, so a host that applied its edits sees a home and rows it did not before. `describePlace` says a default row's glance as one text part after its title, always names a moment's zone, and leaves the masthead's subtitle out where the home's own words say it. Ops and primitives, stored formats, the wire, derived tool names and input schemas — unchanged. What a host sees differently: a kind's date leading its glance (a day as well as a moment), a glance's time without its zone to a reader on the app's clock, glances on a blocks home's rows, the description said once, the warning's mark, words and patterns where a warning was told by its color.
- Updated dependencies [35bad5d]
- Updated dependencies [690dde3]
- Updated dependencies [4454bd8]
  - @graview/core@0.1.74
  - @graview/tools@0.1.74
  - @graview/layout@0.1.74
  - @graview/render@0.1.74

## 0.1.73

### Patch Changes

- a254c2d: A district's records with no value for its kind's main choice stand in one row, so one more of them no longer moves every block in the district.
  
  The scene stands a district's records in rows, one per value of its kind's main choice and one for the records with none. Every record with no value opened a row of its own: the plot was cut into one more row for each, and every block on it moved. They now share one row, and adding one moves no other block. The rows are `districtLanes` in `@graview/core/scene`, which the scene's plots use; chosen records still stand at the head of their rows in the order the district gives its members, and a chosen record that is not one of them is left out, as before.
  
  Adding or removing a record still moves the blocks after it in its row, each one place along, and a district is still laid out afresh as its own grid grows (its plot taking its third cell at five records, or its fullest row outgrowing its places). Where the city lays its districts out is unchanged.
  
  Tests: `a-districts-blocks-hold-still-as-records-come-and-go` (core).
  
  What a hosted page loads up front is unchanged; every face grows by 0.1 KB, under a raise of its budget.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
- 9303a2a: A visitor's view is no longer stopped by the host's own link check (Roadmap f-visitor-link-check-off-the-draw-clock, f-view-budget-fair-to-visitors). A home view handed fifty-seven records with pictures, each card a link to its record and to a place, drew well for its owner and was stopped for every signed-out visitor: each link the host made asked the store which kinds the seat is kept from, and for a seat under a `sees` rule that is worked out from every act the seat may do. One batch asked it close to seven hundred times, all on the view's draw clock. `store.kindsKeptFrom` now keeps its answer per seat while nothing it reads has changed, and works it out again once a change is committed or put back, the store tells its subscribers anything else (the day turning, something read beside the graph, a server's state adopted), field sight or publishing is loaded, or another seat asks. The seat's answer is worked out correctly for every principal, and every visitor of one shared seat is one entry whatever its session or key; at most 64 seats are kept at once, and each call is handed its own copy of the answer. A worker view's host works out what a batch is judged by — the seat's kept kinds, the app's lists and places, which records it sees — once while it draws and links that batch. In the test that holds it, a batch went from 684 calls to one.
  
  A view the draw budget stopped is told so by that budget's own number — "What it drew took this page longer than the 300 ms of any one second a view may take to draw." — where it was told it took longer than the push's 3,000 ms. And a home view that stops, on an app that declares no home of its own, falls back to the app's built-in home, the page `?drawn=built-in` shows, marked `data-worker-view-fell-back` with the view's name and `data-worker-view-failed` with why, where it was a plain list of every record — whether the view was stopped before it ran or after it had drawn. Once a home view has fallen back, the built-in home stays in its place for the page's life, the home left and come back to, so the page never flaps between the two; a different view handed as the home is drawn. A draft home still says why in its place. The pages face offers this through `HomeFallsBack` (`@graview/react/provider`), which a face that draws a home provides. It is drawn with the page, so a hosted page carries 0.9 KB more up front, and 0.9 KB more when handed a compiled app.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
- Updated dependencies [a254c2d]
- Updated dependencies [9e45c01]
- Updated dependencies [2d94b0c]
- Updated dependencies [2799441]
- Updated dependencies [9303a2a]
  - @graview/core@0.1.73
  - @graview/tools@0.1.73
  - @graview/layout@0.1.73
  - @graview/render@0.1.73

## 0.1.72

### Patch Changes

- 20bc373: The app's history opens from the app menu and from the host's own menu (Graview HQ f-host-opens-history). People could not find an app's previous versions: the timeline was reached only from a row of Activity, by "As it was". The app menu, the chevron beside the app's name on the bar, now has one plain row, History, wherever the face keeps a playback, whether or not anything has happened yet. It opens that same timeline at now — a tick per change, the player, "Restore to here", "Back to now" — on the scene and the routed face alike, puts the menu away and gives the keyboard to that app's own scrubber, unless the person has gone on elsewhere by the time it is drawn. An app with no changes yet opens a timeline that says "No changes yet". Under a host's own bar that says the app's name (`bar: { name: false }`) the app menu offers no History, and draws no chevron for it alone: the host offers it from its own menu. `bar: { history: false }` leaves it out of the app menu anywhere.
  
  A host opens the same timeline from its own menu with `showHistory()` on the handle `mount` returns, from `@graview/embed` and from `@graview/embed/pages`. It is that mount's alone: another mount over the same store is not opened. It answers whether a timeline will draw: `false` on the picture, which draws none, and after `unmount`, when it opens nothing then or on a later mount; called before the face has drawn, it answers `false` and the face opens it as it arrives, unless it draws no timeline or another app is swapped in first. The keyboard goes on to the scrubber where nothing else holds it, as a host's menu put away leaves it. Underneath, each mount makes a door (`createHistoryDoor`, handed down as `HistoryDoorContext` from `@graview/react/provider`) that the face listens on where it draws the timeline (`PastBar`), so a studio's provider or a picture is never opened unseen, and `Playback.show` takes `{ focus: true }` for a timeline that should take the keyboard as it is drawn. No address opens it: the timeline is a layer over whichever page is shown, not a page, and a path of its own would take a name a kind may have. The graview-host-page skill names the method.
  
  Tests: `the-history-opens-from-the-app-menu-and-from-the-hosts-menu` (embed) presses History in the app menu and finds the timeline at now with the keyboard on its scrubber, finds History before anything has happened with its timeline saying "No changes yet", gives the keyboard to its own app's scrubber with another app's timeline open and leaves it where the person took it meanwhile, and opens the timeline with `showHistory()` on the routed face, on the scene as it is mounted and on the pages alone, never after `unmount` on the mount over the same store and element that took its place, and on only the mount asked where two draw one store; says a picture draws none and opens none when the host goes on to the pages; and offers no History under a host's bar with `name: false` (no chevron) or `history: false`, where `showHistory()` still opens it and gives the keyboard to the scrubber. `the-history-opens-under-an-open-studio-as-the-apps-own` (embed) opens the app's timeline outside an open studio, whose map still offers its acts. `a-mounts-history-door-opens-only-its-own-faces` (react) holds the door: a request kept until a timeline arrives, dropped when the face drew none or another app was swapped in, and nothing after it is closed. verify-playback holds `historyInTheAppMenuOpensTheTimelineAtNowOnBothFaces` (the menu's control pressed with Enter, Tab walked to the row named "History", Enter, on both faces) and `historyIsInTheAppMenuBeforeAnythingHasHappenedAndSaysNoChangesYet`.
  
  A hosted page's first load grows by 0.8 KB up front (0.8 KB handed a compiled app). Every face grows by 2.1 KB, the pages face alone by 0.9 KB, the embed with the studio handed in by 0.4 KB gzipped, and a visitor's form handed a compiled app and the guest host registering a worker view by a few bytes, under a raise of their budgets; the scene face before it draws is held to 1113 KB.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged. The JavaScript API gains `showHistory()` on `EmbedHandle` and `PagesEmbedHandle`, `createHistoryDoor`, `HistoryDoorContext` and the `HistoryDoor` type on `@graview/react` and `@graview/react/provider`, `history?: false` on `EmbedBar`, and the optional `focusWanted` and `focused()` and a `{ focus }` option on `Playback.show`; nothing is taken away. The app menu's control is now drawn wherever the face keeps a playback and the bar says the app's name, also on a bar that had no faces, host rows or scheme to put in it.
  
  What Graview Cloud does: a History row in its own menu, if it wants one, calls `handle.showHistory()`.
- @graview/core@0.1.72
  - @graview/layout@0.1.72
  - @graview/render@0.1.72
  - @graview/tools@0.1.72

## 0.1.71

### Patch Changes

- b89e0a1: A record page whose kind declares its own page layout draws one divider before the facts, and no empty band between two (Roadmap f-record-page-empty-band-under-page-spec). `views.<kind>.page` drew the rule it heads the scene's record with on the pages face too, where the facts under it draw their own, so about 55 pixels of nothing stood between two lines and read as a view that failed to draw. The page's own rule is now drawn only where it heads the scene's record; a record page without a page layout is unchanged.
  
  A view that says `bleed: true` takes each safe area on its own side in a page that reads right to left (Roadmap f-bleed-phone-rule-rtl). The phone's rule named its margins by the direction of the text, so the left inset was kept on the right; it names them by side now, as `bleed: "full"` does. A React view that throws on the home or on a record's page is caught in its own slot: its panel stands where it would have drawn, the page and the record's facts stand around it, and a slot that bled gives the width back to the column, as one whose worker view did not draw already did.
  
  A panel is that record's alone: the next record opened draws its own view, and the home's view is drawn again once the store changes or the home's view does. A view that is the whole page (`replaces: "page"`, with or without `heading: "own"`) and threw no longer leaves a page with no name a person can see: the record's heading and its facts are drawn around the panel, as they would be without that view. The panel says "This deliverable's view could not draw" or "The home's view could not draw", and on a kind's list or a place its name or title, never the kind's declared id. A record's view is drawn again once the store changes, so one that threw on a value redraws when the person fixes it. A view that held the keyboard and threw gives it to its panel rather than the page's body, and a view drawn again while the panel holds it takes it back. `ViewBoundary` takes `said` (the words under its line, in place of the kind's id), `onCaught` and `reset` (what the view is drawn from: one that threw is drawn again once any of it changes).
  
  Compatibility: the look — a record page with its own page layout draws one divider and no empty band, a bleeding view keeps each safe area on its own side right to left, and a view that throws is caught in its own slot. The JavaScript API — additive: `ViewBoundary` takes optional `said`, `onCaught` and `reset`. Ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
- Updated dependencies [8abdab2]
- Updated dependencies [9962251]
- Updated dependencies [7c87feb]
- Updated dependencies [72118ce]
- Updated dependencies [a3e5861]
  - @graview/core@0.1.71
  - @graview/tools@0.1.71
  - @graview/layout@0.1.71
  - @graview/render@0.1.71

## 0.1.70

### Patch Changes

- 78f4c9c: A worker view keeps small values for whoever is looking at it, and one sign-in can be several people at one screen (Roadmap f-viewer-state-and-me-framework). Children on one shared tablet need their own progress in a family's app, and each visitor to a demo their own, and until now an app held only records, shared by everyone who may see them, and a reader's settings.
  
  `graview.mine.get(key)` answers a string or `null`, `graview.mine.set(key, value | null)` keeps a string of at most 4 KB or forgets it, and `props.mine` holds them at draw time, so a first draw needs no round trip. A value past 4 KB, anything but a string or null, too many writes in a minute for one view, or one a host will not keep, rejects with a sentence, which `onProblem` hears too, never quoting the value. They go to a host's `ViewerState` — `{ read(view), write(view, key, value) }`, answering `{ ok: true }` or `{ ok: false, sentence }`, handed to `mount`, `<Embed>`, `PagesApp`, `<Shell>` and `GraviewProvider` as `viewerState`, and to `mountWorkerView` — and without one they last the visit, in the page's memory, per view and per viewer. A host slow to read does not hold the first draw past 1.5 s: the values are pushed if they come, and until then `get` and `set` reject in a sentence. A write past 10 s rejects as "not kept yet" and may still land, and a later write to that key waits for it to settle and then sends only the newest, even from the next drawing of the view on the page, which is pushed what was kept. So on one page an older value never lands over a newer. Two tabs are two lines: a host that wants the same across tabs takes each key's writes in the order it wants them. A host that never answers a write costs a key's asks one wait, then none, leaves later values for that key unkept and in no `props.mine`, and holds at most 200 keys open. A view asks by key alone and the host says its name, so another view's values are not reachable. They are not the graph's: no op, no history, no undo, no export, no agent's tool, and a headless run is handed none. A draft keeps its own for as long as it is drawn, and reads and writes nothing kept for the view it would replace.
  
  A seat may carry `profile: { id, name }`. `$me`, a view's new `props.me`, and a sight `via` the people or `own` then read that profile's person: a record of the people kind, made by the first act in that act's own batch (a refused act makes none, an act that does nothing leaves none, and undoing the act leaves it), with the id `<account>~<profile id>`, so it is linked to the account by what it is called. No profile can name a member's record or another account's: a profile id holds no `~`, a seat's requested id with one is refused, as is one its code act hands `addNode` or `emit` (a system author's is not, being the host's own, which `applyPrimitives` could write as well), a client's id hint with one is ignored, a record of another kind there from a restore is not read as the person, and an account whose own id holds one has no `$me` and owns nothing by id. A profile with a bad id or a name with nothing visible in it is no profile, and its name is held to 200 characters, on the seat, the op's author, whichever way the op was made, its sentence and the person. What the seat may do stays the account's: its roles and grants are read as they were, a person made in the act is no way past `ownEnd`, since the act is judged again once it is there, and `self` and `ownEnd` read both the account's record and the profile's person as its own. History and presence, on every path, say "Mia (Nick)".
  
  A person removed stays removed. Their id is not made again, `$me` refuses as it does for a member with no record ("is done as you, and you have no record here"), and the act is not offered: a host that retires a profile by removing its person retires it for good under that id. So too where the people kind requires more than a name: no person can be made, `graview check` says so (`people-unmakeable`, a warning, where an act says `$me`), and a profile is not offered that act. A code act that says `doneAsMe: true` is treated the same; one that only reads `ctx.me` is offered, since nothing can tell before it runs, and refused in those words. What a seat already did it may still undo. In an app with no people kind there is no person to be: `ctx.me` is the account's id, with a profile or without. Without a profile nothing changes, except that a view whose seat has a person record in its sight is now told so in `props.me`. A served store reads a profile from `x-graview-profile` and `x-graview-profile-name` exactly when it believes the seat's headers, and otherwise from its host's `seatOf`.
  
  `a-view-keeps-its-own-values-for-whoever-is-looking.test.ts`, `a-view-held-up-or-proposed-keeps-to-its-own.test.ts`, `what-the-view-is-told-and-what-the-host-holds-agree.test.ts`, `drawings-of-one-view-share-one-line-to-the-host.test.ts`, `a-profile-is-a-person-under-one-account.test.ts`, `a-profile-reaches-only-what-its-account-does.test.ts`, `a-profiles-person-is-only-ever-its-own.test.ts`, `a-profile-changes-nothing-where-no-kind-is-the-people.test.ts`, `a-served-store-carries-a-profile-as-it-carries-the-seat.test.ts`, `a-served-store-holds-a-profile-to-its-shape.test.ts` and `a-profiles-first-act-lands-the-same-on-the-page-and-the-server.test.ts` hold it; `guest-sandbox`'s new `mine` transport and `verify-who` drive it in a real browser ("a view's first draw has what it keeps, from one read of its own name and no ask of its own"; aProfileIsNamedToTheRoomAsThePersonAtTheScreenAndTheirAccount).
  
  A hosted page carries 3.7 KB more up front, and one handed a compiled app 3.5 KB.
  
  Compatibility: ops and primitives — an op's author may carry an optional `profile`, and the first act of a seat with a profile adds one op, with no act, that makes its person (`docs/stability.md`). A downgrade reads such a log and folds it the same, ignoring `author.profile` and reading `$me` as the account, but its undo counts that op as part of the batch: it takes the person back with the first act, or refuses where a later act stands on the person; another seat with the act's grant is refused undoing that batch; its batch sentence says "Mia joins"; and an undo made there outlasts it, since this build then reads the person as removed for good and refuses that profile's `$me`, the account's own unaffected. Stored formats — unchanged. The wire — new: the guest protocol's `mine` request and `mine-answer`, a frame's host dropping the request unread, `GuestProps.mine` and `GuestProps.me`, and the seat headers `x-graview-profile`, `x-graview-profile-name`, `x-graview-for-profile` and `x-graview-for-profile-name`. The declaration and check finding codes — new: `people-unmakeable`, a warning; and a seat's requested id, or one its code act adds, holding a `~` is now refused. Derived tool names and input schemas — unchanged, except that a seat with a profile that has and can have no person is not offered an act that says `$me`. The JavaScript API — new, optional: `ViewerState`, `viewerState`, `SeatProfile`, `Author.profile`, `meOf`, `profileOf`, `profilePersonId`, `meIn`, `withValidProfile`, `graview.mine`, `mountWorkerView`'s `draft`, a worker view definition's `keepsNothing`, a mutation's `doneAsMe`.
  
  What Graview Cloud does: implement `ViewerState` over `viewer_state` and `/graview/mine` and hand it to the mount as `viewerState`, bound to the seat's viewer id, with its caps said as sentences; say `profile: { id, name }` on the principal `seatOf` returns (and on the client's `principal`), and key a socket's seat by it (`seatKey`); expect a profile's person at `user:<account>~<prf_id>`, and rename it with the member's own (`people.ts`) if a profile's name changes, since the framework only makes it. Retiring a profile by removing its person is for good under that id: `$me` then refuses and is not offered, so a profile brought back takes a new `prf_` id. An account id holding a `~` has no `$me` where a kind is the people: check none of yours do. A record may hold one where your own system author, a sync's mapping among them, asks for it; a seat's act may not.
- d8d0d74: A worker view can span the whole window at every width. `bleed: true` takes the page's gutter back on a phone, and at a desk or a tablet the view stayed in the page's column, so a full-bleed editorial home read as a card boxed in 1,120 pixels. A manifest that says `bleed: "full"` now draws its view across the page's whole width, less the safe areas, on a desk and a tablet as on a phone: the home's, a record's under its heading, a kind's list page drawn by its view, and a place's, frame and all. Where the page opens on the view — the home, and a place whose view says `heading: "own"` — its first band starts right under the bar, with no top gutter, at every width; the app's line over a home's view is said to a screen reader only, so a view that wants it on the page draws it. A place whose header holds more than its title, a section's trail or a narrowing, is not flush: that stays above the view with the page's spacing, so a person keeps where they are. The page says its own width as a container (`data-graview-page-spans`, `container-type: inline-size`) and the view's slot reaches `calc(50% - 50cqw)` either side, so the width is the face's — the window's on its own, the element's in an embed, what a design's shell gives its pages beside a rail or in a centered grid — never `100vw`, which counts a desk's scrollbar. What bleeds is the view alone: where it fell back, was stopped by the host with no page of the app's to fall back on, threw, or did not exist yet in a past being shown, the slot goes back to the column with the page's spacing and the app's line drawn; the kind's page blocks under a record's view keep the record's column, and a draft's line keeps the page's gutter. `bleed: true` means what it meant.
  
  `checkManifest` takes `true`, `"full"` or nothing, and refuses anything else by saying so: `The view's bleed is "wide": it is true, "full", or left out.` `markBleeds` takes how (`true` or `"full"`), may say so again, the last saying being what holds, `bleeds` is true of both, and `bleedsFull` says the second. The `graview-view-drawing` skill says it.
  
  The unit tests `a view that bleeds full spans the window at every width` and `a view that bleeds full holds only what is the view's` (guest) hold it, and verify-address measures it at 390, 1024 and 1440 on all three engines: `aViewThatBleedsFullSpansTheWindowAtEveryWidth`, `aViewThatBleedsFullStartsFlushUnderTheBar`, `aViewThatBleedsFullThatDidNotDrawKeepsTheColumnAndTheLine`, `aTrailOverAViewThatBleedsFullKeepsItsSpacing`, `aViewThatBleedsFullSpansWhatADesignsShellGivesIt`, `aFramedPlaceAndAListThatBleedFullSpanThePage` and `whatStandsWithAViewThatBleedsFullKeepsThePagesGutter`. The pages face grows by 1,561 B (523 B gzipped), every face by 1,835 B (656 B), the embed with the studio handed in by 1,576 B (557 B) and the guest host registering a worker view by 284 B (73 B), under raises of those budgets (`scripts/budget-raises/a-view-that-bleeds-full-*.json`).
  
  Compatibility: the declaration — a worker view's manifest takes `bleed: "full"`; every manifest that passed still passes. The JavaScript API — `@graview/react` (and `/provider`) exports `bleedsFull`, and `markBleeds` takes an optional second argument. The look — unchanged for every view that does not say `"full"`; a page holding one that does is wrapped in a `data-graview-page-spans` box, its slot is `data-graview-bleed="full"`, what stands under its view is `data-worker-view-beside-under`, and the phone-only rules now name `[data-graview-bleed=""]` and `[data-graview-bleed-top=""]`; a worker view with nothing to draw in its stead leaves an empty `data-worker-view-fallback` element where it left none. Ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. Check finding codes — unchanged. Derived tool names and input schemas — unchanged.
  
  What Graview Cloud does: nothing to change; a view whose manifest says `bleed: "full"` spans the window once it is on this version.
- 74fbee0: The inbox opens on what needs you (Roadmap f-inbox-needs-you-first). "Kinda confusing and hard to find what I need": the bell's badge read 4, "Inbox — 2 waiting for you, 4 changes", and the 4 was Activity, which asks nothing of anyone; it could open on Activity with suggestions waiting; For you was one undivided list; a broken rule was a separate orange dot by the avatar saying `quote = —`; and a person who kept saying No to a suggestion had no way to stop that kind of thing.
  
  The bell counts only what needs this person: suggestions and proposals they may decide or vote on, the rules broken that they could fix, and every host notice marked as needing them, read or not, so the bell and the list agree. Its name says so, "Inbox — 3 need you: 1 rule broken". An unread notice that asks nothing draws the bell's dot, with no count, and its name says "Inbox — 1 new update". Activity's count is on its own tab. It opens on For you whenever something there needs them, wherever it was left, and holds the tab once it has opened.
  
  For you is two parts, each with a one-line empty state: **Needs you** (suggestions grouped by record, proposals, broken rules, host notices marked as needing you) and **Updates** (the rest: other notices, what was done while you were away, a suggestion or a rule this seat cannot answer, and what you said not to suggest). Answering a row takes the keyboard to the next row, whichever buttons it has.
  
  A broken rule stands under Needs you in words, "Crumbs Bakery is booked but has no quote", with its fix by its own label. A fix that needs nothing more is made at a press, and one refused is said in words; one that asks for something, and the sentence itself, open the acts on the record. The `Standing` dot says only that all is well, and is not drawn while a rule is broken: a custom shell that draws `Standing` alone, with no `Inbox` beside it, says nothing while a rule is broken, and should draw `Inbox`, as the launcher now does. A standalone `PagesApp` keeps its link to the problems, with no badge. A scene's skip link, a seat's "what is wrong" and a first look's `problems` anchor go to the bell, on For you.
  
  Activity says what it means: "undo +1" reads "Undo 2 changes", the history icon reads "As it was", and a template's example batch, named `examples` or `examples:<template>:<stamp>`, reads "Example records from the template" with "Remove examples", which takes back that batch and nothing else. No client may name either id.
  
  "Don't suggest this kind of thing" stands beside No, on what the app's own tidying actor suggests (an automated author marked `tidying: true`, as `TIDYING_ACTOR` is), for a seat whose grants reach that kind on any record, and every suggestion of it now waiting. `stopSuggesting(store, id)` on `@graview/core/tidying` declines the suggestion and its kind (`suggestionKind`: a link by its relation, an edit by its act and the fields it writes, anything else by its act, whatever it is about). Whatever else the actor has waiting of that kind leaves every tray, a suggestion of several only when all its calls are stopped, and `suggest` and `dream` refuse the actor that kind from now on (`stoppedKind`). The store refuses the actor making that kind on its own too, in a change with any call of it. A declared workflow, an importer and a chat agent are told nothing of it: a person asked the actor to stop suggesting, and did not turn off their own workflow. A suggestion with a field the stop does not name is still asked about. Its words say the kind and name no record, "Stopped suggesting changes to the note of tasks". It is a row of Activity with its Undo, and `stoppedSuggestions(store, principal?)` lists what stands, which Updates offers with "Suggest again" to whoever may lift it. A checkpoint keeps its batch, its words and its kinds (`KeptStop`), so it can still be listed and lifted after its op went to the archive, by an ordinary undo of its batch. A person's proposal of that kind still waits.
  
  The store judges a stop wherever it comes from: an undo saying `lineage.stopsKind` from a seat that may not decide is refused, on the socket as anywhere, and so is taking one back; `liftedStop` is the store's alone. A served page holds a tail of the log, so the state and the welcome say what it may no longer hold (`stops`, `stoppedKinds`), for its tray, its bell and its way back, and the way back stands behind a checkpoint on a local store too. The bell brings its own look, and Activity's digest now comes from `@graview/core/history`, so `@graview/core/tidying` loads with the tray.
  
  The unit tests `a-person-stops-a-kind-of-suggestion`, `a-stop-is-held-to-who-may-say-it-and-what-it-says`, `stopping-a-kind-leaves-workflows-and-agents-alone`, `a-stop-is-judged-on-the-wire` and `the-inbox-opens-on-what-needs-you` hold each claim; the `desk` harness holds the launcher's bell as `theDeskDrawsTheBellWithItsOwnLook`, and the `chrome` harness holds the rest in a browser on both faces as `theBellCountsWhatNeedsYouAndNotWhatHasHappened`, `theInboxOpensOnForYouWhereverItWasLeft`, `forYouIsNeedsYouAndUpdates`, `aBrokenRuleIsSaidInWordsWithItsFixAndNoDotOfItsOwn` and `aKindOfSuggestionIsStoppedRememberedAndTakenBack`.
  
  Compatibility: the look — the bell's count and name change as above, an unread host notice not marked `needs` is no longer counted on it and draws its dot, `[data-testid="standing"]` and its `problems` popover are gone while a rule is broken (the rows are `[data-testid="problems"]` under Needs you), and `Standing` no longer takes a press; a standalone `PagesApp`'s `standing-link` has no `standing-count`. The JavaScript API — new, optional: `HostNotification.needs`; new on `@graview/core/tidying`: `stopSuggesting`, `stoppedSuggestions`, `stoppedKind`, `stoppedIn`, `suggestionKind`, `suggestionKindWords`, `mayStopSuggesting`, `isTidyingActor`, `servedStops`, the types `KeptStop` and `ServedStops`; `Author.tidying`; `Store.stopsServed`; `suggestionsMayWait` on the main entry; `digestWords`, `foldDigests` and `typedRowWords` on `@graview/core/history` as well; `keptDeclines` takes the ops and meanings it needs to keep a stop; `inboxWords` on `@graview/primitives` now takes the count, the rules' words and the new updates; the `problems` popover name is gone from `POPOVERS`; a dream's outcome may be `stopped`. Ops and primitives — unchanged in shape: an undo that declines a suggestion may carry `lineage.stopsKind: true`, and one that lifts a stop behind a checkpoint `lineage.liftedStop: true` with an `undoes` naming the archived op, each of which an older build keeps as an unknown lineage key. A seat is now served an undo withheld where its target is withheld. Stored formats — `Epoch.declines` may hold a kind's key, `∀` and the kind, and its entries an optional `stop`, additive within format 1, ignored by an older build, which forgets the stop if it compacts again (`docs/stability.md`). The wire — additive: `stops` and `stoppedKinds` on the state, the welcome and a `/graview/since` answer that brings ops, absent where there are none; a stop is an undo with its intent and lineage, and lifting one is an undo of its batch, and either from a seat that may not decide is refused, as is `lineage.liftedStop` from anyone. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
  
  A hosted page grows 0.2 KB up front, minified, for the few lines the store asks about a stop; it takes 2.6 KB off the scene face before it draws, since `@graview/core/tidying` now loads with the tray. With the rest of its batch the scene face measures 1_133_632 B, minified. Cloud's worker grows 17 KB.
  
  What Graview Cloud does: mark its notifications that ask something of a person, proposals to review and failed workflows, with `needs: true`, for they stand under Updates and are not counted until it does; its example batch, `examples`, already reads as such. Mark the author Cloud dreams and suggests as with `tidying: true`, as `TIDYING_ACTOR` is, or a stop does not bind it and "Don't suggest this kind of thing" is not offered on what it suggests; a `cloud:triage` or an importer stays unmarked. A suggestion kept before this version by an unmarked actor stays unstoppable: it has no such button, and marking the actor reaches only what it suggests from then on. Load `@graview/core/tidying` wherever a store takes undos from clients, as `@graview/ship` does, or a stop is refused.
- 476cd4e: An owner can flip between a few strong ways to show a kind's list or a place, and keep the one that fits. "Other ways to show this" on the page's menu draws two to four options ahead, in the page's real records, under its heading: a board where a choice has values, a calendar where a date has them this month (a list in date order where they all fall elsewhere, never an empty month), a grid where a link joins two kinds, cards, rows by a choice, and the places the kind already has. Flipping shows one and hides another, with nothing drawn or fetched at the press and the page as it stands one arrow away. Nothing is written until Keep, which is one change to the app with one Undo after it. It takes no model, so it works with AI off; a model a host lent adds one more, judged like the rest. Each option passes the host's composer before it is offered and is dropped if it shows none of the records. Only a seat that may change the app sees it, and never on a list that would not change: a product design that replaces a kind's list page is offered no other ways there, nor is `?drawn=built-in` or an address that narrows the list, though a place still is, because what draws it changes. A place that keeps to some of its records (`where`, a `limit`, hidden columns, a board's `cap`) or says more than them is offered none, because another way would lose that, and a kind's list does not open as one. Keeping never removes a lens: a lens a former keeping made stays off the lists and is used again when the same option is kept. What is kept is remembered in this browser and ranks the next offer, a choice for this kind counting most; an undone one is forgotten.
  
  Keeping one on a kind's list needs the list to open as a place, so a declaration can now say that itself: `pages.lists.<kind>.opens` names a lens over the kind, and the list's address draws that place's picture and forms under the list's own heading, with the list the app draws by itself at `?drawn=built-in`. An address that narrows the list (`q`, `archived`, `by`, `with`, `past`, `sort`, `group`, a relation, and `filter` where the place flows) draws the list, so Find and a link keep working. `arrange-pages` sets it (`"opens": { "task": "Tasks by status" }`, null gives the list back), it follows its own lens when that lens is retitled, and it clears when that lens is removed.
  
  A host stands at one seam, `displayOptions` on the provider and the embed: `offers(asked)` hands in further options as lenses, now or as a promise that joins without moving what is shown (a malformed offer, or one drawing what is already shown or offered, is passed over, and a throw is nothing said), `chosen()` adds what it remembers being chosen, and `onChoice(heard)` is told what was kept, what it was kept from, and when that keeping is undone.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — added: `pages.lists.<kind>.opens`, `arrange-pages`' `opens`, and the warning `list-opens-no-place`, and `graview describe` says what a list opens as; a declaration that compiled still compiles, and a stored app reads as it did. Derived tool names and input schemas — unchanged, beyond `arrange-pages`' new key in the edit vocabulary.
  
  What Graview Cloud does: nothing to change for the feature to work, since it uses `composeChange` and `onProposeChange` as Better UI does. To feed it from what people building other apps kept (feature:f-learn-from-consenting-builders), pass `displayOptions` to `mount`. A product design that replaces a kind's list page is offered no other ways there, and may read `pages.lists.<kind>.opens` if it wants to honor one set elsewhere.
- Updated dependencies [c759184]
- Updated dependencies [78f4c9c]
- Updated dependencies [7393d79]
- Updated dependencies [74fbee0]
- Updated dependencies [476cd4e]
- Updated dependencies [716879f]
- Updated dependencies [80a3c75]
  - @graview/core@0.1.70
  - @graview/tools@0.1.70
  - @graview/layout@0.1.70
  - @graview/render@0.1.70

## 0.1.69

### Patch Changes

- Updated dependencies [5705484]
  - @graview/core@0.1.69
  - @graview/layout@0.1.69
  - @graview/render@0.1.69
  - @graview/tools@0.1.69

## 0.1.68

### Patch Changes

- cd45eb9: A focused record's kind tag is drawn whole on the GPU path. The tag stands astride its panel's top edge, and a captured view draws only its host's box, so on Chrome 157 the scene cut the tag at that edge: the upper half of its border and words were missing where the DOM path drew them. A district's host already grew its box by what it draws past it (`data-graview-outset`); a focused record's host now does too, on the GPU path only. Where the tag stands is already known — the host places it against the panel — so its overhang is taken from that, not measured: the box grows upward by the tag's reach above the edge and a few pixels for its border, as padding, so nothing inside moves, and a panel centered lower in its box than the tag reaches asks for nothing. The tag is now placed against the layout's box and carried into the box the outset grew, so it does not move by its own outset. No other host is measured.
  
  The `renderer` harness gains `onTheGpuAFocusedRecordsKindTagIsDrawnWhole`: with a task in focus, the tag lies inside the box its host is captured as, stands where the DOM path stands it, and hiding the tag takes at least three quarters as much away from the strip above the panel's edge on the GPU path as on the DOM path. Each path is held against itself, the tag shown and then hidden, because held against each other pixel for pixel, the antialiasing on a texture SwiftShader samples differs by as much as a cut costs a tag this small. On Chrome for Testing 157 hiding the tag changed 20% of that strip on the DOM path, and on the GPU path none of it before the change and 22% after. Test: `a focused record's kind tag is captured whole` (react). Every face grows by 249 B (59 B gzipped) and the embed with the studio handed in by 249 B (79 B) under raises of those budgets (`scripts/budget-raises/gpu-kind-tag-drawn-whole-*.json`).
  
  Compatibility: ops and primitives are unchanged in shape; on the GPU path a focused record's host carries `data-graview-outset` and is captured that much taller, with its layout box where it was. The look on the DOM path is unchanged. Stored formats are unchanged. The wire is unchanged. The declaration and the check finding codes are unchanged. Derived tool names and input schemas are unchanged.
- Updated dependencies [cc22c49]
  - @graview/tools@0.1.68
  - @graview/core@0.1.68
  - @graview/layout@0.1.68
  - @graview/render@0.1.68

## 0.1.67

### Patch Changes

- daf3c02: A district's name stands under its plot on the GPU path, and its name and landmark are captured whole there. When Google Chrome stable became 157, the first stable whose element capture the scene draws with, the Nightly's GPU shard went red at an unchanged commit: from altitude every district's name was drawn at the top of its plot, over its own buildings, where the DOM path draws it under the plot. Chrome Canary 159 on Metal drew it the same, so the fault was the framework's and not the browser's. The plot's two lengths (`--graview-front-y`, where the plot's front vertex lies, and `--graview-center-y`, where its center lies) were handed to a view's host on the DOM path only. On the GPU path the name's `top: calc(var(--graview-front-y) + 4px)` was therefore invalid and fell to the top of the box, and the showings and the landmark lost their places the same way.
  
  Both paths now hand the host those lengths. Handing them on was not enough by itself, because the capture takes an element's box and nothing outside it: once placed, the name hanging under the plot was cut off and the landmark lost its head. So on the GPU path a district's host measures how far what it draws reaches past its layout box on each side, and grows its box by that much. It grows as padding, so nothing inside moves, and it says how much in `data-graview-outset`. The capture path reads that outset onto the view it plans (`PlannedView.outset`) and draws the bigger box with the layout's box where it was, so its texture, its reported geometry and its placement are the box the browser rasterizes, and its connectors still run from the layout box's center. Only a district on its plot is measured. A focused record's kind tag, which sits across its panel's edge, is still cut at that edge on the GPU path.
  
  `@graview/render` exports `OUTSET_ATTRIBUTE`, `outsetText` and the `Outset` type. The Nightly's GPU shard moves its pin from Chrome for Testing 156.0.8078.79 to 157.0.8103.38. Tests: `a view that draws past its box` (render's frame plan); a new `renderer` harness claim, `theTwoPathsDrawTheSameCityFromAltitude`, which on Chrome 157 failed at 1.4% of the city's pixels before this change and holds at 0.2% after it; and `aDistrictsNameDoesNotMoveWhenDragged` (navigation), which now also holds that the name is under its plot and not over it. The scene face before it draws grows by 2.2 KB, and every face by 2.4 KB (0.8 KB gzipped), under raises of those budgets (`scripts/budget-raises/a-district-name-captured-under-its-plot-*.json`).
  
  Compatibility: ops and primitives are unchanged. Stored formats are unchanged. The wire is unchanged. The declaration and the check finding codes are unchanged. Derived tool names and input schemas are unchanged.
- ead985b: The menu at the pointer opens at the pointer in Safari. A right-click on a task's card in the scene, or on the scene's ground, opened the menu in Safari 18.0 almost wholly under the window's bottom edge at its left, with only its title showing, where Chrome opened it at the pointer. The pane's left and top were written and computed where they belonged (544px, 343px), but its box stood at (0, 852): where the pane falls in the page's flow, under the scene, which is where WebKit stands a box in the top layer that has no left or top. The menu's pane is inside the scene's box, a size container, and the engine had not laid it out again after the pane went into the top layer; writing its left and top again, or hiding and showing it, did not move it either (WebKit bug 285534, "popover is still dirty after layout"). On the routed face the menu is outside that box, and Safari opened it at the pointer there.
  
  `placePane` now reads the pane back once it is placed. Where a pane in the top layer is not drawn where its left and top say, its position is changed and changed back, so the engine lays it out again at the place written; the keyboard stays where it was. Every popover in the family is placed by it, so each is held to the same.
  
  Playwright's pinned WebKit lays the box out and so never showed the fault; it was reproduced, and the change seen to mend it on the scene's card and its ground, in the macOS system WebKit that Safari 18.0.1 runs, driven through a `WKWebView`. The `scene-menu` harness gains `theMenuOpensAtThePointerInEveryEngine`: a right-click on a task's card in the scene, on the scene's ground and on a task on the place's page opens the menu with its corner within a few pixels of the pointer and wholly inside the window, in Chromium, WebKit and Firefox. Test: `a pane in the top layer is drawn where it was placed` (react). The pages face alone grows by 207 B (77 B gzipped), the embed with the studio handed in by 207 B (110 B) and every face by 207 B (235 B) under raises of those budgets (`scripts/budget-raises/safari-menu-at-the-pointer-*.json`).
  
  Compatibility: ops and primitives are unchanged in shape; the look changes only in Safari, where a popover in the top layer now stands where it was placed. Stored formats are unchanged. The wire is unchanged. The declaration and the check finding codes are unchanged. Derived tool names and input schemas are unchanged.
- Updated dependencies [daf3c02]
- Updated dependencies [c1b5755]
- Updated dependencies [4fc856f]
- Updated dependencies [29b8e03]
- Updated dependencies [0532aaa]
- Updated dependencies [bb7e4d7]
- Updated dependencies [755d603]
  - @graview/render@0.1.67
  - @graview/core@0.1.67
  - @graview/tools@0.1.67
  - @graview/layout@0.1.67

## 0.1.66

### Patch Changes

- 45f9947: Right-click any page to make it better, and a menu that opens on what you want, Roadmap feature:f-make-any-page-better. Changing how a page looks was offered only inside a worker view, under three rows of its own; on a page the app draws by itself — the Tasks list, a task's page, the home — a right-click never offered it, and "make this page look better" typed in the menu went to the record quick ask, which answered about a task.
  
  The menu now opens with its field first, "Tell Graview what you want…", focused where there is a mouse. Under it are two buttons, Chat (the quick ask and its plan) and Better UI; as words are typed the Fast slot lights the one they belong to (`aboutTheLook`), Enter goes to the lit one, a click, Tab or an arrow chooses the other, and pressed with the field empty each opens its own card. Both are real buttons with names, and the lit one says so (`aria-pressed`). Below them, Suggested: two or three things the Fast slot picks in one call from what was rated well here before, the obvious acts on the record filled in and what the page lacks, each marked 💬 or ✨ for the way it goes and worded as the act alone; it fills in without moving the menu's top, and a pick runs through its way's card. A suggestion never says a row again: an act is offered with its answer in it ("Set the status to Doing", the next of the record's choice; "Finish “Pay the deposit”" for an act that asks nothing), one whose answer cannot be guessed is left to its row, and anything a row below says as it is is dropped (`filledActs`, `notARow`). What is true about the record ("Is connected to nothing yet") is read after More… with the rest, not between Suggested and the acts. Then the first four acts and More… for the rest, which hands the keyboard to the first of them; what the seat may not do is said at once where the acts leave room, and behind More… where they fill it; typing filters all of them, and the up arrow from the field goes round to the last row. The heading names only the thing ("Someday · list"). On a phone the same column is a sheet from the bottom. Worker views and the scene's menu are laid out the same way. `MenuSection.mode` (`MenuMode`: its id, label, mark, what words it claims, how it opens and its nudges) replaces `takesWords`.
  
  Better UI is a conversation beside the page. On a page the app draws — a row, a card, the heading, the page's ground — or a part of a worker view, it is offered to a seat that may change the app, names the part as a person would (a kind's list by its plural, a group by its heading's words, a record's page as every page of its kind, "Task page"; the home "Home"), and opens a panel docked flush under the app's bar at the right, down to the window's foot, on the shell's own surface with one line between it and the page — the bar spans the window as always and the page gives up the width beside it, so the panel never stands over what it changes; below 1100 pixels it is a drawer over the page's right side, and on a phone a sheet from the bottom with room left below the page. A chip says what the conversation is about ("About: Tasks", or the part pointed at by its own heading, "About: Someday"), handed to the agent beside the person's words, which are kept exactly as typed. The person says what should change (or presses "Make it easier to read", or "Point at a part…" and drags over it), and Graview answers in short plain sentences and acts, its steps shown as it takes them ("Looking at Tasks", "Drafting: cards side by side, each with its status and date", "Check: dates lost on 3 tasks — fixing", "Check: nothing lost — it's on the page"), with the time it has taken and Stop, which puts the page back at once. Where the page's settings can say it, the quick way still lands in seconds with no conversation needed: the Fast slot says whether they can (`specCanSay`), the light model drafts the least edits over the view spec (`draftPageSpec` on `@graview/tools/section`: `set-view`, `set-glance`, `set-page-fields`, `arrange-pages`' `sort`, `group` and `filters`, `set-label`, `set-format`), the host's composer judges them (`composeChange`), and the page is drawn with them on this page only through the host's new `onDraftChange` (`DraftChangeHost`).
  
  Otherwise Graview's agent makes a new design the way a connected chat does (`runDesignAgent`, `DESIGN_AGENT_SYSTEM`), on the host's new design slot (`HostAi.design`: quick enough to talk with, good enough to keep what a page shows; unsaid, the Thinking slot serves it), and where the slot streams (`ThinkingProvider.stream`) the panel shows the agent's sentence as the model writes it, then how far into the design it is ("Tasks are cards side by side… — writing it, 109 lines so far", `writingSaid`), never its code: one plain request a step, each answered as one JSON object — what it says and what it does — so any model a host lends works. It looks at what the page draws, record by record (`lookOf`: headings, each record's words and the heading it sits under, how they stand), reads the records it is handed, and drafts a whole script; the page draws the draft under a cover where nobody sees it and judges it — the host's checks of a view's code, a style rule the host would strip (`cssFindings`), `compareViewRevision` for a part of a view, and what the page showed against what the draft shows (`drawnFindings`: no record and no heading lost, nor a record shown more often than the page showed it; each record still saying what its row said — its status, its dates, its counts, in its own words or the same day said another way (`rowSays`) — unless the person asked them away; each record under the heading it was under unless a regrouping was asked; no heading twice; no markup, field name, raw date or `undefined` shown as words). What the checks found and what the draft drew go back to the agent as the result of its step, never to the person as a refusal; it fixes them and drafts again until one passes, says it is done, or asks the person. A draft that passed is drawn on the page itself: the panel holds Before and After, Keep and Discard, and says what changed in the code's words, measured from the page (`describeChange`), never the model's account of itself. Keep makes it the page, as one change with one Undo; a new design replaces the kind's list, a record's page or the home's body, and the page the app draws stays reached by "Original" under its heading (`?drawn=built-in`). The conversation goes on after a draft and after it is kept ("make the dates smaller" changes the draft or the kept design). The agent is handed, per record, what it must show and where it sits (`checklistOf`), how the page grouped its records, read from the graph (`groupingRule`), the page's own markup to start from, and a date rule that keeps a stored day from becoming the day before. The words say "This changes how Tasks looks for everyone in this app." and never "view", "spec", "host" or "stylesheet". The 30-second light-model loop, Try harder and "I couldn't keep…" stop of the version before are gone.
  
  `KeptViews` gains the optional `fork(fork)`, `draftFork(fork | null)` and `forked()` (`ViewForkKept`, `ForkedPage`); `withMemoryRevisions` keeps them in memory; `checkViewForkHost` on `@graview/core/conformance` runs a host's door as the page does. The embed draws what `forked()` lists over the app's views, and a page's card outlives a host's `setApp`. On `pnpm dev` the dev server's model door (`aiDevProxy`) now waits as long as the model thinks rather than dropping the request at fetch's five-minute headers timeout, which a reasoning model drawing a whole page can reach; it answers `tier: "design"` with the design model (`GRAVIEW_AI_DESIGN_MODEL`; on xAI `grok-4.20-0309-reasoning`, which drew Tasks, Home, a task page and Lists in 31–62 seconds an answer where `grok-4.7` took two to eight minutes; Claude Sonnet and GPT-5.4 on the others) and streams an answer asked with `stream: true` as lines of JSON (`{ "delta" }`, then `{ "text", "usage" }`) from chat completions' and the Messages API's events, the probe saying `design` and `streams`; `dev-ai`'s door lends the page a design slot that streams; the todo example lays a kept change over its code app, shows a draft on the page alone and draws a page's new design in place of Things' own. Tests: `a-new-design-is-made-in-a-conversation`, `a-built-in-page-is-made-better-spec-first`, `a-built-in-page-s-part-is-named-as-a-person-would`, `a-page-made-its-own-view-is-drafted-kept-and-undone`, `a-section-is-revised-alone-and-the-rest-kept-byte-for-byte`, `typing-in-the-menu-filters-its-rows-and-asks-about-what-it-is-on`, the opt-in `a-page-made-better-is-routed-on-real-jev-live`, and `verify-page-better`, `verify-section` and `verify-menu` in Chromium and WebKit; `graview-view-specs` says how a person makes a page better.
  
  A new design keeps what a person could do on the page, and Graview says what its controls do only as pressing them found. Every draft, a worker view's or a page's new design, has each of its controls pressed before anybody sees it — run headless for the seat in a worker of the page's own, each bound act rehearsed with nothing applied, each link followed (`checkPresses`, from the press check of `@graview/guest/headless/presses`) — and a control that does nothing, throws or is refused goes back to the agent as a finding. What the page let a person do on each record is a check of its own: a record whose row had a control (a circle that finishes it) must still have a press bound to the same act (`data-act` with `data-record` its id, accepted when pressed), and a record that opened by its name must still open (`pressFindings`); a checkbox or a button bound to nothing fails, and so a draft with one is never shown. The agent is handed the acts a press may ask for on the kind (`acts_a_press_may_ask_for`, each with its title, the argument the record goes in and the yes-or-no field it marks) and taught the bound presses (`data-act`, `data-record`, `data-prefill`, `data-save`), and a new design's manifest lists those acts (`forkManifest`'s `acts`). What a passing draft's controls do is said from what pressing found ("Pressing each control checked it: Mark it done works on 3 tasks and 3 open their pages.", `pressSaid`); a sentence of the model's about what a control does is not said for it (`CONTROL_WORDS`). Told "it doesn't work" or "I can't mark them complete" (`IT_DOES_NOT_WORK`), Graview presses every control of the design on the page first, says what it found, and hands that to the agent (`the_controls_as_pressed`) before it says anything of its own; those words never go to the settings path. A view's place lends `presses` where the embed lent it the headless run (`lendViewPressing` on `@graview/guest/host/pressing`, `pressedHere` on `@graview/guest/headless/pressed-here`), so a guest host alone carries none of it; a page that draws `PagesApp` itself lends it the same way, as the todo example does. A press must show that it landed, and that is a check, not a request: each act a draft binds is applied in a copy of the store nobody sees, once for each state its records are in, and the draft is drawn again from the changed records — the record it was pressed on must be drawn differently after (its words or its control), or the agent is told "Pressed on “Write the brief”, it lands, and the design draws “Write the brief” just as before it"; and a press that changes nothing where it stands (finishing a finished task) is told with the act that would, one that writes the same field ("Bind its press there to “reopen” instead, as the page did"). On the todo example's dev server, an act done on a page drawn with a change — finishing a task from a kept design — reaches the store the browser remembers as the same op, and is still done after a reload; only the change to the app is kept until the page reloads (`forwardActs` in `apps/todo/src/dev-change.ts`). The conversation scrolls under the panel's fixed header with the newest message at its foot, and its first message is never cut off behind the header or the About chip. A record's row that has a control is read as such (`DrawnRead`'s `presses` and `opens`). Tests: `a-new-design-keeps-what-a-person-could-press`, and `verify-page-better`'s `aDraftWithACheckboxBoundToNothingIsNeverShown`, `whatAControlDoesIsSaidOnlyAsThePressCheckFoundIt`, `aKeptRedesignFinishesATaskAndUndoPutsItBack`, `itDoesntWorkMakesGraviewPressEveryControl`, `theConversationsFirstMessageIsWhollyVisible`, `aPressThatDrawsNothingNewIsFedBackAndTheNextDraftShowsIt`, `aPressThatChangesNothingWhereItStandsIsFedBackNamingTheActThatWould` and `aFinishFromAKeptRedesignIsStillDoneAfterAReload`, and `anActDoneOnAChangedAppIsKeptInThePagesOwnStore`.
  
  The scene's menu offers ✨ Better UI too, and says true things when nothing applies. A right-click on a place or a record in the scene offered Chat alone, and below the columns of the todo example's "The lists" it said "Nothing can be done with a list yet — nothing this app declares acts on it" of an app that renames a list and adds a task to it: the menu was about every list at once. Now a right-click on a place in the scene ("The lists") or on a record (a task: "Tasks") offers Better UI for that part of the pages; pressed, it switches to the pages, goes to the part's page and opens the panel there, which says "From the scene: Better UI changes how “The lists” looks on its page here, for everyone in this app." — carried across the switch in the tab's session, so a host that draws the pages at their own address works the same. A right-click in a list's column, between its tasks, is about that list and offers its acts (`holderFrom` on `@graview/react`'s card host: the nearest part around the pointer that holds one record and only what is linked to it). And where nothing is offered, the menu says why in plain words — "Nothing here is done to all the lists at once. Right-click one list to see what you can do with it.", or "There is nothing to do with a list in this app yet." only where that is so — and a read-only field's hint says "nothing in this app changes" it. On main the empty-menu sentence and the menu about every list were the same; Better UI in the scene is new here. Tests: `a-right-click-in-a-records-column-is-about-that-record`, and `verify-scene-menu`'s `aRightClickInAListsColumnInTheSceneOffersItsActs` and `aRightClickOnAPlaceInTheSceneOffersBetterUiAndOpensThePanel`, in Chromium and WebKit.
  
  What a hosted page loads up front is 0.6 KB more up front (566 B minified, 210 B gzipped; 566 / 164 handed a compiled app): the host's `onDraftChange` handed through, and the frame drawing what the host's views list as forked. Before a face draws, the scene face measured 1_112_586 B, 741 more than main (the limit is 1087 KB, from 1086 KB), and the budget raise files ask the pages face alone for 1.6 KB minified and 0.5 KB gzipped more, every face for 2.5 KB minified and 25.4 KB gzipped (the menu's Suggested, the page's parts, the panel, the judging of a draft, the agent and the drafts as chunks of their own, fetched with the first right-click on a page and the first Better UI), and the embed with the studio handed in for 0.4 KB gzipped. The scene's Better UI and a list's column add 0.4 KB more up front (400 B minified and 200 B gzipped, the same handed a compiled app), the scene face 844 B more before it draws (the limit 1088 KB), and the embed with the studio handed in 0.9 KB minified and 0.4 KB gzipped more. Pressing a draft's controls adds 0.2 KB more up front (200 B minified and 100 B gzipped, the same handed a compiled app: the embed lending the headless run), and the raise files ask the pages face alone for 0.4 KB minified, the embed with the studio handed in for 0.7 KB minified and 0.4 KB gzipped, and every face for 187.5 KB minified and 66.0 KB gzipped: the headless run, the worker view's runtime it draws with and the press check are one chunk, fetched only when a draft is pressed.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged; a host that keeps its views may now keep views made of a built-in page (`KeptViews.fork`), optional. The wire — unchanged. The declaration and check finding codes — unchanged; a page's draft is only ever the existing edit ops, compiled by the checker. Derived tool names and input schemas — unchanged. The JavaScript API — `KeptViews` gains the optional `fork`, `draftFork` and `forked`, with `ViewForkKept` and `ForkedPage`; `checkViewForkHost` is new on `@graview/core/conformance`; the provider, the pages' context and the embed take `onDraftChange` (`DraftChangeHost` from `@graview/tools/reshape`); `MenuTarget` and `PointerMenu` take an optional `page` (`MenuPage`); `MenuSection.takesWords` is replaced by `MenuSection.mode` (`MenuMode`); `partsWanted` is new on `@graview/react/drawing`; `@graview/tools/section` adds `aboutTheLook`, `specCanSay`, `draftPageSpec`, `draftPageView`, `forkManifest`, `notTheSpec`, `PAGE_SPEC_OPS`, `OWN_VIEW_WHEN_SURE`, `mayChangeDeclaration`, `repairTries` (light only, the full model behind `harder`), `DRAFT_WITHIN_MS`, `inTime`, `checklistOf`, `couldNotKeep`, `COULD_NOT`, `readPageViewReply`, `cssFindings`, `drawnFindings` (with `asked`), `rowSays` and `describeChange`, `DrawnRead` and `PageViewKeeps` (with `says`), `draftPageView` and `reviseSection` take `within`, `harder`, `from` and `signal`, answer `last`, `late` and `canceled` where they stop, and repair before they refuse, never answering with a note of what the host left out; `runDesignAgent`, `DESIGN_AGENT_SYSTEM`, `DESIGN_AGENT_STEPS`, `designAgentPrompt`, `readAgentReply`, `checkSaid`, `writingSaid`, `lookOf` and `groupingRule` are new; `HostAi` gains the optional `design` slot and `ThinkingProvider` the optional `stream(request, onText, signal)`; `AiBridgeAsk` (`@graview/core`) takes `tier: "design"` and `stream`; `aiDevProxy` takes `designModel`, with `DesignAgentOptions`, `DesignAgentResult`, `DesignAgentHost`, `DesignAgentEvent`, `DesignAgentStep` and `DesignTalk`; `ViewPlaceHandle` gains the optional `presses(source)` (`ViewPresses`, on `@graview/react`, `/provider` and `/drawing`); `@graview/guest` adds the entries `./host/pressing` (`lendViewPressing`, `viewPressing`) and `./headless/pressed-here` (`pressedHere`); `forkManifest` takes the acts a new design may press and `ForkManifest` gains `acts`; `runDesignAgent` takes `acts` (`ActToBind`) and `pressed`; `@graview/tools/section` adds `pressFindings`, `pressSaid`, `PressSaid`, `CONTROL_WORDS` and `IT_DOES_NOT_WORK`; `DrawnRead`'s records gain `presses` and `opens`; `SectionAsk` takes `fromScene`; a menu opened in the scene is offered Better UI by the menu's section (`sectionFor` with `face: "scene"`). The look — the menu opens with its field, Chat and Better UI under it, Suggested, the first four acts and More…, a sheet on a phone; Better UI opens a conversation in a panel beside the page (a sheet on a phone) whose steps show as Graview works, with Stop, and draws each passing draft on the page with Before and After, Keep and Discard; a page given a new design shows "Original" under its heading. What Graview Cloud does — nothing until it lends `onDraftChange` (its `setApp` with the changed app, and back) and `KeptViews.fork`/`draftFork`/`forked` (its `propose_view` and `apply_view` for a view that replaces a kind's list or page); with `composeChange` and `onProposeChange` alone it already offers the settings path, its steps said and not drawn.
- f00ad0f: The app bar is calmer: the app and its pages on the left; Find, one inbox, a host's tools, the people and a host's Share, and you on the right (Roadmap f-app-bar-calm, which takes in f-bar-status-item and f-scheme-choice-mount). Homeflow's bar held ten things in seven shapes: the name, a Scene | Pages pill, the pages, a Find box, "25 Suggested", "4 Activity", Cloud's "Workspace" and "Send feedback", the people and the person. Every face that wears the one app bar — the pages, the Scene, the whole-page Shell and the embed — now draws:
  
  - **An app menu on the app's name.** A chevron beside the name (which stays the page's heading and the way home) opens a menu that holds Scene and Pages, the one drawn checked, then a host's rows (`appMenu`), then the scheme where a host turns it on (`schemeChoice: { value: "system" | "light" | "dark", onChoose, offers? }`). The Shell's light and dark choice moved there from the person's menu. The menu's rows are fetched with the bar's panes when it is first reached for.
  - **One inbox in place of Suggested and Activity.** A bell, the bar's one size, with one count — what waits for you and what has happened, said apart in its name ("Inbox — 2 waiting for you, 4 changes") — that opens three tabs: For you (what people proposed, what the app's own actor suggests, what was done while you were away, and a host's `notifications`), Activity (the same feed, each change with its way back, and the agent's seat), and Your asks (the quick ask's and the inline AI's kept interactions, `ai.interactions`, not drawn where AI is off). Each open lands on For you where anything waits. The tabs are fetched as the bell is first pressed.
  - **A host's Share beside the people.** `share: { label?, mark?: "lock" | "globe" | "people" | <glyph or svg>, description, link? }` is a button with a small mark and a word whose sentence says who can open the app — on hover, to a screen reader as its description, and in the popover a press opens, with the link to where that changes.
  - **Every tool one shape.** The inbox, the standing, a host's button and Find's magnifier are the bar's 30 px icon tools; a count is a badge, the standing's included. A host's `BarAction` may be `iconOnly: true`, its label the button's name and tooltip, and up to two such stand on a phone's bar too. Find stays a box where the bar has room and is the magnifier below 900 px of the bar's own width (it was 640), opening its box over the row.
  
  The embed's `mount` and the pages' `mount` take `appMenu`, `schemeChoice`, `share`, `notifications` and `onNotificationsSeen`, and their handles `setAppMenu`, `setShare`, `setSchemeChoice` and `setNotifications`, each a change without a reload. The Shell takes `appMenu` and `share`; the provider takes `notifications` and `onNotificationsSeen`, inherited from the provider around it. The graview-embed, graview-host-page, graview-new-app and graview-tidying skills say the new bar.
  
  verify-chrome holds `theAppMenuHoldsTheScenePagesTheHostsRowsAndTheScheme`, `oneInboxIsOneBellWithOneCountAndThreeTabs`, `aHostsShareSaysInASentenceWhoCanOpenTheApp`, `aHostsButtonDrawnAsItsMarkIsNamedByItsLabel`, `findIsABoxWhereThereIsRoomAndTheMagnifierSooner` and `theBarHoldsStillAndNothingOnItOverlapsAtEveryWidth` on both faces of a hosted todo filled as Graview Cloud fills it, the Shell and the routed face, at 1440, 1024, 768 and 390 px in both schemes; every popover of the family is driven there with the rest. The unit test `the-app-bar-is-calm` holds the same in jsdom. A hosted page spends 4.8 KB more up front (0.9 KB gzipped) for the menu's control, Share and the inbox's bell; the tabs and the menu's rows are fetched when first opened.
  
  Compatibility: the look — the app bar changed shape. Removed: the switch on the row (`.graview-bar-faces`, `.graview-bar-face`, `data-switch`, `data-switch-drawn`), the `suggested-button` and the app bar's `activity-button` (Activity's `activity-button` remains only on the studio's own bar), the "N Suggested" and "N Activity" words and `.graview-activity-word` / `--graview-activity-mark`, and the profile pane's `profile-scheme-light` / `profile-scheme-dark`. Moved: `app-faces`, `app-face-scene` and `app-face-pages` are now inside the app menu (`app-menu-open` opens `app-menu`); the Suggested list's `suggested` and Activity's `activity` are now inside the inbox (`inbox-button` opens `inbox`, tabs `inbox-tab-for-you`, `inbox-tab-activity`, `inbox-tab-asks`). New: `app-menu-open`, `app-menu`, `app-menu-row`, `app-menu-scheme-<choice>`, `inbox-button`, `inbox-count`, `inbox`, `inbox-panel-<tab>`, `inbox-notification`, `inbox-empty`, `app-share-open`, `app-share`, `app-share-said`, `app-share-link`, `standing-count`, and `.graview-bar-tool`, `.graview-bar-badge`, `.graview-bar-host-words`, `[data-icon-only]`. Find is the magnifier below 900 px of the bar's width, no longer only below 640. The popover registry (`POPOVERS`) gains `app-menu`, `inbox` and `share` and loses `suggested`; `activity` is the studio's. The JavaScript API — removed outright (pre-1.0): the embed's `switch` option and the `BarSwitch` type, `BarActivity` and `BarSuggested` (now `BarInbox` and `useInboxWanted`), `SuggestedTray` (now `SuggestedList` and `SuggestedCount` inside the inbox), and `Profile`'s and `ProfilePane`'s `scheme` / `onScheme` (the Shell's `scheme` / `onScheme` props stay, drawn in the app menu). New: `appMenu`, `schemeChoice`, `share`, `notifications` and `onNotificationsSeen` on both mounts with `setAppMenu`, `setShare`, `setSchemeChoice` and `setNotifications` on their handles; `appMenu` and `share` on the Shell; `notifications` and `onNotificationsSeen` on `GraviewProvider`; `BarAction.iconOnly`; the types `AppMenuRow`, `BarScheme`, `SchemeChoice`, `BarShare` and `HostNotification`; `Inbox`, `inboxWords`, `badgeCount`, `BAR_FIND_FOLDS`. Ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
  
  What Graview Cloud does: fill `share` with `reachOf`'s sentence (lock for a workspace, globe for anyone with the link or public) and a link to People & sharing, calling `setShare` when sharing changes; hand the inbox Cloud's notifications (`notifications`, marking them read from `onNotificationsSeen`, `setNotifications` as they arrive); add Cloud's App settings, Connections and Appearance to the app menu (`appMenu`, and `schemeChoice` from the person's account Appearance in place of the row that stepped through the three); make Send feedback `iconOnly: true`; and drop the CSS that hid `.graview-bar-host .graview-bar-host-action>span`.
- Updated dependencies [ff3453d]
- Updated dependencies [e3ce13d]
- Updated dependencies [a1d5a55]
- Updated dependencies [3acbbf2]
- Updated dependencies [e04f59d]
- Updated dependencies [ff3453d]
- Updated dependencies [45f9947]
- Updated dependencies [ff3453d]
- Updated dependencies [ff3453d]
- Updated dependencies [2fd0867]
  - @graview/core@0.1.66
  - @graview/tools@0.1.66
  - @graview/layout@0.1.66
  - @graview/render@0.1.66

## 0.1.65

### Patch Changes

- 51e26e3: On a phone, the sheet a chosen district opens leaves the city where it stood (Roadmap feature:f-scene-sheet-keeps-the-city). A tap on a district from altitude opened its sheet over the foot of the screen, and the city was fitted again to what the sheet left: drawn half again as big and somewhere else, under the finger that had just pressed it. The city now stays fitted to the whole ground under a sheet a choice opened (`seen` on `placeCity`): every district keeps its size, and the city moves, as one, only as far as lifts the chosen district — its name and, where they fit, the showings hanging under it — above the sheet. A district already above it is chosen with nothing moving. A sheet that stands with nothing chosen (the timeline over the past) still has the city fitted above it.
  
  The zoom no longer rides on that sheet. In the little of the map a phone's sheet leaves it stood over the chosen district's showings and its count of problems; while a choice's sheet is up the zoom is not drawn, two fingers zoom the city, and the zoom comes back with the sheet's ×. A box that stands on a sheet says so (`onSheet` on a `LayoutOptions.chrome` box), and under a choice's sheet the city does not step aside for it.
  
  The keyboard keeps its reach. Tab still passes over a district the sheet covers, and the district it lands on is brought into sight together with its showings where they fit, clear of a zoom standing at the foot of what is seen.
  
  The layout's tests hold the city under the sheet (`a-sheet-a-choice-opens-leaves-the-city-where-it-stood`). verify-scene-hands holds `aTapOpeningASheetLeavesTheCityWhereItStood` on a Pixel 7 and an iPhone 13: each district keeps its size, the city moves as one, the chosen district stands above the sheet and nothing stands over its controls. verify-navigation's `tabNeverLandsOnADistrictThePanelCovers` holds on a phone as before; its setup now comes closer about the chosen district rather than the middle of what the sheet leaves, which under the city's own size can be bare ground, and carries under the sheet only a district that is on the screen. A hosted page's Scene carries 1.0 KB more before it draws (1,063 bytes minified; nothing more up front), and every face and the embed with the studio handed in 0.4 KB more gzipped, raised in `scripts/budget-raises/a-phones-sheet-leaves-the-city-where-it-stood-*.json`.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. `@graview/layout` gains the optional `seen` on `placeCity` and `onSheet` on a `LayoutOptions.chrome` box; a layout given neither is laid out as before. What Graview Cloud does: nothing; every hosted app's Scene keeps its city where it stood under a phone's sheet on the next build.
- 28119da: A phone's sheet shows most of the screen (Roadmap feature:f-scene-sheet-keeps-the-city, Nick's follow-up: "it could also take up some more screen space. looks like it goes halfway up"). The sheet a chosen district, a record or a picture opens on a phone stood at half the picture (a picture's at 60%), and a person reading a district's records saw a handful of rows under a half-empty map. It opens at two thirds now, with the chosen district still lifted above it — the city stays where it stood — and a handle at its top takes it up to nearly all of the picture or down to the half it was: dragged, it comes to rest at the nearest of the three; pressed, it steps up one; and it is a separator the keyboard reaches, its arrows, Home and End stepping between the rests, saying to a screen reader how much of the screen it takes ("Two thirds of the screen"). While a finger moves it only the sheet follows; the map is laid out again once, when it comes to rest. A sheet opens at the rest the last one was left at, for the rest of the visit.
  
  Taken up nearly to the top, the sheet leaves a strip of map no district stands in whole: the choice is not pushed into it, under the scene's own controls at the top, and no signs are drawn at the edges of a strip too thin to point from, where the sign for what lay past its top stood on the one for what lay past its foot.
  
  primitives' tests hold the sheet at two thirds and its handle's keys (`beside-the-map-at-a-size-you-read`). verify-scene-hands holds `aPhonesSheetShowsMostOfTheScreen` on a Pixel 7 and an iPhone 13 — two thirds as it opens with the district in sight above it, nearly all of the screen and then half under a finger, two thirds again from the keyboard, and the city drawn at no other size for any of it — and `aTapOpeningASheetLeavesTheCityWhereItStood` as before; verify-navigation's `tabNeverLandsOnADistrictThePanelCovers` holds, and its `theMapPanelFloatsOverTheMapInsteadOfRunningFlushToItsEdges` asks on a phone that the chosen district and the scene's controls stand clear of the sheet, the other districts being free to lie under it now that the city stays where it stood. Every face carries 0.8 KB more gzipped (2,129 bytes minified), raised in `scripts/budget-raises/a-phones-sheet-shows-most-of-the-screen-every-face.json`, and a hosted page's Scene 62 bytes more before it draws.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. What Graview Cloud does: nothing; every hosted app's phone sheet opens at two thirds with its handle on the next build.
- afcacf2: Going into a district on a phone reads clean (Roadmap feature:f-phone-drive-in-reads-clean). Inside Things' rules on a phone the bar said "The whole thing"; Up and the Key stood over the card's right edge; the card read "Acts…", a block of problems with a link under it, Filter, Arrange and Find, an author's "A list of rules, derived from the declaration · Keep as a lens", and then two of its three rules, with heavy boxed "…" buttons; and "+3 MORE" under it said nothing of what it was.
  
  The bar says where you are. The scene's first place is called "Everything" — every district, from above, which is what pressing it shows — on the bar, in the seat's "where you are" and on Up's hover ("Up — everything, from above"). Not "Home": that is the routed face's front page, and an app's scene may open on a district of its own. Inside a district no picture draws, or on a record, the one control names it ("Rules", "Pay the deposit") as a place offered nowhere, its key `scene:district:<focus>`; a district a picture draws is named by the picture, as before.
  
  Content first. Where a district's stop is narrower than 560 pixels it is its head — the name, the count and one line of what they are, the creating act, and one "⋯" — then one line of problems ("⚠ 2 problems · Nothing done before what it waits for, Nothing overdue · Show") whose press shows only the records with a problem and then "Show all", then the records. Find, Filter, Arrange, the shape's switch and "Acts…" are behind the "⋯". Where rows stand below the card's foot it says so ("3 more eras below ↓"), a press that scrolls to them. Rows are light there: names not underlined, and a quiet "⋯" with no box, in a 44-pixel target.
  
  No author's words to a reader. "… derived from the declaration" and "Keep as a lens" show only to a seat that may change the app (`mayChangeDeclaration`, the studio's and the seat's own judgment, now on `@graview/tools/draft` too), and never on a phone. Things' rule kind says "Something every list and task is held to." where it said "this list".
  
  The width is the card's. On a phone's ground Up and the Key share a row of their own above the picture, the Key to Up's left, and a district gone into takes the width under it with even gutters; a chosen record's "Acts…" (`chosen-acts`) stands in that row too, where it covers no card's "Open". From altitude the Key stays under Up and the city keeps the corner it always kept. The card for the districts the row has no room for says "3 more districts". A district's heading taking the keyboard as it opens no longer pans the camera while the card is still on its way in (the eras landed 26 pixels left of their gutter, with the pan in the address): the landing is judged once the ground has settled.
  
  verify-drive-in holds `aDistrictGoneIntoOnAPhoneNamesWhereYouAre`, `itsRecordsComeBeforeItsTools`, `everyRecordItCountsIsReachable`, `noAuthorWordsReachAReader` and `nothingOverlapsTheCard` on every district of the todo example, the discography and the rota, on a Pixel 7 and an iPhone 13, and runs in the Nightly. verify-kind-stop's `aRowsActsAreVisible` asks a phone's "⋯" for its glyph's contrast, not an edge. A hosted page carries 0.6 KB more up front (579 bytes minified), and one handed a compiled app 0.5 KB more (554 bytes): the bar's district, the Key's row and the phone's layout are drawn before anything is turned on. The scene face carries 1.7 KB more before it draws; every face 2.0 KB more gzipped, the studio's embed 0.6 KB and the pages face alone 0.2 KB, Cloud's worker 688 bytes; raised in `scripts/budget-raises/going-into-a-district-on-a-phone-reads-clean-*.json`.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The look and markup a host's page reaches: `WHOLE_LABEL` is "Everything"; the scene's place control is labeled "<place> — what the scene shows"; a stop narrower than 560 pixels carries `data-graview-narrow`, `kind-stop-tools-open`, `kind-stop-tools` (open), `kind-stop-below` and `kind-stop-narrowed`, and its `kind-stop-acts` and `kind-arrange` are inside `kind-stop-tools`; `kind-stop-derived` and `kind-stop-keep` are drawn only for a seat that may change the app, at a desk; the beyond card reads "N more districts". New: `mayChangeDeclaration` from `@graview/tools/draft`. What Graview Cloud does: nothing to wire; a hosted app's scene names the district a reader is in and draws its stop content first on a phone on the next build. Its harnesses that read "The whole thing" on the scene's bar read "Everything", and those that press "Keep as a lens" sit as a seat that may change the app, at a desk.
- d14b044: Right-click a section of a view to make it better, Roadmap feature:f-make-this-section-better (from Homeflow's request: "make this section better" with "just do it", "describe changes" and "highlight area"). A right-click inside a worker view now finds the section under it — an element the view marked `data-section`, a `<section>` or another landmark by its label or heading, else a heading's block (`sectionUnder`) — names the menu for it ("This week") and outlines it while the menu is open. For a seat the host says may change views, the menu offers "Make “This week” better": Just do it, Describe changes… ("What should change?") and Highlight area…, an overlay over the view where a drag or a click picks the parts meant and the card names them ("You pointed at the three day columns.") before asking "What should change here?".
  
  The section is revised alone. `@graview/tools/section` is new: `locateSection` finds the section's markup in the view's script with the rules that style only it, `composeSection` puts a revision in their place and keeps every other byte, and `reviseSection` asks the host's light model, then its full one where the light one's answer cannot be read. Before anything is offered the page judges the composed view: the host's own checks of a view's code, drawn as a draft in the view's place, what the open kit refused, and `compareViewRevision` against the view it replaces. A class left unstyled or a section lost is handed back to the model once with the findings, then refused in plain words; how the height moved is said. The draft stands in place with Keep and Discard; Keep goes through the host's view door, the page draws the kept code, and one Undo puts the view back. Each revision is an AI interaction in Activity (`ask.kind` `"section"`) and, where the host keeps what people tell Graview (`ai.told`), a telling: the words, the view's section it was said on (`decided: { type: "view", section }`, new), the slot and the time, and how it ended — previewed, kept (accepted), discarded (declined), undone, or refused (abandoned) — with the 👍/👎 strip at the card's foot as on the quick ask's. The section's card, the overlay and the revision path are fetched the first time one is asked for.
  
  The host's door is the one it already holds for script views: `KeptViews` gains an optional `revise(revision)` (handed `{ name, title, source, before, section, said }`, answering nothing or `{ note?, undo? }`) and `revised(name)`. `withMemoryRevisions(memoryViews())` keeps revisions in memory, "Kept until this page reloads." `checkViewRevisionHost` on `@graview/core/conformance` runs a host's door as the page does: revising offered only where `may.views`, the code kept, one Undo putting it back. The pages' context takes `keptViews` and tidies its views by it, as the embed and the Shell do. On `pnpm dev` the todo example gains a worker view of its own, "At a glance", with three named sections to try it on. Tests: `a-section-is-revised-alone-and-the-rest-kept-byte-for-byte`, `a-section-made-better-runs-and-loses-no-style` (run headless), `a-section-under-the-cursor-is-named-as-a-person-would`, `a-highlighted-area-is-named-by-what-it-covers`, `a-hosts-views-keep-a-sections-revision-and-one-undo-puts-it-back`, and `verify-section` in three engines.
  
  What a hosted page loads up front is unchanged, and so is nearly all of what a face fetches before it draws: the section finder, the menu's rows and the outline arrive with the first right-click inside a worker view (the menu opens once they are here), and the card, the overlay and the revision when one is asked for. The scene face before it draws is 1_108_954 B, 1_271 more than the menu at the pointer alone (the limit is 1083 KB, from 1082 KB), and the budget raise files ask the pages face alone for 1.3 KB minified and 0.5 KB gzipped more, every face for 17.1 KB gzipped (the chunks of their own), the embed with the studio handed in for 0.8 KB gzipped, and the guest host registering a worker view for 0.4 KB minified and 0.2 KB gzipped.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged; an AI interaction's `ask.kind` may be `"section"`. The wire — unchanged; `KeptViews` gains the optional `revise` and `revised`, `MenuTarget` and `PointerMenu` the optional `section`, `WorkerView` its `css`, and `@graview/tools/section` is a new entry. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged.
  
  What Graview Cloud does: its `KeptViews` gains `revise`, kept as `propose_view` then `apply_view` keep a view a chat replaced (the replaced version among the view's own, `restore_view` one call away), answering `{ undo }` that restores it, and offered only to owners and editors through `may.views`; it runs `checkViewRevisionHost` in its tests.
- 79f309e: Type in the right-click menu, Roadmap f-menu-type-anything (from request:when-i-right-click-on-anything-i-want-to-be-able-to-type-in-something-about-it). "When I right-click on anything, I want to be able to type in something about it": the menu offered its rows and nothing to type, so a long menu was read row by row and a question about the thing under the cursor meant closing it and opening the quick ask. The menu now has a field at its top, on both faces — it is the same pane on the scene and on the pages. It opens with the keyboard on its first row as before, so the arrows still walk the rows and a finger on a phone raises no keyboard until the field is tapped; a letter typed anywhere in the menu goes into the field, the keyboard with it, where the acts' type-ahead used to jump to the next act that began with it. What is typed narrows every row — the acts, the withheld ones, Open, Open in a new tab, Copy link, Show in the scene, Find, Notify me, Inspect — to those whose words begin with it, by a plain word-start match (each word typed begins one of the row's words, in any order, without case or accents: `menuMatches` in `packages/primitives/src/menu-words.ts`), not Find's matcher: the menu's rows are a dozen sentences already drawn, not records to rank. Where the host gave a Fast slot (Jev, or its `decide`), the local match still answers on the first key, and once the typing rests for 250 ms the Fast slot is asked one Choice — which of the menu's rows the words mean, "none of these" among them — whose answer refines the list: a row it finds likely is shown though none of its words begins with what was typed ("complete" finds "Finish it"), and its best is lit; never in the way of a key, nothing asked while the keys come, and an answer for words since changed is dropped (`useFastRank`, `packages/primitives/src/menu-rank.ts`). The first that fits is lit, never one that cannot be taken back; Enter runs it, the arrow down walks into the rows and the arrow up from the first comes back, and Escape takes the words back before it puts the menu away. Where the host lent the app a model and the quick ask is drawn, the last row is always the person's own words, "Tell Graview “assign all these to nick”", lit when nothing else fits: Enter puts the menu away and opens the quick ask's card beside what the menu was opened on, answering the words at once — the same path "Tell Graview…" takes — and while it answers a small mark, "Thinking about Pay the deposit…", sits on the thing itself (the scene's card, the page's row or card, the record's heading), a polite status for a screen reader, never a modal; the change it proposes waits on the card as a ghost, accepted as one batch with its one undo. Free words take two steps: where a Fast slot is given, `answerHere` first asks it, in Jev's own typed questions, which of the catalog's candidates (`catalogOf`) could answer or act on the words — a Choice, "none of these" among them, kept best first while likely enough, at most eight — and, a Noul each, whether the words are about each record around the target (`aiContextOf`'s selection and neighbors), kept where more likely than not, at most six — and only those reach the Thinking slot (or the host's Answer slot), which may pick only among them; with no Fast slot the default the target is scoped to is sent. Either way the interaction's entry says what was sent and who chose it (`AiInteraction.context`, `AiContextSent`: `by` "fast" or "default", the Fast slot's `model`, the candidate ids and record ids), and Activity says it under the entry: "Told the model of 1 thing it could do and 1 record, as Jev picked them". `a-quick-ask-sends-the-thinking-slot-what-the-fast-slot-picked.test.ts` holds it.
  
  To try it with real models, the dev server lends the page both slots. Where it holds a key for Jev (`TYPESAFE_API_KEY`, or `JEV_API_KEY`), the Fast slot is Jev itself: `aiThroughDevServer` finds `decisionBridge`'s door open and makes `jevDecide` through it the Fast slot (`jev-latest`, the key held by the server), and the todo example's dev server now draws that door. Without one, `aiDevProxy` names a small quick model in its probe (`fast`, `claude-haiku-5-5` unless `GRAVIEW_AI_FAST_MODEL` names another) and asks it, at low effort and a short answer, each request a page posts with `tier: "fast"` (`AiBridgeAsk.tier`); `aiThroughDevServer` makes that the page's Fast slot, answered as a decision provider would (`completionDecide`) — a stand-in for Jev, in a dev server only, since a build carries no door. And the dev server's model door (`aiDevProxy`) takes xAI and OpenAI beside Anthropic: the provider is the one whose key is set — `ANTHROPIC_API_KEY` (the Messages API, as before), `XAI_API_KEY` (xAI's chat completions at https://api.x.ai/v1, `grok-4.7`, its Fast stand-in `grok-4.20-0309-non-reasoning`) or `OPENAI_API_KEY` (OpenAI's, `gpt-5.4` and `gpt-5.4-mini`), one chat-completions adapter for both — and `GRAVIEW_AI_PROVIDER` (anthropic, xai, openai) decides when several are; `GRAVIEW_AI_MODEL` and `GRAVIEW_AI_FAST_MODEL` still choose the models. The page's contract is unchanged — a prompt in, its text out — and the server translates; a refused key is said by its variable ("The model refused the key in XAI_API_KEY."), and the key is in no answer and no error. The probe says `provider` and `turns`: a seat's tool-reading turn goes to Anthropic only, and on xAI or OpenAI the seat answers by completion (`aiThroughDevServer` lends no `turn` there). `AI_HOW_TO` names all three keys; `aiDevProvider(env)` says which is chosen. `TYPESAFE_API_KEY=… XAI_API_KEY=… pnpm dev` and right-click a task. A harness's dev servers are started with neither key, as with the model's. `the-menu-and-a-quick-ask-are-judged-by-jev-live.test.ts` asks Jev itself where a key is set. The card now stands beside a row of the pages' lists and a listed card as well as a scene card, and in WebKit it is as tall as what it holds — WebKit's own popover height stretched it to the window's, over the row it was beside. With AI off or no model given the field only filters, and words that fit nothing say "Nothing here matches “…”." The AI section's own rows stand down while words are typed, the row of their own words standing for them. `typing-in-the-menu-filters-its-rows-and-asks-about-what-it-is-on.test.tsx` holds it, `a-menu-of-acts-is-one-tab-stop.test.tsx` now holds that a letter narrows the acts, and `verify-menu` drives both faces with a fake host AI — a Fast slot that answers each choice at once, a Thinking slot that answers after a moment and proposes finishing the task (typingInTheMenuFiltersItsItems, enterRunsTheItemTyped, freeWordsAskAboutWhatIsUnderTheCursor, theAnswerShowsBesideItsTargetAndCanBeTakenBack, theFastSlotsPickIsWhatReachesTheThinkingSlot, withoutAiTheFieldOnlyFilters). The journeys walk a menu by typing, as a person would: the fewest letters that light the row, Enter in the field running it. The graview-desk skill says it.
  
  And no row moves under the pointer as suggestions arrive (HQ, from Homeflow: "right-click options are jumpy, i end up often clicking a different option when i try to hit Send Feedback because it jumps down as AI items are populated"). Asked as the menu opens, the AI's suggestions hold their room from the first frame — the most that can come, each a row's own height, "Thinking…" in the first — and the room never shrinks while the menu is open: what arrives fills it, a shorter answer leaves it empty, and a suggestion is one line however long its words. A Fast-slot ranking that arrives while the pointer rests on a row is held until it leaves the rows. `verify-menu` mounts an app as Cloud does, its host adding "Send feedback" below the AI's rows, and moves the pointer straight to it while the Fast slot is still suggesting: its box is the same before and after the suggestions land, and the press sends feedback (aRowUnderThePointerNeverMovesAsSuggestionsArrive, Chromium and WebKit; on the code before this change the row moved 41 pixels and the press missed it).
  
  Graview is here while it thinks. From the words asked until the quick ask's card is put away — its close, Escape, a press away — the app's AI stands among who is here, as a bot editing does: "Graview, for Ada", at what it was asked about (its `robot.at` and `over`, so the scene marks the thing), on the bar of this page and, over the presence channel, of the others' (`PresenceChannel.alsoHere`, a word of its own beside the page's, which `createBroadcastPresence` carries; said once with its time up when it goes, and lapsing by the presence's own time if the page dies). The provider's `aiHere(presence | null)` says it (`PresenceState.aiHere`); a channel without `alsoHere` — the served store's — shows it on the asking page alone. `verify-menu` holds it in two tabs (graviewIsHereWhileItThinksAndGoesWhenTheCardCloses).
  
  An ask about a list acts on every record in it as one change: the quick ask hands the model the records the list or place shows (`QuickAsk.members`) and the acts they take, and "mark these done" comes back as one act over each — previewed on the card, accepted as one batch, taken back with one undo (anAskAboutAListActsOnEveryRecordInItAsOneChange). And a missing capability is offered as one plan that finishes the ask. Nick: "I'd say 'assign these to nick' and it'd say 'tasks have no assignment, but I can add that property, and add a People kind and add Nick to it and assign him to them all… should I?'" Where the model finds no act can do it because the app lacks a field or a link, it says so plainly and names the need (`InlineResult.missing.need`: a link from each record, by what it is called and what it points to, or a field), and code writes the least change that gives it (`planEdits`, on `@graview/core/catalog`: the kind a link points to where the app has none, with its own "add" act, the link or the field, and the one act that sets it — no rule, no new place, nothing the ask did not need), then the records that finish the ask (the person the words name, found among the app's people or made; each record the list shows given to them). Every step is said from those edits and records, numbered, in sentence case, each a thing that will happen: "1. Add a People list. 2. Give each task an “Assigned to” field that points to a person. 3. Add Nick to People. 4. Assign Nick to the 2 tasks in The board." — and "Tasks have no one to assign them to. I can do it in 4 steps. Should I?", with Yes and No ("yes" or "no" in the reply too; other words revise it). Where the host lends its composer, the changed app is judged by the checker and a scratch store rehearses every record before the plan is offered; one that would fail is refused. Yes hands the host the proposal (`ReshapeProposal.edits`, `records` with a made record named by its `mintedHint`, `via` the AI's), which lands it as one change and answers its one way back (`{ applied: true, undo, note? }`). A seat that may not change the app, a host that lends no composer, and an app declared in code each get the whole plan and one line on who makes its first steps: "An owner would add steps 1–2; then I can do steps 3–4." The composer and the checker stay the host's, off the page: a host lends them as `composeChange` (on the provider, the embed and the pages' context), and `composeAppChange` on `@graview/core/compose` is one — a plan's edits (or a reshape's traits) applied, what it adds granted and shown as the app's widest grant is, judged by the checker. `verify-menu` asks it of tasks with nobody to give them to, mounted with a host that applies a change to the app: the question and its four steps, nothing changed before Yes, the kind, the link, Nick and both links as one change after it, `via: ai:fake`, and one undo taking it all back (aMissingCapabilityIsOfferedAsOnePlanThatFinishesTheAsk), the steps in plain words (aPlanSaysItsStepsInPlainWords) and only the edits the ask needed, no rule added (aPlanTakesOnlyWhatTheAskNeeds).
  
  A host that lands a plan is checked as Graview checks its own: `checkPlanHost(host, { document, kind, members })` on `@graview/core/conformance` runs the assign-to-a-person plan against a host's `composeChange`, `onProposeChange` and the store it serves, and names what failed — composed, landed as one change said `via` the AI, every record linked, one undo taking it all back (`a-host-that-lands-a-plan-is-checked-as-graview-checks-its-own.test.ts`). `docs/stability.md` says the contract under the wire.
  
  The menu never calls an instruction a question: a person mostly tells it to do something. The field reads "Type to filter, or tell Graview…", the row Enter runs reads their own words ("Tell Graview “…”"), the AI section's row "Tell Graview…", the card "Tell Graview, or go to…" and, once it has answered, "Reply…", its region "Tell Graview about …", Find's last row "Tell Graview: ‘…’", the first look's stop "Tell Graview", and Activity's line "you told Graview “…”" with "Again" where it said "Ask again" (theMenuNeverCallsAnInstructionAQuestion). Code names (`quickAsk`, `QuickAsk`) stay.
  
  Yes works on plain `pnpm dev` too. The todo example's dev page (never a build, never a driven browser) lends the plan a host (`apps/todo/src/dev-change.ts`): its code declaration read once as a document and held in memory, a plan's edits applied to it by `composeAppChange` and laid over the code app — new kinds, new links on the kinds it has, the acts and grants they bring, every act it had kept — the plan's records applied as one change in a store over the same records, and app and store swapped in place under the same provider, so the card that asked stays with its own Undo, which puts both back. Nothing is written to the checkout; the card says "Kept until this page reloads". `tests/in-the-dev-server-yes-changes-the-app-and-one-undo-takes-it-back.test.ts` holds it (inTheDevServerYesChangesTheAppAndOneUndoTakesItBack), and that the dev host passes the check Cloud runs (theDevHostPassesTheHostConformanceCloudRuns). On todo, whose people are its users, say "assign these to sam": the link points to the users, and a name that is nobody there is told who is (Nora, Sam), since users join by invitation.
  
  "Inspect", which 0.1.63 put at the foot of the menu on the pages, is removed — the row, the sheet it opened and its harness claim (inspectSaysWhatIsUnderTheCursor): the menu is for what can be done; Copy link stays. And a right-click with Option (Alt) held shows the browser's own menu on every face — the scene's cards, lines and ground, the pages, an embed — where Shift and a text field already did; a Ctrl+click, which a Mac's one-button trackpad sends as a right-click with Ctrl held, opens ours as any right-click does, and a finger resting on a phone still opens ours. `verify-menu` holds both on the scene and the pages (aRightClickWithOptionShowsTheBrowsersMenu, aCtrlClickStillOpensOurMenu) and that the menu has no Inspect row (theMenuHasNoInspectRow).
  
  "Assign all these to Sam" on a list means the tasks in it, decided by Jev, not worded by a model (Nick's third pass). On a record that holds others, code proposes both readings (the list itself, or the 6 tasks in it) and the Fast slot picks one in the same typed call that picks the act (or none of them), the person (or someone new) and what each record would need; code composes the plan from those answers and uses the reading's kind for its steps and its records, so a plan over the graph reaches the card with no Thinking model asked (aPlanOverTheGraphNeedsNoThinkingModel, allTheseOnAListMeansTheRecordsInIt). A close reading is said in one line on the card ("Taking this as This week itself."), and a reply carries the ask it follows, the plan and its reading: "no, the tasks" flips it, "only the open ones" keeps the tasks not done, "call it owner" names the link, and a plan handed the list where its tasks were meant is retargeted to the records it holds by code, never refused with a checker's sentence (aReplyRevisesThePlanOnTheCard). The Thinking slot is asked only to word an open answer or when Jev is unsure, and then the provider's light model first (`HostAi.light`; the dev door lends its fast model, `GRAVIEW_AI_FAST_MODEL`), the full model only when the light one cannot answer. Each AI interaction keeps how long each stage took (`stages`: the Fast pick, the light or Thinking model, composing the plan, and which model), shown in Activity under "How long it took". Measured live on real Jev: the assign plan on This week in 139 to 166 ms (Jev 118 to 131 ms), the reply that revises it in 73 to 101 ms, an open question worded by xAI's light model in 714 to 1069 ms (Jev 67 to 71 ms, grok-4.20-0309-non-reasoning 577 to 897 ms). And labels at one spot never lie on each other: robots standing at one record are drawn once, their names said together ("Nora's agent · Graview, for Nora"), a person's name beside them goes a line lower, and the watch reports any two figure labels drawn over each other (`labels-overlap`; labelsAtOneSpotAreSaidTogetherNeverOverEachOther).
  
  
  "Close all tasks in this list" is Mark it done over the tasks, not something the app lacks (Nick's fourth pass). Jev's act Choice now says each act by what it does, from what it declares (its description, and "sets done yes or no", "moves it to another list", "sets due to a value given", "removes it", "sets it aside in the archive"), with "none of these"; code says something is missing only where no act here takes the person the words give a record to, so "give" and "assign" no longer swallow other verbs. Where Jev leans to an act whose values code cannot fill, the light model is told which and fills them; two acts that do the same (Drop it, Remove the task) are sure together; the record the words name chooses between acts ("move this to Someday" names a list, so Move it to another list); a question and "undo that" are answered in words. People said as pronouns are resolved: "me", "my", "mine" are the person at the seat (their own record, or the record of a kind an act takes that bears their name, as the rota's volunteer Ada for the user Ada); "her", "him", "them" are someone the record links or the turn before named, chosen by Jev where there are several, and the card says whom it took ("Taking “her” as Nora."). The card never shows the pipeline's own notes: every answer is a whole sentence for the person (`forThePerson`, `plainly`), a model's fragment is asked for again as sentences or said plainly ("I couldn't work out how to do that — try saying it another way."), and a failed plan is said as one too (theCardNeverShowsThePipelinesOwnNotes). A live eval of 67 things people type, on todo, the rota and the discography (`tests/the-menu-understands-what-people-say-live.test.ts`, run where TYPESAFE_API_KEY and XAI_API_KEY are set, writing `docs/menu-eval.json` and failing under 90%), scored 82% at the start of this pass and 100% on three runs at its end, median 76 to 89 ms and p90 814 to 1228 ms to an answer.
  
  An open answer is told what is true of the records, as the person sees them (`factsOf`): each record's fields, its links said as "covered by Ada Nowak" or "holds it: This week", and every day said against today by code ("2026-08-28, Friday, 4 days ago, already past"), since a light model's date arithmetic is not to be trusted; the rota's "who is on this?" now names Ada. The live eval checks an open answer's facts against the graph (20 such rows, 10 of them new across the three apps) and scores 100% of 77 on two runs; twenty phrasings it was never tuned on are kept apart (`tests/the-menu-understands-held-out-phrasings-live.test.ts`) and scored 70% the one time they were run. A missing link is named by its role ("Assigned to"), not the verb typed. The card opens where the menu stood, with the menu's top-left corner, moved left once where its width would leave the window, and never moves after: not when the answer arrives, nor when a plan grows, on both faces at a desk's and a phone's width (theCardOpensWhereTheMenuStoodAndNeverMoves); a menu at the pointer keeps its own top as its rows narrow, where it fell under the pointer before. The first letter typed in the menu filters at once and fetches the quick ask's card and plan, so Enter waits on neither (theFirstLetterFiltersAtOnce). The harness's dev servers are now started with every model key emptied, XAI_API_KEY and OPENAI_API_KEY included: a key in the shell reached the studio's seat, and `verify studio` failed theCheckerSpeaksBeforeYouKeepAnything and whatTheDeclarationCannotReadWithNoModelItSaysSo wherever one was set.
  
  The menu reads more of how people put things. A polite or indirect instruction ("could you close these", "please…", "I'd like these archived", "these should be marked done") is an instruction, decided over the graph like an imperative. Two asks in one sentence ("archive the done ones, then close the open ones", "close this and move it to someday") are one plan of two parts, each read on its own, its own records narrowed by its own words. A person named without "to" ("Nora should handle these", "make these Sam's responsibility", "this is Cass's shift now") is who the records are given to. A rename said as a statement ("the name should be Packing week", "call it Boxes", "Moving days is a better name") is the rename act, its value read by code. The light model is told to look through the facts for the link the words are about and name it ("what does this depend on?" names what it waits for), and the eval says of each fact whether it was given and whether it was said. The dev door asks its quick model with temperature 0, so the same words get the same answer. The tuned eval holds 100% of 97 on four of its last five runs and 99% on the fifth (one light-model answer), median 81 to 99 ms and p90 1.0 to 1.3 s; the held-out file is untouched.
  
  Narrowing words are read however they are said ("finished", "completed", "the done stuff", "the ones I've done", "outstanding", "remaining", "unfinished", "still to do"), and a destructive act (drop, remove, archive) over more than one record is offered only where the words said which or Jev was sure; else the card asks ("Should I drop the 1 done task, or all 6 tasks in This week?") and proposes nothing (aDestructiveActOverSeveralNeedsAClearReading). A question never comes with a change: answered in words, what it picked is offered beside the answer as a suggestion the person chooses ("Finish it?"), never as the card's change; chosen, it is proposed on that card as a ghost, accepted or put away there. The card says what will happen in plain words, from the act's title, its filled values and the records it will act on, counted as it will act on them: "Mark the 5 open tasks in This week done.", "Drop the 1 done task in This week.", "Rename This week to “Packing week”.", "Move Book the van to Today.", "Move the date of Book the van to Monday, Sep 7." (theCardSaysWhatWillHappenWithItsValues); the eval fails a row whose words miss the count or a value, or a question that comes with a change. The tuned eval holds 100% of 109 on three runs, median 82 to 84 ms, p90 0.9 s.
  
  The two calls that keep a change safe are Jev's now, not lists of words. Whether the words ask or tell is a Choice on every utterance, in the same call as the rest ("has this been done yet" asks, "could you close these" tells); the code's patterns are only the fallback where Jev is unsure, and where Jev says asks no change goes on the card. Which records is a Choice among the readings code computes — the record itself, everything it holds, and the parts of them it can name exactly (the done ones, the open ones, the late ones) — with "something else" beside them. A destructive act over several needs Jev at 0.9 and no restrictive words the reading leaves unread ("that's…", "which…", "ones I've…", "except…", "the old ones"): "scrap everything that's already ticked off" read as everything asks which instead (aTrailingQualifierIsNeverIgnoredByADestructiveAct), and "something else" for a destructive act asks which records. A single record's change is said with the app's own sentence for it where there is one ("Ada Nowak steps back."), and the record acted on is quoted ("Move “Move the broadband” to Someday."). Setting aside is told apart from taking away: archive (brought back by unarchive) runs over several where the words name every record and Jev is at 0.75 with nothing left unread; remove, drop and delete keep the 0.9 bar and ask which. Told to do something, the card never says a change was made that was not: with no change proposed, no plan and nothing picked, words that read as done ("X is taken off the shift.") are asked for again and else said plainly — "I can't do that here: nothing in this app does what you asked." (anAnswerNeverSaysAChangeWasMadeWhenNoneWas). Who has something, said as a statement ("Sam's on this", "Nora has these", "Cass is doing this one", "Dev's got this"), gives it to them. An act with nothing to change says what the records already are, from the fields it writes ("Nothing to change: “Get the second quote” is already done."), never the act's title in quotes or a record "itself". An instruction that picks changes one by one is said in the app's words too. An answer never says something false about the app: the model is told everyone in it by name, and an answer or a plan that says a person or record the graph holds is absent ("Sam is not in this app yet") is asked for again with who is here, else said truly by code. Something to be done outside the app — an email, a text, a call, a payment, a booking, a post — is said plainly ("I can't send email from here: this app keeps your records, and doing that happens outside it."), with the record's own email or link where it holds one, and never becomes a plan to add a field; Jev's Choice on "inside or outside" decides it on the graph path, and the words must begin with such an act ("call it Boxes" is a rename). The tuned eval holds 100% of 135 on three runs, median 85 to 99 ms and p90 1.0 to 1.1 s, with no extra Jev call and 61 to 64% of rows decided by Jev alone; "bin everything except the done one" counts asking which as right, since dropping keeps the 0.9 bar.
  
  A hosted page carries 1.4 KB more up front (1_437 / 439 bytes minified and gzipped; handed a compiled app 1_437 / 433), under raises naming this changeset: a popover's first stop passing over the menu's field, Option heard on the scene's cards, lines and ground, the presence the page keeps for the app's AI, a menu at the pointer keeping its top, the card opening where the menu stood and the quick ask fetched at the first letter; its scene face before it draws measures 1_107_683, 1_442 more, under 1082 KB. The rest is fetched later: the field and the Ask row are the menu's, fetched with it, and the thinking mark and its pulse are the quick ask's card's, and the Fast slot's pick of a quick ask's context is the inline AI's, fetched when first asked. A popover's first stop passing over the field and a menu keeping its top cost a visitor's form alone 281 / 94 bytes (handed a compiled app 281 / 98), the pages face alone 678 / 59, and every face carries 62_301 / 22_266 more in all (a total-download ceiling: the AI path is a lazy chunk fetched at the first letter typed), the embed with the studio handed in 1_000 / 400 more, each under a raise of its own (`scripts/budget-raises/type-in-the-right-click-menu-*.json`), Inspect and its sheet gone.
  
  Compatibility: ops and primitives — unchanged. Stored formats — an `AiInteraction` a host keeps (`ai.interactions`) may carry `context` and `stages`, optional keys a build before this one ignores. The wire — the dev server's model door takes `tier: "fast"`, its probe says `fast`, `provider` and `turns`, and it answers prompts from xAI and OpenAI as from Anthropic; a door before this one asks the Thinking model of a fast request and names no Fast slot, so a page lends none. A quick ask with a Fast slot now makes one Fast call over the graph first, answering a plan with no Thinking call when Jev is sure, and one more before its Thinking one otherwise; the Thinking slot is told fewer candidates and records, and the door's light model is asked with `tier: "fast"`. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged. The JavaScript API — `PresenceChannel.alsoHere?` and the provider's `aiHere` are new; `ReshapeProposal` takes `records` and `via`; `ProposeChangeAnswer` takes `{ applied: true, undo, note? }` beside its two words, so a host that reads it as a string reads the new form as neither; `ReshapeProposal` takes `edits`, and `ComposeChangeHost` is `{ document, edits?, add?, drop? }`; `QuickAsk` takes `members` and `where`, its `follows` a `reading`; `InlineResult` carries `missing` (`said`, `need`, `who`, `value`), `reading` and `taken`; `QuickAskOpening` takes `from` (where the menu stood); `takeOffer` takes `{ onCard }`; `sayChange` and `dayWords` are new on `@graview/tools`'s inline AI path; `forThePerson`, `plainly` and `COULD_NOT_WORK_OUT` are new on `@graview/tools/inline-ai`; `HostAi.light?` and `AiStage` are new; `planEdits` and `PlanNeed` are new on `@graview/core/catalog`, `composeAppChange` on `/compose`, `checkPlanHost` and `PlanHost` on `/conformance`. The look: the pages' menu no longer draws `[data-menu-item="inspect"]` or `[data-testid="inspect-sheet"]`, and a right-click with Option held reaches the page's own `contextmenu` listeners undefaulted; the context menu draws `input[data-testid="menu-type"]` above its rows, the row Enter runs carries `data-menu-lit`, the row of the person's own words is `[data-menu-item="ask-typed"]`, the quick ask's reading line is `[data-testid="quick-ask-reading"]`, whom a pronoun was taken as `[data-testid="quick-ask-taken"]`, Activity's timings `[data-testid="interaction-stages"]`, a robot's label `[data-graview-label]` (several at one spot drawn once), the quick ask's thinking mark is `[data-testid="ai-thinking-mark"]` (its target carries `data-graview-ai-thinking` while it shows), and a popover's first stop passes over an element marked `data-graview-not-first`. What Graview Cloud does: implements the plan host — `composeChange` (its own `composeAppChange` over the app's document) and `onProposeChange` applying `proposal.edits` then `proposal.records` as the person, as one change carrying `proposal.via`, answering `{ applied: true, undo }` — and runs `checkPlanHost` against it in its tests, so the quick ask's Yes lands a missing capability and its records together on an app it hosts; where it gives a seat Jev in the Fast slot, a plan over the graph needs no thinking model and a quick ask's thinking model is told only what Jev picked; it may lend `light` (its provider's quick model) so an open answer is worded fast, and keep `stages` with each entry; and its meter sees one Fast call more per ask and one per pause in typing in a menu; it may show `context` from a stored entry; a host whose own `menuSections` rows have labels gets them filtered with the rest, and a section drawn with `render` alone is hidden while words are typed.
- Updated dependencies [5b2e969]
- Updated dependencies [51e26e3]
- Updated dependencies [28119da]
- Updated dependencies [afcacf2]
- Updated dependencies [d14b044]
- Updated dependencies [79f309e]
- Updated dependencies [181d9fb]
  - @graview/core@0.1.65
  - @graview/layout@0.1.65
  - @graview/tools@0.1.65
  - @graview/render@0.1.65

## 0.1.64

### Patch Changes

- 61c632e: An app's own images are drawn under its base, its head offers home-screen icons, and a dark app opens through a dark screen, Roadmap f-brand-marks-under-app-base (Graview Cloud's brief b-cloud-brand-marks-base-2026-10-29), f-app-icons-home-screen and f-splash-follows-declared-scheme, all three from TECH N9NE on Graview Cloud.
  
  A document names its logo, its page icon and its opening screen's image at `/graview/assets/<sha>.<ext>` on the host's root, and every face drew them there, so on a host that serves each app under a base (`https://<workspace>.graview.app/a/<app>/`) a visitor's logo and icon found nothing. `mount`, `<Embed>`, `GraviewProvider`, the Shell and the routed face (`PagesApp`'s context) now take `assetsAt?: (path) => string`, as `filesAt` already says where a record's files are served: every path under `/graview/assets/` the page draws is asked of it — the app bar's and the masthead's mark (each scheme's face), the page's icon, the logo a worker view is handed, and an image a worker view draws by its path where the view's definition says no `asset` of its own. Inline SVG, an emoji, a page-relative path and any other address are drawn as given, and unsaid nothing changes. `assetSrc(assetsAt, href)` and `HOST_ASSETS` on `@graview/core` say it once; `useHostAssets` and `HostAssetsContext` on `@graview/react/provider` carry it to a design's own shell. `splashHtml` takes `assetsAt` too, for the screen's image and the plain screen's mark. The static page renderer already drew a host-root mark under its `base`, and still does. Core's `a-mark-under-an-app-base-is-drawn-there.test.ts` and primitives' `a-logo-under-an-app-base-is-drawn-there.test.tsx` hold it, and verify-brand opens the app at `/a/en-dash/` with its own images kept only there, as a fresh visitor, on both faces in three engines (aLogoUnderAnAppBaseLoadsForAVisitor).
  
  The page's head had an icon link and nothing a phone keeps an app by. A new entry, `@graview/core/head` (on no page up front but `themeColorsOf`), says it from the brand and the base: `homeScreenOf(brand, { base, assetsAt?, name?, png? })` answers the head's tags as HTML — the icon typed by what it is (a PNG is `image/png`, never served as an SVG), an `apple-touch-icon` at 180, `<link rel="manifest">`, and a `theme-color` per scheme with its `media`, one with none where the brand pins a scheme — the web manifest (`name`, `short_name`, 192, 512 and maskable 512 icons, `theme_color` and `background_color` from the brand's ground, `display: "standalone"`, `start_url` and `scope` at the base) and the files a host answers under the base, each saying what it is made from. A PNG mark is every size as it is, or resized by the host; an SVG or emoji mark is no PNG without a rasterizer, so unless the host says `png: true` (it makes them) it is offered as SVG alone — `/icon.svg` and the manifest's `sizes: "any"` — and no `apple-touch-icon` is written. `graview serve` and `graview preview` answer the manifest and `/icon.svg` and send a PNG size to the brand's own PNG (`homeScreenAnswer` on `@graview/ship` and `/runtime`), and `graview preview` writes the tags into its page. A face that owns the page — the Shell, the routed face on its own, an embed told `favicon: true` — puts the app's `theme-color` in the head while it is drawn (`useThemeColor`, on `@graview/primitives`), the page's own put back after. Core's `the-head-offers-home-screen-icons.test.ts` and ship's `a-served-app-offers-its-home-screen-icons.test.ts` hold it, and verify-preview opens a preview whose head offers the icon, the manifest and its every icon each answered as what it says, and the app's one color (theHeadOffersHomeScreenIcons).
  
  TECH N9NE's brand says `scheme: "dark"`, and on a light device its opening screen drew a cream veil with dark ink before the app opened dark. `splashHtml` now opens in a scheme the reader chose where the host says `light` or `dark`; else the one the app declares — the brand's `scheme`, else the screen's own — and a host's `scheme: "auto"` no longer overrides it; else the device's (`splashScheme` says which). `brand.splash.scheme` — `"light"`, `"dark"` or `"device"` — is the screen's own where the brand pins none; `set-brand` takes it and says it ("The app opens on a dark editorial screen while it loads."), and `graview check` says one the brand's scheme overrides (`brand-splash-scheme`, a warning). Core's `an-opening-screen-says-its-scheme.test.ts` and pages' `a-dark-app-opens-through-a-dark-screen.test.ts` hold it, and verify-preview opens a dark app on a device that prefers light: the screen's ground is dark and its words light before the app's code ran, and the app opens dark (aDarkAppOpensThroughADarkSplashOnALightDevice). The graview-logo skill says the base and the home screen, graview-brand the screen's scheme and graview-host-page `assetsAt` in a line.
  
  A hosted page carries 1.4 KB more up front (1_398 bytes minified, 477 gzipped) and a page handed a compiled app 1.3 KB more (1_358 / 471): `assetsAt` through the provider and the frame, `assetSrc`, and the theme-color a face puts in its head, under raises naming this changeset (`scripts/budget-raises/brand-marks-under-an-app-base-and-home-screen-icons-*.json`); the pages face alone 1_434 / 528 more, every face 834 gzipped, the embed with the studio handed in 726 gzipped, the guest host registering a worker view 361 / 166, and Cloud's worker 250 bytes, each under a raise of its own; the scene face before it draws measured 1_097_638 B (1072 KB).
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged; `graview serve` and `graview preview` answer `/manifest.webmanifest` and `/icon.svg`, and a PNG size with a 307 to the brand's PNG, where they answered nothing. The declaration and check finding codes — `brand.splash` gains the optional key `scheme`, which a build before this one refuses by path, and one new warning, `brand-splash-scheme`; no declaration that passed is refused. Derived tool names and input schemas — unchanged; `set-brand`'s `splash` takes `scheme`. `mount`, `<Embed>`, `GraviewProvider`, the Shell, the routed face's context and `splashHtml` gain the optional `assetsAt`; `splashHtml`'s `scheme: "auto"` stops overriding a scheme the app declares.
  
  What Graview Cloud does: for the marks, passes `assetsAt` — the path under `/a/<slug>` — to `mount`, so the app bar's logo and the page's icon load under the app's base, and to `splashHtml`, in place of its own `underBase` rewriting of the splash's image and logo. For the home screen, it writes `homeScreenOf(brand, { base: "/a/<slug>", png: true })`'s `html` into the app page's head and answers its `files` from its worker — the manifest's JSON, `/icon.svg`, and each PNG resized from the brand's PNG or rasterized from its SVG or emoji (`from`), in place of `favicon.svg` serving PNG bytes; serving those files is Cloud's half. For the opening screen, `splashHtml` already draws TECH N9NE's editorial screen dark; Cloud's own `.gc-splash` screen (its owner's shader and its frame) follows `prefers-color-scheme` alone, and should open in `splashScheme(brand)` instead — a `data-scheme` and `u_light` from it — and its opening-screen form may offer `scheme` where the brand pins none.
- 60a9df4: The Scene holds steady under a finger and a mouse (Roadmap feature:f-scene-interaction-pass, from the Tech N9ne discography on Cloud: "Scene interactivity is buggy and awkward on mobile (and desktop)"). Every gesture was driven on the discography example — the same catalog, 1,177 songs over five kinds — on a Pixel 7 in Chromium and an iPhone 13 in WebKit, and at a desk with a mouse and a wheel, and seven things were found.
  
  A pinch on an Android phone did not zoom. Chrome hands a pinch over as two touches and nothing else — no ctrl+wheel, no GestureEvent — and with `touch-action: none` on the ground the first finger panned the city while the second re-based the pan under it. The scene reads the two pointers now: the city zooms by how far apart the fingers went, about where they were, and moves as far as their middle moved; on iOS, where Safari also says a pinch as a GestureEvent, the pointers are the one reading while two fingers are down, so the city is not zoomed twice.
  
  A zoom was a new layout every frame — about thirty milliseconds of work per frame on a thousand records at a phone's speed, for a pinch and for ctrl+wheel alike. A hand's zoom is now painted on the world's layers as a transform, as a hand's pan already was, the lattice grown with it, and the city is drawn at its new size once, when the fingers lift or the wheel rests. The zoom's own buttons still step and tween.
  
  On a phone, a tap on a district opens its sheet and the city is fitted again above it, so it moves under the finger: the second tap of a double-tap landed on the zoom's "+", and a quick tap on the next district chose whatever had slid under it. A press within a beat of a tap is now judged against the picture as the tap left it: a press aimed at a card that has moved is that card's, and a finger's second tap on the card the first one chose is the double-tap that goes in, whether or not the browser says a double-click (Safari on a phone does not). A press on a control — the panel the tap opened, its buttons, the zoom — stays the control's: a quick hand reaches for the panel the moment it is there.
  
  Scrolling a focused district's list on a phone moved the district: its drag began under the finger before the browser took the touch to scroll, and the cancel was read as a lift, so the card was pinned where the scroll left it. A press inside something of a card's that scrolls is the list's on a touch screen, and a `pointercancel` now puts back what the hand moved and writes nothing.
  
  The page behind the scene could be pulled when a list in a card scrolled past its end; the ground now contains overscroll. And with a sheet open on a phone, the window growing by a toolbar folding away read as the sheet rising, and the city was fitted again; the sheet is now read against the box the scene kept. And on a phone the sign for a district past the right edge ("Eras →") stood on a chosen district's showings ("Tracklists"), taking the press meant for it: the layout knew only the showings of a district a lens is open on, so the signs now also step past the showings as they are drawn, read against their own card so that a pan draws the scene no second time.
  
  What already held, and is now held by the harness: a drag from bare ground or from a district pans and never chooses, a tap on bare ground never pans, ctrl+wheel zooms under the cursor, a tap draws no focus ring, Up from a focus brings the city back as it stood, and turning a phone keeps the choice.
  
  react's tests hold the pinch (`two-fingers-zoom-the-city-under-them`), the aimed press (`a-press-lands-on-what-was-aimed-at`) and the list's scroll (`a-finger-in-a-list-that-scrolls-scrolls-it`). A new harness, `pnpm verify scene-hands`, drives the discography on a Pixel 7 and an iPhone 13 and at 1440×900 in Chromium and WebKit and writes `docs/scene-hands.json`: `aTapChoosesWithoutARing`, `aTapOnTheGroundNeverPans`, `aDragOnTheSceneNeverSelects`, `aPinchZoomsUnderTheFingers`, `aWheelZoomStaysUnderTheCursor`, `aDoubleTapGoesIntoTheDistrictPressed`, `twoQuickTapsLandOnTheSecondCard`, `aFocusedPreviewScrollsWithoutMovingTheScene`, `upFromAFocusBringsTheCityBackAsItStood`, `turningThePhoneAndItsToolbarMoveNothing`, `thePageNeverScrollsBehindTheScene` and, at a quarter of the processor in Chromium, `panAndPinchKeepTheirFramesAtAQuarterSpeed`. A hosted page's Scene carries 6.3 KB more before it draws (6,486 bytes minified; nothing more up front), and every face and the embed with the studio handed in 2.0 KB more gzipped, raised in `scripts/budget-raises/the-scene-holds-steady-under-a-finger-and-a-mouse-*.json`.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. What Graview Cloud does: nothing; every hosted app's Scene, the Tech N9ne discography among them, gets the gestures as they are here on the next build.
- Updated dependencies [bdacd47]
- Updated dependencies [bdacd47]
- Updated dependencies [553f3d7]
- Updated dependencies [61c632e]
- Updated dependencies [6cdf5a5]
  - @graview/core@0.1.64
  - @graview/tools@0.1.64
  - @graview/layout@0.1.64
  - @graview/render@0.1.64

## 0.1.63

### Patch Changes

- c91af18: A record's page draws a blank fact an act the seat may run writes as an empty slot, Roadmap request:record-pages-draw-writable-but-blank-facts-as-empty-editable-slots. A placement made without its allocation or its role had nowhere on its own page to be given them: a blank fact was not drawn, and the act that writes it (`edit-placement`) surfaces only as the dashed editor on a fact, never as a button — so a new record's empty field could be set only from a form somewhere else. Now each field with no value that an act the seat may run writes — taking the value and asking nothing else — stands where the kind's page orders it (`display.page`, `set-page-fields`) as its label and a dim "add", a button named "Add Allocation" that the keyboard reaches; pressing it opens the same in-place editor a value opens, a choice opening on no choice, and saving fills the fact. A blank no act writes (a `fixed` field) stays unsaid, and a seat the policy keeps from the act — a reader — is offered no slot; a file field is still filled where its files are put (FR-163), and another app's address or a record in one is still picked where it is drawn. Underneath, `readableFields` takes `blanks` — the fields to say as empty slots, never on a glance — and a `ReadableField` read that way carries `blank: true`; `recordFacts` passes `blanks` through, the derived record page asks `blankWritable(store, id, principal)` for them where values are changed in place, `RecordField` draws the slot, and `EditableValue` takes `blank`. Pages' `a-blank-fact-an-act-writes-is-an-empty-slot.test.tsx` and core's `a-blank-a-page-may-fill-is-said-where-it-stands.test.ts` hold it, and a new harness, `verify-blank-facts`, opens a staffing firm's placement in three engines and finds the slot by Tab, fills it by Enter, and finds no slot for the fixed field or for a reader (aBlankFieldAnActWritesIsAnEmptySlot, aBlankFieldNoActWritesStaysHidden, aReaderSeesNoEmptySlot). And a filled value is drawn as a control only where an act the seat may run writes it, Roadmap request:in-place-editors-ignore-grants: the in-place editors offered every act that wrote a field whatever the seat's grants, so a reader saw dashed values the store would refuse; `editableFields` now takes `{ principal }` and offers only the acts `store.permittedMutations` gives it, `useEditableFields` passes the seat's, and a reader's values are read-only on every face — as are everyone's under a provider handed no seat over a policy, which the store would refuse anyway (the same check the blank slots make; aReaderSeesNoEditableValue in `verify-blank-facts`). The graview-pages skill says it in one sentence.
  
  A hosted page's first load stays within its budget. The pages face alone carries 1_329 / 463 more, a visitor's form alone 225 / 83, a visitor's form handed a compiled app 225 / 88, every face 529 gzipped and the embed with the studio handed in 520 gzipped, each under a raise of its own (`scripts/budget-raises/a-blank-fact-an-act-writes-is-an-empty-slot-*.json`); Cloud's worker, which had no room, 600 bytes.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged. The look: a record's page draws a blank writable fact as `[data-graview-blank-fact="<field>"]` with a `button[data-graview-blank]` named "Add <label>". What Graview Cloud does: nothing; a reader's values stop looking editable, a placement's allocation is set from its own page, and a host that drew its own "add" for a blank field can take it away.
- 52aed08: A shared or signed-out seat cannot vote on a suggestion, Roadmap f-votes-shared-seat (from Cloud's asks after 0.1.62: the shared anonymous seat's votes, advisory votes, the tray's "Sign in to vote" and the away line's tally). A host that serves every signed-out visitor as one principal — Cloud's `anonymous` — got one shared vote on 0.1.62: a stranger's `POST /graview/ops` was kept as that seat's vote, the next stranger flipped it, and the tray showed one stranger another's. Now a principal says it is nobody in particular with `shared: true` (`Principal.shared`), and the store refuses a vote on a suggestion from such a seat, from a `visitor`, or from an agent acting for either, in the words "Sign in to vote on this suggestion." — through `permits`, so Accept and Decline, `voteSuggestion`, a raw call, the wire, a socket and an RPC all meet it, in an app with a policy or without one. A host that wants strangers' sentiment says `votes: { advisory: "visitors" }` on the store (`StoreOptions.votes`, the handler's and `serve`'s `votes`, `openRemote`'s `storeOptions`) and names each visitor behind the shared seat with `visitorKey`: such a vote is kept with `advisory: true` and `voter` (that key) on its op, one standing vote per visitor, counted apart in `tally.advisory: { for, against }`, never toward `autoAcceptAt`, a visitor's own in `tally.mine`, and only that visitor's to undo — a shared seat naming no visitor is still refused. `signedOutSeat`, `advisoryVoterOf` and `SIGN_IN_TO_VOTE` are on `@graview/core/tidying`, `VotesOptions` on the main entry; `votesIn(ops, { advisory: true })` reads the advisory votes alone. The Suggested tray asks the store before a press: a seat whose vote would be refused sees the host's `signIn` as one native button, "Sign in to vote", where Accept and Decline were, and no vote at all where the host gave no way in; whoever may decide reads visitors apart, "1 for, 0 against · 2 visitors agree". `AwaySummary` takes `agreed`, and `whileAway` counts it — the most people whose vote stands for one waiting suggestion — said "3 readers agree with one that waits". `a-shared-or-signed-out-seat-votes-only-where-the-host-keeps-its-vote-advisory.test.ts` (core), `a-strangers-vote-over-the-wire-is-refused-unless-the-host-keeps-it-advisory.test.ts` (ship), `a-visitor-is-offered-sign-in-rather-than-a-vote.test.tsx` (primitives) and `while-away-says-how-many-agree-with-one-that-waits.test.ts` (tools) hold it, and the chrome harness opens the tray on both faces as the host's shared signed-out seat and finds Sign in to vote in place of a vote, pressing it asking the host and keeping nothing (aVisitorIsOfferedSignInRatherThanAVote). The graview-tidying skill says it.
  
  A hosted page carries 0.7 KB more up front (717 bytes minified, 220 gzipped; handed a compiled app, 0.7 KB: 711 and 236): who is anybody in particular and an advisory vote's place in the tally — the raises in `scripts/budget-raises/a-shared-seat-cannot-vote-*.json` say each entry's bytes; the pages face alone 717 / 215 more, a visitor's form alone 717 / 225, a visitor's form handed a compiled app 723 / 240, every face 1_796 / 656, the embed with the studio handed in 1_033 / 356 and Cloud's worker 2_166 bytes, each under a raise of its own; the scene face before it draws measured 1_078_694 B (1054 KB).
  
  Compatibility: ops and primitives — a vote op from a shared or signed-out seat (`shared: true`, a `visitor`, or an agent acting for one) is now refused where it was kept, unless the host keeps it advisory; an advisory vote's op carries two new optional keys on `vote`, `advisory: true` and `voter`, which a build before it keeps and reads as a vote of the shared seat's; no primitive is added. Stored formats — nothing moves; a log of 0.1.62's shared-seat votes folds and counts as before. The wire — unchanged in shape; such a vote is refused as any act is, with its sentence. The declaration and check finding codes — unchanged; `votes` is the host's, on the store, not the document's. Derived tool names and input schemas — unchanged; `list_suggestions`' `tally` may carry `advisory`. What Graview Cloud does: mark its signed-out principal `shared: true` in `seatOf`, and drop its own refusal or keep it; to gather strangers' sentiment, hand `votes: { advisory: "visitors" }` to the store and the remote's `storeOptions` and a per-visitor `visitorKey` (its visitor cookie) on the seat, and count `tally.advisory` in its tidying notice apart; hand the page `signIn` for a signed-out reader so the tray says Sign in to vote; pass `agreed` from `whileAway` in `AwaySummary`.
- 696afa4: An app's workflows are seen and set up where the app is: on the Scene's map, from a shell and from an owner's seat, Roadmap f-jobs-declared (the Scene's part) and f-jobs-authoring-guide. A workflow said what the app does on its own, and nothing showed it: not the map a person reads the app from, not the command line a developer runs it from, not the tools an agent sets an app up with.
  
  From altitude each workflow now stands on the map as the app's own actor at work: in the street along the right edge of the district it writes first, a cell out from the curb and a cell apart from another beside it, never on a district's ground, wired solid to the districts its steps write and dashed to those it only reads — what its steps name (`over`, `reads`, `from`, `act`, `acts`, `generate`, `archive`) and what starts it on a change, nothing guessed. Under its title it says how its last run went when the host hands its log of runs: `workflowRuns` on the provider and the embed (a `WorkflowLog`, or anything with its `last(name)`) — "Last ran 2 hours ago: made 28", "Last ran yesterday: nothing new", "Last ran 5 minutes ago, as a dry run: would make 4", "Has not run yet". A paused one is drawn dimmed and says "Paused". Each is a group a screen reader is told in words — "Workflow: Fill out next week's events. Reads routines; writes events. Last ran 2 hours ago: made 28." — the kinds by what they are called. Dreaming, built in and at work on every district, is not drawn. The pieces are `@graview/core/scene`'s, read off the declaration's shape only, so the Scene carries no checker and no runner: `workflowsOnTheMap(app, declaredWorkflows(app), acts)`, `workflowSpots(workflows, plots)`, `lastRunWords(run, now)` and `agoWords`. The layer is fetched with the ground it stands on, and drawn only for an app that declares a workflow.
  
  `graview workflow <entry> [<name>] [--dry] [--now <iso>] [--data <dir> | --sqlite <file>] [--json]` is a command of `@graview/tools`, dispatched by `graview`. Without a name it lists the app's workflows — each in a sentence, active or paused, when it next runs on the app's clock and how its last run went, dreaming among them as built in. With one it runs it once by hand as the app's own actor (`workflow:<name>`, named by its title) against the store on disk and prints the run; the runs are kept beside the store (`workflow-runs.json`), so the next reads on from the last, the first after a change is dry and the next is kept. `--dry` keeps nothing. A remote store is sent to its server, and `dreaming` to `graview dream`.
  
  An owner's seat runs, pauses and resumes them: `run_workflow` (`{ name, dryRun? }`), answered with the run, and `pause_workflow` and `resume_workflow` (`{ name }`), which write the edit through the host and answer the edit that takes it back. A runtime lists them only for an app that declares workflows and only when its host hands `workflows` (`{ declared, run, edit? }`) — `seatWorkflows({ app, store, log, ai?, edit? })` from `@graview/tools/workflows` makes one, the pause and resume only with `edit` — and never on a read-only seat; `toolDefinitions` takes `workflows: { names, manage? }`; `graview mcp --workflows` hands its seat the runs beside the store and, for a document entry, a pause written into the document, checked first. The runner is the host's to bring, so a seat on a page carries none of it.
  
  The workflows harness (`scripts/verify-workflows.mjs`) mounts a household's routines, plan items, events and grocery lists with three workflows and a log of runs, in three engines and both schemes: eachWorkflowStandsBesideTheDistrictItWritesWiredToWhatItReadsAndWrites, noWorkflowStandsOnADistrictsGround, aPausedWorkflowIsDrawnDimmedAndSaysSo, aWorkflowSaysItsLastRunInWords and aScreenReaderIsToldWhatEachWorkflowReadsWritesAndDid. `a-workflow-stands-on-the-map-beside-what-it-writes.test.ts`, `an-owners-seat-runs-pauses-and-resumes-a-workflow.test.ts` and `graview-workflow-lists-and-runs-the-apps-workflows.test.ts` hold the rest. The new graview-workflows skill sets up the four workflows a person asks for in one sentence, each checked with `graview check` and a dry run.
  
  A hosted page carries 0.1 KB more up front (91 bytes minified, 41 gzipped; handed a compiled app, 0.1 KB: 91 and 51): the provider and the embed handing on `workflowRuns`, and the scene's door to the layer — under raises naming this changeset; no workflow code rides it, the layer coming with the ground it stands on and the seat's tools reading the workflows' names from what the host hands. The pages face alone 97 / 42 more, the embed without the studio 97 / 56, every face 9_882 / 3_356, the embed with the studio handed in 3_814 / 1_098 and Cloud's worker 5_071 bytes, each under a raise of its own (`scripts/budget-raises/a-workflow-stands-on-the-map-*.json`).
  
  Compatibility: ops and primitives, stored formats and the declaration and check finding codes — unchanged. The wire — unchanged. Derived tool names and input schemas — three new tools a host opts into (`run_workflow`, `pause_workflow`, `resume_workflow`), listed only when it hands `workflows` (or `toolDefinitions` is told `workflows`), so a surface that did not ask keeps its tools and its hash; an act can no longer take any of the three names. The JavaScript API — additive: `workflowRuns` on `GraviewProviderProps` and the embed's options (`WorkflowRuns`), `workflowsOnTheMap`, `workflowSpots`, `lastRunWords` and `agoWords` on `@graview/core/scene`, `seatWorkflows` and `WorkflowTools` on `@graview/tools/workflows`, `workflows` on `ToolRuntimeOptions` and `ToolDefinitionsOptions`, and `workflow` and `WORKFLOW_USAGE` on `@graview/tools/cli`. What Graview Cloud does: hands the Scene its log of runs as `workflowRuns`, hands an owner's chat seat `seatWorkflows` with its store, its log and an `edit` that writes the document through its own propose path, and offers Run now, Dry run and Pause on a workflow from its settings through the same three tools.
- b2afea5: An iPad in Safari: the app bar fits, and the Scene doesn't jump (Roadmap request:top-nav-extends-off-the-screen-horizontally-on-an-ipad-in-safari and request:scene-view-is-glitchy-on-an-ipad-awkwardly-shoots-around-on-clicking-different-things, filed from Homeflow). Three things were found, by following the bar and the city frame by frame in WebKit at each iPad's size.
  
  The bar ran past the screen on an iPad Mini turned (1024 wide): five places stood, and the person sat 21 pixels off the right edge with no page scroll to reach it. The room for the places was measured to Find's end, and Find stops giving at its least, so once the tools after it — the scene's Activity, arriving after the places were weighed — took more than the row had left, Find's end went past the row with them and the room still read as enough. The bar now takes what runs past its row off the places' room (and off the switch's words), so a place folds into More instead, and a tool that arrives after the bar was drawn is watched from when it does. Between 640 and 710 pixels the row with the one control ran over the same way, and the switch now draws its marks alone there.
  
  The Scene shot about from altitude. With the panel beside the map, a city that runs past the window keeps the chosen district in sight by the least move — measured from the city's middle every time, so choosing a district at the right edge slid the city left, the next slid it further, and choosing one in plain sight slid it all the way back. The city now moves from where it stands: a layout hands back how far it moved (`CityFrame.stood`), the next is given it (`cityStood` on `LayoutOptions`, `stood` on `placeCity`) at the same cell, and a district already in sight is chosen with nothing moving.
  
  And a window grown by Safari's toolbar folding away, its width the same, laid the scene out again for the taller box and slid the city by half of it. On a touch screen the scene keeps the box it was laid out for while the box grows by no more than a toolbar (120 px) and by just what the window grew; a box that shrinks, a turn, and growth the page made itself are followed at once. The pointer-and-click doubling a tap was suspected of was looked for and is not there: one tap is one focus and one change of view.
  
  The layout's tests hold the city moving from where it stood (`a-district-in-sight-is-chosen-with-nothing-moving`), react's the box held through a toolbar (`the-scene-holds-still-when-a-toolbar-folds-away`), primitives' the bar folding what runs over (`places-stand-in-the-bar-when-there-is-room`), and the viewport harness holds three new claims in WebKit at the iPad Pro 11, iPad (gen 7) and iPad Mini sizes, upright and turned: `theBarFitsAnIpadInBothOrientations` on the todo example's Shell and an app of ten kinds, `aTapOnTheSceneMovesTheCameraOnce` and `theSceneHoldsStillWhenSafarisToolbarCollapses`. A hosted page carries 0.7 KB more up front (697 bytes minified, 170 gzipped; handed a compiled app, 697 and 175), raised in `scripts/budget-raises/an-ipad-bar-fits-and-the-scene-holds-still-*.json`.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. `@graview/layout` gains the optional `LayoutOptions.cityStood`, `CityFrame.stood` and the `CityStood` type; nothing that read a frame before reads it differently. What Graview Cloud does: nothing; Homeflow and every hosted app on an iPad get the bar and the Scene as they are on the next build.
- affa912: The right-click menu says what is under the cursor, Roadmap request:add-copy-link-under-open-in-a-new-tab and request:right-click-context-menu-options-to-be-more-relevant-to-the-item-under-my-cursor. On the routed face a record, a list or a place offered "Open in a new tab" and nothing to paste elsewhere; now "Copy link" stands directly under it, puts the whole address on the clipboard and says "Link copied" quietly at the foot of the window. "Inspect" stands at the foot of every menu, after a rule: a page cannot open the browser's developer tools, so it opens a small sheet of what Graview knows of the thing under the cursor — its kind in words and by its key, the record's id, the field, the place and the picture that drew it (a status board, a view, a lens, by its name), the column it stands in and the link to its page, and, for whoever may change the app (a host's `keptViews` that says so, or an app with no policy), how its kind is declared; keys and ids are written as code. The sheet is fetched the first time somebody asks. Text a person selected is no longer swallowed: a right-click on the selected text keeps the browser's own menu, as before, and a right-click elsewhere while it stays selected opens the menu with "Copy" first, which copies the selection; a finger resting on text no longer opens the menu over it — the phone's own selection handles win — and opens it only on a card, a row, a link, a value, a column or another handle. Safari, and every WebKit on a Mac, selects the word under a right-click before the menu event, so the menu used to find "text somebody selected" under every right-click on words and leave the browser's own; a selection the right-click itself made now counts for nothing — it is put back and the menu opens, while text selected before the press still keeps the browser's menu. And a column under the cursor answers: a status board's column now says `data-column="<field>:<value>"` (with `data-column-kind` and `data-column-label`), a worker view may mark any region the same way, and a right-click on its ground offers "Add a task in Doing" — the kind's add act begun with the column's value given, its form asking only what is left (`PointerMenu.begin`, which the Inspector's menu opens on) — and "Show only Doing", the place or list narrowed by its address (`?filter=status:doing`, as `narrowedPath` writes it). A menu target says the column as `MenuTarget.column` (`MenuColumn`: kind, field, value, label), so a host's section can read it too. The graview-view-links skill says the attribute. `the-menu-says-what-is-under-the-cursor.test.tsx` holds it, and the menu harness proves it at a desk and a phone's width: theMenuOffersCopyLinkUnderOpenInANewTab, inspectSaysWhatIsUnderTheCursor, aSelectionIsCopiedNotSwallowed, and aColumnOffersAddInItAndShowOnlyIt on the tasks' status board and on a worker view that marks its own columns; its long-press claim now rests on a value rather than on a heading's text.
  
  The rows, the column's reading and the sheet's door cost the pages face alone 4.8 KB more (4_939 bytes minified, 2_070 gzipped), every face 10.1 KB (10_307 / 4_261) and the embed with the studio handed in 4.9 KB (5_001 / 1_974), each under a raise naming this change in `scripts/budget-raises/the-menu-says-what-is-under-the-cursor-*.json`; a hosted page stays within its budget.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged. Derived tool names and input schemas — unchanged. `@graview/react` gains the optional `MenuTarget.column`, `PointerMenu.column` and `PointerMenu.begin` and the type `MenuColumn`, all additive. What Graview Cloud does: nothing is required; a view that draws columns marks each `data-column="<field>:<value>"` to have the menu offer adding in it and showing only it, and a host that keeps the declaration says `may.lenses` or `may.views` through `keptViews` for Inspect to show the declaration.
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
- Updated dependencies [b2afea5]
- Updated dependencies [d6edd89]
- Updated dependencies [45a60d6]
  - @graview/core@0.1.63
  - @graview/tools@0.1.63
  - @graview/layout@0.1.63
  - @graview/render@0.1.63

## 0.1.62

### Patch Changes

- f4da101: A view links to the Scene (FR-235), Roadmap f-view-links-to-scene; `capabilities().shipped` gains FR-235. Graview Public's home view wrote `<a data-place="overview">`: the headless check read it as "It opens the place overview" — Graview Cloud hands the check the app's places as `placesOf` lists them, the Scene and the home among them — and on the page the link did nothing, and the owner got a toast that the place "overview" was no place of this app, because the live host judged a link by the registry's pictures alone. `graview.navigate("overview")` did nothing live either. Two lists, two answers. There is one vocabulary now, on `@graview/core/navigate` beside `narrowedPath`: `placeNamesOf(app, { views?, kept? })` from the declaration and `placeNamesFrom(schema, places, { pages?, kept? })` from what a face holds, one builder for both as `placesOf` and `placesFrom` are — `overview` (the Scene, titled as the declaration calls it), `home`, each kind's list by its slug, and each titled place (a declared lens, a view the host keeps) by its slug, less what the viewer is kept from; each one says what it is (`is`: `overview`, `home`, `list`, `place`) and the kind it is over. The headless check (`runWorkerViewHeadless`, `describePlace`'s press reading) and the live hosts — a worker view's (`createLinks`, through `placeVocabulary`), a frame guest's navigate and the page's own — all judge a `data-place` and a `navigate` against it, so the two cannot disagree again; a name outside it is refused with the names that exist, the Scene and the home now among them. Live, `overview` goes where "Show in the scene" goes: on the routed face the Scene's own address (`/places/overview`, the embed's way where it draws the scene, `sceneHref` where the face owns its page), carried as the link's `href`; on the Scene, the overview from above, as the bar's "The whole thing" and Up rise to it. `home` is the front page on the routed face, and on the Scene the page's door where a host draws both faces, else the overview. A lens by its slug opens its place, as before; a view's `props.places` now lists the whole vocabulary on the page, as it already did headless on Cloud. `a-view-may-name-the-scene-the-home-a-list-and-a-place.test.ts` (core) and `a-view-may-link-to-the-scene-and-the-home.test.ts` (guest) hold that the check accepts exactly what the page accepts, and the growing harness presses `<a data-place="overview">` and `graview.navigate("overview")` in a home view on the pages and in a view of a kind on the scene, landing on the Scene's overview each time with nothing said as a problem (aViewsLinkToTheOverviewLandsOnTheScenesOverviewOnBothFacesByALinkAndByNavigate). The graview-view-links skill says a view may link to the Scene and the home.
  
  A hosted page carries 0.1 KB more up front (136 bytes minified, 27 gzipped; handed a compiled app, 153 and 46): the home's and the Scene's words on each face's way of going — the raises in `scripts/budget-raises/a-view-links-to-the-scene-*.json` say each entry's bytes. The vocabulary's builder rides the worker view's host, fetched with the first view: 2.5 KB minified on the guest host before a worker is drawn (2_489 / 961), 2_590 / 1_015 registering a view, 2_278 / 837 drawing a worker, 5_073 / 1_948 on the open kit, 3_060 / 1_450 on the pages face alone (1_402 measured, with the same room), 179 / 46 on a visitor's form alone and 187 / 50 handed a compiled app, 480 gzipped on every face (430 measured, with room for the bytes gzip moves between runs), and 2_460 bytes on Cloud's worker, each under a raise of its own.
  
  Compatibility: ops and primitives, stored formats, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The wire — unchanged in shape; a worker view's `props.places` on the page now lists `home`, `overview` and each kind's list beside the titled places (each `{ as, title, kind }`, the Scene's and the home's `kind` empty), as a headless run handed `placesOf` already listed them; `capabilities().shipped` lists FR-235. What Graview Cloud does: nothing to the check it runs — it already hands `placesOf(app)`; the page catches up to it. A home that links to the Scene can keep its `data-place="overview"`.
- 0e74201: Ask AI in an app proposes a change to the app itself (Roadmap f-seat-reshape). The seat's tools read, and the right-click menu's suggestions — learned and tidying — cover records, so "we also need to track who's driving" or "split this into before and after the trip" had no path inside the app: it went to a chat somewhere else. Now the person's words are matched to structure through the same judgments as the new-app starter: `@graview/tools/reshape`, a new entry, asks a Noul per trait the app lacks (`need:<trait>`: "does what they asked for need people who own things, which this app has no part for yet?") and a Noul per part it has (`drop:kind:<name>`, `drop:trait:<name>`: "did they ask to stop keeping areas?") over one state — what they said and the app in words — through whatever `decide` the host passes (Jev, as `dream` takes one; a stub in a test); `readReshape(answers, thresholds)` reads the answers (a trait added at 0.7, a kind or trait dropped at 0.7 — dropping loses records, so the bar is never lower) with every raw Noul kept; `reshapeCard({ said, document, add, drop })` says the card in words — `said` in one sentence ("This adds people who own things and keeps categories and vendors."), `adds` (each trait with what its module brings, from a new `TRAIT_BRINGS` beside `TRAIT_WORDS`: "a person kind (or the people the app has), an owner link, Give it to someone, …"), `keeps`, `drops`, and `breaking` as far as the seat can say ("All categories records go, with their links.") — and `proposeReshape({ said, document, decide })` runs the turn, its proposal null when the reading changes nothing. The conversation draws the card beneath the seat's answer (`ChatPanel`): added, kept and dropped as chips the person turns off and on, each toggle said again by the same function so what they accept is always the reading the card shows, breaking changes above the press; Accept hands the proposal — `{ said, add, drop, card }`, the reading as the person left it, never edits — to the host's `onProposeChange(proposal) → "applied" | "declined"`, on `GraviewProvider`, `FrameOptions` (so `mount`, `<Embed>` and the pages alone take it) and the pages' context, beside `onKeepLens`. The host composes the edits from that reading: `composeReshape({ document, add, drop })` on `@graview/core/compose` runs `startingDocument` on the app's own document and answers its `edits` (which `startingDocument` now carries beside `took`, `left` and `said`: the ones that took, in order, replaying onto the base in one `editDocument` call to the document it composed) with `breaking` said from each removal (`breakingOf`) and `notDone`; the host previews them with its data and applies them as the person, as one undoable change, under its own policy, or declines. Code writes every edit, the model never a kind, a field or a rule — and the composer never rides on a page: a page that fetched `@graview/core/compose` when asked made the editor and the critic live up front, which no page carries, so the vocabulary and a document's reading alone stand on a new entry, `@graview/core/traits` (`TRAITS`, `TRAIT_WORDS`, `TRAIT_BRINGS`, `traitsOfDocument`, `hasTrait`, `traitWords`), `traitsOf` of a TypeScript app stays on `/compose` with the composer, and the document barrel says `documentOf` and `rememberDocument` from where they live rather than through the writer. A host's model with tools is offered `propose_change` on its turn — the Roadmap's `propose-change`, spelled as the surface spells its tools — told the card and never an edit, and the card it proposed travels on the reply. The tool exists only for a seat whose role may change the declaration (`mayChangeDeclaration` on `@graview/tools`, the judgment the studio's door now shares: an owner or editor, never a viewer) with a host that handed the hook and a model that decides, over an app with a document to change — the one it was compiled from (`documentOfApp`); an app declared in code remembers itself first (`rememberDocument(app, toDocument(app).document)`, as Things does for its harness) or is offered none. For any other seat there is no door and no card, nothing refused. The panel reads the words for a change to the app conservatively ("we also need", "keep track of who", "add a field", "no longer need … any more"), and a reading that adds and drops nothing goes on to the usual answer. `graview serve`'s own seat passes no hook: the served page has no path that writes its document. A hosted page carries 0.1 KB more up front (145 bytes minified, 70 gzipped: the provider and the frame carry the hook, and the barrel exports `documentOf`); handed a compiled app, 0.2 KB (197 and 197); the pages face alone 334 / 218 more, the embed with the studio handed in 702 / 950, every face 23_150 / 9_033 across the doors a face can fetch — the reading, the card and the seat's tool riding the seat's model, never up front — and the guest host registering a worker view 0 / 1, its own bytes unchanged and the chunk names its imports carry gzipping a byte larger beside the new doors, each under a raise in `scripts/budget-raises/the-seat-proposes-a-change-to-the-app-*.json` naming this changeset. `the-seat-proposes-a-change-to-the-app-from-words.test.ts`, `the-seat-offers-a-change-to-the-app-only-with-a-host-to-apply-it.test.tsx` and the starting-document test hold it, and the seat harness drives the keeper's "we also need who's driving" on Things to the card and through Accept, with a member drawing none. The agent-seat and studio skills say it.
  
  Compatibility: ops and primitives — unchanged. Stored formats — unchanged. The wire — unchanged. The declaration and check finding codes — unchanged; `startingDocument` answers one more key, `edits`, and `composeReshape`, `breakingOf` and `TRAIT_BRINGS` are additions on `/compose`, `@graview/core/traits` a new entry carrying what `/compose` already named. Derived tool names and input schemas — unchanged on `graview mcp` and `toolDefinitions`: `propose_change` is listed only on a seat's turn whose context carries `reshape`, which only a host with `onProposeChange` hands it. What Graview Cloud does: pass `onProposeChange` to `mount` for an owner's or editor's seat; on its server, `composeReshape({ document, add, drop })` from the proposal, preview the edits through its own propose_change and apply them through apply_change as the person; decline for a plan without structure changes.
- Updated dependencies [c8ac8e8]
- Updated dependencies [055b1eb]
- Updated dependencies [8f990e3]
- Updated dependencies [f4da101]
- Updated dependencies [55649fe]
- Updated dependencies [7d85f11]
- Updated dependencies [b5ced87]
- Updated dependencies [d9d288c]
- Updated dependencies [509832a]
- Updated dependencies [1d2b75a]
- Updated dependencies [0e74201]
  - @graview/core@0.1.62
  - @graview/tools@0.1.62
  - @graview/layout@0.1.62
  - @graview/render@0.1.62

## 0.1.61

### Patch Changes

- fddebfd: A record's card on the Scene says there is more where it is cut (FR-231), Roadmap f-scene-preview-card-scrolls. A worker view's card is held to its box and never scrolls — a page inside a picture was what FR-141 and f-scene-record-view-card took away — and said so only by fading its foot, with Open at its head: a person reading a long race card scrolled, nothing moved, and nothing said why. Of the three shapes the ask allowed, the card keeps its own: it still neither scrolls nor grows, and now says so where the eye is. Where there is more than the card holds, the fade is taller and ends in the card's own panel color, and on that ground at the foot stands a visible More, named for the card ("More of Write the brief"), after the view in the tab order and pressed without choosing the card: a link to the record's page or the place where there are pages — the page's address where the host's page has one, a link by its role and Enter where it has none — and, in a Shell with no pages, a press that grows the card in place as Expand does. A card that holds all it draws says nothing, and an expanded one says nothing until Collapse. Nothing of the camera changes: a wheel over the card is the browser's, as before, and no card scrolls. `react`'s tests hold it (`a-cut-scene-card-says-there-is-more.test.tsx`), and `verify-address` presses More on the Scene at 1440 and 390 and finds it at the foot on the fade, named, landing on the place and on the record's page, and a button in the Shell that is gone once the card is grown (aCutSceneCardSaysMoreAtItsFootAndMoreLandsWhereOpenDoes). `graview-worker-view` says the card is faded with More at its foot. FR-231 is said as shipped: `capabilities().shipped` gains FR-231.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. What Graview Cloud does: nothing; a host that drew a Scroll hint of its own over the card can take it away.
- 5ec4dcf: A host's buttons stand on the app bar (FR-227), Roadmap f-host-buttons-in-the-app-bar. Graview Cloud's "Send feedback" could sit only in the person's menu (`hostActions`) or the right-click menu, two taps from a reader, and a host may float nothing over an app (FR-72). An embed, the pages alone and the Shell now take `barActions: [{ label, icon?, onSelect }]`: each is a button on the bar itself, on both faces, before the standing and the person, named by its label with its mark (an emoji, a glyph or an inline `<svg>`) hidden from a reader who cannot see it. Where the bar has their width over a phone's they stand on the row; where it does not — a phone, a small box — they fold into one control, "More", that lists them, one of the bar's own family of popovers. `handle.setBarActions` changes them live, as `setHostActions` does the menu's; `undefined` takes them off, and nothing is drawn when a host gives none. They are the host's only: no declaration and no sandboxed view can put a button on the bar. The primitives' and the embed's tests hold it (`a-hosts-buttons-stand-in-the-bar-or-fold`, `a-hosts-buttons-are-in-the-app-bar-on-both-faces`), and the chrome harness presses "Send feedback" by the keyboard on both faces, standing on a desk and folded on a phone. The host-page skill and the embed's README say it beside `hostActions`. A hosted page carries 3.2 KB more up front (3_262 bytes minified, 128 gzipped; handed a compiled app, 3_260 and 250): the bar's buttons, the control they fold into and its popover, and `barActions` on the frame and both handles — the raises in `scripts/budget-raises/a-hosts-buttons-stand-on-the-app-bar-*.json` say each entry's bytes, the PDF's one line (FR-234, the same pull request) riding the files part behind its door. FR-227 is said as shipped: `capabilities().shipped` gains FR-227.
  
  Compatibility: ops and primitives, stored formats, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The wire: unchanged; `capabilities().shipped` lists FR-227. What Graview Cloud does: hand `mount` its "Send feedback" as `barActions`, and keep `hostActions` for the menu.
- 1483a93: A right-click anywhere on the scene opens Graview's menu, never the browser's (FR-228), Roadmap f-scene-right-click-always-ours. Only a card answered the gesture: on empty ground nothing opened and the browser's own menu did, on a desk and on a phone, which is what Graview Public saw. The lead — `PointerRouter.route` returning before `preventDefault()` — was not it: the router serves the capture path alone, and the DOM path's ground simply had no handler. The ground now opens the scene's menu at the pointer, about what is chosen or about nothing, as the routed face's ground does; the browser keeps its own menu where it means something — Shift held, a text field, text somebody selected — and a card keeps its own answer. A finger resting half a second on the ground or on a card opens the same menu on a phone, where there is no right button, and the press that opened it chooses nothing. `pnpm verify menu` holds it at a desk and at a phone's width (`sceneRightClickIsAlwaysOurs_desk`, `_phone`): the ground's and a card's right-click open ours with the browser's prevented, Shift and the Find box keep the browser's, and a resting finger opens it on the ground and about the card. The ground's menu hook rides with the scene, not up front: the scene face before it draws measured 1_054_901 B with this wave's three primitives and react changes, 3_144 more than main, and the "every face" bundle's gzipped limit is raised by 1_800 B for the wave together (`scripts/budget-raises/the-scenes-ground-answers-a-right-click-every-face.json`); nothing a hosted page loads up front changed. FR-228 is said as shipped.
  
  Compatibility: ops and primitives, stored formats, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The wire: `capabilities().shipped` gains FR-228. What Graview Cloud does: nothing.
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
  - @graview/layout@0.1.61
  - @graview/render@0.1.61

## 0.1.60

### Patch Changes

- Updated dependencies [613489b]
- Updated dependencies [4eda24b]
- Updated dependencies [4e41a99]
- Updated dependencies [4affb32]
- Updated dependencies [b253ca8]
- Updated dependencies [3e2d346]
  - @graview/core@0.1.60
  - @graview/tools@0.1.60
  - @graview/layout@0.1.60
  - @graview/render@0.1.60

## 0.1.59

### Patch Changes

- ee5a7c0: A seat acting for a person reads another app's records as that person. In its own app an agent acting for somebody sees what both may, and a system seat acting for somebody is not the system. Reading another app dropped who it acted for: `LinkedViewer` had no room to say it, `linkedRecordsOver` rebuilt the viewer without it, and `find_linked` and the page's linked reads never passed it. So the far app judged an agent by its own roles and a delegated system seat as the system, and an agent declared with finance's role, sitting with somebody in sales, read a deal only finance may see, label, card and fields. Now `LinkedViewer` carries `onBehalfOf`, `linkedRecordsOver` keeps it when it asks the far store, and `find_linked` and the provider's linked reads pass it, so the far app judges the seat as the near one does. An agent acting for nobody, and a person, are read as before. Tools' tests hold it (`a-seat-acting-for-a-person-reads-another-app-as-that-person.test.ts`). The provider's linked reads are on every page, so a hosted page carries 0.1 KB more up front (94 bytes minified, 15 gzipped; 94 / 23 handed a compiled app), under raises naming this changeset.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. `LinkedViewer` gains an optional `onBehalfOf`. What Graview Cloud does: a host that implements `LinkedRecords` itself judges a viewer with `onBehalfOf` as the person it acts for (`actingAs`), and never as the system when its kind is `system`.
- Updated dependencies [83fe4cb]
- Updated dependencies [c33c732]
- Updated dependencies [85f0794]
- Updated dependencies [5bf24ba]
- Updated dependencies [350fc01]
- Updated dependencies [d4360ef]
- Updated dependencies [6b5d16f]
- Updated dependencies [cf757d1]
- Updated dependencies [fd6c21a]
- Updated dependencies [85f9fc3]
- Updated dependencies [bd67c9b]
- Updated dependencies [ee5a7c0]
- Updated dependencies [6d09126]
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
- Updated dependencies [6bc7bb0]
- Updated dependencies [b336f0e]
  - @graview/core@0.1.59
  - @graview/tools@0.1.59
  - @graview/layout@0.1.59
  - @graview/render@0.1.59

## 0.1.58

### Patch Changes

- Updated dependencies [aa50c1d]
- Updated dependencies [039af05]
  - @graview/core@0.1.58
  - @graview/layout@0.1.58
  - @graview/render@0.1.58
  - @graview/tools@0.1.58

## 0.1.57

### Patch Changes

- dda9073: A view of many may be its kind's list page (FR-203). In Graview Cloud an agent designed a view of a team's players and could not make it the players' list: a view of many was drawn at its own `/places/<slug>` when titled and nowhere when not, and `/players` always kept the app's own list. A worker view whose manifest says `replaces: "page"` on `cardinality: "many"` is now drawn on its kind's list page under the list's heading in place of the list — no arranging line, no rows, no forms: what is done there is what the view offers — as a view of one that says so is a record's page (FR-149); a titled one is its own place as well, which then offers no "All players as a list" back to itself. Should it fail, the kind's own face is drawn in its place. The list page reads whichever view the kind draws at many × full as the host's tidying leaves the registry, so a view the host deleted or hid stands in for nothing and the list is the app's own again; the host decides who may set the key, as for a view of one. `checkManifest` accepts the key on a view of many and refuses it only on the home's view, and `describePlace` says a list page so replaced as its heading and the view (`drawnBy: "view:<name>"`), with no form. The graview-worker-view skill and the guest guide say so. Pages' test opens `/players` with a view of many that replaces the page and finds the view and no rows, and without the key finds the derived list; guest's registers a real worker view each way and opens `/deliverables`; core's describes both. The pages face alone carries 840 bytes more minified (170 gzipped) and every face 843 (191), each under a raise of its budget (`scripts/budget-raises/a-view-of-many-may-be-its-kinds-list-page-*.json`); a hosted page's first load is unchanged. `capabilities().shipped` gains FR-203.
  
  Compatibility: ops and primitives and stored formats — unchanged. The declaration — unchanged; `describePlace` says a kind's list page a host's view of many replaces as that view. Derived tool names and input schemas — unchanged. The wire — additive: a worker view's manifest may say `replaces: "page"` on a view of many, which an earlier build refuses; `capabilities().shipped` gains FR-203. What Graview Cloud does: lets an agent's list view say `replaces: "page"` once `capabilities().shipped` has FR-203, gated as it gates a view of one's.
- Updated dependencies [6e51c72]
- Updated dependencies [2173a1e]
- Updated dependencies [67e4b0d]
- Updated dependencies [4104b12]
- Updated dependencies [67e4b0d]
- Updated dependencies [994bfe2]
- Updated dependencies [3eaff17]
- Updated dependencies [dda9073]
- Updated dependencies [6a43f94]
  - @graview/core@0.1.57
  - @graview/tools@0.1.57
  - @graview/layout@0.1.57
  - @graview/render@0.1.57

## 0.1.56

### Patch Changes

- Updated dependencies [c7bdc23]
- Updated dependencies [3149e79]
- Updated dependencies [d97578e]
- Updated dependencies [3149e79]
- Updated dependencies [8e25c9f]
- Updated dependencies [5bb8e6e]
- Updated dependencies [605a44f]
- Updated dependencies [d97578e]
  - @graview/core@0.1.56
  - @graview/tools@0.1.56
  - @graview/layout@0.1.56
  - @graview/render@0.1.56

## 0.1.55

### Patch Changes

- Updated dependencies [3648ead]
- Updated dependencies [a2c056b]
- Updated dependencies [4fe45a2]
- Updated dependencies [b73b543]
- Updated dependencies [865d43a]
  - @graview/core@0.1.55
  - @graview/tools@0.1.55
  - @graview/layout@0.1.55
  - @graview/render@0.1.55

## 0.1.54

### Patch Changes

- cdef481: A host says where its history stops, and the timeline says it quietly rather than as a refusal (FR-213). Graview Cloud's Free plan keeps the full history for 30 days and refuses `archived` behind that, so a Free app compacted on ops 60 days old, scrubbed behind the horizon, captioned "The archive could not be read" over an alert. Now `HistoryHost.kept` (`{ since, sentence, action? }`, the type `KeptHistory` on `@graview/core/history`) says the time a host keeps its history since: playback never asks `archived` for a range made wholly before it — judged from the checkpoint's time, the log's and every op read so far — and the timeline says `sentence`, with `action` as a link, in a quiet line (`timeline-kept`, no alert) when it stands at a moment made at or before it. An answer of `archived` may say `keptFrom` (`ArchivedOps.keptFrom`): it holds no op before that seq, so the scrubber steps the past behind it by the epochs the archive handed, and a moment between them is before what is kept — `askArchived` answers `{ seq, behindKept: true }`, the caption says "Nothing this far back is kept" and the picture holds — never a refusal, and never asked again. `keptOf(store, host)` on `@graview/core/past` says what playback has learned so far: the stops behind the horizon, where it reaches change by change from, and the last moment made at or before `since`; `Playback.kept` carries it to the timeline, and `Playback.archive` gains `behindKept`. Core's test steps an archive that kept two epochs behind its `keptFrom` and asks nothing of one kept since after every archived change; primitives' draws the line with its link and no alert, and steps from the kept epoch. `pnpm verify playback` scrubs a host keeping a plan's window to the epoch its archive begins at, drawn as it stood (`theScrubbersFirstStopIsTheEpochTheArchiveBeginsAtDrawnAsItStood`), says the plan's line with its link and no alert (`aHostsKeptWindowIsAQuietLineWithItsLinkNotAnAlert`), and asks nothing of a host whose history is kept since after every archived change (`aRangeWhollyBeforeTheKeptTimeIsNeverAsked`). `capabilities().shipped` gains FR-213.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` gains FR-213. Additive on `@graview/core/history` (`HistoryHost.kept`, `ArchivedOps.keptFrom`, `KeptHistory`), `@graview/core/past` (`keptOf`, `KeptPast`, `askArchived`'s `behindKept` answer) and `@graview/react` (`Playback.kept`, `Playback.archive.behindKept`). A hosted page carries 33 bytes more up front, within its budget (the scene face before it draws measures 1,023,948 B). What Graview Cloud does: hands the page `history.kept` with the plan's window start, its sentence and a link to its plans, and answers `archived` for a range behind the window with `keptFrom` (what `archivedSeenBy` answers from an archive that begins at an epoch, FR-214) rather than refusing it.
- Updated dependencies [57e12bc]
- Updated dependencies [cdef481]
- Updated dependencies [0270ca9]
- Updated dependencies [0270ca9]
- Updated dependencies [094255d]
- Updated dependencies [cdef481]
- Updated dependencies [7324969]
- Updated dependencies [0270ca9]
- Updated dependencies [094255d]
  - @graview/core@0.1.54
  - @graview/tools@0.1.54
  - @graview/layout@0.1.54
  - @graview/render@0.1.54

## 0.1.53

### Patch Changes

- a1acdc1: A home view the host lists as deleted is no longer the home, and a view that falls back says why (Roadmap f-deleted-view-still-public, r-visitor-sees-lens-not-view). The home's own view had no name, so `tidyViews` — the registry as the host's kept views leave it — could take a deleted view off every list and every place but not off the home: a page handed the deleted view among the views it keeps drew it, to a signed-out visitor as to anyone. A home view is now registered with the name of the view that draws it (`registry.home(view, { name })`, which `registerWorkerView` passes; a draft passes none), the registry keeps every home view given in order (`homes()`, each a `HomeRegistration`), `layerViews` carries them with their names, and the tidied registry's `homeView()` is the last one that is not deleted, or the derived home where every one is. Hidden is a word for the lists, so a hidden home view is still the home. And a worker view that cannot be drawn — its code refused (as a code address that needs a signed-in session answers a visitor), a manifest the app no longer matches, a view past its limits — is still drawn as the kind's own face, now inside an element that draws nothing of its own (`display: contents`) and names the view and the reason: `data-worker-view-fell-back="<name>"` and `data-worker-view-failed="<reason>"`, on a place and on the home. Nothing in the framework chooses a view by who is looking: the embed's tests now hold that the owner, a visitor with no roles and a page that names nobody are drawn the same view at the home and at a titled place, and none of them the home view the host lists as deleted; react's, that a deleted home view falls back to the one given before it and to the derived home; guest's, that a view whose code was refused names itself and `source` around the face drawn in its place. The pages face alone carries 132 B more minified (65 B gzipped), and the guest host registering a worker view 291 B (72 B), each under a raise (`scripts/budget-raises/a-deleted-home-view-is-not-the-home-*.json`).
  
  Compatibility: the five surfaces — unchanged. The JavaScript API — additive: `ViewRegistry.home`'s second argument, `ViewRegistry.homes` and `HomeRegistration` on `@graview/core`; a failed view's fallback is wrapped in one more element, which lays nothing out. What Graview Cloud does: hands a visitor's page the same `views` and `keptViews` it hands the owner's — the framework then draws them the same — and serves each view's code to a visitor (a view whose code is refused falls back with `data-worker-view-failed="source"`).
- 642145e: A deleted view never draws, a home's or an untitled one's either, whatever order views register in (FR-202). In Graview Cloud's Eagles app a home view deleted that morning (`eagles-story`) drew over the live one (`eagles-nest`): Cloud hands the page its deleted views too, so Restore works in place, and `tidyViews` kept a deleted view undrawn only by the name it registered under — which only a titled view of a kind had — while `views.home` went to whichever view registered last. Now `registerWorkerView` registers a home and an untitled view of a kind by the manifest's name too (a draft still by none), the registry keeps every home it is given in order with that name (`views.home(view, { name })`, `views.homes()`, the type `HomeRegistration`), `layerViews` lays each over with its name, and the tidied registry's `homeView` is the last home not deleted, its kind's picture the last view not deleted. A home's view fails over to the app's own home, the last one no view gave, rather than to another view a host may have deleted. Hiding keeps a place off the lists, and a view with no title is on none, so an untitled view only hidden still draws. `react`'s test registers the deleted home after the live one and the deleted untitled list after the live one, and draws the live ones; `guest`'s registers two homes and an untitled view and reads their names. `pnpm verify address` hands its page a deleted home view registered after the live one, with the host listing it deleted, and the home draws the live one (`aDeletedHomeViewNeverDrawsOverTheLiveOne`). A hosted page carries 0.2 KB more up front (194 bytes, about 58 gzipped; the compiled page the same), under a raise of each budget by that (`scripts/budget-raises/a-deleted-view-never-draws-*.json`), and the scene face's before-draw line is 996 KB. `capabilities().shipped` gains FR-202.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` gains FR-202. Additive on `@graview/core` (`ViewRegistry.home`'s optional `meta`, `ViewRegistry.homes`, the type `HomeRegistration`). What Graview Cloud does: hands the page every deleted view again, home and untitled ones included, and deletes `tidiedOnPage` (`workers/cloud/src/views.ts`, INTERIM(FR-202)) once `capabilities().shipped` has FR-202.
- 8c7656c: A scene's lines are measured again once its cards stand. On the nightly's runner a page opened on todo's `rule-order` with its relation shown drew its waits-for line ending above and below the two cards it joins (`pnpm verify lines`, `everyLineLandsOnSomething`): the box the layout gives a view keeps its size, the panel a line lands on stands in the middle of it, and a panel whose words settled a frame after the lines were measured moved inside a box that never changed — the lines watched the boxes, not the panels. They watch the panels too now (`drawingIn`, what `measureVisible` measures), and are measured again when one changes size. And skipping the flight from a layout to itself, which a hand letting go had set off, had also skipped the one render on the next frame that a scene's first layout used to end with: `useAnimatedLayout` still flies nowhere when the layout is already there, and still draws it once more on the next frame unless asked not to settle (`settle: false`, a hand's pan, painted where it lands before it was let go). React's test holds that a scene's first layout is drawn once more on the next frame, and that turning motion back on over a hand's pan still draws once. `pnpm verify lines` says where a line on nothing ends, what is under each end and the cards nearest (`astray` in its verdict).
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, derived tool names and input schemas, the JavaScript API, the theme and the embed — unchanged.
- d28346b: Returning to the overview no longer freezes the scene while its ribbons are routed (Roadmap request:gv-scene-ribbon-routing-blocks). An app of twenty-five kinds held the main thread for one and a half to two seconds each time it came back to the whole map, and out of a district, because every ribbon was routed again on every frame of the way in (the cell changes as the camera moves), again once the name cards were measured, and even while the map was being left. Now a picture is routed once: when the city has landed and its name cards are measured, and never again for the same ribbons, plots, cards, cell and tilt (the last sixteen pictures are kept). On the way in, the streets last routed for the same ground are drawn as the camera moves over them, or none are. A picture not seen before is routed between frames, a ribbon at a time in slices of 8 ms, and its ribbons are drawn when it lands. The router itself is about seven times faster with the same routes: the ground (every grid point and every step between two, with and without the name cards, and each point's distance from the nearest district) is worked out once per routing instead of at every step of every search, the stretches already run are kept in a typed array instead of string keys, the search buffers are reused, and the way under the cards is found first, so the way round them is searched only as far as it could still be chosen. A page drawn to a string still routes at once. On apps/discography's new districts.html (twenty-five kinds, 800 records, 75 relations), `verify-scale` measured tasks of 4,698 ms leaving the overview, 207 ms back to it and 1,699 ms out of a district before, and none over 50 ms after; its new claim `returningToTheOverviewNeverHoldsTheMainThreadOver100ms` holds the way back to 100 ms with every ribbon drawn. The ribbons chunk, fetched when the city is first drawn, is 0.9 KB larger gzipped. React's tests hold that seventy-five ribbons route within a budget scaled by a reference measurement, that a picture already routed is answered without routing after another between, that anything a route follows from routes again, that a picture routed between frames lands as the routes it would have had at once and can be stopped, and that the camera's way in draws only routes already made.
  
  Compatibility: the five surfaces — unchanged. The JavaScript API — unchanged; the ribbons are drawn a few frames after a city not seen before lands, where they were drawn with it.
- 42009a4: The scene keeps up with a hand on a large app, and the ground's grid moves with the picture. A product owner on an app of a thousand records and four thousand links found the scene slow and laggy, and the grid snapping back into place after every pan. A drag sets no React state now: whether a hand or the wheel is moving the picture is a ref the renders read, and what a person sees of the hand — the grabbing cursor, no text selected under it, the signs at the edge put away (`data-graview-hand` on the ground) — is written on the ground outside React, as the transform the hand paints is. The first move of a drag no longer draws the whole scene, and not one commit happens while the hand moves. The lattice the city stands on is an element of its own now, the last on the ground (`.graview-lattice`, where the ground's `::after` was), and a hand dragging the picture says how far it has taken it on that element alone (`--graview-hand-x`/`-y`, added to the lattice's anchor), in the same frame as the transform and taken off in the commit that moves the anchor by as much: the grid moves with the cards on it while they are dragged and does not jump when they are let go, and the frame costs one element's style, not the two thousand a custom property on the ground would reach. The fine square measure under the cards on the ground is part of the picture too: it was the ground's `::before`, fixed to the window while the cards slid over it, and is now an element of its own, the first on the ground (`.graview-measure`), anchored where the world is moved to — a layout says its pan at every altitude now (`Layout.pan`, tweened by `interpolate` with the cards) — and moved by a hand in the same frame as the cards; its fade stays the window's. With the ground's grids no longer pseudo-elements, axe can judge the contrast of what stands in the scene, which it had been reporting as undecidable, and it found the "+N more" card's words 4.0:1 on the receded shelf: they are in ink now, not its muted tone. Letting go of a drag, or the wheel coming to rest, draws the scene once: `useAnimatedLayout` draws a cut in the render that asks for it, rather than putting it into state from an effect a render later, a hand's pan is cut to without the second look a cut otherwise gets (`TransitionOptions.settle`), since the offset was painted where the cut puts every card before the hand let go, and turning motion back on with the layout it has just cut to no longer flies a half-second tween from that layout to itself — thirty-odd renders of the same picture after every drag. The pan no longer lays the city out again (the layout is keyed on the stop less its pan, by what it holds), and the cards in the scene and what floats over the picture — the panel beside the map, the menu at the pointer, the quick ask, the past — read the context free of the pan (`PanFree`, `usePanFreeContext`): kept while only the pan moves, so a board of 250 cards is not drawn again to be shown somewhere else, and a write of the whole view from in there keeps the pan the view has now. A presence's `sharing` is kept while it says the same, so a pan is not a new context for everyone; a band's card and the "+N more" card are drawn again when their picture changes, not when a pan moves them. What a selection reaches is worked out once per selection however many cards ask, its rules judged once per change of the graph — choosing a district had every card walk every edge and judge every rule for itself — and a record's connections read the rules judged once too. A plot drawn again for a zoom names its blocks from the names it said before; the scene stops asking where the ground is on every move of a drag, and says where the hand let go when it does; and the embed's `data-graview-drawn` no longer comes off for a pan, which is not another place (the place watched is the stop less its pan; `onDrawn` is not told the same place again). Measured on a made-up field survey of the same shape at a quarter of the CPU's speed: letting go of a drag 306 ms of main thread before, about 120 after; the wheel 366 → 125; letting go over a board of 250 records 307 → 110, nothing on the board drawn again; a drag's forty moves 413 → 365 with the grid now moving in them; choosing a district lost the 0.66 s every card spent working out what the selection reached. The pages and a hosted page carry 0.3 KB more up front (the presence's kept `sharing`, the drawn signal's place, the layout's `pan`), under raises of the hosted page's budgets, the pages face alone's and a visitor's form alone's (`scripts/budget-raises/the-scene-keeps-up-with-a-hand-*.json`), and the scene face's limit before it draws moves to 999 KB. React's tests hold that a cut is drawn in the render that asks for it and once, that nothing flies to where it already is, that what is inside `PanFree` is not drawn again for a pan and keeps the camera when it writes the whole view, and that what a selection reaches is worked out once for twenty cards. `pnpm verify scene-at-scale` serves the survey with `graview preview` and holds, against a reference measured in the same page: no React commit while a drag moves, from altitude and on the ground; every grid under the picture — the lattice and the measure from altitude, the measure on the ground — moving exactly as far as what stands on it mid-drag, and none of it moving when it is let go; letting go drawing nothing inside a card, under its budget; the wheel likewise; and going into a district of 250 records under its budget.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, derived tool names and input schemas — unchanged. The JavaScript API — additive: `PanFree` and `usePanFreeContext` on `@graview/react`, and `TransitionOptions.settle`; inside `PanFree`, and inside the scene's cards, `useGraview().view` carries no `pan` (the pan is the scene's). The JavaScript API also gains `Layout.pan` and `InterpolatedLayout.pan` on `@graview/layout`. The theme — the ground's lattice is `.graview-ground > .graview-lattice`, no longer `.graview-ground::after`, and its fine measure `.graview-ground > .graview-measure`, no longer `.graview-ground::before`; a host's own rule over either moves with it. The embed — `data-graview-drawn` and `onDrawn` no longer go round again for a pan alone. What Graview Cloud does: takes this build; a host that styles the ground's grids itself moves its rules to `.graview-lattice` and `.graview-measure`.
- Updated dependencies [a1acdc1]
- Updated dependencies [642145e]
- Updated dependencies [642145e]
- Updated dependencies [642145e]
- Updated dependencies [42009a4]
  - @graview/core@0.1.53
  - @graview/layout@0.1.53
  - @graview/render@0.1.53
  - @graview/tools@0.1.53

## 0.1.52

### Patch Changes

- 1a65f86: A list is exported as it is shown (Roadmap f-view-export-csv). A kind's list and a lens that lists records — a calendar, a timeline, a coverage, a board, a status board — offer a quiet, short "↓ CSV" press named "Export CSV" — beside a kind's heading, after adding one, and at the end of a lens's arranging line, and the place menu offers it too: either writes the records the place keeps, in its order, with its filter, its words and its groups — a group drawn shut included, since shutting one is how it is drawn — a "Group" column first when it is grouped, then each record's name, then the fields its page reads, computed ones too, each said as the page says it (money in the app's currency, a day in its locale, a choice as declared), headed by the fields' labels. Never more than the seat sees: the rows are the records the seat is served, so a field its sight keeps is in no row, and a field in no row is no column. The file is named for the place and the day ("Questions — 2026-10-23.csv"), with what a file system refuses replaced; the browser downloads it, or a host that saves files itself passes `onExport(csv, filename)` to the provider, `PagesApp`'s context or `mount`. Whoever may change the declaration is offered "Turn off export" in the place menu, and "Turn on export" where it is off: `export: false` on a lens (`LensDeclaration.export`) or on a kind's list (`pages.lists.<kind>.export`) offers it to nobody, set by the edit `set-lens-export` (`{ title, on?, export }`, on a kind's list by its kind or plural; refused on a lens that lists no records), read by a lens as it is drawn and by a list from the declaration, said by `diffDocuments` and `graview describe`, and written by `toDocument` only when it is off. `graview check` warns of an `export` that is not true or false (`lens-export-not-a-boolean`, `pages-list-export-not-a-boolean`) and of one on a lens that lists no records (`lens-export-lists-no-records`). The list page draws its rows from `shownList` on a new `@graview/core/shown` — the horizon unless the past is asked for, a rank worked out over what the seat sees, the declared groups in order with the closed ones shut — and the export writes the same rows, so the two cannot disagree. The writer is on a new `@graview/core/csv`, fetched with the first press: `toCsv` (RFC 4180 quoting, CRLF, a byte-order mark so a spreadsheet reads accents), every cell that a spreadsheet would run as a formula — starting with `=`, `+`, `-`, `@`, a tab or a carriage return — written with an apostrophe in front (`csvSafe`), `listCsvRows` and `listCsv`, and `csvFileName`. The studio's lens takes `export`, and its change is said as `set-lens-export`. The graview-lists skill says how. A hosted page carries 0.1 KB more up front (the provider's `onExport`), under raises of the hosted page's budgets and the pages face alone's (`scripts/budget-raises/a-list-is-exported-as-it-is-shown-*.json`; the pages face's is mostly `shownList`, which the list now draws with), a visitor's form alone carries 6 bytes more and needs none, and the scene face's limit before it draws moves to 996 KB. Core's tests hold that the writer quotes, guards and is read back by `parseCsv`, that the rows are the page's order and groups, a shut group's rows among them, that a field the seat's sight keeps is no column, and that the switch is edited, checked, carried, written and said; embed's, that Export CSV is on a list's line and in the place menu, hands the host the rows the page draws, and is offered to nobody where it is off, with the owner's switch.
  
  Compatibility: ops and primitives — unchanged. Snapshot and log formats — unchanged; `KeptViews.lens` may be handed `set-lens-export`. The wire — additive: `/graview/views` takes `{ lens: { op: "set-lens-export", title, on?, export } }`. The declaration and check finding codes — additive: `export` on a lens and on `pages.lists.<kind>`, the edit `set-lens-export`, and the findings `lens-export-not-a-boolean`, `lens-export-lists-no-records` and `pages-list-export-not-a-boolean`. Derived tool names and input schemas — unchanged. The JavaScript API — additive: `@graview/core/shown` (`shownList`) and `@graview/core/csv` (`toCsv`, `csvCell`, `csvSafe`, `CSV_BOM`, `listCsvRows`, `listCsv`, `csvFileName`); `LensDeclaration.export`, `KindList.export`, and the `set-lens-export` member of `LensTidyEdit`; `OnExport` and the provider's `onExport`; `PageContext.onExport`; `FrameOptions.onExport`; `ArrangeBarProps.end`, `ArrangingOptions.exportable`, and `ExportPress`, `useShownListExport`, `shownListSaid`, `exportShownList`, `PlaceExportContext` and their keys on `@graview/primitives`; `saveShownList`, `switchExport`, `ShownListSaid` and `ListWords` on `@graview/core/csv`, where a list hands in how a record is said (`labelOf`, `readableFields`, `withComputed`) so the module fetched with the press imports none of them. What Graview Cloud does: takes this build; a host that saves files (or a guest frame that may not download) passes `onExport` to `mount`, and its views route passes `set-lens-export` to the declaration as it does `set-lens-hidden`.
- Updated dependencies [821be82]
- Updated dependencies [1a65f86]
  - @graview/core@0.1.52
  - @graview/layout@0.1.52
  - @graview/render@0.1.52
  - @graview/tools@0.1.52

## 0.1.51

### Patch Changes

- 920641e: A field typed together is edited live: the fourth phase of collaborative text, the editor. Under a host that carries typing — an embed handed a remote store, whose `remote.typing` the frame hands the provider as `typing` — prose the declaration types together (a Markdown field, a long text, a field marked so) opens with no draft and no Save: each keystroke is the field's at once, sent through `remote.typing(node, field)` as a splice read from the text area before and after it, the end it keeps never left of the caret, so a letter typed into a run of the same letter lands where it was typed. A run ends on a blur, Enter, an arrow or a click in the text, and by itself after 400 ms or a word. "Done" closes it, and so does Escape, which puts nothing back; Ctrl or ⌘ Z takes back this person's own last run of typing into the field and nobody else's, though they typed after it, and Ctrl or ⌘ Shift Z puts it back. Somebody else's typing lands in the text area as it arrives, the person's selection carried over it, a caret staying before text inserted where it stands; while an input method composes a word nothing is sent and what others type waits, and the two meet when the word is chosen. Markdown keeps its Preview, read from the live text, and the scene's record and the routed page are one binding. Where the host carries no typing, or the field is written whole, the draft and its Save are as they were. A presence may say where somebody's caret stands in such a field (`caret: { node, field, anchor, head, rev }`, offsets against their log at `rev`); the editor says the person's while it holds the keyboard, at most every 120 ms, and draws everybody else's as a thin line in their hue with their name on it, laid on a copy of the text that wraps as the text area does, carried over the typing the page's log took since they said it. A server keeps a caret only when it is a record, a field and three counts, and tells it to no seat whose sight keeps that record or that field from it (`presenceSeenBy(who, sees, seesField)`). `@graview/ship`'s handler loads `@graview/core/typing` itself, so `graview serve` and `graview preview` answer `type-text` as the main entry does. The editor is fetched when such a field is opened — with `@graview/core/typing`, which says whether the field is typed together — and keeps its own diff and carry rather than take `@graview/core`'s, so a page carries 0.4 KB more up front (the provider's `typing`, `TypingContext`, the presence's caret), under raises of the hosted page's budgets, the pages face alone's and a visitor's form alone's (`scripts/budget-raises/a-field-typed-together-is-edited-live-*.json`), and the scene face's limit before it draws moves to 994 KB. Primitives' tests hold that a keystroke is sent as a splice and nothing is saved, that a composed word is held and lands with what others typed meanwhile, that a remote splice keeps the caret on its word, that Escape does not put anything back, that ⌘Z takes back only the person's run, that others' carets are drawn and carried, and that prose written whole keeps its Save; ship's, that a caret is told only to a seat that sees its field. `pnpm verify typed-together` types into one long brief from two seats at once with real keystrokes, in three engines: both pages and the store converge, each draws the other's caret where they stand, and a caret stays on its word.
  
  Compatibility: ops and primitives — unchanged. The wire — additive within protocol 1: a presence may carry `caret`, which a server of this build keeps only when well formed and withholds from a seat that may not see its record or field, and which a server before it passes on as any other field a client said; `WIRE_PROTOCOL` does not move. Snapshot and log formats, the declaration and check finding codes, derived tool names and input schemas — unchanged. The JavaScript API — additive: `PresenceCaret` and `Presence.caret` on `@graview/core`; the provider's `typing`, `TypingContext`, `FieldTyping` and `LiveTyping` on `@graview/react`, and `PresenceState.sayCaret`; `EmbedRemote.typing`, called without its remote; `presenceSeenBy`'s optional `seesField`. What Graview Cloud does: takes this build; a host that mounts the embed over its own remote passes that remote's `typing` (an `openRemote` store's own is passed already) and a field typed together is edited live; a host that tells who is here itself and judges sight passes `seesField` to `presenceSeenBy`.
- Updated dependencies [920641e]
- Updated dependencies [8fbe98f]
- Updated dependencies [0956b46]
- Updated dependencies [195aa49]
  - @graview/core@0.1.51
  - @graview/layout@0.1.51
  - @graview/render@0.1.51
  - @graview/tools@0.1.51

## 0.1.50

### Patch Changes

- d871ec9: A seat's served state may end before the store's head, and nothing promises it does not. `docs/stability.md` gains "Served state and the head": a policy may serve a seat through an earlier seq as narrowing, the same kind of change as FR-55's narrowing by record, so `GET /graview/since?seq=N` answers the ops after N that the asking seat is served and a socket's `welcome.seq` is the last seq the seat is served — the head in this build. `Store.servedSeq` says where what a store serves ends, read-only: a store's own is its head, `pastOf(store, seq)`'s is `seq`, and a seat's view says the seq that seat is served through. The doc comments of `seenBy`, `Store.seenBy`, a provider's `store`, `useGraph`, `useLiveStore`, an agent's reads and a seat's model prompt now say "the app as this seat is served it", and the seat view's cache is keyed by everything serving reads, one line from taking where a seat is served through. A compaction never passes a seq somebody is served at: `CompactOptions.pins` (`store.checkpoint`, ship's `opened.compact`) are such seqs, and the horizon stops at the lowest, so the reader's past still folds from the log. A write is judged at the head whatever its seat is served, and a test now holds a stale-write check from a seat served behind the head to the head's revisions. An op's `publishedThrough`, a document's `publishing` and the wire's `servedThrough` are named as reserved, with no behavior, for the publishing lifecycle to come.
  
  Compatibility: additive — `Store.servedSeq` and `CompactOptions.pins` are new and optional; the wire's `/graview/since` and the socket's seqs are reworded, not changed: every seat is still served through the head. Ops, stored formats, the document format, `WIRE_PROTOCOL` and derived tools are unchanged.
- 14a74ed: Edits can reach readers when they are published rather than as they are made (Roadmap f-publishing-lifecycle). A declaration says `publishing: { mode: "live" | "on-publish", working: [roles], publishers?: [roles] }` — the document's key, `defineApp`'s, and `StoreOptions.publishing` on a store, which `openStore`, `openRemote`, the embed and the CLIs hand on. `"live"`, or nothing, is every app as it was. Under `"on-publish"` a seat whose roles are `working` (and an agent acting for one) is served the head and edits it in real time; every other seat — a visitor, an embed, a static page from `@graview/pages/static`, another app's linked read, a describe for a reader — is served the app as it stood at the last publish (`pastOf(store, publishedSeq)`, as its sight reaches it), or as it began before the first. Writes always land on the head: a visitor's form answer is in the working state and reaches readers with the next publish. A publish is the built-in act `publish` (`{ through? }`), offered to `publishers` (absent, `working`) and to an agent acting for one: one op by the person who published, touching no record, whose `publishedThrough` says the seq readers are served through, and the last one standing is `Store.publishedSeq` — so undoing a publish takes readers back to the one before. A reader's view follows the published seq and tells its subscribers only when it moves; `pastOf` refuses a reader a moment past it. `seenBy(principal, { as: "published" })`, the provider's `as` and `?as=published` in the page's address show a collaborator what readers see. `unpublished(store)` (`@graview/core/history`) says the gestures waiting, in words, for a badge and a diff. A checkpoint pins the published seq. On the wire a reader's `welcome`, `/graview/state` and `/graview/since` carry `servedThrough` (a cursor, opaque as every position on the wire), its socket is sent the ops between two publishes when the second lands, and the whole state when one is taken back. `graview check` judges a role `publishing` names that the policy does not (`publishing-unknown-role`), nobody working (`publishing-nobody-working`), a publisher not served the head (`publishing-publisher-not-working`) and an app act named `publish` (`publishing-act-taken`); `graview describe` says the mode; the graview-ship skill says how.
  
  Two fixes in the same place. A socket whose `hello` names a seq behind the compaction horizon was sent the ops from the horizon on as though those before had been sent; it is now welcomed with the whole `state`, and `/graview/since` answers such a seq with `reset: true` (and the ops after the horizon, so an older client still sees the gap); `openRemote` takes the state on either. And a seat's view was kept by the person an agent acts for, so a second agent for the same person was handed the first agent's view — its `seenFor`, `wouldChange` and `preview` judged as the first; the view is now kept per agent.
  
  Compatibility: additive — `publishing` (document and declaration), the op field `publishedThrough`, `Store.publishedSeq`, `seenBy`'s options, the wire's `servedThrough` and `reset`, an unasked `welcome` with `state`, `PUBLISH`, `onPublish`, `servesReaders`, the entry `@graview/core/publishing` (`publishMutation`, `publishRefusal`, `publishedSeqOf`), `unpublished` and four check finding codes are new, and a live app is served as before. A build that predates publishing refuses a document carrying `publishing` by its path, so an app that publishes is never opened by a build that would serve its readers the head, and folds an op carrying `publishedThrough` as a marker that touches nothing. Ops, primitives, stored formats, the document format version, `WIRE_PROTOCOL` and the derived tools of a live app are unchanged; an `on-publish` app's publishers gain the `publish` tool. A live app's hosted page carries 2.0 KB more up front (1.8 KB handed a compiled app), the pages face and a visitor's form about as much — the declaration's `publishing`, who is a reader, the store's hooks for `publish`, the provider's fetch for an app that publishes, and the two fixes above. How a reader is served is its own entry, `@graview/core/publishing`: a server, `@graview/pages/static`, `@graview/core/linked`, the command line and the agent tools import it, and a page fetches it with `@graview/core/past` before it draws an app that publishes; until it is loaded a reader of such an app is refused, never served the head, and the store offers no `publish`. Graview Cloud's worker imports 18.9 KB more (2_017_361 bytes against 1_997_994); its byte budget is 2_250_000.
- 5edb2e7: The Suggested tray offers Not now beside Accept and Decline. It hides a suggestion from the person who pressed it until tomorrow, and keeps that as a `Dismissal` in the host's store of the person's own state (`dismissals`: `{ list, dismiss, onChange? }`, a `DismissalStore`, on `GraviewProvider`, `mount` and `PagesApp`). Without one, the tray keeps it in this browser: localStorage where the page may use it, else the page's memory. The log says nothing of it, so the suggestion still waits for everyone else and the app's own actor is held to nothing; Decline still answers for everyone. What the button does is said to a screen reader, and when a row settles the keyboard moves to the next row, or to Activity, never to `<body>`. Given what the app's own actor did while the person was away (`whileAway`: `{ tidied, waiting? }`, which `whileAway()` from `@graview/tools/tidy` returns), the tray says "One suggestion waiting · tidied 12 things while you were away", and it still draws when nothing waits but something was done. A seat gets the same answer as a tool: `withNotNow(runtime, dismissals)` from `@graview/tools` lists `dismiss_suggestion` (with `until`, an ISO time, if the person names one) and leaves what the person dismissed out of `list_suggestions`. The chat and the agent seat wrap their runtimes with it. It wraps the runtime instead of living in it, so the names Graview Cloud's worker imports stay at 1_999_652 bytes of their 2 MB. Activity folds everything one run of the app's own actor applied (`Lineage.run`) into one row, wherever a person's change fell between its batches, and says a run made overnight that ended today as "Tidied 12 things overnight". Where an actor gave no run, consecutive batches fold as before. A hosted page carries 0.1 KB more up front for it (105 bytes, 51 gzipped), and the scene face 480 more before it draws.
  
  Compatibility: additive. `dismissals` and `whileAway` are optional props, a host that passes neither gets the tray in this browser, and `dismiss_suggestion` is listed only by a runtime wrapped with `withNotNow`. The digest row a run makes is new: Activity rows for an actor that gives no `run` fold as before, and `ActivityRow`'s digest gains an optional `run`. Ops, stored formats, the wire, the document format and the tool schemas a bare `createToolRuntime` lists are unchanged.
- Updated dependencies [1f7fd19]
- Updated dependencies [d871ec9]
- Updated dependencies [a2ae894]
- Updated dependencies [14a74ed]
- Updated dependencies [5edb2e7]
- Updated dependencies [cd50cab]
- Updated dependencies [46dc821]
  - @graview/core@0.1.50
  - @graview/tools@0.1.50
  - @graview/layout@0.1.50
  - @graview/render@0.1.50

## 0.1.49

### Patch Changes

- Updated dependencies [1c1bfcd]
- Updated dependencies [81a6028]
- Updated dependencies [8993971]
- Updated dependencies [ec8c429]
- Updated dependencies [9dab8bb]
- Updated dependencies [4ca00a7]
- Updated dependencies [1f80e4a]
- Updated dependencies [1c1bfcd]
  - @graview/tools@0.1.49
  - @graview/core@0.1.49
  - @graview/layout@0.1.49
  - @graview/render@0.1.49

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
  - @graview/tools@0.1.48
  - @graview/layout@0.1.48
  - @graview/render@0.1.48

## 0.1.47

### Patch Changes

- fbb080a: A place is said drawn once its lens has drawn, so `graview shots`, `graview preview`'s pages and a host waiting on `data-graview-drawn` or `onDrawn` picture the lens rather than its page's head over nothing. Threat Watch's What to do place — a blocks lens declared in the document — was photographed as its title, "8 remediations." and "All remediations as a list", with the rest of the page blank: the lens's module had arrived, so nothing was said to be on its way, but React reveals a part that suspended in a commit it holds back up to 300 ms after the page around it first drew, and the page had been still long enough to be said settled (about 310 ms after load, the rows drawn at about 380). Now each part that suspends on a watched place — a lazy module's part, and a component behind `lazyPart` — is waited for until it has drawn there, or said it did not arrive; a place left before such a part drew does not hold up the next one. The place is said drawn about 240 ms after its lens draws, and a move between places still settles in about 300 ms. A hosted page carries 0.9 KB more up front for it (0.3 KB gzipped; the compiled page too), and both budgets are raised by that.
  
  Compatibility: ops, stored formats, the wire, the declaration, check findings and derived tools are unchanged. New on `@graview/react` and `@graview/react/provider`: `PartsWatch`, `PartsWatchContext`, `createPartsWatch`, `partsWatchMoved`, `partsWaiting` and `lazyPart` (`React.lazy` whose part is waited for until it has drawn). `data-graview-drawn` and `onDrawn` keep their meaning and come later only where a part was still to be drawn. What Graview Cloud does: nothing — describe_place's pictures of a declared lens's place show the lens without a wait of its own.
- f85abad: A worker view of one record is a card on the Scene, as a view of many already was, and a host with no Pages expands the card in place. The record in focus kept to its box and scrolled inside it (FR-141) — a page inside a picture, with the record's own fields under the view at the foot of a scroller. `registerWorkerView` now marks a view of one record previewed too, and the Scene draws it as the same card (`ScenePreview`): the record's label, as much of the view and the fields under it as the box holds — it measures all it holds, not only what the view drew — faded at the foot where there is more, and Open, which goes to the record's page on Pages (`/tasks/t1`, under the page's base where it has one). FR-141's rule changes with it: the record in focus is still held to its box and scrolls inside it when the framework's record, a declared page or a view the host draws in React stands there, but no longer a worker view's card, which the stylesheet's rule passes over (`[data-graview-record-focus] > :not(.graview-kind-tag):not([data-graview-preview])`); a panel inside the card is still drawn whole. Where there are no pages to open — a Shell drawn without the embed's page door — the card offered nothing; now it offers Expand, which grows it in place from its top to the height of all it holds, with nothing in it scrolling, laid over the cards below it until Collapse or Escape takes it back.
  
  `react`'s tests find Expand grow the card past its box and its `scene.maxHeight`, unfaded and with nothing scrolling, Collapse and Escape take it back, no control where the card holds it all, and a view of one record drawn through `ResolvedView` as a card named for the record with Open to its page; `guest`'s find a view of one record marked previewed (it was asserted unmarked under FR-141, and that test now says the opposite on purpose); `primitives`' find the record's scroll passing over the card and a panel inside it still drawn whole. `verify-address`, at 1440 and 390, opens a view of one task eighty notes long on the Scene and finds a card no taller than its box and inside the window, faded, with nothing scrolling and Open landing on the task's page (aTallRecordViewOnTheSceneIsACardWhoseOpenLandsOnTheRecordsPage), and in the whole-page Shell finds Expand growing it from its top to all it holds and Collapse taking it back (withNoPageDoorExpandGrowsTheRecordsCardInPlace). `graview-worker-view` says so. The scene face carries 1.3 KB more before it draws (1_376 bytes), under the before-it-draws limit raised to 974 KB.
  
  Compatibility: on the Scene a worker view of one record is drawn as a card held to its box with Open to the record's page, where it was a box that scrolled, and a Scene card where there are no pages offers Expand. The API is unchanged. The wire, the stored formats, the declaration and the derived tools are unchanged.
- ed05ba4: A worker view is as tall as it draws on every face, and on the Scene a tall one is a card with Open rather than a column three screens tall. The host measures the drawn root (`[data-graview-view-root]`, now a block of its own so its height holds its children's margins) with a `ResizeObserver` and keeps that as the view's content height — on the region as `data-graview-content-height`, on the handle as `contentHeight`, and told to the face through `mountWorkerView`'s `onContentHeight`; a view never says its own height. On Pages a titled view's place, the home and a record's page already flowed with the page at that height (0.1.46), and still do. On the Scene a view of a kind's members was drawn as the whole of itself in its place's box — sixty rows spilling up under the bar and down past every card around it, with nothing behind them. `registerWorkerView` now marks such a view previewed (`markPreviews`, read by `previewOf`), and the Scene draws it as a card like its other pictures: its title, as much of the view as the box holds — at most its measured content height — the foot fading into the card's ground where there is more, and Open, which goes to its place on Pages (`PageDoorContext`, which the embed provides with the address of the page). Nothing in the card scrolls. Two manifest hints say otherwise: `flows: false`, for a fixed canvas such as a map or a chart, keeps its place's frame on Pages; `scene: { maxHeight }` holds its Scene card lower, 80 to 4000 pixels. `checkManifest` judges both in sentences and refuses either where it means nothing (a frame for a view that is no place, a Scene card for a view of one record). `graview-worker-view` says how a view is sized on each surface and the two hints. `guest`'s tests find the hints taken and refused, a view of the members marked previewed with its `maxHeight`, and a view that says `flows: false` drawn in its place's frame; `react`'s find a card held to its box at the height its host measured, faded and with Open where there is more, Open going to the place without choosing the card, no Open where there are no pages, and no fade where the card holds it all. `verify-address` opens a view eighty entries long on the Scene at 1440 and 390 and finds it a card no taller than its box and inside the window, at its measured height, faded, with nothing in it scrolling, and Open landing on its place, flowing whole (aTallViewOnTheSceneIsDrawnBoundedWithOpenAndOpenLandsOnItsPlace), and a view that says `flows: false` and `scene.maxHeight` held to both (aViewThatSaysFlowsFalseKeepsItsFrameAndItsScenePreviewKeepsToItsMaxHeight). A hosted page carries 0.5 KB more up front (469 bytes, 75 gzipped; 127 on the page handed a compiled app), the scene face 3_020 bytes more before it draws, the guest host registering a worker view 1_411 (352) and drawing one on the open kit 1_570 (420), under raises of those budgets by that (`scripts/budget-raises/a-view-is-as-tall-as-it-draws-*.json`).
  
  Compatibility: additive in the API — the manifest's `flows` and `scene`, `WorkerView.contentHeight`, `MountWorkerViewOptions.onContentHeight`, and `@graview/react`'s `markPreviews`, `previewOf`, `PREVIEWS`, `ViewContentHeight` and `PageDoorContext`; a manifest without the hints is judged and drawn as before on Pages. On the Scene a worker view of a kind's members is now drawn as a card held to its box with Open. The wire, the stored formats and the derived tools are unchanged.
- f85abad: A worker view's link in an embed carries the host's own address, or none, and a focus ring at the edge of a view's region is drawn whole. In an embed whose host keeps its own addresses — memory routing, a chat's widget, an article — an `<a data-record>` carried the routed face's base and path as its `href` (`/tasks/t1`), so a Cmd-click opened a page of the host's site that may not exist. The embed now takes `hrefOf(path)`, the host's address for a page of the app, and a view's links, the bar's places and the Scene's Open carry what it returns; under memory routing with none given they carry no `href`, and a view's link is a link by its role and a tab stop, as on the scene, followed in the app on a click, a tap and Enter. Under address routing they carry the face's own address unless the host says otherwise. `PagesApp` takes the same `hrefOf`, or `false` for no address; `PageDoor.href` may answer none, and the Scene's Open is then a link by its role. And a worker view's region clips what the view draws to its box, which cut the ring of a control flush with its edge in half: while something in it has the keyboard the region lets the ring's reach — its 2px and its 2px offset — paint past its edge (`overflow-clip-margin`, in Chromium and Firefox) and nothing else, still contained, isolated and clipped; in WebKit, which has no `overflow-clip-margin`, a control found within that reach of the edge as it takes the keyboard draws its ring inside its own edge. A Scene card's body clips only its top and foot, and lets the ring past them while the keyboard is in it.
  
  `embed`'s tests find a view's link given no address under memory routing, the host's under `hrefOf`, and the face's own under address routing; `guest`'s find the region letting the ring past while the keyboard is in it and, in an engine without `overflow-clip-margin`, a control at the edge marked to draw its ring inside. In the taps transport, in Chromium, WebKit and Firefox, Threat Watch is mounted with the host's addresses (`/?at=<path>`): its `<a data-record>` carries the host's address, a Cmd- or Ctrl-click opens the host's page there on the threat's page, and a plain click opens it in the app; mounted with none, the link carries no `href`, is a link by its role and a tab stop, and Enter opens the threat's page; and a link flush with the region's left edge, given the keyboard, shows all four sides of its ring. `graview-embed` and `graview-view-links` say so. A hosted page carries 44 bytes more up front (0.0 KB more up front, 47 gzipped; 44 / 60 on the page handed a compiled app), and the guest host drawing a worker view on the open kit 647 bytes more (235 gzipped), under raises of those budgets (`scripts/budget-raises/a-views-link-carries-the-hosts-address-*.json`, `a-views-ring-is-whole-at-its-regions-edge-open-kit.json`).
  
  Compatibility: additive for a host — the embed's and `PagesApp`'s `hrefOf` are optional; under memory routing an embed's view links and the Scene's Open carry no `href` unless the host gives `hrefOf`, where they carried the face's own path; under address routing nothing changes. `PageDoor.href` may return `undefined`. The wire, the stored formats, the declaration and the derived tools are unchanged.
- 6f9bf30: A worker view's links are real links. An `<a data-record>` or `<a data-place>` was followed on a press but was no link to the browser: no address on hover, nothing in a new tab on Cmd- or Ctrl-click, nothing to copy — the host gave it a `role="link"` and a `tabindex` in place of an `href`. Now on the routed pages the host gives each the address the face goes to as its `href`, with the face's base, filter and section (`/a/<app>/threats/threat%3A7`, `/places/by-day?filter=day%3Afri`), opened in this tab: a plain click, a tap and Enter are followed in the app as before, and a click with Cmd, Ctrl, Shift or Alt, or a middle click, is the browser's — a new tab, a new window — and never also taken by the face around the view. With an address, the link needs no role or tab stop of the host's, and they are taken back; on the scene, which has no addresses, a link keeps them. The view still never writes an app's address itself: an `href` it gives is a link out, judged as before, and an `<a>` with one is left as the open kit drew it. A link out alone says it opens a new tab. `GoTo` (`@graview/react/provider`) takes an optional `href(to, also)`, the address going there arrives at, and the routed face's gives it (`/a/<app>` joined on, as a listed record's link does); a host that mounts a worker view itself gives `hrefOf` on `mountWorkerView`, or none.
  
  `guest`'s tests give a record link and a place link their addresses with no role, tab stop or target, follow a plain click and leave Cmd, Ctrl, Shift and middle clicks unprevented, unfollowed and unheard by the face, give no address to a link that goes nowhere or on a face with none, and put the open kit's target back when a link stops naming a record. `pages`' tests read the routed face's `href` for a record, a list narrowed and to a section, and a lens under `basename="/a/hall"`, the address the face then arrives at, and none for what it does not have. In the taps transport, in Chromium, WebKit and Firefox, Threat Watch's `<a data-record>` carries `/threats/threat%3Aphishing`, a Cmd- or Ctrl-click opens a new tab there and leaves the app on its home, and a plain click opens the threat's page at that address. `graview-view-links` says so. The guest host drawing a worker view on the open kit carries 4.1 KB more for the three changes together (4_094 bytes, 1_381 gzipped), and the guest host before a worker is drawn 207 bytes more (36 gzipped), under raises of those budgets (`scripts/budget-raises/a-views-keyboard-and-real-links-open-kit.json`, `…-guest-host.json`); nothing a hosted page loads up front grew.
  
  Compatibility: additive for a host — `GoTo.href` and `mountWorkerView`'s `hrefOf` are optional, and a host that gives neither draws links as before; on the routed pages a view's `<a data-record>` and `<a data-place>` now carry an `href` and no `role` or `tabindex`. The wire, the stored formats, the declaration and the derived tools are unchanged.
- Updated dependencies [6d84721]
  - @graview/core@0.1.47
  - @graview/layout@0.1.47
  - @graview/render@0.1.47
  - @graview/tools@0.1.47

## 0.1.46

### Patch Changes

- Updated dependencies [15f234f]
- Updated dependencies [99d25eb]
  - @graview/core@0.1.46
  - @graview/layout@0.1.46
  - @graview/render@0.1.46
  - @graview/tools@0.1.46

## 0.1.45

### Patch Changes

- 0ffa768: A worker view may be drawn edge to edge on a phone. Threat Watch, on Graview Cloud, put a hero at the head of its home and of each record page, and at 390 pixels the page's column stood 20px of gutter either side of it: 40 pixels of 390 the view could not reach, and its `margin: 0 -14px` was clipped at its box's edge, cutting the hero's rounded corners rather than widening it. A manifest now says `bleed: true` (`WorkerViewManifest.bleed`, which `checkManifest` takes as true or left out), and where the pages face draws that view — the home's body, a record's page — on a face 680 pixels wide or less, its box takes the gutter back, less the device's safe areas (`env(safe-area-inset-left)` and `-right`), so it is the phone's width; at a desk it is the column's width, as every view is. Nothing else moves: a view without it is drawn inside the gutter as before, and what any view draws past its box is still clipped there. `registerWorkerView` marks the view (`markBleeds`, `bleeds` and `BLEEDS` beside `markReplacesPage` on `@graview/react` and `/provider`), the pages draw it in `Bleed`, the column's sides are `var(--graview-page-gutter, 20px)` so the gutter and what a view takes back are one number, and the column says `data-graview-page-main`. `graview-view-drawing` says where a view's box is and what `bleed` changes, and `graview-worker-view` names the key. `guest`'s tests find a view that bleeds drawn in a box that takes the gutter back on a phone and any other view as it was, and the key refused as anything but true; `verify-address` mounts the tasks as Cloud does with a home view and a record view that bleed, and at 390 each spans the viewport less its safe areas with nothing scrolling sideways, at 1440 the column's width (aViewThatBleedsSpansAPhoneLessItsSafeAreasAndTheColumnAtADesk). The pages face carries 722 bytes more (191 gzipped), a hosted page 0.2 KB more up front (186 bytes, 49 and 37 gzipped, handed a compiled app or not), the guest host registering a worker view 288 (70) and drawing one on the open kit 122 (22), under raises of those budgets by that (`scripts/budget-raises/a-view-that-bleeds-*.json`).
  
  Compatibility: additive in the manifest — `bleed`, optional; a manifest without it draws as it did, and a build that predates it passes it over and draws the view inside the gutter. Additive in the API: `markBleeds`, `bleeds`, `BLEEDS`, `Bleed`'s attribute `data-graview-bleed` and the column's `data-graview-page-main`. The declaration, the wire, the stored formats and the derived tools are unchanged.
- Updated dependencies [7069188]
- Updated dependencies [7814c9f]
  - @graview/core@0.1.45
  - @graview/layout@0.1.45
  - @graview/render@0.1.45
  - @graview/tools@0.1.45

## 0.1.44

### Patch Changes

- Updated dependencies [68b7837]
- Updated dependencies [f750ed3]
- Updated dependencies [10ea092]
- Updated dependencies [2f524d0]
  - @graview/core@0.1.44
  - @graview/layout@0.1.44
  - @graview/render@0.1.44
  - @graview/tools@0.1.44

## 0.1.43

### Patch Changes

- 3c6b0fa: An op carries its value once less: op format 2 keeps no inverse. Roadmap f-ops-without-inverse-on-the-wire: an op wrote what it changed in the call's arguments, in its primitives' `before` and `after`, and again in an `inverse` that was nothing but those primitives turned round — so a 19 KB picture changed in a text field was a 95 KB op, and most of why a heavy hosted app's log ran to 4.9 MB. The inverse is now worked out from the primitives where it is read, `inverseOf(op)`, remembered per op, and read by undo, a selective undo, a rebase's rollback, playback, verifying a fold and the seat's view of a withheld op alike; every primitive's inverse is another primitive, so nothing it needs was missing. `FORMATS.op` is 2. On the Beatles app with a 19 KB cover on each of its 18 releases, each cover changed once and 200 plain edits (`node scripts/op-bytes.mjs`), a cover's change is 57.4 KB where it was 95.5 KB, an added cover 38.4 KB where it was 57.5 KB, an undo of a change 38.4 KB where it was 76.5 KB, and the whole log 1.96 MB where it was 3.17 MB (38% less); with 479 covers, 72.6 MB comes to 45.5 MB. What is left twice is the value in the call and in the patch, which a rebase plays again and a sync sends on, and the value it replaced, which undo puts back.
  
  A format-1 log opens on this build as it did, and nothing on disk is rewritten to open it: a store drops an inverse that is its primitives' own from every op it opens on, receives or rebases onto (`bareOp`, the `upgradeOp` step from 1), keeps one that is not (a host could once hand `append` its own), and its file adapter's compaction writes what it keeps in format 2. An export is stamped `op: 2` and its ops carry no inverse; a bundle from before imports and undoes the same. The live wire carries format 2 as an addition to protocol 1: `openRemote` says it reads it — `opFormat` in its hello, `?opFormat=2` on `/graview/state` and `/graview/since`, `opFormat` in the body it posts — and is sent ops bare; a client that says nothing, as every one before 0.1.43, is sent each op with its inverse written out (`opsFor`), so an open tab on the last build goes on undoing and playing back against this server. A host that routes its own requests passes `WireAsked.opFormat` (`opFormatOf(url)` reads the query). `core`'s tests fold, undo one batch at a time, take back an early batch with what depends on it and redo it, play back at every seq, verify a fold and find where it parts, rebase and receive with the same log in both formats and get the same graph each time, and open 0.1.0's format-1 fixture and go on; `ship`'s open a 0.1.42 store on disk, undo, append and reopen it, and serve both readers on every route and the socket. A hosted page carries 0.5 KB more up front (515 bytes, about 450 gzipped; the compiled page the same), the derived inverse, the format-1 inverse dropped and the format said on the wire, under a raise of each budget by that (`scripts/budget-raises/ops-carry-their-value-once-*.json`), and the scene face's before-draw line is 962 KB.
  
  Compatibility: breaking for ops and stored formats, before 1.0 — `Operation.inverse` is optional and this build writes none (read it with `inverseOf`), and `AppendOp.inverse` is gone; op format 2, so a build before 0.1.43 opening a store this one has opened, or importing a bundle it exported, refuses it with `NewerFormatError` ("Upgrade the framework to read it") rather than undo an op it finds no inverse on, and a host rolling a store back writes its log out with `withInverse` under `op: 1`. Additive on the wire: `hello.opFormat`, `?opFormat=` and a post's `opFormat` are fields a server before 0.1.43 ignores, sending format 1, which this build reads; a client that says none is sent format 1 as before. `WIRE_PROTOCOL` and the subprotocol do not move, and the declaration and derived tools are unchanged.
- Updated dependencies [3c6b0fa]
  - @graview/core@0.1.43
  - @graview/layout@0.1.43
  - @graview/render@0.1.43
  - @graview/tools@0.1.43

## 0.1.42

### Patch Changes

- 93fccf0: Playback reads the changes a compaction archived (FR-196). Roadmap f-playback-reads-archive, from Graview Cloud: its rooms compact behind the undo horizon, the ops before it archived to R2, and an open carries the checkpoint and a short tail; after a compaction `pastOf` refuses any seq behind the horizon and `HistoryHost` had no way to hand the archive back, so the timeline stopped where the kept tail starts. Now `HistoryHost.archived(from, to)` answers the ops of a range behind the horizon, oldest first and each with its `seq`, and the epochs among them (`ArchivedOps`: `{ ops, epochs? }`, which a `LogArchive` from `store.compact` already is; or the ops alone). It is asked only when the timeline is moved to a moment behind the horizon, in chunks aligned to 256 seqs, newest first until an epoch — a checkpoint an earlier compaction made, a seed's — or seq 0 is reached, and each chunk once while it is the same function; scrubbing through what came back asks nothing more. `pastAt` folds the moment read-only from the nearest epoch (or an empty seq 0, or a point it kept on the way), under the declaration the host says it was made under, and `askArchived` on `@graview/core/past` says whether it can be drawn yet. With `archived` the timeline's scrubber reaches back to the start, a step per seq behind the horizon, captioned with the change that ended each; without it the scrubber begins at the horizon and says "The changes before the timeline's start were archived." While a moment is read the face holds the picture it had, and the playback's `archive` says which moment it is reading; a refusal, a failure or a gap in the answer is said on the timeline ("Could not read the older changes from the archive: …") and the present is untouched. Undo still stops at the horizon: no "Restore to here" is offered behind it. `core`'s test compacts a store twice, hands the host the archives and scrubs to seq 1, every moment behind the horizon drawn as the uncompacted store's; the playback harness does the same in a browser, and `capabilities().shipped` gains FR-196. A hosted page carries 0.1 KB more up front (64 bytes, 40 gzipped; the compiled page the same), the moment held in the provider's playback, under a raise of each budget by that (`scripts/budget-raises/playback-reads-the-archive-*.json`).
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` gains FR-196. Additive on the mount options' and the provider's `history` (`HistoryHost.archived`, and the `ArchivedOps` type on `@graview/core/history`), on `@graview/core/past` (`askArchived`, and `pastAt` reading behind the horizon when the host keeps the archive), and on `Playback` (`archive`, `null` unless a moment behind the horizon is being read or was refused), which a host that builds a `Playback` of its own now sets.
- Updated dependencies [a5bbda0]
- Updated dependencies [caf67fd]
- Updated dependencies [f6b5bb7]
- Updated dependencies [93fccf0]
  - @graview/core@0.1.42
  - @graview/layout@0.1.42
  - @graview/render@0.1.42
  - @graview/tools@0.1.42

## 0.1.41

### Patch Changes

- @graview/core@0.1.41
  - @graview/layout@0.1.41
  - @graview/render@0.1.41
  - @graview/tools@0.1.41

## 0.1.40

### Patch Changes

- b98303b: A face names what its first draw opens, and a hosted page on a phone draws Pages with no chunk asked for after the face's own (FR-194). Graview Cloud names in its page's head every chunk its shell's startup doors open, but a face opens doors of its own as it draws — on the pages the home's lenses, a list's arranging, the bar's Activity and a form's date box; on the scene the relations' ribbons, the city's ground, the districts' states and the way back — each found only once the face had run, a round trip after it on a phone. And what is fetched before it is wanted went out while the place was still drawing: the acts' pane, readied by the keyboard the page put on a title and drawn on every routed page for a selection it draws nothing for there, a date's editor, the other face at a desk. `pnpm verify first-load` counted 41 to 45 scripts asked for after the face on the preview's home and list before the place said `data-graview-drawn`.
  
  They stay doors — a page that never draws a lens never runs one — and `@graview/embed/first-draw`, a new entry for a host's build, names them: `firstDrawChunks(metafile, face)` reads esbuild's metafile and returns the chunks a face's first draw asks for, each door's chunk and every chunk it imports outright, and `FIRST_DRAW_DOORS` is the list it reads, each door `{ package, module }`. `graview preview`'s page asks for them from its head once the face's own chunks have arrived (named beside the face, they took a phone's bandwidth from it and the face drew 0.65 s later). What is fetched early now waits until the place has first drawn and settled (`afterFirstDraw`, `firstDrawn`, `placeWatched` and `placeDrawn` on `@graview/react` and its `/provider`, said by the embed's drawn signal; at once where nothing watches a place), the keyboard put on the page as it draws readies no menu, and the routed face no longer draws the acts' pane for a selection.
  
  Measured by `pnpm verify first-load`, three cold runs on a phone (four times slower CPU, slow 4G), before and after: the roadmap draws and settles in 4.50 s, from 4.96 s, and is interactive in 4.85 s, from 5.30 s; the tasks settle in 4.63 s, from 5.12 s; the first useful paint is unchanged (3.55 s and 3.49 s). Before the home has drawn the roadmap asks for 75 requests and 478 KB, from 78 and 495 KB, and nothing after the face, on both profiles and both apps (`…DrawsPagesWithNoChunkAskedForAfterTheFace`, a new claim of the harness, which also says the time to `data-graview-drawn`). A hosted page carries 0.3 KB more up front for it (307 bytes, 132 gzipped; the compiled page 307 and 143), under a raise of each budget by that, and the scene face 413 bytes more before it draws. `capabilities().shipped` gains FR-194.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` gains FR-194. New: the `@graview/embed/first-draw` entry (`firstDrawChunks`, `FIRST_DRAW_DOORS`, and the types `FirstDrawFace`, `FirstDrawDoor`, `FirstDrawMetafile`), and `afterFirstDraw`, `firstDrawn`, `placeWatched`, `placeDrawn` on `@graview/react` and `@graview/react/provider`. The acts' pane, a date's editor and the other face are fetched once an embed's place has first drawn rather than at the first idle moment. What Graview Cloud does: at build, `firstDrawChunks(metafile, face)` for the face the shell opens on (`"pages"` on a phone, `"graview"` at a desk), less the chunks the head already names, and asks for them once the face's own `modulepreload` links have loaded, as `graview preview`'s head does.
- bdb45b6: A focused record's words get ground of their own. In a product with many records, a position focused in the scene drew "QUESTIONS THAT WOULD SETT…" over the cards of the relation beside it, hung "questions that would settle it: 1 question" and "is a call about: Additive file o…" in open ground, clipped at the edge, ran lines under the cards and the headings, and from altitude stacked "+138" on "+10". Below a crowd the relation band was one grid in id order, so a relation began mid-row and its caption hung in a gutter no deeper than the gap between two cards. Now every band of more than one relation is laid out by relation, crowded or not, with a caption's gutter between its rows, and a relation takes as many slots of the row it starts as its caption's words need, its cards centered in them (`packBand`). A row's captions stand over its tallest card, so "who presents it" spans both speakers rather than the higher one. `bandCaptions` places the captions on the layout's own boxes, as the page does on what it measures (`captionRuns`, moved from `@graview/react` to `@graview/layout`), and a unit test holds that none stands on a card or another caption, at 1440, 1200 and 390. On the ground a tie says its words only for the focused record's own relations that no caption names, and into a stand-in it says how many the relation reaches, not the fourteen ties kept ("their songs: 4 songs" stood beside a door to 790); a line from the record to a door of its band is drawn once, not again by a tie from inside the card's edge; and a road along a gutter passes over a heading, not between the heading and its cards. From altitude a district says what it has no room for once (`districtBlocks` answers one `LaneRest`, with the `rows` it counts). `pnpm verify lines` holds it with two new claims, `aFocusedRecordsWordsStandOnGroundOfTheirOwn` (a gauntlet talk and speaker, a discography song, and an artist of eleven hundred chosen and holding the keyboard, on a desk and a phone) and `aDistrictSaysWhatItHasNoRoomForOnce`. Every face's budget and the studio embed's are raised by the 1.6 KB and 1.5 KB they measured, and a hosted page's scene face by 1.4 KB before it draws; nothing up front changed.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged.
- 68ebfd2: The scene's strip tells a watching harness when an act's own input refuses a press there, as the pages do (carried from W-228 and W-238). The strip and the quick ask show what an act would do before they apply it, so an act offered whole whose argument its input refuses was refused in the preview — said in the strip — and the apply that tells the watch never ran: the same offer was a finding on the pages and passed every harness on the scene. `previewAffordance` takes `{ pressed: { author } }` for the preview of a press about to be applied, and then tells the watch of an input refusal (`tellTheWatchOfAPressRefusedByItsInput`, on `@graview/core`); `useApplyAffordance`'s preview and the quick ask pass it. A preview of what an act would do before anything is pressed still tells nothing, and a form a person filled wrongly is still theirs, not the surface's (the watch reads the press's origin). `pnpm verify watch` holds it with a new claim, `aPressTheStripsPreviewRefusesIsCaught`, over the workspace's own store and strip press. A hosted page carries 0.1 KB more up front for it (the compiled page too), and their budgets are raised by that; the pages face, every face and the studio handed in by what they measured.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tool names and schemas are unchanged. New, additive: `previewAffordance`'s fourth argument `{ pressed }`, and `tellTheWatchOfAPressRefusedByItsInput` on `@graview/core`.
- Updated dependencies [b5c1332]
- Updated dependencies [b98303b]
- Updated dependencies [bdb45b6]
- Updated dependencies [686b2e4]
- Updated dependencies [4088496]
- Updated dependencies [2ff7c28]
- Updated dependencies [56b88e1]
- Updated dependencies [4aa429f]
- Updated dependencies [752da2b]
- Updated dependencies [68ebfd2]
  - @graview/core@0.1.40
  - @graview/layout@0.1.40
  - @graview/tools@0.1.40
  - @graview/render@0.1.40

## 0.1.39

### Patch Changes

- 3bfdf76: The page says when a place has drawn and settled (FR-188). A host picturing a place headless waited on a guess — its opening frame gone, the network quiet, then 600 ms — and a font, an image or a worker view that came later than that was pictured half drawn. Now once the place the reader is on has drawn and settled — its face here, every part drawn on it arrived or said it did not, the fonts and images loaded, each worker view drawn or stopped (what stands in its place drawn), and nothing moving for 200 ms — the embed's root wears `data-graview-drawn`, its value the place's path, and `mount`'s `onDrawn(place)` is told the place as `where()` says it (`EmbedWhere`: face, path, stop). A move to another page, another stop on the scene or another face takes the attribute off in the commit that moves, and the next place puts it back as it settles; a place that never stops moving is said drawn after ten seconds all the same. `DRAWN_ATTRIBUTE` names it on `@graview/embed`, and `graview shots` waits for it before each picture where it waited 0.7 s, or 1.8 s on the scene. A worker view's region says `data-worker-view-drawn` once it has drawn what it was last shown with no picture still being fetched for it; `partsArriving()` on `@graview/react` counts the parts drawn and still on their way, and `partArriving(load)` counts a loader of one's own. `onDrawn` was told the face once it was on the page (FR-57); that is `onFaceDrawn` on `<Embed>` now, and `handle.drawn()` still waits for it. A hosted page carries 2.3 KB more up front for it (the compiled page too), and their budgets are raised by that, and the pages face, the embed, every face and the open kit's host by what they measured. `capabilities().shipped` gains FR-188.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` lists FR-188. `mount`'s `onDrawn` is handed the place (`EmbedWhere`) where it was handed the face, and is called once the place settles rather than when the face is first committed; a React host that wanted the old call passes `onFaceDrawn` to `<Embed>`. What Graview Cloud does: in `pictures.ts`, wait for `#graview-app [data-graview-drawn]` (or its value, the address pictured) in place of the opening's absence, network idle and the 600 ms settle.
- Updated dependencies [77a235a]
- Updated dependencies [f3af490]
- Updated dependencies [1d365af]
- Updated dependencies [6bff55b]
- Updated dependencies [99ed9e7]
- Updated dependencies [c9c13d2]
- Updated dependencies [817aaba]
- Updated dependencies [3bfdf76]
- Updated dependencies [328235d]
  - @graview/core@0.1.39
  - @graview/layout@0.1.39
  - @graview/render@0.1.39
  - @graview/tools@0.1.39

## 0.1.38

### Patch Changes

- 31da4db: Rising to the city with a hub chosen holds sixty frames a second again. The chosen record's lines measured the page once for every record it linked to — a query of the whole stage and a box for each of Tech N9ne's thousand songs — though a relation reaching more than a handful in one district is one line into the district whatever the map draws, and on the discography that measuring was a 70 ms frame in the rise (verify-scale's `aTransitionHolds60`). `linksOfRecords` no longer asks whether the map draws a record whose relation goes to its district, and the layer reads the stage once, by id, for the records it does ask about. The rise's worst frame is 37 ms, down from 71.
  
  Compatibility: no surface changes.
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
  - @graview/tools@0.1.38
  - @graview/layout@0.1.38
  - @graview/render@0.1.38

## 0.1.37

### Patch Changes

- 7441814: A view that draws its members late still gets its lines. The scene measures its lines when a frame lands and again on a scroll, a resize, a new selection or a caption that moved; a view whose picture is fetched as it is first drawn puts its members down in a commit of its own, after the frame landed and at the same size, so none of those came. On a CPU four times slower the week's lens arrived a few milliseconds after the last measurement, and with the lists raised its nine entries stood with no line to the lists holding them until something else moved the page. Nothing was shed for load: the measurement was older than the drawing. Now `connectorStrands` takes an optional map it fills with the members it looked for inside a view and found no drawing of, and the lines watch those views and are measured again once one of them is drawn.
  
  Compatibility: ops, stored formats, the wire, the declaration and check finding codes, and tool names and input schemas are unchanged; `connectorStrands` gains an optional sixth argument. Nothing more is loaded up front; the scene face is 1 KB larger.
- 7d6f521: Datetimes are said in the app's time zone, and a template can say a time of day. An app declares its zone once, `brand.timeZone` (an IANA name, "America/New_York") on `defineApp`'s brand or a document's `brand`, and every instant kept with a zone (`2026-10-16T14:47:00Z`, `…-04:00`) is said on that clock: in lists, cards, record pages, a rule's sentence, an act's sentence and its echo to an agent, Activity's digest, the static page and the date editor, which reads and keeps an instant on the same clock. A person's zone wins over it where a host passes one — `timeZone` on `GraviewProvider`, the embed and the pages face, beside `locale` — and each reader's own clock is said when neither says, as before. A moment kept without a zone is still the wall time written. Describe templates take `{at | time}` ("10:47 AM") and `{at | datetime}` ("Oct 16, 2026, 10:47 AM EDT"), and a field block takes `as: "time"` and `as: "datetime"`; `{at | date}` and `relative` count an instant's day on the app's clock. An agent's act given `2026-10-16T10:47:00-04:00` echoed "2:47 PM", the server's UTC; a tool runtime handed the app now says it in the app's zone, and a host answering away from any page says its own words in it with `sayingIn({ appTimeZone }, run)`. A view is handed the zone rather than formatted strings: every props push carries `locale` and `timeZone`, for `Intl.DateTimeFormat(props.locale, { timeZone: props.timeZone, … })`, so no view hard-codes a zone again. `graview check` and the document's checker refuse a zone the runtime does not know, or an offset, by name (`brand-time-zone`); `set-brand` sets one (`timeZone`, null clears it), and a diff says "Times are said in America/New_York." `describeApp` says the zone. The `graview-brand`, `graview-node-kind` and `graview-worker-view` skills say so. A hosted page carries 2.0 KB more up front for it (the compiled page too), and the guest host about 0.5 KB; their budgets are raised by that.
  
  Compatibility: ops and stored records are unchanged; the declaration takes an optional `brand.timeZone`, and a declaration without it says every time as before. The check finding `brand-time-zone` is new. The guest wire's props carry `locale` and `timeZone`. `Money` (a block's and a template's `money`) takes `timeZone`; `readableFields` takes `timeZone`; `momentAsRead`, `timeAsRead` and `whenAsRead` take a zone after the locale. `sayIn` takes `readerTimeZone` and `appTimeZone` beside `reader` and `app`. A derived edit's sentence and Activity's digest say an instant's day and time on the page's zone, where they said them on the runtime's clock.
- 34fa7b9: No import cycle is left in any package's source, in types or otherwise. `seenBy` asks a store only for what a seat's view reads of it (`Viewed`) and hands back the store's own type, so the seat's module needs nothing of the store's; what judges a seat's sight (`Judged`) is the sight's; what `describePlace` says a place shows (`PlaceDescription`, `DescribedPart` and the rest) is a module of its own, which the coverage grid in words reads; `ListFields` is the arrangement's, beside `listFieldsOf`, and `parseArrangement` is reached from its own module; the context menu's shapes (`MenuTarget`, `MenuItem`, `MenuSection`, `MenuSectionSource`) are a module the provider names them from; `ToolDefinition` and `ToolAnnotations` are a module the subscription tools declare theirs with; and an app link's, a first look's and Notify me's props live on the side of the door that the drawn part reads them from. Every name is exported from the same entry as before.
  
  Compatibility: ops, stored formats, the wire, the declaration and check finding codes, and tool names and input schemas are unchanged — only where a type is declared moved, and every entry exports what it did. `seenBy` is generic over the store it is handed rather than its schema, so a call that named the schema (`seenBy<S>(…)`) names the store instead. The hosted page's first load is 7 bytes smaller.
- Updated dependencies [a130326]
- Updated dependencies [7fa2dbc]
- Updated dependencies [cf691f4]
- Updated dependencies [d689fbc]
- Updated dependencies [9121a9c]
- Updated dependencies [862ab8c]
- Updated dependencies [f860e41]
- Updated dependencies [7d6f521]
- Updated dependencies [f97a149]
- Updated dependencies [d689fbc]
- Updated dependencies [34fa7b9]
- Updated dependencies [0d440e2]
- Updated dependencies [e56c351]
  - @graview/core@0.1.37
  - @graview/tools@0.1.37
  - @graview/layout@0.1.37
  - @graview/render@0.1.37

## 0.1.36

### Patch Changes

- Updated dependencies [9f3e1d1]
  - @graview/core@0.1.36
  - @graview/layout@0.1.36
  - @graview/render@0.1.36
  - @graview/tools@0.1.36

## 0.1.35

### Patch Changes

- f2666ed: Playback asks the host for a past declaration when it reaches one, instead of needing every version handed up front. To draw the past under the declaration then in force, `HistoryHost.declarations` had to carry each version's compiled declaration before the page opened — 27 of them on Cloud's Roadmap app — so a host that sent only the sentences had its past drawn under today's declaration. `HistoryHost.declarationAt(seq)` now answers a mark handed without its `declaration`, called with that mark's `seq` the first time playback reaches a moment under it and asked once per mark (per `declarationAt` function, so hand the same one), returning the declaration or a promise of it. While it is on its way the face holds the picture it had rather than flash the moment under today's declaration, and draws it under today's after 400ms if the answer is slow; an answer of `undefined`, or one that fails, is as if the mark had no declaration — the last one handed before it, else today's. Marks handed with a declaration are never asked about and work as before, and a page that never opens the past asks nothing: the asking lives on `@graview/core/past` as `askDeclaration(host, seq)`, which answers `{ declaration }` or `{ waiting }`, and `pastAt` reads it. It threads wherever `history` is handed — `GraviewProvider`, `mount`/`FrameOptions` and `PagesApp`'s `PageContext`. The holding is a few hooks in the provider's playback, 0.5 KB more up front on a hosted page.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged. What Graview Cloud does: keep sending the marks with their sentences only, and add `declarationAt: (seq) => fetchVersionDeclaration(seq)` to the `history` it hands, answering with the compiled `{ schema, invariants?, policy?, modules? }` of the version that began at that seq.
- Updated dependencies [d33bc19]
- Updated dependencies [ac91d40]
- Updated dependencies [f2666ed]
  - @graview/core@0.1.35
  - @graview/layout@0.1.35
  - @graview/render@0.1.35
  - @graview/tools@0.1.35

## 0.1.34

### Patch Changes

- 8f09e52: A reader who may do nothing is told how to get in, not shown every act struck through (FR-183). A signed-out visitor on a public app right-clicked an era and the menu said "Nothing you may do with an era — 7 actions withheld" over seven disabled buttons, each with the policy's sentence; the list's foot said "~~Add an era~~ — Not permitted: …"; nothing said how to get the right, and "Notify me…" was offered to `anonymous` and kept a subscription for nobody. A host now says what a signed-out reader could gain: `signIn: { label, run, roles? }`, handed only while the reader is a visitor, on `mount` from `@graview/embed` and `@graview/embed/pages`, on `GraviewProvider` (which the Shell draws under, and a provider inside another takes from the one around it) and on the pages' context. Where every act withheld from the reader is one a member could take — one some role could, or one of `roles`, the roles signing in gives, when the host names them — the context menu and the Inspector on either face, the list's foot and a record's acts say `label` as one press that calls `run` (`data-testid="sign-in"`), in place of the struck acts; the face's own rows (Open, Show in the scene) stay. With `signIn` given, "Notify me" is not offered on the menu, a record's page or after an act, and the seat's chat keeps no subscription. A member lacking one role is still told each act they may not take and who could (FR-16), and so is a visitor where one act is one no role can take. `signInInstead(withheld, signIn)` and the `SignIn` type are exported from `@graview/core`, the same judgment for a page of an app's own. A hosted page, compiled or not, carries 0.2 KB more up front for it, under a raise of 0.3 KB more up front on each of the two budgets. The embed's README and the graview-embed skill say the option. `capabilities().shipped` gains FR-183.
  
  Compatibility: ops, stored formats, the declaration and derived tools are unchanged. The wire is unchanged; `capabilities().shipped` lists FR-183. What Graview Cloud does: pass `signIn: { label: "Sign in to make changes", run }` to `mount` while nobody is signed in, and drop its interim `visitorMenuSections` row and the CSS hiding `[data-testid=withheld]`, `[data-testid=no-affordances]` and `[data-menu-section=notify]`.
- 55ab33c: The right-click menu is ready before the click (FR-186). The menu derived its acts and sections as it opened, fetched its AI section behind Suspense, and asked for suggestions afresh every time, so it filled in while the reader watched: "Thinking…", then rows arriving. Now when the pointer rests on a record, a card, a row or a kind for 150 ms — in the scene and on the routed face; a pass-over across a list does nothing — or the keyboard lands on one (so Shift+F10 opens at once), or a finger goes down on one (so a long press does), the menu that would open there is got ready: the pane and its act forms fetched, its acts derived and kept, and each section's new `prepare` called, which fetches the inline AI's chunk and the sheet "Notify me…" opens. Nothing is fetched before that, so a hosted page's first load is unchanged. The acts derived for a target are kept per store, by the selection, the seat, the providers, the pins and the focus, until the graph changes (`prepareAffordances` and `AffordancesAsked` from `@graview/react`; `useAffordances` reads the same kept derivation). Suggestions are kept per target, by the seat, the declaration and the host's `ai`, until the record changes (for a list, a lens or a place, until the graph does): a menu opened again draws what was suggested in its first frame and asks nothing, and a failure is not kept. Hovering asks no model, ever. A host's own menu section may give `prepare` too (`MenuSection.prepare`); `useMenuPrepare()` from `@graview/react/drawing` calls every section's for a target, and the routed face's `Inspector` takes `aimAt`, what a menu opened at an element would be about. `capabilities().shipped` gains FR-186.
  
  Compatibility: ops, stored formats, the wire, the declaration and derived tools are unchanged; `capabilities().shipped` lists FR-186. What Graview Cloud does: nothing for its menus to be ready before the click; a section it adds through `menuSections` that fetches what it draws can say so in `prepare`.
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
  - @graview/layout@0.1.34
  - @graview/render@0.1.34

## 0.1.33

### Patch Changes

- Updated dependencies [01fc2ce]
- Updated dependencies [a583b18]
  - @graview/core@0.1.33
  - @graview/layout@0.1.33
  - @graview/render@0.1.33
  - @graview/tools@0.1.33

## 0.1.32

### Patch Changes

- cdbbebc: A sign at the edge of the ground steps past a district's name, as it steps past the corner Up and the key stand in. On graview.dev's landing page at 600 wide the sign for Decision records, past the right edge, stepped down below the corner and stood on "MODULES 16 ⚠ 10", so a press on the problem count landed on the sign. The city's frame now says where each district's name stands (`CityFrame.nameplates`, boxes from the top left of the district's card, beside `showings`), and a sign walks past each box it would stand on, one way along its edge and then the other. A hosted page carries 0.1 KB more up front for it, filed as a raise of its own.
  
  Compatibility: no surface changes; `CityFrame` gains the optional `nameplates`.
- Updated dependencies [7d1c3e1]
- Updated dependencies [2292333]
- Updated dependencies [cdbbebc]
  - @graview/core@0.1.32
  - @graview/render@0.1.32
  - @graview/layout@0.1.32
  - @graview/tools@0.1.32

## 0.1.31

### Patch Changes

- ed1a54c: Nothing stands over a control the watch found covered on its first run (W-224). From altitude a district's showings hang from the foot of its name as drawn, measured rather than guessed, so they no longer cover its problem count. The sign to a person somewhere else stands down the right edge below Up and the key, clear of a panel docked over the map. On a phone the app's name gives its room before the faces switch stands over it. The city keeps the zoom's corner clear as it keeps Up's, and where a sheet stands over the ask field the foot is the taller of the two rather than both. The timeline over the scene says its height as a sheet does, so the city is fitted above it. A sign at the top edge steps past the picture's trail ("Reset view"). A focused card ends above the row of districts under it at every text size, so "+3 more" is pressable. A row or card stretched over by its record's link stops that link where a list of its own records begins, so a package's offers and the offers answering what was heard no longer stand over it. And a view the seat drew over the scene puts the picture under it away (inert) while it stands, so Up, the key and the zoom are not pressed through it.
  
  It adds 0.2 KB more up front to a hosted page (178 bytes, 63 gzipped), and its raises are filed in `scripts/budget-raises/`.
  
  Compatibility: no surface changes; `useEndsAboveItsList` is new on `@graview/primitives` and its `/pages` entry.
- ff88015: A person can ask to be told when something happens in an app, and the host is told when it does (Roadmap f-notify-subscriptions). A subscription is `{ who, app, when }`, where `when` is an act running (any, one by name, and/or one on a record), a record of a kind added, a kind's records or one record changed, or a record reaching a condition written in the app's own rule language (`done == true`, `amount > 100`); it is told only of changes somebody else made unless it says `alsoMine`. `matchSubscriptions(store, ops, subscriptions)` on the new `@graview/core/subscriptions` judges a commit batch by batch as each subscriber's seat sees it — a change to a record they cannot see never matches, a field kept from them is neither said nor read by a condition, a change withheld from them is said as "Someone" — and answers at most one `SubscriptionMatch` per batch per subscription, with who made it, its sentence, the acts it ran and each record it touched with the fields it changed. `watchSubscriptions(store, { subscriptions, onSubscriptionMatch })` calls a host's hook on every commit; `subscriptionWords` says a subscription in words and `subscriptionProblem` says why one could never be told anything. The shapes and `memorySubscriptions()` are on the main entry.
  
  `@graview/ship`'s handler keeps them (`subscriptions`, a `SubscriptionStore` of the host's; in memory when unsaid), serves each seat its own at `/graview/subscriptions`, and calls `onSubscriptionMatch` once per matching batch; `remoteSubscriptions` is the page's half, `fileSubscriptions` the file `graview serve` keeps beside the store and prints each match from. A chat subscribes its person with three new tools, `subscribe`, `unsubscribe` and `list_subscriptions`, listed where the host keeps subscriptions (`ToolRuntimeOptions.subscriptions`, `createMcpHttpHandler`'s, and always under `graview mcp`, which shares the file with `graview serve`).
  
  On both faces the context menu offers "Notify me…" on a record, a kind's list and an act (a menu target now says the `act` it was opened on), a record's page offers "Notify me when this changes", and an act's form when it is done offers "Notify me when someone else does this": each opens one sheet already filled in, so from a right-click a person subscribes in two presses. What a person is told of is listed in Activity, each with one press to stop. The provider keeps them where its host says (`subscriptions`), else in the page.
  
  It adds 0.8 KB more up front to a hosted page (864 bytes, 330 gzipped), and its raises are filed in `scripts/budget-raises/`.
  
  Compatibility: the wire: a new route, `/graview/subscriptions` (GET the seat's own; POST `{ add: { when, alsoMine? } }` or `{ remove: id }`), and `createStoreHandler` takes `subscriptions` and `onSubscriptionMatch`; every other route answers as before. Derived tool names and input schemas: unchanged for a runtime given no `subscriptions`; given one, `subscribe`, `unsubscribe` and `list_subscriptions` are listed beside the read tools, and an act named any of them is listed as `<name>_2`. New: `@graview/core/subscriptions`, `Subscription`, `SubscriptionWhen`, `SubscriptionMatch`, `SubscriptionStore`, `OnSubscriptionMatch`, `memorySubscriptions` and `subscriberOf` on `@graview/core`, `MenuTarget.act`, `PointerMenu.act`, `GraviewContextValue.subscriptions`, and `NotifySections`, `NotifyDoor`, `NotifyButton`, `NotifiedDoor`, `useNotifySection`, `useNotifiedCount` and `askToNotify` on `@graview/primitives`.
- 294f181: The inline AI picks from what the app already knows, previews before it keeps, and leaves an entry in Activity (Roadmap f-ai-candidate-catalog, f-activity-ai-entries). A host that hands the seat a model now gets an AI section in the context menu on both faces: a few suggestions the model picked for what was right-clicked, "Fill in with AI" and "Draw a panel". The model never invents: `catalogOf(store, target, { principal })` on the new `@graview/core/catalog` derives, for a record, a selection, a field, a list or a lens, an act or a place, the candidates with an id and a line each — the acts the viewer may run there, the panels its kind can be drawn as, the places and records next to it, the values its fields may take — and `aiContextOf` the compact state a model reads beside them (where the viewer is, the target, the selection, the records one link away, what was done lately, a digest of the declaration cached per declaration), both under the viewer's sight: nothing they may not see or run is ever offered or said.
  
  `HostAi` gains two provider slots: `fast`, a typed-decision model in Jev's shape (`{ model, decide }`; `jevFast()` fills it with Jev), and `thinking`, a language model (`{ model, think({ system, prompt, state, catalog }) }`); unsaid, `decide` and `complete` serve them. Every call reports its tier, model, tokens and cost to the interaction and to `ai.meter`. `@graview/tools/inline-ai` holds the engine (`suggestHere`, `fillHere`, `panelHere`), the ghost (`ghostOf`, `acceptGhost`) and stub providers (`stubFast`, `stubThinking`) for tests and a dev app; the todo example takes them at `?ai=stub`. A proposed change waits as a ghost with Accept, Accept some and Dismiss, is kept as one batch whose ops carry lineage `interaction` and come through `ai:<interaction>`, and is taken back with one undo; a panel is drawn where the seat draws a view, and "Keep as a lens" makes it a real one.
  
  Each interaction is one entry in Activity (`AiInteraction`: who, when, the target, what was asked, offered and taken or dismissed, the batches it made with their undo, the models and their cost), and the change it made is drawn in it rather than again beside it. Activity filters All, Changes or AI and "Just mine"; a record's page lists what AI did there (`RecordInteractionsDoor`); an entry can ask again or show its panel again. A host keeps them with `ai.interactions` (`{ load, keep }`). `ai: { off: true }` hides every AI part on both faces — the menu's section, the ghost, the ask field, the entries and the filter — rather than disabling it.
  
  It adds 1.3 KB more up front to a hosted page (1,305 bytes, 460 gzipped), and its raises are filed in `scripts/budget-raises/`.
  
  Compatibility: ops and primitives: an op's `lineage` may carry `interaction`, the id of the AI interaction it came from; a reader that does not know it reads the lineage as before. New: `@graview/core/catalog`, `@graview/tools/inline-ai`, `HostAi.off`, `.fast`, `.thinking`, `.interactions` and `.meter`, `GraviewContextValue.aiDesk`, `GoTo.draft`, and `GhostDoor`, `InlineAiSections`, `useInlineAiSection` and `RecordInteractionsDoor` on `@graview/primitives`.
- 9a5e067: The quick ask replaces the Ask box (Roadmap f-quick-ask-framework). No face draws a field at its foot that grows into a chat thread any more: `SeatField`, its panel and Pages' `PageAsk` are gone, and so are their settings, the Shell's `ask` and `chat`, a routed face's `context.ask`, the embed's `seat` option and `handle.setAskField`. In their place, where the host's `ai` gives a model and does not say `off`, ⌘K (Ctrl+K) opens a command bar beside what the reader is on — the selected card on the scene, the record or list a page is about — that completes the acts on it, "Show …" for a panel the catalog can draw of it, its places and its records. Words that complete nothing are asked, and the answer is a card beside the record or the list: a few sentences, the places, records and panels that act on it, and the changes it proposes as a ghost on the card, accepted all or some as one batch with its one undo. A follow-up is asked on the card and replaces its answer; it is not a thread. The context menu's "Ask about this…", Find's last row and the search page's "Ask: ‘…’" open the same card, Activity keeps each ask as an AI interaction (`ask.kind` `"ask"`, with its `answer`) and "Ask again" asks it on the card again. Where the quick ask is drawn ⌘K is its and `/` stays Find's — Pages' Find hears `/` too, and the bar says `/` over its box; where it is not, both are Find's.
  
  `quickAsk` (a boolean, on by default) on `Shell`, a routed face's context and `mount`/`<Embed>`, and `handle.setQuickAsk(on)`, say whether it is drawn; `quickAskOf(setting)` reads a setting a host kept from the Ask box — `"field"` is on, `"hidden"` is off — and the embed reads a kept string the same way. The answer is the host's: `HostAi.answer` (`{ model, answer({ said, target, targetLabel, state, catalog, follows }) → { text, pick?, usage? } }`) answers it, else the Thinking slot, else the Fast slot's pick among the candidates; `answerHere` on `@graview/tools/inline-ai` is the engine, and `stubThinking` answers it for a test. A provider drawn inside another now takes the outer one's `ai` unless given its own, so an embed's routed face draws the inline AI and the quick ask too.
  
  The conversation stays the app's (`seatTalk`, the responders, `ai.turn`): no face draws it, and `ChatPanel` is there for a product that places one in its own layout. The strip the scene kept clear at its foot for the field stays, always, as the foot's (where the zoom, the way back, a notice and a proposal stand), so the city keeps its fit; `useSeatDrawn` and the conversation's `open`, `side`, `drawn`, `setOpen` and `setSide` went with the field. The four harnesses that existed for the box (`chat`, `phone-seat`, `seat-guide`, `seat-goes-and-draws`) are retired, and `quick-ask` holds the new surface on both faces in three engines.
  
  It adds 0.1 KB more up front to a hosted page (100 bytes, 60 gzipped, about the 19 its first load grew by and a margin), and its raises are filed in `scripts/budget-raises/`.
  
  Compatibility: no surface changes. Removed: `SeatField`, `SeatFieldProps`, `SeatStart`, `SEAT_WIDTH`, `SEAT_PHONE_BELOW`, `PageAsk`, `useSeatDrawn`, `SeatSide`, the Shell's `ask` and `chat`, `PageContext.ask`, `EmbedOptions.seat` and `EmbedHandle.setAskField`. New: `QuickAskDoor`, `openQuickAsk`, `useQuickAskDrawn`, `quickAskOf`, `QuickAskOpening` on `@graview/primitives`, `PageQuickAsk` on `@graview/pages`, `quickAsk` on `ShellProps`, `PageContext` and `EmbedOptions`, `EmbedHandle.setQuickAsk`, `HostAi.answer` with `AnswerProvider`, `AnswerRequest` and `AnswerReply`, `answerHere`, `answerOf` and `QuickAsk` on `@graview/tools/inline-ai`, `AiInteraction.answer`, and `HeldGhost.onCard`.
- a2f741b: The scene draws on the GPU by default where the browser can, and on the DOM path everywhere else, silently and per page (Roadmap f-gpu-default). `Scene`, the `Shell` and the embed default to `renderer="auto"`: where a page has WebGPU, an element-capture call and a canvas `paint` event (`gpuCapturePresent`, asked without a device), `@graview/render/gpu` is fetched and `attachGpu()` takes the canvas; a page without them — Firefox, Safari, Chromium before element capture — never fetches it and says nothing. A first-frame check falls back to the DOM path for good when no adapter is given, no paint arrives within 1.5 s, a frame is refused, the device is lost, or the middle of the first four frames' work is over three quarters of a frame. A renderer is handed `fallBack()`, `blur` and `scheme` with each picture. `?renderer=gpu|dom` on the address, or `graviewRenderer` set on the page before it loads, decides `auto` for an operator (`rendererAsked`, `chooseRenderer`); `GRAVIEW_RENDERER` does it for every page of a harness run, and the nightly runs every shard on both paths.
  
  The two paths draw one picture: the treatment of a view — its plane style, blur, and fade — is worked out once (`treatmentOf`, `recededOpacity`) and drawn by CSS on one path and the shader on the other, in the page's scheme. The shader no longer mixes toward a fixed ground color or darkens a quad's edges, and it premultiplies the capture's straight alpha once: a light card on the GPU had gray bands down its sides and a pale fringe for a shadow. The accessibility tree is the same on both paths.
  
  On Chromium 158 the browser's own hit-test follows the geometry a view is reported at, without the crash 154 had, so there the canvas says `data-graview-hit="platform"`, the views' content takes the pointer, and hover — a record's ties drawn as the pointer reaches a chip — works on the GPU as on the DOM path; earlier builds keep `PointerRouter`. Geometry is reported a budget a frame until every view is, and a view gone off the canvas is reported there rather than left, invisible, where it was last drawn. A drag or a wheel moves the canvas by a transform, as it moves the DOM path's stage: at altitude the GPU path panned at 20 to 30 frames a second on a quartered processor, re-laying the picture for each notch.
  
  Receded planes are blurred, the focused plane sharp (Roadmap f-plane-blur). On the GPU the blur costs nothing measurable; the DOM path's CSS blur is dropped for the rest of the page if its frames run over a frame and a half while the picture moves. `blur={false}` on the Scene or the Shell turns it off, and so do `prefers-reduced-motion`, `prefers-reduced-transparency` and the reader's Motion setting (`planeBlurOn`). `pnpm verify renderer` holds all of it.
  
  Nothing up front changes on a hosted page; the scene face before it draws is 7.5 KB larger (940,163 bytes), and the embed's budgets are raised in `scripts/budget-raises/`, the capture path itself (about 23 KB) a chunk of its own fetched only where a page can capture.
  
  Compatibility: no surface changes; `Scene` and `Shell` take an optional `blur`, the Shell's `renderer` defaults to `auto` where it was `dom`, `attachRenderer`'s argument gains `blur`, `scheme` and `fallBack`, the frame plan's `PlannedView` takes `depth` and `onPlot`, `PlanOptions` a `scheme`, `ViewDraw` carries `blur` and `FramePlan` `offCanvas`, `PlatformCapabilities.hitTestFollowsGeometry` is now decided, and `@graview/render` gains `gpuCapturePresent`, `rendererAsked`, `chooseRenderer`, `planeBlurOn`, `framesHeld`, `FRAME_BUDGET_MS`, `treatmentOf` and `recededOpacity` (`./gpu`: `FIRST_FRAMES`, `FIRST_PAINT_WAIT_MS`, `FIRST_FRAME_BUDGET_MS`, `Compositor.setBlur`, `Compositor.setScheme`).
- Updated dependencies [6009469]
- Updated dependencies [4784ba8]
- Updated dependencies [938721b]
- Updated dependencies [ed1a54c]
- Updated dependencies [ff88015]
- Updated dependencies [294f181]
- Updated dependencies [9a5e067]
- Updated dependencies [a2f741b]
  - @graview/core@0.1.31
  - @graview/layout@0.1.31
  - @graview/tools@0.1.31
  - @graview/render@0.1.31

## 0.1.30

### Patch Changes

- 6cbecc0: A card says its kind's glance and no more, the bar names a place once, and a drawn home stays Home beside `pages.first` (the same review app). A finding card read "Critical · Security · High" — the third its confidence, though a severity can be high too — and still did after `confidence` was taken out of the kind's `glance`: the glance chose the order and the rest of the kind followed it. A glance a kind declares is now said exactly, and a choice another field shown beside it shares says its field ("Confidence: high", "Likelihood: low"), on a card, a row, a describe line and a table alike. A default card no longer draws a long or Markdown text as a chip cut after a couple of dozen characters: it says the text's start on a line of its own under the chips. With a home declared and `pages.first: "This week"`, the app opened on This week, and a press on Home from the scene drew the pages at their first entry and went to This week again, so the home the author drew was nowhere: `pages.first` now picks where a new visit lands, once, and after that `/` is the home on both faces. `graview check` says so when both are set (`pages-first-beside-home`, a note). And a kind whose plural is "root causes" beside a blocks place titled "Root causes" put two "Root causes" on the bar: the place keeps the name and stands, as `pages.first` and `pages.primary` already read the word, and the kind's list folds into More as "All root causes", still at `/root-causes`; `graview check` warns of it (`pages-place-named-as-a-list`). The graview-pages and graview-lists skills teach each. With the template fixes beside them, a hosted page carries 1.2 KB more up front (and 0.6 KB more up front handed a compiled app).
  
  Compatibility: ops, stored records and wire messages are unchanged. New check finding codes `pages-first-beside-home` (a note) and `pages-place-named-as-a-list` (a warning). `readableFields` with `glance: true` says only a kind's declared `display.glance` when it has one, and a choice's `alone` may carry its field's label. `barPlaces` labels a kind's list "All <plural>" and folds it when a place has its name (`allLabel` from `@graview/core`). `@graview/react/provider` exports `hasLanded(views)` and `markLanded(views)`, which the pages and the embed read `pages.first` once by. A default card's prose is `p[data-graview-excerpt="<field>"]`.
- 489ff27: A focused card begins below the trail. The picture's trail stands over the ground's top corner, and a zoomed place began at 3% of the height, under it: the rota's raised "Shifts ×" stood over its week's "Sort", and "zoomed in ×" over the gauntlet's timetable's title. The layout takes a `headroom`, the room words over the corner take, and on the ground the focused card begins below it and gives that much of its height back; the scene says it wherever its trail says something.
  
  Compatibility: no surface changes; `LayoutOptions` takes an optional `headroom`, and nothing moves without it.
- 37745ff: A relation can go to a kind in another app, and the linked record is read there as whoever is looking (FR-171, the full relation). 0.1.29 named another app; this names a record in it. A relation's `to` may be `"@<app address>/<kind>"` — `"forHouse": { "to": ["@nick/house/house"], "cardinality": "one" }` — and `linkedRecordField("@nick/house/house")` says the same in a declaration, which `toDocument` writes back as the relation. Linking picks a record there and never touches the other app: the record that links keeps which one under the relation's name, as `"house:h1"` (or a list), so its derived edit sets it, undoes it, logs it and keeps it from a seat a sight keeps it from like any value. `graview check` says in sentences what such a relation cannot be — `linked-mixed`, `linked-apps`, `linked-target`, `linked-inverse`, `linked-append-only`, `act-linked`, `rule-linked` — with the checker, so a page that compiles without it carries none of their words. The host reads the far side beside `resolveApp`: `linkedRecords` on `mount`, `<Embed>`, `GraviewProvider` and the routed face answers `resolve(ref, viewer)` with the record's label, describe line, card and the fields that viewer may see, `{ denied: true }` or `null`, `find(search, viewer)` with the records that viewer may link, and `open(ref, viewer)`, optional, the seam a press on a linked record opens it through. The record's page and the scene's record panel draw it with its own card from its home app, and a document card's `{ "field": "forHouse" }` names it; a viewer the host refuses sees "linked record (no access)" and nothing of it. "Change" beside it, a form and the scene's ask pick another from what the host lists. The rule language walks it by name, `forHouse.listPrice`, in a computed field, a block or a rule, as the viewer: a far record it cannot read reads as nothing and is said — a computed value says why it has none, a rule that would not hold without it cannot be judged — and never thrown; the page reads again as each answer arrives (`store.reread()`). When the far value changes, the host calls `recordLinkedChange(store, { ref, fields, app })` and the reading app's history keeps an op authored by the other app on each record that links it — "Buy it outright: the linked record changed in House — list price" — naming what changed and none of its values. `describe_app` lists each relation under "Linked from other apps" with how to link one, the derived edit's tool says its argument is a record of that app as `"<kind>:<id>"`, and a seat finds one with `find_linked`, listed only for an app with such a relation. `@graview/core/linked` holds `linkedRecordsOver`, the host over stores held in memory, read through each far store's `seenBy(viewer)`, which the tests read two compiled documents through and a host holding both apps can use as it is; `graview-linked-records` is the skill that teaches it. A hosted page's first load is 5 107 bytes larger (550 088 over the vendors document, 544 981 on main), 4 648 handed a compiled app, both under their budgets; what draws a linked record is a chunk fetched with the first one drawn, and the embed's budgets are raised by files of their own: the pages face 4 585 / 1 704 bytes minified / gzipped, every face 20 162 / 7 423, the studio handed in 13 618 / 4 936.
  
  Compatibility: additive. The document format gains a relation target `"@<app address>/<kind>"` in `kinds.<kind>.edges.<name>.to` (`document.schema.json`'s `edges.to` items match a kind name or that target), its value kept on the linking record as `"<kind>:<id>"` or a list of them, and `graview-compiled@1` carries it; a build that predates it refuses such a target by path. The check gains `linked-mixed`, `linked-target`, `linked-apps`, `linked-inverse`, `linked-append-only`, `act-linked` and `rule-linked`. `mount`, `<Embed>`, `GraviewProvider` and the routed face's context gain an optional `linkedRecords: { resolve(ref: { address, kind, id }, viewer): Promise<{ address, kind, id, label, describe?, card?, fields, href?, app? } | { denied: true } | null>; find({ address, kinds, query, limit }, viewer): Promise<LinkedRecord[] | { denied: true }>; open?(ref, viewer): void }`. Ops and primitives are unchanged: a far change is an ordinary op appended with author `{ kind: "system", id: "app:<address>", name }`, `via: "app:<address>"`, the linking records in `reads` and no primitives. `ReadableField` gains `linked`, a form gains the control `linked`, a document card's resolved field block gains `linked`, and the derived `edit-<kind>` of an app with such a relation describes its argument with `"x-graview-linked"`; an app with none has the same tools as before. What a host does: read `capabilities().shipped` for FR-171 before writing such a relation, pass `linkedRecords` to have a linked record drawn and walked, and call `recordLinkedChange` when a far value changes.
- b6c81b2: A card in the scene says there is more at the edge there is more past, and its "+N more" opens the rest (Nick, on a module's card in Graview Cloud). A card that scrolled painted a strip of its own ground stuck to its bottom, so its last row of chips sat under the fade however far it was scrolled, and its scroll shadows, painted in the scroller's ground, stood as a dark band across the middle of the card, over its description and its summary, once scrolled. The edge now says it: the card's scroller runs to the card's own bottom edge, and a shadow is cast inward from the bottom while rows stand below and from the top once scrolled from it, measured, drawn under the rows and gone at the end it is scrolled to (`data-graview-more-below`, `data-graview-more-above`). "+2 more" under a card's related records was a chip with no press behind it; it is a button (`aria-expanded`) that opens every chip of the group in place and closes again as "Show fewer". `a-cards-edge-says-there-is-more-without-covering-a-row` and `more-on-a-card-opens-every-chip-and-closes-again` hold them, and `verify-drawn-once` asks both of a hospital's systems review mounted as Cloud mounts a document (`aCardsEdgeSaysThereIsMoreWithoutCoveringARow`, `moreOnACardIsAButtonThatOpensEveryChipAndClosesAgain`).
  
  A chosen record's ties on the ground keep their words until they are asked for. Every tie said its relation at its far end all the time ("the findings in it: 7 findings"), so a few ties were a row of floating labels over the cards, one over a district's name and another over a finding's title. The words now show while the tie, or a card at either end of it, is under the pointer or holds the keyboard; shown, they stand beside the far end on no card's title where there is room, and words two ties would both say are said once. They were drawn always so that a chosen record's links said what they were; they still do, a pointer or a key away. `a-ties-words-wait-to-be-asked-for` and `aTiesWordsWaitUntilItIsReachedAndStandOnNoTitle` hold it.
  
  A record's own view in the focus frame leaves the record under it whole (Nick, on The Beatles app at `#focus=album:beatles-for-sale`). A view of one record draws the record's own card under it, and that card held itself to its box inside a frame already held to the box, so the grid stacking the two gave the card what the view left: "Made by" and the chip under it were cut to a sliver. A panel inside the frame's body is drawn whole now, and the body is the one thing that scrolls. `a-records-own-view-leaves-the-record-under-it-whole` and `aRecordsOwnViewLeavesTheRecordUnderItWhole` hold it.
  
  Together they add 4.5 KB to what the scene loads before it draws (913_594 B; its ceiling is 893 KB), 0.9 KB to the pages face alone and 4.4 KB to the embed with the studio handed in (scripts/budget-raises/a-scene-card-says-more-at-its-edge-pages-face.json, a-scene-card-says-more-at-its-edge-studio.json).
  
  Compatibility: no surface changes.
- f901dfb: A tie on the ground takes the kit's route again. Since ties began running whole through the gutters between the chips, every corner was eased whatever the brand's kit said, so a kit asking for right angles (`connectors: { all: { route: "orthogonal" } }`) changed nothing on the screen; the garden's kit on graview.dev offers exactly that choice and stopped showing it. The gutters still decide where the line goes; the kit decides how it turns, eased on the default curve and square on the right-angled route. `a-tie-through-the-gutters-takes-the-kits-route` holds it, and `verify site` asks it of the live garden again (`theKitRedressesTheLiveGarden`).
  
  Compatibility: no surface changes.
- 5b8ac1f: A view's `navigate` goes to a kind's list or a lens narrowed, and to a section of a page (Roadmap f-navigate-filters). It took a place's slug and nothing else, so a custom home could not open "features where stage is building" or jump to a heading, and every filtered link needed a lens of its own: the Graview Roadmap's home needed six. Now `graview.navigate({ place: "features", where: { stage: "building" }, section: "Shipping soon" })` goes to the features' list narrowed, at the heading that says "Shipping soon"; `place` is a lens's slug first, then a kind's list by its plural or its name, and a link says the same with `<a data-place="features" data-filter="stage:building" data-section="shipping-soon">`. The filter is held to what the kind can be filtered by — the offers the list's own arranging line makes — and written in the words that line already writes, so the routed face's address is `/features?filter=stage%3Abuilding#shipping-soon` and can be shared: opened from a link it lands on the list narrowed, the section scrolled to and given the keyboard. A lens is gone to narrowed the same way (`/places/<as>?filter=`, the records it is handed narrowed and said so over it, "Only those where stage is building. Show all"); a lens drawn from blocks lists what its own blocks say. On the scene a list is the kind's stop narrowed (`in.filter`, which its arranging line reads) and a lens its picture narrowed; a stop is a picture, not a page of headings, so the scene leaves a section unsought. A field the kind does not have, a choice it does not offer, a filter on one record or a section that names nothing goes nowhere and says why to the view's console and the host's problems ("The filter on "features" goes nowhere: Features have no field "stag" to filter by; they filter by name, stage, area, summary, became, became.status and is."), as a place that is not there already did; a headless run says it too. The graview-worker-view skill teaches it, and `verify-growing` holds it in a browser.
  
  A hosted page's first load carries 0.2 KB more up front for it and for keeping a lens off the lists, raised in `scripts/budget-raises/navigate-filters-and-hidden-lenses-a-hosted-page.json` and `…-a-hosted-page-handed-a-compiled-app.json`; the embed's pages face, the embed with the studio handed in, a worker view's runtime and the guest host's four budgets (the links that judge a navigate, fetched with the first one where a frame is drawn) are raised in their own files beside them.
  
  Compatibility: ops, stored records and the declaration are unchanged. The guest wire takes more on its existing `navigate` message: `{ type: "navigate", nonce, place, where?, section? }` and `{ type: "navigate", nonce, to, section? }`, where `where` is `Record<string, string | number | boolean>` (`GuestWhere`); a host that predates them ignores them and goes unnarrowed. `graview.navigate` and a frame guest's `navigate` take `GuestNavigateTo`: a string, `{ record, section? }`, or `{ place, where?, section? }` (`navigateRequest` from `@graview/guest` spells the message; `GuestNavigateTo` and `GuestWhere` are its types). `GoTo` (`useGoTo`) is now `record(id, also?)`, `place(as, also?)` and a new `list(kind, also?)`, `also` a `GoToAlso`: `{ filter?: string, section?: string }`, the filter in the address's words; a face that provides `GoToContext` writes `list` too. `mountWorkerView`'s `onNavigate` hears an `Arrival` — `{ record, section? }`, `{ place, filter?, section? }` or `{ list, filter?, section? }` — and it and `mountGuestView` take `goTo` (the face's `GoTo`) in its place; `createGuestHost` takes `onArrive` and `onLost`. New subpath `@graview/core/navigate`: `narrowedPath(path, { filter?, section? })` and `sectionSlug(words)`. `PagesApp`'s `onNavigate` path ends with the section it went to (`#shipping-soon`), never a scene's fragment.
- f901dfb: A sign at the edge of the ground stands clear of the corner the altitude control and the key stand in. On a phone the city runs past the right edge near the top, and the sign for the district out there ("Decision records →") was drawn under "Close the map": its name read through the control, and a press meant for one could land on the other. The corner the layout already keeps districts and their names out of (`chrome` in its options) is now ground the signs step past too, the way they step past a district's showings: below it on the right edge, beside it on the top. `an-edge-sign-stands-clear-of-the-corner-controls` holds it.
  
  Compatibility: no surface changes.
- 91716ae: The past and the app's own actor's suggestions leave the store for entries of their own, so a hosted page carries neither before somebody looks back or something waits. Each of 0.1.30's changes fit the hosted page's budget alone, and together they were 10.0 KB over it. `store.at(when, options)` and `store.seqAt(when)` are now `pastOf(store, when, options)` and `seqAt(store, when)` on `@graview/core/past`, beside `pastAt(store, when, host)` and `declarationAt`, which leave `@graview/core/history` for it; the provider fetches the entry the first time somebody asks to see the past, and the timeline's helpers stay on `/history`. `store.suggest`, `store.suggestions`, `store.acceptSuggestion`, `store.declineSuggestion` and `store.declined` are now `suggest(store, calls, options)`, `suggestions(store, principal?)`, `acceptSuggestion(store, id, options?)`, `declineSuggestion(store, id, options?)` and `declined(store, calls)` on `@graview/core/tidying`; the bar fetches the Suggested tray, and with it what reads which suggestions still wait, once the log holds a suggestion. Asked of a seat's view (`seenBy`), each reads the whole store and answers as that seat, as the methods did. What they do is unchanged.
  
  That took 3.7 KB (1.2 KB gzipped) off what the hosted page loads first. What stays up front is what the page draws or judges with before anything is asked — the store's holding of the app's own actor to what people said, its refusal of a change to the past and the seam every face reads the moment from, a relation to another app compiled as its field and walked by the rule language, an emoji drawn as the app's mark, and the first look's door — and the hosted page's budget is raised by 7.4 KB (2.5 KB gzipped) up front to 544.9 KB, and the page handed a compiled app's by 5.3 KB (1.4 KB gzipped) to 501.3 KB (`scripts/budget-raises/the-0-1-30-wave-*.json`); every face's budget is raised by the 1.8 KB the changes measure together over their own raises.
  
  Compatibility: `Store.at` and `Store.seqAt` are removed for `pastOf(store, when: number | string | Date, options?: { declaration?: PastDeclaration }): Store` and `seqAt(store, when: string | Date): number` on the new `@graview/core/past`, which also takes `pastAt(store, when, host?: HistoryHost): Store` and `declarationAt(marks, seq)` from `@graview/core/history`; `Store.pastEvery` reads `StoreOptions.pastEvery`. `Store.suggest`, `Store.suggestions`, `Store.acceptSuggestion`, `Store.declineSuggestion` and `Store.declined` are removed for `suggest(store, calls, options: SuggestOptions): Operation | undefined`, `suggestions(store, principal?): readonly Suggestion[]`, `acceptSuggestion(store, id, options?: ApplyOptions): ApplyResult`, `declineSuggestion(store, id, options?: ApplyOptions): ApplyResult` and `declined(store, calls): Operation | undefined` on `@graview/core/tidying`, which now exports `SuggestOptions` and `Suggestion` too (`Suggestion` stays a type of `@graview/core`; `SuggestOptions` leaves it). Ops, the wire and stored formats are unchanged.
- c70440c: A person can scrub back through an app's history and watch it being built (Roadmap f-playback). `pastOf(store, seq)` and `pastOf(store, time)`, on the new `@graview/core/past`, are the app as it stood then — its records, its links, its log and its problems — read, never changed: it offers no act, declared or derived, `permits` says "Nothing changes while you look back.", and every change asked of it is refused with a `PastError`. A seek folds from the nearest point it can, an epoch or a point kept in memory for that store every `pastEvery` ops (64) as an earlier seek passed it, so scrubbing never folds the whole log twice; a store reopened with its log but not the epoch its seed began (a page's browser adapter keeps none) works back from the graph it holds with each op's inverse, so the past begins at the seed rather than at nothing. `pastOf` asked of a seat's view of a store answers under that seat's sight, so a seat sees the past only as it could see it then. `seqAt(store, time)` says where a time falls, and `pastAt(store, when, host)` is the past under the declaration a host says the moment was made under (`declarationAt`). The past is an entry of its own, apart from the store, because a page needs none of it until somebody looks back: the provider fetches it then. `@graview/core/history`, fetched with the timeline, holds what the timeline reads around it: `ticksOf(store, { me, declarations })` is a tick per gesture marked by who made it (`you`, `person`, `agent`, `app`), with a bigger tick where the declaration changed and the sentence it said, from an epoch's `change` or a host's `DeclarationMark`; `declarationSentence` ("Added a Budget kind"), `makerOf`, `makerWords` and `restoreBatches`.
  
  On both faces, every row of Activity has "Show the app as it was here": the face draws the app as it stood just after that change, from the one store every surface reads, with a timeline over the scene and at the head of the routed face's page — "As of" the moment, what was done there and by whom, a tick per change, Play at 1× to 8×, and Back to now. While the past is shown nothing is offered to change it: no act, no undo on Activity, no ask field, no way back after an act, and a design's own control that asks `permits` is disabled. "Restore to here" takes back every change since as one undo, itself undone as one, offered only when this seat may make every one of those changes and the log lets them go together. An undo whose target also came after the earliest op being taken back no longer blocks it, since the two leave the graph as if neither was made.
  
  What the log does not hold is the host's: `GraviewProvider`, `mount` and `PageContext` take `history: { declarations, viewAt }`, the declaration changes it knows (each with the declaration the past is drawn under from its seq) and `viewAt(name, seq)`, a script view's code at a moment, `null` where the view did not exist then. `HostFiles.kept(href)` says whether the host still keeps a file's bytes, and one it has let go of is drawn as "removed later", as is a picture that does not load while somebody looks back. `verify playback` drives it on the todo example in three engines. Up front, the hosted page carries only the seam the faces read the moment from and a store's refusal of a change to the past; the fold, its kept points and the timeline are fetched when somebody first looks back (what the 0.1.30 wave adds up front together is said in `.changeset/the-0-1-30-wave-leaves-the-past-and-the-suggestions-off-the-first-load.md`). The every-face, pages-face, studio and registering-a-worker-view budgets grow by 13_243 / 5_442, 4_630 / 1_928, 5_790 / 2_173 and 482 / 154 bytes in their raise files.
  
  Compatibility: ops and primitives fold as before (`OperationLog.fold` lands each op through the new `foldOp`, unchanged); `checkUndo` no longer counts as blocking a live undo whose target is itself after the earliest op being undone, so an undo that was refused with "Include batch …" over such a pair now runs, and nothing it was allowed before is refused. New API: the `@graview/core/past` entry — `pastOf(store, when: number | string | Date, options?: { declaration?: PastDeclaration }): Store`, `pastAt(store, when, host?: HistoryHost): Store`, `seqAt(store, when: string | Date): number` and `declarationAt(marks, seq)` — and `Store.past`, `Store.pastEvery`, `StoreOptions.pastEvery`, `PastError`, `PastPoint`, `PastDeclaration`, the `@graview/core/history` entry (`ticksOf`, `declarationSentence`, `makerOf`, `makerWords`, `restoreBatches`), `HostFiles.kept`, `history` on `GraviewProvider`, `FrameOptions` and `PageContext`, `usePlayback`, `useLiveStore`, `useOwnPlayback`, `PlaybackContext`, `PastBar` and `prefetchTimeline`.
- c3564eb: The app's own actor suggests what it is not sure of, is held to what people said, and its run of changes is one row of Activity. A background actor that links and prunes records on its own ("Graview, tidying") could apply a change with its lineage (FR-172) and nothing else: what it was unsure of had nowhere to wait, a person could not say "leave this one alone", an app could not say "never auto-link Vendors", and a pass of thirty links buried a person's own changes in Activity. An author may now say `automated: true` (a `system` or `agent` author: the app's own actor; `isAutomated`).
  
  A suggestion that waits is `suggest(store, calls, { author, lineage, via?, intent? })`, on `@graview/core/tidying`: the calls are judged as `applyAll` would judge them for that author, on a rehearsal, and none of it is applied — the log keeps one op that `suggests` them, with no primitives and its lineage, so it persists, travels and is withheld from a seat exactly as any op is. The same suggestion asked again answers the one that waits, and one that would change nothing is not suggested. `suggestions(store, principal?)` lists what waits, under the seat's sight (or the seat whose view `store` is); `acceptSuggestion(store, id, options)` applies the calls as the person, carrying the suggestion's lineage with `lineage.suggestion` naming it; `declineSuggestion(store, id, options)` is an undo of the suggestion, which keeps its lineage as `undoneLineage`. `declined(store, calls)` answers the op that declined these calls, or any one of them — a declined suggestion, or an actor's confident change a person took back — and the store refuses the app's own actor the same change or suggestion again, in a sentence ("Graview, tidying may not make this again: a person declined it on 2026-10-14."). The log is where suggestions live, rather than a seam a host fills, because accepting and declining are then a `call` and an `undo` like any other, and a host persists nothing new. Both faces show what waits in a quiet Suggested tray beside Activity on the bar — what it would do, who suggested it, its basis and how sure, Accept and Decline — fetched, with what reads which suggestions wait, only once the log holds one, so a hosted page carries up front only what holds the actor to what people said (what the 0.1.30 wave adds up front together is said in `.changeset/the-0-1-30-wave-leaves-the-past-and-the-suggestions-off-the-first-load.md`).
  
  Leave this one alone: every kind is given `leave-alone-<kind>` ("Leave this one alone") and `allow-tidying-<kind>` ("Allow tidying again"), ordinary undoable acts that set and clear `$leftAlone` on the record as archive sets `$archived`, offered on the record's page and the scene's record card beside archive, and said at the head of the record's page and in its card. `isLeftAlone(store, id)` reads it. The store refuses the app's own actor any change that touches a record left alone — a patch, a removal, a link at either end — and a suggestion about one, naming the record. A declaration says what is never tidied: `tidying: "never" | "no-links"` on `defineNode` (a document's kind) and `tidying: "never"` on a relation; the actor is refused a change to a kind never tidied, a link to or from a kind never linked, and a link of a relation never tidied, each in a sentence, and may still suggest them for a person to decide. The document edit `set-tidying` (`{ kind, relation?, tidying: "never" | "no-links" | "allowed" }`) says it in a sentence, `diffDocuments` says the same sentence, and `graview check` refuses a grant naming a leave-alone act of a kind never tidied (`grant-act`) and warns of a relation that says what its kind already says (`tidying-redundant`).
  
  A digest in Activity: consecutive batches by one automated author fold into one row, "Graview, tidying Tidied 6 things today", which opens to each change with its own lineage and its own undo; a person's change and a chat seat's never fold, and a suggestion and its declining are the tray's, not rows. The agent's tools gain `list_suggestions` (the actor's basis handed over as somebody else's words), `accept_suggestion` and `decline_suggestion`. `@graview/core/tidying` makes, settles and reads it all for a host and a face: `suggest`, `suggestions`, `acceptSuggestion`, `declineSuggestion`, `declined`, `suggestionsIn`, `declinesIn`, `declinedIn`, `suggestionKey`, `tidyingOf`, `tidyingRefusal`, `foldDigests`, `digestWords`, `isSuggestionBatch` and `LEFT_ALONE`. The embed's budgets for the pages face alone, every face and the studio handed in are raised by what they grew (`scripts/budget-raises/the-apps-own-actor-*.json`). The graview-lists skill teaches it.
  
  Compatibility: ops gain two optional fields, `suggests` (on an op with no primitives, which folds to nothing) and, on a lineage, `suggestion`; authors gain the optional `automated`; a record may carry `$leftAlone: true`, written by an ordinary `patch-node` — additive within op format 1, and a log folds to the same graph on an earlier version. The wire is unchanged: accepting is a `call` whose lineage names the suggestion, declining an `undo`. The document format gains the optional `kinds.<kind>.tidying` and `kinds.<kind>.edges.<relation>.tidying`, the edit `set-tidying`, and the check finding `tidying-redundant` (a warning); `grant-act` also names a leave-alone act of a kind never tidied. Derived tools: every kind gains `leave-alone-<kind>` and `allow-tidying-<kind>` (`{ id }`) unless it is never tidied, and the agent's surface gains `list_suggestions`, `accept_suggestion` and `decline_suggestion` (`{ suggestion }`). New APIs: `isLeftAlone`, `isAutomated` and the type `Suggestion` on `@graview/core`, and `@graview/core/tidying` with `suggest(store, calls, options: SuggestOptions): Operation | undefined`, `suggestions(store, principal?): readonly Suggestion[]`, `acceptSuggestion(store, id, options?): ApplyResult`, `declineSuggestion(store, id, options?): ApplyResult`, `declined(store, calls): Operation | undefined` and `SuggestOptions`. Stored formats are unchanged.
- 8ca608c: The GPU capture path keeps a page of live views under the capture cliff. Chrome Canary 158 respelled HTML-in-Canvas and every capture threw; the canvas now says `content="drawable"` as well as `layoutsubtree`, each view carries `drawable`, and the capture call's destination shape is found on the first call. Capture costs about 0.22 ms a view on that build, so retaking every live view every frame held 42, 21, 10 and 6 fps at 64, 128, 256 and 512 views (median of three runs). A live view is now retaken only when the `paint` event's `changedElements` says it changed, a view off the canvas is neither taken nor drawn, a frame spends at most `CAPTURE_BUDGET` (32) retakes, and a view that keeps changing faster than that is handed to the DOM path and drawn at the same transform under the canvas. The discography holds 417 fps with 512 live views moving every frame, and 125 with the processor at a quarter speed, and `verify-scale` holds it at 256 and 512. `attachGpu()` from `@graview/render/gpu` is the capture path as a Scene's `attachRenderer`; the discography opts in with `?gpu=1`. The uniforms of every view go up in one write, and geometry is reported only for what moved, once a crowd stops.
  
  Compatibility: no surface changes. New on `@graview/render`: `CAPTURE_BUDGET`, `PlanOptions.changed` and `.captureBudget`, `PlannedView.dom`, `FramePlan.deferred` and `.culled`, and a `viewId` on each of `FramePlan.placements`; `planFrame` no longer draws a view wholly off the canvas. New on `@graview/render/gpu`: `attachGpu`, `AttachGpuOptions`, `GpuScene`, `CompositedFrame`, `markDrawable`, `changedElementsOf`, `Compositor.paint`, and `CompositorOptions.captureBudget` and `.transparent`; `Compositor.render` takes the changed elements and returns a `CompositedFrame`. `SceneProps.attachRenderer`'s argument gains `drawOnDom`.
- eb3bdb7: A right-click on the pages opens the scene's context menu. It was the scene's alone, so on a list, a record's page or a picture's page a right-click met the browser's menu and the acts were a scroll away. It is the same menu now — the same pane, the same acts `@graview/tools` derives, narrowed by the seat, with what is withheld said the way the scene says it — opened on what the gesture landed on: a list's row, a record's page, a card or a link to a record, a lens's mark, all about that record, with "Open", "Open in a new tab" and "Show in the scene" beside its acts; a value on a record's page, with "Change “Due”" first, which opens that value's own edit in place; a picture's ground, about its place, headed with its title and offering what its kind offers ("Add a task"); and the page's own ground, with the list's kind's acts and Find. Shift+F10 and the context-menu key open it on what has the keyboard, and a finger resting on the page opens it on a phone (on a list that chooses, resting on a row still chooses it). The keyboard goes into the menu and back where it was opened; Escape closes it.
  
  The browser keeps its own menu in a text field or editable text, over text somebody selected, and whenever Shift is held with the right-click — the way to the browser's "Open link in new tab", which the menu also offers itself. A design's own value takes part by carrying `data-graview-field` beside `data-graview-editable`, and its own row by being a link to the record or carrying `data-graview-record`.
  
  A host adds a section of its own to the menu on either face: `menuSections` on `GraviewProvider`, on `embed()` and on the pages' context, each a function told what the menu was opened on (`MenuTarget`: `face`, `on`, `about`, `field`, `place`, `href`, `element`) that answers a `MenuSection` — rows (`items`: `{ id, label, run, hint? }`) or what it draws itself (`render(close)`), before the acts (`at: "start"`) or after them — or nothing. A face adds its own with `MenuSections` from `@graview/react/drawing`. `graview-desk` teaches the seam, and `graview-lists` how a design's own rows and values take part. The menu and its pane stay off a page's first load: they are fetched when the page is first idle, or at the first right-click, and a hosted page's first load carries nothing more for them. The embed's pages face alone carries 3.7 KB more in all (the menu's pane, now fetched there too), every face 0.5 KB and the embed with the studio handed in 5.0 KB, raised in `scripts/budget-raises/the-pages-open-the-scenes-context-menu-*.json`.
  
  Compatibility: no surface changes. New on the provider, `embed()` and `PageContext`: `menuSections` (the context menu's section seam). New on `PointerMenu`: `about`, `face`, `field`, `place`, `href`, `title` and `returnTo`, all optional. `Inspector` takes `openActs`. The `acts` popover is drawn on the pages too.
- 489ff27: The scene's foot keeps its controls clear of the ask field, and one sign at the edge never stands on another. On a phone the ask field runs the foot's whole width, and the zoom (−, its level, + and "From above") stood under it, covered; the zoom and the signs along the foot now stand above it. Along the foot a sign was spaced 36 pixels from the last, however long its name; where more districts lay past an edge than it had room for, the last were all held at its end, one on another, so "← Plots" stood on "← Gardeners"; and the foot's far end is the zoom's. Each sign stands past the one before by its own length, and one with no room left on its edge is not drawn: its district is still panned to and listed with the folded ones. And what a chosen record's link says where it lands steps back onto the ground at the screen's edge: on a phone seedbed's "what it grows, year by year" ran past it.
  
  Compatibility: no surface changes.
- Updated dependencies [6cbecc0]
- Updated dependencies [6862f3a]
- Updated dependencies [ed2a75d]
- Updated dependencies [6862f3a]
- Updated dependencies [4feaed1]
- Updated dependencies [6862f3a]
- Updated dependencies [e46f304]
- Updated dependencies [489ff27]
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
- Updated dependencies [6cbecc0]
- Updated dependencies [e46f304]
- Updated dependencies [5b8ac1f]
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
- Updated dependencies [c3e789b]
  - @graview/core@0.1.30
  - @graview/layout@0.1.30
  - @graview/tools@0.1.30
  - @graview/render@0.1.30

## 0.1.29

### Patch Changes

- 362ed4e: A relation's caption stands over its own run of the band again. Measuring a chip of the band as the chip, so a tie ends on it, also moved the captions: a chip sits lower in its slot than a card of several in the same row, so the two read as different rows and "their songs" stood over the "+more" card at the far right while "the songs they produced" hung inside its chip's slot. Captions are placed by the slot the layout made each row of, and ties still end on the chip; `verify scale` holds `theBandReads` again.
  
  Compatibility: no surface changes.
- 7966f5d: A change says what it was based on, and a link made less than sure is drawn as such until a person keeps it (FR-172). An author said who moved and nothing said why one change was made or how sure its maker was, so a background actor that links and prunes on its own ("Graview, tidying") could not show its reasons or be told apart from a person's work. An op may now carry `lineage: { basis, confidence?, model? }` — given as `ApplyOptions.lineage` to `apply`, `applyAll`, `applyPrimitives` and `undo`, or on an `AppendOp` — checked before anything is kept (a basis of 1–500 characters, a confidence from 0 to 1, a model of 1–120) and kept in the log, on the batch and on the wire. On the op rather than its author, because an author is the same for every change a seat makes and a basis is this change's own. It is said where the change is: "based on “both name 12 Harbor Street” · 60% sure · jev-1" on a record page's history line and in the scene's recent changes, and a record page says what the record was made on. A link whose making op was less than sure, by anyone but a person, is provisional: the scene draws it in short dashes and quieter, its basis on hover and in its acts when it is pressed or long-pressed, and a record page marks it "unsure", the mark saying the basis and offering "Keep this link". Keeping it is `keep-link` (`KEEP_LINK`), an act every store answers to and no list offers, which takes the link away and puts it back as the person's op; any person's op that takes the link away does too, and undoing the keep makes it provisional again. An undo of a change with a lineage keeps it as `undoneLineage`, so a host can read "do not make this again" — a merge (FR-173) as much as a link. `@graview/core/provenance` is the one answer every face and host reads — `linkProvenance(store, edge)`, `isProvisional`, `provisionalLinks`, `provenanceWords` — fetched with what draws a link, so the hosted page's first load stays under its budget. Nothing in the framework decides what to link.
  
  Compatibility: ops gain two optional fields, `lineage` and `undoneLineage`, additive within op format 1: an op without them reads and folds as before, and a build that predates them keeps them on an op it receives. `Batch` gains an optional `lineage`. The wire's `call` and `undo`, on the socket and over `POST /graview/ops`, may carry `lineage`; a change whose lineage is not one is refused as `invalid`, and a server that predates it ignores the field. Every store answers to `keep-link` (`{ kind, from, to }`), which no list of acts — `allMutations`, `permittedMutations`, an agent's tools — offers; an app that declares its own `keep-link` keeps it. Stored formats, the document format, check finding codes and derived tool names and input schemas are unchanged. `capabilities().shipped` gains FR-172. What a host does: a background actor passes `lineage` with each change it makes, reads `linkProvenance` or `provisionalLinks` for what a person has not yet kept, and reads an undo's `undoneLineage` for what a person declined.
- 6764d85: A district's "⚠ 3" on the map is a control. It was dead text: the name card said a district had problems and nothing on the map said which. It is a button now, a fingertip tall, named for what it opens ("3 problems in Tasks"), and its hover says the first problem in the rule's own sentence. Pressed, or Enter or Space on it, it chooses the district and brings its problems up at the head of the panel beside the map (the sheet on a phone): the bar's own rows, each in the words the problems list uses, with the number of ways to fix it, and a press that chooses the record it names and opens its acts — the repairs lead. The count is the bar's source, the broken rules that name one of the district's records, so the card, the panel and the bar never say two things; the records they name are outlined on the map while the panel is open, and the keyboard goes back to the count when the panel is put away, never to the page. A district's member count is a plain number everywhere — it says "36 rooms" on hover — and is never painted as the warning: the flat district cards on the ground and a group's header used to show "⚠ 36" on a district with one problem, because some member was flagged. They say "36" and, apart from it, the same "⚠ 1" button, which from the ground rises to the map with the problems open. A row's "+n" says what it is on hover. The panel's problems section has a proper heading with a visible focus, and a problem's sentence is said once, with how many ways to fix it beneath.
  
  A district's name is not moved by hand from altitude. The city is laid out by the data and a name stands under its own plot; a drag that starts on a name is the ground's own gesture, the one empty ground makes, and pans the city, plot and name together; it writes no pin. The name is still pressed to choose it and double-pressed to go in. A `pin.kind:<kind>` an old bookmark carries is ignored from altitude, and no plot wears the pinned curb for one. A record's card is still moved by hand, and a district's pin on the ground is as it was.
  
  The panel beside the map floats over it: a surface inset from the right edge, the top (under the bar) and the foot by the app's gap, with the app's radius on every corner, its own edge and the real elevation, rather than a column running flush to the picture's edges. What it holds is clipped to the radius. The city is still laid out in the room left of it — `--graview-dock` is now the panel's width and the gap on each side of it, and a phone's `--graview-sheet` its height, the gap and the safe-area inset — so no district, name or control stands under it.
  
  The scene is painted the whole picture, and the panel floats over it. The ground, grid, depth and tint run under the panel and show in the gap around it, rather than ending where the panel begins: the scene's box is no longer narrowed by `--graview-dock` or shortened by `--graview-sheet`. What the panel takes from the map is the city's fit and the camera's reach — `LayoutOptions.dock` fits the city in what is left, `Layout.visible` is the part the reader sees (the camera's bounds, the edge signs and the zoom's center are for it), and the zoom control, the edge signs and Up and the Key keep clear of the panel. Pointers over the gap belong to the scene; over the panel, to the panel.
  
  Compatibility: additive. A district card's problem count is a button where it was a span; nothing a host wrote reaches it. A district's pin is ignored from altitude, which moves a district a bookmark had placed back under its plot.
- a5c260f: A hosted page loads thirteen chunks before it draws where it loaded twenty-three, and 7.6 KB less (5.0 KB gzipped), so the round's money formats have room after its repeating dates and field-level sight. A bundler splits what a page loads first by which of its doors (each part fetched with `import()`) reach each file, so the frame's files were spread over twenty-three chunks, each with its own list of names in and out and each compressed alone. Every door in `@graview/core`, `@graview/react` and `@graview/primitives` now imports the barrel the page drew first (`@graview/core`, `@graview/react/provider`, `@graview/primitives/frame`) for nothing but that, which makes the files every door reaches one set and costs a door nothing at run time. What draws a notice is fetched with the first notice and prefetched once the page is idle (`notice-stacks.tsx`); the board and the two live regions that say each notice aloud stay up front, so a notice is said at once, and `fetchNotices()` fetches it at will (the embed's `preload` does). What only fetched faces say or do left the barrels a page imports: `edgeWords` and `valueWords` for `@graview/core/words`, and a face's moves (`withShown`, `withQuery`, `withoutSearch`, `withPast`, `withPan`, `withPin`, `edgeSelectionId`) for a new `@graview/layout/view-moves`. Built as Cloud builds it over the vendors document, the page that compiles its document goes from 549 727 bytes (192 368 gzipped) to 541 994 (187 254), and the page handed a compiled app from 507 528 (177 639) to 499 794 (172 530). Their budgets fall to keep about 8 KB of room (3.5 KB gzipped): 537.5 KB (186.4 gzipped) from 538.0 (188.0), and 496.0 KB (172.0 gzipped) from 497.5 (173.5). No face loses anything: the pages face alone is 3.4 KB less, and every face fetched together 4.4 KB less.
  
  Compatibility: BREAKING imports. `edgeWords` and `valueWords` move from `@graview/core` to `@graview/core/words`; `withShown`, `withQuery`, `withoutSearch`, `withPast`, `withPan`, `withPin` and `edgeSelectionId` move from `@graview/layout` and `@graview/layout/view` to `@graview/layout/view-moves`; `FOOT_MOVED`, `FOOT_OBSTACLES`, `NARROW_PICTURE`, `placeAtTheFoot` and `placeAtTheTop` leave `@graview/primitives/frame` (still on `@graview/primitives` and `@graview/primitives/pages`). `withoutMoves` stays on `@graview/layout/view`. New: `@graview/layout/view-moves`, and `fetchNotices` from `@graview/primitives`, `/frame` and `/pages`. Ops, stored formats, the document format, the compiled format, check finding codes and derived tool names and input schemas are unchanged. What Graview Cloud does: import those names from their new entries; its shell built from these sources loads about 7.5 KB less before the app draws.
- 3accacb: A kind opens to something useful. Gone into, a district the app drew no picture of — "open", a double press, `#focus=aggregate:<kind>` — drew six chips and "+30 more" in a box floating in an empty field, under a "⚠ 36" that was the number of rooms in the warning tone: nothing said what the records were, what was wrong with them or what to do. It opens now to the kind's stop, in the box a lens fills, derived from the declaration and the records. Its head says the plural, how many and what they are, and offers the kind's creating act first ("Add a room"), asked in place, with the rest behind "Acts…". Under it, only where there is something to say: how many are overdue or due in the next seven days on its due date, each a press that narrows the list; its problems counted by the rule that found them ("1 problem in rooms: A workshop fits its room"), each opening the bar's own rows and their repairs, and "Show only the rooms with a problem"; and what was added or changed since this reader last looked. Then the picture its data chooses: a board by its main choice (the lifecycle's field, or one called status, stage, state or phase) up to 300 records; a calendar on its main date where today's month holds records a fortnight long or less; otherwise a table of the kind's glance and its relations, read as the far records' names, an empty value said as a quiet dash ("none" to a screen reader), 50 rows at a time with "Show 50 more". Each row is its record to the scene, as a record is anywhere: pressed, it is chosen; right-clicked, long-pressed or given the menu key, its acts open; its name goes to it and its "⋯", drawn with an edge at rest, opens the same acts. Opened from altitude — a double press on its district, or Enter on it chosen — a kind with no picture opens to its stop in the panel beside the map a lens opens in, taking the place of a lens or another kind's stop already open there (one panel at a time; with a lens open it used to open behind it), its district shut on the map; the address says so, the keyboard lands on its heading, and Back returns to what was open. The other shape is one press away, the stop says the picture is derived from the declaration, and "Keep as a lens" keeps it as the seat keeps a view it drew (`add-lens`). The stop is a region named by its heading, a real table on a desk and rows of words in a narrow box, with 44-pixel targets under a finger and nothing scrolling sideways; it is fetched when a district is first gone into, so a page that never opens one carries a door of about a hundred bytes. `@graview/tools/draft` gains `recipeDraft(recipe, options)`, a draft from a recipe with no ask, titled and judged as an asked-for one ("Every room" for a plain list). The graview-lists skill says what a kind opens to and what to declare first, and `pnpm verify kind-stop` walks every example's kinds with no picture at a desk and a phone, light and dark.
  
  Compatibility: from altitude, opening a district with no picture now focuses it (`#overview=1&focus=aggregate:<kind>`) and draws its stop in `[data-testid="lens-panel"]`, where it used to choose it (`sel=kind:<kind>`, the district panel), which a single press still does; `LayoutOptions.besideTheMap` (set by the scene where a panel is drawn) keeps a focused group's district shut and stamps nothing in the city's middle. A view an app registers for a kind at many × full replaces the stop as before; the framework's default for that cell is now the stop, fetched lazily, drawing the old list until it arrives. New test ids are `kind-stop`, `kind-stop-primary`, `kind-stop-acts`, `kind-stop-problems`, `kind-stop-as-<shape>`, `kind-stop-keep`, `kind-stop-table`, `kind-stop-row-go`, `kind-stop-row-acts`, `kind-stop-more` and the arranging line `kind-arrange-*`, and the table's rows carry `data-graview-pick` as a record's mark does; `@graview/tools/draft` adds `recipeDraft`. The embed's every-face budget is raised by the stop's chunk (`scripts/budget-raises/a-kind-opens-to-something-useful-every-face.json`); the hosted page's up-front budget is unchanged.
- 3cd624d: A lens is listed once, however many kinds it draws. The program's scene bar read "The whole thing · What the talks are about · The timetable · The timetable · A dozen workshops": its one calendar over talks and workshops was registered on each kind, so that either district goes in to it, and every list of places took each registration for a picture of its own. A place now says when it is one picture over several kinds (`Place.over`, given by `ViewMeta.over`, which `registerDeclaredLenses` sets from the lens's bindings), and every list reads it through `onePerPicture`: the scene's bar and its tabs, the Pages bar and its More, the gallery and the pictures' page, Find and `search_graph`, the seat's places, `placesOf` and `placesFrom`, `graview describe`, and the slugs a guest view may link to. A district of either kind still goes in to it, the tab is pressed from either, and choosing it keeps the district in focus when it is one of its kinds. Its page is at `/places/<as>` alone and draws every kind it is over, with each kind's list beside it. Two different lenses that share a title on different kinds are another matter: `graview check` warns `lens-title-repeated`, and the bars and the gallery say whose — "The timetable · talks" (`placeLabel`).
  
  Compatibility: `placesOf` and `placesFrom` list a picture over several kinds once, under the first of its kinds in the arrangement's order, with a new optional `over` naming every kind it is over; its `address` is `/places/<as>` and its `stop` `#view=<as>`, where before each kind had an entry at `/places/<as>?of=<plural>` (those addresses still open the picture). `describe_place` takes the one slug as before. A search's place hit for such a picture comes once. `Place`, `ViewMeta` and `ViewRegistration` gain an optional `over`; `onePerPicture`, `samePicture` and `placeLabel` are new exports of `@graview/core`, and `sharesItsName` no longer counts a picture's own other kinds. Check gains the warning `lens-title-repeated`. Stored formats, the document format and derived tool names and input schemas are unchanged.
  
  The embed's budgets are raised by what this adds (`scripts/budget-raises/a-lens-is-listed-once-*.json`): the pages face alone 617 / 260 bytes, every face 1,325 / 529, the embed with the studio handed in 1,312 / 529, and the guest host on the open kit 77 / 43, minified / gzipped. A hosted page's first load holds to its budget unraised.
- 774d39c: The map from altitude reads, and says where things stand (Roadmap f-map-readable, f-map-shows-state). `cityMap` lays the districts out by how the kinds relate: each kind one column past the furthest kind it points at, so the map reads upstream to downstream, left to right — People, Sessions, Questions, Findings, Opportunities, Actions — with the kinds of a column one above the other near what they point at, a cycle broken where the walk meets it, and a kind tied to nothing in a margin under the rest. Turned upright (`upright`), the same map reads top to bottom, which is how a window taller than it is wide draws it. A plot is two cells a side, or three past four records, so the biggest kind no longer takes the map; blocks are four cells apart (`BLOCK`, was five) and the largest side is three (`MAX_SIDE`, was four).
  
  On open the whole city fits the window — what is left of it beside a panel docked by the map — clear of the bar's corner controls and the zoom: the cell is the largest at which every plot and the name under it stand inside the room, and the names keep a fixed size on the screen whatever the zoom. Under each district is its name, its count and how many have a problem, on a solid backing — and, for a kind with a status, a bar of where its records stand ("9 open · 8 doing · 14 done", the words where a segment has room and always on hover). Where two names would collide the less pressing one says less (`LayoutNode.nameplate`: whole, short, over or beside its plot, or nothing until the camera comes closer); the most pressing is always said whole, over the edge of a neighbor's ground if it must, and a chosen record's link labels are placed clear of every name. Counts are said in the app's locale (`numberAsRead`). The lens names left the district: they are in the bar, and come up under the name when the district is hovered or focused. The marks nobody could explain are gone or said: the ◆ after a count and the open chevron's dot are gone from the map, "1 of 17 tied" is not said there, "moved ×" says "Reset view", the altitude control says "Close the map" (its name says where it lands), and the Key opens with what each mark on a block means. "From above", beside the zoom, sees the same ground from straight overhead (`tilt`, `TOP_DOWN`), kept in the browser.
  
  A district's blocks stand in rows by its kind's main choice field — its lifecycle's, else one called status, stage, state or phase — one row per value in declared order (`districtState`, `districtBlocks`): done lies flat and pale, waiting stands gray, active stands darker and taller, and a row cut for room says `+n` where it begins, never under the name. Color carries state, not kind: plots and blocks are the ground's own ink, and the strong colors are a problem or a record past its due date, lit; one somebody else changed since you last left the page, aglow; your own, rimmed. Coming down, the blocks say their records' names. The ground of the city — its plots, blocks, roads and their rules — is fetched the first time the scene rises (`plots.tsx`), with the bar of states and the Key's legend, so a page that never rises carries none of it.
  
  The layout no longer stands a billboard on a plot for a focused kind with a named picture — that picture opens in the panel beside the map — so a focused kind's district keeps all its ground. `@graview/core/city` is a new entry: the map alone (`cityMap`, `districtState`, `toIso`, `sideFor`, `BLOCK`, `MAX_SIDE`, `TILTED`, `TOP_DOWN` and the rest of what lays a city out), which the scene lays out with before it draws; `@graview/core/scene` keeps everything it had and adds `districtState`, `districtBlocks`, `TIER_HEIGHT`, `TILTED` and `TOP_DOWN`. `toIso` takes a tilt. A fitted thumbnail's district fills its whole block.
  
  Compatibility: the map moves. Every kind not hand-laid stands on a new plot, sides cap at three and blocks are four cells apart, so a thumbnail of an app (`sceneThumbnail`, `sceneDistricts`) draws a different picture and two plots declared five cells apart now leave a cell more street between them; a declared `plot` is still used verbatim. `@graview/core/city` is additive. `placeCity` takes the canvas and its insets, no longer a card base. `LayoutOptions.screenHeight` and `SCREEN_LEASH_CELLS` are removed with the billboard.
- dedefed: A near word finds the record, and says it is near (the Roadmap's f-semantic-search). A typo or another form of a word found nothing, and "the florist" did not find Bloom & Co, tagged flowers. Now, when the words find fewer than five records exactly, `search` (`@graview/core/search`) adds the records a near word finds, ranked after every exact hit: one slip in a word of 4–7 letters or two in a longer one ("tulpis" finds Tulips Galore, "flowr" the start of "flowers"), or another form of the word — a plural, -ing, -ed ("planting" finds "planted"). No model is asked for that, and it is fetched with Find as the matcher is: a near pass over 8,000–12,000 records adds a few milliseconds to a keystroke (6–16 ms in all on the gauntlet's and the discography's records). A host may give a ranker for what no spelling finds — `HostAi.near`, or `rank` on `search` — handed the words and only the records the seat may see, answering scores (0–1) and the record's word that was near; Find shows the exact hits at once and the ranker's when they arrive. Find's row for a near hit reads "Near “florist” — tags: flowers", the count says how many are near, and `search_graph` answers `near: true` with `why.matched`, so an agent knows it was not what it asked for. Going to a record by name and the conversation's "things called …" stay exact.
  
  Compatibility: a search's answer may now include near hits — a node hit's optional `near: true`, a `why` with `strength: "near"` and optional `asked`, `matched` and `by` (`"spelling"`, `"stem"`, `"meaning"`), and `SearchResult.later` when a ranker was asked; `search` takes `near` (false for exact hits only) and `rank`. `search_graph`'s name and input schema are unchanged; its description says what a near hit is, so a seat's tool-surface hash moves, and its answer may hold hits with `near: true`. `HostAi` gains `near`, `createToolRuntime` and `createMcpHttpHandler` take `near`, and `@graview/core` exports the types `NearBy`, `NearCandidate`, `NearScore` and `SearchRanker`. A ranker is handed only records the seat sees, past the kinds searched, the horizon and the conditions, so a hidden record's text never reaches a host's model (docs/stability.md). Ops, stored formats, the wire and the document format are unchanged. The hosted page's first load grows by 121 B (70 B gzipped), the provider waiting for a ranker's answer, within its budget; the pages face, every face and the embed with the studio handed in are raised by the near matcher's measured size (`scripts/budget-raises/a-near-word-finds-the-record-*.json`).
- 11deba2: A host's ranker's word reaches an agent as the host's, and Find asks the ranker only once the typing pauses. The record's word a ranker says a near hit matched ("flowers") was handed to an agent as it came, at any length, as though the app had said it; a ranker that is a model can be steered by what it reads, so `search_graph` now marks it as words somebody else said — `why.matched` is `{ untrusted: true, authoredBy: "the host's ranker", text }`, the shape record text another seat wrote already takes — and a hit keeps at most 80 characters of it (`MATCHED_MOST` on `@graview/core/search`). Find searched on every keystroke and asked the host each time, so "florist" typed a letter at a time asked a model seven times for words nobody would see the answer to; it now waits 300 ms after a keystroke, and an ask a later keystroke overtook answers nothing without reaching the host.
  
  Compatibility: `search_graph`'s name and input schema are unchanged; on a near hit found by a host's ranker (`why.by: "meaning"`), `why.matched` is now an untrusted-text object rather than a string, and on every surface it is cut to 80 characters. Hits found by spelling or stem are unchanged. Ops, stored formats, the wire and the document format are unchanged. docs/stability.md says it beside near hits.
- a4cfcdc: A chosen record's link line ends on the far record, or on its district, and nowhere else. A task opened on the map shows the list it is on as a chip inside its own card; the line took that chip for the far end and ran from the card to itself, bowing out of the card's lower edge to end on empty ground. The chips inside a chosen record's own card are no longer a far end, so the line reaches the list's building (or, if the list is not drawn on its own, runs dashed into its district with a count). `verify-lines` now asks it of a task chosen from altitude: every record-link line's end lies on a building or a district's ground outside the chosen card.
  
  On the ground the same rule holds. A record chosen draws its own links and nothing else: a connector that does not touch it is not drawn, rather than drawn dimmed, and each tie it draws says its relation at its far end in its kind's words, with a count where the far end is a district standing in for records the ground does not draw one by one ("what it is about: 2 topics"). Nothing chosen draws no tie. `verify-lines` asks both on the Program app's timetable, light, dark and on a phone: no record-level line with nothing chosen, and with one chosen as many lines as links said, none twice, none ending on nothing, none left once it is put down. The every-face budget is raised by 1_020 / 315 bytes (scripts/budget-raises/a-record-link-ends-on-the-far-record-every-face.json).
  
  Compatibility: no surface changes.
- 3b06199: A record can link another app, and the host says what that app is called (FR-171). A relation's `to` names kinds inside one document, so a scenario in one app could not point at a house in another. The first step is a field: `{ "type": "app-link" }` in a document, `appLinkField()` in a declaration, holding another app's address — `@owner/app`, an id its host knows it by, or an absolute http(s) address, at most 500 characters (`isAppAddress`). The store refuses anything else as `invalid`, `editDocument`'s `add-field` and `retype-field` take the type, a migration keeps a value that is an address and clears one that is not, a spreadsheet's cell is read as one or refused in words (FR-177), `graview types` writes it as a string said to be another app's address, a form asks for it with "@owner/app or https://…" as its placeholder, and an act's tool schema gives it the address's `pattern` and `"x-graview-app-link": true` so an agent sets an address rather than a name. A host hands `resolveApp(address, viewer)` to `mount`, `<Embed>`, `GraviewProvider` or the routed face's context, answering `{ name, icon?, headline?, href }`, `{ denied: true }` or `null`: the field draws as that app's icon, name and home headline, linked to `href`, on a record's page and in the scene's record panel, and as its icon and name on a list's row and a document card's field block. A viewer the host refuses sees "linked app (no access)" and nothing of the app. Without a resolver, or where the host knows no such app, the address is drawn as it is kept, a link only when it is an absolute http(s) address. The host is asked once per address and viewer, however many records link it, and a throw is taken as `null`. Where an act may write the field, a "Change" control beside the link edits the address. What draws it is a chunk fetched with the first app-link drawn: a hosted page's first load is 509 bytes larger (557 327 bytes over the vendors document, 556 818 on main), 501 handed a compiled app, and the scene before it draws 1 647, all under their budgets; the embed's pages face carries 1 884 / 1 607 bytes more minified / gzipped, every face 7 001 / 3 726, each raised by a file of its own. A relation whose `to` is another app's kind, an expression that walks it and the history of the far value are left for 0.2. `capabilities().shipped` gains FR-171.
  
  Compatibility: additive. The document format gains the field type `app-link`, and `graview-compiled@1` carries it; a build that predates it refuses the type by path, and a page that predates it refuses such a compiled app as `compiled-shape` and compiles the document. `mount`, `<Embed>`, `GraviewProvider` and the routed face's context gain an optional `resolveApp`; `ReadableField` gains `app`, `ScalarField` gains `app`, and a document card's resolved field block gains `app`. A derived tool's input schema for a declaration with no app-link field is unchanged. What a host does: read `capabilities().shipped` for FR-171 before writing an `app-link` field, and pass `resolveApp` to have one drawn as the app rather than as its address.
- 054b011: A tie on the ground is drawn for the record pointed at whatever else is chosen, and a held card keeps its ties on its edge. With another record chosen, moving the mouse onto a chip, or tabbing to one, drew nothing, because a line not touching the chosen record was put away before it was asked whether anybody was pointing at it; pointing at a record, in the band or in the card, now draws its tie and keeps it while the pointer stays, and a card of several in the band that is chosen draws its own. A record's tie to a card of several (a phone's "7 songs") whose songs the record's card names was dropped outright as already drawn; it is kept, waiting to be pointed at like any other the card has said. And while a card was held the lines fell back to the layout's slots: every tie the card had said was drawn at once, and each started on the slot's lower edge, as far below the drawn card as the slot is taller than it (about 40 pixels when the card is given more room). They now stand on what was measured, moved by as far as the hand has moved each card, so the said ties keep waiting and every tie starts on the card's drawn edge. `verify-lines` asks it with the real pointer: on the discography's artist given more room, a chip of the band clicked to choose it, the mouse moved onto another draws and keeps that one's tie, Tab onto a chip draws its tie, and with the card pressed and moved every tie ends on its drawn edge to a pixel. The every-face and studio raises grow by 684 / 247 and 684 / 264 bytes in their files.
  
  Compatibility: no surface changes.
- 332fbeb: A tie on the ground is one line, and a record risen from stands beside the map. With a record in focus, its card over a band of chips under captions ("their songs", "their releases"), each line from the card ran center to center and was clipped wherever it passed a chip or a caption: dashed stubs hanging off the card, stubs with a dot just short of each chip, gaps where it went behind the words. A tie from the card now leaves the card's edge facing the band, drops through the open ground, crosses any row through a gap between its chips and its caption's words, runs along a gutter and arrives on the chip's own edge, in its relation's manner from the Key: one path, crossing nothing. A caption hung over its run is of that run's row, so a road goes round its words, and comes in at the chip's side where the words cover its whole top. Where the card already names the record among its own chips, the card has said the relation, so the tie is drawn for the record a person points at or tabs to, on the card or in the band, or chooses, and not for all of them at rest. A road between two chips of the band, and a tie from a chosen chip to a district on the shelf, take the same gutters from the chip itself rather than from its mention in the card above. A chip is measured as the chip, not the slot it was allotted.
  
  From altitude, a record in focus — risen from by Up or by ctrl+wheel (a trackpad's pinch), zoomed out further with −, reached by Back or by `#focus=<record>&overview=1` — is the record chosen: its card is no longer stamped over the city at a seventeenth of its size; it stands in the panel beside the map (a sheet on a phone) with its name, its acts, its fields (or the kind's own card where the app drew one) and its links, its building stands lit in its district and in sight, and its links are drawn from it whole, clipped only by the districts' names rather than by the plots they stand on. Closing the panel leaves the record, at altitude; "Close the map" returns to the ground with its card. Without a panel beside the map the record still stands in the city's middle. A chosen record is always drawn as a building of its own, ahead of the "+504" of its row. `verify-lines` asks both of the discography's artist at a desk and a phone: every line on the ground is one path whose ends lie on drawings and no stretch of which lies behind or across a chip, a card or a caption, at rest and pointed at; and after each way up the record is in `[data-graview-map-panel]`, nothing of it is drawn over the city and its building is on the map. The every-face budget is raised by 5_734 / 2_053 bytes (scripts/budget-raises/ties-whole-and-records-beside-the-map-every-face.json); the hosted page's first load is unchanged.
  
  Compatibility: no surface changes. `mapChoice` takes `beside` on its view, and with it a record in focus from altitude counts as the record chosen; `LayoutOptions.besideTheMap` now also keeps a focused record out of the city's middle; the record panel carries `data-graview-record-card`.
- ee15ae3: A store hands itself to a watching harness, and the watch reads its words (the ninth walk, W-193 and the hosted page's budget). `@graview/core` worked out the declaration's names, what a seat may not see and who had signed what, and told them to a harness's watch — 2.4 KB that every reader of a hosted page downloaded for a harness's sake, and the room the ninth walk's fixes needed under the hosted page's budget, which is not raised. The store now hands itself over (`__graviewWatch.store`, and `__graviewWatch.seat` with the seat at a surface) and the watch (`scripts/lib/watch.mjs`) reads the same words from it. On the way it learns that a yes or a no a kind words itself is its own word: a hive's `queenSeen`, labeled "Queen" and said "Queen seen" when true, was reported on every page that drew an inspection as a key spoken where the declaration says otherwise.
  
  Compatibility: nothing a person sees, stores or sends changes. `tellTheWatchItsAuthors` is removed from `@graview/core`, and `tellTheWatchWhatIsUnseen(store, principal, from?)` hands the store and the seat to the watch's `seat` rather than computing the words; a page's `globalThis.__graviewWatch` is called with `store` and `seat`, no longer with the names' `learn` nor `unseen`.
- 0b722e4: Days, times and numbers are said in the app's locale, en-US first (FR-178). The eighth walk read "10 Sep 2023" in an app written for the United States: every day was said day first, in an order fixed in code, and no face knew a locale. Now every day, time and figure a person reads is said through `Intl` — a record's facts and its glance, a template's `{due}`, `{due | date}` and a moment's `{at}`, a block's field and figure, a rule's line and a rule's message, a creating act's line, an arrangement's headings ("Week of Aug 24, 2026"), the calendar's titles and labels, a declared timeline's hours, and the seat's lines ("On Thursday, Sep 17: …") — in en-US unless the app says otherwise: "Sep 10, 2023", "3:30 PM", "1,250". A moment (`2023-09-10T15:30`) is said with its time where it was said as it is kept. The app says its locale where it says its currency, `brand.locale` ("en-GB" keeps the day first, "de-DE" writes "1.250"), and a host that knows its reader passes theirs as `locale` on the embed (both faces), `GraviewProvider` and a pages `PageContext`, which wins over the app's. `describeApp` says what the locale makes of a day, a time and a figure; `editDocument`'s `set-brand` and `diffDocuments` say "Days, times, numbers and money are written for de-DE." The framework's own words stay English. `@graview/core` exports `dayAsRead`, `momentAsRead`, `timeAsRead`, `numberAsRead`, `weekdayAsRead`, `dayOfMonthAsRead`, `monthAsRead`, `weekdayName`, `minutesAsRead`, `whenAsRead`, `localeFor`, `sayIn` and `DEFAULT_LOCALE`; each takes an optional locale. `capabilities().shipped` gains FR-178.
  
  Compatibility: ops, stored formats, wire messages, the document format, the compiled format, check finding codes and derived tool schemas are unchanged; `brand.locale` is the key it was, and now says days, times and numbers as well as money. The words a person reads change: a day is said "Aug 28, 2026" where it was said "28 Aug 2026", a moment with its time where it was said as stored, a number in a block or a rule's line with the locale's separators, a week's heading with its day in words, and the seat's day "Thursday, Sep 17" where it was "Thursday 17 Sep". `editDocument`'s sentence for `set-brand`'s `locale` and `diffDocuments`' for a changed locale say "Days, times, numbers and money are written for …"; a changed currency is its own sentence. What a host does: pass the reader's locale as `locale` on `mount`, and match words a test reads in en-US.
- 4c545b7: The city from altitude is laid out along the ground's own axes, and a relation's ribbon runs on the ground: a straight street beside each row of districts, and at most a bend or two between rows.
  
  The map of #263 stood upstream to downstream left to right across the screen, which on the tilted ground is the lattice's diagonal: every row of districts lay across the grain of the ground, so no street could run along one, and a ribbon between two districts of a row had either to climb a large V past the row or zigzag through the gutters behind each district between. Now `cityMap` lays the chain upstream to downstream along one of the lattice's axes — up and to the right on the screen, as a street in an isometric city runs — each kind one place past the furthest kind it points at, the kinds of one place side by side along the other axis, and the kinds tied to nothing in a row of their own parallel to the rest. Districts stand a block and a cell apart along both axes. In a tall window the chain runs down and to the right, folded into bands, where that stands the city larger. The window is still fitted to the whole city, clear of the chrome and of a panel docked beside the map.
  
  A district's name stands under its own plot, whole or short, and nowhere else: over a plot or beside it, it read as the neighbor's. Where names under their districts would meet, the districts stand further apart along the same axes (`cityMap`'s `pitch`), rather than a name moving. Where no spacing says every name inside the window — a phone, whose names are as wide as its city — the camera starts closer, at the spacing and closeness that name them all with the smallest city, and the city runs past the window's edges, with the signs on those edges saying what is there; a district the person chose is kept in sight. On a phone the panel beside the map is a sheet from the foot, and the city is laid out above it rather than under it (`--graview-sheet`), so what was chosen can still be pressed and asked for its acts; a lens's sheet stands at three fifths of the picture.
  
  A ribbon is routed on the lattice (`routeOnTheGround`): along the ground's axes through the gutters, a cell clear of every curb, never across a district; out of the middle of one district's curb square on and into the other's square on; bending only where it must, so a row's ribbons run its street straight; round the districts' name cards, measured where they were drawn — or, where the cards leave no way at all or only a long way round, under them as a street runs under a sign; keeping to the streets by the districts rather than the open ground beyond them. A stretch another ribbon already runs costs less, so relations that can share a street do, and each keeps one lane along the whole of a street, its own width from the next. The ribbons lie under the districts and their buildings, and follow the tilt the city is seen at, from above as from the side. A district chosen that the app has not got lists nothing beside the map. The router rides in the ribbons' own chunk, fetched when the city is first drawn; the embed's every-face budget is raised by 4_783 / 2_256 bytes for it and the phone's closer camera (scripts/budget-raises/ribbons-run-on-the-ground-every-face.json), and a hosted page's first load is no larger.
  
  Compatibility: every district the declaration does not place by hand stands at a new address once (a declared `plot` stands where it always did), so `graview describe`'s map and a scene thumbnail draw the new layout. `cityMap` takes a `pitch` hint and `@graview/core/city` exports `PITCH`; `placeCity` takes `keep`, the kinds whose districts stay in sight. `routeRibbons`, `tileOf` and `crossesAny` give way to `routeOnTheGround` in `@graview/react`'s ribbon module; none was exported from a package entry.
- 2016c5f: A relation's ribbon from altitude takes the short way along the ground between its two districts. It was routed along the lattice's gutters, which in a city laid out left to right drew it as a V — up to the top of the window and back between two districts in one row, or across the whole empty ground between two far apart. Now it runs straight from the corner of one district that faces the other to the corner of the other that faces it when nothing stands between them; along the row's street, just in front of its districts, when others in the row stand between; along the column's street, beside its districts, in one column; and otherwise with one bend, where a column's street meets a row's. Ribbons that share a street lie side by side in it, each its own width apart, a bundle rather than lines drawn over each other, and every run is straight. Ribbons now follow the tilt the city is seen at, from above as from the side (`routeRibbons`, `tileOf`). The router rides in the ribbons' own chunk, fetched when the city is first drawn: the embed's every-face budget is raised by 1_640 / 661 bytes for it (scripts/budget-raises/ribbons-take-the-short-way-every-face.json), and nothing a page loads first is larger.
  
  A district's status bar no longer cuts a narrow segment to "1…": it says a segment's count and value where both fit, its count alone where only that fits, and nothing where not even that does, and its words are on each segment's title.
  
  Compatibility: the scene changes what it draws. `streetPoints`, `curbToCurb` and `ribbonLanes` leave `@graview/react`'s ribbon module for `routeRibbons`, `tileOf` and `crossesAny`; none was exported from a package entry.
- 1b41c2d: Tab passes over a district the floating panel covers, and brings the one it lands on into the part that is seen. The panel beside the map floats over the scene, and the city's fit keeps every district in the part the reader sees, until the reader comes closer: zoomed in, the city runs under the panel, and Tab walked into districts nobody could see, its ring drawn under the panel, while the browser scrolled the scene's own boxes to show what it focused, so the picture slid out from under its camera. Now, as Tab is pressed, a card wholly under the panel (its side on a desk, below its top on a phone) is `inert` for that one press and handed back before anything else happens, so a pointer, a screen reader and the next press find it as it is; a card the keyboard lands on, partly under the panel or past the picture's edge, is brought into the part that is seen by the camera, and what the browser scrolled is put back. verify-navigation holds it at 1440 and 390, closer in with the ground dragged toward the panel. The scene's first load is 1 741 / 604 bytes larger minified / gzipped, in what the scene face fetches; a hosted page's is unchanged.
  
  Compatibility: no surface changes: ops, stored formats, the wire, the declaration and tool schemas are unchanged.
- 8da8189: A hosted page's first load is 31 KB lighter, and a change that spends more of it has to say so (FR-179). Graview Cloud's shell measured 562 KB of its 570, the framework's hosted page 573.8 KB of 579.7, and every release had spent a little of it. A bundler places a whole file in a page's first chunk when the first chunk can reach it and any fetched chunk uses it, so a name a barrel the page imports re-exports rode up front as soon as a face, a form or the seat used it. Those names left the barrels for entries of their own: the matcher (`search`, `actsOn`, `touchWeights`, `parseQuery`, `matchNode`, `fold`, `squeeze`, `strengthOf`, `fragmentOf`, `searchableFields`, `describeSearched`) is `@graview/core/search`, handed to the provider by the scene and the Find box that search (`matchWith`, from `@graview/react/provider`); a record read in words and an argument's shape (`readableFields`, `pageSections`, `isLongText`, `describeNode`, `tellApart`, `argShape`, `describeArg`, `argumentWords`, `failureWords`, `viaSaid`) are `@graview/core/words`; an act's answer to its seat, every place an app has and the order things are made in (`answerSeenBy`, `placesOf`, `placesFrom`, `beginning`) are `@graview/core/seat`; judging the arrangement (`arrangementFindings`) is `@graview/core/check`'s; a card's sizes and a line's estimated width (`rosterRows`, `MARQUEE_WIDTH`, `estimateWidth` and the rest) are `@graview/layout/sizes`; and an address's arrangement is read apart from what a kind can be arranged by. A frame guest's host — `mountGuestView`, `createGuestHost`, `createGuestLimiter`, `readAcross`, `readTheme` and the protocol's constants — is `@graview/guest/host/frame`, and `guestView` fetches it as the view is first drawn, the frame's height held meanwhile, asked for again when it did not arrive. The studio's door, the seat's panel and the lenses were already fetched with the face that draws them; a test now holds each of them, the frame guest's host and the matcher off the first load.
  
  `pnpm verify hosted` measures a hosted page at 556 818 bytes up front (543.8 KB, 187.4 KB gzipped), where main measured 589 206 (575.4 KB, 199.9 KB gzipped): 31.6 KB less, 12.5 KB gzipped. Handed a compiled app (FR-123) it is 515 126 bytes (503.1 KB, 173.1 KB gzipped), where main measured 547 516 (534.7 KB, 185.6 KB gzipped): 31.6 KB less. Before a face draws, with what it fetches as it is drawn, the scene is 876.3 KB and the pages 806.2 KB, each smaller than before. The budgets fall to 554.0 KB (191.5 KB gzipped) and 513.5 KB handed a compiled app (177.5 KB gzipped), which keeps 10 KB of room for the five features landing beside this one (FR-171, FR-172, FR-173, FR-176, FR-178, about 8 KB together), and a base is never edited upward again: a change that spends more files a raise in `scripts/budget-raises/` naming `"a hosted page"` or `"a hosted page handed a compiled app"`, the bytes it adds and the changeset that ships it, and that changeset says the kilobytes it adds up front ("1.2 KB"), or the test and the pull request's changeset check fail. `pnpm verify hosted` says the gzipped weight beside the minified, and docs/hosted-page.md carries both. Fetched all together, every face's chunks are 4 063 / 3 665 bytes more for the chunks the moved files split into, the studio handed in 1 816 / 2 926, the pages face alone 411 more gzipped (2 637 fewer minified), the guest host before a worker 282 / 288 and registering a worker view 223 / 639, each raised by a file of its own. `capabilities().shipped` gains FR-179.
  
  Compatibility: ops, stored formats, the wire, the document and compiled formats, check codes and tool names and schemas are unchanged. Breaking for an import: the names above are no longer exported from `@graview/core`, `@graview/layout/view` or `@graview/guest/host`, and are imported from the entries named (their types — `ReadableField`, `FieldSection`, `ArgShape`, `AppPlace`, `Beginning`, `Hit`, `SearchResult` and the rest — stay where they were). What Graview Cloud does: import `placesOf` from `@graview/core/seat`, and `mountGuestView`, `createGuestHost` or `readTheme` from `@graview/guest/host/frame`, if it uses them; its shell's `guestView` import is unchanged and now carries the frame's host only when a guest view is drawn.
- 2ca4722: From altitude the map draws only the lines that explain what is chosen, and a picture pressed on a district opens beside the map at a size a person reads.
  
  At rest every relation between two districts is one ribbon (`Ribbons`), run along the gutters between the blocks so it crosses no third district, as wide as the links along it, and said in words when pointed at: "146 features → 14 areas, the part it lives in", from the declaring kind's own description. No record has a line of its own. A chosen district keeps only its own relations' ribbons. A chosen record keeps none and draws its own links instead (`RecordLinks`): solid to a record the map draws on its own (its building, or its chip), ending in a dot, and dashed into a district for the records in it the map does not draw one by one, or for a relation that reaches more than six of them; each is labeled at its far end in its kind's words ("the part it lives in: tools", "what this part does: 46 features"), passes under the districts' names, and everything the record does not reach recedes. A link made less than sure (FR-172) stays so in the line the chosen record draws: dotted at the strength the scene draws a provisional link in, its label ending "· unsure" with what it was based on on hover. The connectors and the ties no longer draw at altitude, except for a change that just happened. The Key says the three manners first, and the unsure one at every height, and each relation's swatch is its ribbon at its own width. The roads are gone; `roadBetween` with them, and `streetPoints` moved to the ribbons.
  
  What is chosen from altitude stands in a panel beside the map (`MapPanel`, from `@graview/primitives` and `@graview/primitives/scene`, drawn by the Shell and an embed's scene face): docked at the side on a desk — the city is laid out in the room left, and Up, the Key and the ask field keep clear of it — and a sheet from the foot on a phone. A showing pressed on a district's marquee opens there at full size, in the mode a lens draws a page in, with its name, its count, the kind's description and Open to its own place; the map recedes but for its district, and no line is drawn over it. The billboard that drew the lens at the city's scale on its plot is gone, and the camera no longer flies closer to it. A chosen record lists its links there, a heading per relation in its kind's words, each record a press that chooses it; a chosen district lists its relations with how many each joins, and every record in it; a right-click on a record there, or on one in the lens, opens its acts as it does on the map — the card of chips that floated over the districts ("1 of 14 tied", "close", "+10 more — double-click to go in") is no longer drawn where the panel is. A district's "open", and a double-click on a district with no picture of its own, choose the district where a face says the panel is drawn (`BesideTheMap`, from `@graview/react`); a scene drawn without it, such as the studio's, still opens a district in place. The panel, the ribbons and a record's links are each fetched when first drawn, so a hosted page's first load and its scene before it draws hold to their budgets unraised; the embed's budgets are raised for them (scripts/budget-raises/the-map-draws-only-what-explains-the-choice-*.json): every face by 22_727 / 10_165 bytes, the pages face by 372 / 166 for the district's card asking whether the panel lists it, and the embed with the studio by 609 / 947.
  
  Compatibility: the scene changes what it draws, not any surface a host holds it to. `@graview/react` gains `Ribbons`' and `RecordLinks`' helpers (`mapChoice`, `districtOf`, `ribbonsOf`, `ribbonSentence`, `ribbonWidth`, `RIBBON_WIDTH`, `pickedFrom`) and `BesideTheMap`; `@graview/primitives` gains `MapPanel` and `mapPanelShows`. A selector on `.graview-road`, `[data-graview-screen]` or `.graview-screen-grip` finds nothing now: a relation from altitude is `[data-graview-ribbon]`, a record's link `[data-graview-link]`, and the panel `[data-graview-map-panel]`. `whereIs("screen:<kind>")` answers the district's box, where those looking at the picture now gather.
- dabb97f: The scene draws 45 KB lighter: the inspector's pane, and the seat's tools behind it, are fetched when an act is first wanted rather than with the scene. A hosted page that opens on the scene loaded 902 960 bytes before it drew (881.8 KB, against a ceiling of 884 KB that is never raised), and the features queued behind it needed about 10 KB of that. The scene fetched all of `@graview/tools` with it, though nothing it draws before somebody selects or right-clicks uses more than the deriving of an act: `useAffordances` imported the tools' index, which reaches the seat's whole surface — its tool definitions, the conversation, the providers — and the scene's `Inspector` imported its pane outright. Now `useAffordances` derives from `@graview/tools/derive` alone, and `Inspector` (from `@graview/primitives/scene` and `@graview/primitives`, as before) registers the acts key and draws its pane, a chunk of its own, the moment something is selected or a card's acts are asked for; it fetches the pane when the page is first idle, so a right-click finds it there, says "This card's acts" with "Try again" when it did not arrive, and keeps the pane drawn once drawn, so the keyboard's place is kept as acts come and go. `fetchInspector()` (from `@graview/primitives`) fetches it now, for a host or a test that wants it drawn in the first commit. The scene before it draws is 856 430 bytes (836.4 KB), 46 530 fewer, which leaves 47.6 KB under the ceiling; a hosted page's first load is unchanged (560 397 bytes, 547.3 KB), and the pages face before it draws is 813.4 KB as before. Fetched all together, every face's chunks are 2 281 / 2 226 bytes more for the chunk the pane is now, raised by a file of its own.
  
  Compatibility: unchanged. `Inspector`, `InspectorPlacement` and `ACTS_KEY` are exported where they were; ops, formats, the wire, check codes and tool names and schemas are untouched.
- c1fb0a3: A week opened beside the map draws every shift, and no two record names on a district lie over each other. Pressed on a district's marquee at altitude, a timeline lens (the rota's "The week") opened in the panel as a sliver sixty pixels tall: the day names, half of one hour's label and not one shift, because its grid is placed in percentages of its own box and the panel's body gave it no height. The panel now gives a lens its whole remaining height and draws it as its own place does, as a page rather than a card with a scroll box of its own, so a lens taller than the panel scrolls with the panel and nothing scrolls inside it; and a timeline's grid is never shorter than a readable step per rule, whatever holds it. Coming down on the city, each block wrote its name over itself whatever stood beside it, so a district's names were one smudge: a name is now written only where it has room, the chosen block's first and whole, and the rest wait for the camera to come closer. While the blocks say their names, a district's landmark steps back so its lines no longer strike through them.
  
  Compatibility: no surface changes: ops, stored formats, the wire, the declaration and tool schemas are unchanged.
- fc3b1f2: The week's day heads stand over their own columns, a shift's name never breaks inside a word, the week beside the map marks the shifts a rule names, and no district's name or edge sign stands on another district's showings. The timeline's heads were a row with no gap over columns four pixels apart, so they drifted off their columns, and on a narrow card "MONTUEWEDTHU" ran together with SUN cut off: they now share the grid's gap, and a head that does not fit its column says three letters and then one, measured, with the whole name kept for a screen reader and on hover. Overlapping shifts split a column into lanes narrower than a word, which showed "Monday" sliced to "Monc" at the block's edge; such a name is now said on one line with an ellipsis, whole in the block's title. The lens in the panel beside the map is handed the records the rules name, as its own place is, so a broken shift carries its warning spine there too. And the city keeps every district's name off the showings hanging under the district a lens is open on, saying a name only where it has room, while a sign at the window's edge for a district past it steps along the edge past the showings, or beside them when the edge has no room; a layout's city frame now carries those showings as `showings`, boxes from the top left of their district's card.
  
  Compatibility: additive. A layout's city frame gains `showings`, the boxes a district's showings take; a reader that does not know it ignores it. Ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas are unchanged.
- Updated dependencies [523149b]
- Updated dependencies [7966f5d]
- Updated dependencies [fcf84de]
- Updated dependencies [a43f829]
- Updated dependencies [55ec52b]
- Updated dependencies [6764d85]
- Updated dependencies [dbe0a28]
- Updated dependencies [3f607a8]
- Updated dependencies [42dbfb7]
- Updated dependencies [a5c260f]
- Updated dependencies [3accacb]
- Updated dependencies [3cd624d]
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
- Updated dependencies [1076b0c]
- Updated dependencies [c893321]
- Updated dependencies [332fbeb]
- Updated dependencies [ee15ae3]
- Updated dependencies [ebabbd1]
- Updated dependencies [488aba6]
- Updated dependencies [4dbb23e]
- Updated dependencies [d8dc4c6]
- Updated dependencies [a047696]
- Updated dependencies [b61f093]
- Updated dependencies [0b722e4]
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
- Updated dependencies [7da616c]
- Updated dependencies [fc3b1f2]
  - @graview/core@0.1.29
  - @graview/render@0.1.29
  - @graview/tools@0.1.29
  - @graview/layout@0.1.29

## 0.1.28

### Patch Changes

- Updated dependencies [085670c]
- Updated dependencies [10bac84]
  - @graview/core@0.1.28
  - @graview/layout@0.1.28
  - @graview/render@0.1.28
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
- Updated dependencies [b228859]
- Updated dependencies [af180f4]
- Updated dependencies [b228859]
  - @graview/core@0.1.27
  - @graview/tools@0.1.27
  - @graview/layout@0.1.27
  - @graview/render@0.1.27

## 0.1.26

### Patch Changes

- 26dbe52: A picture or a document is put on a record from the page, through the host's own storage (FR-163). A host hands `mount`, `<Embed>`, `GraviewProvider` or the Shell `files: { upload(file: Blob, name: string): Promise<FileValue>; maxBytes: number; kinds: readonly string[] }` (`HostFiles`), and `PagesApp` takes it in its context; `upload` stores the bytes and answers the value the record keeps. A file field's editor is drawn on every face where the record's values are changed — the scene's record, the routed record page, the routed face's forms and the strip's ask — and a field that holds nothing yet is drawn there too when an act may write it. It takes files picked, a photo taken (`<input capture>`, offered where the pointer is a finger), files dropped and files pasted, several at once for a list. A camera's photograph, and a JPEG or WebP bigger than a page needs, is drawn again in the page no larger than 2,048 pixels before it is sent (`resample`, which `downscale` now uses too); a HEIC the browser can read is sent as a JPEG, one it cannot read is sent as it is where the host takes HEIC and refused in words where it does not. What the host takes is said before anything is sent ("or drop or paste them here · pictures and PDF files, up to 10 MB"), and what it refuses is said in the editor's words: "“big.png” is 14 MB; this host takes files up to 10 MB.", "“quote.pdf” is a PDF file; this host takes pictures.", or the message `upload` threw ("“porch.png” wasn’t kept: the disk is full"). What is kept becomes the ordinary act that sets the field, which the room records and undo takes back, and a list's files may be given a caption, moved earlier and removed. Without `files` the editor says "This host doesn’t take files, so none can be added here." and offers no way to add one.
  
  For development and the harnesses, `@graview/ship/dev` has a door that keeps files in memory and serves them back (`devFiles()`, a Vite plugin, and `devFilesHandler`; `/__graview/files`, same-origin only, never in a build), and `@graview/ship/browser` has `filesAt(url, { maxBytes, kinds })`, the `files` a page hands that sends to such a door, or to a host's route that answers the same. The todo example's tasks take attachments through them under `pnpm dev`. `scripts/verify-files.mjs` drives it on both faces in three engines.
  
  Compatibility: additive. Ops, stored formats, the wire, the document format, the compiled format, check finding codes and tool names and schemas are unchanged by the seam itself. New: `HostFiles` from `@graview/core`; `files` on `FrameOptions` (so `mount` and `<Embed>`), `GraviewProviderProps`, `ShellProps` and `PageContext`; `HostFilesContext` and `useHostFiles` from `@graview/react` and `/provider`; `filesAt` from `@graview/ship` and `/browser`; `devFiles`, `devFilesHandler`, `DEV_FILES_PATH`, `DEV_FILES_KINDS` and `DEV_FILES_MAX_BYTES` from `@graview/ship/dev`. `capabilities().shipped` gains FR-163. What Graview Cloud changes: it passes the `files` its route already answers to `mount`.
- 26dbe52: A record can hold a picture or a document (FR-162). A document's field may be `{"type": "image"}`, `{"type": "file"}`, or a `list` with `"of": "image"` or `"of": "file"`; a declaration says the same with `imageField()` and `fileField()` from `@graview/core` (`photo: imageField().optional()`, `papers: z.array(fileField())`), which `toDocument` writes as those types. The value is what the host stored, `FileValue`: `{ href, name, type, bytes, width?, height?, caption? }`, its `href` a path on the host under its base (`/graview/files/3f9a….jpg`, as Graview Cloud answers, or one relative to the page). A value whose `href` has a scheme of any sort (`javascript:`, `data:`, `https:`), names another host (`//…`), holds a backslash or climbs (`..`, `.`, `%2e`) is refused, by the store, a form, a seat's call and an import alike (`isFileValue`, `safeFileHref`): a record is written by acts, seats and imports as well as by an upload, and a `data:` picture would put the bytes in the log, where they do not belong.
  
  A file field is drawn wherever the record is drawn. On a card in the scene and a row of a list on the routed face, the record's first picture is drawn small; on its page and in the scene's record, its pictures are a gallery, each opening full size in a dialog that gives the keyboard back to the picture it opened from; a document is said by its name, its type and its size, a PDF shown inline and anything else a download. Every picture says what it is: its caption, else its name. A view's blocks gained `{ "image": "photos", "as": "thumb" | "gallery", "label"? }` for a card, a row, a page or a blocks lens; the check refuses one that names no image or file field (`view-image`) and an `as` it does not know (`view-format`). What draws them is fetched with the first file field drawn, never in the first paint.
  
  A file's value is a value like any other: set by an act and said in the history by its names ("Change Fix the roof: photos → porch.jpg, gutter.jpg"), undone, exported and remixed as any field, found by its name and its caption, and written by `graview types` as `FileValue` (or `readonly FileValue[]`). A change that leaves files no record holds says which: removing a record says "Remove Fix the roof and its 3 files", and a migration's plan lists them (`MigrationPlan.files`) and names them in its words. What becomes of the bytes is the host's to decide. An agent's tools describe a file argument as the object it is, and a seat may set one to a value the host gave.
  
  The hosted page carries none of it up front that it did not pay for: 587,604 bytes up front where main is 589,213, and 546,632 handed a compiled app where main is 546,912 (see the changeset that moved the forms and the field reading to entries of their own).
  
  Compatibility: additive. The document format gains the field types `image` and `file`, `of: "image" | "file"` on a list, and the `image` block, within `graview-document@1`; a build that predates them refuses them by path. The compiled format carries such a field within `graview-compiled@1`; a page that predates it refuses the compiled app (`compiled-shape`) and compiles the document, which refuses the type by path. Check finding codes: `view-image` is new, an error only about a block that could not be written before. Tool names are unchanged; the input schema of an `edit-<kind>` (or any act) whose kind has a file field describes it as an object. Ops, stored formats and the wire are unchanged. New: `FileValue`, `imageField`, `fileField`, `isFileValue`, `safeFileHref`, `filesOf`, `isImage`, `fileKindOf` from `@graview/core`; `fileFieldsOf`, `firstPicture` and `fileWords` from `@graview/core/blocks`; `ReadableField.files`; `ArgShape`'s `{ type: "file", image? }` and `FormField`'s `control: "file"`; `MigrationPlan.files`; `Files` from `@graview/primitives` and `/pages`. `capabilities().shipped` gains FR-162. What Graview Cloud changes: nothing until it writes a file field; then it reads `capabilities().shipped` for FR-162 first, and serves each `href` it answers to whoever may read the record.
- Updated dependencies [cf22161]
- Updated dependencies [8b7862d]
- Updated dependencies [26dbe52]
- Updated dependencies [26dbe52]
- Updated dependencies [26dbe52]
  - @graview/tools@0.1.26
  - @graview/core@0.1.26
  - @graview/layout@0.1.26
  - @graview/render@0.1.26

## 0.1.25

### Patch Changes

- 21365f6: An app fills the phone after it turns (FR-165). The embed took the height it was mounted with once, the whole-page Shell was `100vh`, the pages' seat stood in a fixed `100dvh`, and the scene passed over a box reported as nothing; on a phone turned to landscape and back, the app was drawn in the top half of the screen and stayed so, on both faces. `mount(element, { height: "viewport" })` now measures the screen itself: `innerHeight`, read again on `resize`, `orientationchange` and the visual viewport's `resize`, and once more a beat later for the phones that report a turn late. A height in viewport units — `100dvh`, `calc(100svh - 48px)`, the fallback inside a `var()` — is measured the same way, each `vh`, `dvh`, `svh` and `lvh` read as a hundredth of that figure. The Shell's height and the pages' seat follow the same figure (`useViewportHeight`, from `@graview/primitives`, `/frame` and `/pages`), and the scene reads its box again on every `resize`, so a box that comes back from nothing is followed. The on-screen keyboard does not shrink the app: the figure is the layout viewport's, which the keyboard and a pinch leave alone, so a lens is not laid out again for half a screen while somebody types; the browser scrolls the field into view. `capabilities().shipped` gains FR-165.
  
  Compatibility: ops, stored formats, wire messages, the document format, the compiled format, check finding codes and tool names and schemas are unchanged. `mount`'s `height` takes `"viewport"`, and a viewport unit in it is now measured rather than left to the browser.
- Updated dependencies [d0eb455]
- Updated dependencies [21365f6]
- Updated dependencies [21365f6]
  - @graview/core@0.1.25
  - @graview/tools@0.1.25
  - @graview/layout@0.1.25
  - @graview/render@0.1.25

## 0.1.24

### Patch Changes

- 9fe145e: A host's turn knows the app the seat is mounted with, so `describe_place` describes a lens place. Inside `HostAi.turn` the seat built its read tools from the store alone, and the chat's own runtime did the same, so a model asking `describe_place` for a lens or the declared home was told "is not a place this app has": the app never reached the seat. `GraviewProvider` now takes `app` and holds it on its context (`useGraview().app`), inheriting the app of a provider it is drawn inside; `mount` and `<Embed>` pass theirs on both faces, and `PagesApp`'s `context.app` reaches the provider under the pages. The chat hands it to its own tool runtime, to the workbench's agent seat and, as `ChatContext.app`, to a host's turn, whose `describe_place` now answers exactly as the runtime `graview mcp` serves does, for the seat that asked. With `app` given, a provider's reader `settings` default to `app.settings`. `graview create` writes `app` on the provider and on the pages' context. The hosted page carries 132 bytes fewer up front (589 625; 589 757 before), and as many fewer handed a compiled app (547 324; 547 456): the embed now hands the provider each option as given, which the provider's props accept as `undefined`, rather than spreading each one in only when it is set.
  
  Compatibility: ops, stored formats, wire messages, the document format, the compiled format, check finding codes and tool names and schemas are unchanged. New: `app` on `GraviewProviderProps`, `GraviewContextValue`, `PageContext` and `ChatContext`. Changed: `GraviewProviderProps`' `principal`, `seats`, `people`, `memory`, `presenceTtlMs`, `presence`, `brand`, `onKeepLens` and `ai` also accept `undefined`, which means the same as leaving them out. What a host does: one that mounts its own `GraviewProvider` passes `app={yourApp}` (and `app` in `PagesApp`'s context) so its seat and its turn can describe the app's lenses and home; `mount` and `<Embed>` need nothing.
- a6c8da2: A problem opens on its repairs. Pressing a problem under the scene's standing selected what it named and nothing more — the scene's acts are the menu at the pointer, so at altitude, where the record is a cube in a shut district, its repair was on no surface at all, in every example. The press now opens the acts menu under the standing, on the problem's subject, its repairs first. `PointerMenu.on` may be given as `undefined`. (W-179, the eighth walk.)
  
  Compatibility: ops, stored formats, the wire, the document format, the compiled format, check finding codes and tool names and schemas are unchanged.
- 129f2fa: The scene is said in named pieces. `Scene` was one function of 108 callees; what it does is now a hook or a part each named for what it is — the layout's options for the box it has (`useLayoutOptions`, in `scene-options.ts`), the hand's zoom, the billboard's height, the camera, the world laid out at rest and then moved, the steering hand, the first picture as a cut, the scene lending `whereIs`, the pointer reported only while somebody listens, the renderer handed the frame, what just happened resolved onto what is drawn, a card's gestures, the billboard's title bar (`ScreenGrip`) and the zoom in the ground's corner (`ZoomControls`). Nothing a person or a harness sees moves: the same elements, attributes and test ids, in the same order, and the scene face fetched before it draws is 29 bytes smaller (898 008 where it was 898 037).
  
  Compatibility: ops, stored formats, the wire, the declaration and check finding codes, and tool names and input schemas are unchanged; the hosted page's first load is the same to the byte (589 757, and 547 456 handed a compiled app).
- Updated dependencies [6dbad14]
- Updated dependencies [e23f631]
- Updated dependencies [9fe145e]
- Updated dependencies [56f203f]
- Updated dependencies [cfe3b7a]
- Updated dependencies [e23f631]
- Updated dependencies [9fe145e]
- Updated dependencies [108721d]
- Updated dependencies [e23f631]
- Updated dependencies [129f2fa]
- Updated dependencies [5b7e4c8]
- Updated dependencies [b68d1cc]
- Updated dependencies [32c54f1]
- Updated dependencies [56f203f]
- Updated dependencies [e23f631]
- Updated dependencies [8e1f679]
- Updated dependencies [6b60219]
- Updated dependencies [fe08229]
  - @graview/core@0.1.24
  - @graview/tools@0.1.24
  - @graview/layout@0.1.24
  - @graview/render@0.1.24

## 0.1.23

### Patch Changes

- Updated dependencies [8f7e998]
  - @graview/tools@0.1.23
  - @graview/core@0.1.23
  - @graview/layout@0.1.23
  - @graview/render@0.1.23

## 0.1.22

### Patch Changes

- Updated dependencies [9df7ef3]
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
  - @graview/layout@0.1.22
  - @graview/render@0.1.22

## 0.1.21

### Patch Changes

- eaffce3: The places list renders once as it opens (FR-158), and who else is here is on the bar, on both faces and a phone (FR-155). Graview Cloud, after 0.1.20: the bar ranks its places and folds the rest into More, and the row is weighed again whenever its room may change — a face arriving, a count on the standing, a brand's face loading — so a list already open could be drawn again with a new ranking, entries moving between the row and the list under a press already on its way; Playwright said "element is not attached", and on a slow phone a tap did nothing or hit the entry that moved there. While the list is open, the places now stay as they stood when it opened, every entry the element it was; the new ranking comes when it closes. `verify-chrome-quiet` holds an entry from before the open and presses it at once after, on Pages and on the scene, at a desk and on a phone, the scene also reached by the switch from Pages as Cloud reaches it.
  
  Presence was drawn as figures on the scene and nowhere else, so on Pages and on a phone a reader could not tell who was on the app with them, and Cloud stood a stack of its own under the bar. The one bar draws it now, wherever it is drawn — the Shell, the routed face's own bar, an embed's — from the presence the provider already holds: each other person a letter in a circle ringed in their own hue, as the person's own tool is drawn; an agent a letter in a square; three marks on a desk, two on a phone's bar, the rest counted, viewers not signed in among them. Pressed, it lists each by name — "Claude, for Ada" for an agent — and where each one is in the declaration's words (a picture by its title, a record by its label, a kind by its plural, "the whole thing" from above), never an id and nothing this reader may not see; on the scene a name goes where they are, as their figure does. It is a polite status to assistive technology ("Ada Lovelace and 2 viewers are here"), one mark per person however many tabs they have open, and nothing at all when nobody else is here, your own other tabs included. The marks and the list are fetched with the bar's panes once somebody else is here, so a reader alone carries none of it: the hosted page measures 593_425 bytes up front, 88 fewer than before, and the pages face alone 536_675, 118 fewer. `usePopover` takes `"here"` (`here-open`, `here-list`). `verify-who` holds it on the scene, on Pages and at a phone's width, and that the bar draws nobody once the others have gone. `capabilities().shipped` gains FR-155 and FR-158.
  
  Compatibility: ops, stored formats, the document format, the compiled format, wire messages, check finding codes and tool schemas are unchanged; `capabilities().shipped` names two more requirements. What Graview Cloud changes: once it takes this release it can delete `hereStack` in its shell (INTERIM(FR-155)) and its style, which the bar now draws in the bar's own row; and its views harness can press a place it held from before the list opened.
- 25019d4: The overview's address alone is the overview (FR-154). Graview Cloud: the framework wrote the overview at altitude as `/places/overview#overview=1` and read the altitude from the fragment alone. A fragment never reaches a server, so the same address back through any hop — the sign-in door, a stored link, a bookmark, or typed — came back as `/places/overview` and opened the overview descended on nothing: an empty scene whose control said "Up". Now `/places/overview` with no fragment, or with one that says nothing (`#`), opens the overview at altitude, on the Graview's face, under address routing in an embed and on a hosted page, and on any page that keeps its stop in the fragment (`UrlSync`, the whole-page Shell's `syncUrl`). The framework writes the overview at altitude over nothing in particular as the bare `/places/overview`, so the address it writes means the overview by itself: the bar's switch, Back to it, and "The whole thing" among the scene's places (`data-place-path="/places/overview"`). A fragment that says where it stands is read as it says: `#focus=t1` is the scene descended on that record, and `#overview=1&focus=…` the overview over it; a link written before, `/places/overview#overview=1`, still opens the overview and is tidied to the bare address in place, with no step Back would have to undo. Arriving at an address that says something no longer writes `#` and then pushes the stop: the page adopts the address with no entry. New in `@graview/layout/view`: `overviewStop` (the stop the overview's address holds) and `overviewFragment` (the fragment it carries for a view, none at altitude over nothing). `capabilities().shipped` gains FR-154.
  
  A host can delete its interim: Graview Cloud's `restoreOverview` in `packages/client/src/shell.ts`, which put `#overview=1` back on a bare `/places/overview` before the framework read the window, does nothing the framework does not do now.
  
  The hosted page measures 120 bytes more up front (593 498, under its 579.7 KB) and 120 more handed a compiled app (547 895, under its 535.2 KB).
  
  Compatibility: ops, stored formats, wire messages, the document format, the compiled format, check finding codes and tool schemas are unchanged; `capabilities().shipped` gains FR-154. Changed: the overview at altitude is written as `/places/overview` with no fragment where it was `/places/overview#overview=1` (an embed's address bar, the scene's "The whole thing" `data-place-path`); a bare `/places/overview`, or `/places/overview#`, opens on the Graview's face at altitude, whatever face the host names, where it opened the scene descended on nothing. `where()` still reports the overview's stop as `#overview=1`.
- f062004: What the review after 0.1.20 found, mended. A reader on Pages is said where they are on the others' bars (FR-155): the routed face said nothing of its own, so a reader on Pages stood at the scene's last stop on everybody else's bar, or nowhere, and inside an embed the face's own provider and the embed's both said where one tab was, two places by turns. Now the routed face says its page as the stop that page is on the scene — a record, its kind's group, a picture, the overview, nothing for the home, Find or the problems — through the one provider that says it (`sayWhere` on `useGraview()`), so the bar says "On Pay the deposit" for a reader on that task's page, by its label and never its id, and their figure on the scene stands at it. In the list of who is here a kind is said by its plural as the declaration says it, never its name as written, and the status a screen reader hears is written once it is on the page, so the first person to come in is said.
  
  Pages has Activity (FR-152). Once its ten seconds were up the notice that offered a change back went, and a person on Pages with a mouse had no way to the change at all: only ⌘Z, or Activity on the scene. The routed face's bar now draws the scene's Activity — each change with its own way back — fetched with the bar's panes once anything has happened, so a face nobody has changed carries none of it (`BarActivity` on `@graview/primitives/pages`). A popover closed by Escape gives the keyboard to its trigger as it is in the document now, by its `aria-controls`, and again a frame later if it was left on `<body>`, which WebKit did after the bar's Activity. A notice on Pages says a new offer after a change was taken back, where it went on saying "Took back …". On the scene, pressing an offer's Take back left the keyboard on the notice's ×, so every offer after, said in the same place, was held by a keyboard nobody had put there and never went; the keyboard lands on the app's name now, as it lands on the page's title on Pages.
  
  A seat's first act says a broken rule's values (FR-159): the words were fetched by a problems call alone, so an act answered before one said `introduces` and `resolves` without them; the seat's tools now fetch them before any answer, and a preview and an undo answer without the parts a page draws a line with, as an act does. A seat that may not see the records a rule's line reads is told the line over what it sees: a line worked out over the whole graph could name up to three of them, or sum their values, in a problem the seat may see, on Pages and through the seat alike (FR-55); an act's answer to such a seat carries no line. A problem judged before the words arrived is the same problem after (`problemsMoved`, `shapedRules`), so the scene's activity no longer marked every broken rule new once they came. A long text in a line is said as its first 60 characters. A problem row's tooltip is the rule's own sentence only where it wrote one. `role-may-do-nothing` reads an empty `sees` as keeping nothing from anybody, as the store does.
  
  The overview's address tidies a bare `#` too (FR-154): `/places/overview#` opened at altitude and kept its `#`. Under address routing a bare `/places/overview` is the overview at altitude whatever stop the host hands, the address being the source of truth there. The hosted page measures 593_607 bytes up front, 28 more than before, under its 593_612 budget; the pages face alone 535_766, 1_704 more, Activity and who is where among it.
  
  Compatibility: ops, stored formats, wire messages, the document format, the compiled format, check finding codes and tool names and schemas are unchanged. Changed: a presence's `stop` from a tab on Pages is that page's stop on the scene, where it was the scene's last; `violationKey(violation, shaped?)` takes the set `shapedRules(rules)` returns and keys a shaped rule's problem by its rule and record with or without a line; a seat served less than everything reads a problem's line, and its message's values, over what it sees, and no line in an act's answer; `preview_mutation` and `undo_batch` answer without `line`; a rule line says at most 60 characters of a text value; `POPOVERS.activity.drawn` names the embed and Pages too. New: `sayWhere` on the provider's context; `problemsMoved` and `shapedRules` on `@graview/core`; `BarActivity` on `@graview/primitives` and its `/pages`. What Graview Cloud changes: nothing; on Pages a person reaches what changed and takes a change back from the bar, and a reader there is said where they are.
- Updated dependencies [5f2f3aa]
- Updated dependencies [b4ea9b7]
- Updated dependencies [615f368]
- Updated dependencies [eaffce3]
- Updated dependencies [25019d4]
- Updated dependencies [f062004]
- Updated dependencies [6bf435a]
  - @graview/core@0.1.21
  - @graview/layout@0.1.21
  - @graview/tools@0.1.21
  - @graview/render@0.1.21

## 0.1.20

### Patch Changes

- ea77694: A list page leads with its records. On Graview Cloud's "Purchase scenarios", about 400 pixels came before the first record. There was an eyebrow that counted ("◆ 16 PURCHASE SCENARIOS"), then the title, then "Related:" and "See purchase scenarios as:" on lines of their own. Then came "Sort by [as they come ▾]" and "Group by [nothing ▾]" as form-sized selects, and a full-width "Only… ▾". Now the title has the kind's mark beside it. Under it come the declared description and one quiet line: "Related: …" with the kinds as plain links, and "Also as: …" with the kind's pictures. Last is the arranging line, which says the count once: "16 purchase scenarios · Sort ▾ · Group ▾ · Filter ▾". Each word opens a short list in the top layer. A default says nothing; a choice says itself ("Sorted by due date ↓", "Grouped by the list it is on, a month each"). The sort's direction is in the Sort list, in the words its values read in ("Earliest first", "Highest first", "A to Z"). A date group's width is in the Group list. Each condition is shown as words with a × ("Due before 15 Sep 2026 ×"). A condition that is on shows as pressed in the Filter list, and pressing it again takes it off. A date asks for its day inside the list. The keyboard goes into a list at the choice already made, the arrow keys, Home and End move through it, and Escape gives the keyboard back to the word that opened it. Where the line is narrow (a phone) it shows the count and one "Arrange", which holds all three. A list of fewer than eight records is read, not arranged: the line is only its count, unless its address arranged it. "N of M" is said only when something narrowed the list. The first record is now 160–200 px below the bar at 1440, where it was 240–380, and 140–215 px on a phone, where it was 290–440. No select is left for arranging.
  
  The bar's Find narrows the list you are on, an app's own list as well as the derived one ("Narrow tasks…"). A list page no longer draws a second Find box under it.
  
  A declared row keeps the glance. Where a document declared a kind's row as only its title, the list showed bare names. The facts the kind's glance names that the row does not already say now follow it, quietly, on its line. Adding a record is one quiet press at the list's end ("+ Add a deliverable"). It opens the act's form in place with the keyboard in its first field, and Escape puts it away. The form stands open while the list is empty and when the words found nothing and the name is already in it. The end of every page now scrolls clear of the ask field, which used to cover a phone's last row. The field tells the page how much room it takes (`--graview-foot-room`), and the page pads its end by that much.
  
  The bar ranks its places. On the todo app's pages, ten words of equal weight stood on the bar: Home, Lists, Tasks, Rules, Reasons, People, Invitations and three pictures. They gave no sign of what the app is about. Now the primary places stand, in their order and never more than six with Home, and the rest fold into "More". A declaration names the primary places with `pages.primary`: kinds by name or plural, pictures by title. When it names none, every kind stands with its pictures except the ones that support the others: a kind `pages.hide` leaves off the home, a kind of a module drawn only for its keepers (the installation's people and invitations), and a note that points at several kinds and that nothing points at (a reason "about a task or a list"). Connections folds into "More". `graview check` warns on a word that names nothing (`pages-primary-unknown`) and on more names than can stand (`pages-primary-many`). `arrange-pages` takes `primary`. The todo app and the rota declare theirs.
  
  A large list has a way through it. Discography's 479 albums were a bare column of names under an eyebrow ("THE DISCOGRAPHY"), "479 of 479 shown." and a page Find. A list of 40 records or more (`LARGE_LIST`) now opens in an order that means something, unless its address says another. It opens newest first where the kind says when it starts (`fieldRoles.start`), and otherwise by name, and its line says so ("Sorted by released ↓"). Each record is one line with its glance at the line's end. An index of its years, or its letters, runs along one line above the rows, and each entry jumps to its section.
  
  A design draws the same list. `ListPage` (`@graview/pages`) is the derived list page as a building block. A design hands it a kind and what is its own: how the list opens (`opening`), its row (`row`, which gets the record's label, address, problem and glance), whether its rows are cards, flush lines or a grid (`layout`), the sentence under the title (`description`), and `bare` to draw inside the design's own main. The head, the arranging line, the index and adding one come from the framework. The todo app, the rota, Discography and Seedbed's almanac now draw their lists this way. None of them has its own eyebrow, its own "N of M shown." or its own Find any more. Their rows are their own: a task with its tick; a shift with its day, its hour and who has it; an album with whose it is, its year and what it is; a plot as a card. Their pages are on neutral paper, and their names wrap where they used to be cut off. Under the one bar, the almanac draws no rail, since the rail repeated the bar's places and standing.
  
  The bar's Find says "Narrow albums…" where that fits, and "Narrow…" where it would be cut.
  
  Compatibility: ops, stored formats and the wire are unchanged. The document format and `arrange-pages` gain an optional `pages.primary`, and check gains the warning codes `pages-primary-unknown` and `pages-primary-many`. Which places stand on the bar changed. A harness never counted on how many stand, and docs/stability.md's recipe still reaches every place: press `app-place-<key>` if it is visible, else `app-places-open` and the place in `app-places`. The arranging controls changed from selects to buttons:
  - `<prefix>-sort` and `<prefix>-group` are now buttons. Their `value` is still the chosen sort or group, so reading `.value` works as before. `selectOption` no longer does: press the word, then the entry `[data-testid="arrange-list"] [data-value="<key>"]`.
  - `<prefix>-add` ("Filter", which was the "Only…" select) is a button. Its entries are `[data-testid="arrange-list"] [data-value="<key>:<value>"]` (`holds:today`, `price:at-most:25000`, `due:before`), with `aria-pressed` on the ones that are on.
  - New: `<prefix>-count`, `<prefix>-all` (the one "Arrange" on a narrow line), `<prefix>-sort-default`, `<prefix>-group-none`, `<prefix>-direction-asc` and `-desc`, and `<prefix>-bucket-<day|week|month|year|decade>`. The last six are inside the open list.
  - Removed: the `<prefix>-direction` button, which is now a group in the Sort list. `<prefix>-bucket` is now a group in the Group list, not a select. `list-filter-note` is gone: a narrowing by a relation is a `<prefix>-condition` like any other. The eyebrow count is gone.
  - `kind-pictures` reads "Also as:" where it read "See … as:". It sits beside `kind-relations` on one line (`kind-related`), and the relations are plain links without their line marks.
  - `<prefix>-kept` is still "N of M". `<prefix>-condition`, `<prefix>-query`, `<prefix>-ask-day`, `<prefix>-day` and `<prefix>-day-add` keep their names.
  - On a list page the act forms are inside `act-<act>`. Press `act-open-<act>` (or the button named for the act) when `form-<act>` is hidden.
  - The derived face's list draws no query box under a bar. The bar's `nav-find` narrows the list on an app's own list page too.
  - `POPOVERS` gains `arrange` (trigger `arrange-add`, pane `arrange-list`).
  - A large list (40 or more records) opens sorted when its address says nothing: newest first by the kind's `fieldRoles.start`, else by name. It is sectioned under `[data-testid="list-index"]`, with one `list-section` per year or letter, and `data-sectioned` (`year` or `letter`) on `records`. A harness that read a large list's rows in the order they were stored should now pass `?sort=` (empty) to keep that order.
  - The examples' own list pages use `ListPage`, so their `list-*` ids (`list-controls`, `list-query`, `list-sort`, `list-group`, `list-show`, `list-filter`) are now the shared line's `arrange-*` ids. Adding a record there is `act-open-<act>`. The rota's old words (`show=bare`, `group=place|day|none`, `sort=when|name`) are rewritten in place into the shared ones.
  - New in `@graview/pages`: `ListPage`, `ListPageProps`, `ListRowFacts` and `LARGE_LIST`.
  - `ArrangeBarProps` gains `noun`. New: `directionWords`, `ARRANGE_NARROW` and `preloadArrangeLists` (`@graview/primitives`), `ARRANGE_FROM` (`@graview/pages`), and `MOST_STANDING`, `primaryOf` and `supportingKinds` (`@graview/core`). `BarPlace` gains `primary`, and `placesThatStand` takes `primary` and `most`. Removed from `@graview/primitives`' main entry: `roundSteps`. It now lives with the arranging lists, which are fetched the first time one opens.
  - Budgets: over FR-157 and a rule saying its shape, the hosted page goes up 1 258 bytes to 579.5 KB (the bar's ranking), and its budget is 579.7 KB (535.2 KB for a page handed a compiled app). The pages face goes up 5.5 KB (the line, a large list's index and `ListPage`). Every face goes up 14.9 KB, about 8.4 KB of it the arranging lists' own chunk, which is fetched only when a list opens.
  
  For Graview Cloud's harnesses: read the chosen sort or group as before. To choose one, press `arrange-sort`, `arrange-group` or `arrange-add`, then the `data-value` entry in `arrange-list`. At a phone's width, press `arrange-all` first. To add a record from a list, press `act-open-<act>` before filling `form-<act>`.
- 247506b: A rule says its shape. Nick, on Graview Cloud, over a rule line "A scenario keeps the target margin": "we have a lot of 'keeps' throughout this, and it technically makes sense but it's awkward and unfamiliar." A rule written in the rule language has a structure a person can read, so it is now drawn from the declaration rather than from the title around it: the kind's mark and name, then what must hold, in the declaration's own labels and in the symbols a person knows from arithmetic: "◆ Scenario margin ≥ target margin, when plan's price > $0". ≥ ≤ < > = ≠ for comparisons, ∈ for "is one of" (`status == 'open' || status == 'fixing'` reads "status ∈ {open, fixing}"), — for nothing (`present(owner)`, `exists(out('tier'))` and `quote != null` all read "≠ —"), "and", "or" and "not" as words, "number of", "total … of", "days since", a yes/no field as itself ("not done"), and the one assumptions sheet's field said as its own ("target margin"). Broken, the same line carries the record's values, formatted as the declaration says (money in its unit, a fraction as a percent, a day as a person reads it) and the comparison turned the way it actually stands: "A club on Team — margin 44% < target margin 50%", "number of vendors with status = booked 2 > 1", "owner = —". Each symbol has words a screen reader says instead ("margin at least target margin"). The Standing popover's rows, the problems page, a record's problems, the seat's line about where the reader is and `graview describe` say it; the problems page also lists every rule as its shape, with whether it holds. The author's title is the line under it, and the rule's own sentence its hover; a rule that is a function says its sentence, as before.
  
  The words are fetched with what draws a problem. A rule written in the rule language carries what its line is said from as data (`InvariantDefinition.shape`); `@graview/core/lines` says it (`ruleLine`, and `withLines`, which gives each violation its `line`), and the surfaces above fetch it when they draw one, so a page that judges rules on its first load carries none of it: the hosted page measures 78 bytes more up front over FR-157 (592 120, under its 578.4 KB) and 151 more handed a compiled app (546 566, under its 533.8 KB); the pages face alone is 4_635 bytes more (527_000 to 531_700) and every face, every chunk counted, 18_573 more (1_657_000 to 1_675_600), most of it the chunk fetched when a problem is first drawn.
  
  The voice follows. A count of problems is a count of rules: "2 rules broken", "1 rule broken in 3 places" (`brokenWords`), on the standing's name and hover, the problems page and the seat. Seedbed's garden says "Every rule holds", its agreements "holds" and "broken in 1", where they said "The garden keeps its agreements" and "not kept". The `graview-invariant` skill says how a rule is shown and asks for a short title ("Margin above target") or none, not "X keeps Y". And a relation the declaration has no words for, or only its own name, is captioned with an arrow that says which way it points — "→ tier" from the record that declares it, "← part of" from the record it points at — on the scene's tie lines, the panel's groups and a record page's relations, its words kept for a screen reader; declared words stay as they are.
  
  New in `@graview/core`: the `RuleLine`, `RulePart`, `RuleShapeSource` and `FieldFormat` types, `brokenWords`, and the `./lines` entry (`ruleLine`, `withLines`, `ruleLineOf`, `brokenLineOf`, `ruleText`, `ruleSpoken`, `ruleSpacing`, `ruleLineWords`, `problemWords`). In `@graview/primitives`: `RuleLineView`, `RuleParts`, `useLined`, `useRuleLines`, `problemLine` and `problemTitle`; `standingWords` takes the violations rather than their count.
  
  Compatibility: ops, stored formats, the document format, the compiled format, wire messages, check finding codes and tool schemas are unchanged, and a violation's `message` is what it was; `get_node` and `get_violations` answer violations without a `line`. Changed sentences a program may match: the standing's name and hover say "N rules broken — open what is broken, and what would fix it" (or "… in M places") where they said "N problems — …"; the problems page says the count once, "N rules broken" as the quiet line under its title, where an eyebrow over it said "N problems" and the line said "Each rule says what it found, and names what would fix it."; the seat says "N rules broken:" and "Went to the problems. N rules broken: …" where it said "N problems:" and "Went to the problems. N: …"; `graview describe` puts a rule's line after its scope ("scenario-margin over each scenario: margin ≥ target margin, when plan's price > $0 — …"). A relation with no words for its end is captioned "→ key" or "← key" where it was the key alone, and the routed face's map of relations puts "→" before the far kind. What Graview Cloud changes: its documents' rule titles can be shortened or dropped, since the shape now shows ("A scenario keeps the target margin" says nothing the line "margin ≥ target margin, when plan's price > $0" does not; "Margin above target", or no title, reads better), and a `says` that only restates the comparison ("{name} keeps {margin|percent}, below the target") can go, so its seat and hover say the line too; its chat guide should stop teaching "keeps" for rule titles and sentences.
- Updated dependencies [22c88be]
- Updated dependencies [ea77694]
- Updated dependencies [95a7248]
- Updated dependencies [95a7248]
- Updated dependencies [247506b]
- Updated dependencies [95a7248]
  - @graview/core@0.1.20
  - @graview/tools@0.1.20
  - @graview/layout@0.1.20
  - @graview/render@0.1.20

## 0.1.19

### Patch Changes

- 46f2ac8: A pass over the whole app after the seat. A design's shell now stands under the one app bar at its own address, as it always did inside an embed. On a phone the todo app's pages had worn older chrome than the same app in a host's page: an "In the scene ↗" pill on the rail and another under the record's name, "Remembered in this browser. Start fresh" in the middle of the page, and a tab strip running off the side. The routed face now draws its bar over any shell. It tells the shell so with `context.barAbove` and puts the one Find box in the bar, and a page's title is said a level under the bar's name. "Remembered in this browser · Start fresh" is said once, at the foot. Which rung answers is no longer a form at the foot of every page: it is in the person's menu and under the ask field's ⚙. A design that really is the whole window says `surface("shell", Shell, { without: ["bar"] })`. `SceneLink` takes a design's `className`, and the examples' records link to the scene with it, as plain links that also work inside an embed.
  
  On a phone, a view drawn by asking is no longer covered by the open sheet: the sheet yields to it, keeping only the latest answer's lines over the field. A calendar that names no day, whether kept from the ask field or declared without `today`, opens on the store's own day (`Store.today()`), the day the app's "late" and "this week" mean, and only otherwise on the reader's. A blocks lens reads the same day. The scene's first picture lands in its box: laid out before the box was measured, the city flew in from a desk's width, and in a 480 px embed its first frames stood the districts hundreds of pixels outside the box.
  
  The seat says things in a person's words across apps. A date field that only means "when" is said as the date words alone ("Went to the shifts this week", not "the shifts date this week"). Told about a thing a picture is named after, the seat tells about the thing, not the picture. A record is described with its days as a person says them ("due 1 Sep 2026") and a one-word yes or no as the state it is ("not finished"). A card's glance says a day the same way ("28 Aug 2026", not "2026-08-28"); a record's facts keep the day as it is written, where it is changed. An act asked for in words takes what follows "to" ("rename it to Pay the landlord"). What an act still needs is said in the act's words ("“Rename” needs a name"), never an argument's identifier. With nothing wrong it says "Nothing is wrong: every rule holds." It names the overview the way the bar does: "The whole thing: 2 dates, 2 decisions and 2 deliverables."
  
  Quieter geometry: the scene bar's Activity is a word like "Lists", its dot shown only while an agent works. The trail's crumb is plain words with its ×, not a capsule. A relation's ends in the context menu are squared. A filter says "Only…" once, not "Only" beside "only…". A picture's page has no eyebrow over its title. An empty board or coverage grid no longer says "all 0 filled" or "complete".
  
  Compatibility: ops, stored formats, the wire, the document format, check's finding codes and tool names are unchanged. New: `PageContext.barAbove` is now set for a design's shell at its own address, not only inside an embed. `FaceControl` takes `"bar"`. `SceneLink` takes `className`. `CalendarOptions.today` is optional. The open seat panel carries `data-graview-seat-yields` while it yields to a draft. Changed: a registered shell is drawn under the app bar unless it says `without: ["bar"]`, so a design that drew its own masthead, Find or scene link should draw them only when `context.barAbove` is false. The routed face's foot no longer carries the intelligence setting (`setting-intelligence`), which stays in the person's menu. A picture's page no longer draws its "A picture of …" eyebrow. The seat's words changed as above ("Everything:" is now "The whole thing:", and "Nothing is broken — every declared rule holds." is now "Nothing is wrong: every rule holds."). The arrange bar's filter option says "Only…", and its label is said only to assistive technology. `readableFields(…, { glance: true })` says a `YYYY-MM-DD` value as "28 Aug 2026".
- 46f2ac8: Small truths after the cleanup. A record described by `describePlace` is at the address the routed face gives it. It was `/deliverable/a b`, an address no page answers; it is now `/deliverables/a%20b`. A seat handed a face's store and views lists the places the declaration does. It now orders the pictures as the arrangement does and calls the scene what the bar calls it, where before it said "Scene" whatever the app named it. `placesOf` and `placesFromViews` are one builder now, and a test holds them equal on every example app. A model's tool for an act is titled what the actions strip and the seat call it: "Mark done", not "MarkDone".
  
  A kind that declares no plural is called by one rule everywhere: its name in words and an "s", split as `humanizeField` splits a name, so `shelfItem` is "shelf items". Standing alone as a label (a heading, a hit, a group's name, a button or link that starts with it) it starts with a capital: "Tasks", "Shelf items". Inside a sentence it does not: "Turn off tasks". Its address keeps the name as written (`/shelfitems`). The relation key, seeding, the trail, the road map, the module switch, the band's groups, edge signs, the columns lens and Find had each said the bare kind or a humanized one. Keeping a lens, `graview describe` and Find give a place's address with one rule, adding `?of=` where two kinds share a name. The relation key drawn on its own is as wide as the Key's pane, where it was capped against a left rail the scene no longer reserves.
  
  The keyboard always lands somewhere in Firefox and Safari on macOS too. Those browsers do not focus a button when it is clicked, so pressing Keep on a drawn view took the keyboard off the seat's field without giving it to Keep, and Keep was then taken away with its frame: the keyboard was left on the page's body. A press on a control while the keyboard is nowhere now counts as where it stood. The same rule reads its root's own document and asks nothing once that window is closed, so a timer it set just before a page was torn down no longer reads a document that is gone.
  
  Compatibility: ops, stored formats, the wire, the document format, check's finding codes and tool names are unchanged. New in `@graview/core`: `pluralOf`, `pluralLabel`, `actTitle`, `kindPath`, `recordPath`, `placePath`, `sharesItsName` and `placesFrom`. `@graview/layout`'s internal `pluralOf` and `@graview/pages`' `pluralSlug`, `recordPath` and `placePath` now call them, with the same results. Changed:
  - `describePlace(…).place.address` for a record is `/<plural slug>/<encoded id>`, not `/<kind>/<id>`.
  - `placesFromViews` returns places in `placesOf`'s order, and takes `pages` (the arrangement), from which it names the scene with `sceneTitle`.
  - A tool's `title` and `annotations.title` for an untitled act is `humanizeField(name)` ("Mark done"). It was the name with only `-` and `_` spaced ("MarkDone").
  - For a kind with no declared plural:
    - Inside a sentence it is now "tasks" where the bare kind was said: the module switch says "Turn off tasks", not "Turn off task".
    - As a label it is "Tasks": `kindMap(…).kinds[].plural`, `placesOf(…)`'s kind titles, the routed face's titles and links, the relation key's ends, seeding's plan, the context menu's subject, the way back up, the trail's crumb, the columns lens's label and edge signs. These said "task", "tasks" or "shelfItems" before. Find's kind hit and a band group's words keep "Tasks".
    - A camel-cased, snake_cased or kebab-cased name is said in words: "shelf items" in a sentence and "Shelf items" as a label, where the routed face said "shelfItems". Addresses are unchanged: `kindPath` keeps the declared plural, or else the name as written and an "s".
  - `RelationKey` drawn on its own is capped at `min(280px, calc(100% - 28px))`, the Key's pane's width, not `max(110px, calc(min(250px, 22%) - 32px))`.
  - A click on a control while nothing holds the keyboard now lands the keyboard beside that control if the control is then removed.
- 46f2ac8: A cleanup after the seat. Graview Cloud's hosted page carries 9.5 KB less before the app draws: 577.3 KB where it was 586.6 (532.7 handed a compiled app, where it was 542.0), which leaves Cloud's shell about 17.5 KB under its 595 where it had 8. The rules for what only the scene draws — a district's card and its drive-in, the altitude control, the others in the city and the seat's marks — were still in the sheet every face draws up front. They are the scene face's now, drawn with the scene as the plots and the roads already were.
  
  Typing in Find at a big hub fits one frame again. The scale harness's worst frame typing at the discography's hub was 38 ms, and 55 on a slower run, against its 50. It is 20 now. The hits are a set made once per search, not twice per band card. A host keys what it lights by a hash, not a string of every lit id. The layout no longer reworks the flagged and the log's weights for each keystroke. A record's words are folded once. The ranking uses one collator. `isCurrent` reads the clock only for a kind whose lifecycle is a date.
  
  The same thing is said once where several packages each said it: a sentence's first letter, an act's name in words, a kind counted, a kind's card named, and where an embed lands on a stop that names a place. Comments and test names that still spoke of the companion and its rail now speak of the ask field and the panel. The nightly runs the seat-guide harness where it still asked for the companion's, which had stopped its whole shard. The rule that lands the keyboard somewhere stops asking once its root is unmounted, rather than reading a document a test had already torn down.
  
  Compatibility: internal; no public name, export, behavior or format changes. `themeBaseCss` no longer carries the scene's rules named above; `sceneCss` does, and `themeCss` carries every rule it did.
- 46f2ac8: The host decides the AI, once, and a reader never sees a rung. The seat had a ⚙ that opened "What answers" — "this graph", "on this device", "Jev, which decides", "a model, with my key", with a key field for whoever had one — the same pills again as "Answers come from" in the person's menu, "graph-native" under the field, "Let a model read it →" under a sentence the graph could not read, and answers that ended "(Jev decides rather than talks — the graph is answering here.)". A person asking what is overdue was being asked which machine should answer. Now the AI a seat may use is the host's, given as `ai` on `GraviewProvider`, `mount`, `<Embed>`, a routed face's context or `PagesApp`'s, and the studio's seat uses the app's own: `{ complete }` is the host's model (prompt in, text out), `decide` a decision provider such as `jevDecide(...)`, `onDevice: true` a model in the reader's browser, and `name` what the op log records. The graph answers first, always — where things are, what is wrong, what a record says, the repairs a rule names, a view a template draws — and an open question, or a view no template draws, goes to the host's model when there is one. With none, it is answered "I can answer about what's in this app. Open questions need AI, which isn't on here."; an answer a model gave carries one quiet "Answered with AI", and one the graph gave carries nothing; a model that fails leaves the graph's answer with "(AI didn't answer just now, so this is from the app alone.)", and an on-device model a browser cannot run says AI isn't available there. A decision goes to the host's `decide`, else to a decision provider the app's declaration names (`kind: "decision"`, through the dev server's door at its `bridge` or `/__graview/decide`), else to the host's model behind the parse-and-refuse layer, else to the graph's own rules. Every guarantee holds: what the seat may see, declared acts only, previews, undo, and the log's attribution — a change a model proposed is applied with `via: "ai:<name>"` ("ai:model" when unnamed), which Activity does not show a reader. Taking the picker out shrinks what a page carries: Cloud's hosted page 806 bytes up front, the scene face before it draws 2.2 KB and the pages face 6.3 KB, the pages face alone 6.1 KB and every face 8.8 KB.
  
  Compatibility: breaking for the components and the API a host's seat reaches; ops, stored formats, the wire, the document format and tool schemas are unchanged. Added: `HostAi` (`complete`, `decide`, `onDevice`, `name`), `NO_AI`, `NO_AI_SAID`, `ANSWERED_WITH_AI`, `aiTalks`, `aiVia` (`@graview/tools` and `@graview/tools/frame`), `seatResponder(ai, { floor, onStatus })`, the `ai` prop on `GraviewProvider` and `useGraview().ai`, `ai` on the embed's `mount`/`<Embed>`/pages options and on `PageContext`, `via` on `ChatReply` and `SeatTurn`, `via` on `ToolRuntimeOptions`, `failed()` on what `localCompletion` returns (whose `warm()` now returns a promise), and the test ids `seat-answered-with-ai` (`<testId>-answered-with-ai` on any seat's thread) and `<testId>-header` on `SeatHeader`. Changed: `completionFor(ai)` and `decideFor(ai, { intelligence })` take the host's `HostAi` and the app's declared providers; a graph answer it could not read is `unsure`; `viaSaid` says nothing for `ai:<name>`. Removed: `IntelligenceConfig`, `IntelligenceSource`, `DEFAULT_INTELLIGENCE`, `RUNGS`, `rungFor`, `rungHonesty`, `loadIntelligenceConfig`, `saveIntelligenceConfig`, `describeIntelligence` and `configuredResponder` (`@graview/tools`, and the first seven from `@graview/tools/frame`); `LadderSetting`, `SeatSettings` and `describeSource` (`@graview/primitives`, `LadderSetting` from `@graview/primitives/pages` too); `useGraview()`'s `intelligence`, `chooseIntelligence`, `hostAnswers` and `registerHostAnswers`; `ChatPanel`'s `settings` and `onSettings`; `SeatHeader`'s `source`, `sourceTitle`, `settings`, `onSettings` and `foot`; `SeatThread`'s `onChooseModel`; the reader's stored rung (`graview:intelligence` in their browser, no longer read). Test ids removed: `seat-settings` (⚙), `seat-source`, `seat-ladder`, `chat-settings`, `chat-source`, `chat-ladder`, `<testId>-offer-model`, `studio-agent-settings`, `studio-agent-source`, `studio-agent-ladder`, `setting-intelligence` and its `setting-intelligence-graph`/`-local`/`-decision`/`-remote`/`-why`, `intelligence-key`, `intelligence-decision-key`, `intelligence-provider`, `intelligence-model` and `intelligence-base-url`. What Graview Cloud changes: pass its model to the app as `ai: { complete, name }` on `mount` (and `decide` if it holds a decision provider) — its users see no choice and no rung's name; a harness that opened `seat-settings` or read `seat-source` reads the answer, its "Answered with AI" (`seat-answered-with-ai`) or the "isn't on here" sentence instead; nothing on the wire or in stored apps moves.
- 46f2ac8: The seat floats, and is quiet, on both faces. It was a rail down the scene's left edge — "SELECTED · Pay the deposit", nine acts with nine stars, a filter field, "Show 1 more", three canned questions, the relations, a log of what it did, "What the lines mean" and "graph-native" — and on Pages a "◆ Ask" pill that opened the same rail as a drawer beside the record page's own acts, with a "Close" pill over it on a phone. Now there is one quiet field at the foot of the picture, "Ask Things…", with the Find box's geometry. Asked, it grows up from the field into a panel over the app, never pushing the page: one plain line about where the reader is (the problem on what they are looking at first), at most three things to ask built from the graph (`suggestionsFor`, `whereLine` and `offeredActs` in `@graview/tools/suggest`), at most three acts — only the repairs a broken rule names for that thing and the reader's own pins, each said about it ("Give Pay the deposit a new date") and never in a mutation's name — and the conversation, where a name is a link that goes there and a proposal is one line with "Do it" and "Not now". Every other act is one question, the context menu (right-click, or A on a card, which now opens the menu at the card) or Pages' "What can be done" away. ⇄ snaps it to the other foot; on a phone it is a bottom sheet with a grab line. The source that answers is said under ⚙ and nowhere else, and the person never reads the word "seat". It is a region named "Ask Things": opening it puts the keyboard in the field, Escape closes it and puts the keyboard back, and the latest answer is said aloud. The conversation now belongs to the app, held by the provider and kept in the tab's session storage, so it is still there after a switch between the scene and Pages, and Find's last row, "Ask: ‘…’", opens the seat with what was typed. "What the lines mean" is a "Key" beside Up. The scene gets the rail's width back and keeps a 64-pixel strip at its foot clear of cards for the field. The panel is fetched when the seat is first opened; what a page carries up front grows by the conversation's holder, about 1.3 KB. `graview check` warns of an act with no title (`act-without-title`), which every surface had offered in its mutation's name; an untitled act is now offered with that name spoken ("Move to list").
  
  Compatibility: breaking for the look and the components a host or an app's shell reaches; ops, stored formats, the wire, the document format and tool schemas are unchanged, and check gains one warning code, `act-without-title`. Removed: `Companion`, `CompanionProps`, `CompanionMode`, `COMPANION_TAB` and `COMPANION_OVERLAY_BELOW` (`@graview/primitives`, and `CompanionMode` from `@graview/embed`); in their place `SeatField`, `SeatFieldProps`, `SeatStart` (`"field" | "hidden"`), `SEAT_WIDTH`, `SEAT_PHONE_BELOW` and `LinesKey`. The Shell's `companion` prop is now `ask` (`"field"` or `"hidden"`), and the embed's `companion` option is now `seat` (`"field"` or `"hidden"`); the open/collapsed rail and the reader's remembered choice (`graview:companion:<app>`) are gone. `useGraview()` loses `railLeft` and `registerRail` and gains `seatTalk` (`createSeatTalk`, `useSeatTalkState`, `useSeatDrawn`, `seatTalkKey` and the `SeatTalk`, `SeatTalkState`, `SeatTurn`, `SeatOutcome` and `SeatSide` types in `@graview/react`); the scene lays out with 8 px on its left at every width. `Inspector`'s `placement` is `"float" | "menu"` (`"rail"` is gone), and `placement="menu"` lends the cards their acts key; `ACTS_KEY` moved to the inspector. `ChatPanel` is the conversation alone — no pill, no popover (the `chat` popover is gone from `POPOVERS`), `inside` removed, with `shared`, `composer`, `empty`, `settings` and `onSettings` added — and its proposals are "Do it" (`<testId>-apply`) and "Not now" (`<testId>-decline`). `useSeatConversation` takes the `talk` it keeps the conversation in. `useSubject({ hover })`. `FOOT_OBSTACLES` is `[data-graview-foot]`. Pages: `PageAsk` draws the seat in a box `page-seat`; `askPlace(box, view, need)` returns that box's `{ shown, left, top, width, height }`. Test ids and attributes removed: `companion`, `companion-tab`, `companion-dock`, `companion-subject`, `companion-state`, `companion-acts-key`, `companion-said`, `companion-asking`, `companion-show-me`, `companion-log`, `companion-key`, `data-graview-companion`, `-companion-mode`, `-companion-shape`, `page-ask`, `page-ask-drawer`, `chat` (the pill), `chat-panel` inside the seat (now `seat-panel`), `chat-draft` inside the seat (now `seat-field`), and the scene's `inspector-strip` on a selection (the scene's selection draws no strip; the acts are the context menu). Added: `seat`, `seat-field`, `seat-panel`, `seat-body`, `seat-here`, `seat-where`, `seat-suggestion`, `seat-act`, `seat-side`, `seat-settings`, `seat-source`, `seat-close`, `seat-grab`, `seat-said`, `seat-apply`, `seat-decline`, `seat-pick`, `seat-question`, `find-ask`, `lines-key`, `lines-key-pane`, `page-seat`, `data-graview-seat`, `data-graview-seat-side`, `data-graview-seat-shape`. What Graview Cloud changes: pass `seat` where it passed `companion` (or nothing, for the field); a shell that drew `Companion` draws `SeatField`; a harness that looked for `companion`, `page-ask` or the scene's inspector strip looks for `seat`, `seat-field` and the context menu; a layout that reserved the rail's 264 pixels keeps 8; nothing on the wire or in stored apps moves.
- 46f2ac8: The seat takes you where you ask and draws a view you can keep as a lens, on both faces. What the resolver and the drafting engine answered is now what the seat does. An answer's moves are made by the face it is asked on. The scene sets a stop through the provider, so the address follows it and Back walks out of it: a picture, a kind's district narrowed by `in.filter`, a record focused, and for "what's wrong" the standing's problems opened. Pages navigates to the move's address. In an embed it is the same provider's view and the same router, so `where()` stays true. The seat says each move in a sentence ("Went to The week."), and the name in it is a link that goes there again. A list the resolver could not narrow offers "Show as a view", which draws those records. The seat's conversation is handed the places it may go to and the place the reader stands in, and an app pinned to a day (`?today=`, a test, a replay) is asked about that day: `Store.today()`. Asked for a way of seeing ("Show tasks as a board by day", "a board of decisions by status", "who covers what"), the seat draws it with `@graview/tools/draft`, fetched with the first such ask. The draft stands in place of the picture: over the scene, under the seat, and on Pages in the main column at `/~draft`. It sits under one hairline line, "Draft — Tasks by day · Keep as a lens · Discard", and is live on the app's data as the reader may see it. Asking again ("as a calendar", "group by status", "only this month") replaces it. An ask that cannot be drawn says why in one line ("Couldn't change that: tasks' notes is not a choice…"), and the last good view stays. Keep hands the check-clean `add-lens` edit to the host (`onKeepLens`). A host that writes the declaration answers `{ kept: true }`, and the lens is in the places for everyone. Otherwise, and in an app declared in code, it is kept as the reader's own in this browser, under "Your lenses". Where a host could not write it, the seat says so: "Ask the owner to keep it for everyone." Either way it joins the place list beside the app's own, and the face goes to it. Take back, in a notice and in the conversation, hands the host the `remove-lens` edit or drops the reader's own, and the place goes. With nothing asked yet, the seat offers at most three things in the reader's words: what is wrong, then what falls due this week (else another picture to go to), then a board a shipped lens can draw ("Show tasks as a board by day"). Every one is answered without a model. On the hosted page, the frame, the resolver and the drafting engine are fetched when asked, never up front; `@graview/tools/keep` is never on the page at all. Up front the page carries 1.9 KB more, for the reader's kept lenses laid beside the app's own places as a face opens.
  
  Compatibility: ops, stored formats, the wire, the document format, check's finding codes and tool names are unchanged. New: `GraviewProviderProps.onKeepLens` and the embed's `onKeepLens` option, and on Pages `PageContext.onKeepLens`. Each is a `KeepLensHost`, handed an `add-lens` or a `remove-lens` edit and answering `{ kept, said? }`; the types `KeepLensHost`, `KeepLensAnswer`, `LensEdit` and `SeatKept` come from `@graview/react`. Also new: `SeatTurn.moves`, `.offer` and `.kept`, and `SeatTalkState.draft` and `.draftNote` with `SeatTalk.setDraft`; `ChatContext.today`; `Store.today()`; `ViewMeta.beside` and `ViewRegistry.forget`, a place reached by its name that takes no kind's default picture, and taking one away; `useSceneGo` from `@graview/primitives`, and `DraftDoor` from `@graview/primitives`, `/scene` and `/pages`; `registerReaderLenses`, `readerLenses`, `appKeyOf`, `registerLensPlaces` and `NoticeBoardContext` from `@graview/primitives` and `/frame`; `ChatPanel`'s `onMove`, `place` and `onDraft`, and `SeatField`'s; the routed face's `/~draft` route; and the test ids `draft-frame`, `draft-line`, `draft-title`, `draft-keep`, `draft-discard`, `draft-note`, `draft-lens`, `seat-went`, `seat-offer` and `seat-take-back`. Changed: the Shell always draws a notice board, its own when the host gives none. A seat move to a picture or a record drops a narrowing an earlier ask left on the stop. What Graview Cloud changes: to keep a drawn lens in an app opened from a document, pass `onKeepLens` to `mount`. Apply the `add-lens` edit (or `remove-lens`, to take it back) to the stored document as its other declaration edits are applied, or with `keepLens`/`takeBackLens` from `@graview/tools/keep` on the server, and answer `{ kept: true }`. Then hand the embed the new document with `setApp` when it is written. Without it, a reader's kept lens stays theirs, in their browser.
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [46f2ac8]
- Updated dependencies [41ed9af]
  - @graview/core@0.1.19
  - @graview/tools@0.1.19
  - @graview/layout@0.1.19
  - @graview/render@0.1.19

## 0.1.18

### Patch Changes

- 44d109d: A part of the page that fails to load tries again, and never breaks the page (FR-139). Graview Cloud's realtime harness takes a person's browser offline for a moment, and where the person's menu had not fetched its part yet, the page fetched that chunk while offline. The import failed, and Chromium and Firefox keep a failed module for the page's life: an `import()` of the same URL fails again at once, without a request. From then on the menu opened with only "Keeping this app", without the seat, the host's actions or "Report this app", each open threw "Failed to fetch dynamically imported module" inside the embed, and only a reload brought it back; about half of Cloud's runs on 0.1.17 failed on it. Every part a page fetches as it is first drawn now goes through one loader, `retryingImport` (`@graview/core/retry`, a page's entry only: workerd, where a host runs core, tools and ship, refuses a script with an `import()` of a computed URL in it, reached or not, so nothing a server imports reaches it), which asks again after a failure: where the failure names the URL it could not fetch (Chromium and Firefox do), it imports that URL with `?retry=<n>`, another URL and so another fetch, whose own imports resolve to the chunks the page already holds; where it names none (WebKit, which asks again on its own), it calls the bundler's import again. React parts are drawn with `lazyModule` (`@graview/react`): until a part arrives, its place says so in one line — "The rest of your menu will load when you're back online." or "… didn't load." — with a real "Try again" button, its words a polite status, and nothing is thrown. It is asked for again when the browser says it is back online, when the part is drawn again, when somebody reaches for what holds it, and when "Try again" is pressed, which asks for every part that failed; when it arrives with the keyboard on the button, the keyboard goes to the part's first control. That covers the person's menu (its top says so once, the rest waits quietly), the problems' rows (a list item in the list), the row that arranges a list, the framework's views, the declared lenses and the home view, the embed's faces (`preload` resolves either way now), the scene's keeping controls and the studio in the menu, the assistant on the pages, the rules for settling a handed-back place (asked again online or every ten seconds), and the guest host's drawing, press reader and worker (a worker view's host asks again when the browser is back online; a view whose drawing did not arrive stops with the plain face, "start"). What a server may also run — the compiler `appFromOrCompile` fetches, the agent seat's describer and the view runtime `viewScript` reads — keeps a literal `import()` and forgets a failure, so the next call asks again, without a URL of its own. The person's menu is fetched when the page is idle and online (`requestIdleCallback`, or 2.5 seconds after it draws where there is none), so it is rarely needed offline. What cannot be mended: a chunk that arrived while one of its own imports did not; the failed import is kept under its own URL, which no query on the importer changes, and only a reload gets past it. `pnpm verify offline` mounts the embed as a host does, in Chromium, WebKit and Firefox, takes the browser offline the moment the app has drawn with the menu's chunk refused from the start, and holds that the menu says so in one line with no page error, that the next open back online is the whole menu — the same controls as a page never offline, "Report this app" among them — without a reload, and that "Try again" from the keyboard keeps the keyboard while it cannot arrive and puts it on the menu's first control when it does; on main the menu's open threw in every engine. The hosted page carries 575.8 KB compiling (572.7 with the bar that fits its box alone) and 532.1 KB handed a compiled app (528.9); its budgets rise by that to 576 KB and 532.25 KB, which leaves Cloud's shell 19 KB under its 595. `capabilities().shipped` gains FR-139.
  
  Compatibility: markup and behavior a host holds, a new entry `@graview/core/retry`, and new exports in `@graview/react`. New: `@graview/core/retry` and its `retryingImport`, for a page only (the main entry, tools and ship's runtime carry no computed `import()`, which workerd refuses); `lazyModule`, `retryLazyParts`, `LazyModule` and `LazyPartOptions` (`@graview/react` and `/provider`); the line `[data-testid="lazy-part-missing"]` and its button `lazy-part-retry`, drawn in a part's place while it has not arrived. A part that did not arrive draws that line where it threw into the embed's boundary (the "@graview/embed threw while rendering" report); `preload` resolves when a face did not arrive, where it rejected. `fetchFrameworkViews`, `fetchDeclaredLenses` and `fetchHomeView` ask again on the next call after a failure, where they kept the failure. `viewScript` moved within `@graview/guest` to a file of its own, exported where it was. What Graview Cloud changes: nothing is required; its realtime harness should stop failing on the menu. A harness that takes the browser offline may wait for `lazy-part-missing` in the menu while offline, and for the menu's host actions on the next open once back online. Ops, stored formats, the compiled-app format, wire messages, check finding codes and tool names and input schemas are unchanged.
- 2278594: A lens double-clicked from Up opens it. Nick: "fix the double-clicking of a lens when in elevated Scene view so that it zooms in on that lens, going from up to down." From Up, each district says its pictures under it ("The board", "The year", "The season"), and pressing one shows it on the district's billboard and flies the camera to it. The flight moved the name out from under the pointer, so the second click of a double-click landed on the district's own card, whose double-click jacked into the district: zoomed, still Up, the district selected, and the picture never opened. The pointer did not move; the city did. So the first press of a picture now takes the next press made where it was made — within 12 px, by the same kind of pointer, for as long as a double-click lasts (500 ms) — as the second half of its own gesture, keeps it and the dblclick that follows from whatever is under it now, and goes down into that picture: the kind's district in focus, on the ground, the picture `in.view`, the same stop the bar's place list, Find and a host's `go.place` make, which now all say it through one function, `withPicture` (`@graview/layout` and `/view`). A double-tap is the same two presses. A press anywhere else in that half second — another district, the bar, another picture — goes through untouched. From the keyboard, Enter on a picture shows it, and Enter again on the picture already showing goes down into it, as does a second press of it however late; a single press keeps its meaning. The descent is the scene's own, so reduced motion cuts it as it cuts every other. The picture's title says so: "Show The board on the billboard — double-click to open it", and "The board is showing — press again to open it". `pnpm verify address` holds, in Chromium, WebKit and Firefox at a desk, that from Up a double-click on a district's picture puts the scene Down, focused on that kind with that picture `in.view`, at the scene's address with the stop saying so, and that Back returns Up; on main the scene stayed Up, zoomed. The pages face alone carries 1,034 bytes more for it (518,939), every face 985 (1,562,951) and the embed with the studio handed in 985 (1,528,922); the hosted page up front carries 41 bytes more (590,033) and its budget rises to 576.3 KB, which leaves Cloud's shell 18.7 KB under its 595; the scene before it draws measures 898,844; their budgets rise by that.
  
  Compatibility: behavior a host's page reaches, and a new export. New: `withPicture(state, kind, as)` in `@graview/layout` and `@graview/layout/view`. Changed: on the scene from Up, the second press on a district's picture within 500 ms and 12 px of the first, by the same kind of pointer — whatever is now under it — and a press of the picture already showing go down into it, where the second press of a double-click landed on the district under it, which zoomed in still Up, and a press of the picture already showing did nothing; the picture's press says so in its `title`. Ops, stored formats, the wire, the declaration, check's finding codes and tool names and input schemas are unchanged. What Graview Cloud changes: nothing it must.
- 2fba4ab: A selected record is drawn once; a relation is said in the declaration's words; and a district's box holds its name (FR-141, FR-142, FR-143). Nick, on 0.1.17 in Graview Cloud's "Farm Bureau POM Workshop": "the main bug i'm talking about is how it's rendered twice". Selected Down in its district, a workshop part was drawn twice, overlapping, and its topics a third time. The cause: a kind's declared `page` (one × full) was drawn as its blocks bare above the framework's record, the two in one column that the scene centered on a box sized for the record alone. The page's blocks spilled out of the top of the box, under the app bar where nothing scrolls to them; the record's frame spilled out of the bottom, over the cards it is tied to; and the record said the page's goal and its four topics again, as fields and as chips under "Covers". The second "COVERS" with nothing under it was the caption of the topics' own cards, showing through. Declared views win where they exist, and a page heads its record, so the page is now drawn inside the record's one frame as its head. The page's title is the frame's title (still the rename control where it is the name), the page's blocks come first, and the record adds only what the page did not say: the fields it left out, each editable where an act writes it, and the ties it did not list. Under a declared page there is no kind-description subtitle, and no "Nothing is connected" when every tie was listed. A kind with only a `card` is drawn in focus by the framework's record alone, as before. Whatever draws the record in focus (the framework's record, a page at its head, a component, a worker view) is held to the box the layout gave it. It is no taller than the box, and when it is taller it scrolls inside from its top, so it never stands under the bar or over its neighbors. On the pages face a page still heads the framework's record page, which now leaves out the facts and the related records the page already says, and the page's title where it is the record's name. `whatBlocksSay` (`@graview/core/blocks`) reads what resolved blocks say: the fields their words read, the records their lists list, and their opening title. `Connections` takes `hide`, the records a view already lists; a heading left with nothing under it is not drawn. The seat's panel said `Holds 4 of 4 "partOf" — most of them`; it now says "Covers: all 4 topics", the relation read from the end the record stands on (its `inverse`) and the count said plainly, "5 of the 6 topics" when it is most. `edgeWords` (`@graview/core`) says a relation from either end, its `description` or its `inverse`, else its key spoken ("part of", never `partOf`). The relation key's words, the band's captions, the connections' headings, a loop's label from altitude and the chat's answers about a record read through it, where they printed a camelCase key as written. A district's name keeps one line. Where it is wider than its box it is drawn smaller, down to eleven pixels, and past that it is cut and said whole on hover, so "WORKSHOP PARTS" no longer wraps out of the top of its box; and a district every member of which the selection reaches says "4 tied" (or "2 of 4 tied") where it said "4 4 tied", the count twice. And the district you are in stays in the row: at 1280 wide the workshop's own district had gone behind "+5 more" while three empty districts kept their slots, so a row that sheds now keeps the focused kind, then the raised ones, still in the row's order. `pnpm verify drawn-once` mounts a document modeled on the workshop's, the way Cloud mounts one, at 1280, 1440 and 1920 wide, in three engines and both schemes. It holds that the goal and the summary are said once, each topic once in the record, no heading in the record stands over nothing, the record covers no other card, caption or the bar, its title stands below the bar in the window, the panel says "Covers: all 4 topics", and the district's name is inside its box, at the workshop's name and at a 37-letter one, and says its count once. It also holds the same for a part with only its card, and that a view of the host's own taller than its box keeps to it. Every one of those claims failed on 0.1.17 except the one for a part with only its card. The hosted page carries 576.0 KB compiling and 532.3 KB handed a compiled app, 186 bytes more each over FR-139, and its budgets rise by that with a little room to 576.2 KB and 532.4 KB, which leaves Cloud's shell 18.8 KB under its 595; the scene before it draws is 4.1 KB more (897 697 bytes, limit 877 KB), and the pages face alone 3.8 KB minified, 1.3 KB gzipped (budgets 517 850 / 177 950). `capabilities().shipped` gains FR-141, FR-142 and FR-143.
  
  Compatibility: markup and sentences a host or a program may match. The insight observation `insight:load:<id>:<edge>` (same id) reads "<name> <the relation's words>: all <n> <plural>" or "<name> <words>: <n> of the <m> <plural>" where it read `<name> holds <n> of <m> "<edge>" — most of them`. A relation with no words is spoken from its key ("part of") where a camelCase key was printed as written. Under a kind's declared page, the record in focus is one `[data-graview-primitive="panel"]` holding `[data-graview-spec="page"]`; the `.graview-spec-host` wrapper is gone, and the page's opening title block is drawn as the panel's title. The record in focus marks its host `data-graview-record-focus`. A district's name is `[data-graview-district-name]`, `data-graview-fitted` when drawn smaller, with a `title` when cut. New: `whatBlocksSay` and `BlocksSaid` (`@graview/core/blocks`), `edgeWords` (`@graview/core`), `Connections`'s `hide`, and `useDefaultElsewhere` and `RecordHeadContext` (`@graview/primitives`). The document's view vocabulary, check finding codes, ops, stored formats, the wire and tool names are unchanged. What Graview Cloud changes: nothing to mount; its views harness can hold that a record selected Down is drawn once, by `pnpm verify drawn-once`'s claims, and anything matching the old load sentence matches the new one.
- b00d5cf: A view of one record sits beside the record's editable fields, a view can offer a record's long text to edit without retyping it, and the views guide says what a view is handed (FR-149, FR-150, FR-151). On Graview Cloud, Nick's "Farm Bureau POM Workshop" has a deliverable with a three-thousand-character `draft`; a chat wrote a worker view of it (`attach: "deliverable"`, `cardinality: "one"`), and once applied the record on the scene was the view alone, labeled "Made by Claude, for nick", with no way left to change the draft. Registering a worker view of one record now draws it above what the registry drew for the record before: on the scene the record drawn at full is the view and then the record's own fields, each editable where an act writes it; on Pages the record's page is its heading, the view, then its facts and what can be done, as it was. A manifest that says `replaces: "page"` draws the view alone, as before, and on Pages without the facts, the links and the acts (what is wrong and what has happened stay); `checkManifest` refuses any other value, and `replaces` on a view of many or of the home. The views guide said a write takes only what the person typed — "Do not prefill" — so a view that offered "Edit draft" asked for all three thousand characters again. Now a view marks a field and the host fills it: `<textarea name="draft" data-prefill="draft">` in a `fieldset` bound to the record is filled, after the view draws it, with that record's `draft` as the viewer sees it, whole and with its line breaks, when an act in the fieldset is named in the manifest, is done to that record, takes `draft`, writes it (its `writes`, or an argument named like the field), writes no other record's fields, and may be run there by this viewer; otherwise it stays empty, so a seat that may not write the draft is never handed it to edit. The filled value is the viewer's to edit, and a press carries it only back into the field it came from: pressed for another act that takes it, it is refused `untyped`, and a view that writes into the field after the host filled it makes it the view's, as ever. The value is a field of a record the view was already shown, so prefilling hands the view nothing new, and it can be saved only where it came from. And the guide said each of `props.nodes` had `fields`; a record's fields are on it by name (`node.draft`, `node.status`), beside `id`, `kind` and `label`, and a view of one finds its record in `props.node`, never in `nodes`. A view written to the guide drew nothing. The graview-worker-view skill, `@graview/guest`'s README and `GuestNode`'s documentation now say so, and the skill gains a worked example of a view of one record (`examples/a-record.js`: a deliverable's subject and its draft as paragraphs, and "Edit draft" prefilled), which a test runs headless over the workshop in miniature so the guide cannot drift from the props again. `guest-sandbox --transport=record` holds it in Chromium, WebKit and Firefox, with the skill's own example on Cloud's workshop in miniature: on the scene and on Pages the view and the record's editable fields are both drawn, `replaces: "page"` draws the view alone on both, the view draws the draft's paragraphs, "Edit draft" opens the whole draft filled in, a person's edit saves with its line breaks intact, and for Rae, who may not write the draft, the same field and one bound to a memo she may not see are filled with nothing and her press changes nothing. Run against 0.1.17, the scene drew the view alone, the field was empty, and saving it replaced the draft with what was typed. The guest host's first load when a page registers a worker view carries 1.0 KB more and the open kit's host 2.6 KB more; their budgets rise by that. The hosted page carries 163 bytes more, compiling or handed a compiled app, the record page asking whether a view replaces it; its budgets rise by that. `capabilities().shipped` gains FR-149, FR-150 and FR-151.
  
  Hardened by the security review before it shipped: a field the host fills is filled only when it holds the record's value whole, and is left empty otherwise; an untouched filled field sends the record's value as it is when pressed, not the copy it was filled with; a field is filled only for an act that declares it writes that field (an own property, never one inherited); and a view that replaces the record's page and fails leaves the record's own face, its fields, in its place rather than a page with neither.
  
  Compatibility: ops, stored formats, the document format, wire messages, `GUEST_PROTOCOL`, check finding codes and tool schemas are unchanged; `GuestProps` is as it was (its documentation was corrected, not its shape). New: `WorkerViewManifest.replaces` (`"page"`, optional), refused by `checkManifest` with any other value or on a view of many or of the home; the `data-prefill` attribute on an `input` or `textarea` a worker view draws, which the host fills; `PressedField.from` and the `Prefilled` type (`@graview/guest/host/views`), the record and field a host-filled field came from; `@graview/react`'s `DefaultDrawnElsewhere` (the context `DefaultViewElsewhere` provides, now read by a worker view too), `markReplacesPage`, `replacesPage` and `REPLACES_PAGE`; and `data-worker-view-beside` on the element holding a view of one and the record's own view under it. Changed: a worker view of one record is no longer drawn in place of the record on the scene; it is drawn above the record's own fields, as on Pages, unless its manifest says `replaces: "page"`. A view of one that fails on the pages face draws nothing in its place (the page already is the record), where it drew the record's card a second time. What Graview Cloud changes: its chat guide's "views" topic (`workers/cloud/src/mcp/guide.ts`, the `views` entry) says `props.nodes` have `(id, kind, label, fields)` and "Do not prefill"; it should say a record's fields are on it by name, a view of one reads `props.node`, a field is offered to edit with `data-prefill` and the same `name` inside a fieldset bound to the record, and a view of one sits above the record's fields unless the manifest says `replaces: "page"`. A view applied before this that relied on being the record alone adds `replaces: "page"` to its manifest.
- b26a186: No module of core, react or primitives imports itself back at run time. `ndx analyze .` after 0.1.17 found 35 import cycles; six of them ran when the module loaded and the rest closed through a type. The ones that ran: the chat and the inspector imported the companion that holds them for `useSubject`, which is its own module now (`subject.ts`); the figure and the connections list took `hueFor` back from the default views, which only passed on `@graview/render`'s; the calendar's spans took `longDay` from its drawing, which is a date in words and lives with the dates; and the motion hook read the context that creates its store, which is its own module (`motion-store.ts`). Of the cycles through a type, the ones a single move ended went too: `SceneNode` has its own module, so the scene's six helpers no longer name the scene root; `ViewMode` is the view registry's, the calendar's `Emphasis` its drawing's, the refusal reasons `refused.ts`'s ("its own module, importing nothing" is true again), a sync conflict the sync types', and the document's expressions, blocks and templates import the graph's types from `graph/types.ts` rather than core's whole barrel. Every name is exported where it was.
  
  Compatibility: internal; no public name, export, behavior or format changes.
- ec2c73a: The scene has its place control in the bar (FR-144), and the places stand in the bar when there is room (FR-145). Nick, on 0.1.17: "is there a way to have a subnav on Scene like how there is for Pages … where i can select from the Lenses available in the Scene? … Might also be nice to have some of them available with a More dropdown when screen real estate allows (for pages nav and scene nav)". On the scene the bar said nothing after the switch, and the scene's pictures were chosen on a district's marquee or from a panel that folds to a rail. Now the same control stands there on both faces: on the scene it names what is in view — "The whole thing", or the picture showing — and lists the whole thing and every picture the seat may see, grouped as on Pages and with the same keyboard; choosing one moves the scene's `in.view` exactly as every other way to a picture does (its kind's district in focus, on the ground, showing it), and choosing the whole thing rises to it from above, as Up does, with no picture in view, and under `routing: "address"` the address with it, a step Back undoes. The panel keeps no picker of its own: the bar is the one place a picture is chosen from, and the district's marquee stays in the picture. Where the bar has room after the name, the switch and the tools, the places themselves stand on the row as plain words in their declared order — the one you are on always among them, underlined in the accent and in the weight the switch's pressed face has — and the rest fold into "More ▾"; with room for fewer than two the one control comes back, and a phone's bar keeps it. Which stand is weighed from the bar's own width — again on a resize, when the brand's face arrives, when the brand, the face or the places change — with Find giving first, down to its least, then the places folding into More, then the one control, then the app's name; the places are weighed with the switch's words kept, so the switch says its words before a third place stands. The bar stays one row of 48 px. On Cloud's workshop at 1920 px all seven places stand (Home, Dates, Decisions, Deliverables, What the workshop covers, Email to Todd, Connections), at 1280 five and More, at 1024 three and More, at 390 and in 480, 640 and 900 px boxes the one control; the scene's three stand from 1280 up. In WebKit the place list was as tall as its most with its groups spread through it; it is as tall as what it holds. `pnpm verify quiet` measures the bar on both faces at 1920, 1440, 1280, 1024 and 390 and in 480, 640 and 900 px boxes on a 1440 desk, three engines and both schemes: one row of at most 48 px, every control on its middle line, the place you are on seen on the row or the phone's first line, four or more places standing at 1920 on Pages and fewer at 1280, the scene's pictures standing at 1920, the one control on a phone and in the narrow boxes, the same row after the window is narrowed and widened again, every place reached in two presses by pointer and by keyboard with the list snug, and on the scene each picture chosen from the bar the scene's `in.view`; `pnpm verify address` chooses a picture from the scene's bar and finds the address and `in.view` moved together and Back undoing it. The hosted page carries 4.7 KB more compiling and 4.8 KB more handed a compiled app, all of it the bar — the places drawn as words with More and weighed, 3.7 KB, and the scene's places, 0.9 KB; its budgets rise by that. With a record drawn once, a view beside its record and long text on a record page in the same release, the hosted page carries 583.2 KB compiling and 538.7 KB handed a compiled app, under budgets of 583.4 KB and 538.8 KB, which leaves Cloud's shell 11.6 KB under its 595. `capabilities().shipped` gains FR-144 and FR-145.
  
  Compatibility: the look and markup a host's page reaches; ops, stored formats, the wire, the declaration, check's finding codes and tool schemas are unchanged. New: `AppBar`'s `scenePlaces` prop; `useScenePlaces`, `scenePlacesOf`, `WHOLE_KEY` (`"scene:whole"`), `WHOLE_LABEL`, `placesThatStand`, `PLACE_GAP` and `FEWEST_STANDING` from `@graview/primitives` and `/frame`; on the scene the bar's places `app-place-scene:whole` and `app-place-scene:<kind>:<as>`, each with the scene's address for it as its `data-place-path` (`/places/overview#overview=1` for the whole thing, `/places/overview#focus=aggregate%3A<kind>&in.view=<as>` for a picture); places standing on the row, inside `nav[data-testid="app-places-standing"]`, each `app-place-<key>` with its `data-place-path`, the current one `aria-current="page"` holding `app-place-current`. Changed: on the scene the bar is no longer empty after the switch; `app-places-open` is "More" when places stand and the one control when none do, and absent only when every place stands; `app-places` holds the places that do not stand, and is a `div` inside the control's `nav` (labeled "The app’s places", or "What the scene shows") where it was itself the `nav`; each place is in the bar exactly once. How a harness reaches any place, at every width and on both faces: press `[data-testid="app-place-<key>"]` (or `[data-place-path="<path>"]`) inside the embed if it is visible; if not, press `[data-testid="app-places-open"]` and then press it in `[data-testid="app-places"]`; `[data-testid="app-place-current"]` says where the reader is (`docs/stability.md`). What Graview Cloud changes: its harnesses that press `app-places-open` and then a `data-place-path` first press the place itself when it is visible — at a desk's width it may stand on the row, and with every place standing there is no `app-places-open` — and those that read the scene's bar as having no place control now find the scene's; those that count the bar's places read them from the embed (`[data-place-path]`), not from `app-places` alone.
- e42bba9: The pages face's "Ask" stays inside its embed. On graview.dev the routed face of a chapter stood its Ask fixed at the foot of the window, as a page's own control would: over every section of the landing page scrolled past a pages chapter, and, once the hero was switched to Pages, over the hero's caption ("LIVE the example garden…"), because the hero's stage animates with a transform and a transformed ancestor is the box `position: fixed` is measured from. In an embed the Ask and its drawer are now placed from the embed's box as it shows on the screen: at the foot's left of that box (at the window's foot while the box runs past it), the drawer down the box's left side and no wider than it, placed again as the host's page scrolls or the box changes size, read back and corrected where a host's transform moved them, and put away while too little of the box shows to hold them. A face that is the whole page keeps the window's foot, as before. Notices and the way back placed at an embed's foot (`placeAtTheFoot`) are likewise not drawn over the host's page while their embed is scrolled out of the window; they are still said aloud. A pane hung from a control in an embed (the place list, the person's menu, the problems) stays inside the embed's box where it fits there: on graview.dev's hero at 1024 wide the place control stands at the box's left on Pages, and the list, hung from its right edge, opened 240 px out of the box over the page's own heading; it now hangs from the control's left edge, and a pane wider than the box keeps to the window as before. The hosted page carries 269 bytes more for it, compiling or handed a compiled app. For 0.1.18 as a whole, with everything this release carries: the hosted page is 583.5 KB compiling (597 503 bytes) and 538.9 KB handed a compiled app (551 873), under budgets of 583.6 KB and 539.0 KB, which leaves Cloud's shell 11.4 KB under its 595; the sizes the release's other changesets give are each what its change measured as it landed. And the seat's header puts its toggle (▸/▾) at its end: its grid had three columns for two children, so the toggle stood in the middle one, a stray mark just after the subject's name ("the whole thing ˅").
  
  Compatibility: the look and placement a host's page reaches; ops, stored formats, the wire, the declaration, check's finding codes and tool schemas are unchanged. Inside an element marked `data-embed-content`, `[data-testid="page-ask"]` and `[data-testid="page-ask-drawer"]` carry `left`, `top` (the drawer also `height` and `width`) and `visibility` set from that box, with `bottom: auto`, where they were fixed to the window's left and foot; `visibility: hidden` while the box is out of the window. `placePane` (`@graview/react`) keeps a pane whose anchor is inside `[data-graview-embed]` within that element's box when it fits, hanging it from the anchor's other edge or holding it at the box's edge. An element `placeAtTheFoot` places is `visibility: hidden` while its anchor shows less than its own height. What Graview Cloud changes: nothing; a harness that looks for the Ask in an embed finds it inside the embed's box.
- Updated dependencies [44d109d]
- Updated dependencies [2278594]
- Updated dependencies [2fba4ab]
- Updated dependencies [b00d5cf]
- Updated dependencies [7f4f1bb]
- Updated dependencies [b26a186]
- Updated dependencies [ec2c73a]
- Updated dependencies [feb577a]
- Updated dependencies [33884db]
  - @graview/core@0.1.18
  - @graview/tools@0.1.18
  - @graview/layout@0.1.18
  - @graview/render@0.1.18

## 0.1.17

### Patch Changes

- b124330: The scene and the pages are two things, and the bar says so; the places move out of the bar; and a home view is the front page on a desk too (FR-136, FR-137, FR-138). Nick, on 0.1.16 at a desk: "the new nav kinda sucks, and i don't see a way to go to the scene vs pages anymore". FR-132 had made the scene "Overview", one of the places laid along the bar as tabs, and on Graview Cloud's workshop app — two pictures named in sentences ("What the workshop covers", "Email to Todd") beside three kinds' lists — the tabs filled the bar's top edge and wrapped to a second row, the page under the bar repeated them ("On the overview ↗", the other pictures again), and the home a chat wrote stood as a card over the scene's top right. Right after the app's name the bar now has one switch: "Scene" and "Pages", an icon and a word each (the icons alone on a phone, the words their accessible names), two buttons whose `aria-pressed` says which face is drawn. Scene draws the scene under the bar; Pages goes back to the page the reader was on. A declaration may call them something else (`pages: { scene: "The farm", pages: "Lists" }`; `arrange-pages` takes `scene` and `pages`), and the scene keeps its address, `/places/overview`, so links, `where()`, `setPath` and `setApp` are as they were. On Pages, the place you are on is one control after the switch, its name and a chevron, that opens every place the app has: the home first, then Lists (one per kind) and Pictures (each named lens, and how the kinds connect), each with its mark in its kind's hue, a long name wrapped inside the list. Every place is two presses away, the keyboard reaches the switch, the control and every entry, and Escape gives it back to the control. The bar is one row of 48 px, its rule included, whatever the app holds, every control on the row's middle line; on a phone the place control is the page's first line, under the bar. A picture's page keeps only its own link, "All deliverables as a list"; the other places are the list's. An app with a home view — the declaration's `views.home`, or a worker view attached to `"home"` — opens on Pages at its home, full width under the bar, on a desk as on a phone, when the host names no face; under address routing it does so at the bare address whatever face the host names, and `where()` says so. Without a home view nothing changes. Why the old claim missed the wrap: "at most one bar row on a desk" counted the distinct tops of the bar's three regions (the app, the places, the tools), and a tab that wraps inside the places' region moves no region's top; it ran on two apps whose place names were short, at 1280 px. `pnpm verify quiet` now measures every control on the bar by its own box on a document shaped like Cloud's and on the same with thirty places, at 1000, 1024, 1280 (also at twice the pixels) and 1440 px and at 390, in three engines and both schemes: one row of at most 48 px, every control on the row's middle and none at the top edge, the switch saying Scene and Pages and marking the one drawn, every place in two presses by pointer and by keyboard, nothing calling the scene "the overview", a picture's page not repeating the places, and a home view opening full width under the bar. `pnpm verify address` holds that the switch is a step Back undoes and that an app with a home view opens on it at the bare address; `pnpm verify declared` that the front page made of data is where the app opens and nothing floats over the scene. The hosted page carries 569.9 KB compiling (from 566.3) and 526.1 KB handed a compiled app (from 522.6), the switch and the place list 2.4 KB of it and the embed's opening 0.8 KB; its budgets rise by that to 570.5 KB and 526.5 KB, which leaves Cloud's shell 24.5 KB under its 595. `capabilities().shipped` gains FR-136, FR-137 and FR-138.
  
  Compatibility: markup, options and addresses a host holds, and the document's `pages`. Gone: the bar's place tabs (`.graview-bar-places`, `.graview-bar-tab`, `.graview-bar-measure`), `app-places-more` and `app-places-more-list`, the overview's entry `app-place-overview` (the scene is the switch's), the routed face's `place-stop` and `sibling-pictures` under a picture's title, the scene's landing for a home view (`home-landing`, `home-landing-away`, and `HomeLanding` from `@graview/primitives` and `/scene`), `OVERVIEW_KEY` (`@graview/primitives`, `/frame`, `/pages`), `overviewTitle` (`@graview/core`) and `OverviewLink` (`@graview/pages`), and `barPlaces`'s `overview` option. New: the switch `[data-testid="app-faces"]` (`role="group"`) with `app-face-scene` and `app-face-pages` (`aria-pressed`); the place control `app-places-open`, its words `app-place-current`, its list `app-places` (a `nav`, now opened by the control and `hidden` until it is) with groups `[data-place-group="home|lists|pictures"]` and entries `app-place-<key>` (`home`, `kind:<kind>`, `place:<kind>:<as>`, `connections`) carrying `data-place-path`; on a phone the place line `app-place-line` (`[data-graview-place-line]`); a picture's own `place-as-list`; `AppBar`'s `faces` (`BarFaces`, `BarFace`), `BarPlace.group` and `.kind` (`BarPlaceGroup`), `BAR_HEIGHT`, `HOME_KEY` and `HOME_PATH`; `sceneTitle` and `pagesTitle` (`@graview/core`), `SceneLink` (`@graview/pages`, saying "In the scene ↗" where `OverviewLink` said "On the overview ↗"), `EmbedProps.onOpening`, and `opensOnTheHome` (`@graview/embed`). `barPlaces` lists the home first and has no overview. `POPOVERS.places` (`@graview/react`) is the place list: its trigger `app-places-open`, its pane `app-places`. The document's `pages.overview` is respelled `pages.scene` (a line in `RESPELLED`, so a stored document keeps its word on the switch), and `pages` gains `pages`; `arrange-pages` takes `scene` and `pages`, and still reads `overview` as `scene`, and its sentences say "the switch calls the scene …". An embed whose host names no face opens on Pages at the home when the app has a home view and its `pages.first` names no other place (`where().face` is `"pages"`), where it opened on the scene; under `routing: "address"` the bare address, with no fragment and no entry the router wrote, does so whatever `face` the host names, and `<Embed>`'s `onFace` is told `"pages"`. `placesOf(app)` marks the home `first` when the app has a home view and no `pages.first`. What Graview Cloud changes: its harnesses press `app-face-scene` and `app-face-pages` where they pressed `app-place-overview` and a place's tab, and reach a place by `app-places-open` and then `app-place-<key>`; they read the face drawn from `aria-pressed` on the switch, and the place from `app-place-current`. A shell that mounts on the Graview at the app's bare address now lands on the home view when the app has one; one that wants the scene there links to `/places/overview`. A chat tool may send `arrange-pages` with `scene` where it sent `overview`; the old word still works. Ops, stored formats, the compiled-app format, wire messages and tool names are unchanged.
- Updated dependencies [cc690c4]
- Updated dependencies [b124330]
- Updated dependencies [b124330]
- Updated dependencies [b124330]
  - @graview/core@0.1.17
  - @graview/layout@0.1.17
  - @graview/render@0.1.17
  - @graview/tools@0.1.17

## 0.1.16

### Patch Changes

- 1df248f: A brand's mark is read as the browser reads it, and what the review after 0.1.15 found in the brand, the bar and the overview is fixed. An inline SVG logo is put in the page through the HTML parser, and the rules that judged it searched the string for what is forbidden, so the parser could be talked past them: a handler after a slash (`<animate/onbegin=…>`), an unquoted `javascript:` link, markup after `</svg>` (`<img/src/onerror=…>`, `<base>`, `<meta http-equiv=refresh>`), an animation that sets a link, a style written in CSS escapes or character references (`u\72l(`, `@\69mport`), a namespaced `<x:script>`. Each was taken by `graview check` and drawn on every face. `svgProblem` now reads the SVG element by element as the HTML and the XML parser will, and keeps only what a picture is made of: the drawing elements (no `a`, `style`, `script`, `foreignObject`, animation or `feImage`), no prefixed element and nothing but text inside `title` and `desc`, every attribute quoted and apart, no handler, a link only to `#id` within it (or a `data:` PNG, JPEG, GIF, WebP or AVIF on an `<image>`), every `url(` a fragment of it and no escape, at-rule or image function in a value, no CDATA, no entity and nothing after the root. A path that climbs (`.` or `..`) is refused, and `markHref` hands a face no address of a scheme other than `http`, `https` or a `data:` image. The guest host makes no `blob:` of an inline SVG that could act, and fetches no path that climbs or is percent-encoded to, so a view is never handed the bytes of another page of the host. A face named in a document is left out of the style sheet when it could end its rule, even where the page compiled without the checker. Reading the mark costs about 4 kB minified wherever a mark is drawn or handed to a view: Graview Cloud's hosted page carries 579,107 bytes up front compiling (565.5 KB, its budget now 567 KB, which leaves the shell its ~25 KB under 595 with 3 to spare) and 534,306 handed a compiled app (521.8 KB of 523); the pages face alone measures 505,406 / 173,425 bytes (minified / gzipped), the embed without the studio 693,248 / 179,214, and the guest host before a worker is drawn 16,358 / 7,540, each budget raised just above. A test in `@graview/core` holds twenty-three payloads refused and a picture's own parts kept, and one in `@graview/primitives` draws none of the bypasses. The review also found: an embed narrower than `pagesBelow` under `routing: "address"` opened on "No picture is called that." (the routed face now takes `/places/overview` as the home, unless a declared place holds that address); the scene's Find in the bar took ⌘K from the host page's own editor and `/` from anywhere (it answers ⌘K only from within its embed or from nothing, `/` only from within, and never a key the host already answered); the stop "On the overview ↗" named held the scene for the rest of the visit, so `setStop` was ignored after it (it is let go when the reader leaves the scene or the host sets a stop); Escape putting the phone's Find away left the keyboard on the page's body (it goes back to the magnifier); the place you are on could hide inside "More" on a row too narrow for one tab, and a web font arriving late did not re-measure the row; the shade a `theme-contrast-below-aa` finding offered was judged on a gradient's first stop only and could fail on the others; `pages-overview-taken`'s fix told a declaration to rename the overview, which keeps its address; an accent refused because the warning color shares its hue was said as failing to read in the dark scheme, and a dark-scheme refusal asked a document for a dark accent it cannot give; `set-brand {}` was taken with nothing said, the same logo or name again was said as a change, an alt text alone was said as "The logo changes.", and words with quotes or a closing period were quoted as `"Say "hi""` and `"…booked.".`.
  
  Compatibility: `svgProblem` and so `brand-mark` refuse inline SVGs they took before: an `<a>`, a `<style>`, an animation, `feImage`, a prefixed element, an unquoted attribute, an element inside `title` or `desc`, CDATA, a named entity in an attribute other than XML's five, and a mark path with a `.` or `..` segment; a mark that only drew shapes, gradients, filters, text and its own `#` links is taken as before. Graview Cloud's `add_image` should hold an image to the same reading. `markHref` returns undefined for a scheme other than `http`, `https` and a `data:` image. `editDocument` takes an optional third argument, `{ fonts }`, as `compileDocument` does; `set-brand` refuses an edit that names no key, or an empty `typography`, `shape` or `accents`; the sentences said for an unchanged name, description or logo, and for an alt text alone, are new words, and a quoted name or line that ends a sentence carries its own stop. `passingShade` clears every stop of a gradient. `accentProblem`'s `pair.on` is a hex color and its `ratio` the accent's on the dark panel where the dark scheme refused it. `pages-overview-taken`'s fix is new words. Ops, stored formats, the document format, wire messages, check codes and tool names and schemas are unchanged.
- 0f1a4d2: Notices float, and never move the page (FR-133). With an app open in place on a desk, the way back ("Take back “Mark done: Could Val lead…”") was a sticky box at the top of the face's flow: under the embed's strip it opened a band of its own, pushed the heading and every row down, and cut its sentence off with an ellipsis. It is drawn as a notice now, in the top layer on the ladder's toast rung and in no row of the page, its sentence wrapping over lines (four before anything is cut, and whole in its name and title), said politely as it comes. The host's toasts (`notify()`) and the way back stand at the foot of the picture they are about — its middle on a phone, above the safe area, and its left on a desk — and clear of what stands there: above a short control at that foot (the pages' Ask, the scene's zoom, the way back itself, so several notices stack without overlapping) and beside a tall one (the seat docked at the left). A banner lies over the picture directly under the bar, at its middle. In WebKit a stack of notices stood as tall as the screen (its popover's `fit-content` height on a grid), covering the page; it is as tall as what it says now. `placeAtTheFoot` and `placeAtTheTop` place them, and a control a notice should stand clear of says so with `data-graview-foot`. `pnpm verify quiet` makes a change, then says a toast with an Undo and a banner, on the vendor template's Pages and Graview faces at 390×844 and 1280×800, in Chromium, WebKit and Firefox and both schemes: no layout shift is reported in Chromium and the bar, the first heading and the first list item keep their boxes in every engine; each notice is in the viewport where it was asked to stand, over no other notice and nothing at the foot, with no text leaf cut, said politely, and its act a button Tab reaches without the notice having taken the focus.
  
  Compatibility: markup and position changes a host may style against. `[data-testid="face-undo-dock"]` is a `popover="manual"` element fixed over the face, carrying `data-graview-foot`, instead of a sticky box in the face's flow, and its button is a floating panel with a corner rather than a capsule; its polite status line is now a sibling before it. `[data-testid="notices-toasts"]` stands at the foot's left on a picture 640 px wide or more (it stood at the middle at every size) and no longer carries `translate: -50% 0`; both stacks are placed by `left`, `top` or `bottom` and a `max-width` written inline. The pages' Ask and the scene's zoom carry `data-graview-foot`. `capabilities().shipped` gains FR-133. Ops, stored formats, wire messages, check codes and tool schemas are unchanged.
- ae891b0: One app bar on every face, and the scene is a place beside the others (FR-131, FR-132). Nick, on a real app in Graview Cloud: the title and the Scene/Pages toggle were ugly, bloated and broken under a notification — two stacked bars said the app's name, the way into the scene and the state of the rules twice each, and "Scene", "Pages", "Pictures" and "Map" were four words for overlapping ideas. One bar now stands over every face (`AppBar`, from `@graview/primitives`): the app — its mark (the brand's logo when the document has one) and its name, said once as the page's heading, the way home — then the app's places as plain tabs, the one you are on marked with `aria-current`, what the row cannot hold under "More"; then three tools of one size, each named: Find (inline; ⌘K or Ctrl+K on a desk; a magnifier that opens the box over the bar's first row on a phone), the standing (a dot in the tone of the rules, a number only when one is broken, opening what is broken; "Everything is in order" its name and its hover otherwise) and the person (an avatar whose menu holds who is signed in, the seats, the host's own actions such as "Report this app" and, for whoever keeps the app, the installation and the studio). One row on a desk; on a phone the places take a second. The routed face's own header — the title, the Find box, the Problems tab, "Open the scene" — is gone: under the embed's bar the derived shell draws none of it and its Find goes in the bar; on a face that owns its page the shell is the same bar. The scene is the overview, a tab beside the others — "Overview" unless the declaration calls it something else (`pages: { overview: "The farm" }`, and `arrange-pages` takes `overview`) — at `/places/overview` whatever it is called, its stop riding on it; the lens gallery is the home the app's name goes to and the relation map is "Connections". The scene's own Find now stands in the bar on the embed too. What is behind the person and the problems' rows are fetched when first reached for, and the blocks a view is drawn with come with the face that draws one (`viewsCss`): the hosted page carries 561.1 KB compiling (from 566.3) and 517.4 KB handed a compiled app (from 522.6), and its budgets come down to 562 KB and 518 KB. `pnpm verify quiet` holds, on both faces at 390×844 and 1280×800: one bar row on a desk and two on a phone (the second the places), one heading naming the app, nothing the bar says said again above the fold, one Find box, the tools one size and named, no control that says "Scene" or "Pages", and the overview and a list one press on a tab apart by pointer and by keyboard; `pnpm verify address` holds the overview's address, a link to a stop at the bare address still opening the scene, and a host that mounts on the Graview landing on the overview. `capabilities().shipped` gains FR-131 and FR-132.
  
  Compatibility: markup, options and addresses a host holds. The embed's `toggle` option is `bar`. Gone: the strip (`[data-testid="embed-faces"]`, `[data-embed-strip]`), the face switch (`embed-face-scene`, `embed-face-pages`), the strip's seats (`embed-seats`, `embed-seat-<id>`: the seats are in the person's menu, `[data-testid="seats"]`, taken through the provider's `onSeat`, which the embed forwards), the scene's place pills on the embed (`[data-testid="places"]`, `place-<as>`: the whole-page Shell keeps them), the routed face's `masthead`, `shell-nav`, `problems-count` and its `face-find-bar` under a bar, the profile's `profile-gear` and the name beside its mark, the Shell's Scene/Pages switch (`[data-testid="faces"]`; `pages-link` is a "Lists" link), and the embed's visually hidden workbench heading. New: `[data-graview-app-bar]` (`app-bar`), `app-home`, `app-name`, `app-places` (`nav`, "The app's places"), `app-place-<key>` with `data-place-path` (keys `overview`, `place:<kind>:<as>`, `kind:<kind>`, `connections`), `app-places-more`, `app-places-more-list`, `app-find`, `app-find-open`, `standing-link` on a routed face that owns its page, `[data-graview-page-title]`, and classes `.graview-bar`, `.graview-bar-tab`, `.graview-bar-tools`. `heading` now sets the level of the bar's name, which is `brand.name ?? app.name` (the `label` stays the region's name); each page's title is said a level under it (`PageContext.titleLevel`; `h2` where it was `h1`), and a view's headlines under that (`HeadingsUnder`). `PageContext.standingAbove` is `barAbove`; `PageContext.overview` and `PagesApp`'s `steering` are new. `Standing` and `Profile` lose `compact`; Standing is a dot and a count with its words in `aria-label` and `title`, `aria-disabled` rather than `disabled` when all is well. Under address routing the scene's address is `<base>/places/overview#<stop>`: `faceAtAddress` reads it as the scene (`#overview=1` as the Graview), `<base>#<stop>` still opens the scene and is replaced on arrival by the overview's address, and a bare `<base>` a host mounts on the scene or the Graview is replaced the same way. `where().path` is `/places/overview` on the scene; `setPath("/places/overview")` draws the scene and any other `setPath` draws the routed face at that page; under memory routing `onNavigate` is told `/places/overview` (push) when the reader goes to the overview, and the page's path when they leave it; Below `pagesBelow` the overview's tab draws the scene when the reader asks. `placesOf(app)` lists the overview second, after the home. `themeBaseCss` no longer carries the view-spec blocks: `viewsCss({ scope })` does, drawn by each face that draws a view (`themeCss` still has all of it). The boxed studio is drawn into the embed's own element. The derived routed face's tab for the relation map says "Connections" (its page and the home's link likewise), it has no Pictures or Problems tab (the app's name goes home, the standing opens the problems, `/problems` stays), its home no longer repeats the app's name as an eyebrow and says the brand's line under it instead, and "See it in the scene ↗" says "On the overview ↗" and is not drawn on an embedded face with no scene. The document's `pages` gains `overview`, `arrange-pages` takes it, `graview check` adds `pages-overview-taken` (a place whose address is the overview's), and the wire's `capabilities().shipped` gains FR-131 and FR-132. Ops, stored formats and tool names are unchanged.
- 9eaa3c9: The framework spells in American English. The code, the sentences it says to a person and to a model, the comments, the docs, the skills and the test names had drifted into British spelling in some four hundred files, so one thing had two names, and an export spelled one way was an import a stranger got wrong the other way. Every one is now American: color, center, behavior, judgment, labeled, canceled, catalog, gray, normalize, and the rest of their kind. What the platform and third parties own keeps their spelling: `aria-labelledby`, the status Google Calendar gives a deleted event and MCP's `notifications/cancelled`. Published changelogs and Graview Cloud's documents among the test fixtures are kept as written. A test at the root, `tests/the-repo-spells-in-american-english.test.ts`, reads every tracked source, doc, skill and changeset for the British forms and names the file and line of any it finds, so the drift does not come back.
  
  Compatibility: renamed outright, with no aliases. `@graview/core` exports `normalize` (was `normalise`), `summarize` (was `summarise`), `humanizeField` (was `humaniseField`), `colorsIn` (was `coloursIn`) and `connectorHueColor` (was `connectorHueColour`). `@graview/primitives` exports `humanize` (was `humanise`). `@graview/react` and `@graview/react/provider` export `honorSetting` (was `honourSetting`). In the declaration, a setting says `honored` (was `honoured`), a brand's connector kit says `color` (was `colour`, in `brand.kit.connectors.all` and `byEdge`), as does a `checkKitContrast` finding, and an invariant written in the rule language carries `judgment` (was `judgement`). Two check finding codes are renamed: `kit-color-unreadable` (was `kit-colour-unreadable`) and `setting-not-honorable` (was `setting-not-honourable`). The scene's CSS custom property `--graview-center-y` was `--graview-centre-y`. Sentences said to a person or a model that used a British form now use the American one. Ops, stored formats, the document format, wire messages and tool names and schemas are unchanged.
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
  - @graview/layout@0.1.16
  - @graview/tools@0.1.16
  - @graview/render@0.1.16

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
  - @graview/tools@0.1.15
  - @graview/layout@0.1.15
  - @graview/render@0.1.15

## 0.1.14

### Patch Changes

- fc42f1e: A coverage cell over a path selects what it joins (FR-111). A filled cell wore only its column's id, so on a Strengths lens that crosses people with skills through a `strength` record, choosing Ryan × SEO selected SEO, and its line ran to the collapsed strengths' district — a stand-in for records the picture does not draw. A filled cell now says what it joins (`data-graview-joins`: its row, its column and the records on the path, `["p-ryan","sk-seo","st-ryan-seo"]`), and choosing it selects exactly those: on the Graview face the scene's selection is the three (`onPick` carries the joins; shift or ⌘ adds them), and on the routed face's `/places/<as>` the picture stays where it is, lit with its row and its column, instead of going to the column's page — the row's and the column's names still go to their pages. The lens draws the crossing's own lines, from the cell to the row's name and to the column's head, ending on each, inside the picture so they scroll with it; a stacked grid on a phone names the column inside the cell, so there the line is the row's. A record on the path gets a line only where it is drawn as itself, and nothing is drawn to a district: the scene's selection lines give way to a chosen crossing, and draw from the cell only to a joined record that has a card of its own on the stage. `verify-declared` chooses Ryan × SEO on both faces at 1440×900 and 390×844 and asks that each line ends on what it names and that no line goes to a district.
  
  Compatibility: unchanged for stored data, ops, tool schemas and the wire. A filled coverage cell keeps `data-graview-pick` (the column's id) and gains `data-graview-joins`; a host or test that read the scene's selection after a cell press reads the row, the column and the joining records where it read the column. The routed face's place page no longer navigates on a cell press. `capabilities().shipped` gains `FR-111`.
- 0cee289: A page opened on a stop whose record is gone lands where the app opens, instead of re-rendering for ever. The stop an app is opened on is its home, and a focus on a record that is no longer there falls back to the home. When the opening stop itself named the record, the fallback put the dead id straight back, the next render took it out again, and the scene never settled. That happened to an embed handed `#focus=<id>` for a record since removed, to an embed opened at an address (FR-106) whose fragment names a record that is gone or that the seat may not see, and to any of them when an act removed the record it opened on. React gave up with "Maximum update depth exceeded", the face's boundary drew it again, and the tab hung. A home that names something gone now gives way to where the declaration opens, or to altitude when it names nowhere.
  
  Compatibility: unchanged for ops, stored formats, the wire, the declaration and check finding codes, and tool schemas. A provider whose opening stop names a gone record now opens where the declaration opens.
- 3f02759: The room under a district's signpost is sized from its place names as the brand's face draws them (FR-118). The marquee's height was estimated from the letter count at an average letter's width, so a brand whose body is a wide display face wrapped names onto lines the city had not made room for, and the column ran past its district into the one below. The scene now measures each name with `measureText` in the face it reads off its own element (an embed scopes its brand to itself), at the marquee's size and its heavier weight, again once the brand's fonts have loaded, and wraps it word by word as the browser does; the layout sizes the band from that and hands the district the same room, and never under the estimate. Where nothing can measure — Node, jsdom — the estimate is the answer, as before.
  
  Compatibility: unchanged for stored data, ops, tool schemas and the wire. `LayoutOptions` takes an optional `nameWidth`, `marqueeHeightFor` an optional third argument (a `NameWidth`, exported from `@graview/layout` and `@graview/layout/view`), and `@graview/react` (and `@graview/react/drawing`) exports `useMarqueeRoom`, the room the scene reserved for a marquee of given names. A marquee in a wide face may come out taller than it did.
- 8c43964: A pill means "press this to choose", or a state (FR-117). Building En Dash Org on Graview Cloud ended in one verdict: "too many pills, and too much cut-off text, on every face". When everything is a capsule, nothing reads as the thing to press, and a state badge, the one pill that earns its place, no longer stood out. Now one rule holds on every face. A capsule is a choice the reader can make, or a record's state badge, and nothing else is one. In a set of choices (the face switch, a calendar's range, the "Answers come from" setting, the embed's seats), the one chosen wears the capsule and the others are words to press. The places are text tabs that scroll, with the current one underlined, on a desk and on a phone alike. They are tabs rather than a menu because the places are the app's own navigation, read at a glance: a menu hides every name behind a press, and tabs keep every name whole and on screen. The tabs scroll sideways, a mouse wheel included, and the edge with more beyond it fades. The place you are on is scrolled into view, and each tab is a button the keyboard reaches. The "+N more" select and the phone's single select are gone. A district's name in the scene is text on its plot, haloed in the ground's colour, and its trouble bar is the name's baseline. The open control beside it is a quiet chevron. The scene's "Up" / "Down to …", the zoom control, the seat's suggestions and a calendar's previous, today and next are quiet buttons or links. A record is a card. A chip, a coverage cell's label, a relation's sign on a line and a kind's link on the routed home have a card's corners. A place page's other pictures are links. A kind's mark is its plot in miniature, a small iso tile in the kind's hue, rather than a round dot. A badge is not drawn where its context already says it. No card on a status board wears its own column's status, and a row under a grouped list's heading does not repeat that heading's value. The same goes for a field block of the board's own field. Other badges and blocks are drawn as before. A new harness, `pnpm verify quiet`, mounts the embed over the org app and Cloud's vendor template, as Cloud mounts it. It counts pills by Cloud's own definition: a visible element under 34 px tall, with a corner radius of at least half its height and a fill or a border. It runs in Chromium, WebKit and Firefox at 390×844 and 1280×800, in both schemes. The org app's desk Graview face goes from 39 pills to 4, and the vendor template's phone Pages home from 34 to 7. On the vendor template's desk Graview face it is 20 to 4, and on the org app's phone "Skills and levels" 12 to 7. No board card wears its own column's status, where four did. Cloud's hosted page loads 580 402 bytes up front (567 KB), where it loaded 580 510, so the design pass is 108 bytes smaller up front. The embed without the studio is 696 582 / 178 525 bytes first, where it was 696 428 / 178 422, and its gzipped budget is now 178 600.
  
  Compatibility: `Places` renders `nav[data-testid="places"]` holding `button.graview-place-tab[data-testid="place-<as>"]` (with `aria-pressed`) at every width. The `places-more` select and the compact `select[data-testid="places"]` are gone, and `compact` now puts the tabs on a row of their own. At altitude, `.graview-kind-face` has no capsule: no background, border or radius, and `[data-graview-tally]` is drawn at its foot. `.graview-kind-open`, `.graview-zoom`, `.graview-zoom-button`, `.graview-altitude-control` and `.graview-kind-tag` are no longer capsules. `Chip` has a 6 px radius. A kind's mark with no figure (`[data-graview-figure-kind="dot"]`) is a clipped iso tile, no longer a circle. The columns lens and a grouped list tell the cards they draw which value their heading already says; there is nothing new to import. `capabilities().shipped` gains `FR-113`, `FR-117` and `FR-118`. Ops, stored formats, wire messages, check codes and tool schemas are unchanged.
- 63dfe90: Changing the seat is not going somewhere. A page focused on a record the new seat may not see has its stop resolved to where the app opens, and under `UrlSync` (the whole-page Shell's `syncUrl`, an embed handed the address bar) that resolution was pushed as a new history entry — so Back landed on the record's address, which the seat cannot see, which fell back again: a step that went nowhere. A change of principal now replaces the entry it resolves, and travel made afterwards still pushes. Under memory routing nothing is written, as before.
  
  Compatibility: unchanged for stored data, ops, tool schemas and the wire. A seat change no longer adds a history entry.
- 05b0a95: A hosted page has room again: Cloud's hosted page loads 555.0 KB up front, where this round's features had brought it to 570.0 KB, and its budget comes down from 572 KB to 563 KB. Graview Cloud holds its shell to 595 KB with about 25 KB of its own, so the framework's page has to stay near 565 KB for Cloud to have any room; Cloud's shell built from these sources measures 554 KB, where it measured 569. Nothing a reader sees changed. A bundler gives a whole file to a page's first chunk when the first chunk can reach it and any chunk uses it, and the frame of every face reached, through the entries it imports up front, files that only a drawn view uses. Those now have entries of their own, fetched with the face that draws them. `@graview/react/drawing` holds the measured text, the kit's connector, the boundary a view draws inside, the sets a view lights and dims by, the fields edited in place, the others placed on a picture and the attention a seat pipes in (React 6.1 KB smaller up front, and `@graview/render` no longer up front at all). `@graview/tools/edit` holds the fields a record lets a reader change, and the reader's pins left `@graview/tools/frame` (tools 1.7 KB). A label's fit left `@graview/layout/view`, which keeps only the estimate of a line's width (layout 1.6 KB). The arranging of a list is `@graview/core/arrange`'s (core 4.0 KB). And the assistant fetches the describer when a place is first asked about, not with its seat, so the pages face alone loads 475.8 KB first, where it loaded 488.7. The bundle budgets come down where they shrank: the pages face alone to 488 000 / 166 000 bytes, the embed without the studio to 682 500 / 173 500, and the embed with the studio handed in to 1 472 000 / 436 500.
  
  Compatibility: the arrangement's functions moved from `@graview/core` to `@graview/core/arrange`: `arrange`, `arrangeable`, `arrangeAllows`, `admitArrangement`, `asksForThePast`, `bucketStart`, `conditionHolds`, `edgesOf`, `formatArrangement`, `matches`, `NO_ARRANGEMENT` and `parseArrangement`. Their types stay on `@graview/core`. `useActivity`, `useAttention`, `useDrawnSize`, `useTextMeasure`, `useEditableFields`, `useFlagged`, `useImplicated`, `useReached`, `NOTHING_FOUND`, `useKit`, `kitConnector`, `ViewBoundary`, `anchorOf`, `placeOthers` and `AUDIENCE_ROW` moved from `@graview/react/provider` to `@graview/react/drawing`, and all of them are still on `@graview/react`. `editableFields`, `loadPins`, `savePins`, `togglePin` and `NO_PINS` are no longer on `@graview/tools/frame`: `editableFields` is on `@graview/tools/edit`, and all of them are still on `@graview/tools`. `fitLabel`, `areaOf`, `boxOf`, `centroidOf`, `overlaps` and `spanAt` are no longer on `@graview/layout/view` and are still on `@graview/layout`. `@graview/core/arrange`, `@graview/react/drawing` and `@graview/tools/edit` are new entries, and a linked project's vite config aliases each of them. Ops, stored formats, wire messages, check codes and tool schemas are unchanged.
- Updated dependencies [f842422]
- Updated dependencies [fc42f1e]
- Updated dependencies [860223c]
- Updated dependencies [1e7eba5]
- Updated dependencies [3f02759]
- Updated dependencies [5a236ea]
- Updated dependencies [cc50785]
- Updated dependencies [45842b7]
- Updated dependencies [8c43964]
- Updated dependencies [b8c4527]
- Updated dependencies [ab91f13]
- Updated dependencies [b9435aa]
- Updated dependencies [05b0a95]
- Updated dependencies [6ac06de]
- Updated dependencies [bd69456]
  - @graview/core@0.1.14
  - @graview/layout@0.1.14
  - @graview/tools@0.1.14
  - @graview/render@0.1.14

## 0.1.13

### Patch Changes

- ed5444b: A host whose page is the app can give the routed face the address bar (FR-106). The embed's routed face ran on a memory router, so in Graview Cloud's hosted app a place could not be linked, reloaded or shared: loading `/places/vendors-by-status` drew the home, and opening the board's tile left the address at `/`. The embed takes `routing: "address"` now, with a `basePath` for a host that serves the app under a path of its own (`/apps/<id>/`; `/` by default). The routed face then reads its route from the address and pushes each page it opens. Places (`/places/<as>`), records (`/<plural>/<id>`) and the home have their own addresses. Back returns to where you were, and a reload stays put. The address also says which face is drawn. A page past the home is the routed face. A fragment at the home is the scene's stop, kept the way the whole-page Shell keeps it: a step is pushed, and moving the furniture replaces. A bare home is the routed face's home, or on arrival the host's `face`. The face toggle pushes the address of the face it goes to, so Back undoes it, and the toggle returns to the page you left. `mount` opens on the face the address names, and `faceAtAddress(options)` says which that is for a host that renders `<Embed>` itself. `routing: "memory"` stays the default for an embed inside somebody else's page, and it never writes `history` or changes `location`. A host that keeps its own history stays on memory routing. `onNavigate(path, how)` tells it each page the routed face opens, and `setPath(path)` on either handle sends the face back to one. `PagesApp` takes the same `onNavigate` and `path`. `addressOf(place, { basePath })` in `@graview/core` spells a place from `placesOf` under the base, exactly as the face's own links do, `pathWithin` reads an address back, and `basePathOf` normalises a base. Trailing slashes are the same base, and encoded slugs stay encoded. A new harness, `pnpm verify address`, holds all of this in Chromium, WebKit and Firefox at a desk and a phone, and it checks that an article's embed makes no history writes. The scene's fragment sync (`UrlSync`, `useUrlSync`, `adjustment`) is now a module of its own, so a page that never syncs the fragment does not load it up front. Cloud's hosted page loads 577 855 bytes up front (564 KB), where it loaded 575 357; the budget stays at 572 KB. The embed without the studio is 694 569 bytes first, where it was 692 174, and its budget is now 695 000 / 177 500. The gzipped budget for every face is now 439 000.
  
  Compatibility: `@graview/react/provider` no longer exports `UrlSync`, `useUrlSync` or `adjustment`; `@graview/react` still exports all three. `capabilities().shipped` gains `FR-106`. Memory routing is the default, so an embed that does not ask for the address bar behaves as before. Ops, stored formats, wire messages, check codes and tool schemas are unchanged.
- Updated dependencies [2b05a64]
- Updated dependencies [8bc3c59]
- Updated dependencies [4d3c1f9]
- Updated dependencies [ed5444b]
  - @graview/core@0.1.13
  - @graview/layout@0.1.13
  - @graview/render@0.1.13
  - @graview/tools@0.1.13

## 0.1.12

### Patch Changes

- 4801c44: What only a fetched face, an agent's seat or the checker uses has left `@graview/core`'s main entry and `@graview/core/document` for subpaths named for what they hold, and the hosted page has room again. A hosted page imports both barrels up front. esbuild gives a whole file to every chunk that can reach it, so a name a barrel re-exported rode in the page's first chunk as soon as any lazily loaded face used it, though the page never called it before a reader acted. Measured from esbuild's metafile, three moves were each worth more than 2 KB. The first is `@graview/core/blocks`: a view's blocks resolved against a record, and the computed values they read. It took 8.3 KB off. The second is `@graview/core/check` with `@graview/core/scene`. The checker was reachable from both barrels: `checkApp` from the main entry, and `compileDocument` beside the compiler a page uses. Through it the page reached the city, which only the scene draws. The checked compile and template instantiation are now modules of their own, so the compiler a page uses no longer imports the checker. This took 2.6 KB off. The third is `@graview/core/figures`, the shipped drawings, which took 2.8 KB off. The page now loads 575 357 bytes up front (562 KB), where it loaded 589 079 (575 KB). Cloud's own shell, built from these sources, is 560.3 KB, where it was 573.7. The budget claim is now 572 KB: the new figure with 10 KB of headroom. The embed without the studio now loads 692 174 bytes first, where it loaded 787 572. The studio, fetched only when it is drawn, asked for `checkApp` through `@graview/core`, so the checker and the document compiler it reaches rode in the frame's first chunk. Its budget comes down to 693 500. A test names every moved export and holds it off both barrels, and the hosted page's test holds the modules themselves out of what it loads first. Some levers were measured and left alone because each was under 2 KB: `formFields` and the rest of the act form (1.8 KB), `beginning` (1.7 KB), the JSON Schema helpers (1.3 KB) and `walkKinds` (0.3 KB). zod's JSON Schema writer (20 KB) stays up front. `zod/mini`, which the page needs, re-exports `toJSONSchema`, so no subpath of ours can put it out of the page's reach while the companion's act tools use it.
  
  Compatibility: these exports moved, with no alias left behind. From `@graview/core` to `@graview/core/check`: `checkApp`, `formatFindings`, `describeApp`, `generateAgentsMd`, `generateLlmsTxt`, and the types `CheckResult`, `Finding` (the checker's), `Severity` and `DescribeOptions`. From `@graview/core/document` to `@graview/core/check`: `compileDocument` and `instantiateTemplate`. `compileDocumentWithoutCheck` stays in `@graview/core/document`. From `@graview/core/document` to `@graview/core/blocks`: `compileBlocks`, `fieldSpecsOf`, `isTallBlock`, `resolveBlocks`, `safeHref`, `sayNumber`, `computedNames`, `computedValues`, `withComputed`, and the types `BlockContext`, `ResolvedBlock`, `ResolvedList`, `SpecBlock`, `ComputedRecord`, `ComputedValues` and `PlainComputed`. From `@graview/core` to `@graview/core/scene`: `BLOCK`, `cityExtent`, `cityMap`, `heightOf`, `MAX_SIDE`, `plotsOverlap`, `roadsOf`, `sharedEdges`, `sideFor`, `toIso`, `villageCap`, `villageOf`, `sceneDistricts`, and the types `Building`, `CityHints`, `CityMap`, `Plot`, `Road`, `SceneDistrict` and `SceneDistrictOptions`. From `@graview/core/document` to `@graview/core/scene`: `sceneThumbnail`, and the types `SceneThumbnailOptions` and `ThumbnailSource`. From `@graview/core` to `@graview/core/figures`: `FIGURES`, `FIGURE_NAMES`, `figureBrief`, `figureFaults`, `figureSvg`, and the type `Figure`. `@graview/primitives` still re-exports `compileBlocks`, `safeHref`, `sayNumber` and `SpecBlock`. A project made by `graview create` imports `checkApp` and `compileDocument` from `@graview/core/check`, and a linked one aliases the four new subpaths. Ops, stored formats, wire messages, check codes and tool schemas are unchanged.
- Updated dependencies [4801c44]
  - @graview/core@0.1.12
  - @graview/layout@0.1.12
  - @graview/tools@0.1.12
  - @graview/render@0.1.12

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
  - @graview/layout@0.1.11
  - @graview/render@0.1.11
  - @graview/tools@0.1.11

## 0.1.10

### Patch Changes

- 6b7edf9: A declared lens draws (FR-79). A document's `lenses` were accepted and drew nothing, and so were a TypeScript app's: a lens drew only because the app's own UI called `createTimelineLens(…)` and registered the result with a title, so a chat that wrote a lens into a document made something nobody would ever see. A `lenses` entry now takes a `title`, an `on` (the kind it stands on, when its bindings do not say) and data-only `options`, and a shipped lens with a title is a place: a pill on the bar, a drive-in from altitude and a page at `/places/<as>`, registered over each kind it stands on at many × full and many × summary. `declaredLenses(app)` in `@graview/core` decides which lenses draw, with which factory options resolved from the bindings, and why the rest do not; `SHIPPED_LENSES` names the six it maps — `timeline`, `calendar`, `coverage`, `board`, `plan`, `reach` — with their roles and the options each takes. `registerDeclaredLenses(registry, app)` in `@graview/primitives` (and `@graview/primitives/frame`) registers each as a door to the shipped factory, fetched when a lens is first drawn (`fetchDeclaredLenses`), and `declaredViews(app)` is the defaults, the view specs and the declared lenses in one registry. The embed calls it for every app it mounts, so a document's lenses draw with no views at all. What a factory needs that cannot be data is derived: a timeline's columns from the values its `column` field takes (or `options.columns`), its axis words from its extent, a calendar's `today` from the reader's own clock unless `options.today` names one. `graview check` says why a titled lens cannot draw, at its path — `lens-cannot-draw`, `lens-option-unknown`, `lens-title-taken`, `lens-not-shipped`, every one a warning — and a shipped lens needs no `requiredRoles` or `binds` of its own (`requiredRolesOf`, `bindsOf`). `plan` joins the shipped names in the checker and in `graview describe`, which now says which declared lenses draw, over what, at which address, and why a titled one does not. `placesOf(app)` lists every place an app has — the home, each lens, each kind — as `{ slug, title, kind, cardinality, address, stop, lens?, hidden?, first? }`, for a host to list. Apps/todo, apps/rota, apps/gauntlet and apps/discography declare their shipped lenses with titles and register none of them by hand. The studio keeps two lenses of one name apart by their titles. `@graview/primitives/scene` is a new subpath (the companion, the inspector, the places bar), which the embed's scene face and the pages' assistant import so that a face which draws no lens does not carry the six factories; `@graview/primitives/pages` also exports `registerDefaultViews` and `registerViewSpecs`. The bundle budgets for every face and for the studio handed in rise to 1_400_000 / 412_000, and what a page without the studio loads first to 203_000 gzipped, said in `scripts/lib/bundle-budget.mjs`, which now measures from the page's own entry rather than the first chunk esbuild lists. A hosted page carries 563 KB up front. Unit tests compile a document declaring one lens of each shipped type and find each drawn by its title on the embed's bar and at its page, `check` and `describe` agreeing with the one list; `verify-declared` does it in a browser. The `graview-lens` skill says to declare a shipped lens rather than register it. `capabilities().shipped` names FR-79.
  
  Compatibility: the declaration and check finding codes — additive within `graview-document@1`: `title`, `on` and `options` are new optional fields of a `lenses` entry, and `requiredRoles` is optional on `LensDeclaration`. The new codes are warnings, never errors, and a declaration that checked clean before still does; a check's `where` names a titled lens by its title. The wire — `capabilities().shipped` gains `FR-79`. Ops, stored formats and tool schemas are unchanged. `ViewRegistry` gains optional `arrange` and `arrangement`, so a hand-built registry needs neither.
- 77a9fdc: A home view from the closed block set (FR-81). The home was always derived, and a document that wrote `views.home` was refused. A declaration's `home` — a document's `views.home`, a list of blocks — is now the home's body on both faces: on the routed face it replaces the derived home under the shell, its first headline the page's `h1`; on the Graview face it stands as a landing over the picture whenever the scene is at home (nothing focused, nothing chosen), at ground level and from altitude, on the side the companion leaves free, put away by going anywhere or by its own button (`HomeLanding` in `@graview/primitives` and `@graview/primitives/scene`, drawn by `Shell` and the embed's scene face). An empty graph still opens on the way in: the home view yields to the beginning until there is a record to show. Three blocks join the set, and work in a card, a row and a page as well as the home: `headline` (a template), `figure` with an expression (`{ figure: "sum(all('package'), net)", as: "number" | "money" | "percent", currency: "USD", label }`; `{ figure: true }` is still the kind's picture), and `list` (`{ list: expr, sort: key | { by, direction: "asc" | "desc" | "choices" }, limit, group: field | { by, headings }, empty, as: "card" | "row" }`), which draws each record with its own card or row spec and makes it a link — a record's address on the routed face (`SpecLinks`), a pick on the scene. Blocks about no one record may not name a bare field and reach records with `all('kind')`; a list's sort key and group are held to the kinds its source reaches. A lens named `blocks` with a title, an `on` and `options.blocks` is a place drawn from the same blocks, so a chat can write a picture with no code (`SHIPPED_LENSES.blocks`). The registry carries the home view beside the places (`registry.home(view)`, `registry.homeView()`), set by `registerDeclaredLenses` and fetched when first drawn (`fetchHomeView`); `graview describe` says the home is drawn from blocks, and the document diff says when the home's look changes. FR-83's gap closes: a kind's `glance` may name a computed field (the card and the list line work it out over the seat's graph), and a `label` or `describe` may name one worked out from the record alone — one that reads beyond the record is refused, since a label is said with no graph in hand. `packages/core/tests/document/fixtures/lifelogics.gdd.json` rebuilds LifeLogics' front page and its four lenses as data; unit tests draw it, and `verify-declared` draws it on both faces at 1440×900 and 390×844 in both schemes. The `graview-pages`, `graview-node-kind` and `graview-lens` skills say how. The bundle budgets rise with measured numbers in `scripts/lib/bundle-budget.mjs`: an embed without the studio to 815_000 / 215_000 (measured 802_562 / 209_988), every face and the studio handed in to 1_430_000 / 424_000 (measured 1_420_964 / 418_572 and 1_414_220 / 413_619); a hosted page carries 584 KB up front, and a face before it draws at most 840 KB (the scene measured 836_810, from 817_424). `capabilities().shipped` names FR-81.
  
  Compatibility: the declaration and check finding codes — additive within `graview-document@1`: `views.home` as a list of blocks, the `headline`, `list` and expression `figure` blocks, and the `blocks` lens are new; `views.<kind>` as an object of slots reads as before, so a kind called `home` keeps its views. A titled lens named `blocks` was a warning before and draws now; what its blocks cannot say is a warning at its path, never an error. A `label`, `describe` or `glance` naming a computed field was an error and is now accepted where it can be said. New codes (`list-sort`, `list-group`, `list-limit`, `list-as`, `list-empty`, `view-currency`) are errors only on blocks that could not compile before. The wire — `capabilities().shipped` gains `FR-81`. Ops, stored formats and tool schemas are unchanged. `ViewRegistry` gains optional `home` and `homeView`; `RenderContext` an optional `budget`.
- 03733a0: A road and a connector say which two things they join: each `.graview-road` carries `data-graview-from` and `data-graview-to` with the ids its two plots wear in `data-graview-plot`, and each `path[data-graview-connector]` carries the ids its two ends land on, in the edge's direction. A design that lights the roads touching a district is a selector's work, not a path parsed back to the plot nearest each end.
- 5703a27: A worker view's links stay in the app (FR-93). The kit's `gv-link` could go to any `https:` address a host allowed, and a view written by a chat should be able to send the reader to a record or a place of the app it is drawn in, and nowhere else. The open kit already draws no `href`, so a view's `<a href="https://…">` is text. A view now writes `<a data-record="offer:coaching">` or `<a data-place="the-packages">`, and the host makes that a link: focusable, with the role of a link, and followed by the host when the viewer presses it or presses Enter on it. It goes only to a record the viewer may see or a place the app has. `graview.navigate("offer:coaching")` and `graview.navigate({ place: "the-packages" })` from the view's code are held to the same, and the guest-view protocol gains `navigate` with a `place`. A view's props list the app's named places as `places`, with each one's slug, title and kind, and `mountWorkerView` takes `places` and an `onNavigate` that hears `{ record }` or `{ place }`. A followed link is the view's region's alone: the face around it does not also take it for a press on the card. A press bound to an act is the host's alone in the same way.
  
  Going somewhere means what the face says it means. `@graview/react` gains `useGoTo` and `GoToContext`. On the Graview face, going to a record focuses and chooses it, and going to a place draws it. The routed face provides its own: a record's page, and a place at `/places/<slug>`. `workerView` and `workerHome` use it, so a worker view's links work on both faces with nothing more from the app. The kit's `gv-link` keeps `links.origins`: it is the kit's one deliberate way out, to the origins a host lists, and an open-kit view has no such way.
  
  A unit test draws a view's links into a shadow root and follows them by a press and by Enter. A link to a record Lin may not see, a place the app does not have, an address, and the same asked from code each go nowhere, and the last three are counted dropped. `guest-sandbox --transport=place` adds a second worker view, "What we heard", and makes the package lens's offers links. On the pages face, an offer's link goes to that offer's page, and "See the packages", followed with Enter, goes to the package lens. The view's `<a href="https://…">` is drawn as text with no href and no role. On the Graview face the same link to the place draws it, and an offer's link focuses and chooses the offer. All seventeen claims hold in Chromium, WebKit and Firefox.
  
  Compatibility: the wire — additive: `navigate` may carry a `place` in place of `to`, and `GuestProps` gains an optional `places`. Ops, stored formats, check codes and tool schemas are unchanged.
- 6852b7d: `pages` is a real arrangement (FR-80). A document's `pages` was accepted and never compiled, and an app had no way to say what its home shows first or where it opens. `pages: { order?, hide?, first? }` (`PagesArrangement`) is now typed, compiled onto the app, given back by `toDocument`, and honoured on both faces. `order` names kinds in the order the routed face's gallery and nav and the city at altitude take them (`orderKinds`); kinds it leaves out follow as declared. `hide` takes kinds off the home only — their cards and counts — and a hidden kind keeps its list, its records, its place in the nav and its search results. `first` names where the app opens: a place by its title or address word, a kind by its name or plural, or `"home"` (`openingOf`). The routed face opens there once, replacing the arrival so Back leaves the app, and the masthead still goes home; the scene opens on it when nothing else was asked (`openingView` in `@graview/react`, which the provider and the embed use). The arrangement travels on the view registry beside the places (`registry.arrange(pages)`, `registry.arrangement()`), set by `registerDeclaredLenses` and carried by `layerViews`, so every face that reads the places reads where they go. `graview check` names a kind in `order` or `hide` that is not there and a `first` that is no place, kind or home — `pages-kind-unknown`, `pages-first-unknown`, warnings at their paths — and `graview describe` says where the app opens, the order and what the home leaves off. Removing a kind in the document editor takes it out of `order` and `hide`, and renaming one renames it there. Unit tests compile a document that orders three kinds, hides one and names a lens first, and find it opening on that lens on both faces with the home in that order and the hidden kind reached by link and by search; `verify-declared` holds the same in a browser. The `graview-pages` skill says how. `capabilities().shipped` names FR-80.
  
  Compatibility: the declaration and check finding codes — additive within `graview-document@1`: `pages` was any object and is now one whose `order`, `hide` and `first` are typed; other keys are still accepted, so a document that compiled before still does. The new codes are warnings. The wire — `capabilities().shipped` gains `FR-80`. Ops, stored formats and tool schemas are unchanged.
- Updated dependencies [6b7edf9]
- Updated dependencies [4ae597b]
- Updated dependencies [f9d5951]
- Updated dependencies [c3e2c1d]
- Updated dependencies [77a9fdc]
- Updated dependencies [6809372]
- Updated dependencies [77a9fdc]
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
- Updated dependencies [7307a0c]
  - @graview/core@0.1.10
  - @graview/tools@0.1.10
  - @graview/layout@0.1.10
  - @graview/render@0.1.10

## 0.1.9

### Patch Changes

- 0ecda3f: A dialog a popover opens takes over from it. The studio opens from a button in the profile menu, and with the profile in the top layer (FR-76) the menu stood over the studio's bar. When the keyboard goes into a dialog the popover does not hold, the popover closes — its pane stays mounted where its owner keeps it so, and the dialog with it — and when that dialog is gone and has left the keyboard nowhere, because its way back was a control in the closed pane, the keyboard goes to the popover's trigger. A unit test opens a dialog from a popover, finds the popover closed, closes the dialog and finds the keyboard on the trigger; `verify-studio` opens the studio from the profile and closes it with nothing left on `<body>`. `verify-studio` and `smoke-create` follow the family too: the studio's seat is opened again after a press elsewhere in the studio closes it, and a narrow embed's profile is held to being whole on screen and on top rather than inside the embed's box.
  
  Compatibility: unchanged — ops, stored formats, the wire, check codes and tool schemas.
- b5a4bfc: A host speaks in the app's own notices (FR-75). Graview Cloud said "a newer version is available", "offline — changes will be sent when you reconnect", "held while a repair is checked", a conflict with two choices and a refusal's sentence as elements of its own fixed over the app at `z-index: 1000`, in a copy of the framework's floating panel kept in step by hand. The embed's handle now has `notify({ kind: "toast" | "banner", sentence, tone?, action?, actions?, id?, timeout? })`, and so does `@graview/embed/pages`'s. It returns `{ id, dismiss(), update(change) }`. A toast goes by itself after `TOAST_MS` (six seconds; `timeout` says otherwise and `false` keeps it), unless it carries an action, when it waits for one; a banner stays until it is dismissed. A notice said under an `id` already showing takes its place. `tone` is `info` (the default), `good`, `warn` or `bad`, drawn as the notice's edge and dot in the theme's own colours. An action is a press (`onSelect`) or a link (`href`, `target`), the first drawn as the one the notice asks for, and either closes the notice; every notice has a dismiss control. Banners stand at the top of the picture and toasts at its foot, in the floating panel's look and the embed's scheme. Both are in the browser's top layer on the ladder's toast rung (FR-76), and are shown again over any popover of the family that opens after them (`raiseOverPopovers` in `@graview/react`). Each is said aloud as it arrives through a polite live region, and one whose tone is bad through an alert. `createNoticeBoard` and `Notices` in `@graview/primitives` are the board and its drawing: a React host drawing `<Embed>` passes `notices`, and the whole-page `Shell` takes a board as `notices` and draws it over its scene. This is the framework's reading of a request that arrived cut off at "the embed handle exposes `notify({ kind: "toast" | "banner"`": the sentence, the tone, the action, the id and the handle with `dismiss` and `update` are what the rest of that request most plausibly said, and `warn`, `actions` and `timeout` are added for Cloud's offline banner, conflict card and newer-build notice. A unit test says a toast, sees it said aloud and gone, keeps a banner past a minute and changes it in place, says a bad one as an alert, replaces one by id, presses an action and follows a link, and does it on the pages alone. `verify-chrome` says a banner and a toast through the handle on the embed's Graview face at 1440×900 and 390×844, in light and in dark: both are in the top layer, inside the viewport and on top at their middle, in the floating panel at better than 4.5:1, and said aloud. The toast stands over the profile opened after it, goes by itself while the banner stays and changes in place, a bad one is said as an alert, and a dismissed banner is gone. The `graview-embed` skill says to use it. `capabilities().shipped` names FR-75.
  
  Compatibility: the wire — `capabilities().shipped` gains `FR-75`, nothing else on it moves. Ops, stored formats, check codes and tool schemas are unchanged. `EmbedHandle` and `PagesEmbedHandle` gain `notify`, so a host's own stand-in for either needs one.
- d953bf9: A host can draw a picture of an app without a browser (FR-74). A host listing apps wants each one to look like itself, and the only thing that drew an app was the live Scene, which needs a DOM. So Graview Cloud drew its own iso tiles from each app's kinds, with `hueFor` and copied shading. `sceneThumbnail(source, { scheme, width, height, counts, background, title })` in `@graview/core/document` now returns the Scene from altitude as one SVG string. `source` is a `graview-document@1` document, its JSON, or a `GraviewApp`. Each kind's plot stands where the Scene puts it, in the Scene's lighting (`isoShade`, FR-73) and in the kind's hue, with a brand's `accents` honoured. A district stands as one block, or, when a host passes counts from a snapshot, as its village: one building per member, placed by the same `villageOf` the Scene's ground uses, up to what the plot holds. Counts grow a plot on its own corner, as in the Scene. At a card's size a big app's buildings would be a pixel across, so a village is drawn only while a building is at least four pixels wide and the picture holds at most 160 of them. Past that, each populated district stands as one taller block. The default size is 264 × 132, a card tile. The view box is the drawing's own bounds, widened to the asked proportion so the city is centred and never stretched. A document that does not compile draws the empty ground with a title that says so, and nothing is thrown on a listing page.
  
  The picture is pure: no DOM, no React, no clock, no randomness. The same document gives the same bytes in Node, a worker or a page. Everything from the document is a tenant's words, so the app's name, each kind's name and plural and a host's title are escaped, `&`, `<`, `>`, `"` and `'` alike. Nothing in it refers outside itself: no `href`, no `url()`, no style, no font. Every colour is a hex the code computed rather than a value it was handed, and a brand's ground is read through `coloursIn`. It carries a `role="img"`, a `<title>` naming the app and its first six kinds, and a `<title>` per district. `sceneDistricts(app, { counts })` in the main entry is the same answer as data: each kind's plot, hue, plural label and count, in the order the Scene walks the map (`beginning(app).order`). The village arithmetic (`villageOf`, `villageCap`, `heightOf`) moved from `@graview/react`'s ground into core beside `cityMap`, unchanged, so the Scene and the picture place members with one function.
  
  A document test holds determinism across a document, its JSON and its compiled app. It holds escaping, with `<script>`, `"`, `'`, `&`, `]]>` and a CDATA opener in the app's name, a plural and a host's title, and with a declared app's kind name that no document regex has held. It holds both schemes against `isoShade` and `hueFor`, a brand's accent, villages up to the cap, nonsense counts, an empty app and one that does not compile, fifty populated kinds under 48 KB, forty kinds as a document under 16 KB, and the asked proportion. A layout test runs `layout()` from altitude, with the city order computed as the Scene's root computes it, for the vendors fixture and three studio templates, populated. Every district's plot is the card's plot, the picture draws them in that order, and each hue is the one the Scene's ground paints. The workerd suite draws a picture from a document and from a declared app in an isolate with no DOM. A bare `node` process imports the published document entry, with no DOM globals, and draws the same bytes twice. `capabilities().shipped` names FR-74.
  
  Compatibility: the wire — additive: `capabilities().shipped` gains `FR-74`. The declaration — unchanged: `@graview/core/document` gains `sceneThumbnail`, and no document that compiled stops compiling or changes meaning. Ops, stored formats, check codes and tool schemas are unchanged.
- 4e1d6e3: Every popover opens over everything, and everything else stands on one ladder (FR-76). On a hosted app the profile menu opened under the seat's rail and could not be read: each surface picked its own `z-index` in one stacking context, the profile and the problems 20, the rail 40, the altitude control 5, the zoom 8, a menu 60, the studio 100. Now the transient surfaces — the profile, the problems, the activity, the Find box's suggestions, the districts a row could not hold, a card's acts at the pointer, `ChatPanel`'s pill and the studio's own seat — are shown with `showPopover()` in the browser's top layer, which Playwright's Chromium, WebKit and Firefox all have: drawn over every rail, the scene and anything on a host's page, whatever `z-index`, `overflow: hidden` or `backdrop-filter` their ancestors carry, and still inside the element they opened in, so an embed's scoped theme reaches them and nothing lands on the host. In the top layer a pane is placed by what opened it (`useTopLayer` and `placePane` in `@graview/react`): under it, or over it where there is more room above, kept to the viewport, and no taller than the room it has, so what it holds scrolls inside it. Where `showPopover` is missing the pane stands on the ladder's popover rung. Everything that stays on screen takes a named rung from one ladder written once in `@graview/core` (`LAYERS`, `layer(name)`): scene, overview, rail, popover, dialog, toast, which `themeCss` writes on its root or an embed's box as `--graview-layer-<rung>`. The scene's ground is a stacking context of its own, so what orders its plots, cards, lines, figures and zoom (`SCENE_LAYERS`) can never climb over a rail. `POPOVERS` in `@graview/react` names every popover in the family with what opens it and its pane. A test reads every source file of every package and finds no `z-index` written as a number outside the ladder; `verify-chrome` opens every popover of the registry on the embed's Graview and pages faces and on the Shell, at 1440×900 and 390×844 with the seat open, and finds the pane in the top layer, inside the viewport, and under the browser's own `elementFromPoint` at its middle and at its last row. `capabilities().shipped` names FR-76.
  
  Compatibility: the wire — `capabilities().shipped` gains `FR-76`, nothing else on it moves. Ops, stored formats, check codes and tool schemas are unchanged.
- 7597e22: Every popover behaves as one family (FR-77). Each had its own habits: the profile closed on a press outside it, the districts on a pointer down, the menu at the pointer a frame late and the studio's seat only by its own pill; one gave the keyboard back to its button and the next left it on `<body>`; none moved the keyboard in when it opened; and two could be open at once. `usePopover(name)` in `@graview/react` is the one way, and every popover in `POPOVERS` uses it — the profile, the problems, the activity, the Find box's list, the districts, a card's acts at the pointer, `ChatPanel`'s pill and the studio's seat. Opening one closes any other, page-wide. The keyboard goes to the pane's first control, or to the pane, except under the Find box, whose list is a combobox's and keeps the keyboard in the box. Escape closes it and so does a press anywhere that is not the pane, its trigger or a dialog the pane opened (the studio, from the profile), and the keyboard goes back to the trigger — or, for the menu at the pointer, to the card it was opened on — when it was inside the pane or the press left it on nothing. It hangs from its trigger in the top layer (FR-76), turned over when there is more room above and no taller than the room it has, so no row of it is under the viewport's edge; the profile's settings ran past the bottom of the screen. The hook hands the trigger `aria-expanded` and `aria-controls` and the pane its id, `popover="manual"` and `data-graview-popover`; it takes `open` and `onOpenChange` where somebody else holds the state (the provider's menu, the Find box's own rule for its list), `at` and `returnTo` where there is no trigger, and `popover: false` where the same component is part of something else (`ChatPanel` in the seat's rail). A unit test is generated over the registry: every popover closes another when it opens, takes the keyboard in, closes on Escape and on a press outside and gives the keyboard back, and stays open on a press inside. `verify-chrome` holds every popover each face draws to the same, in the browser, on the embed's faces and the Shell, in Chromium, WebKit and Firefox. `capabilities().shipped` names FR-77.
  
  Compatibility: the wire — `capabilities().shipped` gains `FR-77`, nothing else on it moves. Ops, stored formats, check codes and tool schemas are unchanged.
- e4f7b67: The seat's rail can be put away (FR-78). It took a column of the picture on every screen whether anybody was talking to it or not, and a hosted app's reader had no way to give the map the room. The companion's header now puts it away to a slim tab at the picture's left edge (`COMPANION_TAB`, 36 pixels), and the tab opens it again, by the pointer or the keyboard, which follows the control from the header to the tab and back; both say `aria-expanded`. Put away, the picture's box gives up only the tab and the provider's new `railLeft` (lent by the companion through `registerRail`) tells the layout the seat takes nothing more, so the city lays out into the room: `railInset(width, left)` takes it. The reader's choice is remembered per app under `graview:companion:<app>` in the host's `memory` or the page's storage, every read and write of it wrapped so a frame that refuses storage still works. Narrower than `COMPANION_OVERLAY_BELOW` (960 pixels) the open rail lies over the picture in the floating panel's look rather than taking a column, with the tab kept at the edge; on a phone it is the sheet along the bottom, as before. `mount(root, { companion: "open" | "collapsed" | "hidden" })` sets where it starts, and the whole-page `Shell` takes the same `companion` prop (remembered under the brand's name): the reader's choice wins over `"open"` and `"collapsed"`, and `"hidden"` draws no rail, no tab and no A-key door. The companion takes `start` and `rememberAs`; `CompanionMode` is exported from `@graview/primitives` and `@graview/embed`, and the provider carries `memory`. A unit test puts it away and opens it again with the keyboard following, finds the picture's box padded by the tab and the layout told, the choice kept and read back over the host's start, `"hidden"` drawing nothing, and storage that throws. `verify-chrome` does it from the keyboard on the embed's Graview face and on the Shell at 1440×900 — the scene's box is the frame's width less the tab, the city's first card moves left into the room, the choice survives a reload both ways — and finds the open rail over the picture at 820 wide with the picture all but the tab, and the host's `"collapsed"` and `"hidden"` starts. The `graview-embed` and `graview-agent-seat` skills say how. `capabilities().shipped` names FR-78.
  
  Compatibility: the wire — `capabilities().shipped` gains `FR-78`, nothing else on it moves. Ops, stored formats, check codes and tool schemas are unchanged. `GraviewContextValue` gains `railLeft`, `registerRail` and `memory`, so a hand-built context value for a test needs the first two.
- Updated dependencies [b5a4bfc]
- Updated dependencies [e811d26]
- Updated dependencies [d953bf9]
- Updated dependencies [4e1d6e3]
- Updated dependencies [7597e22]
- Updated dependencies [1aba73e]
- Updated dependencies [e4f7b67]
  - @graview/core@0.1.9
  - @graview/layout@0.1.9
  - @graview/render@0.1.9
  - @graview/tools@0.1.9

## 0.1.8

### Patch Changes

- Updated dependencies [afd37a3]
- Updated dependencies [0e6cccd]
- Updated dependencies [eed0b56]
- Updated dependencies [b12f49d]
  - @graview/core@0.1.8
  - @graview/layout@0.1.8
  - @graview/render@0.1.8
  - @graview/tools@0.1.8

## 0.1.7

### Patch Changes

- Updated dependencies [361b5fa]
- Updated dependencies [8b1a5dc]
  - @graview/core@0.1.7
  - @graview/layout@0.1.7
  - @graview/render@0.1.7
  - @graview/tools@0.1.7

## 0.1.6

### Patch Changes

- Updated dependencies [a5daad4]
- Updated dependencies [94da01b]
  - @graview/core@0.1.6
  - @graview/layout@0.1.6
  - @graview/render@0.1.6
  - @graview/tools@0.1.6

## 0.1.5

### Patch Changes

- 826e19b: A hosted page carries 536 KB up front, not 1,075 KB, and each face of the embed is fetched as it is first drawn (FR-57). Graview Cloud's shell — `openRemote` and the embed over a document compiled in the browser — loaded every face before the app drew: the scene, the companion, the inspector, the routed face and its router, the chat and the agent's tool surface, and every default view. The embed imported every face outright, and a bundler splits a page by which files its first chunk can reach: the frame took its provider from `@graview/react`, its theme from `@graview/primitives`, and the provider took the reader's rung from `@graview/tools`, and each of those reaches the rest of its package. Now the frame — the region, the theme, the strip, the provider — is what a page loads first, and the scene, the pages and the picture are each a chunk fetched as they are drawn, with the framework's own views beside them. The frame reaches only the narrow entries `@graview/react/provider` (the provider, hooks and view registry without the scene), `@graview/primitives/frame` (the theme, the strip's Profile and Standing, and the framework's views behind doors), `@graview/tools/frame` (the reader's rung, pins and editable fields without the agent) and `@graview/layout/view` (the view state without the city); the routed face reaches `@graview/primitives/pages` and fetches the companion when "Ask" is opened, and a district fetches its arrange row when it is opened full. `scripts/verify-hosted-page.mjs` (`pnpm hosted`, first in `pnpm verify`) builds Cloud's page the way Cloud does and holds it to 600 KB up front and 150 KB of zod; it also says what each face fetches as it draws, 770 KB in all before the scene draws and 729 KB before the pages do.
  
  CI's bundle budgets follow: the pages face alone is held to 530 KB (from 950 KB) and the embed without the studio to 780 KB first loaded (from 1.2 MB); every face, loaded whole, is 11 KB smaller minified and 2.5 KB larger gzipped, its chunks each gzipped alone, so its gzipped budget is raised from 373 KB to 380 KB.
  
  Compatibility: the embed — a change of shape. `mount` returns with the frame on the page and the face on its way: its box stands empty (`aria-busy`) until the face's chunk arrives, and `handle.drawn()` resolves once the face asked for is drawn, after `mount` and after `setFace`. `preload(...faces)`, a new export of `@graview/embed`, fetches faces before they are drawn, and an embed mounted once its face is here draws it in the first commit, as before; with no face named, every face. `onReady` is told when the first face is drawn, not at the frame's first commit, and the new `onDrawn` option each time a face is. The framework's own views in an embed's registry are doors that draw them once fetched (`frameworkViewDoors`, `registerFrameworkViews`, `fetchFrameworkViews`, new exports of `@graview/primitives`); a host's `views` function is handed them as before. `@graview/react/provider`, `@graview/primitives/frame`, `@graview/primitives/pages`, `@graview/tools/frame` and `@graview/layout/view` are new subpath exports — each also exported from its package's main entry — and a product that aliases the framework's packages (a linked project's vite config, which `graview create` writes) aliases them ahead of the bare names. `@graview/embed/pages` is unchanged and still draws in the first commit. Ops, stored formats, the wire, check codes and derived tool schemas are unchanged.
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
  - @graview/core@0.1.5
  - @graview/tools@0.1.5
  - @graview/layout@0.1.5
  - @graview/render@0.1.5

## 0.1.4

### Patch Changes

- 0183340: A tool's schema does not depend on zod's minor version. An agent tool's input schema is a stability surface, and zod writes its own regex for a string format — `z.email()`, `z.uuid()`, `z.iso.datetime()`, `z.iso.date()` — beside the format's name. That regex differs between zod 4.4.3, which this repository locked, and 4.6.5, which a consumer resolves from the published ranges, so Cloud's tool-schema snapshot saw sixteen "inputSchema changed" entries that were only zod's regex. `toJsonSchema`, and with it `mutationToolSchema`, `nodeJsonSchema`, `schemaJson` and the conformance kit's tools, now says a format string by its JSON-schema `format` alone (`email`, `uri`, `uuid`, `date-time`, `date` …) and drops zod's `pattern`; a pattern the author wrote with `.regex(…)` is kept, beside the format where there is one. Moving the workspace to zod 4.6.5 found a second dependence on zod's internals: zod 4.6 no longer fills a schema's `_zod.bag` as it builds it, so `describeArg` lost a number's bounds and a date's pattern, and a date argument was asked for as free text. It now reads the checks on the definition, which both versions keep. Every package's zod range is now `^4.6.5`, so the tests run on what a consumer gets.
  
  Compatibility: tool input schemas — a format-based string no longer carries zod's regex `pattern`, only its `format` (an `email` property is `{ "type": "string", "format": "email" }`); a `z.url()` property is unchanged, and an author-written pattern is kept. A snapshot of a tool surface taken with either zod version changes once, for those properties only, and then holds across zod minors. The conformance kit's recorded fixtures are unchanged: none declares a format string, and the lock holds. `describeArg` and `argShape` answer as they did on zod 4.4 for every schema, now on 4.6 too. Every package's `zod` dependency moves from `^4.4.3` to `^4.6.5` (products never install zod; `@graview/core` re-exports it). The embed's bundle budgets rise with zod 4.6, which gives every schema type its own JSON-schema processor: the pages face alone from 815,000 / 220,000 to 950,000 / 252,000 bytes and every face from 1,150,000 / 330,000 to 1,290,000 / 362,000 (minified / gzipped), about 130 kB / 30 kB of zod's that a host on zod 4.6 was already paying. The document format, ops, stored formats, the wire and check codes are unchanged.
- Updated dependencies [df9932a]
- Updated dependencies [9de42fe]
- Updated dependencies [a9c0f2d]
- Updated dependencies [75c1a26]
- Updated dependencies [e0f75bb]
- Updated dependencies [833e390]
- Updated dependencies [c5b36f7]
- Updated dependencies [53857e9]
- Updated dependencies [fdf82ed]
- Updated dependencies [f923330]
- Updated dependencies [936814b]
- Updated dependencies [98f0438]
- Updated dependencies [ba312af]
- Updated dependencies [d5a386e]
- Updated dependencies [a57ea5d]
- Updated dependencies [d5af759]
- Updated dependencies [d774558]
- Updated dependencies [0183340]
- Updated dependencies [cc889f4]
- Updated dependencies [5fd6380]
- Updated dependencies [dee1fb2]
- Updated dependencies [67fbb6f]
- Updated dependencies [180452e]
- Updated dependencies [1f260a7]
- Updated dependencies [062fe46]
- Updated dependencies [0497bbf]
  - @graview/core@0.1.4
  - @graview/tools@0.1.4
  - @graview/layout@0.1.4
  - @graview/render@0.1.4

## 0.1.3

### Patch Changes

- 50beae9: Presence a host can add to. Who is here held only sockets and pollers, so an agent acting for Ada over MCP or an RPC never appeared in the room while it worked, and a presence said only where somebody stood and what to call them. A `Presence` now carries its `kind`, and for an agent `onBehalfOf` (the person's id) and `onBehalfOfName`; `presenceName(presence)` says it as "Claude, for Ada", and the Shell's figures are named that way. `presenceFrom(told, seat, now?, participant?)` builds all of it from the seat: a claimed `kind`, `onBehalfOf` or `until` is dropped, the seat's name stands over a claimed one, and a socket's `here` is held under the key the server gave it, whatever key it claims. That key is built at `hello` and said back as `welcome.participant`, `POST /graview/here` answers with the poller's own, and `openRemote(...).participant()` hands it on, so a client leaves itself out of who is here. Somebody without a socket is announced: `handler.announce(presence, ttlMs?)` tells every socket and poll at once, and `visitorPresence(author, { session?, stop?, over? })` builds the presence from a seat the host trusts. The handler announces an agent itself for every op an agent seat lands in its store — through `POST /graview/ops`, an MCP handler over the same store, or the host's own loop — standing over what it wrote, for `VISITOR_PRESENCE_TTL_MS` (30 s); `announceAgents: false` turns that off and a number sets the time. An announced presence carries `until`, and stands until then without a heartbeat, in the server's map and in every client's fold (`presenceStands`). A hibernating host keeps who is here itself with `announcePresence(who, presence, ttlMs?, now?)`, which stamps the visitor, replaces the same participant and drops whoever has passed; `tell` and every route never tell of a visitor past its `until`. Each seat is told as it may see: an agent acting for a person the seat may not see is shown, without `onBehalfOf` or the name. `POST /graview/leave` now forgets only the asking seat's own key (FR-47).
  
  Compatibility: wire surface additive — `welcome.participant`, `participant` in the answer to `POST /graview/here`, and `kind`, `onBehalfOf`, `onBehalfOfName` and `until` on a presence; a client that ignores them is served as before. A socket's presence key is now minted by the server at hello, so the session after `kind:id:` is no longer the one the client put in its own key; a client that matched its own key against who is here reads `welcome.participant` instead. `POST /graview/leave` naming another seat's key now does nothing. New exports: `presenceName`, `presenceStands` and `VISITOR_PRESENCE_TTL_MS` from `@graview/core`; `announcePresence` and `visitorPresence` from `@graview/ship` and `@graview/ship/runtime`; `StoreHandler` and `ServedStore` gain `announce`, `RemoteStore` gains `participant()`, and the handler options gain `announceAgents` (additive). Stored formats and op shapes are unchanged, and `@graview/ship/runtime` still reaches no `node:` builtin.
- f4a1f72: The seat is a labelled region, not a landmark inside one. The companion was an `<aside>`, a complementary landmark, drawn inside the Shell's main and inside an embed's own region, and the inspector, the line key and the quick relations were asides inside it, so axe's `landmark-complementary-is-top-level` failed on every hosted app at every size and scheme. The companion is now a `<section>` named "The seat — about …", with its h2 and every test id and `data-graview-*` attribute as before; the inspector, the key and the quick relations are named groups while they sit in the seat, and labelled regions where they stand alone. The profile and the activity panes, which open from the bar or inside an embed, are labelled regions too. A click on any of them still leaves the selection alone, and an embed still names each region inside it after itself (FR-40).
  
  Compatibility: the wire — additive: `capabilities().shipped` gains "FR-40", and nothing else on it moves. Ops, stored formats, the declaration and the tool surface are unchanged.
- Updated dependencies [c3683bb]
- Updated dependencies [1ba2ab7]
- Updated dependencies [5ea9572]
- Updated dependencies [a65423f]
- Updated dependencies [8e76788]
- Updated dependencies [c2ed1f8]
- Updated dependencies [5ea9572]
- Updated dependencies [50beae9]
- Updated dependencies [625ac82]
- Updated dependencies [f4a1f72]
- Updated dependencies [ca3c327]
  - @graview/core@0.1.3
  - @graview/layout@0.1.3
  - @graview/render@0.1.3
  - @graview/tools@0.1.3

## 0.1.2

### Patch Changes

- 55f8b27: An embed holds inside a chat's widget. `mount` takes `height: "auto"` and `onIntrinsicHeight`, and tells the host the height it asks for as it changes: the strip and the whole page on the pages face, the strip and the picture's box on the others. It takes `hostContext: { theme }` over the page's own scheme, and `scheme: "auto"` now follows the host page's `data-theme` and the system's preference as they change rather than reading them once. `pagesBelow` gives the scene and the Graview way to the pages face below a width. `remote` takes a store from `openRemote` and its presence. `memory` keeps the reader's settings and the tab's session where the host says, and a frame whose `localStorage` and `sessionStorage` throw still mounts. The routed face no longer asks for a window's height when embedded, which grew a frame sized from its content without end.
  
  Presence speaks one dialect and forgets the gone. `participantKey` and `parseParticipant` name the `kind:id:session` format the op log, the figures and the wire share. What a presence channel reports is dropped once its last word is older than `REMOTE_PRESENCE_TTL_MS`, whether or not the channel says the person left. A people directory (`people` on `mount`, `GraviewProvider` and the pages' context, `Person` in core) names authors in the rail, the pages, the profile and presence without offering anybody a seat, so a hosted reader sees no seat switcher and no "Sit as somebody else"; `nameOfAuthor` reads it after the seats. The handle gains `setPeople`, `setSeats` and `setHostContext` (FR-13).
  
  Compatibility: additive for the wire — `participantKey` writes the key the served store already wrote, and `openRemote` keeps the TTL it had, now named `REMOTE_PRESENCE_TTL_MS`. `EmbedOptions` gains optional `people`, `hostContext`, `remote`, `memory`, `presenceTtlMs`, `onIntrinsicHeight` and `pagesBelow`, and `EmbedHandle` gains `setPeople`, `setSeats` and `setHostContext`, which a host implementing the handle itself must now provide. Changed in meaning: an embed with `scheme: "auto"` follows the host's scheme after mount, and a figure's own name in presence is the one `nameOfAuthor` gives (a seat's label, a directory's name, `Principal.name`) where it was the principal's id. Ops, stored formats, the declaration and derived tools are unchanged.
- a634594: An embed reports what went wrong and how long it took, without what was on screen. `mount` and `@graview/embed/pages` take `onError(error, { module, face })` and `onReady({ ms, face })`. Each face, the strip and the studio's place on it draw behind a boundary: what throws says it could not draw and offers to try again, and the rest of the embed keeps working, so a page that throws leaves the strip and the scene a press away. The host is told the error's class (`EmbedError`) and the framework module that caught it, never the message, which may quote a record. A view's own boundary in the scene reports the same way: `ViewBoundary` tells the `ErrorReportContext` above it, which `@graview/react` exports. `onReady` is told once, after the first render, how many milliseconds it took (FR-24).
  
  Compatibility: additive — `onError`, `onReady`, `EmbedError`, `EmbedErrorWhere`, `EmbedReady`, `ErrorReport` and `ErrorReportContext` are new, and a view that throws with no report above it is said on the console as before. Ops, stored formats, the wire, the declaration and derived tools are unchanged.
- 2493564: The store a host drives. An op made without a `now` option is stamped with the current time, not the epoch. `applyAll` and `undo` given an `intent` keep each op's own sentence, from its act's `describe()` or "Undo: …", and record the intent beside it as `batchIntent`, which is what the batch reads as; an act with no `describe` takes the caller's words as its sentence, as before. `store.previewAll(calls)` previews several calls as one gesture, each compiled on the graph the one before it left, without writing anything. `store.append(ops)` lands ops a host built itself (example content, a seeded beginning, a repair) as ordinary, undoable history, filling in the seq, id, batch, time, inverse and writes it was not given, all or nothing. A blocked undo throws `UndoBlockedError`, a `GraphError` carrying the `UndoCheck` it was refused on and the ops in the way as `blockedBy`. Reopening on a snapshot never folds the log, so a log naming a kind the new declaration dropped opens as history (FR-18).
  
  Compatibility: additive for the stable contract — `Operation.batchIntent` is a new optional field, and an op without it reads as before. `Store.previewAll`, `Store.append`, `AppendOp`, `UndoBlockedError` and `UndoRefused` are new. Changed in meaning for callers of `Store`: the default clock is the current time, and `ApplyOptions.intent` no longer replaces an op's `describe()` sentence (read `batchIntent`, or `Batch.intent`, for the gesture's words). Stored formats, the wire and derived tools are unchanged.
- 570f9e2: A view registered once is drawn on every face, over the defaults rather than instead of them.
  
  - **The embed hands its views to the routed face.** `mount({ views })` used to build the pages face without the registry. A registered view was drawn in the workbench and never on a phone. The pages face now gets the same registry, with the app's settings and presence, so the gallery's card is the registered one × summary. The record page draws the kind's own one × full view under its heading (FR-35).
  - **Registering one view keeps the rest.** `views(schema, registry)` is handed a registry that already holds the framework's own view for every cell and the declaration's view specs. A function that builds a registry of its own is laid over those same defaults (`layerViews`), so one card no longer costs every other view. `<DefaultView {...props} />` draws the framework's own view for a cell inside a view of your own. On the record page, which is the default record, it draws nothing (`DefaultViewElsewhere`). `ViewRegistry.registrations()` lists every registration in the order it was made (FR-36).
  - **A member drawn as a row is a cell a view can claim.** When a kind has a one × glyph view of its own, as a component or a spec's `row`, two places draw it. A focused group draws each member as that line, each a target for its record. The list page draws each record as that line, with the whole line as the link (FR-37).
  
  The framework's own one-cell views are now marked as defaults (`isDefaultView`), the way its group views were, so a surface can tell them from an app's.
  
  Compatibility: the declaration — additive: `ViewRegistry.registrations()` and `ViewRegistration.across` are new, and a registry that implements the interface by hand needs the method. `EmbedOptions.views` is now called with a second argument, the registry to register onto. A function that ignores it still works, and is laid over the defaults instead of replacing them. Ops, formats, the wire and tools are unchanged.
- Updated dependencies [3afdd09]
- Updated dependencies [b910210]
- Updated dependencies [7f354e0]
- Updated dependencies [74c9388]
- Updated dependencies [a7fc818]
- Updated dependencies [6a46f36]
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
- Updated dependencies [b71e7c5]
- Updated dependencies [2493564]
- Updated dependencies [c5c1c91]
- Updated dependencies [346fbe3]
- Updated dependencies [b334c25]
- Updated dependencies [9680187]
- Updated dependencies [570f9e2]
- Updated dependencies [6460336]
  - @graview/core@0.1.2
  - @graview/render@0.1.2
  - @graview/tools@0.1.2
  - @graview/layout@0.1.2

## 0.1.1

### Patch Changes

- bf36bbe: The tag on a focused card says the kind's noun — "car", "test drive" — not its id ("vehicle", "test-drive").
- 097d684: A count of one says the kind's noun: "1 car", "1 test drive", where a place card, Find, a district's name, a band of a district and a coverage's gaps said "1 vehicle" and "1 test-drive". One function says it now (`counted`).
- d76a957: A policy says who may see what, as well as who may do it. `Policy.sees` keeps a kind to the roles a sight names — with `own`, to the principal's own record and what an edge joins to it — and a kind no sight names stays everybody's. `store.seenBy(principal)` is the store as that principal may see it: its graph, log, history and problems hold only what they may see, and every act still goes to the store itself; with no `sees` it is the store, unchanged. The scene's provider and the routed face hand every surface that view, a kind a seat sees none of and may not begin is kept from it like an administered module, and the way in leaves it out. `graview check` refuses a sight naming an undeclared kind (`sight-unknown-kind`). A watching harness is told what the seat may not see (`tellTheWatchWhatIsUnseen`, `useTheWatchKnowsWhatIsUnseen`).
- b535cb2: An author nothing names is said by what it is — "the upgrade" for a migration, "the system", "an agent" — never by a namespaced id: the activity rail headed an upgrade "ship:migration". A watching harness is told every author id in the log that names no record.
- 6966a4e: A watching harness is told what each surface's seat may not see separately, and holds a page only to what none of them may see: two embeds on one page can sit two different seats down.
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
  - @graview/layout@0.1.1
  - @graview/render@0.1.1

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

- fb781c2: A calendar lens: month, week, day and agenda over real dates. `createCalendarLens` binds a kind's own fields to roles — a start date or date-time, an optional end, an all-day flag, a label, a done flag — the way every other starter does, and `graview check` reads the binding like the others'. Multi-day spans are drawn on every day they cover and say which piece they are; a busy month cell says "+N more" and opens that day; all-day entries sort before timed ones; done reads as done. All date arithmetic is on `YYYY-MM-DD` strings in UTC, so an entry does not land on the 13th for half the world, and `addMonths("2026-01-31", 1)` is February.
  
  Two framework capabilities the calendar forced. `ViewState.within` is where a view says where it is INSIDE itself — `in.at=2026-10-01&in.range=month` — carried in the fragment, never read by the framework, and counted as travelling rather than as an adjustment, so Back returns to the month you left. And a kind may now have SEVERAL pictures: `places()` lists every titled group view, each with an `as` slug the stop names (`in.view=the-month`), and `resolve(kind, cell, as)` picks one. Before this, registering a second titled view simply replaced the first and made it unreachable.
  
  Dragging an entry to another day is an act: `actThatMoves` asks the declaration (through the framework's own `fieldWriters`, the function the checker uses) which act writes the bound date, the store judges it, and one undo puts it back — a seat that may not is told so in the policy's own words rather than watching the entry snap back. A date-time keeps its time.
  
  Also: a control inside a view no longer selects the card it is drawn on — pressing the calendar's "next" used to select every task in the district behind it.
  
  Things shows a month over tasks by due date beside the week and the lists, all three now the framework's own named places rather than a switcher of its own. Seedbed gains a season over plantings, which means a planting now records the day it was harvested and is a span rather than a dot.
- e8d10b1: A card does not swallow a field's key. Making the view host answer Enter and Space meant it called `preventDefault()` before asking whose key it was — and the in-place title editor is a one-field form inside a card, which the browser submits on Enter by default. Renaming a record stopped committing: the field stayed open and nothing was written. A key from inside a real control is left alone now; the card's own marks are unaffected.
- dfba092: A card is named what it says it is. Every view host is a `role="group"`, and a record's `aria-label` was its node id — so a scene showing "Buy milk" read "item:buy-milk" to anybody not looking at it. The name now comes from the declaration's own `label(node)`, the same string the heading, the chip and the crumb use; an id with no node behind it keeps the address.
- dd65d38: A card's acts are one key away. On a phone the seat is a folded sheet, and from the keyboard its toggle was a walk of a dozen Tabs past every other card — making a location in the rota took 22 presses where a pointer took 8. A card with the keyboard on it now answers A the way it answers a right-click: what it draws is chosen, the seat opens on its acts and the keyboard lands on the first; put away from the keyboard, the keyboard goes back to the card. The card names the key (`aria-keyshortcuts`) and the seat's header says it on screen while the keyboard stands on a card. The scene learns the key from the seat (`actsDoor` on the context), so a scene with no seat claims none.
- f4dbcc8: A district chosen from the "+N more" menu takes the keyboard. Choosing closed the menu and often took its card away, and the keyboard fell to `<body>` until the fallback found it — later on a slow phone than a person waits before pressing Tab. The menu's button holds it while the district is drawn, and the district has it once it is.
- 5d634ca: Clicking a name in an opened district changes the picture, and a relation drawing seven lines draws them quietly.
  
  **A chosen member is not its whole district.** At altitude a selection is resolved to the card that stands for it — right for asking which CARDS a line touches, wrong for asking which LINE. With the volunteers opened, all seven `covered-by` strands end at the volunteers card, so choosing Ada lit Bo's shifts, and Cass's, and Dev's: the scene said exactly the same thing before and after the click, which is the one thing clicking a name is for. A strand knows the real edges it stands for; when the selection names something those edges mention, that finer answer wins, and when it names none of them — a district chosen as a district — the card rule stands. The rule is `altitudeOpacity`, pulled out of the render so it can be read and tested.
  
  **A relation drawing many lines at once draws each of them quieter.** A bundle is unpicked so each line can start at the thing it is about: the week draws every shift as its own span, and a line leaving the span says *which* shifts are covered, which is worth having. But seven of them arriving at one closed district, each at the weight of a single fact, is a starburst across the whole picture. They now fade with the crowd — never below a third — and choosing one still brings it fully forward.
  
  **A district offers only what it can do.** The layout refuses to open the district of the kind in focus: its members are already the picture above, at size, and drawing the same ten names twice is what the ring exists to avoid. The card offered it anyway — pressing "open" on Shifts while looking at the week wrote `expand=kind:shift` into the stop, the next frame threw it away, the card still read "open ▾", and nothing moved. It says "shown above" now. The same held for the district the layout opens in place, which offered a "close" that could not close.
- 2aae30f: A crowded band is laid out by relation. Past what fits as chips, a band row is as tall as a group card's two lines, the gutter between rows holds a caption, and each relation starts its own row unless all of it fits the rest of the current one — so a caption never sits on the cards of the row above, and a group card is never cut to its name. `packRuns` and `bandCaps` (exported) plan the rows in arithmetic, and each relation is drawn within what the rows give it. A band card says its name and which way it opens on one line, and its count and first members on the next, "1 song" rather than "1 songs"; a record standing in a crowded band is drawn as a chip (`compact` on the layout node) rather than a summary cut to a sliver; a chip is never wider than what holds it. A grouping in which one group holds three quarters of the members is not offered. The month cells of a calendar are as tall as what is in them, so a month with three releases no longer spills over the month below, and a coverage matrix draws at most 40 rows by 24 columns.
- 73690fb: A district is a village. From altitude its members stand as small iso buildings on the plot, back to front on the plot's own sub-lattice, each with a height of its own, the square in the middle kept for the nameplate and the kind's landmark; past the plot's cap the rest are a number on the kerb. A flagged member's roof is the warning colour and a selected member's building is lit. The anonymous iso block that stood for every kind without a drawing is retired: the population is the size of the cluster now.
- 862fd42: A district stays a district whatever picture the address names — and the studio stops minting ids in the layout's namespace.
  
  Three things, all found by opening Rota's installation and its studio and looking at what was actually drawn.
  
  **A place is a picture OF a group, not of every group.** The scene handed `in.view=<slug>` to every group it drew, so pressing "Who may do what" and then looking at something else left the slug in the stop, where the PEOPLE district — which is not what you are looking at — drew the policy lens instead of itself: no name, no count, no figure, no way in, just the words "Who may do what · 3 roles" floating where a district used to be. The same thing turned the Shifts card into "The week · 10". The slug now reaches only the group the address focuses, which is what the code's own comment always said it did.
  
  **A lens's glyph is a mark, not a caption.** `ReachView` returned a bare `<span>` at glyph fidelity where every other lens returns a `Chip`.
  
  **`kind:` belongs to the layout.** It is where a district card's id comes from, and the studio minted `kind:rule` for an app's own kind called "rule" — the same string as the RULES district's card. Every app in this repository declares a kind called "rule", so in every one of their studios the edge from a rule to the kind it judges resolved to the district it started from and was drawn as a loop: a dotted circle labelled OVER, saying a rule judges a rule. The studio's kind nodes are `declared:<name>` now, and a test holds the namespace.
  
  Also: the studio's agent can name a new role or kind. "add a new Role for Participant" was not recognised by the graph-native floor — it only matched an act whose title appeared verbatim — so the turn fell through to whatever model was configured, which proposed `add-role` with no label and got a validation refusal. The floor now takes a name from quotes, from "called"/"named"/"for", or from in front of the word itself, asks for one when there is none rather than proposing an act that cannot apply, and says so when the name is already taken.
- f11e51b: A district moved by hand is smooth. The district under the hand is placed in the scene, at most once a frame, and written into the view once, when it is let go — so nothing that reads the view (every lens in the city) redraws on every pointer move. A picture compares by what it holds, not by identity, so a re-layout that rebuilds a node's nested data with the same contents redraws nothing. The ground is drawn at the origin and moved by one translate, each plot a memoised tile whose village is kept while its plot and members are the same. The lines are measured once per frame, after commit; the size observers are re-attached only when the views change; and one measuring pass asks the DOM for each panel's clip and each member's boxes once. On rota at altitude under the harness's 4x throttle, a card drag went from 8 s of blocked main thread to none.
- 78e568e: A docked robot with no place of its own is not drawn in the stack: parked on whichever district was first on the shelf, it moved every time the shelf did and read as a robot tagging along unasked. It appears when it has something to do, stands where it works, rests out of the picture, and keeps its pad from altitude. And the camera at altitude moves only as far as a focused screen needs to clear the edge, rather than centring on it and dragging the rest of the city off the far side.
- e0d5026: A kit for the picture. Everything the scene draws that is not a view — the lines, their captions, the ground's grid and lattice, the kind tags, how far the unlit recedes, the mark a broken rule leaves — is declared on `brand.kit`, any part of it, the rest as shipped. A connector's route is a named strategy (`curve`, `straight`, `orthogonal`) and its stroke a named pattern; each is one case in one file, so the next is one more case and nothing in the scene moves. Colour and visibility are per edge kind under `connectors.byEdge` or for all under `connectors.all`; a kind kept quiet is not drawn and stays selectable from the inspector. `themeCss` emits the kit as `--graview-kit-*` custom properties that the ground and the tags read. `graview check` holds an explicit line colour to 3:1 against both grounds in both schemes (`kit-contrast-below-aa`, `kit-colour-unreadable`). An embed's handle gains `setBrand`, so a page can re-dress a running Graview.
- fc024d0: A lens chooses its shape by the room it has, and a narrow embed keeps its room for the picture.
  
  The coverage matrix's 316px label column put every column past the edge of a phone-width card, behind a sideways scroll nothing announced — names and no cells. The names now take a share of the width, and where the columns still would not fit at a fingertip each the matrix stacks: each row is its name and then its cells as labelled marks that wrap. Seven day columns in a 300px box were 40px cells with three letters in them; below about 44px a column a run of days is drawn as the agenda, and coarser cells wrap into as many columns as the width holds. The calendar's six range chips become one select when the card is narrow.
  
  The scene kept a fifth of a 360px embed clear for rails it does not draw there, and the layout took six gaps more off a focused card: a lens got 145 pixels. Below a phone's width the rails are gone and the focus margin is capped at a tenth of the span. The embed's strip, whose place and seat pills wrapped to five rows, shows the places and the seats as one select each when it is narrow.
  
  And the example's season and rotation calendars, declared on the chapters and never handed to the views, are drawn on the pages that explain them.
- 41abe03: A lens is a drive-in: the picture stands at its kind's plot, and descending is walking up to the screen. From altitude the focused group's named picture no longer floats in the middle bound to no kind — it is a SCREEN standing on that kind's plot, anchored to the plot's far edge and centred on it, sized by the plot's side with a floor for legibility, drawn with the same natural size and shrink as before (the interface scaled, never re-laid-out small), and shrunk only as a last resort until it stands on no other district's nameplate. A picture over two kinds (`ViewMeta.across`, carried on the `Place`) stands on the road between their plots. `LayoutNode.screenOf` names the kind and survives the tween; `LayoutOptions.screens` is the registry's named places by kind. With the screen on its own plot the city no longer slides aside for a picture in the middle.
  
  Every kind with a named place has a drive-in on its district card from altitude: a dark screen and a marquee of real, keyboard-reachable buttons labelled "<plural>: <title>". Pressing a showing focuses the kind with it and descends in one gesture — the lens is already drawn at the plot, so the descent tweens from the screen to plane 0 and reads as walking up to it. On the focused drive-in, pressing another showing switches the picture without descending (`in.view` changes, the stop stays at altitude and round-trips through the address); pressing the showing that is showing walks up to it. "Focus" from altitude descends into the focused drive-in, else the selected kind's, else the first kind that has one. Focusing a drive-in off the edge of a large city re-centres the pan on its plot. `useWhereIs("screen:<kind>")` answers with the audience strip in front of the screen, where figures will stand. The road's hit corridor now keeps off card faces by its own half-width, so a press on a district's corner is the district's. The navigation harness drives all of it, including a mid-tween capture that asserts the lens moved from the plot rather than from the centre.
- e165c5b: A titled group view is a place. `register(kind, cell, view, { title })` names it; `views.places()` lists the names; the shell's bar and the embed strip show them as pills, pressed while you are there, so a lens is somewhere to go by name rather than a picture that vanished when you clicked into a member. And the list page withholds a creating act the seat may not take — struck through, with the policy's own reason — instead of offering a form that refuses on submit.
- e119b49: A tie points at where a thing is, not at where it was. The lines from a selection to its relations, and the captions over a raised row, were measured from the DOM during render — the render that draws a frame runs before that frame's DOM exists, so every one was measured against the frame before, and after the last frame of a navigation nothing rendered again: dashes started in the air at the edge of a card that had moved. Both are measured in a layout effect now, after the boxes are where the frame put them and before paint, and the ties measure again whenever a scroll or a resize moves something. Every anchor is cut down to what a person can see of it — a chip scrolled off the end of its roster, a row under a panel's fold, anchors nothing.
  
  And a mark is not the thing. The fundamental mistake under every stray line was treating everything that wears an id as a place the thing is: a coverage cell wears its column's id so a press means the column, but it stands at the crossing of a row and a column — it is the edge — and a selected revenue stream fanned five dashed lines up into the cells of somebody else's ownership matrix. A lens says which of its drawings are marks (`data-graview-mark`), a tie never lands on one, and a thing drawn only as marks falls through to the district that holds it.
- 923bbfa: A profile on the bar. `<Profile>` is the one place that answers "who am I signed in as" and holds what belongs to the reader rather than to the installation: their own record (where an installation is declared), the seat switcher, the settings, and the scheme. Settings are declared — `app.settings`, drawn by the pane, honoured by the provider, and checked: `graview check` refuses a setting nothing can apply, one with nothing to choose between, one that opens on an answer it does not offer, two that share a name, and a root font size that is not a length. `readerSettings()` is the two every app should offer (text size and motion); `applySettings` carries them at the edge so an app's two faces agree.
  
  Two bugs surfaced underneath. The theme set `font: 0.875rem` on `html, body` — so the ROOT's own size became 0.875 of the browser's, every `rem` in the framework resolved against 14px instead of 16, and the one place a text-size setting can live was already occupied. The body is sized now; the root is left exactly as the reader has it, and "As your browser has it" stamps nothing rather than guessing. And `usePickTargets` stamped `role="button"` on every pick target including landmark elements, which ARIA forbids — three `<header role="button">` on the first screen of the demo, unnoticed because nothing had run axe over the scene. The role is now stamped only where it is legal; a target that cannot take it still gets `tabindex`. Motion is overridable by the reader: the stylesheet's reduced-motion rules are emitted once for the system's preference and once for `data-graview-motion="reduce"`, scoped so an embed honours a host's answer without restyling the host.
- 69aed60: A relation over the neighbourhood is captioned once. Captions were runs of consecutive nodes in a frame sorted by id, so an artist featured on some songs and producing others got "the songs they are featured on" twice, keyed alike — and the duplicate keys left the old stop's captions on top of the next picture after travelling. Captions now group by relation and end whatever the order, sit over the first row the relation occupies, share gutters with their neighbours rather than overlapping them, and stay out from under the rails (`railInset` moves to its own module).
- 708871a: A right-angled line comes down into a card below it rather than along the row the card sits in. The orthogonal route always left and arrived horizontally, so a line from the focus to a chip in a band ended in a horizontal run at the chip's own height, through the gap beside it, and two neighbouring chips read as joined by a dashed line. Where the ends are further apart vertically than across, the route now leaves and arrives vertically and crosses in the gutter halfway between.
- c5e4ac7: A robot you can catch, and a robot worth looking at. A following robot holds still when a hand comes for it, so it can be pressed to let go. The figure is redrawn: a dome head with a visor and eyes, an antenna that lights while it follows, the city's own iso block for a body, an arm that comes up with a pen while it writes. The drive-in from altitude loses its grey stand-in screen; the marquee band is sized from its showings wrapped to the card, and the building under it sizes from the room that is left, so showings no longer stand on a roof.
- 4c4d52a: A drive-in's thumbnail is a picture of its lens, not the lens. It hands the lens its 12 most relevant members (the flagged, then the most connected) with `budget` and `total` — new on `ViewProps` — and is mounted the first time it is on screen with the scene still, one thumbnail a frame; `useSceneStill` and the scene's motion store say when. A lens with a budget draws no arrangement row, the coverage holds its rows and columns to it, and the board, timeline and calendar say "+N more" in the kind's words (`withMore`, exported). The row's "only…" menu offers at most the 40 most connected far ends — a release's menu listed every song. Over Tech N9ne's catalogue the city at altitude went from 21,335 elements to about 1,200, and rising from 21,495 to 2,493 with every thumbnail drawn. The graview-lens skill says what a lens does with a budget.
- d59b6c8: An opened district lists what it has room for, in names you can read. The layout reserved 96 pixels under an opened district and the view listed sixteen members in 250, two columns of ninety-five pixels, under a header whose name column could shrink to nothing: a dealership's Vehicles, opened at the foot of an eight-district city, read "VEHICL291ES" over sixteen chips of "2026 Ma…" running off the scene. The layout now reserves rows (`rosterRows`, `rosterHeight`, `ROSTER_ROW` exported), tells the view how many the city kept room for (`openedRows`, carried through the tween), and the view lists that many in as many columns as the names can be read in (`rosterOf`), with the rest counted. The header wraps its count under the name.
- 2c25067: Casts the compiler did not need are gone: 163 lines of `as never` and 52 `as unknown as` narrowed to a single cast, each removed only where the whole monorepo still type-checks without it. What is left is where the types genuinely cannot say it.
- d36e6fa: A kind with a picture of its own is where "deeper" goes. From altitude, going deeper into a district exploded it into a ring of chips whether or not the app had registered a lens over that kind — trading a designed picture for the fallback it exists to improve on, while the card's own ◆ said the picture was there. A group with its own view now travels into it and leaves its district shut; a group without one opens in place exactly as before.
- 7244498: Going deeper into a group card goes into the group. Double-clicking a shelf card or a district once focused the card's own id, which no layout resolves, so the scene emptied with the card's name in the URL. `withJackIn` in @graview/layout is the one reading of the gesture: a record zooms (and zooms back out), a kind card on the ground zooms into its group as a place, and a district at altitude opens in place and closes again. The scene's double-click and `useJackIn().enter` both go through it.
- 796bf9e: Every picture paints at a real size. A panel's "there is more" fade is painted in the panel's own ground rather than masked: a mask made the scroller an offscreen layer, and one painted before its rows arrived stayed black. A thumbnail waiting to be drawn is as tall as a picture, so one drawn at a twentieth of its size is still seen and drawn, and two pictures' names each keep to their own frame. A kind tucks behind the kind it hangs off only when the row needs the room; with room for every kind, each has a slot of its own. A calendar horizon longer than a decade draws a year to a cell. A card on the relation plane shorter than a summary's 80 pixels draws as a chip rather than a title and a sliver. The coverage matrix is built from an adjacency rather than a scan of every edge per column, a view's group members are looked up once per graph, and a tween's stand-ins once per pair of stops.
- d907771: Find says which is which. A song and an album both called "Gone Digital" were two rows that read "Gone Digital" in the Find strip, the album first and nothing in either row saying which was the song: hits were told apart only within their own kind, on the grounds that the strip heads each kind — but a row is read alone, by the pointer that lands on it and by the screen reader that speaks it. Same-named hits of different kinds now say their noun ("Gone Digital · song", "· album"), in the declaration's own word (`nounOf`: a staff member, never "staff"), and same-named hits of one kind still say the fact that differs. `search` takes `inKind`, the kind the person is in, and its records lead the others of the same strength; the scene passes the district or record it is focused on, so "Gone Digital" typed inside the songs is the song.
- 0bb6827: Flying closer is travel, not a cut. The cards rode the tween and the ground under them did not: the lattice, the plots and the roads were drawn from the live pan and from the destination's own cell, so choosing a picture snapped the whole ground to the new place on one frame while the buildings walked over to join it. Two things were wrong. The city frame did not record the pan its cards were laid out with, so the ground could not ride the same interpolation — it does now, and the tween lerps it. And an interrupted tween froze its origin by spreading the destination, which carried the destination's city into what the next tween starts from: every flight interpolated the ground from where it was going to where it was going. The frozen origin keeps the ground it was actually standing on, and the navigation harness fails if the cell leaps rather than eases.
- 171075a: Nothing hangs below a card in the stack. The district card clips (not hides) what rests under its foot, so the invisible iso block waiting to rise no longer makes the stage scroll; from altitude the card opens again. A robot whose foot is on the ground is drawn far enough in for its whole body, name included. The survey counts a cut only when something a reader could see is behind the edge, and names it.
- 3e3bfff: One door for what is yours: the scheme, the installation and the studio move behind the profile — and Back knows about both of them.
  
  The bar carried "Show the installation" and "Studio" beside the places, so every reader met two controls only a keeper can use in the same row as the app's own pictures. It also carried a scheme toggle while the profile pane carried a pair of scheme buttons — two controls for one setting. All three live in the profile now, under a heading that hides itself when it holds nothing, and the profile button wears a gear so the settings can be found rather than discovered.
  
  **Both doors are stops.** Showing a module said in its own comment that it was one — "so Back knows the way out" — and it was not: `shown` was missing from the comparison that decides whether a change pushes a history entry, so the address gained `show=installation` and the entry was REPLACED. The arrows stayed grey and one Back from the installation left the app. Opening the studio was component state, so the one door in this interface the back button knew nothing about was the door into the app's own declaration. It is `in.studio=open` now: the browser's arrows and the bar's own carry you in and out, a link can open it, and closing puts you back on the stop you came from. `adjustment` is exported and tested, and `verify-navigation.mjs` drives both doors in a real browser.
  
  Three things had to be true for the move to work. The pane is **mounted whether or not it is open** and hidden instead — a control in it may own something that outlives it, and unmounting the pane on the first press inside the studio took the studio's portal with it. `hidden` alone was not enough, because the pane's own inline `display: grid` beats the browser's `[hidden] { display: none }`, and a closed pane that still swallows presses is worse than one that is merely visible. And a press inside a dialog the pane opened is not a press "away" from it.
  
  Two things the move exposed, both fixed: the seat switcher did not wrap, so in a 280-wide pane the third seat was a name cut in half; and "Your record ↗" was a nineteen-pixel control, which no audit had ever measured because until now no audited screen opened this pane.
- 73690fb: Roads run on the ground. From altitude every pair of districts joined by a declared edge has one road on the ground layer, along the gutters between blocks — out of its plot, along the street, in at the other kerb — so no road crosses a third village and the city reads as villages on a street grid. Lines in the air are drawn up there only when they say something a road cannot: the relation the legend is asking about, the chosen edge, a member of the selection, a change that just happened. A focused screen's every member wired across the city is gone.
- 5343a1d: The relation band draws what a person can read. Its budget is the cards a row holds at a readable width times the rows it holds at a chip's height; below it nothing changes. Above it each relation (a run of one edge kind in one direction) stands whole if it is small, groups by what its members' own declaration offers — another edge's far end, a choice, a date by decade, year or month, never the relation's own edge, about five groups where it can — or keeps its most relevant members (the selection, the search's hits, the flagged, the recently written, the most connected) in its own order beside one "+N more" door. Groups are aggregates named in the graph's words with true counts, drawn as a band card with their first names, heard as "Single, 80 albums", and opened in place by the `expanded` stop; the door opens the kind's picture filtered by the relation. `bandOf`, `chooseGrouping`, `shares` and `isBandAggregate` are exported from `@graview/layout`, `LayoutOptions.relevance` carries what stands, and the arrangement's dates group by `year` and `decade` too. Focusing an artist with 1,100 songs draws 36 hosts and 50 line strands instead of 1,259 and 2,214.
- 6dd2cfd: The bar and the plates say less. The altitude control reads "Up" on the ground and "Down to <place>" from altitude, where the place is the one you land in; the open chevron on a district's plate appears when reached for — hover, keyboard focus, or while open — and stays a real button in between; "moved" appears on the bar only after a hand panned or dragged in this tab, not for a pan a link carried; hovering a relation in the key lights its roads.
  
  Also: Escape clears the selection again. The profile pane is kept in the tree while shut, and the shell's Escape rule took any overlay in the tree as one open over the scene, so a press with the strip open did nothing; a hidden pane no longer counts.
- 45c7a2c: The billboard is the point of flying closer. Chosen from altitude, a lens was drawn at half the span and under half the height — a window into the picture rather than the picture — and the caps were the window's, so zooming grew the city under the board and never the board. It may take most of the span now, and its caps grow with the zoom, so zooming in enlarges it the way it enlarges everything else. Its grey grip strip with a "⤢ Full screen" pill floating over it is a title bar now: the picture's name on the left, one "Open ↗" on the right, and the whole bar the handle that moves the board.
- b846b32: Where the camera goes on its own — to a drive-in off the edge of a large city, and down into the village a descent left — is `useCameraFlights` in `scene-camera.ts`, handed the layout and the camera's setter; the scene keeps the camera's state, because the pan and the layout read it. `Scene` is a thousand lines rather than fourteen hundred.
- d3e1201: The camera is not a move. Focusing a drive-in on the far side of a large city still brings the camera to it, but the offset is the scene's own now — added to whatever the person panned and never written to the URL — so "put it back" clears the person's pan and leaves the camera on the screen, and a fresh arrival carries no move to put back.
- 3376126: The card itself answers the keyboard. A view host is a tab stop, and its key handler returned unless the key had landed on one of the view's own pick targets — so Enter and Space on a focused card did nothing. On a blank app that is the whole interface: one district, whose selection opens the actions strip, where the only act lives. Enter on a host now does what a click does, and Enter again on a card already selected alone does what the second click does.
- 7188978: The chapters on the page that explains Graview are the app itself: each of
  the twelve is mounted live by `@graview/embed`, from the same declaration
  and seed its photograph was taken from, with the scene, the Graview and the
  routed pages a click apart, and the site harness judges the page with all
  twelve on it.
  
  Putting twelve Graviews in boxes the size of a paragraph found what a window
  had hidden. The ring's nearest district ran past the bottom of a short
  canvas; rails reserved in pixels took a third of a narrow one; several
  embeds on one page carried identical landmarks, and a face written to own
  the document put a `main` inside the page's; the coverage grid's columns
  crushed to nothing in a narrow box; a link on the routed face was a line of
  text and not a target. So: the ring is only as tall as leaves that card
  whole; the rails are in proportion; an embed names its landmarks after
  itself and a page is a `main` only when it owns the document (`PageMain`,
  `context.embedded`); a coverage column is a fingertip wide at the least;
  and a page link is tall enough to press.
  
  Using the live chapters found four more, all fixed where they live: the
  inspector pane was fixed to the window and so opened at the page's edge
  over the host's navigation — it is positioned within the scene's own box
  now, and the pointer menu is clamped to it; a focused card in a box the
  height of a paragraph was cut across its own facts — a short canvas gives
  the focus more of itself; a line at altitude ran to a district even when
  the district was opened and drawing the very member the line is about — it
  lands on the member; and the dashed marks for a pinned or considered card
  were drawn around the whole natural box and the kind tag rather than the
  drawing. The embed's strip shows two faces, the picture and the pages,
  since altitude is the scene's own control.
  
  From altitude a focused GROUP shown by the framework's own list is its
  district, opened — the scaled list in the middle and the same names in the
  district were one thing drawn twice, and a reader said so. A group with a
  view of its own (a week, a board) keeps its scaled card, and then its
  district stays shut. The framework's own group views carry a mark
  (`markDefaultView`, `isDefaultView`) so a scene can tell. And a line's hit
  stroke now keeps out of the cards an end is drawn inside, so a line to Ravi
  never takes the click meant for June above him.
- 481340c: The city grows with the reader: a district card is sized in the reader's own text, not in pixels.
  
  The last thing that did not scale, fixed rather than named. A district card holds a name and a count, both sized in `rem` so a reader who asks for bigger words gets them — and the card itself was sized in pixels off the stage, so it never heard about the setting. At 200% every name in the city doubled inside a card that stayed exactly 230×97: a headline in a glyph.
  
  The layout takes a `unit` now — what one `rem` is worth in pixels — and sizes its cards, its floors and the room an opened district lists its members in by it. The Scene reads it from the root element rather than from a setting's name, because the scene has no business knowing what an app called its text-size control, and the browser's own default is a size no app declares at all. It watches both: the root's `style` for the app's control, a resize for the browser's.
  
  Cards cannot simply take the number, though — a ring is a fixed amount of ground, and cards at twice the size on the same ellipse are districts standing in each other. So the scale is the MOST the ring will use, and it gives back whatever it must to keep the ring a ring, down to the size cards have always been and never below. A reader gets bigger words everywhere and as much bigger a city as there is room for. `unit: 16` is the browser's default and the no-op: every existing caller lays out exactly as it did, which the tests assert directly.
  
  Measured rather than asserted, end to end: the probe that started this — load the app at the browser's own size and at Largest, diff every box — now reports one box that does not grow, and it is the viewport. `audit-ui` gained a `largest` state for Things and the garden, so every count it already makes (collisions, controls under 24px, text cut mid-word, anything off-screen) is made at 200% too, where none of them had ever been made before. All clean.
- 3e719c8: A kind is a neighbourhood: the city is a map drawn from the declaration, and everything in it has an address. `cityMap(schema, hints)` in `@graview/core` is pure and deterministic: it walks the kinds in the order a blank installation fills them (`beginning(app).order`, or sorted ids), puts the first at the origin and each next kind on the free block beside the placed kind it shares the most declared edges with, spiralling outward — in LATTICE CELLS, never pixels. Same declaration, same map; adding a kind leaves every existing plot where it was; population changes a plot's `side` and never its corner. A kind may declare `plot: { col, row }` and is put exactly there; `graview check` reports two on one block as `plot-overlap`. `roadsOf` names the roads between placed kinds, and `graview describe` reads the city out — each kind's plot and its roads — the first thing outside a browser that can say what is drawn.
  
  At altitude `layout()` places the districts by the map on the 2:1 lattice under ONE uniform scale and translate (`placeCity`), so the city has the same shape at 1280 and at 390 wide; nearer rows are drawn nearer with the depth number every plane style already reads; the collision shrink stays as a safety net, the opened listing gives up its room before the city grows, and the city slides aside for the live view standing in the middle rather than laying a district under it. `LayoutNode.plot` carries the address and survives `interpolate.mix` mid-tween; `Layout.city` says which lattice the picture is on, and the ground draws its diamonds at that cell, anchored where cell (0,0) meets the canvas and panning with it. Roads: a connector between two districts runs along the lattice's diagonals (`latticePoints`). Buildings: an opened district lays its members out as a `side`-wide grid inside its plot, each still a pick target, capped at `side × side` with "+n". The camera is bounded by the map's extent (`cameraLimit`) rather than a canvas fraction, so a city wider than a phone is reached by panning and nothing is dropped off the edge.
  
  `useWhereIs()` answers where a node, a kind card, a group or a Place slug is drawn from the CURRENT frame — riding the tween and the pan, measured from the DOM when there is one — with a member not drawn itself answering as its nearest drawn container, the connectors' own rule. `useScenePointer()` is the pointer over the scene in scene coordinates, and a quiet scene runs no listener: the store counts its subscribers and the scene attaches on the first, detaches on the last.
- f80138a: The city zooms and pans by hand. From altitude the pinch and ctrl+wheel used to step the altitude once, with a cooldown — a zoom that stuck — and the drag clamped the person's own pan while the camera's flight to a village sat on top of it, so the far side of a flown-closer city could not be reached. There is a scene zoom now, changed continuously by pinch and ctrl+wheel about the pointer and by zoom controls in the ground's corner, with the fly-closer step multiplied in; the plain wheel over the ground pans; the drag clamps the whole offset, pan plus camera, to the camera limit, so every district is reachable; direct manipulation is not tweened; the zoom resets on the way down. And a tween restarted mid-flight keeps its clock and its easing velocity, so a storm of restarts — two hosts reporting, a pointer's worth of wheel events — no longer crawls a pixel a frame.
- 59c1fdb: The descent lands in the village. Double-clicking a district from altitude no longer flies it to the stage's centre while the rest reorganises around it: the stack's focus is landed where the village stood, so it grows in place, and the camera then glides to rest so the world slides to meet it. The camera offset is scene state, never in the URL. The ground says when nothing is in motion (`data-graview-settled`), so a harness can wait on that rather than on a timer.
- 71fd426: The card that stands for the districts the row could not hold is one control, and the districts are one press away. It listed every name inside its own box — a district card's height, which holds a count and nothing else — so "+6" over one clipped word read as a broken placeholder, dashed and faded, and nobody could see what else there was. The card is a button now that says how many more; pressing it opens a panel above the row, portalled onto the scene's ground so no plane paints over it, naming every district with what it holds, each a press to that district. The district you are already in, which lands here when the row has room for nothing else, is marked as here rather than offered as somewhere to go. `@graview/react` takes `react-dom` as a peer for the portal.
- 2c20c53: The edge says what is past it. A city wider than the window keeps its shape and is reached by panning, and on a phone the gauntlet's Topics and Staff stood wholly past the left edge with nothing on the screen saying they were there: a pointer had nothing to press. From altitude, every district whose middle is past an edge now has a sign on that edge, in its own name and pointing at it, and pressing the sign pans the ground until the district is in view. `districtsPastTheEdge(layout)` names them, with the side and the pan.
- 4472467: Three things about the elevated view. A hand-placed district drew its dashed pin mark around a card with nothing in it — up here a district is a village on a plot, so the only visible part was an empty rounded rectangle sitting on the ground; the plot's own kerb already goes dashed, which says the same fact where the district actually is. An opened district laid its members out `side` to a row so the chips echoed the buildings on the lattice, which at a district's own width meant sixty pixels a chip and "Enough bodies for the drill" arriving as "Eno…"; the columns are set by what a name needs now, because opening a district is the gesture that asks which one. And a view is redrawn only when what it draws changes: a host re-renders on every frame of a flight, a pan and a zoom, and it was dragging every lens with it — the three live pictures on a board and the billboard itself, sixty times a second, for pictures that had not changed at all.
- 89f4855: The ground is the city's own grid, and a billboard sinks into its village. The lattice was four repeating gradients phased from the middle of the box and seamed at its edge, so its lines never sat where the city's cells were; it is drawn as tiles now, one cell by half a cell with both diagonals, pinned where cell (0,0) meets the canvas, so every plot corner is a lattice vertex at every zoom. The tween carries the city with it: between two cities the cell and origin lerp, so plots, roads and lattice grow and slide with the cards on them; rising, the lattice arrives with the destination; descending, the ground stays while it fades. And switching lenses across kinds no longer leaves the old picture standing at full size under the new one for the length of the tween — a leaving billboard had no stand-in, since a village's members are ground, not nodes — it shrinks into its kind's signpost and board, and the next rises out of its own.
- f240a12: The ground under a district. From altitude every plot is drawn as the iso tile it is — four lattice corners in the kind's hue, a kerb, a cast shadow — so a district stands on land rather than floating on a hatch; the fields between darken toward the near edge and the lattice carries twice the weight; a hand-placed district's kerb is dashed; the robot's pad is a cell of the ground in the ground's own ink; clicking a tile focuses its district.
- 859c128: The hand on the scene is four named hooks in `scene-hand.ts` — the wheel and the pinch (`useWheelAndPinch`), the district under the hand (`useHeldDistrict`), the world moved as a transform while a hand is on it (`useWorldShift`), and the gestures that use them (`useSceneDrag`) — rather than a hundred and fifty lines in the middle of `Scene`. Behaviour is the same, and verify-panning's eight drags hold 55fps as before.
- e0d5026: The installation is in the graph. `declareInstallation({ roles, admin })` gives an app a user kind and an invitation kind, the acts on them — invite, welcome, revoke the invitation, remove, grant, revoke — as ordinary mutations the policy judges, a module drawn only for those who administer it, and a `self: true` grant so a person's derived edit is theirs on their own record and nobody else's. A module may declare `visibility: "admin"`; the store answers `mayAdminister` and `kindsKeptFrom` from the policy; the provider keeps such kinds out of the picture for a seat that may not see them and until the stop says `show=<module>`; the bar and the embed strip offer "Show the installation" to the seat that may; the pages list an administered module's kinds only for that seat. `reachLens` draws what each role reaches from the same `permits` the store refuses with. The checker counts derived acts and self grants when it asks whether a role may do anything.
- b7d3209: The keyboard always lands somewhere. When an act removes, disables or hides the control the keyboard was on — Escape closing a menu, a chip's × dropping the selection, Back taking the page away, "Send" while the answer comes — it lands on the nearest thing that still stands where it was, or on the same control when a re-render drew it again (`useTheKeyboardLandsSomewhere`, installed by `Shell` and `<Embed>`). The studio hands the keyboard back to whatever opened it when it closes, and a routed page that replaces another lands it on the new page's heading. Eight walk findings were this one rule broken on eight surfaces; the browser harnesses' watch found it on about forty more.
- bd1f27b: The rule that the keyboard always lands somewhere asks until it has landed — every tenth of a second for up to two and a half seconds — rather than at a few fixed moments, which on a starved machine all came before the change they were waiting for.
- 6dd2cfd: The ladder is a setting. Which rung answers the chat — this graph, a model on this device, Jev which decides, or a model with your own key — is one row in the profile pane beside text size and scheme, with a key field only when the rung needs one and one sentence on screen; the provider owns the choice (`intelligence`, `chooseIntelligence`) so the profile sets it and the chat reads it. The chat's gear and its pane of prose over the map are gone.
- 6a043bf: The lenses are pictures, and choosing one flies closer. From altitude a district's board shows each of its lenses as a small live version of the lens under its name, not a label. Pressing one stays aloft: the kind is focused with that showing, the billboard on its plot shows it, the city's cell grows by half so the camera is brought in toward that village, and the camera centres on the drive-in with the picture's top kept inside. The billboard carries the one way down, a full-screen control that leaves the graview with that picture. The billboard's foot stays on the kerb wherever that is; the camera brings it in rather than the layout sliding it down over its own village. The billboard is cut to its picture: a lens lays itself out in a box as tall as the window, and the billboard used to show the whole box, its picture floating a village's height above the kerb — the scene now measures how much the lens actually drew (what is in flow, plus what its scroll regions need beyond what they have) and the layout sizes the billboard to that, floored so a title alone is not a picture. The small lenses on the board are inert: nothing drawn inside one takes focus or a press. The billboard's frame, posts and ground sit on the picture's box, so an empty lens is a header over an empty screen rather than a strip floating over the village.
- b7fa5e3: The menu leads with the thing you clicked. `deriveAffordances` takes a `focus` — the node the gesture landed on — and ranks by it: that node's own repairs first, in the order the rule listed them, then its own acts (settled before asking), then everything the rest of the selection offers. Until now a rule that implicated five late tasks in ONE violation offered its ten repairs in whatever order it walked its subjects, so right-clicking the fourth task met the first task's repair at the top and the obvious press fixed somebody else's problem. Which node an act is FOR is read off the mutation's own `nodeRef` arguments rather than the violation's cast list, so "a new date for Book the hall" is Book the hall's repair wherever it came from. Every surface reads one rank, now stamped on each affordance as `rank`: the pointer menu (which names what it was opened on), the actions strip (whose focus is the last thing selected), and the routed record, where a rule's repairs are ordered by `rankedRepairs` instead of as declared. The destructive tail is unmoved, and a derivation with no focus ranks exactly as it did before there was one.
- 61d76a0: The garden grows to twelve chapters, and two of the new ones answer what a
  product needs most: the other face, customised, and a second lens.
  
  `@graview/pages` exports `pageStyles`, the face's own type and spacing, so a
  record page an app writes itself is still the same face rather than a copy
  that drifts. The garden registers the plot's page in its own words over the
  derived defaults, and `graview create` writes the same customised page for a
  new product's first kind — the routed face is derived, and any page of it is
  yours to replace.
  
  The board lens takes `fillFrom: "occupant"`, so a domain whose edge runs from
  the occupant to the slot — a planting grows-in a plot — binds it without
  redrawing its edges to suit a seating plan. The garden draws its plots where
  they lie and the empty bed is the picture.
  
  Layout reserves the rails in every mode now, left and right: the quick
  relations and the inspector sat on a full-width lens's title in focus, and
  the altitude control sat on a card's corner. Every card keeps to the span
  between them, and a test holds it.
- 9767a5e: The scene has a Find box, and the picture is the result list. `q` is a view state field beside the focus and `within`, carried as `#q=`; typing replaces the address rather than pushing one entry per letter (so does a row's own `in.q`), and it outlives a change of focus. The provider searches once per change and `useImplicated` lights the hits in every picture through the emphasis views already read — words that find nothing dim it all (`NOTHING_FOUND`); `useReached` keeps what the selection alone reaches, and `useFound` gives the result. At altitude a district with hits is lit and says "3 match", the rest recede, and pressing the count or the district descends with `in.q` set, so the district opens narrowed and Back returns to the lit city; Escape clears the words before anything else. The `FindBox` sits in the Shell's bar, reached by `/` or ⌘K: a combobox over a listbox grouped by kind with each hit's why, a place as "Go to …", the acts on a highlighted record under it, a live count, and on a phone a full-width sheet under a box on its own row. `search()` takes `kinds` to look only where the scene draws.
- 8dbae9a: The picture pans, and a flight does not eat the room to pan back. Choosing a lens from altitude puts a billboard in the middle of the window and flies the camera to it — and a drag that started on that billboard moved the card rather than the view, so the biggest thing on screen was the one place panning did not work. A picture is the view you are in, not a thing you rearrange, so dragging it moves the view; a district's own card keeps its drag, because placing a district by hand is a real gesture with a dashed kerb to show for it. And the whole offset is clamped to the camera limit or to wherever the camera has already flown, whichever reaches further: flying closer takes the camera past that limit on purpose, and clamping to it afterwards resolved every drag to the same number, which read as the ground refusing to move at all.
- 60e4bf5: In the stack the docked robot stands at the far end of the shelf's first district rather than across its nameplate; the two sharing settings carry four distinct labels; a places pill and a drive-in marquee button clear a fingertip after the depth scale.
- ae188cc: The scene holds sixty frames a second on a real catalogue. Nothing measures while it moves: lines and their captions are drawn once a transition settles, and pick targets are marked when the DOM changes rather than every render. A card held by the hand moves alone — `holdLayout`, exported, moves one node and re-aims the lines that touch it instead of laying the stop out again. The focus's kind tag is placed when its panel resizes, not by reading two bounding boxes after every render, which forced a layout on every frame of a transition. Invariants are evaluated once per change however many views ask, where each picture evaluated the whole graph as it mounted. `connectorsFor` and `interpolate` are linear, a host's signature keys its group by count and hash rather than joining every member id, and a line's anchors are read from one index of the host. A host's blur is its nearest plane's, so it changes once in a transition rather than every frame. Over Tech N9ne's catalogue the hub lands in one frame of about 57 ms and every frame after it, dragging, wheeling, moving a card, selecting and typing, fits sixty.
- 851feb6: The scene is seven files instead of one of four thousand lines: the root component, the lines and ties drawn over it, its helpers, the view host, where things are drawn, the connectors, and the resolved view — with `scene.tsx` saying what they are and re-exporting them. Nothing it exports changed.
- 6dd2cfd: The screen stands on its plot and the signs stand on the land. From altitude a focused place's picture is a billboard at the back kerb of its plot, framed, on two posts, with no clearance needed above its card; the nameplate is a signpost planted at the plot's front corner on a short post; the drive-in's board of showings hangs under the signpost in the ground the layout reserved for it; the kind's landmark stands in the village square among the buildings. The "shown above" note on a focused plate is gone: the screen says where the members are.
- 43cf40d: The seat is a companion attached to the viewframe, not a figure walking the ground. Four panels used to say the current subject in four corners — the inspector's strip and its pointer menu, the quick relations, the relation key, and a chat panel behind a pill on the bar, anchored to a robot that stood on a pad, walked to what it wrote and followed the pointer when pressed. One construct now: `Companion`, on the left where the scene already reserves a rail, fixed to the frame so it is the same at altitude, on the ground, flying closer and inside a full-screen lens, where the figure had no place at all. It names its subject in its header — the selection, else the pick the pointer has settled on, else where you are — and "this" in a message means that. Under it: the acts for the subject from the same derivation the pointer menu reads, the relations, the conversation, and the key at the foot. Right-click still opens the acts at the pointer, so the context menu and the assistant are one thing; Escape closes that popover and never changes the subject. Collapsed it is a narrow dock; on a phone it is a sheet. `RobotMode` loses `following`, the robot's pad leaves the city map, and other people's agents keep their figures — a body in the picture is how you see somebody else at work. `useSubject` is exported for a surface that needs the same answer, and `useAffordances` takes `about` for acts on something nobody clicked.
- 315ce3b: The seat is a robot in the city: it stands where it reads and writes, comes to your cursor when asked, and says its refusals at the gate. One figure per agent participant (`kind:id:session`, the op log's own key), drawn by an `Occupants` overlay over the stage on both renderer paths and positioned from the live frame through `whereIs`, so it rides the tween and the pan and never enters `layout()`. Where it stands is a pure fold (`foldRobots`, tested like `markActivity`): a read puts it at what it read, a write at what it wrote, more than four targets at the neighbourhood, a refusal at the gate with the policy's words as its say, a question on the node's doorstep, rest after the hold at its dock — the seated person's own building when the installation is shown, else a pad at the city's origin cell. Movement is one CSS transition on transform; a quiet city runs no loop and no pointer listener, and reduced motion makes moves instant.
  
  The tab's one-press seat and its chat are ONE robot: the seat registers its name and the chat writes as it (and is seated even while the Activity rail is shut, so the body is docked from the first frame). Applying a plan walks it to each target before the op lands (`applyPlan`'s `before`); undoing an agent's turn walks it home; a run's stop sentence, announced through `onCall`, is said from its bubble. Click the figure, or Tab to it and press Space, and it follows the pointer, offset so it never sits under the cursor; while following, "this" in the chat is the pick under the pointer and the chat panel is anchored as its bubble; Escape releases from anywhere. Off the visible ground an edge indicator points at it with its status line. The bubble is a polite live region carrying whatever the seat says on its rung, and the figure is a named button. `scripts/verify-robot.mjs` drives all of it on the todo app; the seat harness still shows identical diffs.
  
  Also: the graph responder now fills a choice argument from the option's own word in the sentence ("give a role keeper to Sam"), and only when exactly one option is named.
- e7151d4: The type scale goes up a step. The framework's own text ran from 9px to 12.5px at a 16px root — a scale built around a 12.5px body, which a person reading a product for an hour called small, and which was small. Body text is 14px now, small text 13, marks and captions 12, the smallest label 11, and headings a notch up with them. The cards the layout sizes in the reader's own unit follow: a district's floor is 148px rather than 132 so "COMPONENTS" in 14px capitals holds one line, the districts' row is a little taller, and a focused card may take 1200px of a wide screen rather than 1040. The companion and the quick relations keep to the rail's share of a narrow scene rather than standing over the picture at 1000px.
- 1636ddc: Two relations between the same two things are drawn as two lines. A song by and produced by the same artist had both lines on one curve, so one was invisible and could never be picked — its severing act was reachable only from the strip. Lines sharing both ends now fan about the curve a single line would take, and each line's hit path follows its own curve.
- 55c4151: The compiler says when code is unused (`noUnusedLocals`, `noUnusedParameters`), and what it found is gone. `Occupants` draws the others and nothing else: its props are `width` and `whereIs`, the walking seat's pad, reach and pointer plumbing removed. `SceneProps`, `ResolvedViewProps` and `DoorProps` lose a type parameter nothing read, and `placeOthers` a `height` it never used. One `violationKey`, exported from `@graview/core` (no longer from `@graview/react`); one zod `unwrap` in core; the structure and invariant providers name a node the way its kind does, through core's `labelOf`, rather than by its `label` field alone.
- 6e8a02c: What the page taught the framework, folded back in. A board slot holds several occupants, each name its own target, and the bench lists only what is in no slot. The coverage lens reads its rows and columns from the graph, as the board already did, so no app wraps it to hand over the other kind. A titled registration names the picture. `focus=agg:plot` is a stop's short form for `aggregate:plot`. An embed infers its face from its stop and its scheme from the host page, and `mountWhenNear` mounts many embeds as a reader comes near them. The scaffold's views file says how a lens becomes a place.
- 3cb6d60: What a review of the villages found. Pressing a plot's tile focuses the district's aggregate rather than the card's own id, and not on the click a pan produces on its way up; going back up before the descent's glide has landed no longer wipes the altitude camera; a host that answers the chat itself (`respond`) hides the ladder in the profile; the signpost rule applies only to cards on a plot, so a nested card's plate stays where it was; the screen's collision guard protects the plate where it stands now (below the card), not where it used to; road and village geometry is computed once per city and translated per frame.
- cb196b1: What the scale review found. A band's group stays selected when pressed: its id names a run of a relation, not a kind, and the check for whether a selection still exists dropped it at once. A card of one kind, where a relation holds several, opens in place when pressed instead of changing the stop and drawing the same band. The focus's kind tag sits on the panel's corner again on the altitude stamp, measured from the drawn boxes with the plane's scale taken out, from the resize observer where the reads force nothing. And a card moved in place no longer lays the stop out again on every move once the ground has been panned.
- 5b401bb: What the review of search found. A boolean field is a state, asked for as a condition (`done:false`), not a word: it read as "No", so "n" found every open task in the Find box, a list's `?q=` and the chat — `searchableFields`, `describe` and `llms.txt` no longer list booleans. The picture lights every match from the result's new `matched` list rather than the strip's capped hits. A list's `q` made only of tokens nothing offers (a pasted `https://…`) finds nothing, as the Find box does, and a lone `is:flagged`, `is:clear` or `is:past` narrows in both. `actsOn(store, id, words)` lists a record's acts without a search of the graph; `search()` takes `touched`, and the scene works out what is flagged and touched once per graph change, not per keystroke; a list parses its words once rather than once per row. A lit district's count, Enter on a kind hit and a double-click are one transition — `withJackIn(…, { carry })` — which comes down to the ground, close and narrowed. The row's words (`in.q`) no longer follow you to the next focus, and `withoutSearch` clears the search with the words it carried. A pick in the pages face's Ask drawer goes to the record's page (`onPick` on `ChatPanel` and `Companion`), and the list page reuses the affordances it already has for search-to-create.
- cf193fc: What you can press is what you can see. A view host is the box the layout gave it, and a view that sizes to its content fills only part of that; the invisible remainder was still a hit target, so a record read from altitude and pinned beside a district covered the district's open button with nothing and the button stopped answering. On the DOM path the host and the scaled natural box are now out of hit-testing and only the drawn content is in. The navigation harness hit-tests it.
- 228039c: Where the seat worked is marked on the thing. The robot walked to what it wrote and stood there; the walk went with the figure and the attribution did not. `useSeatWork()` reads the op log — the ops an agent authored, what they wrote, and what an undo took back — and `SeatMarks` draws the seat's glyph on each of those things for a hold: on a card, on a building in a village, on a chip inside somebody's own lens, measured from the picture as drawn, so it is right on both render paths and inside a full-screen lens. The companion lists what the seat did in its own words, each with a "show me" that takes the camera there: from altitude the district the thing lives in, on the ground the thing itself. A question the seat asked stands at the node it is about and says itself, waiting rather than fading, and is listed in the companion with the same way back. Undo takes the marks with it.
- 968e1d1: The installation, in the app people open first. Things declares `declareInstallation({ roles: ["keeper", "member"], admin: "keeper" })` with a policy, two seeded people and a pending invitation, so the platform story is demonstrated where a reader will look for it rather than only in a seedbed chapter. `GraviewProvider` takes `seats` and `onSeat` and holds who is at the keyboard, and the bar draws the new `<Seats>` primitive for them — sitting down re-derives every surface from one principal: the acts offered and the ones withheld with the policy's own sentence, which kinds are drawn at all, whether "Show the installation" is there, what the routed face lists, and the agent's tools. `Places` no longer draws a pill over a kind the seat cannot see, which was a door to a district that was not there.
  
  `ArgShape` gains `{ type: "several", of }` for an argument that takes a list. Without it `z.array(z.enum([...]))` described itself as `unknown`, so "Invite somebody as coordinator and gardener" was unaskable and therefore derived NOWHERE — in every installation the framework ships. An array of something undescribable stays undescribable, so an unaskable act does not start looking askable. The strip's ask answers such an argument by toggling choices and settling separately; the routed face's list control already handled it.
- 59cef8c: Who is where. Other people stand on your map at the plot their stop focuses, in the audience row of the showing they are watching, with their robots beside them captioned as theirs and the thing they point at outlined in their hue — placed by each viewer's own `whereIs` from a presence payload that is never a pixel and never enters the op log. `PresenceChannel` has two implementations in ship: a BroadcastChannel between tabs of one origin, beside the browser adapter, and two routes on the served store folded into the poll the remote store already makes. A per-tab session fills `Author.session` on a tab's ops and its presence key alike. Clicking a figure follows that person until you move yourself or press Escape; sharing is a reader setting in the profile pane; an embed broadcasts nothing unless handed a channel. `openRemote` now carries `applyAll` and `undo` to the wire.
- Updated dependencies [fb781c2]
- Updated dependencies [390028c]
- Updated dependencies [bff0b71]
- Updated dependencies [400a6df]
- Updated dependencies [c7a3519]
- Updated dependencies [2aae30f]
- Updated dependencies [475cc83]
- Updated dependencies [09a23a3]
- Updated dependencies [92a2f73]
- Updated dependencies [509162f]
- Updated dependencies [8c14e4c]
- Updated dependencies [3f86b09]
- Updated dependencies [9f6593b]
- Updated dependencies [188bc6e]
- Updated dependencies [1ebfd44]
- Updated dependencies [a23e496]
- Updated dependencies [e0d5026]
- Updated dependencies [fc024d0]
- Updated dependencies [41abe03]
- Updated dependencies [e165c5b]
- Updated dependencies [6a043bf]
- Updated dependencies [406b774]
- Updated dependencies [45c4b9c]
- Updated dependencies [14e22ab]
- Updated dependencies [4aa0f93]
- Updated dependencies [b7f83cc]
- Updated dependencies [1373dfb]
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
- Updated dependencies [c5e4ac7]
- Updated dependencies [42c2c96]
- Updated dependencies [9a3fe4b]
- Updated dependencies [2cc27e9]
- Updated dependencies [b90b6c7]
- Updated dependencies [8041853]
- Updated dependencies [b9b0635]
- Updated dependencies [60efe3b]
- Updated dependencies [5e6d4e7]
- Updated dependencies [03b9c5a]
- Updated dependencies [5297528]
- Updated dependencies [ff7de41]
- Updated dependencies [959955f]
- Updated dependencies [22e0668]
- Updated dependencies [9b3a623]
- Updated dependencies [5a00a1f]
- Updated dependencies [d59b6c8]
- Updated dependencies [887d768]
- Updated dependencies [de75e21]
- Updated dependencies [2c25067]
- Updated dependencies [b3ed5f6]
- Updated dependencies [d36e6fa]
- Updated dependencies [7244498]
- Updated dependencies [b1fbc32]
- Updated dependencies [796bf9e]
- Updated dependencies [d907771]
- Updated dependencies [0bb6827]
- Updated dependencies [b5e95a1]
- Updated dependencies [3f5d3ba]
- Updated dependencies [1e773a5]
- Updated dependencies [7a61e87]
- Updated dependencies [1794980]
- Updated dependencies [a5d842b]
- Updated dependencies [2b2df36]
- Updated dependencies [a9381af]
- Updated dependencies [8976510]
- Updated dependencies [d5227b5]
- Updated dependencies [0c320d9]
- Updated dependencies [0c0fa22]
- Updated dependencies [c8e9387]
- Updated dependencies [8a2fdf2]
- Updated dependencies [fb6eb5d]
- Updated dependencies [5343a1d]
- Updated dependencies [45c7a2c]
- Updated dependencies [ddf1ea9]
- Updated dependencies [6e0fbb7]
- Updated dependencies [7188978]
- Updated dependencies [e3a7de6]
- Updated dependencies [3af8da7]
- Updated dependencies [5aa8776]
- Updated dependencies [76e50a5]
- Updated dependencies [481340c]
- Updated dependencies [3e719c8]
- Updated dependencies [206670e]
- Updated dependencies [f80138a]
- Updated dependencies [2c20c53]
- Updated dependencies [8d43e33]
- Updated dependencies [89f4855]
- Updated dependencies [53ad439]
- Updated dependencies [e0d5026]
- Updated dependencies [0ea3f62]
- Updated dependencies [90a3344]
- Updated dependencies [6a043bf]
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
- Updated dependencies [098c784]
- Updated dependencies [ae188cc]
- Updated dependencies [6dd2cfd]
- Updated dependencies [315ce3b]
- Updated dependencies [d9bfdb8]
- Updated dependencies [3506c69]
- Updated dependencies [daccd55]
- Updated dependencies [be9fb19]
- Updated dependencies [e7151d4]
- Updated dependencies [ce13ec8]
- Updated dependencies [ccaa5f4]
- Updated dependencies [95196d7]
- Updated dependencies [55c4151]
- Updated dependencies [5856676]
- Updated dependencies [6e8a02c]
- Updated dependencies [3cb6d60]
- Updated dependencies [cb196b1]
- Updated dependencies [5b401bb]
- Updated dependencies [968e1d1]
- Updated dependencies [59cef8c]
  - @graview/core@0.1.0
  - @graview/layout@0.1.0
  - @graview/tools@0.1.0
  - @graview/render@0.1.0

## 0.0.1

### Patch Changes

- 37bb6af: The constellation says what it means: relations drawn at full strength from
  above the stack (where the lines are the content rather than an aside),
  receding when a kind is selected so its own relations stand out, and a derived
  `RelationKey` naming each edge kind with the exact stroke the scene draws.
- e38fe86: The generic full page is a document rather than a card stranded on a viewport:
  a real header, a centred column, a heading that is the whole thing rather than
  a truncated copy of the body, field names in words, and no value repeated
  because the heading already said it. The name is now the rename control.
- 80f859b: Fixes from a code review of the constellation work: a selection is resolved
  onto what is actually drawn before it is compared with a connector's endpoints
  (it blanked the whole Graview otherwise), clicking a kind card up there selects
  it, and the connector stroke treatment has one home so a legend cannot drift
  from the line it claims to show. `GraviewProvider` gains `initialSelection`.
  
  Also: a lens now gets the schema from the provider, so an optional field absent
  on one node is data rather than a binding error — one unplanned task used to
  throw for a whole view.
- 7cebca3: The inspector states a violation once: the message used to appear as an
  observation AND as the repairs' ⚠ heading, under a title that opened the
  same words — now the heading carries it (name-trimmed, since the title is
  right there) and the duplicate observation is dropped wherever the
  heading shows. Pinch is altitude: a trackpad pinch on the canvas rises to
  the Graview and descends from it, one discrete step per gesture, with the
  browser's page zoom kept out of it. The city reads better: an opened
  district is a proper panel (name and count on one line, roster under a
  hairline, the block fading behind), nameplates never wrap mid-word, the
  kind tag wears its kind's hue, the pinned mark hugs the drawn content
  rather than the layout box, and stand-in ties stay on the ground — from
  altitude the constellation already draws the district relations.
- 76792f1: The lines land. Selection ties used to aim centre-to-centre whatever the
  geometry: two drawings stacked in one column got a vertical straight
  THROUGH every row between them (whose 14px hit corridor then stole those
  rows' clicks), a tie between adjacent rows was silently dropped as too
  short, and the single-smallest-element anchor rule tied a 3.2-row dot to
  a 5.2-row label — or to a chip in the activity rail. Routing is now a
  pure, tested decision (`tieRoute`): stacked drawings stitch along their
  common right edge in the gutter, row-mates stitch over the top, and only
  clear air takes the direct arc. Anchors pick the CLOSEST pair among all
  of a node's drawings, chrome (inspector, activity rail, chat panel) is
  declared off-stage and never anchors a line, and a tie whose far end is
  only a stand-in — the kind's district, when nothing draws the node itself
  — recedes to a whisper and takes no pointer instead of crossing the scene
  at full strength five lines at a time.
- 23ab0fe: A relation between two members of the same kind is drawn as a loop in the
  Graview rather than dropped. The legend was counting `waits-for 3` while the
  picture drew nothing.
- a94d8f5: A mark says what it is about, chrome stops sitting on the scene, a full page
  is a place rather than a picture of one — and a pass over every screen.
  
  **The board.** It drew a slot and the person in it with the same warning tint,
  so a rule about the LEFT MIDFIELD position marked the midfielder standing in
  it — a picture asserting something untrue about a person. The disc now carries
  the slot's trouble and the name carries the occupant's, and a key names each
  mark with the violation message that put it there. Zone names moved out of the
  field into a rail beside it, because inside they were drawn at exactly the
  place a left back stands and read as "DEFENCELB".
  
  **The strip.** It floated over a scene laying itself out into the whole window,
  so selecting anything covered the row of kind cards; it now reports its
  measured height through `bottomInset` and the scene lays out into the space it
  actually has. It showed four actions out of fifteen behind "+11 more"; it now
  fills the row it has. It printed "Pay the deposit · task · \"Pay the deposit\"
  was due 2026-08-28" — the same four words twice in one line — and now trims the
  restatement while keeping the date.
  
  **Navigation.** The home crumb named the place you were standing in, so it was
  a dead control printed an inch above a panel whose own heading said the same
  words; it appears only once you have left home. Apps with a place switcher pass
  no home crumb at all, since the pressed pill already is one. Rising to the
  Graview moved in beside the other place controls instead of sitting at the far
  end of the bar among the buttons that do things.
  
  **The kinds plane.** Six kinds sharing a parent were fanned into six
  seventy-pixel slivers whose labels ran together and whose longest wrapped
  mid-word. At most two nest now; the rest keep their ranking and take their own
  slots. Siblings offset by 14% rather than 45%, so neither hides the other's
  label.
  
  **Legibility.** Connector captions may be wider than the run they caption and
  carry their own ground, so "attends a block, or rides along on a run" is no
  longer cut to "attends a block, or rides alo…" with a hairline through it.
  Coverage row labels and column headers are sized for the words apps actually
  write, and the header band is sized from the labels present rather than from
  the longest anyone might write. Chips, crumbs, editable values, legend rows,
  timeline moments and the dismiss control are all at least 24 pixels.
  
  **And a way to keep it that way.** `scripts/audit-ui.mjs` (`pnpm audit`) drives
  twenty screens across the four apps and measures what a photograph makes you
  squint at: cards drawn on top of each other, captions cut mid-word, controls
  under a fingertip, the same string twice, chrome covering the scene. A
  deliberate tuck states itself in the DOM (`data-graview-nested`) so a checker
  can tell it from a collision.
  
  **The capture path survives a pointer.** This was recorded for months as "a
  click crashes the renderer process", and that was a symptom. Bisected in
  Chromium 154: a plain hover over a captured view kills the process just as
  reliably, a click on the ground beside one does not, and selecting the same node
  from the keyboard does not either. What is fatal is the browser's own hit-test
  descending into a `layoutsubtree` canvas child. The hosts carry
  `pointer-events: none` on that path now, which costs nothing —
  `updateElementGeometry` does not redirect hit-testing in this build, so a DOM
  hit-test on a captured view was already returning where the element was laid out
  rather than where it was drawn, and `PointerRouter` was already supplying the
  right answer. `scripts/verify-capture.mjs` (`pnpm capture`) holds the claim in
  three parts: the pointer survives, a click still reaches the node it drew, and
  the keyboard still reaches the views.
  
  **An agent seat says what it would do, and goes quiet when there is nothing to
  do.** All four apps had the same forty lines of chrome around four different
  scripts, and the same three faults in every one: the button never said how much
  there was to do, it stayed live and silently did nothing once there was none,
  and a refusal from the store arrived as an unhandled rejection in the console.
  
  The coaching example's was worse than that and had never worked. It ran as a roleless
  agent against a policy that grants selection to the coach, so every press threw
  `Not permitted: select-player on a position — coach can`, changed nothing, and
  said so nowhere. A seat is an agent acting FOR the person sitting in it, so it
  now carries that principal's roles — which turns the bug into the demonstration
  the app was built to make: as a coach the button picks the team; switch to
  analyst and it is refused in the same breath the actions strip refuses it.
  
  The chrome moved into `AgentSeat` in the workbench, where the rest of the
  not-about-the-domain chrome already lives. An app supplies a count, the
  mutation it is really asking for, and the turn itself. `scripts/verify-seat.mjs`
  (`pnpm seat`) holds 17 criteria across the four seats: each states its count,
  each turn changes the graph, each goes quiet afterwards, none throws, and one
  policy narrows the seat as well as the strip.
  
  **The kinds plane became a plane of glyphs.** It took a fifth of the window to
  draw cards covering a tenth of it: 190 by 107 each, holding a name, a number,
  two clamped lines of prose and a row of dots. The comments admit where the dots
  came from — the card "was a name, a number and a great deal of empty
  rectangle", so something was invented to fill it. That is backwards. The
  description moved to the tooltip, the dots became a three-pixel proportion bar
  that says the same thing faster, and the band went from 19% of the height to
  11%. The focus got 84 pixels back.
  
  **The scene can be moved.** Pins have been in the model since the first commit
  — `ViewState.pins`, a round trip through the URL, `layout()` letting a pin beat
  the computed position — with no gesture attached to any of it. Dragging a card
  now sets one. Dragging the ground pans, which needed `ViewState.pan` to exist
  at all; it is view state rather than a camera held to one side, so it is in the
  address, it interpolates, and it comes back when someone opens the link. A move
  is an ADJUSTMENT of the stop you are on rather than a new one, so `useUrlSync`
  replaces instead of pushing and one drag is one history entry rather than
  sixty. The trail gains a "moved ×" crumb, and Escape takes it off before it
  takes anything else off. `scripts/verify-moving.mjs` (`pnpm moving`) holds ten
  criteria, including the one that matters most: a drag is not a click.
  
  Pointer capture is taken when the drag STARTS, not when the pointer goes down.
  Taken on pointer-down it redirects the compatibility mouse events too, so every
  click on an inner target was reported against the host instead — double-clicking
  a task opened its card rather than travelling into it, and `verify-navigation`
  went from 14 criteria to 2.
  
  **Selecting something no longer moves the picture.** Insetting the scene only
  while the strip was showing fixed the collision and bought a worse fault: every
  click reflowed the whole scene, so the thing you clicked slid out from under
  the pointer as its actions appeared. The room is reserved permanently and the
  strip appears inside it. A one- or two-row strip — nearly every selection —
  moves nothing at all; an unusually tall one still pushes rather than covers,
  because being tall is rare and being covered is never right.
  
  **A brand has a third axis, and the apps use all of them.** Palette and
  wordmark were not enough: with `brandFromAccent` deriving everything from one
  hex over a shared base, four apps looked like the same application four times
  in different colours. `Brand.shape` adds a corner radius and a density
  multiplier, emitted as `--graview-radius`, `--graview-pad` and `--graview-gap`,
  so a bid desk can be square and tight and a household planner round and roomy
  without a component knowing whose product it is. The display face now reaches a
  panel's title, which is the largest text on most screens — it had been reaching
  the wordmark and nothing else, because the stylesheet gives it to `h1`–`h4` and
  a panel title is a `strong`.
  
  Each app now declares a real typeface: Figtree for the checklist, Fraunces over
  a rounded sans for the household, a Plex face for the bid desk, a narrow grotesque for the club.
  Three of them had declared `ui-sans-serif` and `ui-serif`, which resolve to the
  same faces everywhere and so were no declaration at all.
  
  `verify-brand.mjs` asserted the literal string "Inter" — a test that passes for
  exactly one brand and fails the moment anyone rebrands, which is the opposite
  of the claim it exists to check. It asks the declaration now: whatever the
  brand put first in its stack is what the page must render in, the face must
  actually have loaded rather than fallen through the stack, the display face
  must reach the headings, and the shape must reach the pixels. Nine criteria,
  up from six.
  
  **Two bugs found by the survey while doing it.** A kind card's title and count
  had ended up inside the proportion bar's conditional, so a kind with no members
  rendered an empty card. And every shrink on the kinds plane is proportional —
  secondary at 0.74, tucked at 0.8 of that, tucked again by how many share a
  parent — so at a glyph-sized band the multiplications landed under the content
  and the cards clipped by four or five pixels. Proportion is right until it
  crosses the floor; there is a floor now.
- 4bd846b: The horizon, modules, selection-as-a-stop, the traditional face (@graview/pages), the intelligence seam, and the ship subpackage (persistence wiring, op-log-native migrations, export bundles, health).
- b156490: The garden is grown a chapter at a time, and photographed. The empty
  example carries seven chapters — one kind; a second kind and an edge; a
  rule as data with its repair; plantings and the horizon; a seat for an
  agent; the garden remembering; who may do what — each a real declaration
  with the seed it has earned and the stop worth a picture. `?chapter=N`
  opens any of them, `scripts/progression.mjs` renders every one in both
  schemes and records what it saw, and the docs and marketing page teach
  from those pictures rather than from prose that can drift.
  
  Taking the pictures found three things. From altitude with nothing
  focused, the Focus control did nothing in every app that opens from the
  city; it now descends into the selected district, or the first one
  declared. The altitude ring ran under the inspector's pane, so a district
  could be drawn where nobody could reach it; layout takes an `inset` and
  the scene reserves the left rail. And the empty example's custom plot view
  at full fidelity showed a large blank card where the generic view shows
  the fields and the caretaker; it now overrides only the summary.
- 77d1d4a: Permissions, brands and a publishable shape.
  
  - A `Principal` is an `Author` with roles, and a `Policy` of grants is enforced
    at the store — including on undo, which was a complete bypass.
  - A `Brand` declares name, logo, typography and both schemes, and
    `graview check` measures every text pair against WCAG AA.
  - `@graview/render` splits its WebGPU surface behind `@graview/render/gpu`, so
    the main entry no longer requires consumers to install `@webgpu/types`.
- 04eaefe: A declaration can now say how its fields read — hide an ordering key, label a
  field, format a stored value — and an edge can carry an `inverse` so it reads
  correctly from both ends. Booleans render as words. Chips ellipsise (the
  `text-overflow` never applied, being on a flex container). And `Backtrack`
  makes the browser's own back and forward visible, because an interface whose
  navigation is the browser's should not require knowing that.
- Updated dependencies [ec91236]
- Updated dependencies [37bb6af]
- Updated dependencies [e38fe86]
- Updated dependencies [964d140]
- Updated dependencies [80f859b]
- Updated dependencies [5cd68d6]
- Updated dependencies [95cceb3]
- Updated dependencies [094f3cc]
- Updated dependencies [090ab39]
- Updated dependencies [23ab0fe]
- Updated dependencies [a94d8f5]
- Updated dependencies [87948ef]
- Updated dependencies [0f9b0fd]
- Updated dependencies [4bd846b]
- Updated dependencies [cfdad5a]
- Updated dependencies [34c1600]
- Updated dependencies [b156490]
- Updated dependencies [329da2e]
- Updated dependencies [77d1d4a]
- Updated dependencies [04eaefe]
- Updated dependencies [f24ef6e]
  - @graview/core@0.0.1
  - @graview/tools@0.0.1
  - @graview/layout@0.0.1
  - @graview/render@0.0.1
