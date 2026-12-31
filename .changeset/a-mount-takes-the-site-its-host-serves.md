---
"@graview/embed": patch
"@graview/skills": patch
---

An embed's mount takes the site its host serves. `PagesApp` read `pages.site` from the declaration unless handed one, but `mount` took no `site`, so a host that serves no site for an app, such as a private or held app or one whose site was turned off after it was declared, could not say so, and its visitors were drawn the design alone. `mount({ site })`, on `@graview/embed` and `@graview/embed/pages` alike, is handed to the routed face: `false` draws the app's own face, and a declaration stands for the app's own. The embed also drew the theme's stylesheet over a visitor's design whatever the site said; a seat `siteFaceFor(…).themed` is false for, a site's visitor unless the site says `theme: true`, is now drawn none on the routed face; the scene, the picture and the rest keep it. The graview-embed skill says when to hand `site: false`.

Compatibility: new optional `FrameOptions.site` (`SiteDeclaration | false`), on `EmbedOptions` and `PagesEmbedOptions`. A mount of an app that declares a site now draws its visitors' routed face no theme stylesheet of the embed's, as `siteFaceFor(…).themed` says; a host that wants it says `site: { …, theme: true }`. A mount of an app with no site draws as before.
