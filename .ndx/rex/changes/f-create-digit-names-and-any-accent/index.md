---
id: "e8e581e1-e322-41d2-b57b-7d63f241a001"
type: "change"
title: "graview create writes a project that builds when the name starts with a digit or the accent shares a hue with the warning color"
slug: "f-create-digit-names-and-any-accent"
intent: "From HQ feature:f-create-digit-names-and-any-accent (a request raised while building a site on 0.3.6). (1) A name such as \"109 Colleton Lane\" is written into identifiers such as 109ColletonLaneApp, which do not parse: camel() and pascal() in packages/core/src/scaffold/names.ts never guard a leading digit. An identifier from a digit-first name starts with a letter (App109ColletonLane); the display name is left alone. (2) An accent such as #d9b26f (a gold) makes the scaffold's own domain build throw, because brandFromAccent refuses an accent sharing a hue with the default warning color, so the agent docs are not written; the brand the scaffold writes (scaffold/domain.ts, scaffold/from-template.ts) falls back as theme/accent.ts already does, or validateScaffoldOptions refuses the accent up front with the fix in the sentence. (3) create's closing line says /pages is the routed face while the generated main.tsx mounts it at /. (4) The graview-new-app skill still says the packages are not published."
acceptanceCriteria:
  - "graview create --name \"109 Colleton Lane\" writes a project that typechecks and builds (scaffold test, failing first)"
  - "graview create --accent \"#d9b26f\" writes a project whose domain build runs and whose agent docs are written (scaffold test, failing first)"
  - "create's closing message names the address the generated main.tsx mounts the routed face at (unit test)"
  - "The graview-new-app skill says the packages are on npm; pnpm skills and the devkit plugin are current"
priority: "high"
tags:
  - "core"
  - "skills"
  - "cli"
  - "hq:feature:f-create-digit-names-and-any-accent"
source: "Graview HQ feature:f-create-digit-names-and-any-accent, brief:b-framework-2026-12-18-frame-views-and-sites"
---
