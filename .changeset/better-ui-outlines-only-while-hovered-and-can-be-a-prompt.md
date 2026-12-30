---
"@graview/tools": patch
"@graview/react": patch
"@graview/primitives": patch
"@graview/skills": patch
---

Better UI outlines the part a menu is open on only while the pointer is on its button or the keyboard is in it, never just because the menu is open. A host says what Better UI does with `HostAi.betterUi`: `"inline"`, the default, is its agent as before; `"prompt"` makes the panel it opens a short prompt naming the page and the part in the words the page draws, each name quoted and kept short, with a Copy button that says "Copied", a line on pasting it into the person's own AI, and "Inline AI is coming soon" — no model is asked (words typed in the menu are judged by the words alone), the agent is never fetched, and it is offered with no model given, the menu's field then a filter as it is with no model; `"off"` draws no Better UI button, and its outline is never fetched or drawn. The menu's own field, Chat and acts are as they were in every mode. It reaches `mount`, `<Embed>`, `@graview/embed/pages`, `PagesApp` and the Shell through `ai`, as every host AI option does. The `graview-view-specs` skill says how.

Compatibility: the outline over a part no longer shows as the menu opens; it shows while Better UI is hovered or focused. Additive otherwise: new `HostAi.betterUi`, the type `BetterUi`, `betterUiOf` and `betterUiOn` on `@graview/tools` and `@graview/tools/frame`, and `MenuMode.hint` on `@graview/react`.
