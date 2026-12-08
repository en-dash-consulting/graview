---
id: "1c158050-4b4c-4c58-a5d3-23d31e1584e8"
type: "change"
title: "0.2.34: The Software Factory starter opens on its floor, and every act's tool keeps to what strict coding-agent clients accept."
slug: "release-0-2-34"
intent: "What 0.2.34 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-software-factory-starter-devkit, feature:f-tool-schemas-strict-subset-markdown: #823, #825; batch #826."
acceptanceCriteria:
  - "**The Software Factory floor**: the starter's home is a factory line drawn as a worker view: open requests in the hopper, a crate per feature at its stage, the release being drafted on the truck and the releases already out on a board, every piece a link to its record. Its examples grow to an imaginary product with two dozen requests and a dozen features. On a phone the floor shows half the line at a time, the truck first."
  - "**Template views in a created project**: `graview create --template` now draws the worker views a template carries (a home view becomes the opening page), and the project's `check` runs `graview view check` on each. An add-on may say what a starter's view reads once it is taken."
  - "**Tool schemas strict clients take**: Cursor, VS Code's Copilot and Gemini refuse a tool whose input schema reaches outside a common subset. A Markdown field's argument no longer carries `contentMediaType` (its description still says it is Markdown), a literal is written as a one-value `enum`, and a discriminated union as `anyOf`; what a call accepts is unchanged."
  - "**Starters through the package's exports**: `@graview/core/starters/*` resolves the Software Factory template, its add-ons and its views by package name."
  - "**graview.dev** shows the Software Factory on its landing page, running: the floor replays the starter's own acts."
shippedIn: "0.2.34"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.34"
---
