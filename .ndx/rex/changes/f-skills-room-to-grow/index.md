---
id: "90a2232c-2bc9-4aad-b790-498730cac83b"
type: "change"
title: "The crowded authoring skills keep their topics in examples of their own, so each has room to grow"
slug: "f-skills-room-to-grow"
intent: "From HQ feature:f-skills-room-to-grow and lesson:skills-sit-at-their-length-cap. Most graview-* skills sit within 30 characters of the 11,000-character body cap that packages/skills/tests/unit/skills.test.ts holds (graview-brand 2 left, graview-worker-view 3, graview-view-forms 5, graview-view-drawing 6, graview-permissions 8, graview-sync 8, graview-node-kind 16, and graview-agent-seat, graview-host-page, graview-sight and graview-tidying under 30). Builds have shaved passages that carried meaning to fit new ones (three did on 2026-12-09). The test's own comment says the answer near the cap is a skill of its own, as graview-embed was split out. Move the tightest skills' topics into files of their own in each skill's examples/ (Nick held a split into 69 skills, since every skill's name and description costs an assistant's context) and restore what was shaved, so each has room to grow."
acceptanceCriteria:
  - "Every graview-* skill has at least 1,500 characters free under its cap (node scripts/skill-room.mjs --all)"
  - "The count of skills stays at main's (34): a topic with no room in its SKILL.md is a file of its own in that skill's examples/, which the skill names in one line, and a test holds every examples/ path a skill names to a file that exists"
  - "Nothing main teaches is lost: each main skill's text is found in the union of its SKILL.md and the examples it moved to"
  - "What 0.2.33–0.2.35's builds shaved to fit is restored where it carried meaning (git log -p on packages/skills/skills)"
  - "The devkit plugin, graview skills install, graview docs and the site's skill pages carry the skills and their examples (pnpm skills, pnpm site:build:all; the devkit and site tests hold)"
priority: "high"
tags:
  - "skills"
  - "docs"
  - "hq:feature:f-skills-room-to-grow"
source: "Graview HQ feature:f-skills-room-to-grow"
---
