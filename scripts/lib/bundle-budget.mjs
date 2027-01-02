/**
 * WHAT A FACE COSTS A HOST'S PAGE (FR-19).
 *
 * The whole embed (every face, the studio, the lenses) bundled to over a
 * megabyte, and a chat's widget that only ever shows the pages paid for
 * all of it. `@graview/embed/pages` is the routed face alone; each entry
 * here is bundled the way a product's bundler would (minified, for the
 * browser, React left to the host) from the workspace's sources, and held
 * to a budget. `scripts/inspect-pack.mjs` fails CI when one is over.
 *
 * A budget is the size it was when it was set, with room for ordinary
 * growth. Raising one is a decision, said in the changeset that raises it.
 *
 * WHAT A PAGE LOADS FIRST, AND WHAT IT LOADS IN ALL. The bundle is split
 * where the code says `import()`, as a product's bundler splits it: `load:
 * "first"` measures the chunks a page loads before anything is turned on
 * (the entry and what it imports outright), `load: "all"` every chunk. A
 * budget that `lacks` a package fails when any module of it is in what it
 * measures — so "the studio is not in a page that does not turn it on" is
 * a claim CI holds, not a size that happens to be small.
 *
 * THE LIMITS ARE IN ONE FILE. Each entry here says what it bundles and
 * what it must not carry; its limit, the size it is counted from and what
 * the last two releases measured are its entry in `scripts/sizes.json`
 * (`sizes.mjs`): 5% over its size at 0.4.18, or 8 KB over if that is more.
 * The comments below tell how an entry came to be what it is; its numbers
 * are no longer here. A limit stays put: no pull request and no batch
 * raises one to the size of the day.
 *
 * A pull request that is not a `batch/*` branch, and main, run with
 * `GRAVIEW_BUDGET=warn`, where an entry over its limit is a warning
 * (`budgetFailures`, `budget-mode.mjs`); the batch, Nightly and the
 * release fail on it. What an entry carries or defers that it must not
 * fails everywhere.
 *
 * A hosted page's budgets (`hosted-page.mjs`, FR-179) are measured there,
 * and their limits are in the same file, 2% over 0.4.18's first load.
 */
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";
import { holdBytes } from "./budget-mode.mjs";
import { graviewSources } from "./graview-sources.mjs";
import { FIRST_LOAD, limitOf } from "./sizes.mjs";

/**
 * WHAT THE OFFLINE EMBED LEAVES OUT (Graview HQ feature:f-embed-smaller-offline-entry),
 * by module: the document compiler and the checker, the AI's desk, seat,
 * inline AI and composer, and the agent's tool surface it never draws with.
 * Each is a module of the workspace's sources, from its package's directory,
 * and each is in `@graview/embed` built the same way, so the claim can fail.
 */
export const OFFLINE_LEAVES_OUT = [
  // The document compiler and the checker.
  "core/src/document/compile.ts",
  "core/src/document/upgrade.ts",
  "core/src/document/to-document.ts",
  "core/src/document/expr/analyze.ts",
  "core/src/document/edit.ts",
  "core/src/check.ts",
  // The AI's desk: the quick ask's card and its plan, a panel the AI drew.
  "primitives/src/quick-ask.tsx",
  "primitives/src/quick-ask-plan.ts",
  "primitives/src/draft-frame.tsx",
  // The seat: its conversation, its model and where it takes you.
  "primitives/src/chat.tsx",
  "primitives/src/workbench/agent-seat.tsx",
  "tools/src/conversation.ts",
  "tools/src/seat-model.ts",
  "tools/src/go.ts",
  // The inline AI: its menu, its hover chips, several records asked about, what keeps what was said.
  "tools/src/inline-ai.ts",
  "primitives/src/inline-ai-menu.tsx",
  "primitives/src/hover-chip.tsx",
  "primitives/src/hover-chips.tsx",
  "primitives/src/several-ai.tsx",
  "primitives/src/ai-keeper.ts",
  // The composer on a page: "Make this better" on a section or a page, and a seat's words read as a change to the app.
  "primitives/src/section-menu.tsx",
  "primitives/src/section-better.tsx",
  "primitives/src/page-better.tsx",
  "tools/src/design-agent.ts",
  "tools/src/page-better.ts",
  "tools/src/reshape.ts",
  // The agent's tool surface.
  "tools/src/agent/tools.ts",
  "tools/src/agent/reads.ts",
  // A draft's controls pressed headless before anybody sees it.
  "guest/src/headless/pressed-here.ts",
  "guest/src/headless/runtime.generated.ts",
];

/**
 * THE PARTS OF THE STORAGE PORT A HOST IMPORTS APART (Graview HQ
 * feature:f-port-store-smaller-for-hosts), by module, each behind an entry
 * of its own: `@graview/core/storage/windows` (the windows and the live
 * protocol's server end), `/history` (finds and history), `/preview`
 * (offers and previews), `/suggestions`, `/fill`, `/trim`, `/migrate` and
 * `/rebuild`. A host that serves through `@graview/core/storage` alone
 * carries none of them.
 */
export const STORAGE_PARTS = [
  "core/src/storage/port-windows.ts",
  "core/src/storage/window-ask.ts",
  "core/src/storage/window-cursor.ts",
  "core/src/storage/port-history.ts",
  "core/src/storage/port-find.ts",
  "core/src/storage/port-offer.ts",
  "core/src/storage/port-preview.ts",
  "core/src/storage/port-suggestions.ts",
  "core/src/storage/port-fill.ts",
  "core/src/storage/from-checkpoint.ts",
  "core/src/storage/port-trim.ts",
  "core/src/storage/log-horizon.ts",
  "core/src/storage/migration.ts",
  "core/src/storage/rebuild-field-index.ts",
  "core/src/storage/rebuild-far-ends.ts",
  "core/src/storage/history-rebuild.ts",
  "core/src/storage/moment-back.ts",
  // The rebuilds' steps, and comparing two declarations' shapes: what the store reads of them is `format-before.ts`'s and `shape-compare.ts`'s, so neither is left to tree-shaking.
  "core/src/storage/format-steps.ts",
  "core/src/storage/port-shape.ts",
  // What only an app that declares it needs, handed to `openPortStore` in `parts`: lists in their declared arrangement, and values held unique within a seat's sight or a relation.
  "core/src/storage/port-arranged.ts",
  "core/src/storage/arranged-page.ts",
  "core/src/storage/port-unique-within.ts",
  "core/src/storage/sight-reach.ts",
];

/** Each entry: what it bundles, how it is loaded, and what it must not carry. Its limit is in `scripts/sizes.json`. */
export const BASES = [
  {
    name: "the pages face alone",
    entry: `import { mount } from "@graview/embed/pages"; globalThis.mount = mount;`,
    /*
     * Raised from 765_000 / 205_000 when the pages alone took the app's
     * views (FR-35 over FR-19): the framework's default views and the
     * declaration's view specs, which the pages now draw their cards, rows
     * and record pages from — about 48 kB minified, 15.5 kB gzipped.
     *
     * Raised again from 815_000 / 220_000 when the workspace moved to zod
     * 4.6, the zod a consumer resolves from the published ranges: 4.6 gives
     * every schema type its own JSON-schema processor, so zod no longer
     * shakes down to what the pages use — about 130 kB minified, 30 kB
     * gzipped, of zod's, which a host already paid on 4.6.
     *
     * Lowered from 950_000 / 252_000 when the framework built its own
     * schemas in zod/mini and the routed face stopped reaching the workbench
     * through its imports (FR-57): measured at 500_379 / 163_300.
     *
     * Measured at 504_624 / 168_114 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * Raised when a form came to name its parts (#80): its look moved from
     * style attributes to rules an app's own selector outranks, a few hundred
     * bytes of stylesheet. Measured at 508_120 / 169_327.
     *
     * Lowered when the scene's own rules came to be drawn by the scene face
     * and the frame's measures moved to a file of their own (FR-104): a
     * page on the pages face carries neither. Measured at 495_604 / 167_798.
     *
     * With an address for a host's page (FR-106), fitted thumbnails (FR-107) and named steps (FR-108): measured at 497_188 / 168_599.
     *
     * Raised when a coverage cell came to be chosen where it is (FR-111) and a coverage grid to be described (FR-112): the describer the page's assistant reaches says a grid row by row, about 3.4 kB minified. Measured at 500_990 / 169_958.
     *
     * Measured at 502_168 / 170_317 with the pull requests of this round together.
     *
     * Lowered when what only a drawn view uses left the entries the frame
     * imports (`@graview/react/drawing`, `@graview/tools/edit`,
     * `@graview/core/arrange`) and the describer came to be fetched when the
     * assistant is first asked about a place: measured at 487_223 / 165_379.
     *
     * Raised when the assistant's tools came to say why a call was refused
     * (FR-119): the page's agent runtime reads a refusal with `refusalOf`,
     * about 0.5 kB minified. Measured at 488_176 / 165_609.
     *
     * Raised again when every act came to refuse an argument it does not
     * take (FR-121): the page's store holds a call to its act's shape before
     * the input parses, about 0.4 kB. Measured at 488_607 / 165_764.
     *
     * Raised when a search hit came to say its address and search to judge
     * sight record by record (FR-129): the Find box on every page is that
     * search, about 0.6 kB. Measured at 489_185 / 166_114.
     *
     * Raised when the document came to hold the whole brand (FR-124–FR-126):
     * the app's mark, name and the line under it drawn by one component
     * (`AppTitle`), a mark judged before it is put in the page, the faces a
     * document names resolved to their stacks, the page's icon. Measured at 492_055 / 167_339.
     *
     * Measured at 492_993 / 167_725 with the pull requests of this round together.
     *
     * Raised when notices came to float over the page (FR-133): the way
     * back is drawn as a notice in the top layer, and every notice is
     * placed at the foot clear of what stands there, about 2.6 kB minified,
     * 1 kB gzipped. Measured at 491_172 / 166_746.
     *
     * Measured at 495_633 / 168_648 with the pull requests of this round together.
     *
     * Raised when one app bar came to stand on every face (FR-131, FR-132):
     * the app, its places as tabs with "More" for what the row cannot hold,
     * and three tools of one size, in place of the strip and the routed
     * face's masthead; a page's title said under the app's name. About
     * 5 kB minified. Measured at 500_664 / 171_557.
     */
    load: "first",
  },
  {
    name: "a visitor's form alone",
    entry: `import { mount } from "@graview/embed/form"; globalThis.mount = mount;`,
    /*
     * An RSVP or a sign-up link (Roadmap f-public-forms): one act's form for
     * somebody with no account — the store, the derived form and the theme,
     * and no bar, no notices, no first look, no lists, no scene, no studio.
     * It shares the derived form with the pages face, so it carries what
     * the routed face's form controls import (`@graview/primitives/pages`).
     * Set at 373_310 / 143_118, the budget just above it.
     *
     * Lowered from 380_000 / 146_000 (390_720 / 150_048 with its raises,
     * measured at 390_538 / 149_936) when the derived form and the form's
     * theme came to import their controls from `@graview/primitives/form`
     * rather than the routed pages' barrel (FR-201): a bundler places in a
     * page's first load every module its imports reach that anything in
     * the bundle uses, and the barrel reached the bar, the lists, the
     * arranging, the framework's views of a kind and, through them, the
     * document's blocks and expression parser. Measured at
     * 235_371 / 86_563; the budget just above it with its raises.
     */
    load: "first",
    lacks: ["@graview/studio", "@graview/guest"],
  },
  {
    name: "a visitor's form handed a compiled app",
    entry: `import { mount } from "@graview/embed/form"; import { appFrom } from "@graview/core/compiled"; import { openRemote } from "@graview/ship/browser"; globalThis.a = [mount, appFrom, openRemote];`,
    /*
     * What Graview Cloud's form page loads first (FR-201): the form, the
     * app its host compiled read with `appFrom` from `@graview/core/compiled`,
     * and the store the visitor is served (`openRemote`). Measured at
     * 468_438 / 178_330 before the form stopped importing the routed pages'
     * barrel, 668 KB with React; set at 308_835 / 113_728, the budget just
     * above it. What is left of the document is what builds and runs the
     * compiled app (`document/compiled`, the evaluator, the template): acts
     * the page applies before the server answers are judged as there.
     */
    load: "first",
    lacks: ["@graview/studio", "@graview/guest"],
  },
  {
    name: "embed without the studio",
    entry: `import { mount } from "@graview/embed"; globalThis.mount = mount;`,
    /*
     * Every face, as a page with `studio: false` loads it: the studio is
     * imported when it is turned on, and not before (it was about 104 kB
     * minified of every embed, whether it was offered or not). Set at
     * 1_175_514 / 329_683 measured, on zod 4.6.
     *
     * Lowered from 1_200_000 / 337_000 when each face came to be fetched as
     * it is first drawn, with the framework's own views (FR-57): what a page
     * loads first is the frame — measured at 747_000 / 190_229 — and the
     * faces are their own chunks.
     *
     * Gzipped raised from 200_000 when a declared lens came to draw (FR-79)
     * and the arrangement to be honored (FR-80): the frame registers each
     * titled lens as a place and reads where the app opens, which is
     * `declaredLenses` and `openingOf` in what a page loads first — the
     * factories themselves are a chunk fetched when a lens is first drawn.
     * Measured at 773_663 / 200_080.
     *
     * Raised again when the rule language came to compute what pages need
     * (FR-83): computed fields, worked out for the seat a record is drawn
     * for, and the words, and and plural formatters. With both, measured at
     * 791_069 / 206_781.
     *
     * Raised again when the home and a view came to be written from blocks
     * (FR-81, FR-82): the document's vocabulary for headlines, figures and
     * lists (what the frame checks a document it compiles against) and the
     * blocks' stylesheet, in what a page loads first. Measured at
     * 802_562 / 209_988.
     *
     * Measured at 803_922 / 210_422 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * Raised when a label became a template (FR-99), money came to be said
     * in the app's currency (FR-100), a walk came to start from a set
     * (FR-101) and the check came to read what an act reads (FR-105): the
     * frame compiles a document with the checker, so its new questions
     * (`act-reads-hidden-kind`, the brand's money, braces in plain words)
     * load with it. Measured at 809_880 / 212_418.
     *
     * Lowered when the scene's own rules moved out of the frame's sheet into
     * the scene face, and the frame stopped reaching the primitives' index
     * and the scene's way back (FR-104). Measured at 787_572 / 207_729.
     *
     * Lowered when what only a fetched face, an agent's seat or the checker
     * uses left `@graview/core`'s barrels for subpaths of their own
     * (`/blocks`, `/check`, `/scene`, `/figures`). The frame never compiled
     * with the checker: the studio, fetched only when it is drawn, asked for
     * `checkApp` through `@graview/core`, which the frame imports up front,
     * and a bundler places a whole module in every chunk that can reach it —
     * so the checker (41 kB) and the document compiler it reaches (47 kB)
     * rode in what the page loads first. Measured at 692_174 / 176_515.
     *
     * Raised when a host whose page is the app came to hand the routed face
     * the address bar (FR-106): the face follows the address, and a place's
     * address is spelled under a base path, up front because a face is
     * chosen by it before one is fetched. The scene's fragment sync moved to
     * a module of its own, fetched with the scene. Measured at 694_569 /
     * 177_383.
     *
     * Raised when a new declaration came to keep the reader's place (FR-116):
     * the handle reads where the reader is and swaps the app in place; the
     * rules for what falls back to what are a chunk fetched on the first
     * swap. Measured at 696_428 / 178_422.
     *
     * Measured at 696_668 / 178_474 with the pull requests of this round together.
     *
     * Raised when an act's refusal became a type a host can show (FR-110:
     * `ActRefusal`, read by `refusalOf`, and an argument an act does not
     * take said with those it does) and a number's range came to be asked
     * for with its step (FR-114), all in `@graview/core`'s index, which the
     * frame imports up front. Measured at 695_208 / 177_613.
     *
     * Measured at 697_235 / 178_688 with the pull requests of this round together.
     *
     * Gzipped raised when a pill came to mean a choice or a state (FR-117)
     * and a name to be said whole (FR-118): a kind's mark is its plot in
     * miniature, clipped to an iso tile, in the chip and the figure the
     * frame's profile draws. Measured at 696_582 / 178_525 over FR-116.
     *
     * Measured at 697_149 / 178_706 with the pull requests of this round together.
     *
     * Lowered when what only a drawn view uses — the measured text, the
     * kit's connector, the boundary, the emphasis sets, the fields edited in
     * place, the reader's pins, a label's fit and the arranging of a list —
     * left the entries the frame imports up front for `@graview/react/drawing`,
     * `@graview/tools/edit` and `@graview/core/arrange`: a bundler places a
     * whole file in the first chunk when the first chunk can reach it and any
     * chunk uses it. Measured at 681_770 / 172_990.
     *
     * Measured at 682_731 / 173_310 with the pull requests of this round together.
     *
     * Gzipped raised when a refusal came to say whether the act's own rule
     * said no (FR-119) and every act to refuse an argument it does not take
     * (FR-121), in `@graview/core`'s index and the agent runtime the frame
     * imports up front. Measured at 683_560 / 173_530.
     *
     * Raised when the document came to hold the whole brand (FR-124–FR-126):
     * the app's mark, name and the line under it drawn by one component
     * (`AppTitle`), a mark judged before it is put in the page, the faces a
     * document names resolved to their stacks, the page's icon. Measured at 690_993 / 177_026.
     *
     * Measured at 691_831 / 177_426 with the pull requests of this round together.
     *
     * Gzipped raised when notices came to float over the page (FR-133):
     * every notice is placed at the foot clear of what stands there, about
     * 0.7 kB gzipped. Measured at 685_141 / 174_211.
     *
     * Measured at 693_389 / 177_979 with the pull requests of this round together.
     *
     * Lowered when one app bar came to stand on every face (FR-131): what is
     * behind the person and the problems' rows are fetched when first
     * reached for, and the blocks a view is drawn with come with the face
     * that draws one. Measured at 687_871 / 177_160.
     */
    load: "first",
    lacks: ["@graview/studio"],
  },
  {
    name: "every face",
    entry: `import { mount } from "@graview/embed"; globalThis.mount = mount;`,
    /*
     * Raised from 1_100_000 / 315_000 when the studio learned to hand a host
     * back a document (FR-54): its changes are `editDocument`'s own ops, so
     * the studio every face carries now carries the editor and the document
     * schema it checks against — about 43 kB minified, 13 kB gzipped.
     *
     * Raised again from 1_150_000 / 330_000 with zod 4.6, for the same reason
     * as the pages face: about 130 kB minified, 30 kB gzipped, of zod's.
     *
     * And again when a studio opened on a document came to be judged by
     * compiling it (FR-54): the studio now carries `compileDocument`, about
     * 26 kB minified and 9 kB gzipped; and since the studio became a chunk of
     * its own, loaded when it is turned on, its chunk is gzipped on its own —
     * about 2 kB and 3 kB more. Measured at 1_285_784 / 365_101 (from
     * 1_259_216 / 354_049 before), so raised from 1_290_000 / 362_000. What
     * a page without the studio loads fell by about 110 kB: the budget above.
     *
     * Gzipped raised from 373_000 when each face became a chunk of its own,
     * fetched as it is drawn (FR-57): every face is about 11 kB smaller
     * minified (1_289_095 from 1_300_584), and about 2.5 kB larger gzipped
     * (372_654 from 370_200), because six chunks are each gzipped alone.
     *
     * Raised from 1_310_000 / 380_000 when a declared lens came to draw
     * (FR-79): the six shipped factories — timeline, calendar, coverage,
     * board, plan and reach — were shaken out of every embed while only an
     * app's own views could draw them, and now a document's lenses draw
     * through them. They are a chunk of their own, fetched when the first
     * lens is drawn, so no face loads them before it needs one. Measured at
     * 1_388_501 / 407_629.
     *
     * Raised again when the rule language came to compute what pages need
     * (FR-83): with both, measured at 1_399_742 / 412_177.
     *
     * Raised again when the home and a view came to be written from blocks
     * (FR-81, FR-82): headlines, figures and lists of records drawn by their
     * own cards, the home's landing over the scene, and the vocabulary that
     * checks them. Measured at 1_420_964 / 418_572.
     *
     * Raised again when every part of a document came to have an edit
     * (FR-84) and a place came to be described without a browser (FR-89):
     * the studio's editDocument rewrites lenses, the home, pages and
     * computed fields, and the chat seat's tools carry describePlace.
     * Measured at 1_450_367 / 427_424.
     *
     * Measured at 1_450_743 / 427_673 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * Raised when a status board came to draw (FR-97): the columns factory
     * in the lenses' chunk, the board's columns and moves in core, and the
     * studio's add-lens holding its bindings. Measured at 1_466_613 /
     * 433_321, from 1_454_397 / 429_026.
     *
     * Raised with the embed's own for FR-99, FR-100, FR-101 and FR-105, and
     * the studio's set-brand that sets the money apart from the colors:
     * measured at 1_461_953 / 431_507.
     *
     * With both, measured at 1_474_169 / 435_839.
     *
     * Gzipped raised with the address bar (FR-106), its sync a chunk of
     * its own: measured at 1_478_987 / 438_466.
     *
     * With FR-106, FR-107 and FR-108 together: measured at 1_480_900 / 439_089.
     *
     * With a coverage cell drawn to what it joins (FR-111) and a coverage grid described (FR-112): measured at 1_488_256 / 441_710.
     *
     * Gzipped raised when a new declaration came to keep the reader's place
     * (FR-116), its rules a chunk of their own: measured at 1_484_982 / 441_299.
     *
     * Measured at 1_492_342 / 443_906 with the pull requests of this round together.
     *
     * Raised when acts came to say what they set (FR-110, FR-114, FR-115):
     * a typed act refusal and a number's range in core, the document
     * compiler's other end of a link, the studio's kept range. Measured at
     * 1_488_359 / 441_473.
     *
     * Measured at 1_500_408 / 446_644 with the pull requests of this round together.
     *
     * Measured at 1_501_142 / 448_675 with the pull requests of this round together.
     *
     * Raised when the document came to hold the whole brand (FR-124–FR-126):
     * the app's mark, name and the line under it drawn by one component
     * (`AppTitle`), a mark judged before it is put in the page, the faces a
     * document names resolved to their stacks, the page's icon. Measured at 1_517_860 / 455_408.
     *
     * Measured at 1_518_689 / 455_813 with the pull requests of this round together.
     *
     * Raised when notices came to float over the page (FR-133): the way back
     * drawn as a notice, every notice placed at the foot clear of what
     * stands there. Measured at 1_507_037 / 450_941.
     *
     * Measured at 1_521_447 / 456_817 with the pull requests of this round together.
     *
     * Raised when one app bar came to stand on every face (FR-131, FR-132):
     * the bar itself, about 10 kB, and Find on the scene's face — the box
     * the whole-page Shell always had, which the embed's scene had none of —
     * drawn in the bar's place for it, about 8 kB. Measured at 1_541_263 / 464_618.
     */
    load: "all",
  },
  {
    name: "embed with the studio handed in",
    /*
     * A HOST WHOSE PAGE IS THE STUDIO (FR-63) hands `StudioPlace` in and
     * pays no round trip for it: the studio is in what the page loads
     * first, and `lazyLacks` fails the bundle if any module of it is left
     * in a chunk fetched later. Set at every face's budget: it is every
     * face, loaded at once.
     *
     * Gzipped raised from 373_000 to every face's 380_000, the budget it
     * is set at, when the embed's chrome became one family (FR-72, FR-75 –
     * FR-78: the popover family, the host's actions and notices, the seat
     * put away): measured at 1_297_634 / 373_048, with every face at
     * 1_302_133 / 377_358.
     *
     * Raised with every face when the rule language came to compute what
     * pages need (FR-83) and a declared lens came to draw (FR-79).
     *
     * Measured at 1_444_037 / 422_721 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * With FR-106, FR-107 and FR-108 together: measured at 1_465_563 / 430_201.
     *
     * Gzipped raised when a new declaration came to keep the reader's place
     * (FR-116): measured at 1_467_894 / 433_401.
     */
    entry: `import { mount } from "@graview/embed"; import { StudioPlace } from "@graview/studio"; globalThis.mount = (element, options) => mount(element, { ...options, studio: { onApply() {}, place: StudioPlace } });`,
    load: "first",
    lazyLacks: ["@graview/studio"],
  },
  {
    name: "the offline embed handed a compiled app, as one file",
    entry: `import { mount } from "@graview/embed/offline"; import { appFrom } from "@graview/core/compiled"; globalThis.a = [mount, appFrom];`,
    /*
     * GRAVIEW CLOUD'S ONE-FILE APP (Graview HQ feature:f-embed-smaller-offline-entry):
     * the embed mounted from a seed, the app its server compiled read with
     * `appFrom`, no model, built as one file without splitting — so every
     * door is in it. `@graview/embed` built that way measured 3_597_062 /
     * 1_214_753 (3.8 MB with React): the studio, the document compiler and
     * checker, the quick ask, the seat, the inline AI and its drafting, the
     * agent's tool surface, the headless run of a draft. The offline entry
     * lends the frame its faces and nothing else (`ai-chunks.ts`,
     * `embed/src/offline.tsx`): measured at 2_253_183 / 764_753, the budget
     * just above it. What it must not carry is named module by module.
     */
    load: "all",
    split: false,
    lacks: ["@graview/studio"],
    lacksModules: OFFLINE_LEAVES_OUT,
  },
  {
    name: "a guest view in a frame",
    /*
     * The guest half a frame guest bundles (FR-04): the protocol and the
     * channel, nothing of the framework, and none of Remote DOM, which only
     * a worker guest needs (FR-68). Measured at 1_578 / 845.
     *
     * Measured at 1_677 / 876 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     */
    entry: `import { connectGuest } from "@graview/guest"; globalThis.connect = connectGuest;`,
    load: "all",
    lacks: ["@graview/core", "@remote-dom/core", "@remote-dom/polyfill"],
  },
  {
    name: "a guest view in a worker",
    /*
     * The worker entry (FR-68–FR-71): Remote DOM's polyfill and remote
     * elements, the component kit, the hardening and the channel. Graview
     * Cloud's spike measured the polyfill and elements alone at 46.9 kB
     * minified, 15.5 kB gzipped. Measured at 55_935 / 18_726, with the hardening.
     *
     * Measured at 57_832 / 19_463 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     */
    entry: `import { connectGuest } from "@graview/guest/worker"; globalThis.connect = connectGuest;`,
    load: "all",
    lacks: ["@graview/core"],
  },
  {
    name: "the guest host, before a worker is drawn",
    /*
     * What a host page loads first to draw guest views (FR-04, FR-68): the
     * frame's host, the session, and `guestView`. The worker's host and
     * the kit's renderer are `@graview/guest/host/worker`, a chunk fetched
     * when a worker view is drawn — while `@graview/guest/host` re-exported
     * them, esbuild put them in what the page loads first (16_898 / 6_652).
     * Remote DOM is in neither. Measured at 6_482 / 3_118.
     *
     * Measured at 7_443 / 3_546 once a worker view became a place (FR-91):
     * registering and judging one is `@graview/guest/host/views`, apart, so
     * a page that draws only frames carries none of it — the next budget.
     *
     * Measured at 7_443 / 3_545 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * Measured at 10_520 / 4_871 once a frame guest reads across kinds
     * (FR-85, `readAcross`), is handed the app's look and pushed again on
     * its toggle (FR-86, host/theme.ts: 1_037 B), and goes where the face
     * goes (FR-87, `useGoTo`: 1_268 B of @graview/react a page drawing the
     * app carries already); the budget just above it.
     *
     * Measured at 11_931 / 5_544 once a guest is handed the brand's name
     * and logo (FR-127): the host makes the logo into a URL the guest can
     * show without loading anything (host/theme.ts, `createGuestLogo`).
     */
    entry: `import { guestView } from "@graview/guest/host"; import { mountGuestView } from "@graview/guest/host/frame"; globalThis.host = { guestView, mountGuestView };`,
    load: "first",
    lacks: ["@remote-dom/core", "@remote-dom/polyfill"],
  },
  {
    name: "the guest host, registering a worker view",
    /*
     * `@graview/guest/host/views` (FR-91, FR-92, FR-96): registering a worker
     * view for its kind or the home, and judging with no worker what it may
     * be handed, ask and run (`checkManifest`, `workerViewProps`,
     * `judgeCodeAct`, `checkViewSource`), with the frame's host it shares a
     * session with. The worker's host and the open kit are fetched when a
     * view is drawn. Measured at 11_181 / 4_945.
     *
     * Measured at 11_797 / 5_125 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it. At 11_870 / 5_156 once a home view registers
     * as the home's own view (FR-81) on both faces. At 12_442 / 5_350 once
     * what a view reads across kinds is one rule for frames and worker
     * views alike (`readAcross`, FR-85) and the session it shares with a
     * frame pushes a frame's theme and places (FR-86, FR-87).
     */
    entry: `import { registerWorkerView, workerHome } from "@graview/guest/host/views"; globalThis.views = { registerWorkerView, workerHome };`,
    load: "first",
    lacks: ["@remote-dom/core", "@remote-dom/polyfill"],
  },
  {
    name: "the guest host, drawing a worker",
    /*
     * `@graview/guest/host/worker` (FR-68, FR-69): the worker's host and the
     * kit's renderer, which read Remote DOM's records without Remote DOM.
     * Measured at 13_578 / 5_097.
     *
     * What a page loads first, since the open kit (FR-90): the open kit's
     * sanitizer and renderer are a chunk of their own, fetched the first
     * time a worker view draws — the next budget — so a page that draws only
     * the kit's guests carries none of them. Measured at 15_229 / 5_727, with
     * `mountWorkerView`'s own few lines and the start the two share.
     *
     * Gzipped raised from 6_000 when `mountWorkerView` learned its manifest,
     * write rules, links and limits (FR-91–FR-94): measured at 15_950 / 6_304.
     *
     * Measured at 16_215 / 6_438 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * Gzipped raised from 6_500 at 16_870 / 6_688, once the session it
     * shares with a frame reads across kinds and pushes a frame's theme and
     * places (FR-85–FR-87), and the app's look is read and watched by one
     * module both hosts use (host/theme.ts).
     *
     * Raised from 17_000 / 6_750 at 18_305 / 7_358 when a worker that does
     * not start says `start` (FR-102): the page's policy violation heard,
     * the directive it lacks named, the page's console told once.
     */
    entry: `import { mountGuestWorker } from "@graview/guest/host/worker"; globalThis.mount = mountGuestWorker;`,
    load: "first",
    lacks: ["@remote-dom/core", "@remote-dom/polyfill"],
  },
  {
    name: "the guest host, drawing a worker view on the open kit",
    /*
     * `mountWorkerView` (FR-90) and everything it fetches when a view first
     * draws: the open kit's tables, the CSS Syntax tokenizer, parser and
     * sanitizer, the element and attribute judge, and the renderer into a
     * shadow root. Measured at 41_547 / 14_294.
     *
     * Raised from 46_000 / 16_000 when a view needed no build (FR-96): the
     * host now holds the view's runtime as text — Remote DOM's polyfill, the
     * hardening, the channel, the `graview` global, about 62 kB and 21 kB
     * gzipped — fetched only when it first starts a view from its source,
     * and the press reader and links (FR-92, FR-93). Measured at
     * 116_242 / 41_276.
     *
     * Measured at 118_250 / 41_953 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * Measured at 119_352 / 42_411 once the view's runtime makes its global
     * over a way out it is handed (worker/view-global.ts, shared with a
     * headless run, FR-95) and a guest may navigate to a place (FR-87),
     * and the host reads the app's look from one module (FR-86); the budget
     * just above it.
     *
     * Raised at 120_766 / 42_999 when a view that does not start says
     * `start` (FR-102), with the directive its page lacks; the budget just
     * above it.
     *
     * Raised at 122_122 / 43_558 when a view is handed the brand's name and
     * logo (FR-127), the logo made a `blob:` of the page or, where its
     * policy refuses one, a `data:` image; the budget just above it.
     */
    entry: `import { mountWorkerView } from "@graview/guest/host/worker"; globalThis.mount = mountWorkerView;`,
    load: "all",
    lacks: ["@remote-dom/core", "@remote-dom/polyfill"],
  },
  {
    name: "a worker view's runtime",
    /*
     * `@graview/guest/worker/view` (FR-90): Remote DOM's polyfill, the
     * hardening, the channel, the `graview` global with its morphing render,
     * and the open kit's tables for telling an author what will not be
     * drawn — no components. Measured at 59_440 / 20_322.
     *
     * Measured at 59_541 / 20_383 once the open kit (FR-90–FR-96) met
     * main's declared lenses, home view, language and describe (FR-79–FR-89);
     * the budget just above it.
     *
     * Measured at 59_926 / 20_596 once the global was made over a way out
     * the runtime hands it (worker/view-global.ts), so a headless run
     * (FR-95) hands a view the same global over a transcript: the budget
     * just above it.
     *
     * Raised at 60_379 / 20_765 when an element's `closest`, `matches` or
     * `dataset`, which the polyfill lacks, throws a sentence naming
     * `event.element`, and the runtime says in the view's console what the
     * host says went nowhere: the budget just above it.
     */
    entry: `import { graview } from "@graview/guest/worker/view"; globalThis.graview = graview;`,
    load: "all",
    lacks: ["@graview/core"],
  },
  {
    name: "the Graverse page, before its drawing",
    /*
     * The page the local hub serves at its own address (Graview HQ
     * feature:f-graverse-page, FR-245): the index, find, the breadcrumb and
     * the panels, its layout and its camera's arithmetic, and the city map
     * an app's kinds stand on. Everything a person needs with WebGL off,
     * and none of `three`, which only its drawing (`./space`) carries.
     * Measured at 37_454 / 14_477, in two chunks: the page, and the
     * arithmetic it shares with its drawing.
     */
    entry: `import { mountGraverse } from "@graview/graverse"; globalThis.mount = mountGraverse;`,
    load: "first",
    own: ["@graview/graverse"],
    lacks: ["three", "react", "react-dom", "@graview/embed", "@graview/pages", "@graview/primitives"],
  },
  {
    name: "the Graverse page with its drawing",
    /*
     * The same page and the drawing it fetches where WebGL is there:
     * `three` (pinned, the parts the drawing names), the camera's input, the
     * labels and the clouds. The hub's page alone pays it; no app's does.
     * Measured at 606_840 / 159_447, nearly all of it `three`.
     */
    entry: `import { mountGraverse } from "@graview/graverse"; globalThis.mount = mountGraverse;`,
    load: "all",
    own: ["@graview/graverse", "three"],
    lacks: ["react", "react-dom"],
  },
  {
    name: "a host's bar alone",
    /*
     * The bar an app wears, on a page of the host's own with no app under it
     * (Graview HQ feature:f-host-pages-wear-the-bar), beside React: the bar,
     * the one menu's card and the popover it stands in, and none of the
     * store, the compiler or what an app's menu fetches. `AppBar` imported
     * alone was 376_563 / 132_791, since the door to its panes shares their
     * files with it. Measured at 79_190 / 28_700.
     */
    entry: `import { mountHostBar } from "@graview/embed/host-bar"; globalThis.mount = mountHostBar;`,
    load: "first",
    lacks: ["zod", "@graview/pages", "@graview/render", "@graview/ship", "@graview/studio", "@graview/guest"],
    lacksModules: ["core/src/graph/store.ts", "primitives/src/whole-bar.tsx", "primitives/src/menu-pane.tsx", "primitives/src/inbox-pane.tsx", "primitives/src/find.tsx"],
  },
  {
    name: "a host's bar and its menu",
    /* The same with the menu's items, fetched as the menu is reached for. Measured at 99_730 / 36_760. */
    entry: `import { mountHostBar } from "@graview/embed/host-bar"; globalThis.mount = mountHostBar;`,
    load: "all",
    lacks: ["zod", "@graview/pages", "@graview/render", "@graview/ship", "@graview/studio", "@graview/guest"],
  },
  {
    name: "a host serving through its storage port",
    /*
     * What a host that opens an app through its storage port, and pages,
     * counts and acts on it, loads (Graview HQ
     * feature:f-port-store-smaller-for-hosts): `openPortStore` and the store
     * it opens, the key codec and core's layouts, and the memory store an
     * act runs on. Bundled as a page's bundler would, though it runs on a
     * server, so its bytes say what a Worker's cold start parses. None of
     * the parts a host imports apart: the windows and the live protocol's
     * server end, finds and history, offers and previews, suggestions
     * answered, a fill from a checkpoint, a trim, a migration and the
     * rebuilds (`STORAGE_PARTS`). Measured at 521_949 / 182_380, against
     * 569_100 / 198_800 when the store carried every part (155.8 KiB of
     * the storage modules, now 104.7).
     *
     * Nor the parts a host hands `openPortStore` for what an app declares
     * (Graview HQ feature:f-port-store-serving-under-half): lists in their
     * declared arrangement, which brought the arranging and the expression
     * evaluator, and values held unique within sight or a relation; nor the
     * rebuilds' steps or the comparing of two declarations' shapes, which
     * were left to tree-shaking. Measured at 477_865 / 165_817, against
     * 525_639 / 183_596 before (106.2 KiB of the storage modules, now 94.6);
     * with both parts, 524_965 / 183_259.
     */
    entry: `import { openPortStore } from "@graview/core/storage"; globalThis.open = openPortStore;`,
    load: "all",
    lacksModules: STORAGE_PARTS,
  },
];

/** The hosted page's two budgets, measured in `hosted-page.mjs` (FR-179): what every visitor loads first. */
export const HOSTED_BUDGET_NAMES = FIRST_LOAD;

/**
 * Each entry with its limit from `scripts/sizes.json`. An entry with none
 * is kept, saying so (`noLimit`), and fails its measure everywhere, so
 * `node scripts/write-sizes.mjs --add` can still measure it to count one.
 */
export function withLimits(bases, sizes) {
  return bases.map((base) => {
    try {
      return { ...base, ...limitOf(base.name, sizes) };
    } catch (error) {
      return { ...base, noLimit: error.message };
    }
  });
}

/** The budgets every measure holds to. */
export const BUDGETS = withLimits(BASES);

/** The host's own: a page has one React, and the embed is not it. */
const HOSTS_OWN = ["react", "react-dom", "react/jsx-runtime", "react-dom/client"];

/** One entry, bundled and split as a product would bundle it: its size, and the packages in it. */
export async function bundleSize(repo, entry, load = "all", { split = true } = {}) {
  const require = createRequire(join(repo, "package.json"));
  const esbuild = require("esbuild");
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: join(repo, "packages", "embed"), loader: "js" },
    bundle: true,
    // One file, every door inlined, where a budget says `split: false`: a host that ships its app as one file (the offline embed).
    splitting: split,
    outdir: "out",
    minify: true,
    format: "esm",
    platform: "browser",
    external: HOSTS_OWN,
    // React's automatic runtime, as every package's tsconfig says (`react-jsx`): esbuild does not read it for a .tsx a plugin resolved, such as `@graview/embed/form`.
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [graviewSources(repo)],
    metafile: true,
    write: false,
    logLevel: "silent",
  });
  const outputs = result.metafile.outputs;
  const name = (path) => relative(join(repo, "out"), join(repo, path));
  /*
   * THE PAGE'S OWN ENTRY, by name. Every chunk fetched by `import()` is an
   * entry point to esbuild too, and the first output carrying one was taken
   * for the page's: a new door (the declared lenses, FR-79) moved the
   * studio's chunk to the front of the list, and the page was measured as
   * though it began there.
   */
  const entryChunk = Object.keys(outputs).find((path) => outputs[path].entryPoint === "<stdin>");
  // What a page loads first: the entry, and every chunk it imports outright, never one it imports when asked.
  const loaded = new Set();
  const visit = (path) => {
    if (loaded.has(path)) return;
    loaded.add(path);
    for (const one of outputs[path].imports) if (one.kind === "import-statement" && outputs[one.path]) visit(one.path);
  };
  if (load === "first") visit(entryChunk);
  else for (const path of Object.keys(outputs)) loaded.add(path);
  const files = result.outputFiles.filter((file) => [...loaded].some((path) => name(path) === relative(join(repo, "out"), file.path)));
  const packagesIn = (paths) => {
    const packages = new Set();
    for (const path of paths) {
      for (const input of Object.keys(outputs[path].inputs)) {
        const found = input.match(/(?:^|\/)packages\/([^/]+)\/src\//);
        if (found) packages.add(`@graview/${found[1]}`);
      }
    }
    return [...packages].sort();
  };
  /* The third-party packages in some paths, by name, for a budget that must not carry one (`@remote-dom/core`). */
  const vendorsIn = (paths) => {
    const vendors = new Set();
    for (const path of paths) {
      for (const input of Object.keys(outputs[path].inputs)) {
        const found = input.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)\//);
        if (found) vendors.add(found[1]);
      }
    }
    return [...vendors].sort();
  };
  // What the page fetches only when it is asked for: every chunk the entry does not import outright.
  const statically = new Set();
  const reach = (path) => {
    if (statically.has(path)) return;
    statically.add(path);
    for (const one of outputs[path].imports) if (one.kind === "import-statement" && outputs[one.path]) reach(one.path);
  };
  reach(entryChunk);
  /* The workspace's own modules in what it measures, each from its package's directory (`core/src/check.ts`), for a budget that must not carry one. */
  const modules = new Set();
  for (const path of loaded) {
    for (const [input, { bytesInOutput }] of Object.entries(outputs[path].inputs)) {
      const found = input.match(/(?:^|\/)packages\/([^/]+\/src\/.+)$/);
      if (found && bytesInOutput > 0) modules.add(found[1]);
    }
  }
  // What the page loads before anything is turned on, whichever `load` the budget holds: a build's report says it beside the whole (`budget-delta.mjs`).
  const upFrontFiles = result.outputFiles.filter((file) => [...statically].some((path) => name(path) === relative(join(repo, "out"), file.path)));
  return {
    minified: files.reduce((sum, file) => sum + file.contents.length, 0),
    gzipped: files.reduce((sum, file) => sum + gzipSync(file.contents).length, 0),
    upFront: { minified: upFrontFiles.reduce((sum, file) => sum + file.contents.length, 0), gzipped: upFrontFiles.reduce((sum, file) => sum + gzipSync(file.contents).length, 0) },
    chunks: files.length,
    packages: packagesIn(loaded),
    vendors: vendorsIn(loaded),
    lazy: packagesIn(Object.keys(outputs).filter((path) => !statically.has(path))),
    modules: [...modules].sort(),
  };
}

/**
 * WHAT NO PAGE CARRIES, up front or later: the universe and its in-app end
 * (`@graview/hub`) answer on a server, never in a page a person opens
 * (Graview HQ feature:f-universe-catalog-and-find); and the Graverse page
 * and the drawing library it alone draws with (`@graview/graverse`,
 * `three`) are the hub's page, never an app's (Graview HQ
 * feature:f-graverse-page). A budget that measures the Graverse page itself
 * says so with `own`.
 */
export const NO_PAGE_CARRIES = ["@graview/hub", "@graview/graverse", "three"];

/** Every budget, measured: what it is, what it may be, what it carries that it must not, and whether it is over. */
export async function measureBudgets(repo, budgets = BUDGETS) {
  const measured = [];
  for (const budget of budgets) {
    const { packages, vendors, lazy, modules, upFront, ...size } = await bundleSize(repo, budget.entry, budget.load ?? "all", { split: budget.split ?? true });
    const carries = [
      ...[...(budget.lacks ?? []), ...NO_PAGE_CARRIES.filter((name) => !(budget.own ?? []).includes(name))].filter((name) => packages.includes(name) || vendors.includes(name)),
      // A module it must not carry, named from its package's directory (`lacksModules`).
      ...(budget.lacksModules ?? []).filter((module) => modules.includes(module)),
    ];
    // A package that must not wait for a chunk of its own: any module of it fetched later fails the budget.
    const defers = (budget.lazyLacks ?? []).filter((name) => lazy.includes(name));
    // Over its bytes, which a pull request that is not a batch only warns of (`budget-mode.mjs`), or carrying what it must not, which fails everywhere.
    const overBytes = size.minified > budget.minified || size.gzipped > budget.gzipped;
    const guarded = carries.length > 0 || defers.length > 0;
    const over = overBytes || guarded;
    measured.push({ name: budget.name, load: budget.load ?? "all", ...size, budget: { minified: budget.minified, gzipped: budget.gzipped }, carries, defers, lazy, overBytes, guarded, over: over || Boolean(budget.noLimit), ...(budget.noLimit ? { noLimit: budget.noLimit } : {}) });
  }
  return measured;
}

/**
 * Why a measured budget fails here, in sentences: what it carries or defers
 * that it must not, everywhere; and its bytes over, unless this run warns
 * of them (`GRAVIEW_BUDGET=warn`, a pull request that is not a batch), when
 * the over is said as a warning and is not a failure.
 */
export function budgetFailures(one, options) {
  const failures = [];
  if (one.carries.length > 0) failures.push(`${one.name} carries ${one.carries.join(", ")}, which it must not`);
  if (one.defers.length > 0) failures.push(`${one.name} leaves ${one.defers.join(", ")} in a chunk fetched later, which must load at once`);
  // A budget with no limit is a mistake, not a size: it fails everywhere.
  if (one.noLimit) return [...failures, one.noLimit];
  return [...failures, ...holdBytes(one, options)];
}
