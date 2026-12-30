---
id: "7548a082-9087-4f9e-a21a-253bb862240b"
type: "change"
title: "Better UI outlines its part only while hovered, and its panel can be a prompt to copy"
slug: "f-menu-quiet-outline-and-copy-prompt"
intent: "The section outline stops showing just because a menu is open, and a host can make Better UI's panel a prompt for the person's own AI, or take Better UI away."
acceptanceCriteria:
  - "The outline is not drawn as the menu opens, and is drawn only while the pointer is on Better UI's button or the keyboard is in it (unit, section harness)"
  - "betterUi \"off\": no Better UI button, and the outline module is never fetched or drawn (unit)"
  - "betterUi \"prompt\": Better UI opens a panel with a prompt naming the page and the part, Copy says Copied, no model is asked and the agent is never fetched (unit, section harness)"
  - "The prompt names only what the page draws, each name quoted, on one line and shortened where long (unit)"
  - "Unsaid, Better UI is as it was, and the menu's own field, Chat and acts are unchanged in every mode (unit)"
priority: "high"
tags:
  - "primitives"
  - "tools"
  - "ai"
  - "hq:feature:f-menu-quiet-outline-and-copy-prompt"
source: "Graview HQ feature:f-menu-quiet-outline-and-copy-prompt"
---

Asked by Nick through Cloud (brief:b-cloud-2026-12-30-menu-outline-and-prompt). One host option, `HostAi.betterUi`: `"inline"` (the default), `"prompt"` or `"off"`, carried through `ai` to every face.
