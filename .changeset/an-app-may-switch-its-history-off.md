---
"@graview/core": patch
"@graview/primitives": patch
"@graview/embed": patch
"@graview/skills": patch
---

An app may switch its History off: `pages: { history: false }`. An app whose graph is its seed alone has nothing to look back on: a seed is never an operation, so its timeline only ever said "No changes yet", and the app menu offered History all the same. Declared in `defineApp` or in `app.json`, `history: false` offers History nowhere, on the scene, the routed face and the one face alike, under `mount`, `<Embed>`, `@graview/embed/pages` and a Shell: the app menu has no History row (and no chevron beside the app's name where History would have been its only row), a row of Activity offers no "As it was", and a host's `showHistory()` answers `false` and opens nothing, so a host can leave the row out of its own menu too. The faces read it from the app the provider holds as well as from the views' arrangement, so a Shell whose views never had the declared lenses registered still honors it; and switched off while the timeline is open (the declaration changed in place), the face comes back to now rather than staying in the past with no way out. Unsaid or `true`, History is offered as before.

The switch is judged where the rest of `pages` is: a document's schema refuses a `history` that is not true or false, and `graview check` says `pages-history-not-a-boolean` (a warning) of a TypeScript app's. `toDocument` writes it back, and a diff says "The app offers no History." and "The app offers History again." The graview-seed skill says when to switch it off, and what each way in does then.

Tests: `an-app-that-switches-its-history-off-offers-it-nowhere` (embed) runs every case on the same app with History unsaid and switched off: History in the app menu on the routed face, the scene and the one face; the chevron where History would be the menu's only row; "As it was" in Activity on the routed face, and in a Shell over the declared views and over views that were never told; back to now when it is switched off under an open timeline; and `showHistory()`'s answer and the timeline it opens on every face and on the pages alone. `an-app-may-switch-its-history-off` (core) carries it from a document to the compiled app, refuses a value that is not true or false, finds `pages-history-not-a-boolean`, writes it back with `toDocument` and says it in a diff.

A hosted page before its pages face draws grows by 158 B minified, every face by 130 B, and the embed with the studio handed in by 105 B minified (about 30 B gzipped); the batch raises their budgets.

Compatibility: ops and primitives — unchanged. Stored formats — unchanged, but for one document: `pages` is read loosely so a key nobody honored still parsed, and a stored document that said `history` under `pages` as anything but true or false, which was accepted and ignored, is now refused. The wire — unchanged. The declaration and check finding codes gain `pages.history` and `pages-history-not-a-boolean`; nothing is taken away, and a declaration that does not say it draws as before. Derived tool names and input schemas — unchanged; `arrange-pages` does not take `history` yet. The JavaScript API gains `history` on the `PagesArrangement` type; nothing is taken away.

What Graview Cloud does: nothing it must. A History row in its own menu may be left out where the app's `pages.history` is `false`; `handle.showHistory()` answers `false` there either way.
