import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  COMPILER_MODULES,
  HOSTED_PAGE_BASE,
  HOSTED_PAGE_BUDGET,
  HOSTED_PAGE_COMPILED_BASE,
  HOSTED_PAGE_COMPILED_BUDGET,
  HOSTED_PAGE_COMPILED_ENTRY,
  HOSTED_RAISES,
  hostedRaises,
  keepingSubscriptions,
  measureHostedPage,
  packageOf,
  withHostedRaises,
  // @ts-expect-error — a plain .mjs module, without types.
} from "../scripts/lib/hosted-page.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { hostedPageMarkdown } from "../scripts/lib/hosted-page-notes.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { holdBytes } from "../scripts/lib/budget-mode.mjs";

/**
 * A HOSTED PAGE KEEPS TO ITS BUDGET (FR-57). Graview Cloud's shell —
 * `openRemote` plus the embed over a document-compiled app — carried
 * 1.11 MB of framework before the app drew. Built the way Cloud builds it,
 * over the vendors document, it is measured from esbuild's metafile
 * (`pnpm hosted` writes the same as docs/hosted-page.json).
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
type Measured = {
  upFront: { minified: number; gzipped: number; zod: number; packages: Record<string, number>; modules: Record<string, number> };
  whenAsked: { minified: number; packages: Record<string, number>; doors: { module: string; minified: number }[] };
  beforeDrawn: Record<"scene" | "pages", { minified: number; fetched: number; packages: Record<string, number> }>;
  over: boolean;
};

let measured: Measured;
let handed: Measured;
beforeAll(async () => {
  [measured, handed] = (await Promise.all([measureHostedPage(repo), measureHostedPage(repo, HOSTED_PAGE_COMPILED_ENTRY)])) as [Measured, Measured];
}, 120_000);

describe("a hosted page", () => {
  it("is measured as Cloud's shell is built: React, zod and the framework that draws the app are in what it loads up front", () => {
    for (const name of ["react-dom", "zod", "@graview/core", "@graview/embed", "@graview/ship"]) expect(Object.keys(measured.upFront.packages)).toContain(name);
  });

  it("carries at most its budget up front, minified and gzipped: 537.5 KB and 186.4 KB since the headroom after 0.1.29, and only a raise that names its changeset adds to either", () => {
    // A byte ceiling: over on a pull request that is not a batch, a warning (GRAVIEW_BUDGET=warn); its zod is held below, everywhere.
    expect(holdBytes({ name: "a hosted page", minified: measured.upFront.minified, gzipped: measured.upFront.gzipped, budget: HOSTED_PAGE_BUDGET })).toEqual([]);
  });

  it("carries at most 150 KB of zod up front", () => {
    expect(measured.upFront.zod, `${Math.round(measured.upFront.zod / 1024)} KB`).toBeLessThanOrEqual(HOSTED_PAGE_BUDGET.zod);
  });

  it("draws either face without loading the other: the scene carries no routed face, the pages no scene", () => {
    const scene = Object.keys(measured.beforeDrawn.scene.packages);
    const pages = Object.keys(measured.beforeDrawn.pages.packages);
    expect(scene).not.toContain("@graview/pages");
    expect(scene).not.toContain("react-router");
    // The scene itself is @graview/react's; the pages draw with its provider alone.
    expect(measured.beforeDrawn.pages.packages["@graview/react"] ?? 0).toBeLessThan(measured.beforeDrawn.scene.packages["@graview/react"]! / 2);
    expect(pages).toContain("@graview/pages");
  });

  it("is smaller before either face draws than it was up front before the faces were fetched as drawn", () => {
    // 1,075 KB up front, measured this way before FR-57: the face fetched as it is drawn does not hide the bytes, it leaves them out.
    // Raised from 800 KB when the home and a view came to be written from blocks (FR-81, FR-82): the scene before it draws measured
    // 817_424 bytes before them and 836_810 with them (the pages 785_745 and 804_522) — the blocks' renderer, their vocabulary and the landing.
    // 860 KB since FR-110–FR-116 together: the scene face measured 870_479 B before it draws (it was 860_295 at 850).
    // 865 KB since a brand's mark is read element by element before it is drawn (the review after 0.1.15): the scene face measured 883_431 B.
    // 867 KB since the switch and the place list (FR-137, FR-138) and the home view first (FR-136): the scene face measured 886_469 B, 2_209 more than before them.
    // 870 KB since the bar fits its box: the scene face measured 889_834 B, 2_612 more than before it (887_222).
    // 873 KB since a lazy part tries again after it failed to arrive (FR-139), over the bar that fits its box: the scene face measured 893_470 B, 3_636 more.
    // 877 KB since a selected record is drawn once (FR-141–FR-143), over FR-139: the scene face measured 897_697 B, 4_227 more.
    // 878 KB since a lens double-clicked from Up opens it: the scene face measured 898_844 B over the security review before 0.1.18.
    // 891 KB since views beside editing, long text on a record page and the places in the bar landed together (FR-144–FR-151), over a lens double-clicked from Up: the scene face measured 911_396 B, 12_552 more.
    // 892 KB since the seat takes you where you ask: the conversation's glue for moves, the resolver itself fetched with the first ask: the scene face measured 912_858 B, 1_462 more.
    // 893 KB since a seat's tools may draw a view and keep it as a lens (draft_view, keep_lens): their two definitions ride with the seat, the engine behind a door; the scene face measured 913_473 B, 1_813 more than before them (911_660).
    // 880 KB since the host decides the AI once: the reader's picker of rungs and the ⚙ left the seat and the person's menu,
    // and the margin the budget had kept was taken back: the scene face measured 900_495 B, 2_041 fewer than main (902_536).
    // 881 KB since a rule says its shape: the standing counts rules broken (`brokenWords`) and a document's rule keeps what its line is said from, the words themselves fetched with what draws a problem (`@graview/core/lines`): the scene face measured 901_567 B with FR-157's scene from a page that held nothing.
    // 883 KB since the bar ranks its places and a list arranges on one quiet line (its lists behind a door), over a rule saying its shape and FR-157: the scene face measured 903_581 B.
    // 884 KB since a broken rule says its values to a host (FR-159, the engine's hook), a showing's name a fingertip as drawn and the overview's address alone (FR-154), together: the scene face measured 904_192 B.
    // Still 884 KB when the inspector's pane and the seat's tools came to be fetched when an act is first wanted: the scene face measured 856_430 B, 46_530 under main's 902_960.
    // 887 KB since the second half of the 0.1.30 wave landed together: graview.dev's fixes to the scene (an edge sign clear of the corner, a tie taking the kit's route), a screen reader told each stop (named controls, focus after a move, another seat's change said) and a kind's list in its declared order: the scene face measured 906_948 B, 1_732 over 884.
    // 888 KB since a change came to be said in words, said with nobody shown here, and asked from what the record holds in the scene's ask too: the scene face measured 909_040 B, 2_092 more than before them (906_948).
    // 889 KB since the GPU path holds past 128 live views (the scene hands a view the GPU cannot follow to the DOM in place): the scene face measured 909_597 B, 285 over 888.
    // 893 KB since the scene's cards and ties were fixed together (2026-10-15): a card says there is more at its edge, its "+N more" opens the rest, and a chosen record's ties keep their words until reached, placed clear of the cards' titles: the scene face measured 913_594 B, 4_554 more than before them (909_040).
    // 894 KB with both landed: the scene's cards and ties over the GPU path's hand-off to the DOM.
    // 891 KB since 2026-10-15, when a template came to say records by their labels and take `capital`, a card to say its glance exactly and its prose on a line, and the bar to name a place once and read `pages.first` once a visit: the scene face measured 911_198 B, 2_158 more than before them (909_040).
    // 897 KB with the templates' fixes over the scene's cards and the GPU hand-off.
    // 891 KB since blocks came to lay out as written (2026-10-15, fix/blocks-layout: a nested headline a section's, row groups, rows, badges, a large figure, a rule's sentence first, a place without its form): the scene face measured 911_746 B, 2_706 more than before them (909_040).
    // 900 KB with the blocks' layout over the templates' fixes, the scene's cards and the GPU hand-off.
    // 906 KB since the Beatles' discography's fixes (2026-10-15, fix/lenses-and-views): a list that shows its next page and groups by a linked record, a coverage that says it has nothing to cross and orders its rows, a career calendar spanning its records, a place known by its title and an image from an origin the host lists: the scene face measured 926_488 B, 6_044 more than main (920_444).
    // 889 KB since the tenth walk's carried dead ends (W-217 to W-225): Find going into a kind whole and landing the keys on its line, a raised kind's way in, the past on the arranging line, the trail's headroom and the scene's foot clear of the ask field: the scene face measured 909_930 B, 1_642 over 887.
    // 908 KB with the tenth walk's carried dead ends over the Beatles' fixes and the rest of the 0.1.30 wave.
    // 910 KB since nothing came to stand over a control the watch found covered (W-224) and Pages came to honor the Ask box setting: the scene face measured 931_431 B, 1_966 more than before them (929_465).
    // 911 KB since the first load came to wait on less (Roadmap f-perf-first-load): the switch fetches the scene before it draws it, the other face is fetched when a desk's page is idle or a hand reaches for it, and a remote store opens on a handed state: the scene face measured 932_473 B, 1_042 more than before them (931_431).
    // 919 KB since the scene draws on the GPU by default where it can (Roadmap f-gpu-default, f-plane-blur): the choice of path, the blur's preferences and budget, the one treatment both paths draw, and the door to the capture path — whose modules shared with the scene (the plane model, the connectors) now sit in a chunk the scene fetches: the scene face measured 940_163 B, 7_690 more than before it (932_473). Nothing up front changed.
    // 922 KB since the inline AI came (Roadmap f-ai-candidate-catalog, f-activity-ai-entries): the scene draws the menu's AI section and the ghost through their doors, and Activity reads the AI's entries, whose rows are fetched with the first: the scene face measured 943_677 B, 3_514 more than before it (940_163).
    // 926 KB since Notify me came (Roadmap f-notify-subscriptions): the menu's row on both faces, a record's and an act's press, and Activity's count, the sheet and the list behind their doors: the scene face measured 947_611 B, 3_934 more than before it (943_677).
    // 933 KB since dates came to be typed as people say them (Roadmap f-date-inputs): a record's date changed in place with its end moved alongside, a calendar placing an instant on the reader's clock, the door to the editor (the editor, its month and the reader of what is typed are fetched when first asked for), and the wall-time helpers on @graview/core/words, whose barrel also places the reader in a chunk the scene fetches: the scene face measured 954_856 B, 7_245 more than before it (947_611). Up front, 42 bytes more (569_696 to 569_738): the instant check `describeArg` reads.
    // 935 KB since datetimes came to be said in the app's time zone (Roadmap f-app-time-zone): the page's zone beside its locale, an instant read on a named clock and back, the `time` and `datetime` formatters and `timeZone` on the provider: the scene face measured 957_342 B, 2_064 more than before it (955_278).
    // 938 KB since every relation came with its connect and disconnect (Roadmap f-relation-acts-derived): the store registers each relation's derived pair, its titles and its name read back against the kinds: 2_675 more on its own (955_278 to 957_953), with the time zone 937.5 KB together.
    // 939 KB since a record came to hold a video (0.1.37): a video field's schema up front, and the guest host's half of a view's `<graview-video>` and `data-lightbox` beside the faces' views: the scene face measured 956_303 B, 1_025 more than before it (955_278).
    // 940 KB since a view that draws its members late still gets its lines (0.1.37): the scene's lines watch the views a measurement found short of a member and measure again once one is drawn (`watchDrawnLate`): the scene face measured 956_303 B, 1_032 more than before it (955_271). Nothing up front changed.
    // 941 KB since a rule's today() came to be the app's day (Roadmap f-app-time-zone): today() read in the app's zone and a store told the zone judged and ticked on it: the scene face measured 958_071 B, 736 more than before it (957_335).
    // 942 KB since the twelfth walk (0.1.37): a repair says what it still asks for, a press its act's own input refused is told to a watching harness, and a record's facts are drawn by one `RecordField`: the scene face measured 963_478 B, 918 more than 940 KB.
    // 943 KB since the right-click menu came to offer a view the app already has before drawing a new one (Roadmap f-menu-suggests-existing-views): what a place is and reads, carried by the registry — the matching and its rows are fetched with the inline AI: the scene face measured 964_641 B, 77 more than before it (964_564).
    // 945 KB since a status board came to move without buttons (Roadmap f-board-move-without-buttons, f-lens-search-filter): the menu's Move to › section on both faces and the options a declared lens is held to: the scene face measured 966_453 B, 1_889 more than before it (964_564).
    // 945 KB since the app's name on a phone's bar came to keep its mark (0.1.38): two rules in the bar's stylesheet: the scene face measured 964_653 B, 45 over 942 KB.
    // 955 KB since a place came to be hidden, deleted and restored from its menu (Roadmap f-place-menu-views): both faces' menus offer Hide and Delete for a place and go elsewhere when the place drawn is deleted, the bar's places open them, and the frame's registry is tidied as the host keeps its views: the scene face measured 977_750 B over the 0.1.38 batch beside it (966_453 before it, at 945).
    // 956 KB since a headline bound to a long field came to be warned of and drawn a step smaller: `view-headline-long` in the view checker a page that compiles its document carries, and one rule in the blocks' stylesheet: the scene face measured 978_345 B, 597 more than before it (977_748).
    // 956 KB since what a page fetches before it is wanted came to wait for the first draw (FR-194), and the routed face stopped fetching the acts' pane for a selection it draws nothing for: the scene face measured 977_928 B, 413 more than before it (977_515).
    // 957 KB once both of 0.1.40's 956 KB raises above were merged: each measured alone against the branch it started from, together they come to 978_997 B.
    // 957 KB since a focused record's words came to get ground of their own (0.1.40): the band laid out by relation with a caption's room, captions leveled over a row's tallest card, a tie's words only where no caption says them, one count per district: the scene face measured 978_975 B, 1_460 more than before it (977_515). Nothing up front changed.
    // 958 KB once the focused scene's words were merged onto the two raises above: each measured alone, together 980_457 B.
    // 959 KB since the bar came to hold still at every width: the app's name read unwrapped off a ruler of its own (`nameGiven`), the row weighed with the name as it would stand on one line: the scene face measured 980_995 B, 538 more than before it (980_457).
    // 960 KB since a brand's logo came to have one for each scheme: the mark drawn for each, the theme's rule that hides the other scheme's and inverts a fallback asked for in the dark: the scene face measured 982_536 B, 1_541 more than before it (980_995).
    // 960 KB since the document format came to build its shapes on first use (Roadmap f-smaller-worker): zod/mini's lazy schema and the fifteen wrappers over the shapes: the scene face measured 982_187 B, 1_192 more than before it (980_995).
    // 961 KB once both of 0.1.42's 960 KB raises above were merged: together 983_734 B.
    // 962 KB since an op carries its value once less (op format 2): the scene face measured 984_496 B, 560 more — the inverse worked out where it is read, a format-1 one dropped, and the format said on the wire.
    // 964 KB since a view the host keeps came to be a place in the nav (Roadmap q-custom-views-in-nav): the bar lists a view `pages.order` names among the lists and opens on one `pages.first` names, a kind `pages.hide` names leaves the drop-down, and the place menu hides a kind's list: the scene face measured 986_279 B, 1_783 more than before it (984_496).
    // 963 KB since a compacted store serves no unseen id (FR-199): the scene face measured 985_521 B, 1_025 more — what a checkpoint keeps of the records behind it, and the seat view judging from it.
    // 966 KB once both of 0.1.44's raises above were merged (measured together on the batch).
    // 969 KB since the built-in views came to look designed (Roadmap f-auto-view-type-polish): the blocks' stylesheet's type scale, a group's count, a line of facts as chips, the theme's spacing scale: the scene face measured 992_224 B, 4_449 more than before it (987_775).
    // 972 KB since a worker view came to be as tall as it draws (Roadmap f-view-content-height): the scene draws a view of the members as a card held to its box — its title, what fits, a fade where there is more, Open to its place (`ScenePreview`): the scene face measured 995_024 B, 3_020 more than before it (992_004).
    // 973 KB since a place came to be said drawn once its lens has drawn, not once the lens's module arrived: the watch the faces hand their parts, and each part saying when it suspends and draws: 878 B more on the scene face.
    // 974 KB since a worker view of one record came to be the same card on the Scene (Roadmap f-scene-record-view-card): the card named for the record with Open to its page, Expand and Collapse where there are no pages, its measure of all it holds, and the ring's room at its foot: the scene face measured 997_272 B, 1_376 more than before it (995_896).
    // 977 KB since an act came to be found by another spelling of its name, a derived edit to name the act that writes a field it refuses and a number given as its digits to be read, and a headline opening on a count in words to start with a capital: the scene face measured 999_696 B, 2_430 more than before them (997_266).
    // 978 KB since a declared row came to name its record where its blocks do not, and a key's abbreviation to be said as its letters: 1_237 B more on the scene face.
    // 981 KB since every form came to ask in one order (Roadmap f-forms-same-order-everywhere) and a document came to name an act in another spelling in a grant or a repair (Roadmap f-act-spellings-in-declarations): the store derives a record's edit and the strip its questions in the order a creating form asks, and the compile writes a grant's or a repair's act as its own name: the scene face measured 1_003_731 B, 2_803 more than before them (1_000_928).
    // 983 KB since a lineage came to keep its judge, run, evidence and a later build's keys, a decline to refuse the same change by what it means, and a suggestion to expire: the scene face measured 1_002_336 B, 1_408 more than before them (1_000_928).
    // 984 KB since the 0.1.49 batch came together: what each raise above measured alone, with the dream's run id on its lineage — the scene face measured 1_006_737 B.
    // 979 KB since the formats came to fail closed for 1.0: a primitive or a typed value a build does not know refused where ops are folded, an author's kind read through `authorKindOf`, two refusal codes more: the scene face measured 1_002_138 B, 666 over 978.
    // 980 KB since the Suggested tray came to say Not now and what was done while a person was away, and Activity to fold a night's run into one row: the provider hands the tray the host's `dismissals` and `whileAway`, and the bar fetches the tray for them: the scene face measured 1_002_816 B, 480 more than before them (1_002_336).
    // 981 KB since a text field came to take a splice (collaborative text, phase 1): the `splice-text` primitive folded, undone, served and read back wherever a patch is: the scene face measured 1_004_074 B, 1_578 over 979.
    // 981 KB since a link came to keep its own id and data, every creating act to honor a caller's id, and the wire to say a position as an opaque cursor: the scene face measured 1_004_096 B, 1_958 more than before them (1_002_138).
    // 980 KB since edits came to reach readers when they are published (Roadmap f-publishing-lifecycle): the declaration's publishing, the store's hooks for publish and the provider fetching the reader's view on demand: the scene face measured 1_002_949 B, 1_830 more than before it (1_001_119).
    // 983 KB since text came to be typed together (collaborative text, phase 2): the store's hooks for `@graview/core/typing`, which carries the act and the merge on demand: the scene face measured 1_005_441 B, 1_337 more than before it (1_004_104).
    // 992 KB since the 0.1.50 batch came together: formats that fail closed, the tray's Not now, a text field's splice, a link's id, a caller's id and an opaque cursor, the publishing lifecycle and typing that merges, on top of the 0.1.49 batch — the scene face measured 1_015_718 B.
    // 993 KB since text came to be typed together over the wire (collaborative text, phase 3): `remote.typing`, which imports its door, the insides it hands it, a whole write's merge base and the store's hook for carrying pending typing over a rebase: the scene face measured 1_016_710 B, 992 more than before it (1_015_718).
    // 994 KB since a field typed together came to be edited live (collaborative text, phase 4): the provider's `typing`, the context an editor finds it by and the presence's caret: the scene face measured 1_017_143 B, 433 more than before it (1_016_710).
    // 995 KB since typing came to be said in words and hardened (collaborative text, phases 5 and 6): Activity folding one person's runs into one field and saying them, and the rebase and the remote's undo fixes the fuzz found: the scene face measured 1_018_704 B, 1_561 more than before it (1_017_143).
    // 996 KB since a place's list came to be exported as it is shown (Roadmap f-view-export-csv): the place menu reading what a drawn list says of itself, and the provider's `onExport` — the menu's rows are the list's, and the writer and the download are fetched with the press: the scene face measured 1_018_918 B, 214 more than before it (1_018_704), 38 over 995.
    // 1000 KB since the 0.1.53 batch: a store came to count past every id it takes (FR-204) and a deleted view never to draw, a home's included (FR-202), 279 B; and the scene came to keep up with a hand on a large app (no React state while a drag moves, the grids under the picture elements a hand moves, a cut drawn in the render that asks for it, the pan out of the layout's key, `PanFree`, the ground's grids drawn where the world is moved to), 3_934 B: together the scene face measured 1_023_244 B with the export (1_018_918 before them).
    // 1001 KB since a graph put back to a snapshot it held came to keep where things stood, so a live client lists records in the server's order after a refused call: the scene face measured 1_024_206 B, 291 more than before it (1_023_915).
    // 1003 KB since an app came to stand on a ground of its own: the compile draws the panel, the edge and a floating sheet from the brand's `ground` and derives a dark one from a light one (`ground.ts`): the scene face measured 1_026_185 B, 2_270 more than before it (1_023_915).
    // 1004 KB since what people could not do came to be recorded (Roadmap f-friction-log): the one door a page records through, `openRemote` posting to `/graview/friction` and recording an act the server refused, a search that found nothing and a form's refusal on the routed face: the scene face measured 1_027_242 B, 715 more than before it (1_026_527).
    // 1008 KB since this batch came together: a ground judged on every pair the check holds (Roadmap f-ground-suggestion-passes, f-dark-brand-accent), a date that knows only its year or month (f-partial-dates) and every option said by its label (f-option-labels): the scene face measured 1_032_107 B, 4_379 more than main (1_027_728).
    // 1010 KB since a computed value is said as its format (Roadmap f-computed-format, FR-217) and a date emptied in place is cleared (f-clear-date-in-place): the scene face measured 1_033_712 B, 1_605 more than main (1_032_107).
    // 1009 KB since a text block came to say how many lines a card or a row shows of it (FR-218): its `lines` compiled, resolved and drawn on the element: the scene face measured 1_033_062 B, 955 more than main (1_032_107).
    // 1011 KB once both came together in one batch: the scene face measured 1_034_667 B, 2_560 more than main (1_032_107).
    // 1021 KB since Find's list came to stay still under the pointer and a record's acts to be asked for (the desk's panel, a narrow strip's "⋯", marked words, each kind's "All N" row, the keys said): the scene face measured 1_045_225 B, 10_558 more than main (1_034_667).
    // 1012 KB since a Notion connection came to land through the acts that fit it: the compile reads the fields a connection maps onto each kind's plan and the checker chooses the act a page is made through: the scene face measured 1_035_948 B, 1_281 more than main (1_034_667).
    // 1022 KB once both came together: Find staying still and acts asked for, and a Notion connection landing through the acts that fit it: the scene face measured 1_046_506 B.
    // 1025 KB since the store came to judge what an act rides by the rule it rides (an undo of an undo, a merge's other record, a kept link, a change to one day of a series, a keystroke, a record withheld whole): the scene face measured 1_048_660 B, 2_154 more than main (1_046_506).
    // 1023 KB since data came never to become code or markup: a typeface held to names quoted in pairs before it is written into a style sheet, the scoper ending a string at a line break, a figure drawn only once svgProblem has read it and a plan review applying only the rows a person kept: the scene face measured 1_046_976 B, 470 more than main (1_046_506).
    // 1023 KB since a lineage came to say which fields its basis read and a merge of two records of one name to say which is which: the scene face measured 1_046_772 B, 266 more than main (1_046_506).
    // 1023 KB since a removed record's id came never to be made again, a seat acting for a person to read another app as that person, and an id never to quote a field a sight keeps: the scene face measured 1_047_010 B, 504 more than main (1_046_506).
    // 1023 KB since workspace state that only the log's tail carried came to be kept past a compaction (the modules on and what stood published, kept by a checkpoint and read there): the scene face measured 1_047_001 B, 495 more than main (1_046_506).
    // 1023 KB since Start fresh came to be asked for in its own tab (a one-time value in sessionStorage, `freshAddress`): the scene face measured 1_046_736 B, 230 more than main (1_046_506).
    // 1027 KB once the security audit's seven fix branches came together (each line above measured its own branch against main): the scene face measured 1_050_625 B, 4_119 more than main (1_046_506).
    // 1028 KB since a keystroke and an Edit came to ride an act only where it would run on the record (`wouldRun`, asked by the store's `type-text` and by `editableFields`): the scene face measured 1_051_757 B, 839 more than main (1_050_918).
    // 1029 KB since a compaction came to be asked for format 1 (`CompactOptions.format`): the store holds the horizon where `formatStamp` says 1, reading the stamp and the formats it writes where it checkpoints: the scene face measured 1_053_204 B, 537 more than main (1_052_667).
    // 1032 KB since a host's buttons came to stand on the app bar (FR-227) and a PDF's box came to be sized only once loaded (FR-234): the bar's buttons, the control they fold into and its popover, `barActions` on the frame and both handles; the PDF's line and its box ride the files part behind its door: the scene face measured 1_055_953 B, 4_196 more than main (1_051_757).
    // 1029 KB since a record's card on the Scene came to say there is more at its foot (FR-231): More on the fade's ground, a link where there are pages and a press that grows the card where there are none: the scene face measured 1_053_156 B, 1_399 more than main (1_051_757).
    // 1031 KB since the scene's ground came to answer a right-click and a resting finger with the menu (FR-228), a suggestion's chips to be the buttons Activity names a record with (FR-225) and Activity's rows to wrap rather than scroll sideways (FR-226): the scene face measured 1_054_901 B, 3_144 more than main (1_051_757). Nothing up front changed.
    // 1031 KB since a choice came to take several of its options at once (Roadmap f-multi-select-enum, FR-233): the list an enum compiles to and the words that say each option by its label, the in-place editor's group of boxes, a list filtered by one of them: the scene face measured 1_054_746 B, 2_989 more than before it (1_051_757).
    // 1037 KB once the 0.1.61 batch's nine branches were merged (each line above measured its own branch against main): the scene face measured 1_061_271 B, 9_514 more than main (1_051_757).
    // 1038 KB since a host's Report this came to the framework's own error toasts (FR-237) and the side accent left every notice (FR-236): the board's framework voice, the scene's where and the frame's hand of `onReport`; the chip and the button ride the notices' door: the scene face measured 1_062_059 B, 788 more than main (1_061_271).
    // 1045 KB since formulas came to join text and build a date-time and an act to carry a change across a link (Roadmap f-formula-text-datetime, f-acts-update-linked): the evaluator's seven functions and their date arithmetic, the compiled act's `through` effect and the store judging each far record's own edit: the scene face measured 1_068_380 B, 7_109 more than main (1_061_271).
    // 1038 KB since a year or a month alone came to be kept, compared and drawn (Roadmap f-partial-dates-arithmetic and its three siblings): the span a date covers, a rule comparing by it, which scheme's logo a scheme draws, a blocks home's mark and the calendar's month: the scene face measured 1_062_625 B, 1_354 more than main (1_061_271).
    // 1040 KB since a rule came to cover every record without a cost warning (Roadmap f-rule-covers-every): the schema's `covers`, the compiler resolving the walk against the relations, and the judge that walks it once: the scene face measured 1_064_463 B, 3_192 more than main (1_061_271).
    // 1040 KB since a suggestion came to take a vote from someone who may not accept it (Roadmap f-suggestion-votes): the built-in vote-suggestion act, the vote on its op, the gesture that queues what the deciding vote has the actor make, and the tray's vote and tally: the scene face measured 1_064_592 B, 3_321 more than main (1_061_271).
    // 1053 KB once the 0.1.62 batch's twelve branches were merged, each measured alone against main: the scene face measured 1_077_516 B.
    // 1054 KB since a shared or signed-out seat came to be refused a vote on a suggestion (Roadmap f-votes-shared-seat): who is anybody in particular, an advisory vote kept under its visitor and counted apart, and the tray's Sign in to vote: the scene face measured 1_078_694 B, 1_027 more than main (1_077_667).
    // 1054 KB since a Notion connection came to keep several data sources and to say on a record's page which one keeps it ("Kept in step with Notion · Tasks"): the line on the record's page and the compile reading a connection's sources: the scene face measured 1_078_654 B, 987 more than main (1_077_667).
    // 1056 KB once the 0.1.63 batch's branches were merged, each measured alone against main: the scene face measured 1_080_549 B.
    // 1060 KB since a record came to follow the record it derives from (Roadmap f-keep-linked): the store keeping `derives` in step and `validateGraph` saying one out of step: the scene face measured 1_082_988 B, over feat/workflows.
    // 1055 KB since a workflow came to set aside what is done with and to ask about a run as one suggestion (Roadmap f-retention-rules, f-job-approvals): a lineage that names which of a suggestion's changes a person took, a decline that leaves those out, and the tray's list of a run's changes: the scene face measured 1_079_378 B, 1_549 more than feat/workflows (1_077_829).
    // 1056 KB since a timeline came to be accepted only where it draws, money never to read ".00", an option to be said by its label in a template and a batch of acts by each act (Roadmap f-lifelogics-findings): the timeline's bindings in words, a sum rounded to the cent and its places, a choice's labels on each kind's shape: the scene face measured 1_080_480 B, 2_813 more than main (1_077_667).
    // 1054 KB since an app's workflows came to stand on the Scene's map (Roadmap f-jobs-declared): the scene reading the declared workflows and its door to their layer: the scene face measured 1_078_353 B, 566 more than feat/workflows (1_077_787).
    // 1054 KB since an iPad's bar came to fit and its scene to hold still: the bar taking what runs past its row off the places' room, the city keeping a choice in sight from where it stands, and the scene's box held while only Safari's toolbar folded away: the scene face measured 1_079_279 B, 1_763 more than main (1_077_516).
    // 1066 KB once the 0.1.63 batch held C1–C9 and the workflows (W1, W2, W3, W5), each measured alone against main: the scene face measured 1_090_838 B.
    // 1066 KB once the archive step and a run asked as one suggestion (Roadmap f-retention-rules, f-job-approvals) joined the 0.1.63 batch: the scene face measured 1_090_783 B.
    // 1068 KB once the 0.1.63 batch also held the archive step and a run asked as one suggestion (W4): the scene face measured 1_092_396 B.
    // 1071 KB since a person came to propose changes and a reviewer to accept them (Roadmap f-proposals-for-review): the store's own "Propose changes" act and the proposal it makes, a grant's `propose`, and an act's form whose button reads "Propose": the scene face measured 1_096_224 B, 3_828 more than batch/0-1-63 (1_092_396).
    // 1072 KB since an app's own images came to be drawn under its base (Roadmap f-brand-marks-under-app-base) and a face that owns the page came to put the app's theme-color in its head (f-app-icons-home-screen): `assetsAt` on the provider and the frame, `assetSrc`, `useThemeColor` and `themeColorsOf`: the scene face measured 1_097_638 B, 1_414 more than main (1_096_224).
    // 1078 KB since the Scene came to hold steady under a finger and a mouse (Roadmap f-scene-interaction-pass): two fingers read from their pointers, a hand's zoom painted as a transform until it lets go, and a press a beat after a tap landing on what it was aimed at: the scene face measured 1_102_710 B, 6_486 more than main (1_096_224).
    // 1079 KB with both in batch/0-1-64: 1_097_638 + 6_486 = 1_104_124 B.
    // 1080 KB since a phone's sheet came to leave the city where it stood (Roadmap f-scene-sheet-keeps-the-city): the city kept at its size under a choice's sheet with the choice lifted above it, the zoom not drawn on that sheet, and the keyboard bringing a district into sight with its showings: the scene face measured 1_105_903 B, 1_063 more than main (1_104_840).
    // 1081 KB since a phone's sheet came to show most of the screen (Roadmap f-scene-sheet-keeps-the-city, the follow-up): the choice not pushed into the sliver of map the top rest leaves and no edge signs on it; the handle itself is the panel's, fetched when a panel opens: the scene face measured 1_105_965 B, 62 more than batch/0-1-65 (1_105_903).
    // 1082 KB since going into a district on a phone came to read clean (Roadmap f-phone-drive-in-reads-clean): the bar naming the district or record the reader is in, the Key and a chosen record's Acts in Up's row on a phone's ground, the scene's phone layout giving Up that row, and a keyboard landing judged once the ground settles: the scene face measured 1_107_673 B, 1_770 more than before it (1_105_903).
    // 1082 KB with both in batch/0-1-65: the scene face measured 1_107_735 B.
    // 1080 KB since the right-click menu came to take typing (Roadmap f-menu-type-anything) and Option to keep the browser's own menu: a popover's first stop passing over the menu's field, Option heard on the scene's cards, lines and ground, and the pages' Inspect and its sheet taken out: the scene face measured 1_105_669 B, 829 more than main after 0.1.64 (1_104_840), Graview standing among who is here while it thinks with them.
    // 1081 KB since two figures at one spot came to be drawn once with their names together (Roadmap f-menu-type-anything: "Graview, for Nora" over "Nora's agent"): the scene face measured 1_106_241 B, 572 more than with the plan's presence alone.
    // 1082 KB since a menu at the pointer keeps its top as it narrows and its card opens where it stood (Roadmap f-menu-type-anything): the scene face measured 1_107_683 B, 1_442 more.
    // 1083 KB since a right-click inside a worker view came to name the menu for the section under it and offer "Make this better" (Roadmap f-make-this-section-better): only what a view's place lends and the fetch of the section finder and the menu's rows on the first right-click inside a view are here; the scene face measured 1_108_954 B, 1_271 more than the menu at the pointer alone (1_107_683).
    // 1086 KB with the menu (f-menu-type-anything, f-menu-learns, f-make-this-section-better) and the phone's sheet and drive-in together in batch/0-1-65: 1_107_735 + 4_114 = 1_111_849 B; the scene face measured 1_111_845 B.
    // 1087 KB since tidying came to hold the actor to every change a person took back (Roadmap f-declines-a-person-meant): what a person declined is judged off the page, by `@graview/core/tidying` (`DECLINES`), so up front is 734 B smaller, but the scene fetches that entry for Activity's digest before it draws, and it now carries a person's undo of any change and a person's unlink as declines, and what a checkpoint keeps of them: the scene face measured 1_113_013 B, 1_168 more than main after 0.1.65 (1_111_845).
    // 1093 KB since the app bar came to be calmer (Roadmap f-app-bar-calm): the app menu's control, a host's Share and the inbox's bell with its one count, which the scene draws at once with the seat it keeps; the inbox's tabs and the menu's rows are fetched when first opened: the scene face measured 1_118_536 B, 6_691 more than main (1_111_845).
    // 1092 KB since a record's values came to be drawn and changed by their type (Roadmap f-facts-by-type): the scene's card draws the same values the record page does — a yes or no a switch, a choice its options or its menu, a day with its weekday and how far it is, an empty field saying how to fill it, a refusal said beside its value: the scene face measured 1_117_595 B, 5_750 more than main (1_111_845).
    // 1087 KB since a right-click on a built-in page came to offer "Make “Tasks” better" (Roadmap f-make-any-page-better): the host's `onDraftChange` handed through, the frame drawing what the host's views list as forked, the menu waiting for its section on a page's parts and handing words about the look to it; the card and the drafts are fetched when asked for: the scene face measured 1_112_586 B, 741 more than main after 0.1.65 (1_111_845), with the menu laid out field first, Chat and Better UI under it.
    // 1088 KB since a right-click in the scene came to offer Better UI on a place and a record, and to be about the list whose column it is in (Roadmap f-make-any-page-better): the scene face measured 1_113_430 B, 844 more than with Better UI on the pages alone (1_112_586).
    // 1102 KB with tidying's declines (f-declines-a-person-meant), the calm app bar (f-app-bar-calm), the facts by type (f-facts-by-type), Better UI on any page and in the scene's menu (f-make-any-page-better) and a worker view reading today from graview (f-views-know-today) together in batch/0-1-66: 1_111_845 + 1_168 + 6_691 + 5_750 + 1_585 = 1_127_039 B from the first four branches; the scene face measured 1_127_557 B, with the app menu's control going to the pages when the scene's Better UI asks it and #511's 286 B.
    // 1104 KB since a district's name came to stand under its plot on the GPU path, and its name and landmark to be captured whole there: a plot's two lengths handed to the host on both paths, the host measuring what it draws past its box and growing its box to hold it, and the capture path drawing that box with the layout's where it was: the scene face measured 1_129_858 B, 2_301 more than main after 0.1.66 (1_127_557).
    // 1105 KB since a host's status came to stand on the app bar beside its tools (Roadmap f-bar-status-item): its mark and its word, its sentence on hover and as its description, a link where it has an `href`: the scene face measured 1_131_353 B, 1_495 more than batch/0-1-67 (1_129_858).
    // 1106 KB with the whole 0.1.67 batch together, the Safari menu's second layout among it (a pane in the top layer drawn where it was placed): the scene face measured 1_131_562 B, 209 more than with the host's status alone (1_131_353).
    // 1110 KB since a seat came to carry a profile and a view to keep values for whoever is looking (Roadmap f-viewer-state-and-me-framework): `meOf` and a profile's person in the store, the seat headers, and `viewerState` handed through: the scene face measured 1_135_765 B, 4_203 more than with the whole 0.1.67 batch (1_131_562).
    // 1103 KB since Activity's digest came from `@graview/core/history`, so `@graview/core/tidying` loads with the tray (Roadmap f-inbox-needs-you-first): the scene face measured 1_128_860 B, 2_702 fewer than the 0.1.67 batch, with the bell counting what needs a person.
    // 1108 KB with the whole 0.1.70 batch together (2026-11-07): a seat's profile and what a view keeps, and the tray bringing `@graview/core/tidying` with it, among the rest: the scene face measured 1_133_632 B, 2_070 more than with the whole 0.1.67 batch (1_131_562).
    // 1109 KB since a document act came to clear an optional field set to null and the rule language to read `$subject`, the record itself (Roadmap f-act-clears-optional-field, f-guard-reads-record-not-argument): the scene face measured 1_134_725 B, 1_093 more than the whole 0.1.70 batch (1_133_632).
    // 1109 KB since a view that throws is caught in its own slot and the keyboard moves to its panel and back (`ViewBoundary`'s `said`, `onCaught`, `reset`, Roadmap f-bleed-phone-rule-rtl): the scene face measured 1_135_203 B, 1_571 more than the whole 0.1.70 batch (1_133_632).
    // 1109 KB since an act came to be offered only where it applies (Roadmap f-me-offered-without-sight-of-people, f-several-bar-offers-only-what-applies): the store's `wouldDo` and a seat kept from its own person, the several bar's judging without a rehearsal, and a record or a link that is not there said in words: the scene face measured 1_134_689 B, 1_057 more than the 0.1.70 batch (1_133_632).
    // 1112 KB with the whole 0.1.71 batch together (2026-11-09): a document act that clears a field and a condition that says `$subject`, a view that throws caught in its own slot, acts offered only where they apply, the account pane, a view's own font origins and bounded faces, and the desk's keyboard: the scene face measured 1_138_290 B, 4_658 more than the whole 0.1.70 batch (1_133_632).
    // 1113 KB since History came to the app menu and `showHistory()` to the mount handle (Roadmap f-host-opens-history): the app menu's control drawn wherever the face keeps a playback, a mount's history door, and a playback asked to give the keyboard to its scrubber: the scene face measured 1_138_948 B, 658 more than the whole 0.1.71 batch (1_138_290).
    // 1114 KB with the whole 0.1.72 batch together (2026-11-10): History in the app menu, and a frame lent the app's faces with pictures by record and its growth held: the scene face measured 1_139_723 B, 1_433 more than the whole 0.1.71 batch (1_138_290).
    // 1115 KB since a worker view came to be told what its seat cannot see (Roadmap f-view-knows-what-its-seat-cannot-see): a registered view reads the host's `signIn` and hands it to its host, which draws it where everything the view reads is kept from the seat: the scene face measured 1_140_887 B, 151 more than 1114 KB held on the 0.1.73 batch.
    // 1121 KB since a member who joins came to be bound to the person entered for them (Roadmap f-invite-binds-existing-person): every store reads a seat as it is bound now, serves each seat what it may be told of who is bound, and names a bound person in Activity by their record: the scene face measured 1_147_069 B.
    // 1124 KB since a field came to keep a time of day, a document act to hand its condition as data and apply to judge each call and each write through one path (HQ features f-template-format-cloud-additions, f-may-seat-run-act-on-record), with security and reliability fixes: the scene face measured 1_150_113 B, 2_209 over 1121 KB.
    // 1125 KB since a bare app came to look designed by default (Roadmap f-better-bare-app-defaults): a blocks home's derived row says its kind's glance, a glance leads with its kind's date and names a moment's zone only to a reader elsewhere, a warning carries its mark, its words or its pattern: the scene face measured 1_151_234 B.
    // 1128 KB with the whole 0.1.74 batch together (2026-11-11): a place drawn for an e-ink device's screen, a field that keeps a time of day and what a seat may run, and a bare app that looks designed, each measured against main: the scene face measured 1_154_955 B, 2_955 over 1125 KB.
    // 1129 KB since the page and the city came to be one face a host turns on (`sceneUnderPages`, 0.2.0): the level control, its keys and legend, and lines kept off what stands at the foot: the scene face measured 1_155_787 B, 832 over the whole 0.1.74 batch (1_154_955).
    // 1134 KB since the 0.2.1 batch brought together mount taking `sceneUnderPages` (FR-239; 1131 KB alone, 1_553 over 0.2.0's 1_155_786), the security and reliability fixes for bound people (1132 KB alone, at 1_158_341) and the one face's own changes: the scene face measured 1_160_785 B on the batch.
    // 1136 KB since the security and reliability fixes for suggestions: the scene face measured 1_162_402 B, 1_617 over the 0.2.1 batch (1_160_785).
    // 1138 KB since a host came to end a person's binding: an undo of a binding blocked only by what moved its record: the scene face measured 1_164_362 B, 1_960 over the 1_162_402 before it.
    // 1139 KB with the whole 0.2.4 batch together (2026-11-15): a host ending a person's binding and asking whether a record may be bound, a kind's list page drawing the view that replaces it, a view's problems said by code and its pictures saying their shape, each measured against main: the scene face measured 1_165_440 B, 1_078 over the 1_164_362 before them.
    // 1143 KB with the whole 0.2.5 batch together (2026-11-16): a host's own rows on the right-click menu, a field that says it is cited, the lighter composer, a profile's person record getting an id of its own and the one face holding on a slower machine, under a pinch that pans and at Nearby on the home, each measured against main: the scene face measured 1_170_333 B, 4_893 over the 1_165_440 before them.
    // 1146 KB with the whole 0.2.6 batch together (2026-11-18): a rule's day read in the app's own zone, an owner moving a person bound to the wrong record and what they did to the right one, and a board's title fitted between words with a removed record coming down on a slow machine, each measured against main: the scene face measured 1_173_001 B, 2_668 over the 1_170_333 before them.
    // 1150 KB with the whole 0.2.7 batch together (2026-11-18): an owner merging a member's own record into the person entered for them, an optional record argument offered as a picker with a kind's form beside its list, and a picture or video offering its download, each measured against main: the scene face measured 1_177_030 B, 3_527 over the 1_173_503 before them.
    // 1166 KB with the whole 0.2.10 batch together (2026-11-21): every record saying when it was made and last changed and by whom, kept as each seat may see them, in lists, templates, rules, computed values and jobs, and the guest host and a page reading whether a seat is told them from a small module of their own, measured against main: the scene face measured 1_192_902 B, 15_303 over the 1_177_599 ceiling before it.
    // A byte ceiling, raised on the batch: over on a pull request that is not a batch, a warning (GRAVIEW_BUDGET=warn).
    // 1172 KB with the whole 0.2.12 batch together (2026-11-23): a person moved carrying every link, a record's last change said once, a file's preview, the several bar's one rehearsal, the forms' edges, a workflow step that publishes and the map lens, measured against main: the scene face measured 1_198_788 B, 4_805 over the 1166 KB ceiling before it.
    // 1175 KB with the whole 0.2.13 batch together (2026-11-23): a rename carrying the kept views that read it, a device drawn as its seat, a view playing the app's reel, a static page drawing a record's pictures and the Fast slot showing only what it is sure of, measured against main: the scene face measured 1_202_124 B, 1_997 over the 1172 KB ceiling before it.
    // 1179 KB with the whole 0.2.14 batch together (2026-11-24): a view kept mounted when the reel starts or stops, a framed guest handed the reel, and a right-click and the hover chip inside a view about the record under the pointer, measured against main: the scene face measured 1_206_118 B, 2_919 over the 1175 KB ceiling before it.
    // 1182 KB with the whole 0.2.16 batch together (2026-11-25): the opening screen lifting once the page is painted, a custom page kept as it is left and fetched ahead of its first visit (305 B of it, the guest host none), the pages face's bell coming with its bar, a view's video and a frame's height said, measured against main: the scene face measured 1_209_198 B, 1_903 over the 1179 KB ceiling before it.
    // 1183 KB with the whole 0.2.17 batch together (2026-11-26): the one face by default with its seat and studio, a kept frame told it is off the page, and the embed's one face held to its box, measured against main: the scene face measured 1_210_664 B, 297 over the 1182 KB ceiling before it.
    // 1191 KB with the whole 0.2.18 batch together (2026-11-26): rooms an app declares, with the message kind, its acts and a room page offered from the person's menu, and the host's support panel, measured against main: the scene face measured 1_218_947 B, 7_556 over the 1183 KB ceiling before it.
    // 1201 KB with the second part of the 0.2.18 batch together (2026-11-30): replies folded under their message, the Conversations place and a record's talk badge, and every conversation with the AI kept privately in the graph — the message kind, its rooms, acts and a policy folded into every app: the scene face measured 1_228_706 B, 9_123 over the 1191 KB ceiling before it.
    // 1202 KB with the 0.2.19 batch together (2026-11-30): an app's declared address kept by the compiled document, and Find's comparisons in core's query, measured against main: the scene face measured 1_230_292 B, 1_064 more than main and 469 over the 1201 KB ceiling before it.
    // 1204 KB with the 0.2.20 batch together (2026-12-01): a host turning chat off and the store's chat, rooms and talk read through `chatOn`, `roomsOn` and `talkOn`, the room page drawn as a chat, and security and reliability fixes, measured against main: the scene face measured 1_232_286 B, 1_994 more than main and 1_439 over the 1202 KB ceiling before it.
    // 1220 KB with the 0.2.21 batch together (2026-12-01): Talk to the app, its message acts and a host's talk, Talk's door beside every face, and a long list drawing its first screen first, measured against main: the scene face measured 1_240_229 B and the pages face 1_248_316 B, 15_421 over the 1204 KB ceiling before it.
    // 1223 KB with the 0.2.24 batch together (2026-12-03): each signed-out visitor's requests in Talk kept as their own, the host's intent guesser, a mention reaching the person an account is bound to and the one face carrying a host's actions, measured against main: the pages face measured 1_251_069 B, 1_790 over the 1220 KB ceiling before it.
    // 1224 KB with the 0.2.25 batch together (2026-12-04): a request to the owners carrying its status and a message hidden there, a person on a link held to Talk's visitor limits, and message acts judged by the act, measured against main: the pages face measured 1_253_253 B, 902 over the 1223 KB ceiling before it.
    // 1225 KB with the 0.2.27 batch (2026-12-04): a framework act never taking a name an app already uses, measured against main: the pages face measured 1_253_587 B, 212 over the 1224 KB ceiling before it.
    // 1229 KB with the 0.2.28 batch together (2026-12-04): the AI's doors and the faces lent, hash routing and a read-only mount, and a shared conversation read by members, measured against main: the pages face measured 1_257_605 B, 3,206 over the 1225 KB ceiling before it.
    // 1230 KB with the 0.2.29 batch together (2026-12-05): a sight that binds the owner, Talk's composer and request actions, and frame views' own heading and bleed, measured against main: the pages face measured 1_258_773 B, 278 over the 1229 KB ceiling before it.
    // 1232 KB with the 0.2.30 batch (2026-12-05): names like Object members read as names in the hub and core, measured against main: the pages face measured 1_260_779 B, 1,260 over the 1230 KB ceiling before it.
    // 1236 KB with the 0.2.31 batch (2026-12-06): places and views said by role and a deck that presents full screen, measured against main: the pages face measured 1_264_234 B, 2,667 over the 1232 KB ceiling before it.
    // 1243 KB with the 0.2.35 batch together (2026-12-09): an app's views sharing one script, a select the host fills, a video that plays on its own and a list in turn, a linked record read in a view and a frame view's deck, measured against main: the pages face measured 1_272_136 B, 6,473 over the 1236 KB ceiling before it.
    // 1249 KB with the 0.2.37 batch together (2026-12-09): a declared sight taking where, unless, follows and mine, and a change that adds sights saying what it keeps, measured against main: the pages face measured 1_278_016 B, 5,185 over the 1243 KB ceiling before it.
    // 1252 KB with the 0.2.38 batch together (2026-12-10): pictures on a comment, a room's message and a request to the owners, a change to an app keeping its messages, an app switching its History off, and a presented view knowing its slide, led and followed together, measured against main: the pages face measured 1_281_503 B, 2,528 over the 1249 KB ceiling before it.
    // 1253 KB with the 0.2.39 batch together (2026-12-10): a member whose role sees records through a linked person seeing them on the page, in history and past views, and in a change they preview, measured against main: the pages face measured 1_282_548 B, 501 over the 1252 KB ceiling before it.
    // 1260 KB with the 0.2.41 batch together (2026-12-11): a slash typed in a field staying in the field, a record's comments scrolling with the page, a member able to fill in a kept field of their own record that is still empty, a chat thread resolved, a kind's own list taking roles, a card's menu moving it between columns and a declared job offered from the bar, measured against main: the pages face measured 1_290_180 B, 7_109 over the 1253 KB ceiling before it.
    // 1264 KB with the 0.2.41 batch again (2026-12-11): a large app quicker to type in and redraw (a store keeping what it judged for each state of its graph) and quicker to open and scroll (a record's computed values worked out once for what they read), measured against main: the pages face measured 1_293_560 B, 3_321 over the 1260 KB ceiling before it.
    // 1265 KB with the 0.2.43 batch together (2026-12-14): security and reliability fixes for the hub's search, a frame view reading a linked record in another app as its seat does, and a view's pictures drawn from the host's smaller copies, measured against main: the pages face measured 1_294_602 B, 266 over the 1264 KB ceiling before it.
    // 1276 KB with the 0.2.45 batch together (2026-12-15): a long list drawing only the rows near the screen, a field that references any record in any app, a seat bounded by another seat's sight, views told who made a record and small fixes, measured against main: the pages face measured 1_305_586 B, 10_284 more than main and 10_227 over the 1265 KB ceiling before it.
    // 1278 KB with the 0.2.46 batch (2026-12-15): security and reliability fixes, measured against main: the pages face measured 1_307_799 B, 2_213 more than main and 1_176 over the 1276 KB ceiling before it.
    // 1298 KB with the 0.3.0 batch (2026-12-16): one list of views, one menu, a nav each app chooses, personas, the Graverse page's host options and security and reliability fixes, measured against main: the pages face measured 1_328_465 B, 19_794 over the 1278 KB ceiling before it; the scene face 1_308_576 B, 95 under it.
    // 1312 KB with the 0.3.2 batch (2026-12-17): sights that end at a time, a sight that may keep a field its kind requires, a long list measured again when its text size changes, and security and reliability fixes, over the 1298 KB ceiling before it.
    // 1319 KB with the 0.3.5 batch (2026-12-18), down from 0.3.4's 1336 KB: a hosted page that loads the checker only where findings are shown, a role held in a record counted on the page and in the agent's tools, and a record kept here linking a record its host keeps; the pages face measured 1_350_127 B.
    // 1323 KB with the 0.3.6 batch (2026-12-18): a change said in one line everywhere, a request named by the credential it came in on, the person's indicator a tile and a dot, and security and reliability fixes: the pages face measured 1_353_864 B, over the 1319 KB ceiling before it.
    // 1324 KB with the 0.3.7 batch (2026-12-18): a workflow the host starts as its declared seat, and a long board that scrolls on a phone: the pages face measured 1_355_407 B, over the 1323 KB ceiling before it.
    // 1328 KB with the 0.3.8 batch (2026-12-19): the bar's search beside the person's indicator, and a home view drawn on an app with no records: the pages face measured 1_359_317 B, over the 1324 KB ceiling before it.
    // 1334 KB with the 0.3.8 batch (2026-12-19): security and reliability fixes, with the host's own dialog that confirms what a view writes (#1010), and the bar a host's own pages wear, its menu taking a person and notifications (#1014): the pages face measured 1_364_679 B, over the 1328 KB ceiling before it.
    // 1337 KB with 0.3.10 (2026-12-19): an @ offers the app's members, and a frame view's asks reach the pages' host: the pages face measured 1_368_211 B, 2_196 over 1334 KB, 479 of it up front.
    // 1347 KB with the 0.3.11 batch (2026-12-20): a public app found by search and AI, long text arriving after the first draw where a host turns it on, and security and reliability fixes for what a view asks of a person: the pages face measured 1_378_313 B, 10_101 more than main and 9_226 over 1337 KB, 8_910 of it up front.
    // 1350 KB with the 0.3.12 batch (2026-12-20): a page opening on the copy it kept and fetching only the changes since, and a page coming back sent only the ops it missed: the pages face measured 1_382_294 B, 3_981 more than main and 2_967 over 1347 KB, 3_975 of it up front.
    // 1352 KB with the 0.3.13 batch (2026-12-20): typing carried over a compacted log, and a link to a host's record read the same in and out of the seat's window: the pages face measured 1_384_070 B, 1_776 more than main and 1_671 over 1350 KB, 1_776 of it up front.
    // 1362 KB with the 0.3.14 batch (2026-12-21): a change elsewhere redrawing a large app's page only where it reaches, the Graverse saying what its lines join, and the bar's search keeping what was typed: the pages face measured 1_393_985 B, 9_915 more than main and 9_538 over 1352 KB, 9_260 of it up front.
    // 1366 KB with the 0.3.16 batch (2026-12-21): a live write that costs what it touches and a count that says what a seat sees: the pages face measured 1_398_362 B, 13_901 more than main and 3_675 over 1362 KB, 13_629 of it up front.
    // 1370 KB with the 0.4.1 batch (2026-12-22): a field held `unique` in the page's store (#1069), Nearby panning every district out from under the page (#1071) and the home's "Original" link a 24-pixel target (#1072): the pages face measured 1_402_417 B, 4_056 more than 0.4.0 and 3_634 over 1366 KB, 4_001 of it up front.
    // 1393 KB with the 0.4.2 batch (2026-12-23): the gallery home and its designed lists (#1073, #1077, #1086), a unique field's index and limits (#1079, #1080), the shared visitor seat and link visitors read-only (#1089, #1098) and Activity's sentences (#1094): the pages face measured 1_423_200 B, 20_783 more than 0.4.1 and 20_321 over 1370 KB, 6_936 of it up front, with room for the batch's last build.
    // 1398 KB with the 0.4.5 batch (2026-12-24): a date plus a number adding days in a rule (#1114), and security and reliability fixes (#1111, #1117): the pages face measured 1_429_848 B, 3_417 over 1393 KB, with room for the two builds still to join the batch.
    // 1400 KB with the rest of the 0.4.5 batch (2026-12-24): a store served through its port taking every store option (#1116), an undo through the port (#1118) and security and reliability fixes (#1119), the pages face measured 1_431_420 B, 1_572 more than with the first five builds and 131 under the 1398 KB ceiling before it.
    // 1406 KB with the 0.4.6 batch (2026-12-27): a long text read in one pass (#1123), a frame handed who is looking and a brand face falling back to its kind (#1125), an act under a name the store answers refused (#1126), a seat reading a log with visitors in it in what is new (#1124), each signed-out visitor editing what they made (#1131), a storage port holding an app to its limits and answering votes and suggestions (#1129, #1128), a value held within sight read in bounded steps (#1130), a seat's view reading the store as it is while nothing is kept from it (#1134), and security and reliability fixes (#1132, #1133): the pages face measured 1_438_942 B, 5_343 over the 1400 KB ceiling before it, with every build of the batch merged.
    // 1408 KB with the 0.4.6 release (2026-12-27): security and reliability fixes for a seat's view, the pages face measured 1_440_220 B, 477 over the 1406 KB ceiling before it.
    // 1416 KB with the 0.4.7 batch (2026-12-27): a port write across a quarter hour kept to its working set (#1137), a keystroke after a withheld change taken (#1142), and security and reliability fixes (#1136, #1139, #1140, #1141): the pages face measured 1_448_393 B, 6_602 over the 1408 KB ceiling before it.
    // 1421 KB with the 0.4.9 batch (2026-12-27): security and reliability fixes (#1150, #1152): the pages face measured 1_453_539 B, 3_556 over the 1416 KB ceiling before it.
    // 1431 KB with the 0.4.10 batch (2026-12-28): a long text edit kept as only what changed (#1160), a checkpoint that says which records it changed (#1153), add acts that link what they make (#1158), a refusal that says what your own grant asks for (#1156), the app's places as one list (#1157), an app's history said when it is nearly full (#1166), and security and reliability fixes (#1159, #1162): the pages face measured 1_464_330 B, 9_227 over the 1421 KB ceiling before it.
    // 1438 KB with the 0.4.11 batch (2026-12-28): the storage port planned, applied, indexed and undone in steps (#1167, #1164, #1170, #1174, #1176, #1177), its log trimmed below a horizon (#1163) and filled from a checkpoint (#1172), a window that answers only what its seat sees (#1168), a view that reads a kind a page at a time (#1173), every date read the same everywhere (#1169, #1175, #1178), an open menu that survives the page arriving (#1179), and security and reliability fixes (#1180, #1181): the pages face measured 1_469_935 B, 4_592 over the 1431 KB ceiling before it, before #1180 and #1181 joined the batch, which it holds with them too.
    // 1444 KB with the 0.4.14 batch (2026-12-29): a seat's held day read everywhere, a record's window, a frame view asking its host, a policy that says what it keeps, a list paged in its declared order, and security and reliability fixes: the pages face measured 1_476_144 B, 3_633 over 1438.
    // 1451 KB with the 0.4.15 batch (2026-12-30): Better UI's outline drawn only while hovered (#1217), a record page that leads with what it asks (#1218), a page on windows over the live socket (#1220, #1225), a port's history at any depth (#1221), a view's records named from what it reads (#1223), the storage port split (#1224), a stored date and time an earlier version took still loading (#1229), and security and reliability fixes (#1219): the pages face measured 1_483_948 B, 5_293 over 1444.
    for (const [face, one] of Object.entries(measured.beforeDrawn)) expect(holdBytes({ name: `a hosted page before its ${face} face draws`, minified: one.minified, budget: { minified: 1451 * 1024 - 1 } })).toEqual([]);
  });

  it("fetches the inspector's pane, and the seat's tools behind it, when an act is first wanted or the page is idle, not with the scene", () => {
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("primitives/src/workbench/inspector.tsx");
    const inputs = (measured as unknown as { metafile: { inputs: Record<string, { imports: { path: string; kind: string }[] }> } }).metafile.inputs;
    const affordances = Object.entries(inputs).find(([input]) => input.endsWith("react/src/affordances.ts"))![1];
    expect(affordances.imports.map((one) => one.path).filter((path) => path.endsWith("tools/src/index.ts"))).toEqual([]);
    const sceneDoor = (measured.whenAsked.doors as { module: string; packages: Record<string, number> }[]).find((door) => door.module === "embed/src/scene-face.tsx")!;
    expect(sceneDoor.packages["@graview/tools"] ?? 0).toBeLessThan(20 * 1024);
  });

  it("carries no studio, up front or when asked: the shell stubs it out", () => {
    expect(Object.keys(measured.upFront.packages)).not.toContain("@graview/studio");
    expect(Object.keys(measured.whenAsked.packages)).not.toContain("@graview/studio");
  });

  it("loads no classic zod: the framework builds a document's schemas in zod/mini", () => {
    const modules = Object.keys(measured.upFront.modules);
    expect(modules.filter((module) => module.startsWith("zod/v4/classic/"))).toEqual([]);
  });

  it("carries no checker: the page compiles with compileDocumentWithoutCheck, and graview check stays in Node", () => {
    expect(Object.keys(measured.upFront.modules).filter((module) => module.startsWith("core/src/cli/"))).toEqual([]);
  });

  it("carries none of the words that judge the shape of the app's views up front: compileDocument refuses a malformed views.items before a host keeps it, and the page reads the views it is handed", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("core/src/document/view-items-shape.ts");
  });

  it("names the package each input of the metafile belongs to", () => {
    expect(packageOf("packages/core/src/store.ts")).toBe("@graview/core");
    expect(packageOf("../../node_modules/.pnpm/zod@4.6.5/node_modules/zod/v4/core/schemas.js")).toBe("zod");
    expect(packageOf("zod-locales:/x/zod/v4/locales/index.js")).toBe("zod");
    expect(packageOf("../../node_modules/.pnpm/react-dom@19.2.0/node_modules/react-dom/cjs/react-dom-client.production.js")).toBe("react-dom");
    expect(packageOf("<stdin>")).toBe("(the page)");
  });

  it("holds its bases' numbers, never edited upward: 537.5 KB (186.4 gzipped) up front, 150 KB of it zod's, and 496.0 KB (172.0 gzipped) handed a compiled app (the headroom after 0.1.29)", () => {
    expect(HOSTED_PAGE_BASE).toEqual({ minified: 537.5 * 1024, gzipped: 186.4 * 1024, zod: 150 * 1024 });
    expect(HOSTED_PAGE_COMPILED_BASE).toEqual({ minified: 496.0 * 1024, gzipped: 172.0 * 1024 });
    // Both well under what 0.1.28 was held to (579.7 and 535.2 KB), and under what FR-179 left (554.0 and 513.5 KB): the room given back stays given back.
    expect(HOSTED_PAGE_BASE.minified).toBeLessThanOrEqual(579.7 * 1024 - 40 * 1024);
    expect(HOSTED_PAGE_COMPILED_BASE.minified).toBeLessThanOrEqual(535.2 * 1024 - 35 * 1024);
    expect(HOSTED_PAGE_BASE.gzipped).toBeLessThan(188.0 * 1024);
    expect(HOSTED_PAGE_COMPILED_BASE.gzipped).toBeLessThan(173.5 * 1024);
  });

  /*
   * TIED DOORS (the headroom after 0.1.29, again). A bundler splits what a
   * page loads first by which of its doors reach each file, and the page
   * loaded 23 chunks before it drew, each compressed alone with its own
   * names in and out. Each door imports the barrel the page drew first, so
   * the files every door reaches are one set (`primitives/src/frame.ts`).
   */
  it("loads at most 13 chunks before it draws, handed a compiled app or not: every door is tied to what the page drew first", () => {
    for (const page of [measured, handed] as unknown as { upFront: { chunks: number } }[]) expect(page.upFront.chunks).toBeLessThanOrEqual(13);
  });

  it("fetches what draws a notice with the first, and carries none of what only a fetched face says or moves: @graview/core/words, @graview/layout/view-moves", () => {
    for (const page of [measured, handed]) {
      for (const module of ["primitives/src/notice-stacks.tsx", "primitives/src/notice-place.ts", "core/src/schema/value-words.ts", "layout/src/view-moves.ts"]) {
        expect(Object.keys(page.upFront.modules), module).not.toContain(module);
      }
      expect(page.whenAsked.doors.map((door) => door.module)).toContain("primitives/src/notice-stacks.tsx");
    }
  });

  /*
   * ZOD'S JSON-SCHEMA WRITER IS ON NO PAGE (the headroom after 0.1.29). Every
   * zod barrel the page imports to build an app's fields reaches it, so the
   * moment anything on the page — the seat, fetched when first asked —
   * called `z.toJSONSchema`, its 20 KB rode in the first chunk. A tool's
   * schema is graview's own (`core/src/schema/to-json-schema.ts`), written
   * when the seat first lists its tools.
   */
  it("carries none of zod's JSON-Schema writer, up front or when asked: a tool's schema is written by graview's own walker, fetched with the seat", () => {
    const writer = ["zod/v4/core/json-schema-processors.js", "zod/v4/core/to-json-schema.js", "zod/v4/core/json-schema-generator.js"];
    for (const page of [measured, handed]) {
      expect(Object.keys(page.upFront.modules).filter((module) => writer.includes(module))).toEqual([]);
      expect(Object.keys(page.upFront.modules)).not.toContain("core/src/schema/to-json-schema.ts");
      const outputs = (page as unknown as { metafile: { outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }> } }).metafile.outputs;
      const anywhere = Object.values(outputs).flatMap((output) => Object.entries(output.inputs).filter(([, input]) => input.bytesInOutput > 0).map(([input]) => input.replace(/^.*node_modules\//, "")));
      expect(anywhere.filter((module) => writer.includes(module))).toEqual([]);
      expect(anywhere.some((module) => module.endsWith("core/src/schema/to-json-schema.ts"))).toBe(true);
    }
  });

  it("is held to its base plus the raises filed for it, each of which names a changeset that says what it adds", () => {
    const sum = (name: string, size: "minified" | "gzipped") => (HOSTED_RAISES as { budget: string; minified: number; gzipped: number }[]).filter((raise) => raise.budget === name).reduce((total, raise) => total + raise[size], 0);
    expect(HOSTED_PAGE_BUDGET.minified).toBe(HOSTED_PAGE_BASE.minified + sum("a hosted page", "minified"));
    expect(HOSTED_PAGE_BUDGET.gzipped).toBe(HOSTED_PAGE_BASE.gzipped + sum("a hosted page", "gzipped"));
    expect(HOSTED_PAGE_COMPILED_BUDGET.minified).toBe(HOSTED_PAGE_COMPILED_BASE.minified + sum("a hosted page handed a compiled app", "minified"));
    for (const raise of HOSTED_RAISES as { changeset: string }[]) expect(raise.changeset).toMatch(/^[\w.-]+\.md$/);
  });

  /*
   * WHAT ONLY A FETCHED FACE USES IS NOT REACHABLE FROM WHAT THE PAGE
   * IMPORTS UP FRONT. esbuild places a whole module in every chunk that can
   * reach it, so a name exported from a barrel the page imports (`@graview/core`,
   * `@graview/core/document`) rides in the first chunk as soon as anything
   * lazy uses it. These left for subpaths of their own; none may come back.
   */
  it("carries no block resolver, city, figure or checker up front: they are @graview/core/blocks, /scene, /figures and /check, reached only by what is fetched", () => {
    const modules = Object.keys(measured.upFront.modules);
    for (const module of ["core/src/document/blocks.ts", "core/src/document/computed-values.ts", "core/src/city.ts", "core/src/scene-districts.ts", "core/src/document/thumbnail.ts", "core/src/schema/figures.ts"]) {
      expect(modules).not.toContain(module);
    }
    expect(modules.filter((module) => module.startsWith("core/src/cli/"))).toEqual([]);
  });

  it("carries nothing up front that only a drawn view uses: those are @graview/react/drawing, /tools/edit and /core/arrange, reached only by what is fetched", () => {
    const modules = Object.keys(measured.upFront.modules);
    for (const module of [
      "react/src/drawn.ts",
      "react/src/kit.ts",
      "react/src/view-boundary.tsx",
      "react/src/emphasis.ts",
      "react/src/editable-fields.ts",
      "react/src/placement.ts",
      "react/src/attention.ts",
      "react/src/picking.ts",
      "tools/src/edit.ts",
      "tools/src/pins.ts",
      "layout/src/label-fit.ts",
      "core/src/arranging.ts",
    ]) {
      expect(modules).not.toContain(module);
    }
    expect(Object.keys(measured.upFront.packages)).not.toContain("@graview/render");
  });

  it("carries no drafting engine up front: @graview/tools/draft is a door, fetched when the seat is first asked to draw a view", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("tools/src/draft.ts");
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("tools/src/draft.ts");
  });

  it("fetches where an ask goes and the frame a drawn view stands in when asked, never up front: @graview/tools/go and the draft frame are doors", () => {
    for (const module of ["tools/src/go.ts", "primitives/src/draft-frame.tsx", "tools/src/draft.ts"]) {
      expect(Object.keys(measured.upFront.modules), module).not.toContain(module);
      expect(measured.whenAsked.doors.map((door) => door.module), module).toContain(module);
    }
  });

  /*
   * TALK LOADS WHEN IT OPENS (Graview HQ feature:f-talk-to-the-app). The
   * pages face draws the door — "Talk" on the bar, the badges on rows —
   * and nothing else of it: the panel, the room it takes from the window and
   * the light it casts on the Map are one chunk, fetched with the first
   * press, never with the face.
   */
  it("fetches Talk's panel and the light it casts on the Map when Talk is first opened, never with the pages face", () => {
    const { outputs } = (measured as unknown as { metafile: { outputs: Record<string, { entryPoint?: string; inputs: Record<string, unknown>; imports: { path: string; kind: string }[] }> } }).metafile;
    const closure = (from: string) => {
      const found = new Set([from]);
      for (const file of found) for (const one of outputs[file]!.imports) if (one.kind === "import-statement" && outputs[one.path]) found.add(one.path);
      return found;
    };
    const holding = (module: string) => Object.keys(outputs).filter((file) => Object.keys(outputs[file]!.inputs).some((input) => input.endsWith(module)));
    const face = new Set(Object.keys(outputs).filter((file) => outputs[file]!.entryPoint?.endsWith("embed/src/pages-content.tsx") || outputs[file]!.entryPoint === "<stdin>").flatMap((file) => [...closure(file)]));
    expect(face.size).toBeGreaterThan(1);
    for (const module of ["pages/src/talk-panel.tsx", "pages/src/talk-light.tsx"]) {
      expect(holding(module).length, module).toBeGreaterThan(0);
      expect(holding(module).filter((file) => face.has(file)), module).toEqual([]);
    }
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("pages/src/talk-panel.tsx");
    // The door is drawn with the face.
    expect(holding("pages/src/talk-door.tsx").some((file) => face.has(file))).toBe(true);
  });

  it("fetches the seat's model — its framing, a host's turn with the read tools and the reading of its answer — with the first ask a model answers, never up front (FR-160)", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("tools/src/seat-model.ts");
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("tools/src/seat-model.ts");
    expect(Object.keys(handed.upFront.modules)).not.toContain("tools/src/seat-model.ts");
  });

  it("never carries the keeping of a lens: @graview/tools/keep (the edit vocabulary and the checker) is the host's, up front or when asked", () => {
    const inputs = Object.keys((measured as unknown as { metafile: { inputs: Record<string, unknown> } }).metafile.inputs);
    expect(inputs.filter((input) => input.endsWith("tools/src/keep.ts"))).toEqual([]);
    expect(Object.keys(measured.upFront.modules)).not.toContain("tools/src/keep.ts");
  });

  it("fetches the describer when a place is first asked about, not with the assistant's seat", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("core/src/document/describe-place.ts");
    expect(measured.whenAsked.doors.map((door) => door.module)).toContain("core/src/describe.ts");
  });

  it("carries none of the scene's own rules up front: the scene face draws them, and fetches them as it is drawn (FR-104)", () => {
    expect(Object.keys(measured.upFront.modules)).not.toContain("primitives/src/scene-css.ts");
    expect(measured.beforeDrawn.scene.packages["@graview/primitives"]).toBeGreaterThan(measured.upFront.packages["@graview/primitives"]!);
  });

  it("carries the frame's measures without the primitives' index, and its descent without the scene's way back (FR-104)", () => {
    const modules = Object.keys(measured.upFront.modules);
    expect(modules).toContain("primitives/src/primitives/measure.ts");
    expect(modules).not.toContain("primitives/src/primitives/index.tsx");
    expect(modules).not.toContain("primitives/src/workbench/back-out.tsx");
  });

  it("says its weight by package as the release notes carry it: a table that sums to the page, and the headroom (FR-104)", () => {
    const notes = hostedPageMarkdown(measured) as string;
    const rows = [...notes.matchAll(/^\| (?!Package|---|\*\*Total)([^|]+) \| ([\d.]+) \|$/gm)];
    expect(rows.map((row) => row[1])).toEqual(Object.keys(measured.upFront.packages));
    expect(notes).toContain(`**Total** | **${(measured.upFront.minified / 1024).toFixed(1)}**`);
    expect(notes).toContain(`**${((HOSTED_PAGE_BUDGET.minified - measured.upFront.minified) / 1024).toFixed(1)} KB of headroom**`);
  });
});

/**
 * HANDED A COMPILED APP, THE PAGE CARRIES NO COMPILER (FR-123). Graview
 * Cloud compiles a document on its server at every change; its shell then
 * compiled it again in the page. Handed `serializeCompiled(compileDocument(doc))`
 * beside the document, the shell builds the app with `appFromOrCompile` from
 * `@graview/core/compiled`, and fetches the compiler only for a compiled app
 * it cannot read (one cached from another build).
 */
describe("a hosted page handed a compiled app", () => {
  it(`carries at most its budget up front: ${(HOSTED_PAGE_COMPILED_BUDGET.minified / 1024).toFixed(1)} KB minified and ${(HOSTED_PAGE_COMPILED_BUDGET.gzipped / 1024).toFixed(1)} KB gzipped`, () => {
    expect(holdBytes({ name: "a hosted page handed a compiled app", minified: handed.upFront.minified, gzipped: handed.upFront.gzipped, budget: HOSTED_PAGE_COMPILED_BUDGET })).toEqual([]);
  });

  it("carries no compiler up front: no reader, validator, expression or template parser, view checker or document schema", () => {
    const modules = Object.keys(handed.upFront.modules);
    expect(COMPILER_MODULES.filter((module: string) => modules.includes(module))).toEqual([]);
    // What it does carry, to run the app: the builder, the evaluator and the renderer.
    for (const module of ["core/src/document/compiled.ts", "core/src/document/expr/evaluate.ts", "core/src/document/template.ts"]) expect(modules).toContain(module);
  });

  it("fetches the compiler only when it must compile after all", () => {
    expect(handed.whenAsked.doors.map((door) => door.module)).toContain("core/src/document/compile.ts");
  });

  it("is at least 40 KB lighter up front than the page that compiles the document itself", () => {
    expect(measured.upFront.minified - handed.upFront.minified, `${((measured.upFront.minified - handed.upFront.minified) / 1024).toFixed(1)} KB`).toBeGreaterThanOrEqual(40 * 1024);
  });
});

/**
 * NOTIFY ME KEPT ON THE HOST'S STORE (FR-182): the compiled shell handing
 * `mount` a `remoteSubscriptions` store. The route's client half is a module
 * of its own, so the page carries none of the rule language its server half
 * judges a subscription with.
 */
describe("a hosted page that keeps Notify me on its host's store", () => {
  let subscribed: Measured;
  beforeAll(async () => {
    subscribed = (await measureHostedPage(repo, keepingSubscriptions(HOSTED_PAGE_COMPILED_ENTRY))) as Measured;
  }, 120_000);

  it("carries no rule parser up front: no expression or template parser, and none of @graview/core/subscriptions", () => {
    const modules = Object.keys(subscribed.upFront.modules);
    expect([...COMPILER_MODULES, "core/src/subscriptions.ts"].filter((module: string) => modules.includes(module))).toEqual([]);
    expect(modules).toContain("ship/src/remote-subscriptions.ts");
  });

  it("weighs at most 1 KB more up front than the same page keeping them in its memory", () => {
    const more = subscribed.upFront.minified - handed.upFront.minified;
    expect(more, `${more} bytes`).toBeLessThanOrEqual(1024);
  });
});

/**
 * WHAT A FACE DRAWS IS FETCHED WITH THE FACE (FR-179). The studio's door,
 * the quick ask's card, the lenses, a frame guest's host and the matcher are
 * each a door of their own, fetched when the face that draws them is first
 * drawn or asked — never before — and what only they use stays off the
 * barrels a page imports up front.
 */
describe("a hosted page's faces", () => {
  it("fetch the quick ask's card, the declared lenses and a frame guest's host when they are first drawn or asked, and the matcher with the scene that searches, never up front", () => {
    const doors = measured.whenAsked.doors.map((door) => door.module);
    for (const module of ["primitives/src/quick-ask.tsx", "primitives/src/declared-lenses.tsx", "guest/src/host/frame.ts"]) {
      expect(Object.keys(measured.upFront.modules), module).not.toContain(module);
      expect(Object.keys(handed.upFront.modules), module).not.toContain(module);
      expect(doors, module).toContain(module);
    }
    const sceneDoor = (measured.whenAsked.doors as { module: string; packages: Record<string, number> }[]).find((door) => door.module === "embed/src/scene-face.tsx")!;
    expect(sceneDoor.packages["@graview/core"]).toBeGreaterThan(0);
    for (const module of ["core/src/search.ts", "guest/src/host/session.ts", "guest/src/host/theme.ts", "core/src/answer-seen.ts", "core/src/app-places.ts", "core/src/schema/reading.ts", "core/src/mutations/arg-shape.ts", "core/src/mutations/words.ts", "core/src/beginning.ts", "core/src/arrangement.ts", "layout/src/sizes.ts"]) {
      expect(Object.keys(measured.upFront.modules), module).not.toContain(module);
      expect(Object.keys(handed.upFront.modules), module).not.toContain(module);
    }
  });

  it("carry no studio's door up front, even where the studio is not stubbed: the embed fetches @graview/studio as its place is first drawn", () => {
    const inputs = (measured as unknown as { metafile: { inputs: Record<string, { imports: { path: string; kind: string }[] }> } }).metafile.inputs;
    // The frame lends its studio from the entry: `@graview/embed`'s `every-face.tsx` (Graview HQ feature:f-embed-smaller-offline-entry).
    const embed = Object.entries(inputs).find(([input]) => input.endsWith("embed/src/every-face.tsx"))![1];
    const studio = embed.imports.filter((one) => one.path.includes("studio"));
    expect(studio.length).toBeGreaterThan(0);
    expect(studio.every((one) => one.kind === "dynamic-import")).toBe(true);
  });
});

/**
 * A RAISE OF A HOSTED PAGE'S BUDGET SAYS ITSELF (FR-179): a file in
 * scripts/budget-raises/ naming the hosted page, the bytes it adds and the
 * changeset that ships it, which says the kilobytes up front it adds.
 */
describe("a raise of a hosted page's budget", () => {
  const note = "Raised when a feature came to need this much more of the page before it draws, measured at so many bytes.";
  const base = { minified: 100_000, gzipped: 40_000 };
  const said = (texts: Record<string, string>) => ({ changesets: (name: string) => texts[name] });

  it("adds what it says to the budget it names, and to no other", () => {
    const raises = hostedRaises([{ file: "a.json", budget: "a hosted page", minified: 1_229, gzipped: 400, changeset: "a.md", note }], said({ "a.md": "Spends 1.2 KB more up front." }));
    expect(withHostedRaises(base, "a hosted page", raises)).toEqual({ ...base, minified: 101_229, gzipped: 40_400, raises: ["a.json"] });
    expect(withHostedRaises(base, "a hosted page handed a compiled app", raises)).toEqual({ ...base, raises: [] });
  });

  it("is refused when it names no changeset, says nothing, or its changeset does not say the kilobytes it adds up front", () => {
    expect(() => hostedRaises([{ file: "b.json", budget: "a hosted page", minified: 1_229, gzipped: 400, note }])).toThrow(/b\.json names no changeset/);
    expect(() => hostedRaises([{ file: "c.json", budget: "a hosted page", minified: 1_229, gzipped: 400, changeset: "c.md" }])).toThrow(/c\.json carries no note/);
    expect(() => hostedRaises([{ file: "d.json", budget: "a hosted page", minified: 0, gzipped: 400, changeset: "d.md", note }])).toThrow(/d\.json must say how many bytes minified/);
    expect(() => hostedRaises([{ file: "e.json", budget: "a hosted page", minified: 1_229, gzipped: 400, changeset: "e.md", note }], said({ "e.md": "A small change." }))).toThrow(/e\.json adds 1\.2 KB to a hosted page up front, and \.changeset\/e\.md does not say so/);
  });

  it("is judged against its changeset while that changeset is pending, and stands once a release has spent it", () => {
    expect(() => hostedRaises([{ file: "f.json", budget: "a hosted page", minified: 1_229, gzipped: 400, changeset: "spent.md", note }], said({}))).not.toThrow();
  });

  it("leaves the embed's budgets alone: a hosted page's raise is not one of theirs", async () => {
    // @ts-expect-error — a plain .mjs module, without types.
    const { BASES, withRaises } = await import("../scripts/lib/bundle-budget.mjs");
    expect(() => withRaises(BASES, [{ file: "g.json", budget: "a hosted page", minified: 1_229, gzipped: 400, changeset: "g.md", note }])).not.toThrow();
  });
});
