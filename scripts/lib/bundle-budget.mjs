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
 * A RAISE IS A FILE OF ITS OWN. Every pull request that grew a chunk raised
 * the same entry's two numbers and wrote its note under the same lines, so
 * each one conflicted with the one landed before it. So the numbers below
 * are an entry's base, with the notes that set it, and a raise goes in
 * `scripts/budget-raises/<what-raised-it>.json`, one file per change:
 *
 *   { "budget": "every face", "minified": 1_034, "gzipped": 392,
 *     "note": "Raised when … 1_034 / 392 more. Measured at … / …." }
 *
 * (in JSON, without the underscores). `minified` and `gzipped` are what the
 * change adds, in bytes; a lowering is negative. The budget an entry holds
 * to is its base plus the sum of its raises. The note is the one the
 * comments below would have carried, in the same voice: what grew, why, and
 * what it measured. A raise that names no entry here, or says nothing, fails
 * every measure (`withRaises`), so a raise is never a number nobody can
 * explain. Two pull requests that raise one entry write two files, and
 * neither conflicts with the other.
 *
 * AND IT IS WRITTEN ON THE BATCH. Each pull request's raise was what it
 * added over main alone, and batched they did not sum to what the branches
 * added together. A pull request that is not a `batch/*` branch runs with
 * `GRAVIEW_BUDGET=warn`, where an entry over its bytes is a warning
 * (`budgetFailures`, `budget-mode.mjs`); the batch writes the raise. What
 * an entry carries or defers that it must not fails everywhere.
 *
 * A hosted page's budgets (`hosted-page.mjs`, FR-179) are not here, and
 * their base is never edited upward. A change that spends more of a hosted
 * page up front files a raise beside these, naming `"a hosted page"` or
 * `"a hosted page handed a compiled app"`, the bytes it adds, and the
 * changeset that says so (`"changeset": "<name>.md"`): that changeset says
 * the kilobytes up front it adds, or the change does not pass
 * (`hostedRaises`, and `scripts/require-changeset.mjs` on a pull request).
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { holdBytes } from "./budget-mode.mjs";
import { graviewSources } from "./graview-sources.mjs";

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

/** Bytes, minified and gzipped: each entry's base, before the raises in `scripts/budget-raises/`. */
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
    // Raised when a brand's mark came to be read element by element as the browser reads it before it is drawn
    // (the review after 0.1.15: the rules that searched the string could be talked past), about 4 kB minified,
    // drawn with the bar. Measured at 505_406 / 173_425.
    // Raised when the scene and the pages became two things on the bar and the places left it (FR-137, FR-138): the switch, the
    // place control and its grouped list with their marks, the phone's place line, 2_047 / 595 more. Measured at 507_453 / 174_021.
    // Raised when the bar came to fit its box (it lays itself out by its own width; Find a small box that says its shortcut,
    // the switch's marks alone when its words do not fit): about 2.4 kB minified, all of it the bar. Measured at 510_795 / 175_163.
    // Raised, over the bar that fits its box and FR-140, when a part fetched as it is first drawn came to try again after it
    // failed to arrive and to say so in its place rather than throw (FR-139): `lazyModule` and its line, `retryingImport`, the
    // menu's fetch when the page is idle. 3_049 / 1_355 more. Measured at 513_844 / 176_518.
    // Raised, over FR-139, when a selected record came to be drawn once (FR-141–FR-143): a declared page read for what it
    // already says and the record page leaving that out, a district name fitted to its box and its count said once, a
    // relation said in its words: 3_892 / 1_348 more. Measured at 517_736 / 177_866.
    // Raised by the security review before 0.1.18 (a retry imports only a chunk on the bundle's own origin; a link's pins and
    // dimensions have no prototype). Measured at 517_905 / 177_951.
    // Raised when a lens double-clicked from Up came to open it: the first press waits a double-click's length for the
    // second where the pointer still is, and the one stop down into a picture (`withPicture`): 1_034 / 392 more, over the security review. Measured at 518_939 / 178_343.
    // Raised when views beside editing (FR-149–FR-151), long text on a record page (FR-146–FR-148) and the places in the bar (FR-144, FR-145), landed together over a record drawn once came in one integration, with main's security review, module moves and a lens double-clicked from Up. Measured at 529_985 / 181_983.
    // Raised by the review after 0.1.17: the Ask and its drawer placed inside their embed's box (and read back where a host's
    // transform moved them), a pane kept inside its embed where it fits, a notice put away while its embed is scrolled out of
    // the window. 1_617 / 502 more. Measured at 531_602 / 182_485.
    // Raised when the seat came to float and be quiet: the ask field at the foot of every page is drawn with the face (its
    // panel, the conversation and what it offers are fetched when it is first opened), and the conversation is the app's,
    // held by the provider. 1_081 / 1_038 more. Measured at 532_683 / 183_523.
    // Raised when the seat came to take you where you ask: the conversation reads an ask for a place, a record, a narrowed
    // kind, the problems or what is here as moves, and fetches the resolver (`@graview/tools/go`) with the first ask, not with
    // the page; what stays up front is the turn's glue and the model's "go" names. 1_129 / 1_347 more. Measured at 532_731 / 183_832.
    // Raised when the seat came to draw a view and keep it as a lens: the seat's tools list draft_view and keep_lens when a
    // host offers them (their two definitions), the engine behind its own door (@graview/tools/draft). 2_047 / 1_662 more.
    // Measured at 533_649 / 184_147.
    // Raised when the seat came to take you where you ask and draw a view kept as a lens, wired into the faces over the
    // resolver's and the drafting engine's own branches (which together measured 535_692 / 186_086): an answer's move
    // through the router, the route a drawn view stands at (its page fetched when shown), the reader's kept lenses laid
    // beside the app's places as the face opens, and the host's onKeepLens. 3_609 / 3_242 more. Measured at 539_301 / 189_328.
    // Raised by the pass after the seat: a design's shell drawn under the one bar, which hands the bar its Find, and the
    // seat's words across apps. 1_117 / 734 more. Measured at 540_418 / 190_062.
    // Lowered by the cleanup after the seat: the district's card and drive-in, the altitude control, the others in the city
    // and the seat's marks left the frame's sheet for the scene face's, which only the scene draws. 9_830 / 1_959 fewer.
    // Measured at 530_819 / 188_218.
    // Raised, over the cleanup, when a day came to be said as it is read in every sentence the framework writes and a
    // record's facts, a choice as it is declared, a date filter's day asked beside it with the browser's own date control, and
    // the bar given a place for the scene's own tool, less the place tabs' rules, which left the frame's sheet: 1_598 / 481
    // more. Measured at 532_417 / 188_699.
    // Lowered when the host came to decide the AI once: the reader's picker of rungs, its pills and key fields, the ⚙ and
    // the remembered rung left the seat and the person's menu. 5_885 / 2_137 fewer than main. Measured at 526_532 / 186_562.
    // Raised when a rule came to say its shape: the problems page draws each problem as its rule's line with the record's
    // values and lists every rule as its shape (`RuleLineView`, the kind's mark beside it), the words themselves fetched
    // when a problem is drawn (`@graview/core/lines`). 4_635 / 2_091 more. Measured at 531_167 / 188_653.
    // Raised when a list came to arrange on one quiet line (the lists it opens fetched when first opened, so the line is
    // smaller up front than the row of selects was), its glance kept under a declared row, adding one a press at its end,
    // the end of a page clear of the ask field, and the bar ranking its places: 2_201 / 692 more. Measured at 528_733 / 187_254.
    // And when a large list came to open in a meaningful order with an index of its years or letters, and a design to draw
    // its lists with the same `ListPage`: 3_300 / 1_160 more. Measured at 532_033 / 188_414.
    // Together, over main's rule saying its shape: measured at 536_736 / 190_408.
    // Raised in the review after 0.1.20: the routed face says where its reader is to the others (FR-155), draws what has
    // happened on its bar with each change's way back (FR-152; the list itself behind the bar's panes, fetched with the first
    // change), and says a rule's own sentence apart from its line. 1_704 / 589 more than main. Measured at 535_766 / 190_945.
    // Gzipped raised when a document came to work out facts of the whole graph and a kind to say its time and its author:
    // `fact()` in the evaluator the face reads blocks with, a glance led by `who` and `when`, and each reading of a shared
    // relation listed apart, less a list opening newest first in fewer bytes. 245 / 145 more than main. Measured at 535_746 / 191_209.
    // Lowered when a record came to hold a picture or a document (FR-162, FR-163): the routed face asks what can be done
    // through `@graview/tools/derive`, not the tools' root, so the chat, the agent's tool surface and zod's JSON Schema left
    // its first load — with the value's check, the files' door and the image block in it, 26_338 / 10_784 fewer than main
    // (531_644 / 190_208). The gallery and the editor are a chunk fetched with the first file field drawn. Measured at
    // 505_306 / 179_424.
    minified: 507_000,
    gzipped: 180_200,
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
    minified: 226_800,
    gzipped: 83_600,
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
    minified: 311_000,
    gzipped: 114_800,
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
    // Raised when a brand's mark came to be read element by element as the browser reads it before it is drawn
    // (the review after 0.1.15: the rules that searched the string could be talked past), about 4 kB minified,
    // drawn with the bar. Measured at 693_248 / 179_214.
    // Raised when the scene and the pages became two things on the bar and the places left it (FR-137, FR-138), and an app with a
    // home view came to open on it (FR-136): the bar's switch and place list, and the embed's opening, 3_369 / 992 more.
    // Measured at 696_617 / 180_207.
    // Raised when the bar came to fit its box (it lays itself out by its own width; Find a small box that says its shortcut,
    // the switch's marks alone when its words do not fit): about 2.4 kB minified, all of it the bar. Measured at 699_612 / 181_352.
    // Raised, over the bar that fits its box and FR-140, when a part fetched as it is first drawn came to try again after it
    // failed to arrive and to say so in its place rather than throw (FR-139): `lazyModule` and its line, `retryingImport`, the
    // menu's fetch when the page is idle. 2_986 / 1_355 more. Measured at 702_598 / 182_707.
    // Raised when views beside editing (FR-149–FR-151), long text on a record page (FR-146–FR-148) and the places in the bar (FR-144, FR-145), landed together over a record drawn once came in one integration, with main's security review, module moves and a lens double-clicked from Up. Measured at 709_029 / 185_123.
    // Raised when the seat came to float and be quiet (the ask field with each face, the conversation held by the provider,
    // Find's "Ask:" row): 1_519 / 109 more. Measured at 710_548 / 185_232.
    // Raised when the seat came to take you where you ask and draw a view kept as a lens: the reader's kept lenses beside the
    // places, the host's onKeepLens, a drawn view held with the conversation. Measured at 712_201 / 186_467.
    // Lowered by the cleanup after the seat: the scene's own rules left the frame's sheet for the scene face's, as the pages
    // face's did. 9_527 / 1_765 fewer. Measured at 702_947 / 184_886.
    // Raised by the small truths after the cleanup, over main at 703_342 / 184_990: an address and a plural each said by one
    // rule in core, the keyboard's landing asking only while its window is open. 233 / 216 more. Measured at 703_575 / 185_206.
    // And by a press on a control while the keyboard is nowhere landing it when the control goes (Firefox and Safari on
    // macOS focus no button on click), and a plural standing alone as a label: 325 / 64 more. Measured at 703_900 / 185_270.
    // Lowered when the host came to decide the AI once: no rung remembered in the reader's storage, no picker in the
    // person's menu. 684 / 216 fewer. Measured at 703_216 / 185_054.
    // Raised when the bar came to rank its places (the primary ones stand, six at most) and a declared row to say what it
    // says through its door: 1_928 / 391 more. Measured at 705_144 / 185_445.
    // Raised when a broken rule came to say its values to a host (FR-159), a showing's name to be a fingertip as drawn and the
    // overview's address to mean the overview alone (FR-154), together. Measured at 705_661 / 185_486.
    // And by the review after 0.1.20 (a reader on Pages said where they are, FR-155): 7 fewer, 89 more gzipped. Measured at
    // 705_599 / 185_740.
    minified: 705_900,
    gzipped: 185_800,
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
    // Raised when a brand's mark came to be read element by element as the browser reads it before it is drawn
    // (the review after 0.1.15: the rules that searched the string could be talked past), about 4 kB minified,
    // drawn with the bar. Measured at 1_548_449 / 467_201.
    // Raised with every face's for the switch, the place list and the home view first (FR-136–FR-138), less the scene's landing
    // the home view no longer is: 1_680 / 623 more. Measured at 1_550_975 / 468_183.
    // Raised with the review after 0.1.16: the profile's choices drawn by one style rather than three, the app's line under
    // a home's own headline, the narrow embed's way back to the pages. Measured at 1_551_385 / 468_484.
    // Raised when the bar came to fit its box: about 2.7 kB minified, all of it the bar and the scene's Find hung from it.
    // Measured at 1_554_099 / 469_514.
    // Raised, over the bar that fits its box and FR-140, when a part fetched as it is first drawn came to try again after it
    // failed to arrive and to say so in its place rather than throw (FR-139): `lazyModule` and its line, `retryingImport`, the
    // menu's fetch when the page is idle. 3_358 / 1_475 more. Measured at 1_557_457 / 470_989.
    // Raised, over FR-139, when a selected record came to be drawn once (FR-141–FR-143), with the page at the head of the
    // scene's record and the record in focus held to its box: 4_345 / 1_455 more. Measured at 1_561_802 / 472_444.
    // Raised by the security review before 0.1.18 (a retry imports only a chunk on the bundle's own origin; a link's pins and
    // dimensions have no prototype). Measured at 1_561_966 / 472_529.
    // Raised when a lens double-clicked from Up came to open it: 985 / 364 more, over the security review. Measured at 1_562_951 / 472_893.
    // Raised when views beside editing (FR-149–FR-151), long text on a record page (FR-146–FR-148) and the places in the bar (FR-144, FR-145), landed together over a record drawn once came in one integration, with main's security review, module moves and a lens double-clicked from Up. Measured at 1_581_667 / 479_348.
    // Raised with the pages face's by the review after 0.1.17 (the Ask and the panes kept inside their embed): 1_612 / 551 more.
    // Measured at 1_583_279 / 479_899.
    // Raised when the seat came to float and be quiet: about the same minified (the rail, the quick relations and the log
    // left the scene's face; the field, the Key and the panel came), and 4 kB gzipped, because the open seat and what it
    // offers are chunks of their own, fetched when first opened, and each chunk is gzipped alone. 425 / 4_257 more.
    // Measured at 1_583_704 / 484_156.
    // Raised when the seat came to take you where you ask: the resolver, fetched with the first ask, is a chunk every face
    // carries — about 15 kB minified with what it reads a kind's filters by. Measured at 1_599_651 / 487_268.
    // Raised when the seat came to draw a view and keep it as a lens: the drafting engine (@graview/tools/draft, fetched when
    // a view is first asked for), the two tools that reach it, and the studio's act that takes a lens away (remove-lens).
    // 33_055 / 13_112 more. Measured at 1_616_334 / 493_011.
    // Raised when the seat came to take you where you ask and draw a view kept as a lens, wired into the faces: the frame a
    // drawn view stands in and the Pages route for it, each a chunk of its own fetched when first shown, the keeping and
    // taking back, and the moves made by each face. Measured at 1_649_311 / 513_115.
    // Raised by the pass after the seat: a design's shell under the one bar, the first picture a cut, the seat's words
    // across apps (a day and a yes or no said, what an act still needs in its words). 2_180 / 972 more. Measured at 1_651_491 / 514_087.
    // Raised by the cleanup after the seat, over main at 1_651_812 / 514_225: a keystroke in Find fitting one frame at a hub
    // (the hits a set once per search, a record's words folded once, one collator for the ranking) and the one capitalize
    // in core and in tools each a module of its own. 432 more minified, 176 fewer gzipped. Measured at 1_652_244 / 514_049.
    // Raised when the whole-page Shell and an embed came to wear one bar on the scene: the embed's scene face puts the scene's
    // Activity in the bar as the Shell does (what happened, the turns to take back, the seat's agent), and what the picture is
    // doing on the picture; a day said as it is read in every sentence, and a date filter's day asked in place. The place
    // tabs' rules left the frame's sheet for their own. 6_471 / 1_738 more, over the cleanup. Measured
    // at 1_658_715 / 515_787.
    // Lowered when the host came to decide the AI once: the ladder, its pills, key fields and words, the seat's ⚙ and the
    // studio's, and the rung's honesty sentences left. 9_511 / 3_160 fewer. Measured at 1_649_204 / 512_627.
    // Raised when the graph came to answer who and when without a model: the resolver's chunk, fetched with the first ask,
    // reads a named day, a weekend and a date, and follows one relation by its words ("who's working thursday"); and the
    // person's menu, fetched when first opened, can sign an example "Built with Graview". Nothing more up front.
    // 7_323 / 2_859 more. Measured at 1_656_527 / 515_486.
    // Raised when a rule came to say its shape: the words a rule's line is said in (`@graview/core/lines`, with the rule
    // language's evaluator and parser it reads a judgment with) are a chunk fetched when a problem is first drawn, and the
    // problems page, the record page and the problems' rows draw it. Nothing more up front. 18_573 / 7_674 more.
    // Measured at 1_675_100 / 523_160.
    // Raised when a list came to arrange on one quiet line: the lists its words open (a sort's direction in its values'
    // words, a date group's width, every way to narrow with the ones on pressed, a date's day asked in the list, the arrow
    // keys) are a chunk of their own fetched when one is first opened, about 8.4 KB; the bar ranking its places, a declared
    // row's glance and adding one as a press at a list's end, the rest. 11_522 / 4_044 more. Measured at 1_668_049 / 519_530.
    // And a large list's way through it and `ListPage` for designs: 3_371 / 1_136 more. Measured at 1_671_420 / 520_666.
    // Together, over main's rule saying its shape: measured at 1_690_539 / 528_634.
    // Raised with the pages face's by FR-159, a showing's name as drawn and FR-154, together. Measured at 1_691_411 / 528_975.
    // Raised when who is here came onto the bar (FR-155): the list of names behind the bar's panes, fetched once somebody
    // else is here, and the places list held as it opened (FR-158). 3_901 / 1_622 more. Measured at 1_695_312 / 530_597.
    // Raised when the way back came to leave and the scene to have one (FR-152, FR-153): every byte of it in chunks fetched
    // when it is first needed — the scene's after it draws, the routed face's with the first change, so what a page loads
    // first is smaller on the pages and no larger on the scene — and three chunks more for it. 4_316 / 2_952 more. Measured, over who is here,
    // at 1_699_628 / 533_542.
    // Raised in the review after 0.1.20: the routed face says where its reader is (FR-155) and draws what has happened on its
    // bar (FR-152), the seat's tools fetch the words before any answer (FR-159), and a seat is told a line over what it sees
    // (FR-55). 2_082 / 1_668 more than main. Measured at 1_701_696 / 535_214.
    // Raised by what n-dx surfaced, together: a block's key and the slots a face claims by it, an empty kind folding into
    // More, a shell keeping its bar without its places, and the embed's bar redrawn as the graph changes; the sync and
    // the snapshot left the first load for entries of their own. Measured at 1_701_975 / 535_578.
    // Raised when a document came to work out facts of the whole graph and a kind to say its natural time and its author:
    // `fact()` in the language, the checker's judgment of facts and roles (with the studio's), a list opening newest first
    // and a timeline drawing at a kind's `when`, less a kind's computed fields judged on the page (now the checker's) and
    // the one-relation-one-wording refusal. 3_464 / 1_513 more than main. Measured at 1_705_439 / 537_091.
    // Raised when the seat came to read before it answers (FR-160): the turn a host's model takes with the seat's read
    // tools, and the seat's model — its framing and the reading of its answer — left the faces for a chunk of its own,
    // fetched when a model first answers, so each face is about 3.9 KB smaller before it draws and every face is one chunk
    // more. 2_018 / 1_637 more than main then. Together over facts and roles: measured at 1_707_457 / 538_735.
    // Raised in the review after 0.1.21, by chunks fetched later only — every face as a page loads it first (the budget
    // "embed without the studio") is 0 / 5 smaller: the scene's way back taking its offer down when the scene goes (its
    // door), the Key and the inspector saying a shared relation in each kind's own words, and the schema provider's reason
    // in the words of the kind a line leaves. 825 / 478 more than main. Measured at 1_708_282 / 539_229.
    // Raised when a seat's problems came to be judged over what it sees, a fact's count with them, by chunks fetched later
    // only — every face as a page loads it first is 42 / 42 smaller: the checker's warning for a rule that says a fact some
    // role may not see all of (`rule-says-hidden-fact`), where the studio and the frame's compile carry it, and a change's
    // problems said to a seat as it judges them (`answeredTo`), with the words. 2_364 / 923 more than main. Measured at
    // 1_710_646 / 540_149.
    // Raised again when that met the chat handing a host's turn its app and a responder reading only what its seat sees
    // (#213), by chunks fetched later only: 321 / 243 more together than either alone. Measured at 1_710_967 / 540_392.
    // Raised by the eighth walk, mostly by chunks fetched later: a problem's rows opening the acts on its repairs (their
    // door), a record page's name changed in place and its ↗ a fingertip wide, the seat saying each way to fix it, the way in
    // leaving a seat's own kinds alone; and 144 bytes of what a page loads first (a box nobody ticked sent as no, a name
    // called a name, a creating act not guessed to write its subject, the upgrade's refusal, the bar giving on a phone).
    // 24 / 258 more than main as it measured itself, over the sight of a seat's problems and #213. Measured at 1_710_991 / 540_650.
    // Raised when a phone's seat came to be put away by its ✕, a tap or a pull down (FR-164), by the seat's own chunk,
    // fetched when it is first opened: the pull that follows a finger, the ✕ on a phone, the talk's scroll kept for the
    // sheet opened again. What a page loads first is unchanged up front, 75 bytes more on either face before it draws (the
    // keyboard put on the seat's region on a phone, the field never under 16px). 986 / 218 more than main. Measured at 1_711_977 / 540_868.
    // Raised when the phone's seat sheet (FR-164, #221) met an app filling the phone after it turns (FR-165): the
    // seat's sheet chunk and the faces' re-measure, chunks fetched later only; the first load is 732 bytes smaller.
    // Measured at 1_712_707 / 541_124.
    // Raised when a record came to hold a picture or a document (FR-162, FR-163), mostly by the chunk fetched with the first
    // file field drawn — its gallery, its documents and its editor (`files.tsx`, 12_384, and the resampling a camera's photo
    // is sent through, 403) — and by what every face loads first (see "embed with the studio handed in"). 18_752 / 7_539
    // more than main (1_710_529 / 540_260). Measured at 1_729_281 / 547_799.
    // Raised when that met the phone's seat sheet and an app filling the phone after it turns (#221, #222), in the review
    // after the files: the editor keeping what the field holds as an upload answers, saying a file already there and the
    // ones a field of one left out, and the keyboard kept in it as a file is moved or removed — all in the chunk fetched
    // with the first file field drawn. 19_693 / 7_902 more than main (1_712_707 / 541_115). Measured at 1_732_400 / 549_017.
    // Raised when a failed turn came to say why in the host's own words (FR-166, `hostSentence` in the seat's
    // responder), by about 260 bytes, the seat's chunk. Measured at 1_732_661 / 549_129.
    // And by a creating act logged by what it made (`madeLabel` in the compiled document), about 270 bytes.
    // Measured at 1_732_931 / 549_243.
    // Raised when a document came to name its people (the Roadmap's f-people-kind, f-act-as-me, f-own-end-grants and a
    // sight via a relation), by what the studio carries and chunks fetched later only: the checker's people findings
    // (`check/people.ts`, a document's `$me` in `act-findings.ts`), the studio's kind, grant and sight carrying them, and
    // the strip narrowing an act to the seat's own end of a link. Every face as a page loads it first (the budget "embed
    // without the studio") is 167 bytes smaller minified, 83 more gzipped. 4_262 / 1_467 more than main (1_732_661 /
    // 549_148). Measured at 1_736_923 / 550_615.
    // Raised when a seat's read came to be bounded and a repeated read answered from the first (FR-167), with an empty
    // last step saying the floor's reading (FR-168), by chunks fetched later only: the bounded reads (`agent/reads.ts`,
    // fetched with the first read, which took the record markers with them) and the turn's repeat check in the seat's
    // model. Every face as a page loads it first is unchanged (0 / 7 more gzipped), the studio handed in 630 / 184 smaller
    // and the scene face before it draws 742 smaller. 2_984 / 1_604 more than main (1_737_193 / 550_735). Measured at
    // 1_740_177 / 552_339.
    minified: 1_740_500,
    gzipped: 552_700,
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
    // Raised with every face's when a declared lens came to draw (FR-79) and the rule language came to compute what pages need (FR-83): the studio reaches the lenses through `@graview/primitives`, so here they load with it. With both, measured at 1_393_930 / 407_048.
    // Raised with every face's again when the home and a view came to be written from blocks (FR-81, FR-82): measured at 1_414_220 / 413_619.
    // And with every face's when every part of a document came to have an edit (FR-84) and a place a description (FR-89): measured at 1_443_642 / 422_491.
    // And with every face's when a status board came to draw (FR-97): measured at 1_451_370 / 425_210, from 1_447_691 / 424_068.
    // And with every face's for FR-99, FR-100, FR-101 and FR-105: measured at 1_455_251 / 426_587.
    // With both, measured at 1_458_930 / 427_760.
    // And with every face's when a coverage cell came to draw to what it joins (FR-111) and a coverage grid to be described (FR-112): measured at 1_472_916 / 432_823.
    // And when acts came to say what they set (FR-110, FR-114, FR-115: writes read off an act, a number's range, the other end of a link): the document compiler loads with the studio. Measured at 1_473_024 / 432_613.
    // Lowered when what only a drawn view uses left the frame's entries and the describer came to be fetched when first asked for: measured at 1_471_243 / 435_726.
    // Raised when the document came to hold the whole brand (FR-124–FR-126): the app's mark, name and subtitle in one component, a mark judged before it is drawn, the page's icon. Measured at 1_488_861 / 442_563.
    // Raised with every face's when one app bar came to stand on every face (FR-131, FR-132): the bar, and Find on the scene's face. Measured at 1_506_675 / 449_629.
    // Raised when a brand's mark came to be read element by element as the browser reads it before it is drawn
    // (the review after 0.1.15: the rules that searched the string could be talked past), about 4 kB minified,
    // drawn with the bar. Measured at 1_513_861 / 452_251.
    // Raised with every face's for the switch, the place list and the home view first (FR-136–FR-138): 1_695 / 613 more.
    // Measured at 1_516_402 / 453_220.
    // Raised with every face's for the review after 0.1.16, and the document's own part of it the studio loads: arrange-pages
    // reading the scene's old word, and the check's warning for a switch that says one word twice. Measured at 1_517_351 / 453_603.
    // Raised when the bar came to fit its box: about 2.7 kB minified, all of it the bar and the scene's Find hung from it.
    // Measured at 1_520_065 / 454_627.
    // Raised, over the bar that fits its box and FR-140, when a part fetched as it is first drawn came to try again after it
    // failed to arrive and to say so in its place rather than throw (FR-139): `lazyModule` and its line, `retryingImport`, the
    // menu's fetch when the page is idle. 3_358 / 1_482 more. Measured at 1_523_423 / 456_109.
    // Raised, over FR-139, with every face's for a selected record drawn once (FR-141–FR-143): 4_350 / 1_454 more.
    // Measured at 1_527_773 / 457_563.
    // Raised by the security review before 0.1.18 (a retry imports only a chunk on the bundle's own origin; a link's pins and
    // dimensions have no prototype). Measured at 1_527_937 / 457_645.
    // Raised with every face's when a lens double-clicked from Up came to open it: 985 / 370 more, over the security review. Measured at 1_528_922 / 458_015.
    // Raised when views beside editing (FR-149–FR-151), long text on a record page (FR-146–FR-148) and the places in the bar (FR-144, FR-145), landed together over a record drawn once came in one integration, with main's security review, module moves and a lens double-clicked from Up. Measured at 1_545_447 / 463_365.
    // Raised with the pages face's by the review after 0.1.17 (the Ask and the panes kept inside their embed): 1_612 / 537 more.
    // Measured at 1_547_059 / 463_902.
    // Gzipped raised when the seat came to float and be quiet: 6_687 fewer minified (the rail left), 1_228 more gzipped
    // (the open seat a chunk of its own). Measured at 1_540_372 / 465_130.
    // Raised with the pages face's when the seat came to take you where you ask: 1_221 / 1_358 more. Measured at 1_548_280 / 465_260.
    // Raised with the pages face's when the seat came to draw a view and keep it as a lens: 1_939 / 2_163 more, the two tools'
    // definitions and the studio's act that takes a lens away. Measured at 1_549_531 / 466_208.
    // Raised with the pages face's when the seat came to take you where you ask and draw a view kept as a lens. Measured at
    // 1_552_767 / 473_850.
    // Raised with the pages face's by the pass after the seat: 1_619 / 766 more. Measured at 1_554_386 / 474_616.
    // Raised with every face's by the cleanup after the seat, over main at 1_554_617 / 474_711: 391 more minified, 212 fewer
    // gzipped. Measured at 1_555_008 / 474_499.
    // Raised with every face's when the whole-page Shell and an embed came to wear one bar on the scene: 6_439 / 1_715 more,
    // over the cleanup. Measured at 1_561_447 / 476_214.
    // Lowered with every face's when the host came to decide the AI once: 8_170 / 2_769 fewer. Measured at 1_553_277 / 473_445.
    // Raised with the pages face's when a rule came to say its shape: 4_927 / 2_554 more. Measured at 1_558_204 / 475_999.
    // Raised with the pages face's when a list came to arrange on one quiet line and the bar to rank its places: 3_646 / 1_041
    // more, the arranging lists behind their own door. Measured at 1_556_923 / 474_486.
    // And with the pages face's when a large list came to have a way through it and a design to draw with `ListPage`:
    // 3_371 / 1_126 more. Measured at 1_560_294 / 475_612.
    // Together, over main's rule saying its shape: measured at 1_565_066 / 478_232.
    // Raised with the pages face's by FR-159, a showing's name as drawn and FR-154, together. Measured at 1_565_769 / 478_533.
    // And by who is here on the bar (FR-155): 98 more gzipped. Measured at 1_565_646 / 478_631.
    // And by the review after 0.1.20, with the pages face's: 1_664 / 1_446 more than main. Measured at 1_565_087 / 480_013.
    // And by what n-dx surfaced (a block's key and its claimed slots, an empty kind folding): measured at 1_565_358 / 480_308.
    // Raised with every face's when a document came to work out facts of the whole graph and a kind to say its natural
    // time and its author: the studio carries the checker, and the checker now judges a fact as a computed field and a
    // role against its field's type (`facts-and-roles.ts`, `computedFindings`), less the one-relation-one-wording refusal
    // and a kind's computed fields judged twice. 2_809 / 1_199 more than main. Measured at 1_568_167 / 481_507.
    // Gzipped only, when the checker's fact-rule warning (#216) met each blocks lens claiming under its own address and
    // the bar counting per kind: 17 bytes over together. Measured at 1_566_803 / 481_617.
    // Raised when a record came to hold a picture or a document (FR-162, FR-163), by what this page loads first: the
    // value's check and its mark (`files.ts`, 962), the image block, the file field's door on every face that draws a
    // record, and the checker reading a field as a document says it from modules of their own (`field-spec.ts`,
    // `view-specs.ts`, which is what takes 1_609 bytes off the hosted page's first load). The gallery and the editor are a
    // chunk fetched with the first file field drawn. 4_965 / 2_083 more than main (1_566_369 / 481_360). Measured at
    // 1_571_334 / 483_443.
    // Re-set when that met the phone's seat sheet and an app filling the phone after it turns (#221, #222), with the review
    // after the files: 5_009 / 2_089 more than main (1_567_179 / 481_691), 44 / 6 more than #223 measured itself over its
    // main, while a hosted page's first load is 1_603 bytes smaller than main and a page handed a compiled app 251.
    // Measured at 1_572_188 / 483_780.
    // And by a failed turn saying why in the host's own words (FR-166): the studio's seat carries the responder.
    // Measured at 1_572_449 / 483_878.
    // And by a creating act logged by what it made (`madeLabel` in the compiled document). Measured at 1_572_719 / 484_001.
    // Raised with every face's when a document came to name its people: the studio carries the checker, and the checker
    // now judges the people kind, a sight via a relation, a grant held to your own end of a link and a document's `$me`
    // (`check/people.ts`, `act-findings.ts`), and the studio models all three. 4_262 / 1_453 more than main, while a
    // hosted page's first load is 39 bytes smaller than main and a page handed a compiled app 61. Measured at
    // 1_576_711 / 485_331.
    // None of that can wait for a chunk: the studio judges each change with `checkApp` as it is made, so the checker is
    // what it draws with. The review before 0.1.27 paid for its own fixes here (an own-end grant held to every link an
    // act touches, an act done as you undone only by you, a sight following its relation's rename) by saying the
    // checker's people findings and a document edit's refusals once, and the editor reading a plain object and an
    // effect's `$name` with the compiled document's own: 698 bytes smaller minified than main (1_576_981 / 485_456), 42 more
    // gzipped. Measured at 1_576_283 / 485_498.
    minified: 1_577_000,
    gzipped: 485_600,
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
    minified: 2_266_000,
    gzipped: 769_000,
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
    minified: 2_000,
    gzipped: 1_000,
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
    minified: 59_000,
    gzipped: 20_000,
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
    // Raised when a brand's mark came to be read element by element as the browser reads it before it is drawn
    // (the review after 0.1.15: the rules that searched the string could be talked past), about 4 kB minified,
    // the guest host judging an inline logo before it makes an image of the host page from it. Measured at 16_358 / 7_540.
    // Raised when the host's half of a worker view, and its drawing, came to be asked for again after they failed to arrive
    // (FR-139): `retryingImport`, and asking again when the browser is back online. 688 / 287 more. Measured at 17_046 / 7_826.
    minified: 17_300,
    gzipped: 8_000,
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
    // Raised when a brand's mark came to be read element by element as the browser reads it before it is drawn
    // (the review after 0.1.15: the rules that searched the string could be talked past), about 4 kB minified,
    // the guest host judging an inline logo before it makes an image of the host page from it. Measured at 16_857 / 7_266.
    // Raised when the host's half of a worker view, and its drawing, came to be asked for again after they failed to arrive
    // (FR-139): `retryingImport`, and asking again when the browser is back online. 753 / 343 more. Measured at 17_610 / 7_610.
    // Raised when views beside editing (FR-149–FR-151), long text on a record page (FR-146–FR-148) and the places in the bar (FR-144, FR-145), landed together over a record drawn once came in one integration, with main's security review, module moves and a lens double-clicked from Up. Measured at 18_781 / 8_177.
    minified: 19_000,
    gzipped: 8_350,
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
    minified: 18_750,
    gzipped: 7_500,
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
    // Raised when a brand's mark came to be read element by element as the browser reads it before it is drawn
    // (the review after 0.1.15: the rules that searched the string could be talked past), about 4 kB minified,
    // the guest host judging an inline logo before it makes an image of the host page from it. Measured at 126_521 / 45_488.
    // Raised when the host's half of a worker view, and its drawing, came to be asked for again after they failed to arrive
    // (FR-139): `retryingImport`, and asking again when the browser is back online. 582 / 252 more. Measured at 127_103 / 45_742.
    // Raised when views beside editing (FR-149–FR-151), long text on a record page (FR-146–FR-148) and the places in the bar (FR-144, FR-145), landed together over a record drawn once came in one integration, with main's security review, module moves and a lens double-clicked from Up. Measured at 130_001 / 46_790.
    // Raised when a link or `graview.navigate` that goes nowhere says why, naming the places, and a bare string that is a place's slug
    // goes to the place (host/links.ts), and the runtime it carries as text says which DOM methods its elements lack. 740 / 336 more,
    // all fetched only when a view first draws. Measured at 130_741 / 47_126.
    // Raised when a view draws an image the app holds by its content address, resolved where the host says those live
    // (open-judge.ts, open-draw.ts). 328 / 146 more, all fetched only when a view first draws. Measured at 131_069 / 47_272.
    minified: 131_300,
    gzipped: 47_500,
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
    minified: 60_500,
    gzipped: 20_850,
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
    minified: 38_500,
    gzipped: 15_000,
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
    minified: 615_000,
    gzipped: 162_000,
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
    minified: 81_000,
    gzipped: 29_500,
    load: "first",
    lacks: ["zod", "@graview/pages", "@graview/render", "@graview/ship", "@graview/studio", "@graview/guest"],
    lacksModules: ["core/src/graph/store.ts", "primitives/src/whole-bar.tsx", "primitives/src/menu-pane.tsx", "primitives/src/inbox-pane.tsx", "primitives/src/find.tsx"],
  },
  {
    name: "a host's bar and its menu",
    /* The same with the menu's items, fetched as the menu is reached for. Measured at 99_730 / 36_760. */
    entry: `import { mountHostBar } from "@graview/embed/host-bar"; globalThis.mount = mountHostBar;`,
    minified: 102_000,
    gzipped: 37_800,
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
    minified: 530_000,
    gzipped: 185_000,
    load: "all",
    lacksModules: STORAGE_PARTS,
  },
];

/** Where the raises live: one JSON file per change. */
export const RAISES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "budget-raises");

/** Every raise in a directory, each with the file it came from. None when there is no directory. */
export function readRaises(dir = RAISES_DIR) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      let raise;
      try {
        raise = JSON.parse(readFileSync(join(dir, file), "utf8"));
      } catch (error) {
        throw new Error(`scripts/budget-raises/${file} is not JSON: ${error.message}`);
      }
      return { ...raise, file };
    });
}

/** The hosted page's two budgets, raised only by a file that names its changeset (`hosted-page.mjs`, FR-179). */
export const HOSTED_BUDGET_NAMES = ["a hosted page", "a hosted page handed a compiled app"];

/**
 * The bases with their raises added. A raise that names no budget, moves
 * neither number by a whole number of bytes, or carries no note is refused
 * here, so every measure fails with the file named.
 */
export function withRaises(bases, raises) {
  const byName = new Map(bases.map((base) => [base.name, { ...base, raises: [] }]));
  for (const raise of raises) {
    // A hosted page's raise is `hosted-page.mjs`'s to add up and to judge.
    if (HOSTED_BUDGET_NAMES.includes(raise.budget)) continue;
    // So is the worker's, `import-cost.mjs`'s.
    if (raise.budget === "Cloud's worker") continue;
    const where = `scripts/budget-raises/${raise.file ?? "(a raise)"}`;
    const entry = byName.get(raise.budget);
    if (!entry) throw new Error(`${where} raises "${raise.budget}", which is not a budget: name one of ${[...byName.keys()].map((name) => `"${name}"`).join(", ")}`);
    for (const size of ["minified", "gzipped"]) {
      if (!Number.isInteger(raise[size])) throw new Error(`${where} must say how many bytes ${size} it adds, as a whole number (0 when none)`);
    }
    if (typeof raise.note !== "string" || raise.note.trim().length < 20) {
      throw new Error(`${where} carries no note: say what grew, why, and what it measured, in a sentence`);
    }
    entry.minified += raise.minified;
    entry.gzipped += raise.gzipped;
    entry.raises.push(raise.file);
  }
  return [...byName.values()];
}

/** The budgets every measure holds to: each base, plus its raises. */
export const BUDGETS = withRaises(BASES, readRaises());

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
    measured.push({ name: budget.name, load: budget.load ?? "all", ...size, budget: { minified: budget.minified, gzipped: budget.gzipped }, carries, defers, lazy, overBytes, guarded, over });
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
  return [...failures, ...holdBytes(one, options)];
}
