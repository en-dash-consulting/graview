import { talkRoom, useTalkDock, useTalkState } from "./talk-door.js";

/*
 * WHAT TALK DOES TO THE FACE ONCE IT IS OPENED (Graview HQ
 * feature:f-talk-to-the-app): the room the panel takes from the window, and
 * the light on what its chosen thread touched. Fetched with the panel, the
 * first time Talk is opened, never on a page's first load; the door
 * (`talk-door.tsx`) keeps only what a face reads before then.
 */

/*
 * HOW WIDE THE PANEL STANDS AT THE WINDOW'S RIGHT, on a desk: the face
 * beside it lays out in what is left, so nothing it draws stands under the
 * panel. None on a phone, where the panel is a sheet over the foot.
 */
export const TALK_DOCK_WIDTH = 384;
/** At most this share of the window: a narrow desk keeps the most of its face. */
const MOST_OF_THE_WINDOW = 0.42;
/** Below this width the panel is a sheet from the foot. */
export const TALK_SHEET_BELOW = 760;

/** The width a panel docks at in a window this wide: none below a desk's. */
export const dockWidthFor = (windowWidth: number): number => (windowWidth < TALK_SHEET_BELOW ? 0 : Math.round(Math.min(TALK_DOCK_WIDTH, windowWidth * MOST_OF_THE_WINDOW)));

/**
 * THE PANEL TAKES ITS ROOM, OR GIVES IT BACK: said on the document — the
 * page in the window's flow keeps clear of it (`--graview-talk-dock`) — and
 * told as a resize, so a face that lays itself out from the window's size
 * (the one face's page, city and boards) lays out in what is left.
 */
export function setTalkDockWidth(width: number): void {
  if (width === talkRoom.dock || typeof document === "undefined") return;
  talkRoom.dock = width;
  const root = document.documentElement;
  if (width > 0) {
    root.style.setProperty("--graview-talk-dock", `${width}px`);
    root.setAttribute("data-graview-talk-docked", "");
  } else {
    root.style.removeProperty("--graview-talk-dock");
    root.removeAttribute("data-graview-talk-docked");
  }
  window.dispatchEvent(new Event("resize"));
}

/** The sheet's height on a phone this tall: a little over half, the city and the level control above it. */
export const sheetHeightFor = (windowHeight: number): number => Math.round(Math.max(240, Math.min(windowHeight * 0.55, windowHeight - 160)));

/** The sheet takes the window's foot, or gives it back: the page in the flow keeps clear of it, and the face lays out above it. */
export function setTalkSheetHeight(height: number): void {
  if (height === talkRoom.sheet || typeof document === "undefined") return;
  talkRoom.sheet = height;
  const root = document.documentElement;
  if (height > 0) {
    root.style.setProperty("--graview-talk-sheet", `${height}px`);
    root.setAttribute("data-graview-talk-sheet", "");
  } else {
    root.style.removeProperty("--graview-talk-sheet");
    root.removeAttribute("data-graview-talk-sheet");
  }
  window.dispatchEvent(new Event("resize"));
}

/**
 * THE RULES THAT LIGHT A THREAD'S RECORDS, wherever the face draws them.
 * Written from the first time Talk is opened, and kept while it is put
 * away; the buildings' fade is the door's (`TALK_BADGE_CSS`), on the page
 * before anything is lit, so the first light fades in as every later one
 * does. No box moves: lit changes paint, not geometry.
 */
const TALK_LIGHT_CSS = `
.graview-talk-badge[data-lit],.graview-one-place-talk[data-lit]{border-color:var(--graview-accent);background:var(--graview-accent);color:var(--graview-accent-ink)}
.graview-talk-badge[data-lit] svg,.graview-one-place-talk[data-lit] svg{color:currentColor}
html[data-graview-talk-docked] body{padding-inline-end:var(--graview-talk-dock,0px);box-sizing:border-box}
html[data-graview-talk-sheet] body{padding-bottom:var(--graview-talk-sheet,0px);box-sizing:border-box}
`;

/**
 * THE RULES FOR ONE SET OF LIT RECORDS: each one's building lit in the
 * accent at full strength, outlined in ink; each one's row or picture
 * marked. Every other building recedes as far as the kit says anything
 * recedes while something else is lit (`emphasis.dim`, `--graview-kit-dim`:
 * 0.12 unless a brand sets its own), the same quiet a selection's
 * connectors keep — the ground's tiles keep the Map's shape under them.
 */
export function lightCss(lit: readonly string[]): string {
  if (lit.length === 0) return "";
  const ids = lit.map((id) => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/["\\]/g, "\\$&")));
  const building = ids.map((id) => `[data-graview-building="${id}"]`).join(",");
  const row = ids.flatMap((id) => [`[data-graview-record="${id}"]`, `[data-graview-pick="${id}"]`]).join(",");
  const lit0 = ids.map((id) => `[data-testid="one-place-city"] .graview-building[data-graview-building="${id}"]`);
  const unlit = `[data-testid="one-place-city"] .graview-building:not(${building})`;
  return `
${unlit}{opacity:var(--graview-kit-dim,.12)}
${lit0.map((one) => `${one} polygon`).join(",")}{stroke:var(--graview-ink);stroke-width:1.2;stroke-opacity:1}
${lit0.map((one) => `${one} .graview-iso-roof`).join(",")}{fill:var(--graview-accent)}
${lit0.map((one) => `${one} .graview-iso-left`).join(",")}{fill:color-mix(in srgb,var(--graview-accent) 55%,black)}
${lit0.map((one) => `${one} .graview-iso-right`).join(",")}{fill:color-mix(in srgb,var(--graview-accent) 72%,black)}
:is(${row}):not(.graview-building){outline:2px solid var(--graview-accent);outline-offset:2px;border-radius:var(--graview-radius-sm,8px)}
`;
}

/** The light, on the document from the first time Talk is opened: what the chosen thread touched lit, the rest receded. */
export function TalkLight() {
  const dock = useTalkDock();
  const { lit, open } = useTalkState(dock);
  if (!dock) return null;
  return (
    <style data-graview-talk-light={open && lit.length > 0 ? lit.length : 0}>
      {TALK_LIGHT_CSS}
      {open ? lightCss(lit) : ""}
    </style>
  );
}
