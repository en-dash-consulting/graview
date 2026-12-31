---
"@graview/pages": patch
"@graview/embed": patch
"@graview/skills": patch
---

A public page with no menu carries the host's "Report this app" link. A host puts "Report this app" in the one menu, but a site's visitor is drawn no bar and a static page has no menu at all, so a public page had nowhere to say it. A host now hands one link, `reportLink: { label, href(path) }`, with its own address for the page a reader is on. `PagesApp` (and an embed's mount) draws it small at the foot of a site's visitor's page, as a plain link the keyboard reaches; `renderPlace` and `renderSite` on `@graview/pages/static` draw it at the foot of a page a reader who is no member reads (nobody signed in, a shared seat, a visitor), and a design's own `document` is handed it as `reportLink` to put where it likes. A member is drawn none, and a host that hands none draws nothing.

Compatibility: new optional `PageContext.reportLink`, `FrameOptions.reportLink` (on `EmbedOptions` and `PagesEmbedOptions`) and `RenderPlaceOptions.reportLink` (which `RenderSiteOptions` takes too), the type `ReportLink` from `@graview/pages` and `@graview/pages/static`, and `StaticDocument.reportLink`. A host that sets none sees no change.
