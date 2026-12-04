---
id: "06290149-1132-407d-816c-6e342a8573b7"
type: "change"
title: "An app handed whole mounts from an embed entry that carries no compiler and no AI"
slug: "f-embed-smaller-offline-entry"
intent: "From HQ feature:f-embed-smaller-offline-entry. Graview Cloud ships an app as one HTML file: @graview/embed mounted offline from a seed, a compiled app handed in, no AI; the file is 3.36 MB. Ask, quoted: \"The unsplit embed is 3.1 MB of every file (primitives 835 KB, core 623 KB, guest 488 KB, pages 372 KB). An entry that leaves out the compiler, AI desk and tools when a compiled app and no ai are handed.\" Build an embed entry for a host that hands a compiled app (@graview/core/compiled) and no ai which, bundled into one file without splitting, carries no document compiler or checker, no AI desk, seat, inline AI or composer, and none of the agent tool surface it does not draw with, and still draws everything a reader sees: the faces, worker and frame views, and lists."
acceptanceCriteria:
  - "@graview/embed/offline is in the embed's exports and tarball, and a budget measures it as one unsplit file (tests/the-offline-embed-carries-only-what-a-reader-sees.test.ts)"
  - "Built as one file with appFrom, the offline entry carries none of the modules OFFLINE_LEAVES_OUT names (the compiler and checker, the AI desk, seat, inline AI and composer, the agent tool surface) nor the studio, where @graview/embed built the same way carries every one (tests/the-offline-embed-carries-only-what-a-reader-sees.test.ts)"
  - "Built as one file, the offline entry still carries every face, worker views, a frame view its host registers, lists and the declared lenses, and the app read from what its host compiled (tests/the-offline-embed-carries-only-what-a-reader-sees.test.ts)"
  - "The offline entry is under two thirds of @graview/embed built the same way, minified and gzipped (tests/the-offline-embed-carries-only-what-a-reader-sees.test.ts)"
  - "An AI door fetches only what the page lent: refused while nothing is lent, and EVERY_AI_CHUNK lends every chunk a door asks for (packages/primitives/tests/unit/an-ai-door-fetches-only-what-the-page-lent.test.ts)"
  - "mount, Embed, @graview/embed/pages, PagesApp and the Shell lend the AI, so every page that drew it before still draws it (the harnesses that open the quick ask, the inline AI and Make this better)"
priority: "high"
tags:
  - "embed"
  - "primitives"
  - "pages"
  - "skills"
  - "bundle-budget"
  - "hq:feature:f-embed-smaller-offline-entry"
source: "Graview HQ feature:f-embed-smaller-offline-entry"
---
