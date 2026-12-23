import { LOCAL_LAYERS } from "@graview/core";

/**
 * THE ROOM A LIST'S COLUMNS NEED, in rem: a name at least 12rem wide and
 * each fact's own room. Past three columns the name was squeezed to nothing
 * and its letters stacked one a line, so a list of more facts waits for a
 * wider room before it stands on its grid, and flows until then.
 */
export const COLUMN_WIDTHS = [36, 42, 48, 56] as const;
export const columnsNeed = (count: number): (typeof COLUMN_WIDTHS)[number] => (count <= 3 ? 36 : count === 4 ? 42 : count === 5 ? 48 : 56);

/** The stylesheet the blocks are drawn with: classes over the theme's tokens, and nothing a spec can reach. */
export const SPEC_VIEW_CSS = `
.graview-spec{display:flex;flex-direction:column;gap:6px;min-width:0;color:var(--graview-ink)}
${/* A ROW IS A LINE OF A LIST, NOT A CAPSULE (FR-113, FR-117). It was a
   pill holding a title, a badge and a progress block on one line, every one
   of them cut with an ellipsis: at a phone's width "Lv 3" drew as "L…" and
   "3 of 5" as "3 of". Now the small blocks keep their own width, the title
   takes what is left and wraps, and a row too narrow for all of it wraps
   onto a second line before anything is cut. */ ""}
.graview-spec-row{flex-direction:row;flex-wrap:wrap;align-items:center;gap:4px 10px;box-sizing:border-box;max-width:100%;padding:5px 10px;border:1px solid var(--graview-edge);border-radius:var(--graview-radius-sm,8px);background:var(--graview-panel);font-size:.875rem}
.graview-spec-row[data-selected]{border-color:var(--graview-accent)}
.graview-spec-row>*{flex:0 0 auto;min-width:0;max-width:100%}
:is(.graview-spec-row,.graview-spec-cell)>.graview-spec-title,:is(.graview-spec-row,.graview-spec-cell)>.graview-spec-text{flex:1 1 9rem;overflow-wrap:anywhere}
:is(.graview-spec-row,.graview-spec-cell)>.graview-spec-title{font-size:.9375rem}
:is(.graview-spec-row,.graview-spec-cell)>.graview-spec-progress{grid-template-columns:auto minmax(3rem,5rem) auto;align-items:center;column-gap:6px}
.graview-spec-list[data-as="row"] .graview-spec-row{border-width:0 0 1px;border-radius:0;background:transparent;min-height:2.75rem;padding:var(--graview-space-2,8px) 0}
[data-graview-rows] .graview-spec-row{border-width:0;border-radius:0;background:transparent;padding:2px 0}
[data-graview-rows] :is(.graview-spec-row,.graview-spec-cell)>.graview-spec-title{font-size:var(--graview-text-body);font-weight:500}
${/* A RECORD'S NAME IN A LIST IS READ, NOT DISPLAYED (one type scale). A
   row said its name in the display face at 600, tight — heavy for a list
   of seventy and louder than the page's own title. A row's name and a
   card's are the text face, medium on a row and semibold on a card, at
   normal tracking; the display face is the page's title and its sections'. */ ""}
.graview-spec-row :is(.graview-spec-headline,.graview-spec-title),.graview-spec-card .graview-spec-headline{font-family:var(--graview-font-body);letter-spacing:normal;line-height:1.3}
.graview-spec-row .graview-spec-headline[data-level]{font-size:.9375rem;font-weight:500}
:is(.graview-spec-row,.graview-spec-cell)>.graview-spec-title{font-weight:500}
.graview-spec-card .graview-spec-headline[data-level]{font-size:1rem;font-weight:600}
[data-graview-page-main] .graview-spec-row :is(.graview-spec-headline[data-level],.graview-spec-title){font-size:var(--graview-text-body)}
${/* A LINE OF FACTS WITH A CHOICE IN IT (\`runs\`): the choices as small
   chips, the rest quiet words after them, in the order written — so
   "high" no longer reads like the date beside it. A chip is a tint of the
   ink, never a color the declaration did not give, and its words are the
   ink itself, so it holds its contrast in either scheme. Two runs of words
   keep the dot between them. */ ""}
.graview-spec-meta{display:flex;flex-wrap:wrap;align-items:center;gap:var(--graview-space-1,4px) var(--graview-space-2,8px);color:var(--graview-ink-muted);font-size:.8125rem;line-height:1.4}
.graview-spec-row .graview-spec-text.graview-spec-meta,.graview-spec-card .graview-spec-text.graview-spec-meta{display:flex;flex:1 1 auto;-webkit-line-clamp:none;line-clamp:none;max-height:none;overflow:visible}
[data-graview-page-main] .graview-spec-meta{font-size:var(--graview-text-small)}
.graview-spec-chip{display:inline-flex;align-items:center;box-sizing:border-box;min-height:1.375rem;padding:0 var(--graview-space-2,8px);border-radius:var(--graview-radius-sm,6px);background:color-mix(in srgb,var(--graview-ink) 7%,transparent);color:var(--graview-ink);font-weight:500;white-space:nowrap}
${/* A KIND'S PAGE HEADING THE RECORD THE SCENE DRAWS UNDER IT is ruled off
   from it. On the pages face the record's facts below draw their own rule,
   so the page there draws none: two rules with nothing between them read
   as a view that failed to draw (Roadmap f-record-page-empty-band-under-page-spec). */ ""}
.graview-spec-page[data-graview-heads-record]{padding-bottom:14px;margin-bottom:14px;border-bottom:1px solid var(--graview-edge)}
.graview-spec-title{font-family:var(--graview-font-display,inherit);font-weight:600;font-size:1rem;line-height:1.3;overflow-wrap:anywhere}
.graview-spec-text{margin:0;font-size:.875rem;line-height:1.45;overflow-wrap:anywhere}
.graview-spec-text[data-graview-tone]{color:var(--graview-spec-tone)}
${/* A STATE BADGE, the one pill a record wears (FR-117), and never cut
   (FR-118): it is as wide as its words, and only words longer than the
   whole line they stand in wrap. */ ""}
.graview-spec-badge{align-self:flex-start;display:inline-block;max-width:100%;box-sizing:border-box;padding:1px 8px;border:1px solid currentColor;border-radius:999px;background:var(--graview-panel);color:var(--graview-spec-tone,var(--graview-ink-muted));font-size:.8125rem;font-weight:600;line-height:1.5;overflow-wrap:anywhere}
.graview-spec-row .graview-spec-badge,.graview-spec-group[data-direction="row"] .graview-spec-badge{align-self:center}
.graview-spec [data-graview-tone="good"]{--graview-spec-tone:var(--graview-good)}
.graview-spec [data-graview-tone="bad"]{--graview-spec-tone:var(--graview-bad)}
.graview-spec [data-graview-tone="warn"]{--graview-spec-tone:var(--graview-warn)}
.graview-spec-mark{margin-inline-end:.35em}
.graview-spec-said{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.graview-spec-glance{color:var(--graview-ink-muted)}
.graview-spec [data-graview-tone="accent"]{--graview-spec-tone:var(--graview-accent)}
.graview-spec [data-graview-tone="neutral"]{--graview-spec-tone:var(--graview-ink-muted)}
.graview-spec-field{display:flex;flex-wrap:wrap;gap:2px 8px;align-items:baseline;min-width:0;font-size:.875rem;line-height:1.4}
.graview-spec-label{color:var(--graview-ink-muted)}
.graview-spec-value{min-width:0;color:var(--graview-ink);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.graview-spec-link { position: relative; z-index: ${LOCAL_LAYERS.raised}; color: var(--graview-accent); text-decoration: underline; display: inline-flex; align-items: center; min-height: 24px; }
.graview-spec-progress{display:grid;gap:4px;font-size:.8125rem}
.graview-spec-progress>.graview-spec-label,.graview-spec-progress>.graview-spec-value{white-space:nowrap}
.graview-spec-track{display:block;height:6px;border-radius:999px;background:var(--graview-edge);overflow:hidden}
.graview-spec-fill{display:block;height:100%;background:var(--graview-accent)}
.graview-spec-group{display:flex;flex-direction:column;gap:6px;min-width:0}
${/* A ROW GROUP LAYS ANY BLOCK SIDE BY SIDE. Four figures sat in a row,
   but four lines of text, or two columns of meters, each took the whole
   width and stacked: a paragraph's natural width is the line it is in.
   Each block in a row takes a share of it — a figure a narrower one, a
   badge and a picture only their own — and wraps onto the next line on a
   phone, before anything is squeezed past reading. */ ""}
.graview-spec-group[data-direction="row"]{flex-direction:row;flex-wrap:wrap;align-items:flex-start;gap:10px 16px}
.graview-spec-group[data-direction="row"]>*{flex:1 1 12rem;min-width:0}
.graview-spec-group[data-direction="row"]>.graview-spec-number{flex-basis:7rem}
.graview-spec-group[data-direction="row"]>:is(.graview-spec-badge,.graview-spec-badges,.graview-spec-figure,.graview-spec-link){flex:0 1 auto}
.graview-spec-group[data-direction="row"]>:is(.graview-spec-headline,.graview-spec-divider){flex-basis:100%}
.graview-spec-row .graview-spec-group{flex:1 1 9rem}
${/* BADGES THAT FOLLOW ONE ANOTHER FLOW AS CHIPS DO, wrapping when the line is full. */ ""}
.graview-spec-badges{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;min-width:0}
.graview-spec-badges:empty{display:none}
.graview-spec-badges>.graview-spec-badge{align-self:center}
.graview-spec-divider{width:100%;margin:2px 0;border:0;border-top:1px solid var(--graview-edge)}
.graview-spec-figure{display:inline-flex;width:22px;height:22px}
.graview-spec-row[data-graview-tall]{flex-direction:column;flex-wrap:nowrap;align-items:stretch;border-radius:10px;padding:8px 12px}
.graview-spec-row[data-graview-tall] .graview-spec-badge{align-self:flex-start}
${/* A tall row in a list is still a line of the list: its name on the list's own edge, no inset or corner of a card. */ ""}
.graview-spec-list[data-as="row"] .graview-spec-row[data-graview-tall]{padding:var(--graview-space-2,8px) 0;border-radius:0}
[data-graview-rows] .graview-spec-row[data-graview-tall]{padding:2px 0;border-radius:0}
.graview-spec-home,.graview-spec-place{gap:var(--graview-space-4,16px)}
${/* A PLACE ON ITS PAGE IS THE PAGE'S COLUMN, on the page's scale: its words
   at the reading size, its sections' headings at the heading step and
   never above the page's own title. */ ""}
[data-graview-page-main] .graview-spec-place>.graview-spec-text{font-size:var(--graview-text-body);line-height:1.5;max-width:65ch}
[data-graview-page-main] .graview-spec-place>:is(.graview-spec-title,.graview-spec-headline){font-family:var(--graview-font-display,inherit);font-size:var(--graview-text-heading);line-height:1.3;margin-top:var(--graview-space-4,16px)}
${/* A HOME WRITTEN AS BLOCKS READS AS A PAGE, not a stack of equal parts
   (feature:f-start-apps-look-designed): its line under the headline at the
   reading size and held to it, what follows a step further off, and each
   section's title at the heading step with room above it, so the space
   says which list a title is over rather than a rule or a box. */ ""}
${/* A home's column keeps to a measure on a desk: across its whole width a row's fact stood a thousand pixels from the name it belongs to. */ ""}
[data-graview-page-main] .graview-spec-home{max-width:56rem}
[data-graview-page-main] .graview-spec-home>.graview-spec-text{font-size:var(--graview-text-body);line-height:1.5;max-width:65ch}
[data-graview-page-main] .graview-spec-home>.graview-spec-headline[data-level="1"]+:is(.graview-spec-text,[data-testid="app-subtitle"]){margin-top:calc(-1 * var(--graview-space-2,8px))}
[data-graview-page-main] .graview-spec-home>.graview-spec-headline[data-level="1"]+.graview-spec-text:not([data-graview-tone]){color:var(--graview-ink-muted)}
[data-graview-page-main] .graview-spec-home>.graview-spec-headline[data-level="1"]+:is(.graview-spec-text,[data-testid="app-subtitle"])+*,[data-graview-page-main] .graview-spec-home>.graview-spec-headline[data-level="1"]+:not(.graview-spec-text,[data-testid="app-subtitle"]){margin-top:var(--graview-space-3,12px)}
[data-graview-page-main] .graview-spec-home>.graview-spec-title{font-family:var(--graview-font-display,inherit);font-size:var(--graview-text-heading);font-weight:var(--graview-weight-display,600);line-height:1.3}
[data-graview-page-main] .graview-spec-home>.graview-spec-title:not(:first-child){margin-top:var(--graview-space-4,16px)}
.graview-spec-headline{margin:0;font-family:var(--graview-font-display,inherit);font-weight:600;letter-spacing:-0.01em;line-height:1.15;overflow-wrap:anywhere;font-size:1.125rem}
.graview-spec-headline[data-level="1"]{font-size:clamp(1.75rem,5vw,2.75rem);line-height:1.05;text-wrap:balance}
.graview-spec-headline[data-level="2"]{font-size:clamp(1.25rem,3vw,1.625rem);margin-top:8px}
.graview-spec-headline[data-long][data-level]{font-size:1.125rem;line-height:1.3;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}
.graview-spec-number{display:grid;gap:2px;justify-items:start}
.graview-spec-number-value{font-family:var(--graview-font-display,inherit);font-weight:600;font-size:1.75rem;line-height:1.05;letter-spacing:-0.015em;font-variant-numeric:tabular-nums}
.graview-spec-card .graview-spec-number-value,.graview-spec-row .graview-spec-number-value{font-size:1.25rem}
.graview-spec-number .graview-spec-label{font-size:.8125rem}
${/* A FIGURE SAID LARGE ("emphasis": "large"): a stat tile's number at the
   size of the home's own heading, in its display face. */ ""}
.graview-spec-number[data-emphasis="large"] .graview-spec-number-value{font-size:clamp(2.25rem,6vw,3.25rem);line-height:1}
.graview-spec-card .graview-spec-number[data-emphasis="large"] .graview-spec-number-value,.graview-spec-row .graview-spec-number[data-emphasis="large"] .graview-spec-number-value{font-size:1.75rem}
.graview-spec-listing { display: grid; gap: var(--graview-space-5,24px); min-width: 0; position: relative; z-index: ${LOCAL_LAYERS.raised}; }
${/* ROWS SHARE THEIR LIST'S COLUMNS (feature:f-designed-apps-next-pass).
   Each of a row's blocks is a cell, and on a list wider than 36rem the
   cells stand on one grid the whole list shares, under every group's
   heading — the list page's subgrid, for a home written as blocks — so a
   fact starts at one x down the list, and a last date or number stands on
   the right edge in figures of one width. The facts are the quiet ink
   after the name. Narrower, a row is its name, then its facts on the line
   under it, the last figure still on the right; an empty cell says
   nothing. The room is what the width is read from, raised as the listing
   is, since what it holds is above a card's own link. Only the row's own
   cells stand on a baseline: one asked of every grid between the list and
   the row put the row's words 33 million pixels up in Chromium. The room
   between columns is a filled cell's own, never a gap, so a column no row
   fills (nobody assigned, no badge) takes no room at all. A mono fact is
   a literal value, said in the ink; words and figures after the name are
   the quiet ink. */ ""}
.graview-spec-listing-room{container-type:inline-size;min-width:0;position:relative;z-index:${LOCAL_LAYERS.raised}}
${/* Rows that say a name and one fact keep to a short measure — whichever blocks the row declares, it is the cells a row fills that count: across a desk's whole width the fact stood a thousand pixels from its name. */ ""}
.graview-spec-listing-room:not(:has(.graview-spec-row>.graview-spec-cell:nth-child(n+3):not(:empty))){max-width:40rem}
.graview-spec-row[data-graview-subgrid]{flex-wrap:wrap;align-items:baseline;column-gap:var(--graview-space-4,16px)}
${/* FLOWING, a row is its name with its last figure (a date, a count)
   beside it, then its other facts on the line under, each as wide as it
   says and wrapping where it must: a path whole on a line of its own
   rather than cut where it differs from the next row's, a version pair
   together. A cell before the name (a record's number) stays before it.
   The row's ::after is the line break, ordered after the name's line. */ ""}
.graview-spec-row[data-graview-subgrid]::after{content:"";flex:0 0 100%;order:-1;height:0}
.graview-spec-cell{flex:0 1 auto;min-width:0}
.graview-spec-cell:is([data-graview-cell="figure"],[data-graview-cell="mark"]){flex:0 0 auto}
.graview-spec-cell:empty{display:none}
.graview-spec-cell[data-graview-cell="name"]{flex:1 1 0;min-width:min(12rem,60%)}
.graview-spec-cell:is([data-graview-cell="name"],:has(~[data-graview-cell="name"])),.graview-spec-cell[data-graview-cell-end]:last-child{order:-1}
.graview-spec-cell[data-graview-cell-end]:last-child{margin-inline-start:auto;text-align:end}
.graview-spec-cell[data-graview-cell-end]:has(~[data-graview-cell="name"]){min-width:2ch;text-align:end}
.graview-spec-row[data-graview-subgrid]:has(>.graview-spec-cell[data-graview-cell-end]:first-child)>.graview-spec-cell:not(:first-child,[data-graview-cell="name"],[data-graview-cell-end]:last-child){margin-inline-start:calc(2ch + var(--graview-space-4,16px))}
.graview-spec-cell>.graview-spec-title{font-weight:500}
.graview-spec-cell:not([data-graview-cell="name"]){font-variant-numeric:tabular-nums}
.graview-spec-cell:is([data-graview-cell="words"],[data-graview-cell="figure"]) :is(.graview-spec-text:not([data-graview-tone]),.graview-spec-value){color:var(--graview-ink-muted)}
.graview-spec-cell .graview-spec-field{flex-wrap:nowrap}
.graview-spec-cell[data-graview-cell-end] .graview-spec-field{justify-content:flex-end}
${/* ON THE LIST'S GRID once the room holds every column: a list of more
   columns waits for a wider room (\`data-graview-columns\` is the width
   it needs, in rem, from \`columnsNeed\`), and a browser without subgrid
   keeps the flowing rows. */ ""}
@supports (grid-template-columns:subgrid){
${COLUMN_WIDTHS.map((width) => {
  const at = `.graview-spec-listing[data-graview-columns="${width}"]`;
  return `@container (min-width:${width}rem){
${at}{grid-template-columns:var(--graview-row-columns);column-gap:0}
${at}>*,${at} .graview-spec-list-heading{grid-column:1/-1}
${at} [data-graview-subgrid]{grid-column:1/-1;display:grid;grid-template-columns:subgrid;column-gap:0;align-items:start}
${at} .graview-spec-row[data-graview-subgrid]::after{display:none}
${at} .graview-spec-cell{order:0}
${at} .graview-spec-row[data-graview-subgrid]:has(>.graview-spec-cell[data-graview-cell-end]:first-child)>.graview-spec-cell{margin-inline-start:0}
${at} .graview-spec-row[data-graview-subgrid]>*+*:not(:empty){padding-inline-start:var(--graview-space-5,24px)}
${at} .graview-spec-row[data-graview-subgrid]{align-items:baseline;align-content:center}
${at} .graview-spec-cell:empty{display:block}
${at} .graview-spec-cell[data-graview-cell="name"]{min-width:0}
${at} .graview-spec-cell[data-graview-cell-end]{justify-self:end;margin:0;text-align:end}
}`;
}).join("\n")}
}
${/* A PATH, A VERSION, CODE: a text or a field said \`mono\` is set in the
   brand's mono face (\`brand.typography.mono\`), sized by its x-height
   rather than its em (\`font-size-adjust\`), so whichever mono a brand
   names stands as tall as the text face beside it (\`ex\` here is the
   text face's) — a fixed step smaller left JetBrains Mono a size under a
   16px name. Every figure one width, no
   ligature joining what is written apart, and never cut: an identifier
   differs where a clamp would cut it, so it wraps after a separator. In a
   row's cell it is read at the name's size (a row's facts are set at
   .875 of it), not the quiet facts' smaller one. */ ""}
.graview-spec-text[data-graview-mono],.graview-spec-field[data-graview-mono]>.graview-spec-value{font-family:var(--graview-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:.92em;letter-spacing:0;font-variant-ligatures:none;font-variant-numeric:tabular-nums}
@supports (font-size-adjust:ex-height .5){.graview-spec-text[data-graview-mono],.graview-spec-field[data-graview-mono]>.graview-spec-value{font-size:1.9ex;font-size-adjust:ex-height .5}[data-graview-page-main] .graview-spec-cell>.graview-spec-text[data-graview-mono],[data-graview-page-main] .graview-spec-cell>.graview-spec-field[data-graview-mono]>.graview-spec-value{font-size:2.15ex}}
.graview-spec-field[data-graview-mono]>.graview-spec-value{-webkit-line-clamp:none;line-clamp:none;max-height:none;overflow:visible}
.graview-spec-list-group{display:grid;gap:var(--graview-space-2,8px);min-width:0}
${/* A GROUP'S HEADING IS A LABEL AND ITS COUNT, as a kind's list says one:
   the text face, small and semibold, the count muted beside it, room
   above. It stood on a rule of its own in a brighter edge, under the label
   alone; the rows' own hairline is the only line now. */ ""}
.graview-spec-list-heading{display:flex;gap:.5em;align-items:baseline;margin:0;font-family:var(--graview-font-body);font-size:.8125rem;font-weight:var(--graview-weight-label,600);letter-spacing:.02em;line-height:1.3}
[data-graview-page-main] .graview-spec-list-heading{font-size:var(--graview-text-small)}
.graview-spec-list-count{color:var(--graview-ink-muted);font-weight:var(--graview-weight-body,400);font-variant-numeric:tabular-nums}
.graview-spec-list-group:has(>.graview-spec-list[data-as="row"])>.graview-spec-list-heading{margin-bottom:calc(-1 * var(--graview-space-1,4px))}
.graview-spec-list{list-style:none;margin:0;padding:0;display:grid;gap:6px;min-width:0}
.graview-spec-list[data-as="row"]{gap:0;border-top:1px solid var(--graview-edge)}
${/* CARDS IN ONE ROW KEEP THEIR OWN HEIGHT: a card with a long summary
   stretched every card beside it to its height. */ ""}
.graview-spec-list[data-as="card"]{grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr));gap:10px;align-items:start}
.graview-spec-list[data-as="names"]{display:flex;flex-wrap:wrap;gap:4px 12px}
.graview-spec-item{position:relative;min-width:0}
.graview-spec-item[data-graview-flagged] > .graview-spec-row > .graview-spec-title{color:var(--graview-warn)}
.graview-spec-item-name{font-size:.875rem;font-weight:600}
.graview-spec-item-link{all:unset;position:absolute;inset:0;z-index:${LOCAL_LAYERS.raised};min-height:24px;border-radius:10px;cursor:pointer}
.graview-spec-item-link:hover{background:color-mix(in srgb,var(--graview-accent) 6%,transparent)}
.graview-spec-item-link:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px}
.graview-spec-item .graview-spec-listing { z-index: ${LOCAL_LAYERS.raised}; }
.graview-spec-empty,.graview-spec-more{color:var(--graview-ink-muted)}
.graview-spec-see-all{position:static;font-weight:600}
.graview-spec-show-more{font:inherit;font-weight:600;color:var(--graview-accent);background:none;border:1px solid var(--graview-edge);border-radius:var(--graview-radius,8px);min-height:32px;padding:4px 12px;cursor:pointer}
.graview-spec-show-more:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px}
${/* A LONG TEXT IS READ AT A GLANCE ON A CARD AND A ROW: three lines on a
   card, one on a row, cut with an ellipsis; the record's page says it whole.
   A card that printed a thirty-line summary made a row of cards a wall of
   text (\`{summary|excerpt}\` says a sentence on purpose). */ ""}
.graview-spec-card .graview-spec-text,.graview-spec-card .graview-spec-value{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;line-clamp:3;overflow:hidden;max-height:4.35em}
.graview-spec-row .graview-spec-text,.graview-spec-row .graview-spec-value{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;line-clamp:1;overflow:hidden;max-height:1.45em}
.graview-spec-card .graview-spec-text>*,.graview-spec-row .graview-spec-text>*{margin-block:0}
.graview-spec-row .graview-spec-value,.graview-spec-row .graview-spec-text{white-space:normal !important}
${/* A PROGRESS'S FIGURE IS NO PROSE: "3 of 5" under its bar is said whole.
   The clamp's height is in the value's own ems, and a progress's line is
   taller than 1.45 of them, so a row cut the figure's foot (19 of 21 px). */ ""}
.graview-spec-progress>.graview-spec-value{display:inline;-webkit-line-clamp:none;line-clamp:none;max-height:none;overflow:visible;white-space:nowrap !important}
`;
