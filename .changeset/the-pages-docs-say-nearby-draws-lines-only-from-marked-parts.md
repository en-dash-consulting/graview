---
"@graview/core": patch
"@graview/pages": patch
"@graview/skills": patch
---

The pages skills, the pages README and a new project's AGENTS.md say that Nearby draws lines only from parts marked with their record. A custom home page showed no lines at Nearby until each part was marked, and the rule was written only in the view-links skill, where somebody building a page does not look. graview-pages (in a new `examples/nearby-lines.md`), graview-pages-design, graview-port-app, `@graview/pages`'s README and the AGENTS.md `graview create` writes now say it: a page of your own marks a part with `data-graview-record`, as the built-in pages do, or `data-record`, or links it to the record's page; a worker or frame view marks `data-record`, which its host reports; and a card that opens on a click handler alone draws no line.

Compatibility: unchanged for every host. The AGENTS.md that `graview create` writes gains a section, "A page of your own"; a project already made keeps its own.
