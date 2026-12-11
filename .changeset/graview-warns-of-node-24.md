---
"@graview/core": patch
"create-graview": patch
"@graview/embed": patch
"@graview/graverse": patch
"graview": patch
"@graview/guest": patch
"@graview/hub": patch
"@graview/layout": patch
"@graview/pages": patch
"@graview/primitives": patch
"@graview/react": patch
"@graview/render": patch
"@graview/ship": patch
"@graview/skills": patch
"@graview/studio": patch
"@graview/tools": patch
---

Graview keeps running on Node 22: every package still asks for Node 22.22 or later, and `graview doctor` and `graview create` (and so `npm create graview`) say once, on Node older than 24, that Graview will need Node 24 from its first version after March 1, 2027. A project `graview create` writes takes vite 7 and vitest 4 where the npm that installs it can (npm 11 and later, which Node 24 ships, and pnpm), and a fresh one's `npm audit` then reports nothing; under npm 10, the npm Node 22 ships, which stops with "Cannot read properties of null (reading 'edgesOut')" installing vitest 4, it takes vite 5 and vitest 2 as before. The pair is chosen once, when the project is made, so a project on vitest 4 is installed with npm 11 or pnpm afterwards too. Its CI runs on Node 24. The framework's tests, packages and scaffold run on Node 22.22.0 and 24.

Compatibility: Graview still needs Node 22.22 or later, as before; Node 24 will be required from the first version after March 1, 2027, and `graview doctor` and `graview create` say so on older Node. A new project takes vite 7 and vitest 4 unless npm 10 installs it; a project made before keeps its own vite and vitest until it moves them. Nothing in the framework's entries, the wire or a stored format changes.
