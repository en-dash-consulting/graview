---
"@graview/primitives": patch
"@graview/react": patch
"@graview/embed": patch
---

A host can put a few words above every part of the one menu: `BarMenu.banner` takes a title, one line and a link (its "How to use"), and draws them at the card's top, above a search box placed first too, as type over the card with a rule under it rather than a box. The title is a disclosure: it opens expanded, and once a person folds it, it stays folded for them on every page and every visit, kept in this browser under `rememberAs` (one name for every banner where the host names none); unfolded, it forgets. Its link opens in place unless the host gives a `target`. `collapsible: false` keeps it open.

Activity is an item of the app's part of the one menu, right after History, on every face: the scene, the routed face and the one face. Pressed, the menu is put away and Activity hangs from the menu's control as Notifications does: what has happened, the latest changes to the app by anyone, each with its way back and the records it touched (a press on one goes there), what the agent did and its seat where the face gives one, and at its foot the way into the whole history. It lists only what the seat may see: a change kept from it whole is left out rather than said, and no record or field its sight keeps is named. What it holds is fetched as it is first opened, so a page where nobody opens it carries none of it. An app that opens on its pages had no Activity in the menu before.

Compatibility: additive. `BarMenu` gains `banner` (`BarMenuBanner`, `BarMenuBannerLink`), and `BarBuiltIn` gains `"activity"`, which is shown by default right after History wherever History stands (where History is left out, where it would have stood); a host leaves it out with `omit: ["activity"]` or places it with `{ builtIn: "activity" }`. A test or script that listed the app part's items in order meets Activity after History. The popover family (`POPOVERS`) gains `"menu-activity"`. `ActivityFeed` takes `limit` and `seenOnly`, and `useRecentChanges` a second argument, `{ seenOnly }`.
