---
"@graview/primitives": patch
"@graview/embed": patch
"@graview/pages": patch
"@graview/react": patch
"@graview/studio": patch
"@graview/ship": patch
"@graview/core": patch
"@graview/tools": patch
"@graview/hub": patch
"@graview/skills": patch
"graview": patch
---

One menu at the top right, in place of the app menu and the person's menu (HQ feature:f-one-menu-top-right). The bar had two: a chevron beside the app's name that held the scene and the pages, History, a host's rows and the scheme, and the person's letter at the right end that held who you are, a host's own actions, the keeper's ways in, the seats and your settings. Now the bar's right end has one control — the host's mark where the host gives one, else the person — and its menu reads from the nearest thing to the farthest: search first, then This app (its logo and name; the scene and the pages, History, the host's rows about the app, the scheme, the keeper's ways in, the reader's settings), This workspace (the host's rows), and Global (headed by the host's mark: who you are and the seats, then the host's rows, Sign out among them). A section with no rows is not drawn, and the app's name on the left only names the app. What is typed in the menu's search goes to the bar's own Find for this app, never a second search; a host's `search` takes the same words beyond the app. On a phone the same menu opens as a sheet. The control is named for what the menu holds ("Graview Cloud — menu: search, Homeflow, Okafor household and Graview Cloud"), the keyboard lands in the search when it opens, each section is a group a screen reader names by its head, and Escape gives the keyboard back. `OneMenu` stands the whole menu on a host's own bar, as the desk's does, and `menuSections` says which sections a menu draws.

Held by a test of the sections a host hands (`the-one-menu-holds-a-hosts-sections-in-order`) and of a host's rows across them (`a-hosts-rows-are-in-the-one-menus-sections`), and in a browser by `verify chrome` (`oneMenuAtTheTopRightHoldsSearchThenThisAppThisWorkspaceAndGlobal` at a desk's, a tablet's and a phone's width: one control at the bar's end, no second menu, the keyboard in its search first, the sections in order) and `verify screen-reader`.

Compatibility: the JavaScript API — a host's `appMenu` (`AppMenuRow[]`) and `hostActions` (`HostAction[]`) become one `menu: BarMenu` — `{ mark?, search?, app?, workspace?, global? }`, each section `{ label?, rows: MenuRow[] }`, each row `{ label, icon?, href?, target?, onSelect? }`, `mark` `{ icon, label }` and `search` `{ label, onSearch(words) }` — on `mount`, `<Embed>`, the pages' `mount`, `PagesApp`'s `PageContext` and the `Shell`; put rows about the app under `app`, the workspace's under `workspace`, and the person's (account settings, Sign out) under `global`. `handle.setAppMenu` and `handle.setHostActions` become `handle.setMenu`. The person's menu is folded into the one menu's Global: `Profile` and `HostAction` are no longer exported from `@graview/primitives`, and a host's own bar draws `OneMenu` instead. The menu's control is the host's `menu.mark` where given, at the bar's right end, and `[data-testid="app-menu-open"]` for every menu: `profile-button`, `[data-testid="profile"]` and `host-action` are gone (a host's rows are `app-menu-row`), and the `profile` popover leaves `POPOVERS`. Ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged.
