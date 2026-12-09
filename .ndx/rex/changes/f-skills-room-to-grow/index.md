---
id: "90a2232c-2bc9-4aad-b790-498730cac83b"
type: "change"
title: "The crowded authoring skills split into skills of their own, so each has room to grow"
slug: "f-skills-room-to-grow"
intent: "From HQ feature:f-skills-room-to-grow and lesson:skills-sit-at-their-length-cap. Most graview-* skills sit within 30 characters of the 11,000-character body cap that packages/skills/tests/unit/skills.test.ts holds (graview-brand 2 left, graview-worker-view 3, graview-view-forms 5, graview-view-drawing 6, graview-permissions 8, graview-sync 8, graview-node-kind 16, and graview-agent-seat, graview-host-page, graview-sight and graview-tidying under 30). Builds have shaved passages that carried meaning to fit new ones (three did on 2026-12-09). The test's own comment says the answer near the cap is a skill of its own, as graview-embed was split out. Split the tightest along the jobs they already cover and restore what was shaved, so each has room to grow."
acceptanceCriteria:
  - "Every graview-* skill has at least 1,500 characters free under its cap (node scripts/skill-room.mjs --all)"
  - "Each new skill covers one job a person names, with a description that says when to reach for it, and the skill it came from points to it in one line"
  - "What 0.2.33–0.2.35's builds shaved to fit is restored where it carried meaning (git log -p on packages/skills/skills)"
  - "The devkit plugin, graview skills install, graview docs and the site's skill pages carry the new skills (pnpm skills, pnpm site:build:all; the devkit and site tests hold)"
priority: "high"
tags:
  - "skills"
  - "docs"
  - "hq:feature:f-skills-room-to-grow"
source: "Graview HQ feature:f-skills-room-to-grow"
---
