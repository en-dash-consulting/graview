# create-graview

## 0.4.21

### Patch Changes

- Updated dependencies [603c1e3]
  - graview@0.4.21

## 0.4.20

### Patch Changes

- graview@0.4.20

## 0.4.19

### Patch Changes

- graview@0.4.19

## 0.4.18

### Patch Changes

- graview@0.4.18

## 0.4.17

### Patch Changes

- graview@0.4.17

## 0.4.16

### Patch Changes

- graview@0.4.16

## 0.4.15

### Patch Changes

- graview@0.4.15

## 0.4.14

### Patch Changes

- graview@0.4.14

## 0.4.13

### Patch Changes

- graview@0.4.13

## 0.4.12

### Patch Changes

- graview@0.4.12

## 0.4.11

### Patch Changes

- graview@0.4.11

## 0.4.10

### Patch Changes

- graview@0.4.10

## 0.4.9

### Patch Changes

- graview@0.4.9

## 0.4.8

### Patch Changes

- graview@0.4.8

## 0.4.7

### Patch Changes

- graview@0.4.7

## 0.4.6

### Patch Changes

- graview@0.4.6

## 0.4.5

### Patch Changes

- graview@0.4.5

## 0.4.4

### Patch Changes

- graview@0.4.4

## 0.4.3

### Patch Changes

- graview@0.4.3

## 0.4.2

### Patch Changes

- graview@0.4.2

## 0.4.1

### Patch Changes

- Updated dependencies [eee467a]
  - graview@0.4.1

## 0.4.0

### Patch Changes

- graview@0.4.0

## 0.3.16

### Patch Changes

- graview@0.3.16

## 0.3.15

### Patch Changes

- Updated dependencies [9fda420]
  - graview@0.3.15

## 0.3.14

### Patch Changes

- graview@0.3.14

## 0.3.13

### Patch Changes

- graview@0.3.13

## 0.3.12

### Patch Changes

- graview@0.3.12

## 0.3.11

### Patch Changes

- Updated dependencies [637ec34]
  - graview@0.3.11

## 0.3.10

### Patch Changes

- Updated dependencies [e6b154c]
  - graview@0.3.10

## 0.3.9

### Patch Changes

- graview@0.3.9

## 0.3.8

### Patch Changes

- Updated dependencies [bfc2c2f]
- Updated dependencies [3033dea]
  - graview@0.3.8

## 0.3.7

### Patch Changes

- graview@0.3.7

## 0.3.6

### Patch Changes

- graview@0.3.6

## 0.3.5

### Patch Changes

- graview@0.3.5

## 0.3.4

### Patch Changes

- graview@0.3.4

## 0.3.3

### Patch Changes

- graview@0.3.3

## 0.3.2

### Patch Changes

- graview@0.3.2

## 0.3.1

### Patch Changes

- graview@0.3.1

## 0.3.0

### Patch Changes

- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
- Updated dependencies [94e51d4]
  - graview@0.3.0

## 0.2.46

### Patch Changes

- graview@0.2.46

## 0.2.45

### Patch Changes

- Updated dependencies [a40a8c0]
- Updated dependencies [366b5b1]
  - graview@0.2.45

## 0.2.44

### Patch Changes

- graview@0.2.44

## 0.2.43

### Patch Changes

- graview@0.2.43

## 0.2.42

### Patch Changes

- graview@0.2.42

## 0.2.41

### Patch Changes

- 4b08b59: Graview keeps running on Node 22: every package still asks for Node 22.22 or later, and `graview doctor` and `graview create` (and so `npm create graview`) say once, on Node older than 24, that Graview will need Node 24 from its first version after March 1, 2027. A project `graview create` writes takes vite 7 and vitest 4 where the npm that installs it can (npm 11 and later, which Node 24 ships, and pnpm), and a fresh one's `npm audit` then reports nothing; under npm 10, the npm Node 22 ships, which stops with "Cannot read properties of null (reading 'edgesOut')" installing vitest 4, it takes vite 5 and vitest 2 as before. The pair is chosen once, when the project is made, so a project on vitest 4 is installed with npm 11 or pnpm afterwards too. Its CI runs on Node 24. The framework's tests, packages and scaffold run on Node 22.22.0 and 24.
  
  Compatibility: Graview still needs Node 22.22 or later, as before; Node 24 will be required from the first version after March 1, 2027, and `graview doctor` and `graview create` say so on older Node. A new project takes vite 7 and vitest 4 unless npm 10 installs it; a project made before keeps its own vite and vitest until it moves them. Nothing in the framework's entries, the wire or a stored format changes.
- Updated dependencies [4b08b59]
  - graview@0.2.41

## 0.2.40

### Patch Changes

- graview@0.2.40

## 0.2.39

### Patch Changes

- graview@0.2.39

## 0.2.38

### Patch Changes

- graview@0.2.38

## 0.2.37

### Patch Changes

- graview@0.2.37

## 0.2.36

### Patch Changes

- graview@0.2.36

## 0.2.35

### Patch Changes

- Updated dependencies [df98ac7]
  - graview@0.2.35

## 0.2.34

### Patch Changes

- graview@0.2.34

## 0.2.33

### Patch Changes

- graview@0.2.33

## 0.2.32

### Patch Changes

- graview@0.2.32

## 0.2.31

### Patch Changes

- graview@0.2.31

## 0.2.30

### Patch Changes

- graview@0.2.30

## 0.2.29

### Patch Changes

- graview@0.2.29

## 0.2.28

### Patch Changes

- graview@0.2.28

## 0.2.27

### Patch Changes

- graview@0.2.27

## 0.2.26

### Patch Changes

- graview@0.2.26

## 0.2.25

### Patch Changes

- graview@0.2.25

## 0.2.24

### Patch Changes

- graview@0.2.24

## 0.2.23

### Patch Changes

- graview@0.2.23

## 0.2.22

### Patch Changes

- Updated dependencies [8f066f2]
- Updated dependencies [82e116a]
  - graview@0.2.22

## 0.2.21

### Patch Changes

- graview@0.2.21

## 0.2.20

### Patch Changes

- Updated dependencies [078d3d1]
  - graview@0.2.20

## 0.2.19

### Patch Changes

- Updated dependencies [2dd0ffa]
- Updated dependencies [d6442ae]
- Updated dependencies [d6442ae]
  - graview@0.2.19

## 0.2.18

### Patch Changes

- graview@0.2.18

## 0.2.17

### Patch Changes

- Updated dependencies [1e43396]
  - graview@0.2.17

## 0.2.16

### Patch Changes

- graview@0.2.16

## 0.2.15

### Patch Changes

- graview@0.2.15

## 0.2.14

### Patch Changes

- graview@0.2.14

## 0.2.13

### Patch Changes

- graview@0.2.13

## 0.2.12

### Patch Changes

- graview@0.2.12

## 0.2.11

### Patch Changes

- graview@0.2.11

## 0.2.10

### Patch Changes

- graview@0.2.10

## 0.2.9

### Patch Changes

- graview@0.2.9

## 0.2.8

### Patch Changes

- graview@0.2.8

## 0.2.7

### Patch Changes

- graview@0.2.7

## 0.2.6

### Patch Changes

- graview@0.2.6

## 0.2.5

### Patch Changes

- graview@0.2.5

## 0.2.4

### Patch Changes

- graview@0.2.4

## 0.2.3

### Patch Changes

- graview@0.2.3

## 0.2.2

### Patch Changes

- graview@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [c928319]
- Updated dependencies [57deebd]
  - graview@0.2.1

## 0.2.0

### Minor Changes

- 1011294: Pages and the Scene can be one face, as a host option: `sceneUnderPages`. A routed face given it stands over the Scene's own city, and the same page moves on one camera from Page to Nearby (the page beside its place in the city, with a line from each record it shows to that record's building) to City (every page and view of the app standing on its district). On that face the Scene/Pages switch is gone. So is the Scene's record "drive-in" (a record chosen in the city is its own page, with what it is linked to listed under it at Nearby), and so are Up and Down: one control at the bottom left, Page · Nearby · City, says where you are and goes to any level. An app without the option draws as it did. The move is staged: a host turns the option on app by app (Graview Cloud as it moves each one), and the one face becomes the default in 0.2.1. Pages and lenses are becoming one thing, a defined view. `graview check` names two views that show the same thing and carries the edit that removes one (`view-duplicates-another`), and docs/pages-and-lenses-are-one.md sets out the declaration, the format upgrade that will move a stored document, and what a host does to move an app.
  
  A hosted page carries 0.3 KB more up front, and one handed a compiled app 0.3 KB more up front: the routed face asks the one face for the city where the city stands under its pages.
  
  Compatibility: a routed face given `sceneUnderPages` is the one face, with no switch; a face without it is unchanged. While the history is played, the Scene's buildings rise and sink on every face. The JavaScript API is additive (`PageContext.sceneUnderPages`, `SceneCamera`, `LayoutOptions.standing` and `plaza`, `ONE_FACE_LAYERS`). Ops and primitives are unchanged. Stored formats are unchanged in this version; the move of titled lenses into views is the format upgrade the design note describes. The wire is unchanged. The declaration and check finding codes are additive (`view-duplicates-another`). Derived tool names and input schemas are unchanged.

### Patch Changes

- Updated dependencies [1011294]
  - graview@0.2.0

## 0.1.74

### Patch Changes

- graview@0.1.74

## 0.1.73

### Patch Changes

- graview@0.1.73

## 0.1.72

### Patch Changes

- graview@0.1.72

## 0.1.71

### Patch Changes

- graview@0.1.71

## 0.1.70

### Patch Changes

- graview@0.1.70

## 0.1.69

### Patch Changes

- graview@0.1.69

## 0.1.68

### Patch Changes

- graview@0.1.68

## 0.1.67

### Patch Changes

- graview@0.1.67

## 0.1.66

### Patch Changes

- Updated dependencies [ff3453d]
  - graview@0.1.66

## 0.1.65

### Patch Changes

- graview@0.1.65

## 0.1.64

### Patch Changes

- graview@0.1.64

## 0.1.63

### Patch Changes

- Updated dependencies [696afa4]
  - graview@0.1.63

## 0.1.62

### Patch Changes

- Updated dependencies [7d85f11]
  - graview@0.1.62

## 0.1.61

### Patch Changes

- graview@0.1.61

## 0.1.60

### Patch Changes

- Updated dependencies [4e41a99]
  - graview@0.1.60

## 0.1.59

### Patch Changes

- graview@0.1.59

## 0.1.58

### Patch Changes

- graview@0.1.58

## 0.1.57

### Patch Changes

- graview@0.1.57

## 0.1.56

### Patch Changes

- graview@0.1.56

## 0.1.55

### Patch Changes

- Updated dependencies [a2c056b]
  - graview@0.1.55

## 0.1.54

### Patch Changes

- graview@0.1.54

## 0.1.53

### Patch Changes

- graview@0.1.53

## 0.1.52

### Patch Changes

- graview@0.1.52

## 0.1.51

### Patch Changes

- graview@0.1.51

## 0.1.50

### Patch Changes

- graview@0.1.50

## 0.1.49

### Patch Changes

- Updated dependencies [4ca00a7]
- Updated dependencies [1f80e4a]
  - graview@0.1.49

## 0.1.48

### Patch Changes

- graview@0.1.48

## 0.1.47

### Patch Changes

- Updated dependencies [f772aff]
  - graview@0.1.47

## 0.1.46

### Patch Changes

- graview@0.1.46

## 0.1.45

### Patch Changes

- Updated dependencies [7069188]
  - graview@0.1.45

## 0.1.44

### Patch Changes

- graview@0.1.44

## 0.1.43

### Patch Changes

- graview@0.1.43

## 0.1.42

### Patch Changes

- graview@0.1.42

## 0.1.41

### Patch Changes

- graview@0.1.41

## 0.1.40

### Patch Changes

- Updated dependencies [b98303b]
- Updated dependencies [674748e]
  - graview@0.1.40

## 0.1.39

### Patch Changes

- Updated dependencies [1d365af]
  - graview@0.1.39

## 0.1.38

### Patch Changes

- Updated dependencies [91f5168]
- Updated dependencies [5bd37dc]
  - graview@0.1.38

## 0.1.37

### Patch Changes

- graview@0.1.37

## 0.1.36

### Patch Changes

- graview@0.1.36

## 0.1.35

### Patch Changes

- graview@0.1.35

## 0.1.34

### Patch Changes

- graview@0.1.34

## 0.1.33

### Patch Changes

- graview@0.1.33

## 0.1.32

### Patch Changes

- graview@0.1.32

## 0.1.31

### Patch Changes

- Updated dependencies [6009469]
- Updated dependencies [f7269b7]
  - graview@0.1.31

## 0.1.30

### Patch Changes

- Updated dependencies [412abf0]
  - graview@0.1.30

## 0.1.29

### Patch Changes

- graview@0.1.29

## 0.1.28

### Patch Changes

- graview@0.1.28

## 0.1.27

### Patch Changes

- graview@0.1.27

## 0.1.26

### Patch Changes

- graview@0.1.26

## 0.1.25

### Patch Changes

- graview@0.1.25

## 0.1.24

### Patch Changes

- graview@0.1.24

## 0.1.23

### Patch Changes

- graview@0.1.23

## 0.1.22

### Patch Changes

- Updated dependencies [f25b52c]
- Updated dependencies [f25b52c]
  - graview@0.1.22

## 0.1.21

### Patch Changes

- graview@0.1.21

## 0.1.20

### Patch Changes

- graview@0.1.20

## 0.1.19

### Patch Changes

- graview@0.1.19

## 0.1.18

### Patch Changes

- graview@0.1.18

## 0.1.17

### Patch Changes

- graview@0.1.17

## 0.1.16

### Patch Changes

- graview@0.1.16

## 0.1.15

### Patch Changes

- graview@0.1.15

## 0.1.14

### Patch Changes

- graview@0.1.14

## 0.1.13

### Patch Changes

- graview@0.1.13

## 0.1.12

### Patch Changes

- graview@0.1.12

## 0.1.11

### Patch Changes

- graview@0.1.11

## 0.1.10

### Patch Changes

- Updated dependencies [4c8a2d1]
  - graview@0.1.10

## 0.1.9

### Patch Changes

- graview@0.1.9

## 0.1.8

### Patch Changes

- graview@0.1.8

## 0.1.7

### Patch Changes

- graview@0.1.7

## 0.1.6

### Patch Changes

- graview@0.1.6

## 0.1.5

### Patch Changes

- graview@0.1.5

## 0.1.4

### Patch Changes

- graview@0.1.4

## 0.1.3

### Patch Changes

- graview@0.1.3

## 0.1.2

### Patch Changes

- graview@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [89e6ba9]
  - graview@0.1.1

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

- Updated dependencies [ff7de41]
- Updated dependencies [b1fbc32]
- Updated dependencies [b5e95a1]
  - graview@0.1.0

## 0.0.1

### Patch Changes

- 34c1600: A product on Graview can be started rather than assembled. `graview create
  <dir>` — and its conventional door, `npm create graview` — writes the project
  the `graview-new-app` skill describes: one declared kind with `creates`,
  `connects`, `writes` and a horizon, one rule that names its repair, an
  eighty-line shell of framework parts, the routed face, persistence in the
  browser, a headless test and a CI workflow; then installs it, installs the
  authoring skills into it, and says what to do next. `--link <path>` makes
  the same project consume the framework from a sibling checkout by path, the
  way the first-party products do, with the one thing that shape needs and
  nothing said about: tsc pointed at a single copy of zod. The generator is
  `@graview/core/scaffold`, a pure function from a name and a first kind to a
  list of files, for a host that provisions apps in-process. The skill now
  begins with the scaffolder. `scripts/smoke-create.mjs` keeps all of it
  honest on every push: scaffold from the packed tarballs, install with no
  workspace, run the project's own `verify`, open it in a real browser, then
  the same by path.
  
  The rehearsal also caught two primitives mixing a `border` shorthand with a
  `borderColor` that came and went across renders — the Standing button and
  the affordance strip — which React reports on every rerender; both now set
  the longhand, and the browser console of a scaffolded app is empty.
  
  A premortem of the first hour closed the gaps between "the harness passes"
  and "a person succeeds": the root `pnpm build` now builds every package a
  linked project resolves types from (pages and ship were missing, so a fresh
  clone could not scaffold); `graview create` refuses a framework that is not
  built and says how to build it, warns when the project would land inside the
  framework's own tree, initialises a repository, and in link mode writes a CI
  workflow that checks the framework out beside the app and builds it first;
  a project declares Node 22, tells pnpm 10 about esbuild's postinstall, and
  runs `check` and `docs` cold; and the README leads with the path that works
  today rather than the one that works once the packages are published.
  
  And the shell is a primitive. `Shell` in `@graview/primitives` is the command
  bar, the scene, the inspector and the rail — with the landmarks assistive
  technology expects, once — so an app supplies a home, a sentence for when
  nothing is wrong, and a seat. The scaffold, the todo example and the empty
  example all use it now instead of carrying eighty drifting lines each.
- Updated dependencies [ec91236]
- Updated dependencies [e38fe86]
- Updated dependencies [5cd68d6]
- Updated dependencies [95cceb3]
- Updated dependencies [094f3cc]
- Updated dependencies [090ab39]
- Updated dependencies [a94d8f5]
- Updated dependencies [87948ef]
- Updated dependencies [4bd846b]
- Updated dependencies [cfdad5a]
- Updated dependencies [34c1600]
- Updated dependencies [329da2e]
- Updated dependencies [77d1d4a]
- Updated dependencies [04eaefe]
- Updated dependencies [f24ef6e]
  - @graview/core@0.0.1
