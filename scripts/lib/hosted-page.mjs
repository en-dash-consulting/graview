/**
 * WHAT A HOSTED PAGE CARRIES BEFORE THE APP DRAWS (FR-57).
 *
 * Graview Cloud's shell — every app on <slug>.graview.app — is `openRemote`
 * plus the embed over a document-compiled app, and it carried 1.11 MB of
 * framework up front: zod alone was 443 KB of it. This builds the same page
 * the way Cloud builds it (`packages/client/bundles.mjs` there: esbuild,
 * ESM, split, minified, for the browser, React bundled in, zod's locales cut
 * to English, `@graview/studio` stubbed to a studio that draws nothing) over
 * the vendors document, and reads what it carries from esbuild's metafile:
 * the entry and every chunk it imports outright, never one it imports only
 * when asked.
 *
 * The packages are read from the workspace's sources, as `bundle-budget.mjs`
 * reads them, with each package's own `sideEffects` honored, as a bundler
 * honors it in the tarball a stranger installs.
 */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { HOSTED_BUDGET_NAMES, readRaises } from "./bundle-budget.mjs";
import { hasSideEffects } from "./side-effects.mjs";
import { ownImports } from "./graview-sources.mjs";

/** What each face fetches as it is first drawn (`@graview/embed`'s doors). */
export const FACE_DOORS = {
  scene: ["embed/src/scene-face.tsx", "primitives/src/framework-views.ts"],
  pages: ["embed/src/pages-content.tsx", "primitives/src/framework-views.ts"],
};

/*
 * Bytes, minified. A page over either is over.
 *
 * Cloud's brief set 600 KB, and the page stood at 611 900 bytes (598 KB)
 * against it once the columns lens, template labels, currency, walks from
 * a set and the hidden-kind check had landed (FR-97–FR-101, FR-105). The
 * scene's own rules moved to the scene face and the frame's measures and
 * descent to files of their own (FR-104), and it is 589 079 bytes
 * (575 KB); Cloud's own shell built from the same sources agreed, 596.0 KB
 * before and 573.7 KB after, its own code in it.
 *
 * Then what only a fetched face, an agent's seat or the checker uses left
 * the barrels the page imports up front for subpaths of their own —
 * `@graview/core/blocks`, `/check`, `/scene` and `/figures` — since a
 * bundler places a whole module in every chunk that can reach it: 575 357
 * bytes (562 KB), and this round's features brought it to 583 715 (570 KB).
 *
 * Graview Cloud's shell holds itself to 595 KB with ~25 KB of its own on
 * top of this page, so the page has to stay near 565 KB for Cloud to have
 * room. Then what only a drawn view uses left the entries the frame imports
 * up front — the measured text, the kit's connector, the boundary, the
 * emphasis sets and the others placed (`@graview/react/drawing`), the
 * fields edited in place (`@graview/tools/edit`), the reader's pins, a
 * label's fit, and the arranging of a list (`@graview/core/arrange`) — and
 * it is 568 306 bytes (555 KB); Cloud's shell built from the same sources
 * measured 569 KB before and 554 KB after, against its 595. The claim is
 * that figure with 8 KB of headroom, so the room is spent on purpose: a
 * feature that needs it raises this number in the same change and says why.
 * The whole brand in the document (FR-124–FR-128) raised it to 567 KB, and
 * the notices that float (FR-133) took the page to 566.3 KB. The one app
 * bar (FR-131, FR-132) replaced the strip, the routed face's masthead and
 * its tabs with one bar, and fetches what is behind its tools when they are
 * first reached for — the person's menu, the problems' rows — and the blocks
 * a view is drawn with with the face that draws one: 574 574 bytes
 * (561.1 KB), against the 563 KB it was asked to come back under. Then a
 * brand's mark came to be read element by element as the browser reads it
 * before it is put in the page (the review after 0.1.15: the rules that
 * searched the string could be talked past), about 3.9 KB the page needs
 * before it draws the bar's logo: 579 107 bytes (565.5 KB). The claim is
 * that figure with about 1.5 KB of headroom: 567 KB, which leaves Cloud's
 * shell its ~25 KB under its 595 with 3 to spare. Reading a document's old
 * key names (FR-134) took it to 579 936 bytes (566.3 KB).
 *
 * Then the scene and the pages became two things on the bar, and the places
 * left it (FR-137, FR-138): measured at 583 543 bytes (569.9 KB), 3 607
 * more. What costs what, minified: the bar itself 2.4 KB — the switch (two
 * buttons, their two marks), the place control and the list it opens (the
 * home, the Lists and the Pictures, each with its mark, grouped and
 * labeled), the phone's place line, and their rules (4.4 KB of CSS where
 * 3.5 KB were), less the tabs' measuring and "More" they replace; the embed
 * 0.8 KB — opening on the home view at a desk (FR-136), the switch's two
 * faces, and the place line in the frame's own height; the scene's name
 * on the switch and its old spelling read as the new 0.1 KB. The claim
 * rises by that and no more: 570.5 KB, which leaves Cloud's shell 24.5 KB
 * under its 595. The review after 0.1.16 (a long word cut on the switch,
 * the narrow embed's way back to the pages) paid for itself by saying an
 * address within the app one way in the embed where it said it four:
 * 583 814 bytes (570.1 KB). The bar fitting its box (it lays itself out
 * by its own width: Find a small box that says its shortcut, the switch's
 * marks alone when its words do not fit, the name broken only between
 * words, a phone's Find list the bar's width) took it from 583 896 to
 * 586 278 bytes (572.5 KB), 2 382 more: the bar's rules 1.0 KB, weighing
 * whether the switch's words fit 0.9 KB, the shortcut and the slot 0.5 KB.
 * The claim rises by that: 572.8 KB, which leaves Cloud's shell 22.2 KB
 * under its 595. FR-140 (a pick kept for the routed face until it listens)
 * took it to 586 433 bytes (572.7 KB), inside the claim.
 *
 * Then, over the bar that fits its box and FR-140, a part fetched as it is
 * first drawn came to try again after it failed to arrive, and to say so in
 * its place rather than throw into the embed (FR-139): Cloud's realtime
 * harness took the browser offline before the person's menu had arrived,
 * and the menu was broken until a reload. `lazyModule` and its one line
 * with "Try again" (2.1 KB, most of it the line and keeping the keyboard on
 * what arrives), `retryingImport` (0.5 KB), the menu fetched when the page
 * is idle and online, and the guest host's worker asked for again: 589 642
 * bytes (575.8 KB), 3 209 more. The claim rises by that and no more:
 * 576.0 KB, which leaves Cloud's shell 19 KB under its 595.
 * A selected record drawn once (FR-141–FR-143: a relation said in its words,
 * the record in focus held to its box, drawn with the scene), over FR-139,
 * took it to 589 828 bytes (576.0 KB), 186 more; the claim rises by that
 * with about 0.2 KB of room: 576.2 KB, which leaves Cloud's shell 18.8 KB
 * under its 595.
 *
 * A lens double-clicked from Up opening it (the one stop down into a
 * picture that the bar's places and `go.place` now share), over the security
 * review before 0.1.18, took it to 590 033 bytes, 41 more than without it;
 * the claim rises by 0.1 KB to 576.3 KB, which leaves Cloud's shell 18.7 KB
 * under its 595.
 * Views beside editing (FR-149–FR-151), long text on a record page
 * (FR-146–FR-148) and the places in the bar (FR-144, FR-145), landed in
 * one integration over a record drawn once, the security review before
 * 0.1.18 and a lens double-clicked from Up, took it to 597 234 bytes
 * (583.2 KB), 7 201 more; the claim rises
 * by that with about 0.2 KB of room: 583.4 KB, which leaves Cloud's shell
 * 11.6 KB under its 595.
 * The review after 0.1.17 (the pages face's Ask and its drawer placed inside
 * their embed's box, a pane hung from a control in an embed kept inside it,
 * a notice put away while its embed is scrolled out of the window) took it
 * to 597 503 bytes (583.5 KB), 269 more; the claim rises by that with about
 * 0.1 KB of room: 583.6 KB, which leaves Cloud's shell 11.4 KB under its 595.
 * The seat floating and quiet took it to 598 806 bytes (584.8 KB), 1 303
 * more: the conversation is the app's now, held by the provider every face
 * draws under (`seat-talk.ts`), so a face switch keeps it. The field itself
 * is drawn with each face, and its panel, the conversation and what it
 * offers are fetched when it is first opened; the scene's face before it
 * draws is 28 KB smaller for the rail that left it. The claim rises by that
 * with about 0.2 KB of room: 585.0 KB, which leaves Cloud's shell 10 KB
 * under its 595.
 * The seat taking you where you ask and drawing a view kept as a lens took
 * it to 600 716 bytes (586.6 KB), 1 858 more over the resolver's and the
 * drafting engine's own branches (598 858): the lenses a reader kept,
 * laid beside the app's own places as a face opens (`reader-lenses.ts`, a
 * place registered `beside` and taken away again in the view registry),
 * the host's `onKeepLens` carried by the provider, a drawn view held with
 * the conversation, and the day the app is pinned to (`Store.today`). The
 * frame a view is drawn in, the resolver, the drafting engine and keeping
 * are fetched when asked, and `@graview/tools/keep` never. The claim rises
 * by that with about 0.2 KB of room: 586.8 KB, which leaves Cloud's shell
 * 8.2 KB under its 595.
 * The cleanup after the seat, over main at 600 647 bytes (586.6 KB), took
 * it to 591 125 (577.3 KB), 9 522 fewer: the district's card and drive-in,
 * the altitude control, the others in the city and the seat's marks — about
 * 9.8 KB of rules only the scene draws — left the frame's sheet, which every
 * face draws up front, for the scene face's (`sceneCss`); a keystroke in
 * Find fitting one frame at a hub added about 0.4 KB. The claim falls to
 * that with about 0.2 KB of room: 577.5 KB, which leaves Cloud's shell
 * 17.5 KB under its 595.
 * The scene wearing the one bar, over the cleanup at 577.3 KB, took it to
 * 578.0 KB: a day said as it is read in every rule's sentence and template
 * and a record's facts, a choice as it is declared (the stored value kept
 * for the edit control), and the bar's place for the scene's own tool —
 * less the place tabs' rules, which left the frame's sheet for the tabs'
 * own, and the channel's words (`viaSaid`), which left the author's module
 * for one Activity fetches with the scene. 578.2 KB, which leaves Cloud's
 * shell 16.8 KB under its 595.
 * The small truths after the cleanup took it from 591 851 bytes to 592 086
 * (578.2 KB), 235 more: a place's, a kind's list's and a record's address
 * said by one rule each (`placePath`, `kindPath`, `recordPath`,
 * `sharesItsName`) where search, the places and the seat each spelled their
 * own, `pluralOf` and `actTitle`, and the keyboard's landing asking only
 * while its window is open. The claim rises by that: 578.5 KB, which leaves
 * Cloud's shell 16.5 KB under its 595. A press on a control while the
 * keyboard is nowhere landing it beside the control when it goes (Firefox
 * and Safari on macOS focus no button on click) and a plural standing alone
 * as a label (`pluralLabel`) took it to 592 412 bytes (578.5 KB), 326 more:
 * 578.8 KB, which leaves Cloud's shell 16.2 KB under its 595. The host
 * deciding the AI once — no reader's rung kept in storage, no picker in
 * the person's menu — took it to 591 662 bytes (577.8 KB), 750 fewer:
 * 578.0 KB, which leaves Cloud's shell 17.0 KB under its 595. The switch's
 * Scene landing where the scene opens from a page that held nothing in it
 * (FR-157: `holdsNothing`, `whereTheSceneOpens`, the opening view handed to
 * the address bar and the faces) took it to 592 042 bytes (578.2 KB), 380
 * more: 578.4 KB, which leaves Cloud's shell 16.6 KB under its 595. A
 * rule saying its shape, over FR-157 — the standing counting rules broken,
 * and a document's rule keeping what its line is said from, the words
 * themselves fetched with what draws a problem (`@graview/core/lines`) —
 * took it to 592 120 (578.2 KB), 78 more: still under 578.4 KB. The bar
 * ranking its places over both (FR-145: the primary ones stand, six at
 * most, from `pages.primary` or the kinds that support the others worked
 * out of the declaration) took it to 593 378 bytes (579.5 KB), 1 258 more;
 * the list's arranging moved behind a door of its own (its lists fetched
 * when one is first opened), so nothing of it is up front. 579.7 KB, which
 * leaves Cloud's shell 15.3 KB under its 595.
 *
 * THEN THE HEADROOM CAME BACK (FR-179). 0.1.28 measured 587 206 bytes
 * (573.4 KB, 199.2 KB gzipped) against 579.7, and Cloud's shell 562 of its
 * 570. What only a fetched face, a form or the seat uses left the barrels a
 * page imports up front — the matcher (`@graview/core/search`, handed to
 * the provider by the scene and the Find box that search), a record read
 * in words and an argument's shape (`@graview/core/words`), an act's
 * answer to its seat, every place an app has and the order things are made
 * in (`@graview/core/seat`), the grammar of an address's arrangement apart
 * from what a kind can be arranged by, a card's sizes
 * (`@graview/layout/sizes`) — and a frame guest's host is fetched as the
 * view is first drawn (`@graview/guest/host/frame`): 556 818 bytes
 * (543.8 KB, 187.4 KB gzipped) over main with FR-174, FR-175, FR-177 and
 * the pages' filters, 32 388 fewer than main before it (589 206). The base is that with
 * 10.2 KB of room (4.1 KB gzipped) — the 8 KB or so that FR-171, FR-172,
 * FR-173, FR-176 and FR-178 need up front, landing beside this, and a
 * little over — and it is not edited upward again: a change that spends more files
 * a raise in `scripts/budget-raises/` naming `"a hosted page"`, the bytes
 * it adds, and the changeset that says the kilobytes it adds up front
 * (`hostedRaises`).
 *
 * AND ROOM AGAIN (the headroom after 0.1.29). The wave before 0.1.29 left
 * the page at 564 089 bytes (550.9 KB, 191.4 KB gzipped): 94 bytes gzipped
 * of room. 20.6 KB of it was zod's JSON-Schema writer
 * (`json-schema-processors`, `to-json-schema`), which only the seat calls to
 * write an act's tool — fetched when first asked — but which rode up front
 * because every zod barrel the page imports to build an app's fields reaches
 * it. A tool's schema is written by graview from `_zod.def`
 * (`core/src/schema/to-json-schema.ts`, held equal to zod's by
 * `a-tool-schema-is-written-as-zod-writes-it`), so nothing on a page calls
 * zod's writer and no chunk carries it: 542 940 bytes (530.2 KB, 185.0 KB
 * gzipped), 21 149 fewer (6 561 gzipped). The base is that with about 8 KB
 * of room (3 KB gzipped), lowered from 554.0 and 191.5.
 *
 * THEN THE CHUNKS (the headroom after 0.1.29, again). The round's own
 * features, repeating dates and field-level sight among them, took the page
 * to 549 727 bytes (536.8 KB, 187.9 KB gzipped): 144 bytes gzipped of room. Three moves gave it:
 * every door imports the barrel the page drew first (TIED DOORS, in
 * `primitives/src/frame.ts`), so the page loads 13 chunks before it draws
 * where it loaded 23, each compressed alone with its own names in and out;
 * what draws a notice is fetched with the first (`notice-stacks.tsx`, and
 * `notice-place.ts` off `@graview/primitives/frame`); and what only fetched
 * faces say left the barrels (`edgeWords` and `valueWords` to
 * `@graview/core/words`, a face's moves to `@graview/layout/view-moves`):
 * 541 994 bytes (529.3 KB, 182.9 KB gzipped), 7 733 fewer (5 114 gzipped).
 * The base is that with about 8 KB of room (3.5 KB gzipped, for the money
 * formats still to land and a margin), lowered from 538.0 and 188.0.
 */
export const HOSTED_PAGE_BASE = { minified: 537.5 * 1024, gzipped: 186.4 * 1024, zod: 150 * 1024 };

/** What the page weighed before the last move that gave room back, said beside what it weighs now (docs/hosted-page.md, the release notes). */
export const HOSTED_PAGE_BEFORE = {
  move: "its doors were tied to what it draws first and what draws a notice came to be fetched with the first (the headroom after 0.1.29, again)",
  compiles: { minified: 549_727, gzipped: 192_368 },
  handed: { minified: 507_528, gzipped: 177_639 },
};

/** The vendors document Cloud's tests are written against, kept here too. */
export const VENDORS = "packages/core/tests/document/fixtures/vendors.gdd.json";

/*
 * Cloud's shell, cut to what decides what it bundles: the document compiled
 * in the page, the room opened with ship's client, the embed mounted with
 * `studio: false`, and a Tier 2 view drawn in a sandboxed frame. The document
 * is fetched, as Cloud fetches it, so the page is the framework and not the
 * app.
 */
export const HOSTED_PAGE_ENTRY = `
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { mount } from "@graview/embed";
import { guestView } from "@graview/guest/host";
import { openRemote } from "@graview/ship/browser";

const root = document.getElementById("graview-app");
const opened = await (await fetch("/graview/document")).json();
const compiled = compileDocumentWithoutCheck(opened.document);
if (!compiled.ok) throw new Error("does not compile");
const me = { kind: "human", id: opened.principal.id, roles: opened.principal.roles };
const remote = await openRemote({ app: compiled.app, url: location.origin, principal: me, live: true, subprotocol: true, pollMs: 1200, openTimeoutMs: 3000 });
mount(root, {
  // The routed face and its scene, which this harness holds: an embed draws the one face unless told otherwise.
  sceneUnderPages: false,
  app: compiled.app,
  store: remote.store,
  principal: me,
  presence: remote.presence,
  studio: false,
  face: window.innerWidth < 768 ? "pages" : "graview",
  bar: true,
  height: "100dvh",
  label: compiled.app.name,
  heading: 1,
  views: (_schema, registry) => { registry.register("vendor", { cardinality: "one", fidelity: "full" }, guestView({ url: "https://example.org/view.html", name: "card" })); return registry; },
});
`;

/*
 * THE SAME SHELL, HANDED A COMPILED APP (FR-123). Cloud compiles the
 * document on its server at every change; its `/graview/document` answer
 * carries `compiled: serializeCompiled(compileDocument(document))` beside
 * the document, and the shell builds the app from it with
 * `appFromOrCompile` — which fetches the compiler only when the compiled
 * app is missing or of a format this build cannot read. Everything is
 * imported from `@graview/core/compiled`: the document barrel, imported up
 * front for anything at all, would bring the compiler back.
 */
export const HOSTED_PAGE_COMPILED_ENTRY = HOSTED_PAGE_ENTRY.replace(
  `import { compileDocumentWithoutCheck } from "@graview/core/document";`,
  `import { appFromOrCompile, sayFindings } from "@graview/core/compiled";`,
).replace(
  `const compiled = compileDocumentWithoutCheck(opened.document);\nif (!compiled.ok) throw new Error("does not compile");`,
  `const compiled = await appFromOrCompile(opened);\nif (!compiled.ok) throw new Error(sayFindings(compiled.findings));`,
);
if (!HOSTED_PAGE_COMPILED_ENTRY.includes("appFromOrCompile(opened)")) throw new Error("the hosted page's entry no longer compiles its document where the compiled variant expects");

/*
 * THE SAME SHELL, KEEPING "NOTIFY ME" ON ITS HOST'S STORE (FR-182): the
 * sheet and Activity's list read and write `remoteSubscriptions` over the
 * served route instead of the page's memory. The client half is a module of
 * its own, so asking the route carries none of the rule language its answer
 * judges a subscription with; before the split it brought the expression
 * and template parsers into the first chunk, 10.1 KB up front.
 */
export function keepingSubscriptions(entry) {
  const kept = entry
    .replace(`import { openRemote } from "@graview/ship/browser";`, `import { openRemote, remoteSubscriptions } from "@graview/ship/browser";`)
    .replace(`  presence: remote.presence,\n`, `  presence: remote.presence,\n  subscriptions: remoteSubscriptions({ url: location.origin, principal: me }),\n`);
  if (!kept.includes("subscriptions: remoteSubscriptions(")) throw new Error("the hosted page's entry no longer mounts where the subscribed variant expects");
  return kept;
}

/*
 * Bytes, minified, of the page handed a compiled app. It measured 525 197
 * bytes (512.9 KB) when it arrived, 44 KB under the page that compiles in
 * the browser; Cloud's shell built from the same sources measured 554.8 KB
 * compiling and 511.4 KB handed the compiled app. The claim is that figure
 * with about 7 KB of headroom, spent on purpose as the other budget's is.
 * Raised to 523 KB for the whole brand in the document (FR-124–FR-128),
 * measured at 521.0 KB, and 522.6 KB with the notices that float (FR-133).
 * The one app bar (FR-131, FR-132) brought it to 529 773 bytes (517.4 KB):
 * 2.4 KB short of the 515 it was asked for, which FR-133's placing of a
 * notice (1.7 KB up front) took while it was built. A brand's mark read
 * element by element as the browser reads it (the review after 0.1.15)
 * took it to 534 306 bytes (521.8 KB). The claim is that figure with about
 * 1 KB of headroom: 523 KB. Reading old key names (FR-134) took it to
 * 535 157 bytes (522.6 KB). The switch and the place list (FR-137, FR-138)
 * and opening on the home view (FR-136) took it to 538 735 bytes
 * (526.1 KB), 3 578 more, the same bar and embed as the page that compiles
 * (above); the claim rises by that: 526.5 KB. The review after 0.1.16
 * left it at 539 006 bytes (526.4 KB), as above. The bar fitting its box
 * took it from 539 090 to 541 472 bytes (528.8 KB), the same 2 382 as the
 * page that compiles (above); the claim rises by that: 528.8 KB. A pick
 * made the moment the place list opens going to its place (FR-140: a path
 * asked for before the routed face listens, kept for it) took it to
 * 541 627 bytes (528.9 KB), 155 more; the claim rises by that: 529.0 KB.
 * A lazy part that tries again after it failed to arrive (FR-139), over
 * the bar that fits its box and FR-140, took it to 544 890 bytes (532.1 KB),
 * 3 263 more, as above: 532.25 KB.
 * A selected record drawn once (FR-141–FR-143), over FR-139, the same 186
 * bytes as the page that compiles, took it to 545 076 bytes (532.3 KB); the
 * claim rises by that with about 0.1 KB of room: 532.4 KB. The security
 * review before 0.1.18 (a retry imports only a chunk on the bundle's own
 * origin, and a link's pins and dimensions have no prototype) adds 169
 * bytes: 532.6 KB.
 * The same integration (FR-144–FR-151) took it to 551 604 bytes
 * (538.7 KB); the claim rises by that with about 0.1 KB of room: 538.8 KB.
 * The review after 0.1.17, the same 269 bytes as the page that compiles,
 * took it to 551 873 bytes (538.9 KB): 539.0 KB.
 * The seat floating and quiet, the same 1 303 bytes as the page that
 * compiles, took it to 553 176 bytes (540.2 KB): 540.4 KB.
 * The seat taking you where you ask and drawing a view kept as a lens, the
 * same reader's lenses and host's keeping as the page that compiles, took
 * it to 555 091 bytes (542.1 KB): 542.2 KB.
 * The cleanup after the seat, the same scene's rules moved to the scene
 * face's sheet as the page that compiles (above), took it from main's
 * 555 022 bytes (542.0 KB) to 545 500 (532.7 KB): 533.0 KB.
 * The scene wearing the one bar, the same days, choices and bar as the
 * page that compiles, took it to 533.4 KB: 533.6 KB.
 * The small truths after the cleanup, the same 235 bytes as the page that
 * compiles, took it to 546 459 bytes (533.65 KB): 533.9 KB. The keyboard
 * in Firefox and a plural as a label, the same 326 bytes, took it to
 * 546 786 (534.0 KB): 534.2 KB. The host deciding the AI once, the same
 * 750 bytes fewer, took it to 546 036 (533.2 KB): 533.4 KB. The scene
 * from a page that held nothing (FR-157), the same 380 bytes, took it to
 * 546 415 (533.6 KB): 533.8 KB. A rule saying its shape, over FR-157,
 * the same few bytes, took it to 546 566 (533.75 KB): still under 533.8 KB.
 * The bar ranking its places over both, the same as the page that
 * compiles, took it to 547 775 (534.9 KB): 535.2 KB.
 *
 * FR-179 took it from 0.1.28's 546 203 bytes (533.4 KB, 185.1 KB gzipped)
 * to 515 126 (503.1 KB, 173.1 KB gzipped), 32 390 fewer than main before
 * it (547 516), by the same moves as the page that compiles (above). The
 * base is that with 10.4 KB of room (4.4 KB gzipped) for the same five
 * features, raised only as that one is: by a file in
 * `scripts/budget-raises/` naming `"a hosted page handed a compiled app"`
 * and its changeset.
 *
 * The headroom after 0.1.29 took it from 522 312 bytes (510.1 KB, 177.0 KB
 * gzipped) to 501 163 (489.4 KB, 170.6 KB gzipped), the same 21 149 fewer
 * as the page that compiles (above): zod's JSON-Schema writer off the page.
 * The base is that with about 8 KB of room (2.9 KB gzipped), lowered from
 * 513.5 and 177.5. The chunks, the notices and the barrels (above) took it
 * from 507 528 bytes (495.6 KB, 173.5 KB gzipped) to 499 794 (488.1 KB,
 * 168.5 KB gzipped), 7 734 fewer (5 109 gzipped): 496.0 KB (172.0 gzipped),
 * lowered from 497.5 and 173.5.
 */
export const HOSTED_PAGE_COMPILED_BASE = { minified: 496.0 * 1024, gzipped: 172.0 * 1024 };

/*
 * A RAISE OF A HOSTED PAGE'S BUDGET SAYS ITSELF (FR-179). Each hosted page's
 * budget is its base plus the raises filed for it in `scripts/budget-raises/`
 * — `{ "budget": "a hosted page", "minified": <bytes>, "gzipped": <bytes>,
 * "changeset": "<name>.md", "note": "…" }` — and a raise names the changeset
 * that ships it, which says the kilobytes it adds up front as this writes
 * them (`raiseSaid`: "1.2 KB"). A changeset that is still pending is read
 * here, so the test fails the change that spends more than it says; on a
 * pull request, `scripts/require-changeset.mjs` also asks that the raise and
 * its changeset arrive together.
 */
export const raiseSaid = (raise) => `${(raise.minified / 1024).toFixed(1)} KB`;

/** The hosted raises among `raises`, each judged: a budget it names, whole bytes, a note, and the changeset that says it. */
export function hostedRaises(raises, { changesets } = {}) {
  const hosted = raises.filter((raise) => HOSTED_BUDGET_NAMES.includes(raise.budget));
  for (const raise of hosted) {
    const where = `scripts/budget-raises/${raise.file ?? "(a raise)"}`;
    for (const size of ["minified", "gzipped"]) {
      if (!Number.isInteger(raise[size]) || raise[size] <= 0) throw new Error(`${where} must say how many bytes ${size} it adds to ${raise.budget} up front, as a whole number above 0`);
    }
    if (typeof raise.note !== "string" || raise.note.trim().length < 20) throw new Error(`${where} carries no note: say what grew, why, and what it measured, in a sentence`);
    if (typeof raise.changeset !== "string" || !/^[\w.-]+\.md$/.test(raise.changeset)) throw new Error(`${where} names no changeset: a hosted page's raise names the changeset that says it ("changeset": "<name>.md")`);
    const text = changesets?.(raise.changeset);
    if (text !== undefined && !text.includes(raiseSaid(raise))) {
      throw new Error(`${where} adds ${raiseSaid(raise)} to ${raise.budget} up front, and .changeset/${raise.changeset} does not say so: say "${raiseSaid(raise)}" more up front in it`);
    }
  }
  return hosted;
}

/** A pending changeset's text, or undefined once it has been spent by a release. */
export const pendingChangeset = (repo) => (name) => {
  const path = join(repo, ".changeset", name);
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
};

/** A hosted page's base with the raises filed for it. */
export function withHostedRaises(base, name, raises) {
  const mine = raises.filter((raise) => raise.budget === name);
  return {
    ...base,
    minified: base.minified + mine.reduce((sum, raise) => sum + raise.minified, 0),
    gzipped: base.gzipped + mine.reduce((sum, raise) => sum + raise.gzipped, 0),
    raises: mine.map((raise) => raise.file),
  };
}

const REPO = resolve(dirname(new URL(import.meta.url).pathname), "..", "..");
export const HOSTED_RAISES = hostedRaises(readRaises(), { changesets: pendingChangeset(REPO) });
/** What the page that compiles holds to up front: its base, and every raise filed for it. */
export const HOSTED_PAGE_BUDGET = withHostedRaises(HOSTED_PAGE_BASE, HOSTED_BUDGET_NAMES[0], HOSTED_RAISES);
/** What the page handed a compiled app holds to up front. */
export const HOSTED_PAGE_COMPILED_BUDGET = withHostedRaises(HOSTED_PAGE_COMPILED_BASE, HOSTED_BUDGET_NAMES[1], HOSTED_RAISES);

/** What only compiling a document needs, none of which a page handed a compiled app carries up front. */
export const COMPILER_MODULES = [
  "core/src/document/compile.ts",
  "core/src/document/views.ts",
  "core/src/document/schema.ts",
  "core/src/document/upgrade.ts",
  "core/src/document/computed.ts",
  "core/src/document/to-document.ts",
  "core/src/document/template-parse.ts",
  "core/src/document/expr/parse.ts",
  "core/src/document/expr/analyze.ts",
];

/*
 * WHERE A DOCUMENT'S CHECKS ARE WRITTEN (Graview HQ
 * feature:f-hosted-page-leaves-the-checker-out): what the checked compile
 * (`compileDocument`, `@graview/core/check`) and the composer judge a
 * document by beyond what the app it compiles to relies on: its sights,
 * grants and memberships, what a view's blocks say and name
 * (feature:f-view-checks-off-the-page), and every sentence that says to its
 * author what to fix. A code added to any of them, with its words, must cost a hosted
 * page nothing up front.
 */
export const CHECKER_WORDS = ["core/src/document/judge.ts", "core/src/document/sight-conditions.ts", "core/src/document/compile-checked.ts", "core/src/document/view-check.ts"];

/** Each of these modules with a kilobyte of words more, said at its top level: kept in any bundle that reaches the module at all. */
export function withWordsAdded(repo, modules = CHECKER_WORDS) {
  const files = new Set(modules.map((module) => join(repo, "packages", module)));
  const words = "a check the checker added, and the sentence that tells its author what to fix: ".repeat(13);
  return {
    name: "with-words-added",
    setup(b) {
      b.onLoad({ filter: /\.ts$/ }, (args) => {
        if (!files.has(args.path)) return undefined;
        return { contents: `${readFileSync(args.path, "utf8")}\n;(globalThis as { checkerWords?: string }).checkerWords = ${JSON.stringify(words)};\n`, loader: "ts", resolveDir: dirname(args.path) };
      });
    },
  };
}

/** zod's ~50 translated message packs, resolved to English alone (Cloud's `englishOnly`). */
export const englishOnly = {
  name: "zod-english-only",
  setup(b) {
    b.onResolve({ filter: /\/locales\/index\.js$/ }, (args) => {
      if (!args.importer.includes(`${sep}zod${sep}`)) return undefined;
      return { path: resolve(dirname(args.importer), args.path), namespace: "zod-locales" };
    });
    b.onLoad({ filter: /.*/, namespace: "zod-locales" }, (args) => ({
      contents: `export { default as en } from ${JSON.stringify(join(dirname(args.path), "en.js"))};`,
      resolveDir: dirname(args.path),
    }));
  },
};

/** The shell carries no studio, not even unopened (Cloud's `noStudio`). */
export const noStudio = {
  name: "no-studio",
  setup(b) {
    b.onResolve({ filter: /^@graview\/studio$/ }, () => ({ path: "no-studio", namespace: "no-studio" }));
    b.onLoad({ filter: /.*/, namespace: "no-studio" }, () => ({ contents: "export function StudioPlace() { return null; }", loader: "js" }));
  },
};

/** Every import the page makes only when asked, left out: what the first chunk needs for itself, and no more. */
const leaveDoorsShut = {
  name: "leave-doors-shut",
  setup(b) {
    b.onResolve({ filter: /.*/ }, (args) => (args.kind === "dynamic-import" ? { path: args.path, external: true } : undefined));
  },
};

/** `@graview/*` from the workspace's sources, with the package's `sideEffects` as its tarball declares it. */
export function workspaceSources(repo) {
  return {
    name: "workspace-sources",
    setup(b) {
      // A package's own imports (`#graview-core/compiler`), to their sources, as `graviewSources` resolves them.
      const own = ownImports(repo);
      b.onResolve({ filter: /^#graview-/ }, (args) => {
        const found = own.get(args.path);
        return found && existsSync(found) ? { path: found } : { errors: [{ text: `${args.path} has no source in packages/*/src` }] };
      });
      b.onResolve({ filter: /^@graview\/[^/]+(\/.*)?$/ }, (args) => {
        const [, pkg, sub] = args.path.match(/^@graview\/([^/]+)(?:\/(.*))?$/);
        const root = join(repo, "packages", pkg);
        if (!existsSync(join(root, "src"))) return undefined;
        const src = join(root, "src");
        const candidates = sub ? [join(src, `${sub}.ts`), join(src, `${sub}.tsx`), join(src, sub, "index.ts")] : [join(src, "index.ts")];
        const found = candidates.find((candidate) => existsSync(candidate));
        if (!found) return { errors: [{ text: `${args.path} has no source in packages/${pkg}/src` }] };
        const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
        // The source stands for the tarball's file it builds: kept for nothing but its effect when the package names either (FR-209).
        const file = relative(root, found).split(sep).join("/");
        return { path: found, sideEffects: hasSideEffects(manifest, file) || hasSideEffects(manifest, file.replace(/^src\//, "dist/").replace(/\.tsx?$/, ".js")) };
      });
    },
  };
}

/** Which package an input of the metafile belongs to. */
export function packageOf(input) {
  const own = input.match(/(?:^|\/)packages\/([^/]+)\/src\//);
  if (own) return `@graview/${own[1]}`;
  if (input.startsWith("zod-locales:")) return "zod";
  const modules = input.split("node_modules/");
  if (modules.length > 1) {
    const rest = modules[modules.length - 1].split("/");
    return rest[0].startsWith("@") ? `${rest[0]}/${rest[1]}` : rest[0];
  }
  return "(the page)";
}

/**
 * Bundle the hosted page as Cloud bundles it, and say what it carries up
 * front and what only when asked. `eagerOnly` leaves every door shut (each
 * dynamic import external): what the first chunk needs for itself.
 * `files` is the chunks as built, for a reader of the code itself.
 */
export async function measureHostedPage(repo, entry = HOSTED_PAGE_ENTRY, { minify = true, eagerOnly = false, plugins = [] } = {}) {
  const require = createRequire(join(repo, "packages", "embed", "package.json"));
  const esbuild = require("esbuild");
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: join(repo, "packages", "embed"), loader: "js" },
    bundle: true,
    format: "esm",
    splitting: true,
    platform: "browser",
    target: "es2022",
    minify,
    metafile: true,
    write: false,
    outdir: join(repo, "out"),
    entryNames: "[name].[hash]",
    chunkNames: "chunk.[hash]",
    define: { "process.env.NODE_ENV": '"production"' },
    // `plugins` first: one that rewrites a source (`withWordsAdded`) loads it before the workspace's own resolution reads it.
    plugins: [...plugins, ...(eagerOnly ? [leaveDoorsShut] : []), englishOnly, noStudio, workspaceSources(repo)],
    logLevel: "silent",
  });
  const outputs = result.metafile.outputs;
  /** The metafile's name for a chunk as built: each is named by its own hash. */
  const outputOf = (file) => Object.keys(outputs).find((key) => key.split("/").pop() === file.path.split(sep).pop());
  /** A chunk and every chunk it imports outright: what is fetched before it runs. */
  const closure = (from) => {
    const found = new Set([from]);
    for (const file of found) for (const one of outputs[file].imports) if (one.kind === "import-statement" && outputs[one.path]) found.add(one.path);
    return found;
  };
  const [entryChunk] = Object.entries(outputs).find(([, output]) => output.entryPoint === "<stdin>");
  const eager = closure(entryChunk);
  const lazy = Object.keys(outputs).filter((file) => file.endsWith(".js") && !eager.has(file));
  const sumBy = (files, key) => {
    const sums = {};
    for (const file of files) for (const [input, { bytesInOutput }] of Object.entries(outputs[file].inputs)) if (bytesInOutput > 0) sums[key(input)] = (sums[key(input)] ?? 0) + bytesInOutput;
    return Object.fromEntries(Object.entries(sums).sort((a, b) => b[1] - a[1]));
  };
  const byPackage = (files) => sumBy(files, packageOf);
  const byModule = (files) => sumBy(files, (input) => input.replace(/^.*node_modules\//, "").replace(/^.*packages\//, ""));
  const bytes = (files) => [...files].reduce((sum, file) => sum + outputs[file].bytes, 0);
  /*
   * EACH DOOR: a module the page imports only when asked, and what asking
   * for it costs on top of what is already up front — so a face that is
   * fetched to draw is said as such, not hidden in "when asked".
   */
  const doors = Object.entries(outputs)
    .filter(([file, output]) => output.entryPoint && output.entryPoint !== "<stdin>" && !output.entryPoint.startsWith("no-studio") && !eager.has(file))
    .map(([file, output]) => {
      const more = [...closure(file)].filter((one) => !eager.has(one));
      return { module: byModuleName(output.entryPoint), minified: bytes(more), packages: byPackage(more) };
    })
    .sort((a, b) => b.minified - a.minified);
  /*
   * BEFORE EACH FACE DRAWS: what is up front, and what the face fetches as
   * it is first drawn — its own chunk and the framework's views, which every
   * face fetches beside it (FACE_DOORS). Not a budget of Cloud's; said so a
   * face that is merely moved out of the first chunk is not called smaller.
   */
  const doorChunk = (module) => Object.keys(outputs).find((file) => outputs[file].entryPoint && byModuleName(outputs[file].entryPoint) === module);
  const faces = Object.fromEntries(
    Object.entries(FACE_DOORS).map(([face, modules]) => {
      const fetched = new Set(modules.map(doorChunk).filter(Boolean).flatMap((file) => [...closure(file)]).filter((file) => !eager.has(file)));
      return [face, { minified: bytes(eager) + bytes(fetched), fetched: bytes(fetched), packages: byPackage(new Set([...eager, ...fetched])) }];
    }),
  );
  const upFront = byPackage(eager);
  const minified = bytes(eager);
  const zod = upFront.zod ?? 0;
  // Gzipped as a server sends it: each chunk on its own.
  const gzipped = minify ? result.outputFiles.filter((file) => eager.has(outputOf(file))).reduce((sum, file) => sum + gzipSync(file.contents, { level: 9 }).length, 0) : 0;
  const budget = entry === HOSTED_PAGE_ENTRY ? HOSTED_PAGE_BUDGET : entry === HOSTED_PAGE_COMPILED_ENTRY ? HOSTED_PAGE_COMPILED_BUDGET : undefined;
  return {
    upFront: { minified, gzipped, zod, chunks: eager.size, packages: upFront, modules: byModule(eager) },
    whenAsked: { minified: bytes(lazy), chunks: lazy.length, packages: byPackage(lazy), doors },
    beforeDrawn: faces,
    budget,
    metafile: result.metafile,
    files: result.outputFiles,
    over: budget !== undefined && (minified > budget.minified || (minify && gzipped > budget.gzipped) || zod > (budget.zod ?? Infinity)),
  };
}

/*
 * WHAT A PAGE ASKS FOR AT ONCE. A page split into chunks is fetched a level
 * at a time: the browser reads the entry before it learns the chunks it
 * imports, and a face's chunk before the ones the face imports — four round
 * trips before the face can draw, each half a second on a phone's network.
 * Named in the page's head as `modulepreload`, the entry's chunks and the
 * opening face's are all asked for as the head is read; and the document a
 * shell fetches first (`fetch`), beside them. And what the face opens as it
 * first draws (`chunks`: `firstDrawChunks` from `@graview/embed/first-draw`,
 * FR-194), which it would otherwise ask for only once it had run.
 */
/** Fetched with every face, beside it (`preload` in `@graview/embed`): what draws a notice. */
const WITH_EVERY_FACE = ["primitives/src/notice-stacks.tsx"];

export function preloadLinks(metafile, { entry, faces = [], fetches = [], chunks = [] }) {
  const outputs = metafile.outputs;
  const closure = (from) => {
    const found = new Set([from]);
    for (const file of found) for (const one of outputs[file].imports) if (one.kind === "import-statement" && outputs[one.path]) found.add(one.path);
    return found;
  };
  const named = (file) => file.split("/").pop();
  const entryFile = Object.keys(outputs).find((file) => named(file) === entry);
  if (!entryFile) throw new Error(`no output is called ${entry}`);
  const doorFiles = [...faces.flatMap((face) => FACE_DOORS[face]), ...(faces.length > 0 ? WITH_EVERY_FACE : [])]
    .map((module) => Object.keys(outputs).find((file) => outputs[file].entryPoint && byModuleName(outputs[file].entryPoint) === module))
    .filter(Boolean);
  const files = new Set([...closure(entryFile), ...doorFiles.flatMap((file) => [...closure(file)])]);
  const later = [...new Set(chunks.filter((file) => outputs[file]).flatMap((file) => [...closure(file)]).filter((file) => !files.has(file) && file !== entryFile))];
  files.delete(entryFile);
  return [
    ...fetches.map((path) => `<link rel="preload" href="${path}" as="fetch" crossorigin="anonymous">`),
    ...[...files].map((file) => `<link rel="modulepreload" href="/${named(file)}">`),
    ...(later.length > 0 ? [`<script>${afterTheFace(later.map((file) => `/${named(file)}`))}</script>`] : []),
  ].join("\n");
}

/*
 * WHAT THE FACE OPENS, ASKED FOR AS SOON AS THE FACE HAS ARRIVED (FR-194).
 * Named in the head beside the face's own chunks, the doors a face opens as
 * it first draws took a phone's network from the face itself: the face
 * drew 0.65 s later. Asked for once every chunk the head names has
 * arrived, they take nothing from the face, and are on their way before
 * the face has run and asked for them — the round trip it would wait
 * through is gone. An inline script, read as the head is: the links it
 * waits on cannot have loaded before it runs.
 */
export function afterTheFace(hrefs) {
  return `(()=>{const later=${JSON.stringify(hrefs)},first=[...document.querySelectorAll('link[rel="modulepreload"]')];let left=first.length;const go=()=>{for(const href of later){const link=document.createElement("link");link.rel="modulepreload";link.href=href;document.head.append(link)}};if(left===0)return go();const one=()=>{if(--left===0)go()};for(const link of first){link.addEventListener("load",one,{once:true});link.addEventListener("error",one,{once:true})}})()`;
}

/*
 * A DOOR OPENS ALL AT ONCE. `import("./chunk.X.js")` fetches X, and only
 * once X is read does the browser learn the chunks X imports, and ask for
 * them, and then for theirs: a lens on a phone's home arrived three round
 * trips after it was asked for. Each `import()` of the built page is
 * rewritten to name, as it is asked for, every chunk the door will need
 * (`modulepreload`, once each), so they are fetched side by side. What it
 * does is the same; when it does it is one round trip.
 */
const DOOR_PRELOAD = `var __graviewPreload=(base,files)=>{if(typeof document>"u")return;const asked=globalThis.__graviewPreloaded??=new Set;for(const file of files){const href=new URL(file,base).href;if(asked.has(href))continue;asked.add(href);const link=document.createElement("link");link.rel="modulepreload";link.href=href;document.head.append(link)}};`;

/** The built files with every `import()` naming the chunks its door needs. `files` are esbuild's `outputFiles` (`write: false`); returns `{ path, text }` for each. */
export function doorsOpenAtOnce(files, metafile) {
  const outputs = metafile.outputs;
  const named = (file) => file.split("/").pop();
  const byName = new Map(Object.keys(outputs).map((file) => [named(file), file]));
  const closure = (from) => {
    const found = new Set([from]);
    for (const file of found) for (const one of outputs[file].imports) if (one.kind === "import-statement" && outputs[one.path]) found.add(one.path);
    return found;
  };
  return files.map((file) => {
    const text = new TextDecoder().decode(file.contents);
    if (!file.path.endsWith(".js")) return { path: file.path, text };
    let rewritten = false;
    const out = text.replace(/import\("\.\/([\w.-]+\.js)"\)/g, (call, name) => {
      const door = byName.get(name);
      if (!door) return call;
      const needs = [...closure(door)].filter((one) => one !== door).map((one) => `./${named(one)}`);
      if (needs.length === 0) return call;
      rewritten = true;
      return `(__graviewPreload(import.meta.url,${JSON.stringify(needs)}),${call})`;
    });
    return { path: file.path, text: rewritten ? `${DOOR_PRELOAD}${out}` : out };
  });
}

const byModuleName = (input) => input.replace(/^.*node_modules\//, "").replace(/^.*packages\//, "");

/*
 * THE COMPOSER A HOSTED PAGE FETCHES (Roadmap f-light-composer). Graview
 * Cloud lends `composeChange` to its owner and editor pages. Fetched from
 * the shell when asked for, `@graview/core/compose` was 565_839 bytes
 * (193_883 gzipped) on top of the page, the checker and a reshape's traits
 * among them, and took 77_398 bytes more (22_651 gzipped) of zod and of the
 * brand's rules into every visitor's first load: a bundler places a module
 * in one chunk, with every part of it any chunk uses, so a door that uses
 * more of a module the page imports up front makes the page carry it. Cloud
 * bundled it apart instead, about 660 KB with a second copy of core whose
 * errors the shell's store did not recognize.
 *
 * `@graview/core/composer` is the edits, the grants, the compile the page
 * already has and the checks a change made on a page can fail (the pages'
 * routes and the lenses' bindings of the framework's, beside the document's
 * own): measured at 315_695 / 107_690 behind its door (the edits themselves
 * 119_541 of it, those checks about 42_500), and 8_751 / 3_039 up front once
 * the edits' shapes were written in zod/mini as the document's are. What it
 * may cost, minified and gzipped, each with room for ordinary growth; and
 * what it must not carry: the whole checker, the checked compile, a
 * reshape's traits, the checked composer, and of the framework's checks any
 * but the routes and the lenses.
 */
export const COMPOSER_ENTRY = `${HOSTED_PAGE_COMPILED_ENTRY}\nglobalThis.composer = () => import("@graview/core/composer");\n`;
// 331_000 minified with the 0.2.30 batch (2026-12-05): names like Object members read as names in core, measured against main at 330_163 / 111_973 behind the door.
// 333_300 / 113_400 with the 0.2.31 batch (2026-12-06): a change to the policy names the views it breaks, measured against main at 332_930 / 113_224 behind the door.
// 337_500 / 114_800 with the 0.2.32 batch together (2026-12-07): set-lens-roles, the served faces' words and plain values, measured against main at 337_030 / 114_581 behind the door.
// The door raised by 3,000 / 1,000 B with the 0.2.35 batch together (2026-12-09): an act's check saying it would change nothing and what loses nothing, and a computed value walking a linked record, measured at 339,786 / 115,470 B, 2,286 / 670 over.
// The door raised by 8,800 / 2,900 B with the 0.2.37 batch together (2026-12-09): a declared sight taking where, unless, follows and mine, each refusal with its sentence and fix, and a change that adds sights saying what it keeps, measured at 348,434 / 118,433 B, 7,934 / 2,633 over.
// The door raised by 700 B minified with the 0.2.41 batch together (2026-12-11): a kind's own list taking roles and a declared job offered from the bar, measured at 349,759 / 118,628 B, 459 over.
// The door raised by 3,000 / 1,300 B with the 0.2.41 batch again (2026-12-11): a large app quicker to type in and redraw (a store keeping what it judged for each state of its graph) and quicker to open and scroll (a record's computed values worked out once for what they read), measured at 352,409 / 119,755 B, 2,409 / 1,055 over.
// The door raised to 364_000 / 124_000 with the 0.3.0 batch (2026-12-16): one list of views, one menu, a nav each app chooses, personas, the Graverse page's host options and security and reliability fixes, measured against main at 363,642 / 123,609 B, 10,642 / 3,609 over.
// The door raised to 386_500 / 130_500 with the 0.3.5 batch (2026-12-18): a hosted page that loads the checker only where findings are shown, a role held in a record counted on the page and in the agent's tools, and a record kept here linking a record its host keeps; measured 385_798 / 130_235.
// The door raised to 389_500 / 131_000 with the 0.3.6 batch (2026-12-18): a change said in one line everywhere, a request named by the credential it came in on, the person's indicator a tile and a dot, and security and reliability fixes; measured 388_862 / 130_983.
// The door raised to 389_500 / 131_300 with the 0.3.7 batch (2026-12-18): a workflow the host starts acting as the seat it declares, and a long board that scrolls on a phone; measured 389_414 / 131_199.
// The door raised to 391_000 / 132_000 with the 0.3.8 batch (2026-12-19): security and reliability fixes, with the host's own dialog that confirms what a view writes (#1010); measured 390_533 / 131_712.
// The door raised to 391_500 / 132_100 with the 0.3.11 batch (2026-12-20): a public app found by search and AI, long text arriving after the first draw, and security and reliability fixes for what a view asks of a person; measured 391_253 / 132_039.
// The door raised to 393_500 / 132_400 with the 0.3.15 batch (2026-12-21): an app's limits read as data a host tiers, a WebGL view naming a still for pictures, and a site started with graview create; measured 393_054 / 132_330, 1_554 / 230 over.
// The door raised to 393_500 / 132_450 with the 0.3.16 batch (2026-12-21): a live write that costs what it touches and a count that says what a seat sees; measured 393_269 / 132_406, 0 / 6 over.
// The door raised to 394_500 / 132_800 with the 0.4.1 batch (2026-12-22): a field held `unique` (#1069), the `set-unique` edit and a document's `unique` read and compiled; measured 394_350 / 132_719, 850 / 269 over, 1_081 / 293 more than 0.4.0.
// The door raised to 397_000 / 133_600 with the 0.4.2 batch (2026-12-23): the document's edits for a unique field and the shared visitor seat (#1079, #1080, #1089, #1098), the view check of the designed lists (#1077) and the visitor seat's policy words; measured 395_310 / 133_115, 810 / 315 over, 960 / 396 more than 0.4.1, with room for the batch's last build.
// The door raised to 399_700 / 134_600 with the 0.4.5 batch (2026-12-24): a date plus a number adding days, typed and judged in the rules a change is checked with (#1114), and security and reliability fixes; measured 398_679 / 134_103, 1_679 / 503 over, with room for the two builds still to join the batch.
// The door raised to 402_300 / 135_500 with the 0.4.6 batch (2026-12-27): a long text read in one pass (#1123), a frame handed who is looking and a brand face falling back to its kind (#1125), an act under a name the store answers refused (#1126), a seat reading a log with visitors in it in what is new (#1124), each signed-out visitor editing what they made (#1131), a storage port holding an app to its limits and answering votes and suggestions (#1129, #1128), a value held within sight read in bounded steps (#1130), a seat's view reading the store as it is while nothing is kept from it (#1134), and security and reliability fixes (#1132, #1133); measured 401_652 / 135_301, 1_952 / 701 over, with every build of the batch merged.
// The door raised to 403_800 / 136_100 with the 0.4.10 batch (2026-12-28): a long text edit kept as only what changed (#1160), a checkpoint that says which records it changed (#1153), add acts that link what they make (#1158), a refusal that says what your own grant asks for (#1156), the app's places as one list (#1157), an app's history said when it is nearly full (#1166), and security and reliability fixes (#1159, #1162); measured 403_363 / 135_912, 1_063 / 412 over, with every build of the batch merged.
// The door raised to 408_200 / 137_900 with the 0.4.11 batch (2026-12-28): the storage port planned, applied, indexed and undone in steps (#1167, #1164, #1170, #1174, #1176, #1177), its log trimmed below a horizon (#1163) and filled from a checkpoint (#1172), a window that answers only what its seat sees (#1168), a view that reads a kind a page at a time (#1173), every date read the same everywhere (#1169, #1175, #1178), an open menu that survives the page arriving (#1179), and security and reliability fixes (#1180, #1181); measured 407_495 / 137_615, 3_695 / 1_515 over, before #1180 and #1181 joined the batch, which it holds with them too.
// The door raised to 411_900 / 139_500 with the 0.4.12 batch (2026-12-29): a record keeping its last touch across a refold (#1185), a worker that binds no host carrying none of its door (#1184), and security and reliability fixes (#1189); measured 411_454 / 139_143, 3_254 / 1_243 over, with every build of the batch merged.
// The door raised to 430_900 / 145_500 with the 0.4.13 batch (2026-12-29): security and reliability fixes (#1193, #1199), a grant to visitors adding no role (#1195), and a host keying a seat's answer apart and an undo refused by its code (#1196); measured 430_322 / 145_097, 18_422 / 5_597 over, with every build of the batch merged.
/* 450_900 / 152_000 with the 0.4.14 batch (2026-12-29): a policy that says what it keeps (#1210), named edits for forms, rooms and personas (#1206), and security and reliability fixes (#1213, #1214), measured at 449_839 / 151_382. */
/* 464_700 / 158_300 with the 0.4.19 batch (2027-01-01): what a hosted page does not draw with left its first load (#1268, about 16.9 KB there) and loads behind the composer's door, and security and reliability fixes (#1267, #1270, #1271); measured 464_434 / 158_101. */
export const COMPOSER_BUDGET = { door: { minified: 464_700, gzipped: 158_300 }, upFront: { minified: 10_000, gzipped: 3_600, zod: 2_048 } };
export const COMPOSER_LACKS = ["core/src/cli/check.ts", "core/src/document/compile-checked.ts", "core/src/starting-document.ts", "core/src/traits.ts", "core/src/compose.ts"];
/** The framework's own checks a page's composer asks: every other file under `cli/check/` stays with the host. */
export const COMPOSER_CHECKS = ["core/src/cli/check/context-of.ts", "core/src/cli/check/context.ts", "core/src/cli/check/lenses.ts", "core/src/cli/check/routes.ts"];

/** What a composer door costs Cloud's shell handed a compiled app: behind the door, the modules there, and what the page loads first beside the page without it. */
export async function measureComposerDoor(repo, { subpath = "composer" } = {}) {
  const entry = COMPOSER_ENTRY.replace("@graview/core/composer", `@graview/core/${subpath}`);
  const [page, withIt] = await Promise.all([measureHostedPage(repo, HOSTED_PAGE_COMPILED_ENTRY), measureHostedPage(repo, entry)]);
  const outputs = withIt.metafile.outputs;
  const closure = (from) => {
    const found = new Set([from]);
    for (const file of found) for (const one of outputs[file].imports) if (one.kind === "import-statement" && outputs[one.path]) found.add(one.path);
    return found;
  };
  const [entryChunk] = Object.entries(outputs).find(([, output]) => output.entryPoint === "<stdin>");
  const eager = closure(entryChunk);
  const door = Object.keys(outputs).find((file) => outputs[file].entryPoint?.endsWith(`core/src/${subpath}.ts`));
  if (!door) throw new Error(`the page imports @graview/core/${subpath} nowhere when asked`);
  const behind = [...closure(door)].filter((file) => !eager.has(file));
  const named = (file) => file.split("/").pop();
  const gzipped = withIt.files.filter((file) => behind.some((one) => named(one) === file.path.split(sep).pop())).reduce((sum, file) => sum + gzipSync(file.contents, { level: 9 }).length, 0);
  const modules = [...new Set(behind.flatMap((file) => Object.entries(outputs[file].inputs).filter(([, input]) => input.bytesInOutput > 0).map(([input]) => byModuleName(input))))].sort();
  return {
    door: { minified: behind.reduce((sum, file) => sum + outputs[file].bytes, 0), gzipped, chunks: behind.length, modules },
    upFront: { minified: withIt.upFront.minified - page.upFront.minified, gzipped: withIt.upFront.gzipped - page.upFront.gzipped, zod: withIt.upFront.zod - page.upFront.zod },
  };
}

/**
 * `@graview/core/composer` bundled on its own for the browser, minified: its
 * bytes and the workspace modules in it, from `packages/`
 * (`tests/the-composer-alone-carries-no-store.test.ts` holds it to its
 * ceiling, `budget-delta.mjs` says it in a build's report).
 */
export async function measureComposerAlone(repo) {
  const esbuild = createRequire(join(repo, "package.json"))("esbuild");
  const result = await esbuild.build({
    entryPoints: [join(repo, "packages/core/src/composer.ts")],
    bundle: true,
    format: "esm",
    platform: "browser",
    minify: true,
    metafile: true,
    write: false,
    outfile: "composer.js",
    logLevel: "silent",
  });
  const code = result.outputFiles[0].contents;
  const modules = [];
  for (const output of Object.values(result.metafile.outputs)) {
    for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) if (bytesInOutput > 0) modules.push(input.replace(/^.*?(packages\/)/, "$1"));
  }
  return { minified: code.byteLength, gzipped: gzipSync(code).byteLength, modules };
}
