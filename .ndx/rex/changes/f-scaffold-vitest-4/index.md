---
id: "e1394110-51cd-42f9-b641-a2308e1746ed"
type: "change"
title: "Graview stays on Node 22.22 and warns of Node 24, and a new project takes vite 7 and vitest 4 where its npm can install them"
slug: "f-scaffold-vitest-4"
intent: "From HQ feature f-scaffold-vitest-4, as the owner changed it on 2026-12-11 (warn now, require later, since nobody on Node 22 should break): every published package, the repository and what graview create writes keep asking for Node >=22.22.0, the floor react-router 8 (a dependency of @graview/pages) already set on main; the brief's 22.12 counted only vite 7, and would have let a host on 22.12-22.21 install a router that refuses it; graview doctor and graview create say once on Node below 24 that Graview will need Node 24 from its first version after March 1, 2027, a day kept in one constant (NODE_24_REQUIRED_AFTER) so requiring 24 then is one edit. npm 10.9.8, Node 22's own npm, still crashes installing vitest 4 (edgesOut), so graview create picks the pins by the npm that will install the project: vite 7 and vitest 4 under npm 11+ or pnpm, vite 5 and vitest 2 under npm 10. The repository itself moves to vite 7 and vitest 4. CI runs the unit tests, the packages and the scaffold smoke on Node 22 and 24."
acceptanceCriteria:
  - "Every published package's engines.node is >=22.22.0, and so are the root's and the scaffold's (tests/graview-runs-on-node-22-and-warns-of-24.test.ts)"
  - "graview doctor and graview create print one line naming March 1, 2027 on Node below 24 and nothing on 24, with the Node version stubbed in the tests"
  - "graview create writes vite 7 and vitest 4 under pnpm and npm 11+, and vite 5 and vitest 2 under npm 10, with the npm version stubbed in the tests"
  - "pnpm smoke:create passes under npm, pnpm and the linked project on Node 22 and on Node 24"
  - "npm audit on a fresh npm create graview on Node 24 reports nothing above low"
  - "CI's test, packages and scaffold jobs run on Node 22.22.0 (the floor) and 24, and pnpm test and pnpm typecheck pass"
priority: "high"
tags:
  - "cli"
  - "hq:f-scaffold-vitest-4"
source: "Graview HQ feature f-scaffold-vitest-4"
---
