---
id: "a636503b-8ed3-4bce-b5a5-c8fa878de384"
type: "change"
title: "0.2.32: What core and the hub return crosses a Workers RPC call again, the page composer sheds the store, a lens changes its roles, and fields stay 16px under a finger."
slug: "release-0-2-32"
intent: "What 0.2.32 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-public-values-cross-workerd-rpc, feature:f-composer-without-the-store, feature:f-places-touched-by-seat, feature:f-set-lens-roles-edit, feature:f-role-removal-refused-while-a-place-names-it, feature:f-talk-reply-remembers-the-way, feature:f-inputs-16px-on-ios, feature:f-view-brand-fonts: #815, #814, #816; batch #817."
acceptanceCriteria:
  - "**Plain values again**: a document, a compiled app, the hub's facts and a shape are plain objects, as before 0.2.30, so a host can send them over a Cloudflare Workers RPC call; names like `constructor` are still read as names inside."
  - "**A lighter composer**: `@graview/core/composer` judges the views a policy change breaks from the policy and sight alone, without the store: 495.6 KB minified bundled on its own, down from 636.2 KB in 0.2.31, and a budget now holds it."
  - "**Roles on places, finished**: a `set-lens-roles` edit changes which roles see a lens already declared; an edit that takes away a role a lens or a host's view still names is refused, saying which; `placesTouched` handed a `principal` names only the places that seat is drawn."
  - "**Talk remembers a reply's way**: the next new message opens on the way a reply in a conversation last went."
  - "**Fields at 16px under a finger**: on a touch screen every field the framework and a worker view draw is at least 16px, so iOS no longer zooms the page in on focus; under a mouse nothing changes."
  - "**A view's brand font by family alone**: `brand.views.fonts` takes `{ family }` for a web font the host serves; a host passes the families it serves as `fonts`. `view-font-face-host` now says that a host chose to draw none of a view's own faces, and how to lend one instead."
shippedIn: "0.2.32"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.32"
---
