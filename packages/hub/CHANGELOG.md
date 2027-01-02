# @graview/hub

## 0.4.21

### Patch Changes

- Updated dependencies [36b482f]
- Updated dependencies [6717dfc]
- Updated dependencies [1bcf528]
- Updated dependencies [603c1e3]
- Updated dependencies [d5f17ca]
- Updated dependencies [7cff602]
  - @graview/core@0.4.21
  - @graview/ship@0.4.21
  - @graview/tools@0.4.21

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
  - @graview/ship@0.4.20
  - @graview/tools@0.4.20

## 0.4.19

### Patch Changes

- 0cce064: A hosted page loads about 21 KB less before it draws (17 KB where its host hands it the declaration, 21 KB where its host hands it a compiled app, about 7 KB less gzipped), and Graview Cloud's worker carries half a kilobyte less. What a page draws only once a face, a view's host or the checker is fetched, or only where it counts, leaves `@graview/core`'s main entry, which every page imports up front, for the entry whose concern it is: a change said in one line and a coverage's words for nothing linked go to `@graview/core/words`; the arguments an act keeps from a seat to `@graview/core/forms`; how many records a seat sees to a new `@graview/core/count`; what a host judges a drawn view by, and the roles a place's list of roles may name, to a new `@graview/core/view-host`. A module a page draws with loses the part only a door uses (a field's words, an app's money, what a cover leaves uncovered, the roles a list is judged by), so the rest no longer rides up front with it. `keptBy` and `uneditable` are also on a new `@graview/studio/kept`, which reaches none of the studio's interface: a server that warns ahead of a change imports them from there without parsing the studio's faces.
  
  Compatibility: `changeInOneLine` and `coverageUnlinkedWords` move from `@graview/core` to `@graview/core/words`; `keptArguments` to `@graview/core/forms`; `COUNT_BUDGET`, `countedSeen`, `countSeen`, `readSeen` and `seenCountSaid` to the new `@graview/core/count`; `actsFromCode`, `everyKindSeenWhole`, `madeByFor`, `farKindKey`, `farKindsRefused`, `unhandedEdges`, `unhandedEdgeProblems`, `declaredRolesOf` and `rolesListFindings` to the new `@graview/core/view-host`. The types of each stay on `@graview/core`. A host that imports one of them from `@graview/core` imports it from its new entry. `@graview/studio` still says `keptBy` and `uneditable`; `@graview/studio/kept` is additive.
- Updated dependencies [0cce064]
- Updated dependencies [b293543]
- Updated dependencies [a4f8de4]
- Updated dependencies [6ec7172]
  - @graview/core@0.4.19
  - @graview/tools@0.4.19
  - @graview/ship@0.4.19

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
  - @graview/tools@0.4.18

## 0.4.17

### Patch Changes

- b38b05d: What only a server serves a seat through loads where it serves: how a seat served the app as it is now (a person on the app's link, the seat signed-out visitors share, a seat a host says `seesPast: false` of) is served, and how a log that keeps a record as Busy is served, moved from `@graview/core` into a new side-effect entry, `@graview/core/serving`. Every page that draws what its host served it (the hosted page, the embed, a visitor's form) loads about 14 KB less up front.
  
  Compatibility: new entry `@graview/core/serving`, and new on `@graview/core`, `ServingPartNotLoaded`. `@graview/ship` (`openStore`, the store handler, the live protocol, so `@graview/ship/runtime` too), every store `@graview/core/storage` opens, `@graview/hub/runtime`, `@graview/pages/found`, `@graview/pages/static`, `@graview/pages/device` and `graview view check` load it. A host that opens its own `Store` and serves seats from it adds one line where the store is opened, `import "@graview/core/serving";`, and so does a page that holds its whole store and seats such a seat in it. Without it, such a store refuses to serve those seats, and any seat but the owner and the host once its log keeps a record as Busy: it throws `ServingPartNotLoaded` rather than serve them otherwise. A store `openRemote` made serves what its host served it, with or without it.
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
  - @graview/core@0.4.17
  - @graview/ship@0.4.17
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
  - @graview/ship@0.4.16
  - @graview/tools@0.4.16

## 0.4.15

### Patch Changes

- 3d6be16: Security and reliability fixes to how a seat that acts through agents is read and counted, and to what a view is handed and told.
  
  Compatibility: additive. New on `@graview/core`: `chainMade`, which makes a chain of agents again seat by seat, and `personKeyOf`, the person at the end of a chain as a key. A view that lists the fields it reads (`reads.fields`) may be told an act's title where it was told its sentence, and handed fewer computed values. A view is told a refusal, and a change over the app's limits, in the sentence the wire tells the seat (`sentenceToSeat`). `pressedHere` (`@graview/guest/headless/pressed-here`) takes an optional `run`.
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

## 0.4.14

### Patch Changes

- 8ad942c: Security and reliability fixes to what a refusal tells a seat.
  
  Compatibility: a seat that does not see every record makes a record only under an id the act mints (`ctx.freshId`) or one ending in its own mark that no record holds or held, as an id asked for beside an act's arguments already was; an act that makes one under an id of its own input (`ctx.addNode({ id: args.id })`), or one it works out itself, is refused for such a seat as `"<act>" makes its own id here`. Mint the id with `ctx.freshId`, and let a caller ask for one beside the act's arguments. A seat that sees every record, an owner among them, and the host's own system are answered as before. What an act emits (`ctx.emit`) is judged as its other changes are. `graview check` warns of an act whose input takes the id it makes, run by such a role (`act-takes-its-records-id`). A refusal over the app's limits is said in one of two fixed sentences, `OVER_THE_APPS_LIMITS` and `LARGER_THAN_ONE_CHANGE` (new on `@graview/core`), by `refusalOf`, `graview serve`'s socket and HTTP, the agent's tools, a visitor's form and a workflow's writes; a host logs the `LimitError` itself for its numbers. New on `@graview/core`: `sentenceToSeat`, the sentence a seat is told of an error.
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
  - @graview/ship@0.4.14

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
  - @graview/ship@0.4.13

## 0.4.12

### Patch Changes

- Updated dependencies [9e126b2]
- Updated dependencies [5ff3a38]
- Updated dependencies [591085a]
- Updated dependencies [4880533]
  - @graview/core@0.4.12
  - @graview/ship@0.4.12
  - @graview/tools@0.4.12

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
  - @graview/ship@0.4.11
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
  - @graview/tools@0.4.10

## 0.4.9

### Patch Changes

- Updated dependencies [95ee284]
- Updated dependencies [9d97661]
- Updated dependencies [4da6518]
- Updated dependencies [d4384ec]
  - @graview/core@0.4.9
  - @graview/ship@0.4.9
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
  - @graview/ship@0.4.8
  - @graview/tools@0.4.8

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
  - @graview/ship@0.4.7
  - @graview/tools@0.4.7

## 0.4.6

### Patch Changes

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
  - @graview/ship@0.4.6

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
  - @graview/tools@0.4.5

## 0.4.4

### Patch Changes

- Updated dependencies [c812533]
- Updated dependencies [bc81143]
- Updated dependencies [e64e291]
- Updated dependencies [ec73bc9]
  - @graview/core@0.4.4
  - @graview/ship@0.4.4
  - @graview/tools@0.4.4

## 0.4.3

### Patch Changes

- Updated dependencies [558c52b]
  - @graview/core@0.4.3
  - @graview/ship@0.4.3
  - @graview/tools@0.4.3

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
- Updated dependencies [bf4b3e1]
- Updated dependencies [c7499d1]
- Updated dependencies [4e62b79]
  - @graview/core@0.4.2
  - @graview/ship@0.4.2
  - @graview/tools@0.4.2

## 0.4.1

### Patch Changes

- Updated dependencies [261c25c]
- Updated dependencies [81e8ea4]
- Updated dependencies [eee467a]
  - @graview/core@0.4.1
  - @graview/ship@0.4.1
  - @graview/tools@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [471e78e]
- Updated dependencies
- Updated dependencies [7c23ead]
- Updated dependencies [953f262]
  - @graview/core@0.4.0
  - @graview/ship@0.4.0
  - @graview/tools@0.4.0

## 0.3.16

### Patch Changes

- 14e3676: A count says how many records of a kind a seat sees, whether that is exact, and as of which seq. `countSeen(store, seat, { kind, where?, linkedTo? })` answers `{ count, exact, asOf }`, led by the seat's sight: a kind it sees whole is counted from the kind's own count without reading a record, a `via` sight from the links of the seat's own record, and any other sight from the kind with each record judged as the seat is served it. A filter is held to the record as the seat sees it, so a field kept from the seat matches nothing, and a count around a record the seat may not see is 0. Every count reads at most `COUNT_BUDGET` records (100,000) at every size; one cut there answers what it counted with `exact: false`, which `seenCountSaid` and `countedSeen` say as "at least 2,000" and "at least 2,000 tasks". `readSeen` answers the same with the first records it read.
  
  The hub's facts count each kind through it, and name the kinds whose count was cut in `atLeast` (a cloud's kinds say `atLeast: true`); the Graverse says such a count, and every total it is part of, as "at least n". The routed face's district names on the city, its boards, the Connections page and "See all" count through it too, and say "at least" where a count was cut.
  
  Compatibility: additive. `AppFacts.atLeast`, a cloud kind's `atLeast` and `KindMap`'s `exact` are new and optional to read; every count is the number it was below the budget. The ops, stored formats, the wire and the declaration are unchanged; `describePlace` answers as before.
- Updated dependencies [14e3676]
- Updated dependencies [c000c8d]
- Updated dependencies [2a2c6df]
- Updated dependencies [d57ccd4]
  - @graview/core@0.3.16
  - @graview/ship@0.3.16
  - @graview/tools@0.3.16

## 0.3.15

### Patch Changes

- Updated dependencies [97d7658]
- Updated dependencies [e3d4848]
- Updated dependencies [9fda420]
- Updated dependencies [72f3842]
- Updated dependencies [3c74ab0]
  - @graview/core@0.3.15
  - @graview/ship@0.3.15
  - @graview/tools@0.3.15

## 0.3.14

### Patch Changes

- a096edc: The Graverse page is calmer, says what its lines join, and draws at once. Pointing at an app names it with its count and how lately it changed and at most two of the apps nearest it, by name alone; a space chosen or come into names its apps by name where there is room; counts and ages are the focused app's; a space's name stands where no app's label does, or not at all; and the kinds named inside an app near the camera never stand over one another. A line between two apps is drawn only for a reason the universe's description gives, under the seat's sight (records that look the same, one app's kind linking to the other's, kinds both keep), said with the apps' names and only kinds the seat sees in each: its ends are ringed and named, its reason is written on it where it covers no app's point, no app's name and no space's name (moved along the line to such a place, or else said only when the line is pointed at), pointing at it says every reason, and choosing it (in the drawing, or from an app's new Connected to list) says it whole with each app to open and a find that compares their records. A place to start lights its lines while pointed at or focused. Every space and app is drawn from the host's first describe answer and the counts, recency and what changed lately fill in as they arrive, no row moving; the drawing slides to each new layout. The universe last drawn is kept in the browser for the seat, drawn first on the next visit and reconciled with the host's answer: the local hub's own page keeps it, and a page handed a host's client only under the seat it names with `remember`; no record is kept, and a seat the host refuses forgets it. `describeUniverse`'s near-identical starting point names the two apps, not their addresses.
  
  Compatibility: additive for a host. `mountGraverse` takes `remember` (left out, a page handed its own `client` keeps nothing, as before); `Chosen` gains `line`, `SpaceView` gains `lines` and `lit`, and `Space` gains `relayout`, which a host drawing its own space implements. The page is ready on the first describe answer rather than the last, so a host that waited on `ready` for every count reads `data-described="whole"` instead. A near-identical starting point's `said` names apps by name; its `apps` are the addresses, as before. `hubClient` marks a refusal for a hub not reached or failing (5xx) with `passing: true`, through which the page keeps what it drew; a host's own client that never says so has every refusal taken as the seat's.
- Updated dependencies [d5f1e29]
- Updated dependencies [8a2952e]
- Updated dependencies [a491d35]
  - @graview/core@0.3.14
  - @graview/tools@0.3.14
  - @graview/ship@0.3.14

## 0.3.13

### Patch Changes

- Updated dependencies [425ec13]
- Updated dependencies [f6bc49a]
- Updated dependencies [03fd217]
  - @graview/core@0.3.13
  - @graview/ship@0.3.13
  - @graview/tools@0.3.13

## 0.3.12

### Patch Changes

- Updated dependencies [89e027d]
  - @graview/core@0.3.12
  - @graview/ship@0.3.12
  - @graview/tools@0.3.12

## 0.3.11

### Patch Changes

- Updated dependencies [637ec34]
- Updated dependencies [958acb3]
- Updated dependencies [e014673]
  - @graview/core@0.3.11
  - @graview/ship@0.3.11
  - @graview/tools@0.3.11

## 0.3.10

### Patch Changes

- Updated dependencies [e6b154c]
- Updated dependencies [04aaa28]
  - @graview/core@0.3.10
  - @graview/ship@0.3.10
  - @graview/tools@0.3.10

## 0.3.9

### Patch Changes

- Updated dependencies [7825dd6]
- Updated dependencies [9274d4c]
  - @graview/core@0.3.9
  - @graview/ship@0.3.9
  - @graview/tools@0.3.9

## 0.3.8

### Patch Changes

- Updated dependencies [79b301b]
- Updated dependencies [bfc2c2f]
- Updated dependencies [f9281e1]
- Updated dependencies [3033dea]
  - @graview/core@0.3.8
  - @graview/tools@0.3.8
  - @graview/ship@0.3.8

## 0.3.7

### Patch Changes

- Updated dependencies [9287f44]
- Updated dependencies [427c49b]
- Updated dependencies [9287f44]
  - @graview/core@0.3.7
  - @graview/tools@0.3.7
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

## 0.3.4

### Patch Changes

- d67c6d4: A kind may be kept by its host rather than the app (Graview HQ feature:f-host-backed-kinds): a service's own tables, a payments account or a code host holds its records, and the app reads them as the person asking and changes them only through the host's own acts. A kind says `"host": "<collection>"`, and each act that changes one says `"host": "<act>"` and who may run it, `"by": ["person", "agent"]` (a person alone when unsaid). The framework derives no edit, create, remove, archive, merge, repeat or link act for such a kind, its JSON schema says every field is read-only, and without a host the host's act changes nothing here. Only a declaration its host marked as its own may say any of it: the new `@graview/core/host` entry makes the mark in code, `systemDeclaration({ manifest, hashes })`, naming each declaration it covers by `declarationHash`, and `compileDocument` and `compileDocumentWithoutCheck` take it as `system`. Graview Cloud marks only its own apps; somebody serving their own app marks theirs in their server's code and checks it with `graview check --system <module>`. Under the mark, the checker holds the declaration to the host's manifest and refuses what an app cannot do with records it never holds: a computed value, a rule or a workflow over such a kind, a connection or a visitor's form on it, a sight that follows a link through it, and another app's link into it. The Graverse's merge, bulk edit and move leave such a kind alone, saying why; a bundle names the kinds its host keeps and is refused when it holds a record of one. The `graview-sync` skill says how to declare and check one. The entry also carries the `KindHost` shapes a store, a handler and the hub will be handed for such an app.
  
  Compatibility: a declaration that says neither `host` nor `by` compiles and checks as before. One that does is refused with `host-kind-not-system` unless it is compiled with its host's mark, and with `system-declaration-changed` if it differs from every declaration the mark names; a template is refused whatever mark it is handed, and `checkApp` refuses an app that says `host` and was not compiled under a mark. New error codes `host-collection-unknown`, `host-field-unknown`, `host-field-type`, `host-relation-unknown`, `host-act-unknown`, `host-act-shape`, `host-kind-written`, `act-by-without-host`, `host-kind-points-at-stored`, `host-kind-computed`, `host-kind-follows`, `host-kind-tidied`, `host-kind-people`, `host-kind-read-by-rule`, `host-kind-in-rule`, `host-kind-in-workflow`, `host-kind-connected`, `host-kind-in-form`, `host-kind-sight`, `host-kind-followed` and `host-kind-not-linkable`, and the warning `host-kind-unseen`, apply only to such a declaration. `readDocument` and `readByName` take an optional `{ system }`; a mutation may say `host`, `hostKind` and `by`, a node definition `host`; `FarAppShape` (and an app's acts answered to the hub) may say `hostKinds`; a hub app shape's kind may say `host: true`; an `AppBundle` may say `hostKinds`. The wire is unchanged.
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
- Updated dependencies [d67c6d4]
  - @graview/ship@0.3.4
  - @graview/core@0.3.4
  - @graview/tools@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies [85db49c]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
- Updated dependencies [300497e]
  - @graview/core@0.3.3
  - @graview/ship@0.3.3
  - @graview/tools@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [ef42a41]
- Updated dependencies [60001d9]
- Updated dependencies [de0ae8c]
  - @graview/core@0.3.2
  - @graview/tools@0.3.2
  - @graview/ship@0.3.2

## 0.3.1

### Patch Changes

- ee717b4: A host may say a linked app is closed to the reader. `UniverseHost` takes `tellsDenied?: boolean`: when true, a linked record, search or walk read through `universeLinkedRecords` at an app that is there but that the reader may not open (`appAt` or `seatIn` answers a Refused) answers `{ denied: true }`, as it did before 0.2.46, so the pages, pictures and tools that read links say "no access" there. Off, which is the default and what the local hub and `graview preview` use, nothing changes: such an app reads as an address with no app. An address with no app answers none either way.
  
  Compatibility: new and optional; a host that does not set `tellsDenied` sees no change.
- @graview/core@0.3.1
  - @graview/ship@0.3.1
  - @graview/tools@0.3.1

## 0.3.0

### Patch Changes

- 94e51d4: Security and reliability fixes for links between apps. A far change is read as whoever wrote the link: each seat that put a link to a record in another app into a relation is the one that record is read as when it changes there, for as long as that link stays, whoever edits the relation's other links, and the linking app's history says the change on the records whose link that seat wrote, naming only the fields they may see there. A store says which apps its values link, `@*` values included, with the kinds there and who wrote each link (`linkedAppsOf`, `watchLinkedApps`, `linkWriterOf` on `@graview/core/linked`), kept as the values change and across a compaction, so a host's index of who links whom never scans values. A host's check of a link is handed the writing seat, the record and the relation, and may answer later: `askLinks` (`@graview/core/linked`) awaits every answer and `applyChecked` applies once they are in; a served change waits for them before it takes its turn, and changes that wait land in the order they came; an answer not in within ten seconds refuses the link. A walk one step on in another app that can't be made (no such relation, a start not there for the seat) answers `walkable: false`, and the universe's reader answers null for it, apart from a walk that reached nothing. A workflow's act in another app that does not answer in time is unknown, held back and never said refused, and carries a key so it is made there at most once, however late or often it arrives.
  
  Compatibility: ops, stored records, the declaration and derived tools are unchanged; a checkpoint now keeps who wrote each link to another app. `StoreOptions.refusesLinkTo` is `(link: LinkWrite) => string | undefined | Promise<string | undefined>`, handed `{ ref, writer, by, record, relation }` (`by`, the id the link is kept as written by: the person, for an agent or a workflow acting for one) where it was handed the far record alone, and asked once per writer, relation and far record in a change; `personalLinkRefusal` answers that shape. A check that answers with a promise is awaited by `applyChecked(store, calls, options)`, or by `askLinks(store, calls, options)` whose answers are handed to `applyAll` as `ApplyOptions.links` (both on `@graview/core/linked`, with `checksLinks(store)` saying whether there is anything to await); `apply` and `applyAll` without them refuse a link whose answer is not in, so a change that cannot wait (a workflow's step in its own app, a suggestion accepted, the app's own actor) needs the check to answer at once where it can, with a promise only on a miss. `LinkedChange` (`recordLinkedChange`) requires `writer`, and keeps the change only on records whose link that seat wrote; a link seeded with no op has no writer and is told nothing. `linkWriterOf(store, id, relation, value?)` names a link's writer. In `@graview/hub/runtime`: `UniverseHost.linkerSeat(linking)` is gone, replaced by `writerSeat(linking, writer)`; `Linker` requires `writers` (at most `MOST_WRITERS`, 25, read per burst); `LinkedNotice.reader` is `LinkedNotice.writer`; `readForLinks(host, linking, writer, refs)` takes the writer; `LinkedAnswer` may say `walkable: false`; `FarWrite` requires `key` (drawn per run, unguessable), and `actInApp` is async, makes an apply once per key (its batch is `far:<key>`), refuses an apply with no key, and awaits the store's link check. A key is one act of one run: it is remembered while its batch is in the log (not behind a compaction's horizon), a later run's same change is a new act, and a suggestion is made once by what it means, as before. In `@graview/tools/workflows`, `FarActAnswer` and a run's `FarWrite.as` may be `"unknown"`. What Graview Cloud does: index linkers from the linking room's `watchLinkedApps` (writers included) and implement `writerSeat` in place of `linkerSeat`; hand `recordLinkedChange` the notice's `writer`, and keep each notice's reading for rules by far record and writer, judging a record's rules with its own link writer's reading; pass the writer to `readForLinks`; make `refusesLinkTo` judge the writer (`by`), answering at once from what it knows and with a promise only on a miss, and apply a seat's calls through `askLinks`/`applyChecked`; carry `FarWrite.key` to the room's door and keep a key made once there (or answer through `actInApp`); read `walkable: false` as no such relation.
- 94e51d4: Format 2: a kind's lists and the lenses are one list of views. A document says every place the app shows in `views.items`, in order: each kind's list (`{ "id": "tasks", "of": "task", "draws": "list", "options": { "filters": [...], "sort": ..., "group": ... } }`) and each picture (`{ "id": "the-week", "title": "The week", "of": "task", "draws": "calendar", "options": { "range": "week" } }`), a blocks place (`"draws": "blocks"`) or a host's view (`"draws": "view:<name>"`). An item's `id` is its address word, `/places/<id>`, and stays when it is retitled; `aliases` keep an older address landing on it. `pages.order`, `primary`, `first` and `hide` name views by id. In code the same list is `defineApp({ viewItems })`, and `appViews(app)` is the ordered list a nav reads, every kind's list said or derived. `upgradeDocument` gains its first step, from format 1 to 2: each titled lens becomes an item at the address it had, `pages.lists` becomes each kind's list item, a blocks lens that only listed a kind folds into that kind's list and a second lens of the same picture into the first (each answering its old address), and `pages.scene` and `pages.pages` go. Every example app's format-1 declaration upgrades with nothing lost. The edits that make, change and hide lenses act on `views.items`: `add-lens` writes an item (an `id` may be given), `set-lens-hidden`, `set-lens-export` and `set-lens-roles` set a view's or a kind's list's, and `arrange-pages` writes a list's filters, sort, group and what it opens as onto its list item. The example apps, the starters, the scaffold and the skills are written in format 2.
  
  Compatibility: breaking for a host that writes documents or declares lenses in code. A format-2 document that still says `pages.lists`, a lens with a `title`, `pages.scene` or `pages.pages` is refused (`pages-lists-moved`, `lens-is-a-view`, `pages-switch-gone`), as is a kind called `items`, where the views now are (`kind-name-reserved`: rename the kind), and `arrange-pages` no longer takes `scene`, `pages` or `overview`. A stored format-1 document still opens unmigrated: `compileDocument` upgrades it in memory and writes nothing back. To migrate an app, call `upgradeDocument(stored)` from `@graview/core/document` and keep the `document` it returns as one new version authored by the system; it is pure and idempotent, and a format-2 document comes back unchanged. `editDocument` upgrades the document it is handed, so its result is format 2, and says so with `upgraded: 1` and a first sentence in `said`: persist that result as you persist any edit. A document builder writes `views.items` instead of titled `lenses` and `pages.lists`, and names views by id in `pages`. In code, `GraviewApp.viewItems` replaces titled `lenses` and `pages.lists` (`LensDeclaration` has no `title`, `on`, `hidden` or `create`; `PagesArrangement` has no `lists`, `scene` or `pages`); `listSeenBy` and `listRolesOf` take the view items; a view registry's `arrange(pages, items)` takes them as its second argument; `placesFromViews` lost its `scene` option; `sceneTitle()` and `pagesTitle()` are the constants `SCENE_TITLE` and `PAGES_TITLE`. `capabilities().documentFormats` names `graview-document@1` and `graview-document@2`.
- d031716: Security and reliability fixes for plans and acts across apps. A plan's part carries its own key, its plan's and its part's, the same on every try: a part whose app answered after the deadline is said unknown, never failed, and stays pending; a part whose status the Graverse app did not keep is carried again, and the next apply finds what landed by its key, with the batch it made, and makes nothing twice. Taking back a plan's part takes back only what that plan's part made there, and a part waiting in its app's Suggested tray is withdrawn from it. A Graverse call reads and changes only within the apps its host says it reaches, says how many kept things it left out, and is admitted once however much it reads. A workflow step that says a key for its change keys its act in another app by the step and the change it answers, so a retried run of one change is made there once and every later change is made, a value set back to an earlier one included; a far act's key is remembered past a compaction; a far suggestion is kept under its key too; and the `far:` batches are a far act's door's alone.
  
  Compatibility: ops, the declaration, the wire and derived tool names and input schemas are unchanged; a checkpoint now keeps each `far:` batch behind it (`Epoch.far`, `KeptFar`). In `@graview/core`: a change's `batch` (`applyAll`, `applyPrimitives`, `undo`, `setEnabledModules`, a host's `append`) may not begin `far:`, refused with a `GraphError`, and a far batch already made is never joined; a seat is not served `Epoch.far`; a far act's door names its batch through `ApplyOptions[FAR_BATCH]` and `SuggestOptions[FAR_BATCH]`, and reads what a key made with `farMade(store, batch)` (`FAR_BATCH`, `isFarBatch`, `farMade` on `@graview/core/linked`). In `@graview/hub/runtime`: `actInApp` answers a key already made, applied or suggested, with what it came to (refused where another author, or the same author for another person, made it), keeps a suggestion under `far:<key>` and answers `{ as: "suggested", op, batch }`; `FarWrite.undo` takes back only batches a keyed write made there by the same author for the same person, withdrawing a suggestion among them, and refuses any other; a keyed suggestion a person since accepted is answered applied, one declined refused; an undo of a batch already taken back answers applied and takes nothing back again; a workflow's far act whose step says `lineage.key` is keyed `wf.<digest>` of the source app, the person it runs for, the workflow, the step, that key and the change it answers. In `@graview/tools/workflows`, `FarActCall.source` (and `FarStepChange.source`) names that change: the last op that wrote the record the step runs over, or the run's window (`since:<seq>`), which a retry of the run reads again. The Graverse: `partKey(plan, part)`; `Planned.previews[].would` is `Carried` (`FarWritten | Refused | Unknown`, `{ as: "unknown", error }`); a timed-out part stays `pending`; `undoPlanPart` takes back a `suggested` part that kept its batch; every Graverse function takes `GraverseOptions` (`{ within }`) last, `Kept.left` counts what was left out, and `graverseTools` and `universeTools` take `within(call)`; `universeLinkedRecords(host, seat, admitted?)` and `FindOptions.admitted` read under an admission already given (a Graverse call's reads and its saved search's find are held to its `graverse` admission and limits, not their own `linked` and `find` ones), and `FindOptions.within` asks only those apps. What Graview Cloud does: carry `FarWrite.key` for a plan's part and a suggestion to the room's door as it does a workflow's, keeping a suggestion under its key too, and answer `FarWrite.undo` through `actInApp` or with the same rule; read `unknown` from a part; pass the chat's apps as `within` to `graverseTools` or `universeTools`, where its wrapper counting the Graverse's admissions per tool call can go.
- 94e51d4: One menu at the top right, in place of the app menu and the person's menu (HQ feature:f-one-menu-top-right). The bar had two: a chevron beside the app's name that held the scene and the pages, History, a host's rows and the scheme, and the person's letter at the right end that held who you are, a host's own actions, the keeper's ways in, the seats and your settings. Now the bar's right end has one control — the host's mark where the host gives one, else the person — and its menu reads from the nearest thing to the farthest: search first, then This app (its logo and name; the scene and the pages, History, the host's rows about the app, the scheme, the keeper's ways in, the reader's settings), This workspace (the host's rows), and Global (headed by the host's mark: who you are and the seats, then the host's rows, Sign out among them). A section with no rows is not drawn, and the app's name on the left only names the app. What is typed in the menu's search goes to the bar's own Find for this app, never a second search; a host's `search` takes the same words beyond the app. On a phone the same menu opens as a sheet. The control is named for what the menu holds ("Graview Cloud — menu: search, Homeflow, Okafor household and Graview Cloud"), the keyboard lands in the search when it opens, each section is a group a screen reader names by its head, and Escape gives the keyboard back. `OneMenu` stands the whole menu on a host's own bar, as the desk's does, and `menuSections` says which sections a menu draws.
  
  Held by a test of the sections a host hands (`the-one-menu-holds-a-hosts-sections-in-order`) and of a host's rows across them (`a-hosts-rows-are-in-the-one-menus-sections`), and in a browser by `verify chrome` (`oneMenuAtTheTopRightHoldsSearchThenThisAppThisWorkspaceAndGlobal` at a desk's, a tablet's and a phone's width: one control at the bar's end, no second menu, the keyboard in its search first, the sections in order) and `verify screen-reader`.
  
  Compatibility: the JavaScript API — a host's `appMenu` (`AppMenuRow[]`) and `hostActions` (`HostAction[]`) become one `menu: BarMenu` — `{ mark?, search?, app?, workspace?, global? }`, each section `{ label?, rows: MenuRow[] }`, each row `{ label, icon?, href?, target?, onSelect? }`, `mark` `{ icon, label }` and `search` `{ label, onSearch(words) }` — on `mount`, `<Embed>`, the pages' `mount`, `PagesApp`'s `PageContext` and the `Shell`; put rows about the app under `app`, the workspace's under `workspace`, and the person's (account settings, Sign out) under `global`. `handle.setAppMenu` and `handle.setHostActions` become `handle.setMenu`. The person's menu is folded into the one menu's Global: `Profile` and `HostAction` are no longer exported from `@graview/primitives`, and a host's own bar draws `OneMenu` instead. The menu's control is the host's `menu.mark` where given, at the bar's right end, and `[data-testid="app-menu-open"]` for every menu: `profile-button`, `[data-testid="profile"]` and `host-action` are gone (a host's rows are `app-menu-row`), and the `profile` popover leaves `POPOVERS`. Ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged.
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
  - @graview/ship@0.3.0

## 0.2.46

### Patch Changes

- 7e951d3: Security and reliability fixes.
  
  Compatibility: what breaks for a host — `seatMark` now takes the app's secret, `seatMark(me, secret)`; pass `StoreOptions.seatMarks: (me) => seatMark(me, secret)` with a secret the host keeps. Called without one, it throws. `openStore` keeps the secret in the store's meta (`idSecret`) where its adapter keeps meta; a store given no `seatMarks` draws one of its own each time it opens, and in development (`NODE_ENV` neither `production` nor `test`) says so once. The suffix on the ids a limited seat's acts mint is now worked out per app, so new ids end differently than before; ids already kept are unchanged and nothing reads the suffix. An id minted before the upgrade and sent afterwards, from a page left open across it or an offline queue, is refused and must be sent again without an id. `Store.seatMarkOf(seat)` says it, and `/graview/state` hands a page its seat's own as `mark`, which a client before it ignores. A view and another app are told who made and touched a record, and a value worked out from them, as a person's record or a word (`valuesSaid` is new). Adds `NO_SEAT`, `MOST_BOUNDS` and `seatKeyOf` on `@graview/core`. The local hub and a preview answer an app the viewer may not open as an address with no app (`null`, a search nothing); `UniverseHost.appAt` answering a Refused is read the same way. Ops, stored formats and the declaration are unchanged.
- Updated dependencies [1ca1cc1]
- Updated dependencies [7e951d3]
  - @graview/core@0.2.46
  - @graview/ship@0.2.46
  - @graview/tools@0.2.46

## 0.2.45

### Patch Changes

- a40a8c0: A field can reference any record in any app, and a shared app cannot point at a personal one (FR-246). A relation whose one target is `@*` — `"bookmarks": { "to": ["@*"], "cardinality": "many" }`, or `linkedRecordField("@*")` in TypeScript — keeps each record named whole, the app's address, the kind and the id: `"@nick/house/house:h1"` (`linkedKeyOf`, read back by `parseLinkedKey`, a well-formed address only). It is read through the host's `LinkedRecords` as the viewer like any linked record, so a record the viewer may not see reads as no record and an app they may not open as "linked record (no access)"; it is drawn on a record's page and card, walked by name, set by the record's own edit, kept in history when the far record changes, and said in `describe_app` and the edit's tool schema, which carries the value's pattern. The picker first asks which app's kind to look in, and `find_linked` takes it as `in`. `@*` stands alone in a relation (`linked-any-alone`).
  
  An app in a repository travels with it; one outside any, like the Graverse app in `~/.graview/graverse/`, is this machine's alone, and a link from the first to the second breaks for everyone else. The declaration cannot know where apps live, so the local hub's registry says (`@graview/hub/places`, `appPlacesFor`): `graview check` refuses a shared app's relation to a personal app's kind (`linked-personal`), and `graview serve`, `graview preview` and the hub hand their store `refusesLinkTo`, so an act that links a record of a personal app from a shared one is refused in words. A host of its own judges the same with `personalLinks` and `personalLinkRefusal` from `@graview/core/check`. The graview-linked-records skill says how. `capabilities().shipped` gains FR-246.
  
  Compatibility: the declaration gains `"to": ["@*"]` and the store's options `refusesLinkTo`; a relation to one app's kinds keeps its `kind:id` values, its schema and its words. `LinkedRelation.address` is `"*"` and its `kinds` empty for a relation to any app, so a host that reads a relation's address should read `isAnyRecordRelation` first. `@graview/hub` gains the `./places` entry. Ops, stored formats and the wire are unchanged.
- a746c6f: A seat can be served bounded by another seat's sight, so an owner can view the app as a member without being shown what is kept from the owner. A host hands the member's principal with `boundBy` set to the owner's, and that seat is served only what both see: a record when both seats see it, a field kept when either seat keeps it, and a field naming a record either may not see cleared, or the record withheld where it cannot be without it. Every surface a seat is served by holds to it as the app moves: the graph and the snapshot, the log, an act's answer, the problems and the findings, Find and a name, who made and touched a record, the seat bindings, what a view is told is kept from it, another app's linked records, the live socket, a poll, the state and the export, and what the hub says of the app's shape. The bounded view is kept apart from the member's own, runs no act, proposes none, keeps or reads none of the member's subscriptions, tellings or views, and is shown to nobody as somebody here. Whether anything the member alone would see was left out is said yes or no and nothing more: `leftOut(store, principal)` on the host, `leftOut: true` on the wire, and `servedLeftOut(store)` on the page.
  
  Compatibility: adds `Principal.boundBy`, which a host sets on the principal its `seatOf` returns; a principal without it is served as before. A host's `seatKey` is not asked for a bounded seat's socket, which keeps the principal itself. Adds `leftOut` on `@graview/core/seat`, `servedLeftOut`, `isBounded`, `seatsOf` and `unbounded` on `@graview/core`, `LinkedViewer.boundBy`, the `x-graview-within` and `x-graview-for-within` seat headers a host that trusts seat headers reads, and an optional `leftOut` on the live protocol's welcome, state and `ops` messages and on a poll's answer, which a client before it ignores. Ops, stored formats and the declaration are unchanged.
- 75f4276: Every list of acts now agrees for a seat no room admits: a role's shape, a view's acts, the agent's tools and the acts the hub's route offers each leave out posting, editing and removing a message, and the store answers such a seat's edit or removal by saying no room is open to it. A seat one room admits keeps all three. An app that declares no room, on a host that adds its rooms (`talk`), now names `post-message` among its shape's acts and says `rooms: true`, since `shapeOf` reads both with the host's rooms, and the hub's route finds the host's room acts the same way. `SHAPE` moves to 4, so a kept shape is rebuilt.
  
  Compatibility: an agent's tool list for a seat no room admits has no message acts; every other seat's tools are unchanged. Ops, stored formats, the wire and the declaration are unchanged. A shape kept at `SHAPE` 3 reads as stale and is rebuilt.
- 366b5b1: What a person keeps across apps is an app of its own, and a change to several apps is a plan applied app by app (FR-247). The Graverse app is an ordinary Graview app at `@me/graverse`, kept in `~/.graview/graverse/`, outside any repository, and made and registered by the hub the first time something is kept (`GRAVERSE_DOCUMENT`, `GRAVERSE_KINDS`). Its kinds are a bookmark (any record in any app, through an `@*` reference, gathered in collections), a collection, a saved search, a link (two records of any apps and what joins them), a plan and a plan's part. `@graview/hub/runtime` keeps and reads it over any `UniverseHost`: `keptIn` says what is kept, each record read as the seat, there, gone or not theirs to see, and `bookmarkRecord`, `makeCollection`, `saveSearch`, `runSavedSearch` (which runs `findEverywhere` again and counts what it found), `linkRecords` and `forgetKept` change it. A find across every app leaves the Graverse app out unless `app:` names it, so a bookmark is not found beside its record.
  
  A plan (`planChange`) is a list of parts, one app's acts each, previewed in each app and kept before anything changes. `applyPlan` applies the parts in order, each as one batch of that app's own acts through the host's `act` door as that app's seat, applied where the seat may change it and suggested where it may not, and marks each part done, suggested, failed or pending as it goes, keeping each applied batch on the part. It stops at the first part that fails, in that app's words, and applying it again resumes from there. `undoPlanPart` takes back one app's part, or every part in turn, through the store's own undo. Cleanup is planned the same way: `planMerge` merges duplicates into the record that stays, `planBulkEdit` sets fields on chosen records, and `planMove` makes a kind's records, or the ones chosen, in another app with the same ids, sets the originals aside and repoints what the Graverse kept to them; the target must already declare the kind. `graverseTools` gives an agent all of it as thirteen tools, and `universeTools(…, { graverse: true })` adds them after the universe's three; the local hub's MCP endpoint serves them, and the Graverse page asks them at `POST /universe/graverse`.
  
  The Graverse page bookmarks a found record with a press, saves a find and runs a saved one again, lists what is kept under "Kept across apps", and lets a person choose results to link, merge, edit together or move to another app as a plan they apply, resume after a failure and take back one app's part of; the part that draws it is fetched once the page is up. The local hub changes only an app it opened itself with a store of its own, and says why it will not change one another process holds or one that is only a seed. The graview-linked-records skill says how. `capabilities().shipped` gains FR-247.
  
  Compatibility: every new `UniverseHost` member is optional. A host carries the Graverse app by implementing `graverse(seat, { make })` (the seat's Graverse app's address, made where `make` is true, a `Refused`, or null where there is none yet), its `act` door honoring a `FarWrite`'s `also` (more acts in the same batch, all or none) and `undo` (batches to take back instead of acting) and answering `FarWritten.batch` for what it applied, and by serving `graverseTools`. `UniverseCall` gains `graverse`. `actInApp` accepts a write `via` `plan:<id>` and `graverse`. `UniverseToolDefinition.name` names the Graverse's tools and `readOnly` is a `boolean`. A local hub's MCP `tools/list` now lists the Graverse's tools after `route`.
- 1ed174f: The universe's host interface now carries what an app does with other apps, so a host of many apps answers links, far changes and workflows that reach another app through it. A seat may be a reader outside a universe — a signed-out visitor, a session minted on one app's own domain, or a linking app's owner read for by the host's own process (`via: "system"`) — admitted to `linked` or the new `far` call and refused the rest. `UniverseHost.appAt` finds an app by its address, an app the reader's door opens that no reach lists; a link reads through it where the host gives it. The `linked` question searches the far app with core's search as the seat is served it, every field it may read and never an archived record, and reads many records at once (`refs`, at most `MOST_READ`, answered in `records`), which `universeLinkedRecords(…).resolveMany` asks once per app. `tellLinkers` says a far change to each app that links it, read as that app's reader and naming only the fields they may see, and `readForLinks` reads the far records a link just set names. `universeFarApps` answers a workflow's `FarApps` over any host: the app's acts as the seat is offered them (the new `acts` question), applied where it consents, suggested where it does not, denied in the host's words, each act a step of the plan, and `actInApp` runs one at the door of a store a host holds. Route still offers an act that would change something before one that would change nothing, and judges "would change nothing" only on fields the asking seat is served. Core's `linkedRecordsOver` finds with the same search, through the new `findLinkedRecords`.
  
  Compatibility: every new `UniverseHost` member is optional, so a host that implements none answers as before. A host carries cross-app work by implementing `appAt(seat, address)` (a `ReachedApp`, a `Refused` that reads as denied, or null), `mayChange`, `act(seat, address, principal, write, signal)` carrying a `FarWrite` to the app's door and answering a `FarWritten`, and, for notices, `linkers`, `linkerSeat` and `tell`; and its far end answers the `acts` question and `linked` with `refs` through `answerInApp`. A host calls `universeLinkedRecords`, `tellLinkers`, `readForLinks` and `universeFarApps`. `UniverseCall` gains `far`. A link's search now ranks as the far app's own search and matches any field the viewer may read, so it can find records it did not before, and leaves archived ones out.
- Updated dependencies [a40a8c0]
- Updated dependencies [a746c6f]
- Updated dependencies [75f4276]
- Updated dependencies [ab97581]
- Updated dependencies [0bf13ff]
- Updated dependencies [366b5b1]
- Updated dependencies [1ed174f]
- Updated dependencies [7e33c23]
  - @graview/core@0.2.45
  - @graview/tools@0.2.45
  - @graview/ship@0.2.45

## 0.2.44

### Patch Changes

- Updated dependencies [d8a5fc8]
- Updated dependencies [d30c0e1]
  - @graview/core@0.2.44
  - @graview/ship@0.2.44
  - @graview/tools@0.2.44

## 0.2.43

### Patch Changes

- da32055: Security and reliability fixes for the hub's search. The budget of an in-app find (`answerInApp`) is now kept record by record inside the search, so a kind of any size stops where the question's records or time run out, and the answer's `more` names the kinds not reached (`kinds`) and the kind read only in part (`partly`); before, the first kind asked was always read whole. `kind:` in a find everywhere now narrows an app whose shape the host does not keep yet, judged in the app by the kind's name, plural or noun, and `kind:vendor` alone finds every vendor rather than nothing. Core's `search` takes `more`, asked before each record is read, and says where it stopped in `stopped`; `everyRecord` lets a question that names only kinds find their records.
  
  Compatibility: a find question now carries each `kind:` as a condition with the key `kind`, which an in-app end of an earlier version also reads. A kind read only in part is named in `more.partly` and is not asked again by the cursor, since the same budget would stop in the same place.
- Updated dependencies [da32055]
- Updated dependencies [5b9f2f9]
- Updated dependencies [3482a92]
- Updated dependencies [2d892d0]
  - @graview/core@0.2.43
  - @graview/ship@0.2.43
  - @graview/tools@0.2.43

## 0.2.42

### Patch Changes

- 3179389: Every door to a kind's own list keeps to the list's roles (`pages.lists.<kind>.roles`), as the bar and the home already did, so a seat outside them is never sent to "No such kind of thing here." The seat's "go to the tasks", a model's move there, and an ask that narrows the list ("doing tasks") are answered for that seat as for a list the app does not have. The menu about a kind as a whole, from the scene or the bar, offers it no Open, new tab or way to the map, a list page's "Related:" names that list without linking it, and the city's district of that kind says its name and count without opening the list. The hub's in-app end leaves the list's `path` out of its cloud answer for that seat, and a worker view's link to the list goes nowhere for it. Taking a kept lens back out goes home, rather than to a list the seat is not offered. Each door judges the seat with `listSeenBy`; the seat's resolver reads the arrangement from `AskContext.pages` or the turn's `app`, so a host handing places already kept to the seat is judged the same; a record of the kind still opens on its own page wherever its sight shows it.
  
  Compatibility: the hub's cloud answer (`AppCloud.kinds`) now carries `records`, where a kind's records' pages are under the app, on every kind, and `path` only where the seat is offered the kind's list; a host that built a record's address from `path` builds it from `records`. Nothing changes for an app whose lists say no roles.
- 9c0163f: A seat no room admits is no longer told it may post: the acts each role may run in an app's kept shape (`shapeOf`'s `sights`, and so `shapeSeenBy` and `describe_universe`), and the acts a view is handed (a frame view's pushed `acts`, a worker view's `workerViewProps(...).acts`), leave `post-message`, `edit-message` and `remove-message` out for a seat whose roles no room is open to, and keep them for a seat one room admits. `shapeOf` takes the host's `talk` (`{ talk }`), so the rooms a host adds count as the store counts them, and the hub's own route passes its store's.
  
  Compatibility: a role's or a view's list of acts may be shorter by the room acts, for a seat no room admits; a host that adds rooms with `talk` and keeps shapes passes the same `talk` to `shapeOf`, or a role only the host's rooms admit is named no room act; `SHAPE` is 3, so a shape kept before is read as stale (`shapeRead` answers null) and rebuilt once. Nothing else changes for a host.
- Updated dependencies [8cd4847]
- Updated dependencies [6923089]
- Updated dependencies [3179389]
- Updated dependencies [a24d570]
  - @graview/core@0.2.42
  - @graview/tools@0.2.42
  - @graview/ship@0.2.42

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
  - @graview/ship@0.2.41
  - @graview/tools@0.2.41

## 0.2.40

### Patch Changes

- 839ce83: Security and reliability fixes.
  
  Compatibility: `describeApp` asked as a seat may name fewer rooms; a workflow's model step, another app's shape as a run reaches it (`farAppShapeOf`, which takes the seat as an optional third argument) and the hub's route may offer post-message with fewer rooms, or not at all; `@graview/core` adds one export. Nothing else changes for a host.
- Updated dependencies [c09b726]
- Updated dependencies [c90ff05]
- Updated dependencies [839ce83]
  - @graview/core@0.2.40
  - @graview/tools@0.2.40
  - @graview/ship@0.2.40

## 0.2.39

### Patch Changes

- Updated dependencies [5ce991a]
- Updated dependencies [004dff0]
- Updated dependencies [8869ed0]
- Updated dependencies [6a062a3]
  - @graview/core@0.2.39
  - @graview/ship@0.2.39
  - @graview/tools@0.2.39

## 0.2.38

### Patch Changes

- Updated dependencies [ba159cf]
- Updated dependencies [d089d62]
- Updated dependencies [017e9cd]
- Updated dependencies [7737eac]
- Updated dependencies [4c3b66a]
- Updated dependencies [14e7cfe]
  - @graview/core@0.2.38
  - @graview/tools@0.2.38
  - @graview/ship@0.2.38

## 0.2.37

### Patch Changes

- Updated dependencies [d04e0e3]
- Updated dependencies [d12fa45]
- Updated dependencies [d1d88b6]
  - @graview/core@0.2.37
  - @graview/ship@0.2.37
  - @graview/tools@0.2.37

## 0.2.36

### Patch Changes

- Updated dependencies [aa141b4]
- Updated dependencies [0b1e0d7]
  - @graview/core@0.2.36
  - @graview/ship@0.2.36
  - @graview/tools@0.2.36

## 0.2.35

### Patch Changes

- df98ac7: A worker view reads a record linked in another app, and a computed value walks on from it inside that app, as whoever is looking. A departure in an HR app whose `person` links a person in an Org app (`"to": ["@nick/en-dash-org/person"]`) used to hand its view only the kept id (`"person:person-nick"`): the manifest could not name the relation in `reads.edges`, a computed value through it (`who = person.name`) came through empty in the view because the view's values were worked out without the page's reader, and `out()`/`in()` could not walk on from the person, so the departure could not list what that person owns. Now:
  
  - A view's manifest names a relation to another app's kind in `reads.edges` as it names one of its own, and the host hands each linked record beside the view's records: an edge to it (`to: "@nick/en-dash-org/person:person-nick"`) and `props.linked[to]`, the record as its own app told the viewer (`label`, `describe`, `fields`, `href`, `app`) or `{ denied: true }` / `{ unread: true }` in its place. `graview.linked(node, "person")` reads them from a record. The page hands the view its reader for the seat it sits in (`MountWorkerViewOptions.linked`, `WorkerViewPropsInput.linked`, `RunWorkerViewHeadlessOptions.linked`), and the computed values a view is handed walk the link through it. A frame view is handed none, and `checkFrameView` says so.
  - `in(person, 'owner')`, `out(…)` and a set made of them walk on from a far record inside its own app, through the host's new `LinkedRecords.walk({ from, direction, relation }, viewer)`, at most `MOST_WALKED` (200) records a walk, each as the viewer may see it there. `linkedReads` asks each walk once and answers it at once (`LinkedReader.walk`, `askWalk`); `linkedRecordsOver` walks the stores it holds, and `walkLinkedRecord` on `@graview/core/linked` is one step on a store, as a viewer. A relation a walk from a link names is the far app's, so the checker no longer refuses it (`computed-edge`, `rule-edge`); a host that cannot walk reads the walk as nothing.
  - On this machine, `graview preview` reads the far app through the local hub as its person: the page asks its own server at `/graview/linked` (`linkedRecordsAt` on `@graview/ship/browser`), which asks the hub's new `POST /universe/linked` with the hub's key (`universeLinkedRecords(...).walk`, the `linked` question's `walk`). The server answers only the seat the page sits in, and only of an app this app's relations go to; a preview run with `--as` or `--roles`, or on a host whose seat headers anyone may send, is told the far app is not open to it, never read as the hub's person. `LinkedReads.viewer` says whom a reader reads as, and a view is handed the page's reader only when that is its own seat; one handed none reads every link as not read. `@graview/ship`'s runtime entry carries the door's question (`linkedQuestionOf`, `LINKED_DOOR_PATH`, `HUB_LINKED_PATH`) for a host that answers it. The `graview-linked-records` skill teaches reading the link in a view and walking on from it. Held by unit tests of core (`a-walk-goes-on-from-a-linked-record-in-its-own-app`) and the guest (`a-view-reads-a-linked-record-in-another-app-as-its-seat`), and the `linked-apps` harness, two apps under `graview serve --hub` and `graview preview`.
  
  Compatibility: additive. The wire: `GuestProps.linked` and the `GuestLinked` type are new, and a view's props carry an edge per linked record of a relation it reads; the universe's `linked` question takes an optional `walk`, which an app on an earlier version answers with no records. The declaration and check finding codes: a document that walks a relation of the far app from a link (`in(person, 'owner')`) now compiles where it was refused by `computed-edge` or `rule-edge`; nothing that compiled stops compiling. `ExprShape.farEdges` is new. The JavaScript API: `LinkedReader` may carry `walk`, `LinkedRecords.walk` is optional, and `ComputedOn` takes the viewer's reader as a third argument.
- 198106f: An act's check says when it would change nothing, and each act says whether it loses nothing. `mayRun` and `mayRunEach` (`@graview/core/seat`) answer `unchanged`, with a sentence, for a call that would change no value a record holds, or whose fixed values (`sets`) already hold on its record and would only stamp again a time it already holds: "Decline" on a vendor already declined says `"Decline" would change nothing: Bloom & Co's status is already declined.` Before, it was `allowed`. A refusal is still `refused`. Each act now says `losesNothing`: no record removed, no link severed or replaced, not destructive, and no value a person typed written over (a choice, a yes or no, a time the act stamps and a record it makes lose nothing). A document's act has it worked out, and its own `"losesNothing"` overrides it; a code act says it, as it says `destructive`. The derived acts for a kind and its links say it too: archive, bring back, leave alone and a link made where the relation holds many lose nothing, and edit, remove, merge and unlink do. Each act's tool on the agent surface carries it (`ToolDefinition.losesNothing`), and `describeApp` lists the declared acts that lose nothing. `graview check` warns `act-loses-nothing` where an act says it loses nothing and removes, severs, replaces a link, is destructive or writes over a typed value, naming which. A document act's time stamps are said as `stamps`. A hub's route picks an act that would change something before one that would change nothing.
  
  Compatibility: additive. `MayRunAnswer` gains `{ answer: "unchanged", message }`, with no `rule` or `reason`: a host that offered an act on `answer === "allowed"` now leaves out one that would change nothing, one that offered on anything but `"refused"` still offers it, and a host whose `switch` on `answer` is exhaustive adds the case before it typechecks. A document act may say `"losesNothing"`, and the new finding `act-loses-nothing` is a warning, so a declaration that compiled still compiles. `ToolDefinition.losesNothing` is new on act tools, so the surface's hash moves once for every app. A host's one-tap filter reads `losesNothing === true` on the act or its tool, and `mayRun`'s `unchanged`.
- Updated dependencies [1f4ccbe]
- Updated dependencies [c806daa]
- Updated dependencies [df98ac7]
- Updated dependencies [198106f]
- Updated dependencies [fa54a79]
  - @graview/core@0.2.35
  - @graview/ship@0.2.35
  - @graview/tools@0.2.35

## 0.2.34

### Patch Changes

- Updated dependencies [101e757]
- Updated dependencies [5d885b6]
  - @graview/core@0.2.34
  - @graview/ship@0.2.34
  - @graview/tools@0.2.34

## 0.2.33

### Patch Changes

- Updated dependencies [3b6f5f4]
  - @graview/core@0.2.33
  - @graview/ship@0.2.33
  - @graview/tools@0.2.33

## 0.2.32

### Patch Changes

- 518be1b: What core and the hub return crosses a Workers RPC call again. 0.2.30 kept tables of names with no prototype, so a kind, a field or a role called `constructor` or `toString` is read as a name, and some of those tables reached what a host is handed: the document `editDocument`, `compileDocument`, `compileDocumentWithoutCheck`, `readDocument`, `appFrom` and `toDocument` return, the compiled app `serializeCompiled` makes, and the hub's `answerFacts` counts, `shapeOf` and `shapeSeenBy`. A Cloudflare Durable Object's RPC call copies only objects whose prototype is Object's, so Graview Cloud could no longer hand an app room's facts back to the hub or a document to `room.reload`. Now every one of them is plain data, the tables inside are still read by name, and so are the unread counts by room (`unreadFor`), the choice words (`choiceWords`) and who wrote each field (`writersBehind`); `graview check --previous` and the workbench's suggested acts read them by name. Held by unit tests of core (`what-core-hands-out-crosses-a-workers-rpc-call`) and of the hub (`what-the-hub-hands-out-crosses-a-workers-rpc-call`), each of which sends what it is handed through `v8.serialize` and back.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API: a document, a compiled app, facts and a shape are plain objects again, as before 0.2.30; a host that reads one of their tables by a name it did not get from the table itself reads it as its own property (`Object.hasOwn`), since a plain object answers `constructor` and `toString` whether it holds them or not.
- Updated dependencies [b0557e0]
- Updated dependencies [c5aca39]
- Updated dependencies [518be1b]
- Updated dependencies [518be1b]
  - @graview/core@0.2.32
  - @graview/ship@0.2.32
  - @graview/tools@0.2.32

## 0.2.31

### Patch Changes

- d3defef: A place and a view say which roles see them, a change to who may do and see what says which views it breaks, and a deck drawn as a view presents full screen. A view attached to a kind a seat could see was drawn for that seat, so a client-facing app showed its clients the views written for its team unless each view blanked itself in its own code. A declared lens and a view's manifest (a script view's and a frame view's) now take `roles`, the roles drawn it, `"visitor"` among them for somebody who never joined: a seat holding none of them is not drawn it, is not offered it in the bar, the gallery, Find or the home, and is told nothing of it; an address that names it lands as one the app does not have, and what the kind drew before stands in a view's place. It holds on the pages, the scene and an embed's picture face (the registry a seat is drawn, `viewsSeenBy`), on the static page (`renderPlace`, `renderSite`), in `describe_place` and in what the hub says of an app's places, and `placesOf` lists for one seat where it is handed a `principal`. The `add-lens` edit takes `roles`. `graview check` refuses a roles list naming a role the app does not declare (`place-role-undeclared`, `place-roles-shape`), as `add-lens` does, and a host refuses such a view's manifest. A change to the policy or the people, edited with the host's views handed (`editDocument`, `composeAppChange`), says in its preview each view by name that loses an act it calls or a kind it reads, and for which roles (`policyBreaks`); the checker handed the host's views (`checkApp(app, { views })`) says a view whose act no seat it is drawn for may run (`view-act-refused`) or whose kind none is shown (`view-kind-unseen`), and `viewsRefusedByPolicy` and `viewsPolicyBreaks` (`@graview/core/revisions`) say the same to a host. A view whose manifest says `present: true` opens its place full screen, over the bar and the place's chrome, one slide at a time, each element it marks `data-slide`: ArrowRight, ArrowDown and PageDown step on, ArrowLeft, ArrowUp and PageUp back, Home and End to the ends, and Escape leaves with the keyboard on Present, which opens it again; the keyboard on something in a slide stepped away from goes to the deck. Held by unit tests of the core and the pages (`places-and-views-said-by-role`, `a-seat-is-drawn-only-the-places-and-views-its-role-sees`, `a-policy-change-names-the-views-it-breaks`) and by `verify-present` (`aViewPresentsFullScreenAndStepsWithTheKeys`, `aViewSaidForARoleIsDrawnOnlyForIt`). A hosted page carries 3.1 KB more up front (2,866 / 1,000 B minified and gzipped, measured against main), and 3.2 KB more handed a compiled app (2,968 / 1,034 B).
  
  Compatibility: additive. A lens's `roles`, a view manifest's `roles` and `present`, `ViewMeta.roles` and the `roles` a registration, a place, a home and a `HostView` carry are new, in the declaration and the document format; without them every seat is drawn what it was. `seesByRole`, `viewsSeenBy`, `roleSeatKey`, `declaredRolesOf`, `rolesListFindings` and `VISITOR_SEAT` are new on `@graview/core`, `placeRolesFindings` on `/check`, `viewsRefusedByPolicy` and `viewsPolicyBreaks` on `/revisions`; `placesOf` takes a `principal`, `composeAppChange` takes `views`, an edit's outcome may carry `policyBreaks`, and a place in a hub's kept shape may carry `roles`. Four check finding codes are new. The wire, stored formats, ops and primitives, and derived tool names and input schemas are unchanged.
- Updated dependencies [d3defef]
  - @graview/core@0.2.31
  - @graview/tools@0.2.31
  - @graview/ship@0.2.31

## 0.2.30

### Patch Changes

- cebdb2d: Security and reliability fixes: a kind named like `constructor` no longer breaks route and describe_universe. A kind, a role or a place may be called `constructor`, `toString` or `valueOf` (a league's record book keeps its F1 constructors as a kind named `constructor`), and the hub and core now read such a name as a name like any other. Held by unit tests of hub (`kinds-named-like-object-members-work-in-the-hub`) and of core (`names-like-object-members-are-ordinary-names`).
  
  `graview check` refuses `__proto__` as the name of a kind, a field, a role or a place (`proto-name`), in a document and in TypeScript. As a document's already were, a field or a relation declared in TypeScript may not take a name every object already has, like `toString` (`inherited-name`). A hosted page carries 2.0 KB more up front (1,747 / 477 B minified and gzipped, measured against main), and 1.1 KB more handed a compiled app (949 / 235 B).
  
  Compatibility: the declaration and check finding codes — new error codes `proto-name` and `inherited-name`; a document naming `__proto__` is refused, and an app declared in TypeScript with a field or relation named like `toString` no longer checks. Ops and primitives, stored formats, the wire, and derived tool names and input schemas — unchanged.
- Updated dependencies [cebdb2d]
  - @graview/core@0.2.30
  - @graview/tools@0.2.30
  - @graview/ship@0.2.30

## 0.2.29

### Patch Changes

- 08b2b67: A sight can bind the app's owner. A host shows its owners, the seat holding the `owner` role, every record, and sights add up, so a sight that kept a kind to each seat's own kept nothing from the owner: in a gift exchange the organizer who takes part could find every match their agent drew. `owner: "bound"` on a sight holds the owner, and an agent acting for them, to it: on the kinds it names the owner is shown a record only by a sight that says `owner: "bound"`, whatever other sight names them, and never for having made the record. Every other seat reads it as any sight, and the host's own seat (the system) is never bound. It holds wherever sight already does: `sees`, `seenBy`, the served state, `since`, live, the export, Find and search, an agent's tools, the pages, their counts and what a view is told it cannot see. An owner may not act on a record they may not see, as on one that is not there; the host's seat still may. Security and reliability fixes for what a seat is told of changes and records it may not see. `graview check` says for each sight whether the owner is bound: `sight-binds-the-owner` (a note), `sight-owner-exempt` where a sight names the owner and keeps a kind in part but does not bind them (a note for a sight for everybody), and `sight-skips-a-bound-owner` where a sight names the owner on a kind another binds without binding them itself. A document's sight takes `owner: "bound"`, and the studio keeps it. Held by unit tests of the core, ship, tools, pages and studio (`an-owner-bound-by-sight-sees-only-what-it-admits`). With the 0.2.29 batch together, a hosted page carries 1.0 KB more up front (823 / 243 B minified and gzipped, measured against main), the same handed a compiled app.
  
  Compatibility: additive. A sight's `owner` is new, in the declaration and the document format; without it nothing changes. `ownerBoundKinds` and `sightReaches` are new on `@graview/core`. Three check finding codes are new. A withheld op's `reads` and `writes`, and an answer's, keep only the ids its served primitives touch; an answer's `minted` holds no id of a record its seat may not see. The wire, stored formats, ops and primitives, and derived tool names and input schemas are unchanged.
- Updated dependencies [08b2b67]
- Updated dependencies [08b2b67]
- Updated dependencies [08b2b67]
  - @graview/core@0.2.29
  - @graview/ship@0.2.29
  - @graview/tools@0.2.29

## 0.2.28

### Patch Changes

- Updated dependencies [20e04c0]
- Updated dependencies [06fbcb7]
  - @graview/core@0.2.28
  - @graview/ship@0.2.28
  - @graview/tools@0.2.28

## 0.2.27

### Patch Changes

- Updated dependencies [86d3444]
  - @graview/core@0.2.27
  - @graview/ship@0.2.27
  - @graview/tools@0.2.27

## 0.2.26

### Patch Changes

- Updated dependencies [19905a4]
  - @graview/core@0.2.26
  - @graview/ship@0.2.26
  - @graview/tools@0.2.26

## 0.2.25

### Patch Changes

- 658e74e: The facts describe_universe asks each app for now stop on time, and come in a slim entry. Facts used to read their budget only between kinds and always read the first kind whole, and the label sketch hashed every label 64 times over, so one call on a large app could keep its room busy long past the caller's timeout. Now the budget is read inside a kind too, no kind is read past 2,000 records and a sketch takes at most 5,000 distinct labels, each hashed once (`FACTS_MOST`), and `more` says what was left: the kinds not looked through (`kinds`) and the kinds read only in part (`partly`), whose counts are still whole. `@graview/hub/runtime/facts` is the facts question alone (`answerFacts`, `sketchOf`, `sketchAgreement`), reaching none of find, route, may-run or linked; `@graview/hub/runtime/describe` is `describeUniverse` with the describe_universe tool's words (`DESCRIBE_UNIVERSE_TOOL`) and the tool itself (`describeUniverseTool`), reaching neither find nor route. A Cloud host's facts may say when the app was last used (`lastUsed`), and describe_universe says it with the app.
  
  Compatibility: additive. New entries `@graview/hub/runtime/facts` and `@graview/hub/runtime/describe`; new exports `answerFacts`, `FACTS_MOST`, `DESCRIBE_UNIVERSE_TOOL`, `describeUniverseTool` and the type `UniverseToolDefinition`; new optional fields `CloudFacts.lastUsed` and `More.partly`. A sketch is computed differently, so sketches from this version and an earlier one do not agree: a host whose apps answer facts on different versions sees no record overlap between them until both are on this one.
- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
- Updated dependencies [658e74e]
  - @graview/core@0.2.25
  - @graview/ship@0.2.25
  - @graview/tools@0.2.25

## 0.2.24

### Patch Changes

- Updated dependencies [e25a4a5]
- Updated dependencies [e34d509]
- Updated dependencies [e34d509]
  - @graview/core@0.2.24
  - @graview/tools@0.2.24
  - @graview/ship@0.2.24

## 0.2.23

### Patch Changes

- Updated dependencies [55537db]
- Updated dependencies [32b799a]
  - @graview/core@0.2.23
  - @graview/tools@0.2.23
  - @graview/ship@0.2.23

## 0.2.22

### Patch Changes

- 82e116a: The Graverse page shows every app by its folder at the flip of one switch, and an app that declares no address is named by its project in two more layouts. "Show apps by folder", under the find box, shows each app by the name of its project's folder instead of its own name, all at once: in the index, the breadcrumb, the chosen app's detail, the drawing's labels, a search's groups, and "Apps on this machine" (what a scan found too). It changes only what is shown, never an address, works from the keyboard and without WebGL, and is remembered on this machine (`localStorage`, `graverse:names`). The hub hands the page each app's folder: `GET /hub/apps` and a folder looked at or found say `folder`, and the universe's local facts say it as `host.folder`. An app that declares no address keeps being named by its package; two layouts `graview hub add` and `graview hub scan` named by the folder the declaration happens to sit in are now named by their project: in a repository, a declaration anywhere below a folder with a generic name (`src`, `app`, `domain`, `web`, `client`, `frontend`, and now `graview`) of the package it is in is that package's, by its package.json's name or its folder (`pele-dot-wiki/src/footballer/data` lands at `@<owner>/pele-dot-wiki`, not `@<owner>/data`), unless that generic folder holds another app too, when each keeps its own name (`src/kitchen` and `src/garden` are two apps, never one address); and a folder called `graview` is named by the folder above it (`automation-helper/graview` lands at `@<owner>/automation-helper`, not `@<owner>/graview`). A package or declaration folder with a generic name is now named by the first folder above it that is neither generic nor, inside a repository, a folder of projects (`apps`, `packages`), no higher than the repository's top, rather than by the repository's top itself: `tools/app` in a repository is `tools`, and a monorepo's `apps/web` is still the repository's. Held by unit tests of the hub (`an-undeclared-app-is-named-by-its-project`), of the Graverse's labels, an integration test of `GET /hub/apps` and `/universe/describe`, and a new claim in `verify graverse` (`theSwitchShowsEveryAppByItsFolderAndBackFromTheKeyboardRememberedAfterAReloadAndNoAddressChanges`).
  
  Compatibility: the wire — additive: `GET /hub/apps` gains `folder` on each app, `POST /hub/look` and `/hub/scan` gain `folder` on a folder, and `/universe/describe` gains `folder` on a local app's `host`. The JavaScript API is additive: `folderNameOf` and `COLLECTION_FOLDERS` on `@graview/hub`, `folder` on the `ManagedApp`, `FolderLook` and `LocalFacts` shapes of `@graview/hub/runtime`, `byFolder` on `ManageOptions` and `redraw` on `Manage` in `@graview/graverse`. Ops and primitives, stored formats (`hub.json` unchanged), the declaration and check finding codes, and derived tool names and input schemas — unchanged. The address `graview hub add` makes for an app that declares none changes for a declaration below a generic folder of its package in a repository that holds no other app (`<repo>/app/admin` is now `<repo>`, not `admin`), for one in a folder called `graview` or below one, and for a generic folder below a folder of the repository other than its top or a folder of projects (`<repo>/tools/app` is now `tools`, and `<repo>/examples/web` is `examples`, both formerly `<repo>`); apps registered already keep the address the registry holds, and an app that declares its address is unchanged. What Graview Cloud does: nothing; this is the local hub's.
- Updated dependencies [7dea9c3]
  - @graview/core@0.2.22
  - @graview/ship@0.2.22
  - @graview/tools@0.2.22

## 0.2.21

### Patch Changes

- Updated dependencies [af762ed]
- Updated dependencies [41ac5b6]
  - @graview/core@0.2.21
  - @graview/ship@0.2.21
  - @graview/tools@0.2.21

## 0.2.20

### Patch Changes

- 078d3d1: Security and reliability fixes for the universe and for search. Core's `search` takes `everyCondition`, which holds a search to every condition it names, as a question asked of an app (`answerInApp`'s `find`, and so `findEverywhere`) now does.
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`everyCondition` on `search`'s options). With `everyCondition` asked, and in a find asked of an app, a kind that cannot apply every condition the question names is left out; a search box keeps its looser reading. `findEverywhere` no longer asks an app about a field of the records a relation reaches (`with.status`), which no find narrows by: the app is said as one that keeps no such field.
- 078d3d1: The local hub manages its apps from its own page, and finds the Graview apps on this machine. At the end of the Graverse's index, "Apps on this machine" lists each app registered and its checkouts: remove an app or one checkout, or make another checkout current. "Add a folder" looks at a folder first and says the address it lands at before anything is written, with a space to choose for an app that declares none, and, for a second checkout of an app already here, that it is added beside it, or, with no shared history, a box to say it is a copy. "Find Graview apps on this machine" walks the folders a person names (their home folder unless named), six deep, past hidden folders and an explicit list of folders no person's app lives in (`SCAN_SKIPS`: dependencies, build output, `docs`, test fixtures, `tmp`, `Library`), below which it looks only when one is named itself (a folder called `docs`, `fixtures`, `tests` or `tmp` is still looked at as an app itself), following no link and staying on the disk it started on, within a time limit and a count of folders; what it finds arrives as it walks, those not registered first, each added with one press; an app in several checkouts of one repository (its linked worktrees, and clones sharing its history, read from git's own files) is listed once, the repository's own checkout first and the others collapsed beside it, and a checkout named like a walk's or a batch's copy, or in a temporary folder, is marked as looking like a scratch copy, never hidden; and Cancel (or Escape) stops it. A folder is found by its manifests alone: a `package.json` naming a `graview` entry or depending on Graview beside `src/domain/app.ts`, or an `app.json` that is a Graview document, each app of a monorepo listed; the scan reads only those small files and the address and name a declaration's text says, never runs an app's code, and says back only a name, an address, a kind and a folder. Adding, which a person presses for, is what runs a declaration, as `graview hub add` does. `graview hub scan [<folder>…] [--depth <n>] [--add] [--json]` prints the same list, and `--add` registers those not registered, each by its first checkout. The hub answers `POST /hub/look`, `POST /hub/use` and `POST /hub/scan` (lines of JSON as it walks, stopped when the asker hangs up, two at once at most), admitted exactly as its other routes are; `POST /hub/apps` takes a whole path (or one starting at `~`); `GET /hub/apps` also says the home folder, so the page writes folders in it as `~/…`. A browser that opens the hub's bare address without the key is shown a short page saying to run `graview hub open`, and nothing about the hub or its apps; a program that asks for JSON is answered in JSON as before. The panel's body is fetched the first time it is opened, so the Graverse page's first load carries only its head. Held by tests of the scan (its manifests, depth, skipped folders, a repository with two linked worktrees and a clone listed as one app, links, cancel, and a spy that no declaration is ever loaded), of the hub's new routes (refused without the key or from another origin, the keyless page, looking, adding, making current, removing, a scan streamed and stopped), of `graview hub scan`, and by new claims in `verify graverse`.
  
  Compatibility: the wire — additive, with one refusal: `POST /hub/look`, `/hub/use` and `/hub/scan` are new, `GET /hub/apps` gains `home`, a keyless browser request is answered with a page instead of JSON (a request that accepts JSON is answered as before), and `POST /hub/apps` refuses a relative path, which only a caller in the hub's own folder could have meant. Ops and primitives, stored formats (`hub.json` unchanged), the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive: `scanForApps`, `SCAN_SKIPS` (and its `ScanSkip` shape), `lookAtFolder`, `folderAsked` and `folderAddress` on `@graview/hub`; the `FolderLook`, `FoundCheckout`, `ManagedApp` and `ScanEvent` shapes on `@graview/hub/runtime`; `apps`, `look`, `add`, `remove`, `use` and `scan` on the Graverse's `GraverseClient`. What Graview Cloud does: nothing; this is the local hub's.
- 0d78ba1: An app that declares no address is named by its project, not by the folder its declaration sits in. `graview hub add` and `graview hub scan` make the address with one function (`folderAddress`): the app part is the nearest package.json's name up from the declaration (its scope taken off) or, when that name is generic, the project's folder, which is the repository's top when the package's folder is called `app`, `src`, `domain`, `web`, `client` or `frontend`; a `-graview` suffix is taken off either. So `north-pole/src/domain` lands at `@endash/north-pole` rather than `@src/domain`, and `homeflow-graview/app` at `@<owner>/homeflow` rather than `@homeflow-graview/app`, while each app of a monorepo's `apps/<name>` keeps `<name>`. The space is said as before (`--space`, else the git remote's owner, else the folder the project sits in) and is now `local` when none of those can be told. A scan says a folder registered already at the address the hub keeps it under, and only a folder not registered at the one it is predicted. Held by a new unit test of the hub (`an-undeclared-app-is-named-by-its-project`).
  
  Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The address `graview hub add` makes for an app that declares none changes for an app whose declaration sits in a subfolder of its project (`src/domain`, `app/`) or whose package or folder ends in `-graview`; apps registered already keep the address the registry holds, and an app that declares its address is unchanged.
- Updated dependencies [078d3d1]
- Updated dependencies [078d3d1]
  - @graview/core@0.2.20
  - @graview/ship@0.2.20
  - @graview/tools@0.2.20

## 0.2.19

### Patch Changes

- 2dd0ffa: The Graverse page, experimentally (FR-245): every app the local hub reaches, read and navigated as one page at the hub's own address. A new package, `@graview/graverse`, is that page. `mountGraverse` draws the plain page: an index of spaces and apps, a search box whose matches arrive one app at a time, grouped under their app with every field that matched, a breadcrumb, where to start, and the detail of what is chosen, with the records an app changed lately. It is the whole page with WebGL off and from the keyboard: Tab to an app, Enter to choose it, Tab to Open, and its records open the same way; `/` finds, and Escape steps back along the breadcrumb, then clears the search once nothing is chosen. Where WebGL is there, it fetches its drawing, `@graview/graverse/space`, the only module that imports `three` (0.187.0, pinned): spaces are faint grounds that firm up when pointed at or chosen; an app far away is one point of light, as bright as it is recent; come near and its records, asked of the app live as the seat (its cloud), gather into its kinds where the app's own city map puts them (`cityMap`), the point of light giving way to them. At rest one label per space shows; while a search is on, every app with matches is labeled with its count at any distance, the rest dimmed and the matches named in place. A drag keeps the grabbed point under the pointer, a zoom keeps the app under the pointer, a turn keeps the pressed point, a choice glides (a cut under reduced motion) and any input stops a glide; choosing an app again enters it, its own page through the hub. The arithmetic is `@graview/graverse/camera` (`dragTo`, `zoomAbout`, `turnAbout`, `glide`, `project`, `framing`), and the places are `@graview/graverse/layout` (`universeLayout`, `kindPlaces`, `recordPlaces`), both pure and the same every time. `graview` carries the page built in `dist/graverse/`, and `graview hub start` serves it at `/` with its files under `/graverse/`. The hub answers `POST /universe/cloud` with one app's records as the seat sees them, live and capped (`appCloud` on `@graview/hub/runtime`), and an app's cloud now says each kind's list path. No app's page carries `@graview/graverse` or `three`: both are in every page budget's guard, and a test walks everything the embed depends on. `capabilities().shipped` gains FR-245. Held by tests of the camera and the layout, of the hub's cloud and its page, and by a new harness, `verify graverse`, over three apps in two spaces in Chromium, WebKit and Firefox, at a desk and a phone, with WebGL on and off.
  
  Compatibility: the wire — additive: the hub's `/` is the Graverse page when started by `graview` (a hub started without the page still lists the apps plainly), `POST /universe/cloud` is new, an app cloud's `kinds` each carry `path`, and `capabilities().shipped` gains FR-245. Ops and primitives, stored formats, the declaration and check finding codes, and derived tool names and input schemas — unchanged. The JavaScript API is additive (`@graview/graverse` with `./space`, `./layout` and `./camera`; `appCloud` on `@graview/hub/runtime`; `graverse` on the hub's options). What Graview Cloud does: nothing yet; the same page over Cloud's universe is Cloud's to build (feature f-graverse-on-cloud).
- d6442ae: The local hub finds and routes across the apps registered with it, experimentally (FR-244 over FR-242). `LocalUniverseHost` is the universe over the hub's registry: every app registered is in reach; the seat in each is the one `graview hub add --as` or `--roles` named for it, else the registry's person with every role the app declares; each app's shape is kept under Graview's folder (`hub/shapes/<space>/<app>.json`, declaration words only), rebuilt when its declaration changes; and a question reaches an app's store where it is: the hub's own server for an app the hub serves, the `serve` or `preview` that holds it and told the hub where it answers, or the store read in the hub's process, never written and never held, when nobody holds it. The hub's `/mcp` now serves `describe_universe`, `find_everywhere` and `route` from `universeTools`, each admitted before it reads anything, beside `open_app`; `describe_universe` answers the universe's description in place of the plain list it gave before. `POST /universe/describe`, `/universe/find` (lines of JSON, one app at a time, when asked for `application/x-ndjson`) and `/universe/route` answer the same for a page. The hub reads an app's `address` through `@graview/core/app-address` and compiles a document with its address as written.
  
  Compatibility: `describe_universe` on the hub's `/mcp` answers a sentence and the universe's description (`apps[].app.address`, `state`, `shape`, `facts`) in place of `{ apps: [{ address, state, url, mcp }] }`; `open_app` still says where an app opens and where its tools are.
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
  - @graview/core@0.2.19
  - @graview/ship@0.2.19
  - @graview/tools@0.2.19
