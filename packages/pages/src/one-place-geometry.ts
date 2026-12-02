/*
 * PAGES AND THE SCENE ARE ONE PLACE: THE ARITHMETIC
 * (Graview HQ feature:f-page-zooms-out-to-the-city).
 *
 * Pure, no DOM. One number says where a person is: the ALTITUDE, from 0
 * (the page, the whole window) through 1 (the page as a panel beside its
 * place in the city) to 2 (the city, every page and view of the app a
 * board standing on its place, this page among them). It is not a mode: it
 * is read off the Scene's own camera — how close it is — so a slow pinch
 * moves everything a little, and the levels are where it rests when let go.
 * From it follow the page's box, where it stands, and where the camera aims.
 *
 * THE PROJECTION IS THE CITY'S OWN. The city is drawn isometric, its ground
 * a 2:1 lattice, and in that projection the ground's diagonal that runs
 * across the window is level on the window. A board standing upright along
 * that diagonal is therefore drawn as an upright rectangle: no shear, no
 * turn, no perspective, at every zoom — only moved and scaled, as the
 * camera moves and scales everything else. So a page goes into its board by
 * translation and uniform scale alone, and the boards keep their shape as
 * the camera rises or falls.
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface View {
  readonly width: number;
  readonly height: number;
  /** How much of the window's top the app's bar holds — and above it a host's strip, where there is one (`host`): it stays there at every level, and nothing moves under it. */
  readonly top?: number;
  /** How much of the window's top a host's strip holds, above the bar (`--graview-host-top`): counted in `top` too. */
  readonly host?: number;
  /** The panel as the person sized it: its width at a desk, the share of the window under the bar a phone's sheet leaves above it. Unsaid, the default. */
  readonly panel?: number;
  /** The share of a desk's window its panel opens at when the person has sized none (a host's `panel`). Unsaid, `PANEL_SHARE`. */
  readonly share?: number;
}

/** The share of a desk's window its panel opens at: a page read at its own measure beside the city on a laptop. */
export const PANEL_SHARE = 0.55;
/** The shares a host may ask the panel to open at: below, a page too narrow to read; above, a city too narrow to see. */
export const PANEL_SHARES = { min: 0.25, max: 0.75 } as const;
/**
 * THE WIDEST A DESK'S PANEL OPENS: the page's wide measure (`WIDE`, 1160,
 * the home's gallery and a picture at full width) and the panel's gutters
 * either side. Past it a wider panel gives the page nothing — its columns
 * stop at their measure and the rest is margin — and takes it from the
 * city: on a 2560 monitor 55% would be 1408 pixels of page; held here it is
 * 1192, and the city keeps the other 1350.
 */
export const PANEL_MOST = 1192;
/** The band of city a desk's panel opens beside, at least: room for a district, its name and its views to be read beside the page. */
export const CITY_LEAST = 480;
/** The narrowest a desk's panel opens, where the window has room for it: a page's column at a phone's width. */
const PANEL_LEAST = 360;

/** How wide a desk's panel may be, and how high a phone's sheet may stand (the share above it), on this window. */
export function panelRange(view: View): { readonly min: number; readonly max: number; readonly default: number } {
  // A phone's sheet never rises so far that the city above it is lost under the control: it keeps the control's room and a band of city.
  if (phoneOf(view)) return { min: Math.min(0.4, Math.max(0.15, (CONTROL_ROOM + 180) / Math.max(1, view.height - (view.top ?? 0)))), max: 0.7, default: 0.4 };
  const fallback = deskPanelWidth(view);
  return { min: Math.min(fallback, PANEL_LEAST), max: Math.max(fallback, Math.round(view.width * 0.72)), default: fallback };
}

/**
 * THE WIDTH A DESK'S PANEL OPENS AT: its share of the window (55% unless a
 * host says otherwise), no wider than `PANEL_MOST` and leaving the city at
 * least `CITY_LEAST` — and, on a window too narrow for both, never narrower
 * than `PANEL_LEAST` (or the share, if that is less).
 */
export function deskPanelWidth(view: View): number {
  const share = view.share === undefined || !Number.isFinite(view.share) ? PANEL_SHARE : Math.max(PANEL_SHARES.min, Math.min(PANEL_SHARES.max, view.share));
  const asked = view.width * share;
  const most = Math.min(PANEL_MOST, view.width - CITY_LEAST);
  return Math.round(Math.max(Math.min(PANEL_LEAST, asked), Math.min(asked, most)));
}

/** What a page address is in the city. */
export type PageWhere =
  | { readonly type: "home" }
  | { readonly type: "overview" }
  | { readonly type: "record"; readonly id: string; readonly kind: string }
  | { readonly type: "list"; readonly kind: string }
  | { readonly type: "place"; readonly as: string; readonly kinds: readonly string[] };

/** The levels: the page, the panel beside the city, the city. */
export const PAGE = 0;
export const PANEL = 1;
export const CITY = 2;
export const LEVELS = CITY;

/** What each level is called, where a person is told it. */
export const LEVEL_NAMES: readonly [string, string, string] = ["Page", "Nearby", "Map"];

/** The height the control at the foot keeps on a phone, above the sheet, with its margin. */
export const CONTROL_ROOM = 72;

/** A window narrower than this is a phone's: the panel a sheet from the foot. */
export const PHONE = 600;
const phoneOf = (view: View) => view.width <= PHONE;

/**
 * HOW CLOSE THE SCENE'S CAMERA IS AT EACH LEVEL — its own zoom from
 * altitude, where 1 is the whole city fitted to the window — closest at
 * the page and furthest at the city, so pulling back from a page is the
 * camera rising. The page's own (level 0) is where the camera waits, a
 * little closer than the panel's, so stepping out begins as a pull back.
 */
export function levelZooms(where: PageWhere, view: View): readonly [number, number, number] {
  if (where.type === "record") {
    const panel = phoneOf(view) ? 2 : Math.max(1.25, 2.2 * besideShare(view));
    return [Math.min(2.9, panel * 1.3), panel, 1];
  }
  if (where.type === "home" || where.type === "overview") return [1.8, 1.4, 1];
  return [2.1, Math.max(1.25, 1.6 * besideShare(view)), 1];
}

/**
 * THE HOME READ BESIDE THE CITY (Graview HQ
 * feature:f-one-face-home-nearby-reads-at-size): the furthest the home's
 * Nearby stands back, as a zoom. A kind's list beside the city is written
 * at its Nearby zoom, and a record's page at more (1.6 on a 1280 desk, 2 on
 * a phone) before it stands back for its links: the home, a page over
 * several kinds, draws its city no smaller than a kind's list does, and no
 * closer than its own Nearby. Fitted whole further out, a rich app's plots
 * were drawn at three fifths of a record page's and its boards' words could
 * not be read.
 */
export const homeReadableZoom = (view: View): number => Math.min(levelZooms({ type: "home" }, view)[PANEL]!, levelZooms({ type: "list", kind: "" }, view)[PANEL]!);

/**
 * WHAT OF THE HOME'S VIEWS IS FRAMED AT A ZOOM: their districts, in the
 * order the page shows them, each kept where it still fits in the area with
 * the ones before it at that zoom (`s`, against the boxes' own pixels) and a
 * margin. The rest stand past the edge, a pan away. Null for none.
 */
export function framedTogether(boxes: readonly Box[], area: Box, s: number, margin = 16): Box | null {
  const room = { width: Math.max(1, area.width - 2 * margin), height: Math.max(1, area.height - 2 * margin) };
  let framed: Box | null = null;
  for (const box of boxes) {
    const next: Box = framed ? unionOf([framed, box])! : box;
    if (framed && (next.width * s > room.width + 0.5 || next.height * s > room.height + 0.5)) continue;
    framed = next;
  }
  return framed;
}

/**
 * HOW MUCH OF A DESK'S CITY THE PANEL LEAVES, against the band it left at
 * a third of the window, where Nearby's zooms were set: a wider panel leaves
 * a narrower band of city, and the camera stands back by as much (no more
 * than a little over a quarter), so what a record is linked to is still in
 * sight beside it rather than behind the page. A phone's sheet is not this.
 */
export function besideShare(view: View): number {
  if (phoneOf(view)) return 1;
  const band = panelBox(view).x;
  return Math.max(0.72, Math.min(1, band / (view.width * 0.62)));
}

/**
 * THE ALTITUDE A ZOOM IS AT: between two levels, as far between them as the
 * zoom is, on the ratio (so each step of a pinch moves it as much). Held
 * within the page and the city.
 */
export function altitudeAt(zoom: number, zooms: readonly number[]): number {
  if (zoom >= zooms[0]!) return 0;
  for (let level = 0; level < zooms.length - 1; level++) {
    const near = zooms[level]!;
    const far = zooms[level + 1]!;
    if (zoom <= near && zoom >= far) return level + Math.log(near / zoom) / Math.log(near / far);
  }
  return zooms.length - 1;
}

/** The zoom an altitude is at: `altitudeAt` the other way. */
export function zoomAtAltitude(altitude: number, zooms: readonly number[]): number {
  const a = Math.max(0, Math.min(zooms.length - 1, altitude));
  const level = Math.min(zooms.length - 2, Math.floor(a));
  const near = zooms[level]!;
  const far = zooms[level + 1]!;
  return near * Math.pow(far / near, a - level);
}

/** The level an altitude rests at when let go: the nearest. */
export const restingLevel = (altitude: number): number => Math.max(PAGE, Math.min(CITY, Math.round(altitude)));

/** Where this browser keeps the panel as the person sized it: for this app, a desk's width and a phone's sheet apart. */
export const panelStoreKey = (app: string, phone: boolean): string => `graview.one-face.panel.${phone ? "phone" : "desk"}.${app}`;

/** The page's gutter at its sides: a full page's, and a panel's. */
export const GUTTER = { page: 20, panel: 16 } as const;

/**
 * THE PAGE'S SPACING, AS THE FRAME SETS IT: `--graview-gutter` at both, so
 * a page and a view read the gutter they stand in; in the panel the gutter,
 * the room above the page's first words and the room under its last are a
 * panel's, not a full page's 40, 20 and 96 (the room the control keeps at
 * a full page's foot stands beside the panel, not over it).
 */
export function frameSpacing(inPanel: boolean): Readonly<Record<string, string>> {
  if (!inPanel) return { "--graview-gutter": `${GUTTER.page}px` };
  return frameSpacingAt(PANEL);
}

/**
 * AND BETWEEN THE TWO, AS THE PAGE MOVES: from a full page's at the page
 * (altitude 0) to a panel's at Nearby and above, every step drawn, so the
 * page's words never jump 24 pixels as it narrows into the panel or widens
 * out of it. Whole pixels, so a step between frames is never a fraction.
 */
export function frameSpacingAt(altitude: number): Readonly<Record<string, string>> {
  const t = Math.max(0, Math.min(1, altitude));
  const at = (page: number, panel: number) => `${Math.round(page + (panel - page) * t)}px`;
  return { "--graview-gutter": at(GUTTER.page, GUTTER.panel), "--graview-frame-top": at(40, GUTTER.panel), "--graview-frame-foot": at(96, 24) };
}

/**
 * THE ROOM A HOST KEEPS ABOVE THE BAR (Graview HQ feature:f-host-top-inset).
 * A host with a strip of its own at the window's top (Graview Cloud's staff
 * announcements) says how tall it stands, as `--graview-host-top` or the
 * mount's `hostTop`: the one face lays out under it — the bar at its foot,
 * the page, the panel, the Map and the boards under the bar — in the
 * window's height that is left. None, or a value that is no length, is none.
 */
export function faceView(window: { readonly width: number; readonly height: number }, room: { readonly host?: number; readonly bar: number }): View & { readonly top: number; readonly host: number } {
  const host = Number.isFinite(room.host) ? Math.max(0, Math.round(room.host!)) : 0;
  return { width: window.width, height: window.height, host, top: host + Math.max(0, room.bar) };
}

/**
 * NOTHING OF THE FACE UNDER A HOST'S STRIP: what a layer fixed at the
 * window's corner is cut to — the window below the strip — so the lines,
 * the boards, the names and the rings, which ride past the bar while a level
 * moves, are never drawn over the band the host keeps. A shape that reaches
 * past the layer's own box, since a layer of marks has none. Nothing with no strip.
 */
export function belowTheStrip(host: number): { readonly clipPath?: string } {
  if (!(host > 0)) return {};
  const far = 100_000;
  return { clipPath: `polygon(-${far}px ${host}px, ${far}px ${host}px, ${far}px ${far}px, -${far}px ${far}px)` };
}

/**
 * THE PANEL'S BOX: on a desk a column at the window's right, the city to
 * its left; on a phone a sheet from the foot, the city above it.
 */
export function panelBox(view: View): Box {
  const bar = view.top ?? 0;
  const range = panelRange(view);
  const asked = view.panel === undefined ? range.default : Math.max(range.min, Math.min(range.max, view.panel));
  if (phoneOf(view)) {
    const top = Math.round(bar + (view.height - bar) * asked);
    return { x: 8, y: top, width: view.width - 16, height: view.height - top - 8 };
  }
  const width = Math.round(asked);
  return { x: view.width - width - 12, y: bar + 12, width, height: view.height - bar - 24 };
}

/** Where the place stands on the window: beside the panel at the page and the panel, the city's middle at the city. */
export function aimAt(level: number, view: View, room: number = CONTROL_ROOM): Point {
  const bar = view.top ?? 0;
  if (level <= PANEL) {
    const panel = panelBox(view);
    // On a phone the control (and the legend, when it is open) rides at the foot of the city, above the sheet: the place is aimed in what they leave, never less than half of it.
    const kept = Math.max(CONTROL_ROOM, Math.min(room, (panel.y - bar) / 2));
    if (phoneOf(view)) return { x: view.width / 2, y: (bar + panel.y - kept) / 2 };
    // At a desk the control and the legend stand at the foot of the city's column: the place is aimed in what they leave above them.
    const foot = Math.max(0, Math.min(room - CONTROL_ROOM, (view.height - bar) / 2));
    return { x: panel.x / 2, y: bar + (view.height - bar - foot) / 2 };
  }
  // A little below the middle of what the bar leaves: the boards rise from the city, and want the room above it.
  return { x: view.width / 2, y: bar + (view.height - bar) * 0.56 };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** The page's box at an altitude: the window at 0, the panel from 1 on, every step between drawn. */
export function pageBox(altitude: number, view: View): Box {
  // The page under the bar: the window less the bar, which stays where it is.
  const bar = view.top ?? 0;
  const full = { x: 0, y: bar, width: view.width, height: view.height - bar };
  const panel = panelBox(view);
  const t = ease(Math.min(1, Math.max(0, altitude)));
  return { x: lerp(full.x, panel.x, t), y: lerp(full.y, panel.y, t), width: lerp(full.width, panel.width, t), height: lerp(full.height, panel.height, t) };
}

/*
 * THE BOARDS. Every page and view of the app stands in the city as a board:
 * an upright face, its foot on its place. A board is what a page is at the
 * city — the page's own top, cut to a board's proportion — so the page a
 * person was reading becomes its own board by moving and shrinking, and the
 * others are drawn the same way.
 */

/** A board's width in the city's own pixels, at the city's zoom (1). */
export const BOARD_WIDTH = 96;
/** A board's width at the city's zoom on this window: a seventh of a phone's width, at most `BOARD_WIDTH`. The city is fitted to the window, so the boards are sized with it: on a phone a fifth left a rich app's City wider than the camera reaches. */
export const boardWidthFor = (view: View): number => Math.round(Math.max(52, Math.min(BOARD_WIDTH, view.width * 0.14)));
/*
 * A BOARD'S WORDS ARE READ. Its face is drawn at a width of its own and
 * scaled to the board: on a desk the panel's, so a board and the page that
 * becomes one read alike; on a phone a narrower face, and a board never
 * drawn narrower than `BOARD_LEAST_ON_A_PHONE`, so what it says is never
 * smaller than 9 pixels. A phone's City drops a board it has no room for
 * rather than draw it smaller (the bar reaches every view).
 */
export const BOARD_LEAST_ON_A_PHONE = 68;
/** A window too small for a desk's boards: a phone, or one turned on its side. */
export const smallWindow = (view: View): boolean => view.width <= PHONE || view.height <= 600;
/**
 * THE WIDEST A BOARD IS DRAWN, AT A ZOOM: `boardWidthFor` at the City, and
 * beside the page on a desk as much narrower as the camera stood back for
 * the wider panel (`besideShare`), so a board keeps its size against its
 * district and still finds room over it. Between, as far between as the
 * zoom is: never a jump as the camera moves. A small window's are never
 * narrower: their words are already as small as can be read.
 */
export function boardMost(view: View, where: PageWhere, zoom: number): number {
  const most = boardWidthFor(view);
  if (smallWindow(view)) return most;
  const nearby = levelZooms(where, view)[PANEL];
  const t = nearby > 1 ? Math.max(0, Math.min(1, (zoom - 1) / (nearby - 1))) : 0;
  return most * (1 - (1 - besideShare(view)) * t);
}
export const boardFaceWidth = (view: View): number => (smallWindow(view) ? 240 : panelBox(view).width);
export const boardLeast = (view: View): number => (smallWindow(view) ? BOARD_LEAST_ON_A_PHONE : 0);
/** A board is this much wider than it is tall. */
export const BOARD_ASPECT = 1.5;

/** How tall a page is cut as it becomes its board: its own width over the board's proportion. */
export const boardCut = (panel: Box): number => panel.width / BOARD_ASPECT;

/**
 * THE PAGE AT AN ALTITUDE PAST THE PANEL: how much of it is shown (its box
 * cut from the panel's height to a board's proportion) and where its foot
 * stands, as a translation and a uniform scale of the panel — never a turn
 * or a shear. At 1 it is the panel as it is; at 2 it is its board, its
 * foot's middle on `foot` and as wide as `width`.
 */
export interface Standing {
  /** How far the foot's middle is moved. */
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** The page's box's height, cut from the panel's. */
  readonly height: number;
}

export function standingAt(altitude: number, panel: Box, foot: Point, width: number): Standing {
  const t = ease(Math.max(0, Math.min(1, altitude - PANEL)));
  const height = lerp(panel.height, boardCut(panel), t);
  const from = { x: panel.x + panel.width / 2, y: panel.y + height };
  const scale = Math.exp(lerp(0, Math.log(width / panel.width), t));
  return { x: lerp(0, foot.x - from.x, t), y: lerp(0, foot.y - from.y, t), scale, height };
}

/** The standing as CSS, about the page's foot (`SHEET_ORIGIN`): a translation and a uniform scale, nothing else. */
export function standingCss(standing: Standing): string {
  if (standing.x === 0 && standing.y === 0 && standing.scale === 1) return "none";
  return `translate(${standing.x.toFixed(2)}px, ${standing.y.toFixed(2)}px) scale(${standing.scale.toFixed(5)})`;
}

/** The transform's origin: the middle of the page's foot. */
export const SHEET_ORIGIN = "50% 100%";

/** The camera between stops, as the Scene paints it: a point `p` of the picture is on screen at `p · s + (x, y)`. */
export interface Live {
  readonly x: number;
  readonly y: number;
  readonly s: number;
}

export const LEVEL_LIVE: Live = { x: 0, y: 0, s: 1 };

/** Where the camera puts a point of the picture. */
export const project = (live: Live, p: Point): Point => ({ x: p.x * live.s + live.x, y: p.y * live.s + live.y });

/**
 * Where the camera puts words drawn in the picture at a size of their own
 * on the screen — a district's "+n", anchored at its right end
 * (`text-anchor="end"`), its type a size in pixels whatever the zoom: the
 * anchor goes where the picture takes it, the box keeps its size. Grown
 * with the picture, a "+26" read at Nearby was placed round at the City as
 * 16 by 9 pixels where it was drawn 23 by 13, and a board stood on it.
 */
export const wordOnScreen = (live: Live, box: Box): Box => {
  const end = project(live, { x: box.x + box.width, y: box.y + box.height / 2 });
  return { x: end.x - box.width, y: end.y - box.height / 2, width: box.width, height: box.height };
};

/** The camera that grows the picture by `s` and puts its point `p` at the window's point `at`. */
export const cameraPutting = (p: Point, at: Point, s: number): Live => ({ s, x: at.x - p.x * s, y: at.y - p.y * s });

/**
 * BETWEEN TWO CAMERAS, AS FAR AS `t`: the place the page stands on moves in
 * a straight line on the window while the picture grows or shrinks
 * steadily, so it never swings out of the way and back.
 */
export function cameraBetween(from: Live, to: Live, about: Point, t: number): Live {
  const a = project(from, about);
  const b = project(to, about);
  const s = Math.exp(lerp(Math.log(from.s), Math.log(to.s), t));
  return cameraPutting(about, { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }, s);
}

/*
 * HOW THE PICTURE'S PIXELS MOVED BETWEEN TWO READINGS OF THE CITY. A pan or
 * a zoom written into the view lays the city out again where the hand left
 * it: every district moved by the same pan and grown by the same zoom. Read
 * off the districts as they were and as they are, that is the camera which
 * takes a point of the old picture to where it stands in the new, so what
 * was drawn over the old is carried into the new and stays where the last
 * frame drew it. A city laid out differently — a district grown by a record
 * added, one gone — was not moved, and says so with null.
 */
export function carriedBetween(before: ReadonlyMap<string, Box>, after: ReadonlyMap<string, Box>): Live | null {
  if (before.size === 0 || before.size !== after.size) return null;
  const pairs = [...before].map(([key, was]) => [was, after.get(key)] as const);
  if (pairs.some(([, now]) => now === undefined)) return null;
  const was = unionOf(pairs.map(([box]) => box))!;
  const now = unionOf(pairs.map(([, box]) => box!))!;
  if (was.width <= 0 || now.width <= 0) return null;
  const s = now.width / was.width;
  const live: Live = { s, x: now.x - was.x * s, y: now.y - was.y * s };
  // Each district where that camera puts it, to a pixel: a pan and a zoom move them all alike.
  const near = (a: number, b: number) => Math.abs(a - b) <= 1;
  for (const [box, there] of pairs) {
    const at = project(live, box);
    if (!near(at.x, there!.x) || !near(at.y, there!.y) || !near(box.width * s, there!.width) || !near(box.height * s, there!.height)) return null;
  }
  return Math.abs(s - 1) < 1e-6 && Math.abs(live.x) < 1e-3 && Math.abs(live.y) < 1e-3 ? LEVEL_LIVE : live;
}

/** Points, or boxes, carried by a camera: a box grows with the picture, as it was drawn. */
export function carriedThrough<T extends Point>(live: Live, at: ReadonlyMap<string, T>): Map<string, T> {
  return new Map(
    [...at].map(([key, p]) => {
      const moved = { ...p, ...project(live, p) };
      if ("width" in p && "height" in p) Object.assign(moved, { width: (p as unknown as Box).width * live.s, height: (p as unknown as Box).height * live.s });
      return [key, moved] as const;
    }),
  );
}

/** The smallest box around boxes, or null for none. */
export function unionOf(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

const middleOf = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const inside = (point: Point, box: Box) => point.x > box.x && point.x < box.x + box.width && point.y > box.y && point.y < box.y + box.height;

/**
 * WHERE A PLACE OF SEVERAL KINDS STANDS: where their districts meet — the
 * middle of their middles — unless that falls inside one kind's district,
 * when it stands on a plaza at the city's edge, above the districts it
 * shows. Never inside one kind's district.
 */
export function meetingOf(districts: readonly Box[], all: readonly Box[]): Point | null {
  if (districts.length === 0) return null;
  const middles = districts.map(middleOf);
  const meet = { x: middles.reduce((sum, one) => sum + one.x, 0) / middles.length, y: middles.reduce((sum, one) => sum + one.y, 0) / middles.length };
  if (districts.length > 1 && !all.some((box) => inside(meet, box))) return meet;
  const around = unionOf(all.length > 0 ? all : districts)!;
  return { x: meet.x, y: around.y - 12 };
}

/**
 * THE POINT OF THE PICTURE A PAGE STANDS ON: its building's roof, its
 * district's middle, where its districts meet, or — the home — a plaza at
 * the city's back edge, over all of it.
 */
export function anchorOf(where: PageWhere, place: { readonly building?: Box | null; readonly district?: Box | null; readonly districts?: readonly Box[]; readonly all?: readonly Box[] }): Point | null {
  if (where.type === "record" && place.building) return { x: place.building.x + place.building.width / 2, y: place.building.y + place.building.height * 0.3 };
  if ((where.type === "record" || where.type === "list") && place.district) return middleOf(place.district);
  if (where.type === "place") return place.districts?.length === 1 ? middleOf(place.districts[0]!) : meetingOf(place.districts ?? [], place.all ?? []);
  const city = unionOf(place.all ?? []);
  return city ? middleOf(city) : null;
}

/**
 * WHERE A PAGE'S BOARD STANDS: on a district, at its back corner, so the
 * board rises behind the district's buildings rather than in front of them; on a
 * record, on its building's roof; the home, at the city's back edge.
 */
export function footOf(where: PageWhere, place: { readonly building?: Box | null; readonly district?: Box | null; readonly districts?: readonly Box[]; readonly all?: readonly Box[] }): Point | null {
  if (where.type === "record" && place.building) return { x: place.building.x + place.building.width / 2, y: place.building.y + place.building.height * 0.3 };
  // The district's back corner: the top of its tile as the window has it.
  const back = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + 2 });
  if ((where.type === "record" || where.type === "list") && place.district) return back(place.district);
  if (where.type === "place") {
    if (place.districts?.length === 1) return back(place.districts[0]!);
    return meetingOf(place.districts ?? [], place.all ?? []);
  }
  const city = unionOf(place.all ?? []);
  return city ? { x: city.x + city.width / 2, y: city.y - 8 } : null;
}

/**
 * WHERE A LINE LEAVES THE PAGE: from the page's edge that faces the city —
 * its left at a desk, its top on a phone — level with the part it is
 * about, so no line is drawn across the words of the page.
 */
export function leaveFrom(part: Point, page: Box, phone: boolean): Point {
  if (phone) return { x: Math.max(page.x + 12, Math.min(page.x + page.width - 12, part.x)), y: page.y };
  return { x: page.x, y: Math.max(page.y + 12, Math.min(page.y + page.height - 12, part.y)) };
}

/**
 * A LINE THAT WOULD END UNDER THE PAGE ends at the page's edge nearest its
 * building instead, an arrow there pointing on toward it. Null when the
 * building is not under the page.
 */
export function edgeToward(to: Point, page: Box): Point | null {
  if (!inside(to, page)) return null;
  const edges = [
    { x: page.x, y: to.y },
    { x: page.x + page.width, y: to.y },
    { x: to.x, y: page.y },
    { x: to.x, y: page.y + page.height },
  ];
  return edges.reduce((best, p) => (Math.hypot(p.x - to.x, p.y - to.y) < Math.hypot(best.x - to.x, best.y - to.y) ? p : best));
}

/**
 * THE NEAREST BOARD IN A DIRECTION, for the arrow keys: among the boxes
 * whose middle lies that way, the one nearest, the way it points counting
 * double against the way across. Null when there is none that way.
 */
export function nearestThatWay(from: Box, others: readonly { readonly key: string; readonly box: Box }[], way: "left" | "right" | "up" | "down"): string | null {
  const at = middleOf(from);
  let best: { key: string; cost: number } | null = null;
  for (const other of others) {
    const m = middleOf(other.box);
    const dx = m.x - at.x;
    const dy = m.y - at.y;
    const along = way === "left" ? -dx : way === "right" ? dx : way === "up" ? -dy : dy;
    const across = way === "left" || way === "right" ? Math.abs(dy) : Math.abs(dx);
    if (along <= 1) continue;
    const cost = along + across * 2;
    if (!best || cost < best.cost) best = { key: other.key, cost };
  }
  return best?.key ?? null;
}

/*
 * THE VIEWS STAND ON THEIR DISTRICTS. A view of one kind stands as a sign in
 * the ground the city keeps for it under its district's name — the layout
 * holds that room (`LayoutOptions.standing`), so no other district's name
 * is placed on it — three to a row, the rows one behind another down the
 * ground; a view of several kinds, or of none (the home, the connections),
 * stands on the plaza at the city's back edge, the rows rising behind it.
 * Each sign is an upright card on a short post, facing the camera: in the
 * city's projection a face along the level diagonal is drawn as it is.
 */

/** Signs side by side in a row before another stands behind. */
export const SIGNS_PER_ROW = 3;
/** The post a sign stands on, and the room between signs, in the city's pixels at its zoom. */
export const SIGN_POST = 10;
export const SIGN_GAP = 8;

/** The room a district keeps under its name for so many signs this wide: what the layout is asked to hold. */
export function signRoom(count: number, width: number): { readonly width: number; readonly height: number } {
  const rows = Math.ceil(count / SIGNS_PER_ROW);
  const cols = Math.min(count, SIGNS_PER_ROW);
  return { width: cols * width + (cols - 1) * SIGN_GAP, height: rows * (width / BOARD_ASPECT + SIGN_POST + SIGN_GAP) };
}

/**
 * WHERE EACH SIGN'S CARD STANDS — the middle of its foot, where its post
 * meets it — for signs in rows from a point: `down` from the top of the
 * room under a district's name (the first row at the top), or `up` from the
 * plaza's front edge (the first row in front, the rest rising behind).
 */
export function signFeet(keys: readonly string[], from: Point, width: number, way: "down" | "up"): ReadonlyMap<string, Point> {
  const height = width / BOARD_ASPECT;
  const step = height + SIGN_POST + SIGN_GAP;
  const feet = new Map<string, Point>();
  keys.forEach((key, index) => {
    const row = Math.floor(index / SIGNS_PER_ROW);
    const inRow = Math.min(SIGNS_PER_ROW, keys.length - row * SIGNS_PER_ROW);
    const col = index % SIGNS_PER_ROW;
    const x = from.x + (col - (inRow - 1) / 2) * (width + SIGN_GAP);
    const y = way === "down" ? from.y + row * step + height : from.y - SIGN_POST - row * step;
    feet.set(key, { x, y });
  });
  return feet;
}

/**
 * THE CAMERA THAT FITS THE CITY AND ITS VIEWS into the part of the window
 * nothing stands over — below the bar, above the control at the foot — with
 * a margin: how much closer (or further) than now, and where.
 */
export function fitCamera(around: Box, area: Box, margin = 16, most = Infinity): Live {
  const room = { x: area.x + margin, y: area.y + margin, width: Math.max(1, area.width - 2 * margin), height: Math.max(1, area.height - 2 * margin) };
  const s = Math.min(most, room.width / Math.max(1, around.width), room.height / Math.max(1, around.height));
  return cameraPutting({ x: around.x + around.width / 2, y: around.y + around.height / 2 }, { x: room.x + room.width / 2, y: room.y + room.height / 2 }, s);
}

/**
 * THE CITY FITTED BESIDE WHAT STANDS AT THE FOOT. The control, the legend
 * over it when it is open, and the timeline beside them each keep their
 * rect: the city is fitted either above all of them, or to the right of
 * them and above the control, whichever draws it larger — never under any.
 */
export function fitBeside(around: Box, view: View, reserved: readonly Box[], margin = 16, most = Infinity): Live {
  const bar = view.top ?? 0;
  const whole = { x: 0, y: bar, width: view.width, height: view.height - bar };
  const kept = reserved.filter((box) => box.width > 0 && box.height > 0);
  if (kept.length === 0) return fitCamera(around, whole, margin, most);
  const top = Math.min(...kept.map((box) => box.y));
  const right = Math.max(...kept.map((box) => box.x + box.width));
  const above = fitCamera(around, { x: 0, y: bar, width: view.width, height: Math.max(1, top - bar) }, margin, most);
  // Beside them, above the line of what stands lowest (the control itself): nothing is drawn down at the window's foot.
  const lowest = Math.max(...kept.map((box) => box.y + box.height));
  const foot = Math.min(...kept.filter((box) => box.y + box.height >= lowest - 1).map((box) => box.y));
  const beside = fitCamera(around, { x: right, y: bar, width: Math.max(1, view.width - right), height: Math.max(1, foot - bar) }, margin, most);
  return beside.s > above.s ? beside : above;
}

/*
 * A LINE KEEPS TO THE CITY. It leaves the page's edge outward — left at a
 * desk, up on a phone — and runs only through the part of the window the
 * city is seen in: never over the page, the bar, the control at the foot or
 * the legend over it. A record whose building is outside that part (under
 * the page, past the window, under the control) is pointed at: the line
 * ends on that part's edge nearest it, with a marker toward it. A line with
 * no way through is not drawn.
 */
export interface Route {
  /** Where the line starts: on the page's edge, inside the city's part. */
  readonly from: Point;
  /** Where the line ends: the building, or the edge of the city's part nearest it. */
  readonly to: Point;
  /** The building, when it is out of the city's part and the line points toward it. */
  readonly toward: Point | null;
  /** The curve's one control point, out from the page's edge and inside the city's part. */
  readonly bend: Point;
}

const clampTo = (p: Point, box: Box): Point => ({ x: Math.max(box.x, Math.min(box.x + box.width, p.x)), y: Math.max(box.y, Math.min(box.y + box.height, p.y)) });
const grown = (box: Box, by: number): Box => ({ x: box.x - by, y: box.y - by, width: box.width + 2 * by, height: box.height + 2 * by });
const inBox = (p: Point, box: Box): boolean => p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;

/** A point of the curve from `from` through `bend` to `to`, as far as `t`. */
export const curveAt = (from: Point, bend: Point, to: Point, t: number): Point => ({
  x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * bend.x + t * t * to.x,
  y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * bend.y + t * t * to.y,
});

/** Whether no point of the curve falls inside any of the boxes. */
export function curveClear(from: Point, bend: Point, to: Point, boxes: readonly Box[], steps = 48): boolean {
  if (boxes.length === 0) return true;
  for (let i = 1; i < steps; i++) {
    const p = curveAt(from, bend, to, i / steps);
    if (boxes.some((box) => inside(p, box))) return false;
  }
  return true;
}

/** How far a line's end keeps from the page's edge: its ring's reach, and the panel's edge that is dragged there. */
export const END_ROOM = 20;
/** How far a line keeps from what is reserved: its stroke and a little air. */
const KEEP_OFF = 3;
/** And how far its end ring reaches. */
const RING = 9;

export function routeLine(given: Point, target: Point, area: Box, phone: boolean, reserved: readonly Box[] = []): Route | null {
  const keepOut = reserved.filter((box) => box.width > 0 && box.height > 0).map((box) => grown(box, KEEP_OFF));
  // The line starts where the page's edge meets the city's part: never beside the control, below or past it.
  let from = phone ? { x: Math.max(area.x, Math.min(area.x + area.width, given.x)), y: given.y } : { x: given.x, y: Math.max(area.y, Math.min(area.y + area.height, given.y)) };
  // Something standing on that edge (a phone's control rides on the sheet's top): the line leaves the edge past it.
  for (let step = 0; step < keepOut.length; step++) {
    const on = keepOut.find((box) => (phone ? from.x >= box.x && from.x <= box.x + box.width && box.y + box.height >= from.y - 40 && box.y <= from.y : from.y >= box.y && from.y <= box.y + box.height && box.x + box.width >= from.x - 40 && box.x <= from.x));
    if (!on) break;
    from = phone ? { x: on.x + on.width + 8, y: from.y } : { x: from.x, y: on.y - 8 };
  }
  if (phone ? from.x > area.x + area.width : from.y < area.y) return null;
  // The end keeps clear of the page's edge, by its ring and the edge that is dragged there.
  const ends: Box = phone ? { ...area, height: Math.max(0, area.height - END_ROOM) } : { ...area, width: Math.max(0, area.width - END_ROOM) };
  let to = inBox(target, ends) ? target : clampTo(target, ends);
  // An end under what is reserved stops at its nearest edge instead, pointing on.
  const under = keepOut.find((box) => inside(to, grown(box, RING)));
  if (under) {
    const out = grown(under, RING + 1);
    const at = to;
    const ways = [
      { x: at.x, y: out.y },
      { x: out.x + out.width, y: at.y },
      { x: out.x, y: at.y },
      { x: at.x, y: out.y + out.height },
    ].filter((p) => inBox(p, ends) && !keepOut.some((box) => inside(p, grown(box, RING))));
    if (ways.length === 0) return null;
    to = ways.reduce((best, p) => (Math.hypot(p.x - at.x, p.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? p : best));
  }
  const toward = to.x === target.x && to.y === target.y ? null : target;
  /*
   * THE BEND: out along the edge's normal and never past the city's part —
   * every point of the curve lies between its ends and this one — as near
   * the edge as lets the curve keep off everything reserved.
   */
  const reach = Math.min(80, Math.max(16, Math.hypot(to.x - from.x, to.y - from.y) / 2));
  const span = phone ? from.y - area.y : from.x - area.x;
  for (let out = reach; out <= Math.max(reach, span) + 12; out += 12) {
    const bend = clampTo(phone ? { x: from.x, y: from.y - out } : { x: from.x - out, y: from.y }, area);
    if (curveClear(from, bend, to, keepOut)) return { from, to, toward, bend };
  }
  return null;
}

/** The part of the window the city is seen in beside the page: left of it at a desk, above it on a phone; under the bar, above the control. */
export function cityArea(page: Box, view: View, control: Box | null, phone: boolean): Box {
  const top = (view.top ?? 0) + 6;
  // Above the control: on a phone it rides on the sheet, so the city's part ends over it.
  const bottom = phone ? page.y - 6 : Math.min(view.height - 6, control ? control.y - 6 : Infinity);
  const right = phone ? view.width - 6 : page.x - 6;
  return { x: 6, y: top, width: Math.max(0, right - 6), height: Math.max(0, bottom - top) };
}

/** A board's title as drawn: the size its type is drawn at, as a share of its own, and its words, each marked where it is still too wide and is cut. */
export interface TitleFit {
  readonly size: number;
  readonly words: readonly { readonly text: string; readonly cut: boolean }[];
}

/**
 * Scripts written without spaces between words, which the browser breaks
 * between characters (Chinese, Japanese, Korean) or by its own dictionary
 * (Thai, Lao, Khmer, Burmese): a run in one of them is never measured as
 * one word, and its lines are the browser's to break.
 */
export const BREAKS_BETWEEN_CHARACTERS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/**
 * A BOARD'S TITLE, WORD BY WORD: its lines break only between words, on
 * every system's type — a Linux runner's DejaVu, wider than the Mac's,
 * broke "Researchers" mid-word where the browser could not hyphenate. The
 * title's type is drawn smaller, down to `least` of its size, until its
 * widest word fits the line, so the word is read whole; a word still too
 * wide at that is cut on its own line with an ellipsis, never broken
 * across two. `measure` is the width a run of text is drawn at in the
 * title's own size; the spaces between words are kept as they were.
 *
 * Words are what the browser breaks between: they are parted by the
 * spaces a line breaks at (not a no-break space, which keeps "New York"
 * one word), and a word breaks after its own hyphen or a zero-width space
 * as the browser breaks it ("Well-" and "known" are measured apart). A
 * word in a script written without spaces (`BREAKS_BETWEEN_CHARACTERS`) is
 * left to the browser: neither measured nor cut.
 */
export function titleThatFits(title: string, room: number, measure: (text: string) => number, least: number): TitleFit {
  const words = title.split(/([ \t\n\f\r]+)/).filter((word) => word.length > 0);
  const spaced = (word: string) => word.trim() !== "" && !/^[ \t\n\f\r]+$/.test(word);
  if (!(room > 0)) return { size: 1, words: words.map((text) => ({ text, cut: false })) };
  // What of a word the browser keeps on one line: its pieces between hyphens and zero-width spaces, each with the break it ends at.
  const pieces = (word: string) => (spaced(word) && !BREAKS_BETWEEN_CHARACTERS.test(word) ? (word.match(/[^-\u2010\u200b]*(?:[-\u2010\u200b]+|$)/g) ?? []).filter((piece) => piece.length > 0) : []);
  const widestOf = (word: string) => Math.max(0, ...pieces(word).map(measure));
  const widest = Math.max(0, ...words.map(widestOf));
  const size = widest > room ? Math.max(least, room / widest) : 1;
  return { size, words: words.map((text) => ({ text, cut: widestOf(text) * size > room })) };
}

/** Whether two fits of a title draw alike: the same size, and the same words cut — by their words, so a title renamed is drawn anew. */
export function sameFit(was: TitleFit | null, next: TitleFit): boolean {
  return Boolean(was && was.size === next.size && was.words.length === next.words.length && was.words.every((word, i) => word.text === next.words[i]?.text && word.cut === next.words[i]?.cut));
}

/**
 * The boards standing, with those going each put back where it was last
 * drawn — after the board it last stood behind that still stands — so no
 * element is moved: a moved one is taken out of the page and put back, and
 * a sink under way on it is lost (a view that went flat in a frame instead
 * of coming down, as a building did: `inTheirPlaces` in
 * `@graview/react`'s plots). One not drawn before goes last.
 */
export function boardsInTheirPlaces<B extends { readonly key: string }>(boards: readonly B[], going: readonly B[], before: readonly string[]): readonly B[] {
  if (going.length === 0) return boards;
  const here = new Set(boards.map((board) => board.key));
  const byKey = new Map(going.map((board) => [board.key, board]));
  const after = new Map<string | null, B[]>();
  const placed = new Set<string>();
  let behind: string | null = null;
  for (const key of before) {
    if (here.has(key)) behind = key;
    else {
      const board = byKey.get(key);
      if (!board || placed.has(key)) continue;
      after.set(behind, [...(after.get(behind) ?? []), board]);
      placed.add(key);
    }
  }
  const out = [...(after.get(null) ?? [])];
  for (const board of boards) out.push(board, ...(after.get(board.key) ?? []));
  for (const board of going) if (!placed.has(board.key)) out.push(board);
  return out;
}

/** What marks the element a face held to a box is drawn in: the containing block of every layer of it. */
export const ONE_FACE_BOX = "data-graview-one-face-box";
/**
 * WHERE THE FRAME'S CORNER IS IN THE WINDOW: none for the window itself;
 * for a box, its padding box's top left, which every layer of the face is
 * placed from — so a rectangle the browser says in the window's terms is
 * said in the frame's by taking this off.
 */
export function frameOrigin(frame: HTMLElement | null): { readonly x: number; readonly y: number } {
  if (!frame) return { x: 0, y: 0 };
  const r = frame.getBoundingClientRect();
  return { x: r.left + frame.clientLeft, y: r.top + frame.clientTop };
}
