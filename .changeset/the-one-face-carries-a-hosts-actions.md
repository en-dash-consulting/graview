---
"@graview/pages": patch
"@graview/primitives": patch
---

The one face carries a host's own actions in its person menu, HQ feature:f-pages-app-host-actions. A host's actions (`HostAction`: a link, or a press) were drawn only by the Scene's own face (`Shell`'s `hostActions`) and the embed's bar; `PagesApp` took none, so Seedbed, which opens on the one face at `/` since 0.2.23, had no way to "Start empty" or "Load the example garden" but `?empty=1`. A pages `PageContext` now takes `hostActions`, drawn in the person's menu before its own rows (Conversations, Chat with the host's staff) where the face was handed `views`. `HostAction` is exported from `@graview/primitives/pages` as well. Seedbed offers its two at `/`, and `verify-remember` drives Start empty and Load the example garden there, as `verify-rota` opens the studio from the one face's menu. Held by `the-one-face-carries-the-hosts-actions` (pages).

Compatibility: JavaScript API — additive: `PageContext.hostActions?: readonly HostAction[]` on `@graview/pages`; a face without it draws its menu as before. In the menu, each is a `[data-testid="host-action"]` in `[data-testid="host-actions"]`, as on the Scene's own face. Ops and primitives, stored formats, the wire, derived tool names and input schemas, and the declaration and check finding codes are unchanged. What Graview Cloud does: nothing is required; a host that drew its own rows beside the one face can hand them as `hostActions`.
