---
"@graview/core": patch
"@graview/skills": patch
---

`graview create` writes a project that builds when its name starts with a digit or its accent shares a hue with the warning color. A name such as "109 Colleton Lane" is written into identifiers led by a letter (`app109ColletonLaneApp`, `App109ColletonLaneSchema`), and the name people read is left as given; a gold accent such as `#d9b26f` is taken, the project's brand deriving its schemes with `documentSchemes`, which draws the warning in red where it would share the accent's hue, rather than throwing before the agent docs are written. An accent too dark or too pale for both schemes, such as `#000000`, is refused before any file is written, with the nearest shade that works. The closing message says the routed face is at the dev server's `/`, where the project mounts it, and the graview-new-app skill says the packages are on npm.

Compatibility: no surface changes; a project made before keeps its files, and one made now names its app, brand and schema as before unless its name starts with a digit.
