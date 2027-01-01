import { isFrameworkKind, labelOf, servedAsker, ONE_FACE_LAYERS, roomsOfSchema, talkOn, type AnySchema, type Principal, type Store } from "@graview/core";
import { countSeen, seenCountSaid } from "@graview/core/count";
import { askerOfReader, readsSharedTalk, talkSeenOf } from "./asker-of-reader.js";
import { RECORD_BOXES_ATTRIBUTE, RECORD_BOXES_MOVED, recordBoxesOf } from "@graview/core/record-boxes";
import { EMPTY_VIEW, toUrl, withOverview, type ViewState } from "@graview/layout/view";
import { Scene, type SceneCamera } from "@graview/react";
import { sceneCss } from "@graview/primitives/scene";
import { useGraview, useNavigation, useViolations } from "@graview/react/provider";
import { useOneFace } from "./one-place-control.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { aimAt, anchorOf, belowTheStrip, BOARD_ASPECT, carriedBetween, carriedThrough, frameSpacingAt, boardFaceWidth, framedTogether, homeReadableZoom, boardLeast, boardMost, boardWidthFor, fitBeside, fitCamera, frameOrigin, SIGN_GAP, SIGN_POST, signRoom, cameraBetween, cameraPutting, CITY, cityArea, footOf, leaveFrom, routeLine, LEVEL_LIVE, levelZooms, PAGE, pageBox, PANEL, panelBox, PHONE, project, restingLevel, SHEET_ORIGIN, standingAt, standingCss, unionOf, wordOnScreen, type Box, type Live, type PageWhere, type Point } from "./one-place-geometry.js";
import type { OnePlaceCityProps } from "./one-place.js";
import { placeSigns } from "./one-place-signs.js";
import { pluralOf } from "./page-typography.js";
import { wantThread } from "./thread-wanted.js";
import { talkSheetHeight, useTalkDock, useTalkState } from "./talk-door.js";

/*
 * THE CITY UNDER THE PAGE, AND ONE CAMERA OVER BOTH
 * (Graview HQ feature:f-page-zooms-out-to-the-city).
 *
 * The Scene itself, in the provider the pages draw with, at its overview:
 * `layout` → `placeCity`, its plots, its buildings, its streets. Over it,
 * nothing but the page the person was reading — the same element at every
 * altitude — and the lines from its parts to their buildings.
 *
 * ONE FRAME, ONE NUMBER. Each animation frame reads the Scene's own camera
 * (its committed zoom and the move between stops it is painting, `live`)
 * and turns it into the ALTITUDE — or, while this face is moving the
 * camera itself (Up, Down, a pinch on the page), sets that camera from the
 * altitude. From the altitude in that frame follow the page's box, how it
 * stands, how much of the Connected list has grown in, the city's fade,
 * and the lines: each line's building end is the building's place in the
 * picture carried through that same camera, and its page end is read from
 * the page after its own transform for that frame is written. Nothing is
 * read from a frame before.
 *
 * Between levels the camera is the Scene's move between stops, painted on
 * its layers outside React; at a level it is written into the view once,
 * and the city laid out again at that zoom.
 */

/*
 * WHAT A DRAWN PART SAYS IT SHOWS. A page, a lens and a view each mark the
 * record a part of them shows, and the line from that part to the record's
 * building is read off the mark, whatever drew it: the pick every shipped
 * lens and the Scene's own views carry (`data-graview-pick`, what a press
 * there chooses), a routed page's row (`data-graview-record`), and a view's
 * own link to a record (`data-record`). One line a record, from the first
 * of its parts in sight: a task drawn on three days of a calendar is one
 * line, not three. A part scrolled out of the page draws none.
 */
const RECORD_PARTS = "[data-graview-pick], [data-graview-record], [data-record]";
/*
 * AND WHAT A VIEW DRAWN WHERE THE PAGE CANNOT READ SAYS IT SHOWS (Graview
 * HQ feature:f-one-face-lines-from-frame-views): a worker view's shadow
 * root, a frame guest's document. The element it is drawn in holds its
 * records' boxes, judged by its host (`RECORD_BOXES`), in its own pixels;
 * each is carried through that element's box in this frame, so a line
 * leaves it as it leaves a part of the page's own. A record page drawn by
 * a view that names none of the records it draws still has its one line,
 * from the view to the record it is about.
 */
const VIEW_PARTS = `[${RECORD_BOXES_ATTRIBUTE}]`;
const recordShownBy = (element: Element): string | null => element.getAttribute("data-graview-pick") ?? element.getAttribute("data-graview-record") ?? element.getAttribute("data-record");

/*
 * THE CITY ON THIS FACE. The Scene's own zoom and its signs past the edge
 * are not this face's: the control at the foot and the camera are. Nor are
 * the Scene's lines and words from a chosen record to what it is linked
 * to: the page beside the city says those, and its lines leave from where
 * it says them. The record the page is about stands out from the rest —
 * lit in the accent and outlined, where it stands: lit changes no geometry,
 * so a building pressed keeps its box to the pixel — while what it is linked to
 * stays lit as the Scene lights it, and everything else is quiet.
 */
const CITY_CSS = `
[data-testid="one-place-city"] .graview-zoom, [data-testid="one-place-city"] .graview-edge-sign, [data-testid="one-place-city"] .graview-record-links, [data-testid="one-place-city"] .graview-drive-in { display: none; }
[data-testid="one-place-city"] .graview-building[data-graview-here] polygon { stroke: var(--graview-ink); stroke-width: 1.2; stroke-opacity: 1; }
[data-testid="one-place-city"] .graview-building[data-graview-here] .graview-iso-roof { fill: var(--graview-accent); }
[data-testid="one-place-city"] .graview-building[data-graview-here] .graview-iso-left { fill: color-mix(in srgb, var(--graview-accent) 55%, black); }
[data-testid="one-place-city"] .graview-building[data-graview-here] .graview-iso-right { fill: color-mix(in srgb, var(--graview-accent) 72%, black); }
[data-testid="one-place-city"] .graview-kind-face { filter: opacity(var(--graview-one-face-plates, 1)); }
[data-testid="one-place-city"][data-graview-names-said] .graview-kind-face { visibility: hidden !important; pointer-events: none !important; }
.graview-one-place-district { position: fixed; left: 0; top: 0; display: flex; gap: 4px; align-items: stretch; width: max-content; max-width: none; font-size: 0.75rem; line-height: 1.4; white-space: nowrap; }
.graview-one-place-district > button { touch-action: none; display: inline-flex; align-items: center; gap: 0.4em; box-sizing: border-box; min-height: 24px; min-width: 24px; margin: 0; padding: 1px 6px 2px; border: 1px solid var(--graview-edge); border-radius: 5px; background: var(--graview-panel, Canvas); color: var(--graview-ink); font: inherit; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; box-shadow: 0 1px 2px rgba(0,0,0,0.25); cursor: pointer; }
.graview-one-place-district > button:hover { border-color: var(--graview-accent); }
.graview-one-place-district > button:focus-visible { outline: 2px solid var(--graview-accent); outline-offset: 1px; }
.graview-one-place-district > [data-graview-district-problems] { color: var(--graview-warn); font-weight: 600; letter-spacing: 0; font-variant-numeric: tabular-nums; }
.graview-one-place-district [data-graview-district-tag-count] { color: var(--graview-ink-muted); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.graview-one-place-talk { position: fixed; left: 0; top: 0; touch-action: none; display: inline-flex; align-items: center; justify-content: center; gap: 3px; box-sizing: border-box; min-width: 24px; min-height: 24px; margin: 0; padding: 1px 6px 1px 5px; border: 1px solid var(--graview-edge); border-radius: 999px; background: var(--graview-panel, Canvas); color: var(--graview-ink); font: inherit; font-size: 0.75rem; line-height: 1; font-variant-numeric: tabular-nums; white-space: nowrap; box-shadow: 0 1px 2px rgba(0,0,0,0.25); cursor: pointer; }
.graview-one-place-talk:hover { border-color: var(--graview-accent); }
.graview-one-place-talk:focus-visible { outline: 2px solid var(--graview-accent); outline-offset: 1px; }
.graview-one-place-talk svg { flex: 0 0 auto; color: var(--graview-ink-muted); }
@media (max-width: 600px) { .graview-one-place-district { font-size: 0.5625rem; } .graview-one-place-district > button { padding: 0 4px 1px; letter-spacing: 0.04em; } }
`;

const zoomNowOf = (cam: SceneCamera): string => cam.zoom().toFixed(4);

/** The most lines drawn from a page's parts: past this a list's lines are a hatch. */
const MOST_LINES = 40;
/** As many lines into one district as this, and they are one line into it with their count on it. */
const GATHER = 4;
/** How far inside a phone's sheet a line goes up its side to the top edge: in the sheet's own margin, clear of its words. */
const SHEET_SIDE = 6;
/**
 * The furthest from its row a line in a view runs along a gap. The page
 * cannot read a view's words, so this is a guess at a row's own spacing (a
 * pill's margin): words set closer under a row than this are crossed.
 */
const FRAMED_GAP = 4;
/** And on a phone's page: a group's label stands a few pixels over its row of pills, and a line along the gap over the row passes under its words. */
const PHONE_GAP = 2.5;
/** How far inside the city's side the home keeps its views' districts while bringing the city to the middle: a district's edge never on the window's or the sheet's. */
const HOME_EDGE = 8;
/** How far from its own district a name may stand beside a page, edge to edge: a name's height and a little air. Past it, a name reads as another district's. */
const NAME_REACH = 32;
/** What a district's "+n" is kept under among the picture's buildings: never a record's id. */
const REST_KEY = "\u0000rest:";
/** How long one level's move takes. A person who asked for less motion is cut straight there. */
export const MOVE_MS = 560;
/** A hand that has stopped zooming for this long has let go: the altitude settles to the nearest level. */
const LET_GO_MS = 240;
const NS = "http://www.w3.org/2000/svg";

const kindOfId = (id: string | null): string | null => (id === null ? null : id.startsWith("kind:") ? id.slice(5) : id.startsWith("aggregate:") && !id.includes("|") && !id.includes("+") ? id.slice(10) : null);
const boxOf = (rect: DOMRect): Box => ({ x: rect.left, y: rect.top, width: rect.width, height: rect.height });
const middle = (box: Box): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const keyOf = (where: PageWhere): string => (where.type === "record" ? `record:${where.id}` : where.type === "list" ? `list:${where.kind}` : where.type === "place" ? `place:${where.kinds.join(",")}` : where.type);
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const level = (live: Live) => Math.abs(live.s - 1) < 1e-4 && Math.abs(live.x) < 0.05 && Math.abs(live.y) < 0.05;
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
/** The same ids, in the same order. */
const sameIds = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id, at) => id === b[at]);
/** Whether a point stands inside a box. */
const inside = (p: Point, box: Box): boolean => p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;

/** The city as it is laid out, read when the camera is at a level: each district's tile and each building, in the picture's own pixels. */
interface World {
  readonly plots: ReadonlyMap<string, Box>;
  readonly buildings: ReadonlyMap<string, Box>;
}

/** What one line joins, in this frame. */
interface Drawn {
  readonly key: string;
  readonly from: Point;
  readonly to: Point;
  /** The line ends at the page's edge, the building under the page: the arrow points this way. */
  readonly under: Point | null;
  /** Where the line starts: on the part's own edge facing the city, a short line from it to the page's edge (`from`). */
  readonly start: Point;
  /** Its way inside the page, from `start` to the page's edge: through the gap between rows where a straight way would cross another part. */
  readonly via: readonly Point[];
  /** Gathered with the other lines into its district: how many, and whether this one draws the line they share and its count. */
  readonly gathered?: { readonly kind: string; readonly count: number; readonly lead: boolean };
  /** The curve's control point, out from the page's edge, inside the city's part. */
  readonly bend: Point;
  readonly on: string;
  readonly target: { readonly type: "record"; readonly id: string } | { readonly type: "list"; readonly kind: string };
  readonly label: string;
  /** The middle of the part it leaves from, in the window. */
  readonly part: Point;
}

export function OnePlaceCity({ where, out, frame, sheet, connected, boards, current, boardEls, boardLayer, fab, view, lessMotion, resolve, openRecord, openKind, opensList, onGround, motion, onAltitude, sceneRules }: OnePlaceCityProps) {
  /*
   * THE SCENE'S OWN RULES, where the host's sheet has none (the embed's
   * frame writes `themeBaseCss`): fetched with this part, after the page's
   * first draw, so they are never in its first load, and written before
   * the city's own, where `themeCss` has them.
   */
  const sceneSheet = useMemo(() => (sceneRules ? sceneCss(sceneRules.scheme, sceneRules.scope === undefined ? {} : { scope: sceneRules.scope }) : null), [sceneRules?.scheme, sceneRules?.scope]);
  const { store, principal } = useGraview();
  const { view: seen, go } = useNavigation();
  const box = useRef<HTMLDivElement>(null);
  const overlay = useRef<SVGSVGElement>(null);
  const rings = useRef<HTMLDivElement>(null);
  const camera = useRef<SceneCamera | null>(null);
  /** The part of the window the city is seen in while a page stands beside it, as the Scene asks for it when a hand pans (`seenPart`). */
  const seenPartOf = useRef<() => Box | null>(() => null);
  const seenPart = useCallback(() => seenPartOf.current(), []);
  /*
   * EVERY RECTANGLE IN THE FRAME'S TERMS. The view, the page's box and every
   * layer here are placed from the frame's corner: the window's, or the
   * box's the face is held to (`inBox`, the containing block of each). The
   * browser says a rectangle from the window's corner, so the box's is
   * taken off it — read once a call, from a layout already done.
   */
  function rectIn(element: Element): DOMRect;
  function rectIn(element: Element | null | undefined): DOMRect | undefined;
  function rectIn(element: Element | null | undefined): DOMRect | undefined {
    if (!element) return undefined;
    const rect = element.getBoundingClientRect();
    const at = frameOrigin(frame?.current ?? null);
    return at.x === 0 && at.y === 0 ? rect : new DOMRect(rect.x - at.x, rect.y - at.y, rect.width, rect.height);
  }
  /** And back: a box in the frame's terms, in the window's. */
  const inWindow = (box: Box): Box => {
    const at = frameOrigin(frame?.current ?? null);
    return { x: box.x + at.x, y: box.y + at.y, width: box.width, height: box.height };
  };

  /*
   * THE SCENE'S STOP: always the overview — its lens over the grid and its
   * shelf of districts are not drawn on this face — and nothing chosen on
   * it, so it draws no lines of its own from a choice and no outline of
   * one: this face draws the one set of lines. (A record its plot has no
   * room to draw — one of a "+415" — stands on its district.)
   */
  const wanted = useMemo<ViewState>(() => withOverview(EMPTY_VIEW, true), []);
  const asked = useRef("");
  /*
   * ONLY ONCE THE PAGE GOES OUT. While it is read, the view the provider
   * holds is the page's own (what the page's quick ask is about, say), and
   * the Scene is not drawn; out, the Scene's view is the overview; in
   * again, the page's own view comes back.
   */
  const kept = useRef<ViewState | null>(null);
  useEffect(() => {
    if (out) {
      kept.current ??= seen;
      const next = { ...wanted, ...(seen.overview && seen.pan ? { pan: seen.pan } : {}) };
      asked.current = toUrl(next);
      go(next);
      return;
    }
    if (kept.current) {
      const back = kept.current;
      kept.current = null;
      asked.current = toUrl(back);
      go(back);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [out]);

  /* The Scene's own way down — a record focused, a district gone into — is that place, in the panel. A pan is the camera's own and is kept. */
  const latestOut = useRef(out);
  latestOut.current = out;
  const latest = useRef({ openRecord, openKind });
  latest.current = { openRecord, openKind };
  /*
   * NOTHING CHOSEN ON THE SCENE, AFTER A PRESS AS ON A FRESH LOAD. A page
   * opened while the page is out (a building pressed, a link, a pill) says
   * its subject to the provider as the page's choice: the Scene took it for
   * its own, lit that building alone, faded the rest of the city, put the
   * record at the head of its row and wrote its links' words over the city.
   * Out, the Scene keeps nothing chosen — one rule, whichever way the page
   * came — and the page's choice is kept for the page to have back. Read
   * before the frame is painted, so nothing faded is ever drawn.
   */
  useLayoutEffect(() => {
    // While the page is read the view is the page's own, and none of this is the Scene's.
    if (!latestOut.current || toUrl(seen) === asked.current) return;
    const picked = seen.selection ?? [];
    // What the page chose is the page's — none, too, on a page of no one record — had back when it comes in again.
    if (kept.current && (picked.length > 0 || (kept.current.selection ?? []).length > 0) && !sameIds(picked, kept.current.selection ?? [])) kept.current = { ...kept.current, selection: picked };
    if (seen.overview && seen.focusId === null && picked.length === 0) return;
    const focus = seen.focusId;
    const back = { ...wanted, ...(seen.pan ? { pan: seen.pan } : {}) };
    asked.current = toUrl(back);
    go(back);
    const record = focus && store.graph.getNode(focus) ? focus : null;
    const kind = kindOfId(focus);
    // A record chosen in the city is its own page, beside the city: never a view of the Scene's own about it.
    if (record) latest.current.openRecord(record, PANEL);
    else if (kind) latest.current.openKind(kind, PANEL);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);

  /** The kind a board stands beside, where that kind has a district: an agent's personas and the framework's own kinds have none, and their boards stand on the plaza. */
  const onADistrict = useCallback(
    (kind: string | null): string | null => {
      const definition = kind === null ? undefined : (store.schema.tryDefinition(kind as never) as { readonly persona?: boolean } | undefined);
      return kind !== null && definition !== undefined && !isFrameworkKind(definition as never) && definition.persona !== true ? kind : null;
    },
    [store],
  );
  /*
   * THE PLAZA'S ROOM AT THE TOP: the views of no one kind, in rows, under
   * the bar. A kind's views find their own room beside its district
   * (`placeSigns`), clear of every name the face says there.
   */
  const plaza = useMemo(() => {
    const count = boards.filter((board) => board.where.type !== "record" && onADistrict(signKindOf(board.where)) === null).length;
    return count === 0 ? 0 : Math.ceil(signRoom(count, boardWidthFor(view)).height + 12);
  }, [boards, view, onADistrict]);
  const sceneOptions = useMemo(() => ({ plaza: plaza + view.top }), [plaza, view.top]);
  /*
   * EACH DISTRICT'S NAME, said by this face: its kind's plural and how many
   * it holds, a size on the screen at every level, placed with the views so
   * nothing stands on it (`placeSigns`). The Scene's own names stand down
   * as these come up: they were laid out for the Scene's own fit, and at
   * this face's City most of them said nothing.
   */
  const violations = useViolations();
  const face = useOneFace();
  // A district's problems: each broken rule that names one of its records, once.
  const problemsOf = useMemo(() => {
    const out = new Map<string, number>();
    for (const violation of violations) {
      const kinds = new Set(violation.nodeIds.flatMap((id) => { const node = store.graph.getNode(id); return node ? [node.kind as string] : []; }));
      for (const kind of kinds) out.set(kind, (out.get(kind) ?? 0) + 1);
    }
    return out;
  }, [violations, store]);
  // The framework's own kinds (a room's messages) stand on no district, so they have no name on the map.
  const districtNames = (store.schema.kinds as readonly string[]).filter((kind) => !isFrameworkKind(store.schema.tryDefinition(kind as never)) && (store.schema.tryDefinition(kind as never) as { readonly persona?: boolean } | undefined)?.persona !== true).map((kind) => ({ kind, plural: pluralOf(store, kind), ...countSeen(store, undefined, { kind }), problems: problemsOf.get(kind) ?? 0 }));
  const tagEls = useRef(new Map<string, HTMLElement>());
  const tagLayer = useRef<HTMLDivElement>(null);
  /*
   * WHAT IS SAID ABOUT EACH RECORD, ON ITS BUILDING (Graview HQ
   * feature:f-conversations-in-the-graph): a small count on the building of
   * each record something is said about — in a room's thread on it, or in
   * one of the framework's own conversations — that opens the record's page
   * at its thread. The messages take no ground of their own: no district,
   * no building, no place in the city's layout.
   */
  const talk = useTalkAbout(store as unknown as Store<AnySchema>, principal?.roles, askerOfReader(principal), principal);
  // What the thread chosen in Talk touched: its badges lit with its buildings (Graview HQ feature:f-talk-to-the-app).
  const { lit: talkLit, open: talkOpen } = useTalkState(useTalkDock());
  const talkEls = useRef(new Map<string, HTMLElement>());
  const talkLayer = useRef<HTMLDivElement>(null);
  const talkSizes = useRef(new WeakMap<HTMLElement, { readonly width: number; readonly height: number }>());
  // Measured once each is drawn, before any frame writes it.
  useLayoutEffect(() => {
    for (const el of talkEls.current.values()) talkSizes.current.set(el, { width: el.offsetWidth, height: el.offsetHeight });
  }, [talk]);
  /** A hand panned the city through this face's own layers (a drag begun on a board, a scroll over a district) since the city was last read. */
  const nudged = useRef(false);
  const state = useRef({ where, out, view, lessMotion, resolve, onAltitude, boards, current });
  /*
   * WHAT THE FRAME READS IS WHAT IS DRAWN. Written as the render ran, a
   * render React paused part way (a route drawn as a transition) handed the
   * frame a place whose page was not yet on the screen: the move began from
   * the new place's board while the old page still stood there, and the new
   * page came in a long task later, a leap inside the move. Written once the
   * render is committed, the frame moves only what is drawn.
   */
  useLayoutEffect(() => {
    state.current = { where, out, view, lessMotion, resolve, onAltitude, boards, current };
  });

  useEffect(() => {
    let frame = 0;
    let world: World = { plots: new Map(), buildings: new Map() };
    /*
     * NEARBY FRAMES WHAT THE RECORD IS CONNECTED TO (Graview HQ brief
     * b-cloud-2026-11-13-connected-under-a-view): a record's page at Nearby
     * is aimed beside the panel at the level's own zoom, unless the
     * buildings of what it is linked to and what its page shows would fall
     * outside the city's side of the window; then the camera stands back,
     * no further than it must, to take them all in. That zoom is this
     * page's Nearby, so the altitude read from the camera is the level's
     * still, and the move there is the one move, as any level's is.
     */
    let nearbyZoom: number | null = null;
    /* What the last Nearby framing took in; a view that says its records after the move began is framed again, once, from where the camera is. */
    let framedKey = "";
    let reframeAsked = false;
    /*
     * ONCE A MOVE, AND NEVER OVER A HAND: armed as a move to a record's Nearby
     * begins, taken by the first word from a view of what it shows after
     * that, and put away once taken or the moment the person moves the
     * camera themselves. A list a view grows later never takes the camera
     * from where somebody left it.
     */
    let reframeArmed = false;
    const askReframe = () => {
      if (reframeArmed) reframeAsked = true;
    };
    const byHand = () => {
      reframeArmed = false;
      reframeAsked = false;
    };
    const framingKeyNow = (id: string): string => `${id}|${[...new Set([id, ...store.graph.neighbors(id).map((node) => node.id as string), ...markedOnPage()])].sort().join(" ")}`;
    const zoomsOf = (where: PageWhere, view: OnePlaceCityProps["view"]): readonly [number, number, number] => {
      const zooms = levelZooms(where, view);
      return nearbyZoom !== null && where.type === "record" ? [zooms[0], nearbyZoom, zooms[2]] : zooms;
    };
    /** The records a page shows, by what its parts mark and what a view drawn in it says. */
    const markedOnPage = (): string[] => {
      const plane = sheet.current;
      if (!plane) return [];
      const ids: string[] = [];
      for (const part of plane.querySelectorAll(`${RECORD_PARTS}, ${VIEW_PARTS}`)) {
        const view = recordBoxesOf(part);
        if (view) ids.push(...view.shows());
        else {
          const named = recordShownBy(part);
          if (named) ids.push(named);
        }
        if (ids.length > 400) break;
      }
      return ids;
    };
    const nearbyFraming = (id: string, anchor: Point, most: number, zoomNow: number): Live => {
      const now = state.current;
      const view = now.view;
      const base = cameraPutting(anchor, aimAt(PANEL, view, footRoom()), most);
      const ids = new Set([id, ...store.graph.neighbors(id).map((node) => node.id as string), ...markedOnPage()]);
      framedKey = `${id}|${[...ids].sort().join(" ")}`;
      const kinds = new Set<string>();
      const boxes = [...ids].flatMap((one) => {
        const building = world.buildings.get(one);
        if (!building) return [];
        const kind = store.graph.getNode(one)?.kind as string | undefined;
        if (kind) kinds.add(kind);
        return [building];
      });
      // And each of their districts, with its name: a district's marks stay in sight with its buildings.
      const named = [...kinds].flatMap((kind) => {
        const plot = world.plots.get(kind);
        return plot ? [plot] : [];
      });
      const around = boxes.length > 1 ? unionOf([...boxes, ...named]) : null;
      if (!around) return base;
      const area = nearbySide();
      const margin = 28;
      /*
       * ALREADY IN SIGHT, THE CAMERA STAYS: a record opened from the city
       * beside the page, where it and everything it is connected to already
       * stand in the city's side as the camera rests, moves no camera.
       */
      const buildings = unionOf(boxes);
      const inSight = (cam: Live, box: Box) => {
        const lo = project(cam, { x: box.x, y: box.y });
        const hi = project(cam, { x: box.x + box.width, y: box.y + box.height });
        return lo.x >= area.x && lo.y >= area.y && hi.x <= area.x + area.width && hi.y <= area.y + area.height;
      };
      if (rest === PANEL && !move && level(painted) && buildings && inSight(LEVEL_LIVE, buildings)) return LEVEL_LIVE;
      const a = project(base, { x: around.x, y: around.y });
      const b = project(base, { x: around.x + around.width, y: around.y + around.height });
      if (a.x >= area.x + margin && a.y >= area.y + margin && b.x <= area.x + area.width - margin && b.y <= area.y + area.height - margin) return base;
      const fit = fitCamera(around, area, margin, most);
      // Never as far back as the City, nor past what the camera can be written at.
      const least = Math.max(1.02 / zoomNow, (camera.current?.range.min ?? 0) / zoomNow);
      if (fit.s >= least) return fit;
      /* More than the least zoom holds: the record's own building first, in the city's side, and as much else around it as fits. */
      const middleOf = { x: around.x + around.width / 2, y: around.y + around.height / 2 };
      const held = cameraPutting(middleOf, project(fit, middleOf), least);
      const own = world.buildings.get(id);
      if (!own) return held;
      const lo = project(held, { x: own.x, y: own.y });
      const hi = project(held, { x: own.x + own.width, y: own.y + own.height });
      const shift = (low: number, high: number, from: number, to: number) => (low < from ? from - low : high > to ? to - high : 0);
      return { s: held.s, x: held.x + shift(lo.x, hi.x, area.x + margin, area.x + area.width - margin), y: held.y + shift(lo.y, hi.y, area.y + margin, area.y + area.height - margin) };
    };
    /** The camera between stops this frame, as painted — the last one seen while the view takes in a move just let go. */
    let painted: Live = LEVEL_LIVE;
    /*
     * THE ZOOM THE PICTURE IS LAID OUT AT, which `painted` is over. Letting
     * go writes the hand's zoom into the Scene's at once, while the city is
     * still laid out at the old one under the transform held until React
     * commits: a frame drawn in between counted the hand's zoom twice, and
     * at Nearby a board as wide as the zoom allows drew a fifth wider for
     * that one frame (one-face's
     * `letGoOfAZoomEveryBoardAndNameGoesOnFromWhereTheLastFrameDrewIt`,
     * "ctrl and the wheel over a district, further", under GRAVIEW_SLOW=4
     * on GitHub's runner). While the view takes the move in, the zoom the
     * last frame drew at is the one.
     */
    let laidZoom: number | null = null;
    /** The level the camera rests at, and the altitude this frame. */
    let rest = PAGE;
    let altitude = PAGE;
    /** A move of the camera this face is making: from one camera to another, about the place. */
    let move: { from: Live; to: Live; fromAltitude: number; toAltitude: number; about: Point; start: number; foot: string; names: ReadonlyMap<string, Box>; slots: ReadonlyMap<string, Point>; scales: ReadonlyMap<string, number>; done: () => void } | null = null;
    /** What stood at the foot when the City was last fitted: the legend opened or put away there fits it again. */
    let cityFoot = "";
    /** Where the camera stood when it came to rest at the City: a hand that moved it since keeps it. */
    let cityAt = "";
    /** The camera at the level rested at as a scrub began: the person's own, kept for the scrub to leave from. */
    let restCam: Live | null = null;
    /*
     * THE ZOOM THIS FACE LAST LEFT THE CAMERA AT. Only a zoom that differs
     * from it is a hand's: a new address at rest asks the camera for a
     * different zoom for the same level (a list's, not a record's), and read
     * against that level's zoom it looked like a pinch — the altitude was
     * read off it and settled to another level: the page came down to the
     * page after Back, or went back up to the city after a view was chosen.
     */
    let ownZoom: number | null = null;
    /** The panel as it was last frame, and whether a hand has moved it since the camera was written. */
    let lastPanel = "";
    /** When the city was last read, and what it was read for. */
    let lastRead = -Infinity;
    /*
     * When the city was last read moved by a hand: a scroll's or a drag's
     * last step can reach the picture a frame after the read that took the
     * hand's word for it (the face's layers pan the camera, the Scene
     * paints it next frame). Read within the let-go time of one, the move
     * is still the hand's. (Not `handAt` below, which says when a hand last
     * moved the city at all — a settle, a pinch — and holds back placing a
     * zoom it wrote.)
     */
    let handReadAt = -Infinity;
    let lastReadKey = "";
    let resized = false;

    let handSince = 0;
    let lastPlace = "";
    /** The place a scrub under way left from. */
    let scrubbedFrom: string | null = null;
    let lastReported = "";
    /* When the camera was last written into the view: the Scene settles what is painted a beat after (its wheel's rule), so nothing new is painted until that beat has passed. */
    let committedAt = -Infinity;
    /** When the last frame was drawn: a move does not count a stall between two as time gone by. */
    let lastTick = 0;
    /*
     * THE PAGE CHOSEN IS DRAWN BEFORE IT MOVES. A new place's page is drawn
     * by its route — on a slow machine, in tasks long enough to stall the
     * frames after it — so a move to another place begins only once two
     * frames running have come quickly (or a while has gone by, whatever the
     * page is still doing): the page's drawing lands before the move, not
     * inside it.
     */
    let calmRun = 0;
    /** The page a board was last placed for at once: one with no place to stand is not placed again every frame. */
    let placedFor = "";
    /** A zoom the hand wrote, carried and not yet placed for; and when a hand last moved the city. */
    let regrow = false;
    /** What a pan holds was stopped half-way through a settle: two held on each other are placed afresh. */
    let heldHalfWay = false;
    let handAt = -Infinity;
    let placeSeenAt = 0;
    let placeSeen = "";
    const drawnSince = (placeKey: string, now: number): boolean => {
      if (placeKey !== placeSeen) {
        placeSeen = placeKey;
        placeSeenAt = now;
        calmRun = 0;
      }
      return calmRun >= 2 || now - placeSeenAt > 700;
    };
    /*
     * A PLACE READ AGAIN AT REST IS GONE TO, NOT JUMPED TO. Once the camera
     * is written the Scene lays the city out again at that zoom, and a board
     * or a name placed from it may stand a little elsewhere: it goes there
     * over a moment, from where it was drawn.
     */
    let settle: { slots: ReadonlyMap<string, Point>; names: ReadonlyMap<string, Box>; scales: ReadonlyMap<string, number>; start: number } | null = null;
    /** A camera written in the frame before: what stood where the move ended is carried into the new pixels as this frame begins, the view drawing them now. */
    let rebaseNext: Live | null = null;
    /** The camera the last frame drew the city through, between stops, until the view has taken it (or the face rebased onto it). */
    let drawnThrough: Live | null = null;
    const SETTLE_MS = 300;
    /*
     * A name's box is carried whole: its size too, which differs between
     * levels (a size on the screen is many times wider in the picture far
     * out). Carried with the size it is going to, a box caught part way —
     * a move begun again when what stands at the foot changed — had its
     * middle moved by half the difference in one frame: a name leapt a
     * hundred pixels sideways.
     */
    const blend = <T extends Point>(from: T | undefined, to: T | undefined, t: number): T | undefined => {
      if (!to || !from) return to;
      const at = { ...to, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      if ("width" in to && "width" in from && "height" in to && "height" in from) {
        const [a, b] = [from as unknown as Box, to as unknown as Box];
        return { ...at, width: a.width + (b.width - a.width) * t, height: a.height + (b.height - a.height) * t };
      }
      return at;
    };
    /** How far a move or a settle has gone, this frame: 1 when nothing is under way. */
    const goneAt = (now: number): { readonly t: number; readonly slots: ReadonlyMap<string, Point> | null; readonly names: ReadonlyMap<string, Box> | null; readonly scales: ReadonlyMap<string, number> | null } =>
      move ? { t: ease(clamp01((now - move.start) / MOVE_MS)), slots: move.slots, names: move.names, scales: move.scales } : settle && now - settle.start < SETTLE_MS ? { t: ease((now - settle.start) / SETTLE_MS), slots: settle.slots, names: settle.names, scales: settle.scales } : { t: 1, slots: null, names: null, scales: null };
    /** Every board and name where it is drawn this frame. */
    const drawnSlots = (now: number) => { const g = goneAt(now); return new Map([...slots].map(([key, at]) => [key, blend(g.slots?.get(key), at, g.t) ?? at] as const)); };
    /*
     * And each board's size as drawn: a board placed again a little smaller
     * (or back to its full size) goes there over the same moment as its foot,
     * never one frame from one size to the other.
     */
    const scaleFrom = (g: ReturnType<typeof goneAt>, key: string): number => {
      const to = scales.get(key) ?? 1;
      const from = g.scales?.get(key);
      return from === undefined || !slots.has(key) || !g.slots?.has(key) ? to : from + (to - from) * g.t;
    };
    const drawnScales = (now: number) => { const g = goneAt(now); return new Map([...slots.keys()].map((key) => [key, scaleFrom(g, key)] as const)); };
    const drawnNames = (now: number) => { const g = goneAt(now); return new Map([...names].map(([key, at]) => [key, blend(g.names?.get(key), at, g.t) ?? at] as const)); };
    const QUIET_MS = 220;
    const lines = new Map<string, { g: SVGGElement; path: SVGPathElement; dot: SVGCircleElement; arrow: SVGPathElement; ring: HTMLButtonElement; open: () => void }>();

    /** The picture as laid out now, read while nothing is painted over it. */
    const readWorld = (holder: HTMLElement): World => {
      const plots = new Map<string, Box>();
      for (const plot of holder.querySelectorAll<SVGGElement>("[data-graview-plot]")) {
        const kind = kindOfId(plot.getAttribute("data-graview-plot"));
        const tile = plot.querySelector(".graview-plot-tile") ?? plot;
        if (kind) plots.set(kind, boxOf(rectIn(tile)));
      }
      const buildings = new Map<string, Box>();
      for (const building of holder.querySelectorAll("[data-graview-building]")) buildings.set(building.getAttribute("data-graview-building")!, boxOf(rectIn(building)));
      /*
       * A district's "+n" — the buildings its plot has no room for — is words
       * in the picture, as a building's name is: stood clear of as a building
       * is, so no district's name runs into it ("+43PLANTS 10").
       */
      holder.querySelectorAll(".graview-village-rest").forEach((rest, i) => {
        const box = boxOf(rectIn(rest));
        if (box.width > 0) buildings.set(`${REST_KEY}${i}`, box);
      });
      return { plots, buildings };
    };
    /** What says the city was laid out again: its plots' own offset, which the view's pan and zoom write. */
    const laidOut = (holder: HTMLElement): string => holder.querySelector(".graview-plots > g")?.getAttribute("transform") ?? "";
    /** The offset the city was last read at. */
    let laidAt = "";
    /** The picture read with a hand's camera painted over it, back in the picture's own pixels. */
    const beneath = (w: World, cam: Live): World => {
      const back = (b: Box): Box => ({ x: (b.x - cam.x) / cam.s, y: (b.y - cam.y) / cam.s, width: b.width / cam.s, height: b.height / cam.s });
      return { plots: new Map([...w.plots].map(([key, b]) => [key, back(b)] as const)), buildings: new Map([...w.buildings].map(([key, b]) => [key, back(b)] as const)) };
    };

    /** What a page stands on in the picture as it is laid out. */
    const placeIn = (at: PageWhere, w: World) => ({
      building: at.type === "record" ? (w.buildings.get(at.id) ?? null) : null,
      district: at.type === "record" || at.type === "list" ? (w.plots.get(at.kind) ?? null) : null,
      districts: at.type === "place" ? at.kinds.flatMap((kind) => (w.plots.has(kind) ? [w.plots.get(kind)!] : [])) : [],
      all: [...w.plots.values()],
    });
    /**
     * WHERE EACH VIEW AND EACH DISTRICT'S NAME STANDS (`placeSigns`): a view
     * of one kind on its district, its post coming down onto its ground, the
     * rest on the plaza at the city's back edge, a record's own page on its
     * building; each district's name beside it or under it. And the box
     * around all of it, which the city's camera fits.
     *
     * PLACED ON THE SCREEN AS THE CAMERA WILL HAVE IT. Names and boards are a
     * size on the screen, so the picture is carried through the camera the
     * level is headed for (`cam`, against the view's own zoom; none at rest)
     * and placed there, in the screen's own pixels, then carried back: the
     * place a move heads for and the place read again once it has arrived
     * are one answer, never a second that the boards then jump to.
     *
     * AND ONCE. The same city, the same window and the same views place the
     * same way: kept, and carried along a pan (a pan moves the camera, not
     * the city) until what is placed changes or the pan has gone far enough
     * to change what is in sight.
     */
    let slots = new Map<string, Point>();
    let posts = new Map<string, number>();
    let scales = new Map<string, number>();
    let names = new Map<string, Box>();
    /** The city and every view standing in it, as last read: what the city's camera fits. */
    let whole: Box | null = null;
    let kept: { key: string; body: string; origin: Point; placed: ReturnType<typeof placeSigns> } | null = null;
    /** Whether a board or a name placed round what was held stands on one of them. */
    const standsOnHeld = (placed: ReturnType<typeof placeSigns>, holds: ReadonlySet<string>, width: number): boolean => {
      const across = (a: Box, b: Box) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
      const cardOf = (key: string, foot: Point): Box => {
        const w = width * (placed.scales.get(key) ?? 1);
        const h = w / BOARD_ASPECT;
        return { x: foot.x - w / 2, y: foot.y - h, width: w, height: h };
      };
      const all = [...[...placed.feet].map(([key, foot]) => ({ key, box: cardOf(key, foot) })), ...[...placed.names].map(([kind, box]) => ({ key: `name:${kind}`, box }))];
      const standing = all.filter((one) => holds.has(one.key));
      // And held where a settle stopped half-way, one held on another: never kept so.
      if (heldHalfWay && standing.some((one, at) => standing.some((other, then) => then > at && across(one.box, other.box)))) return true;
      return all.some((one) => !holds.has(one.key) && standing.some((other) => across(one.box, other.box)));
    };
    /** What nothing of the city's is drawn under at rest: the bar, the page beside the city, the level control. */
    const keptOutNow = (): Box[] => {
      const view = state.current.view;
      const plane = sheet.current;
      const dockRect = rectIn(fab.current?.querySelector("[data-graview-one-face-dock]"));
      return [
        { x: 0, y: 0, width: view.width, height: view.top ?? 0 },
        ...(plane && altitude > 0.5 && altitude < 1.5 ? [boxOf(rectIn(plane))] : []),
        ...(dockRect && dockRect.width > 0 ? [boxOf(dockRect)] : []),
      ];
    };
    /** A window too small for a board beside every district: a phone, or one turned on its side. */
    const cramped = () => state.current.view.width <= PHONE || state.current.view.height <= 600;
    /**
     * `held`: every board's foot and name's box where the last frame drew
     * them, carried into the picture as it is laid out now — a pan let go
     * of. Where the pan changed nothing but what is in sight, they stay
     * there, and only what had no place is placed round them.
     */
    const standAll = (w: World, zoomNow: number, cam: Live, bounds: Box | undefined, lvl: number, held?: { readonly slots: ReadonlyMap<string, Point>; readonly names: ReadonlyMap<string, Box>; readonly scales: ReadonlyMap<string, number> }): ReadonlySet<string> => {
      /** What was held where it stood: boards by key, names by kind. */
      const holds = new Set<string>();
      const view = state.current.view;
      const onScreen = (box: Box): Box => ({ x: box.x * cam.s + cam.x, y: box.y * cam.s + cam.y, width: box.width * cam.s, height: box.height * cam.s });
      const tiles = new Map([...w.plots].map(([kind, box]) => [kind, onScreen(box)] as const));
      const city = unionOf([...tiles.values()]);
      const origin = city ? { x: city.x, y: city.y } : { x: 0, y: 0 };
      // A size on the screen at most, and on a small window at least: what it says is read.
      const natural = boardWidthFor(view) * zoomNow * cam.s;
      const width = Math.max(Math.min(natural, boardMost(view, state.current.where, zoomNow * cam.s)), boardLeast(view));
      const k = width / Math.max(1e-6, natural);
      const sizes = new Map<string, { width: number; height: number }>();
      for (const [kind, el] of tagEls.current) {
        if (!tiles.has(kind) || el.offsetWidth === 0) continue;
        sizes.set(kind, { width: el.offsetWidth, height: el.offsetHeight });
      }
      const signs = state.current.boards.map((board) => ({
        key: board.key,
        kind: onADistrict(board.where.type === "record" ? board.where.kind : signKindOf(board.where)),
        building: board.where.type === "record" && w.buildings.has(board.where.id) ? onScreen(w.buildings.get(board.where.id)!) : null,
        // Beside a page, where the city's side is narrow, the app's views stand before the kinds' own lists: a view whose district is in sight keeps its board. Under the page too, so a move from it to Nearby carries each board from a place in the same order, never a leap halfway.
        first: lvl !== CITY && board.where.type === "place",
      }));
      const reserved = footNow().now.map((box) => ({ x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 }));
      const round = (n: number) => Math.round(n / 2) * 2;
      const rel = (box: Box) => [round(box.x - origin.x), round(box.y - origin.y), round(box.width), round(box.height)];
      // A district's "+n" keeps its size on the screen as the picture zooms (`wordOnScreen`); a building grows with it.
      const buildingsOnScreen = [...w.buildings].map(([key, box]) => (key.startsWith(REST_KEY) ? wordOnScreen(cam, box) : onScreen(box)));
      const restsOnScreen = [...w.buildings].filter(([key]) => key.startsWith(REST_KEY)).map(([, box]) => wordOnScreen(cam, box));
      // What decides the placing, the city's own lattice taken from where it stands: a pan of fewer than 24 pixels places nothing again.
      /*
       * What a pan leaves as it was — the level, the window, the boards'
       * size, the districts, the names and the views — beside where the city
       * stands against what the window shows and keeps clear, which it moves.
       */
      const body = JSON.stringify([lvl, view.width, view.height, round(width), [...tiles.keys()], buildingsOnScreen.length, [...sizes].map(([kind, size]) => [kind, size.width, size.height]), signs.map((one) => [one.key, one.kind, one.building !== null])]);
      const key = JSON.stringify([lvl, view.width, view.height, round(width), [...tiles].map(([kind, box]) => [kind, ...rel(box)]), buildingsOnScreen.length, buildingsOnScreen.reduce((sum, box) => sum + rel(box)[0]! + rel(box)[1]! * 3, 0), [...sizes].map(([kind, size]) => [kind, size.width, size.height]), signs.map((one) => [one.key, one.kind, one.building ? rel(one.building) : null]), bounds ? [Math.round((bounds.x - origin.x) / 24), Math.round((bounds.y - origin.y) / 24), Math.round(bounds.width / 24), Math.round(bounds.height / 24)] : null, reserved.map((box) => rel(box).map((n) => Math.round(n / 12)))]);
      /*
       * A PAN LET GO OF PLACES NOTHING AGAIN (Graview HQ
       * feature:f-one-face-pan-stops-still): the same city, the same window
       * and the same views, only panned against what the window shows. What
       * is seen stays where the last frame drew it; one the pan took out of
       * the window or under the bar, the page or the control is placed
       * again, as is a board or a name with no place yet.
       */
      const holding = held && kept && kept.key !== key && kept.body === body;
      /*
       * Only what is seen is held: one the pan took out of the window, or
       * under the bar, the page or the control, is not drawn, and is placed
       * again — coming up where it lands — as it was before a pan held
       * anything.
       */
      const out = keptOutNow();
      const win = { x: 0, y: 0, width: view.width, height: view.height };
      const across = (a: Box, b: Box) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
      const seenAt = (box: Box) => across(box, win) && !out.some((k) => across(box, k));
      /*
       * A NAME IS HELD ONLY WHOLE (Graview HQ feature:f-nearby-pans-past-the-flyout).
       * A name stands inside the city's side when it is placed, beside its
       * district or as near it as that side allows; a pan carries it with the
       * city. One the pan left cut by the window's edge ("EVENTS 20" half off
       * the left) was held there, its district panned into the middle and its
       * name left behind at the edge: it is placed again, beside its district.
       * Beside the page only: a small window's City pans, and there a name
       * may stand past the edge, held as the pan left it.
       */
      const wholeAt = (box: Box) => box.x >= win.x && box.y >= win.y && box.x + box.width <= win.x + win.width && box.y + box.height <= win.y + win.height && !out.some((k) => across(box, k));
      const heldFeet = new Map<string, Point>();
      const heldNames = new Map<string, Box>();
      if (holding) {
        for (const [one, p] of held.slots) {
          const foot = project(cam, p);
          const scale = held.scales.get(one) ?? 1;
          const cardWidth = width * scale;
          if (one === state.current.current || seenAt({ x: foot.x - cardWidth / 2, y: foot.y - (cardWidth / BOARD_ASPECT), width: cardWidth, height: cardWidth / BOARD_ASPECT })) heldFeet.set(one, foot);
        }
        for (const [kind, b] of held.names) {
          const box = { ...project(cam, b), width: b.width * cam.s, height: b.height * cam.s };
          if (lvl === PANEL ? wholeAt(box) : seenAt(box)) heldNames.set(kind, box);
        }
        for (const one of heldFeet.keys()) holds.add(one);
        for (const kind of heldNames.keys()) holds.add(`name:${kind}`);
      }
      let placed: ReturnType<typeof placeSigns>;
      let shift = { x: 0, y: 0 };
      if (kept && kept.key === key) {
        placed = kept.placed;
        shift = { x: origin.x - kept.origin.x, y: origin.y - kept.origin.y };
      } else {
        const asked: Parameters<typeof placeSigns>[0] = {
          tiles,
          buildings: buildingsOnScreen,
          names: sizes,
          words: restsOnScreen,
          signs,
          board: { width, height: width / BOARD_ASPECT, post: SIGN_POST * zoomNow * cam.s * k, gap: SIGN_GAP * zoomNow * cam.s * k },
          ...(bounds ? { bounds } : {}),
          // Nor under what stands at the foot: the control, the legend over it and the timeline.
          reserved,
          // Beside the page on a small window a board too small to read, or with no clear place on its district, is not drawn: the bar reaches every view.
          // Beside a page a board with no clear place on its district stands nowhere: the City stands every view, on a small window as high over its district as it takes (the City pans there).
          dropCovered: lvl === PANEL,
          // Beside a page on a desk a view's board may stand higher over its own district before it stands nowhere.
          reach: lvl === CITY ? (cramped() ? 30 : 16) : cramped() ? 12 : 24,
          // A board drawn smaller where it must; beside a page as small as its floor (`boardLeast`) before it stands nowhere.
          shrink: lvl === PANEL || !cramped(),
          ...(lvl === PANEL ? { least: boardLeast(view) } : {}),
          // Beside the page the plaza is behind the city: only the views that stand on a district stand there.
          plaza: lvl !== PANEL,
          // Beside a page (and under it, so a move to Nearby carries each name from a place found the same way) each district's name stands right after the views, before the kinds' lists, and beside its own district or nowhere.
          ...(lvl !== CITY ? { namesFirst: true, nameReach: NAME_REACH } : {}),
          // A name placed again for a district with none keeps every view's board where one is owed (a desk), and comes before them where none is (a small window).
          ...(lvl !== CITY ? { viewsOwed: !cramped() } : {}),
        };
        placed = holding ? placeSigns({ ...asked, held: { feet: heldFeet, posts: new Map([...posts].map(([one, length]) => [one, length * cam.s] as const)), scales: held.scales, names: heldNames } }) : placeSigns(asked);
        /*
         * HELD, NOTHING PLACED ON IT. Placed round what stands, one that came
         * into sight may find no clear room and take the place that covers
         * least — on a board or a name that stands. Neither one control over
         * another nor a view with no board (kept so, it stood nowhere until
         * the window or the level changed): the city is placed afresh, as it
         * was before a pan held anything, and everything goes there from
         * where the last frame drew it. The page says so, for a reader of it.
         */
        if (holding && standsOnHeld(placed, holds, width)) {
          placed = placeSigns(asked);
          holds.clear();
          box.current?.setAttribute("data-graview-placed-afresh-after-a-pan", String(Number(box.current.getAttribute("data-graview-placed-afresh-after-a-pan") ?? 0) + 1));
        }
        kept = { key, body, origin, placed };
      }
      // Back into the picture's own pixels, as the view lays it out now.
      const back = (p: Point): Point => ({ x: (p.x + shift.x - cam.x) / cam.s, y: (p.y + shift.y - cam.y) / cam.s });
      const backBox = (box: Box): Box => ({ ...back(box), width: box.width / cam.s, height: box.height / cam.s });
      const next = new Map([...placed.feet].map(([one, foot]) => [one, back(foot)] as const));
      // A record's page whose building is not drawn stands where its district is.
      for (const board of state.current.boards) {
        if (next.has(board.key) || board.where.type !== "record") continue;
        const at = footOf(board.where, placeIn(board.where, w));
        if (at) next.set(board.key, at);
      }
      slots = next;
      posts = new Map([...placed.posts].map(([one, length]) => [one, length / cam.s] as const));
      scales = new Map(placed.scales);
      names = new Map([...placed.names].map(([kind, box]) => [kind, backBox(box)] as const));
      whole = placed.whole ? backBox(placed.whole) : null;
      return holds;
    };

    /*
     * WHAT STANDS AT THE FOOT: the control, the legend over it when it is
     * open, and the timeline beside them — each its own rect, read in the
     * frame that uses it. `now` is where they are this frame (a phone's
     * control rides on the sheet at Nearby); `rest` is where they stand at
     * the window's foot, which is where they are at the City.
     */
    const footNow = (): { readonly now: readonly Box[]; readonly rest: readonly Box[]; readonly key: string } => {
      const holder = fab.current;
      if (!holder) return { now: [], rest: [], key: "" };
      const bottom = rectIn(holder).bottom;
      const height = state.current.view.height;
      const now = [holder.querySelector("[data-graview-one-face-dock]"), holder.querySelector("[data-graview-past-slot] > *")].flatMap((el) => {
        const r = rectIn(el);
        return r && r.width > 0 && r.height > 0 ? [boxOf(r)] : [];
      });
      // At rest the region stands 16 pixels off the window's foot: each rect where it would be there.
      const rest = now.map((box) => ({ ...box, y: height - 16 - (bottom - box.y) }));
      // What changes the fit: the control and the legend over it (the first rect). The timeline's width follows the window's, and a resize refits on its own.
      const dock = rest[0];
      return { now, rest, key: dock ? `${Math.round(dock.x)},${Math.round(dock.y)},${Math.round(dock.width)},${Math.round(dock.height)}` : "" };
    };
    /** The part of the window the City is seen in, at rest there: under the bar, over what stands at the foot. */
    const cityShown = (): Box => {
      const view = state.current.view;
      const top = (view.top ?? 0) + 12;
      const foot = Math.min(view.height, ...footNow().rest.map((box) => box.y)) - 12;
      return { x: 12, y: top, width: view.width - 24, height: Math.max(1, foot - top) };
    };
    /** And the part it is seen in beside the page, at Nearby: left of the panel on a desk, over the sheet on a phone. */
    const nearbyShown = (): Box => {
      const view = state.current.view;
      const panel = panelBox(view);
      const top = (view.top ?? 0) + 8;
      // On a phone the control rides above the sheet at Nearby: the city is seen above both.
      if (view.width <= PHONE) return { x: 8, y: top, width: view.width - 16, height: Math.max(1, panel.y - footRoom() - 8 - top) };
      return { x: 8, y: top, width: Math.max(1, panel.x - 16), height: Math.max(1, view.height - 8 - top) };
    };
    /** What everything is placed inside, at a level: at the City on a small window, nothing — the City pans there rather than shrink its words past reading. */
    const shownAt = (lvl: number): Box | undefined => (lvl === CITY ? (cramped() ? undefined : cityShown()) : lvl === PANEL ? nearbyShown() : undefined);
    /** Placed for where a move ends, through the camera it ends at: the same answer as read again there. */
    const placeFor = (lvl: number, to: Live, zoomNow: number) => {
      if (lvl === PAGE) return;
      standAll(world, zoomNow, to, shownAt(lvl), lvl);
    };
    /** The city's side of the window at Nearby: beside the panel above what stands at the foot, or above a phone's sheet and the control riding on it. */
    const nearbySide = (): Box => {
      const view = state.current.view;
      const bar = view.top ?? 0;
      const panel = panelBox(view);
      const dock = footNow().rest[0];
      return view.width <= PHONE ? { x: 0, y: bar, width: view.width, height: Math.max(1, panel.y - bar - footRoom()) } : { x: 0, y: bar, width: panel.x, height: Math.max(1, (dock ? dock.y : view.height) - bar) };
    };
    /*
     * A HAND PANS THE CITY INTO THAT SIDE (Graview HQ
     * feature:f-nearby-pans-past-the-flyout). The page beside the city stands
     * over the Scene without taking room from it, so the Scene's camera
     * reached as if the whole window were the city's: a district under the
     * page could not be panned out from under it. At Nearby the Scene is told
     * the part the page, the bar and the control leave, in the window's
     * terms; at the City and the page, nothing, and it reaches as it did.
     */
    seenPartOf.current = () => {
      if (rest !== PANEL) return null;
      return inWindow(nearbySide());
    };
    /** How much of the window above a phone's sheet the control and the legend keep, at Nearby. */
    const footRoom = (): number => {
      const dock = rectIn(fab.current?.querySelector("[data-graview-one-face-dock]"));
      return dock ? dock.height + 24 : 72;
    };

    /** The place the page stands on, in the picture. */
    const anchorIn = (at: PageWhere, w: World): Point | null =>
      anchorOf(at, {
        building: at.type === "record" ? (w.buildings.get(at.id) ?? null) : null,
        district: at.type === "record" || at.type === "list" ? (w.plots.get(at.kind) ?? null) : null,
        districts: at.type === "place" ? at.kinds.flatMap((kind) => (w.plots.has(kind) ? [w.plots.get(kind)!] : [])) : [],
        all: [...w.plots.values()],
      });

    /** The camera a level asks for, against the view's own: how much closer than now, and the place where that level aims it. */
    const cameraFor = (lvl: number, anchor: Point, zoomNow: number): Live => {
      const now = state.current;
      const zooms = zoomsOf(now.where, now.view);
      const s = zooms[lvl]! / zoomNow;
      if (lvl === CITY) {
        /*
         * THE CITY AT ITS OWN FIT (zoom 1: the Scene's, with room kept under
         * each name for its views and at the top for the plaza), its middle
         * and the plaza above it in the middle of what the bar and the
         * control at the foot leave. Worked out once, before the move, and
         * held: the camera goes straight there and stops.
         */
        if (whole) {
          /*
           * The names are a size on the screen: at the City they take less of
           * the picture than where it was read. Placed again for the City's
           * own scale, and fitted again, until the two agree.
           */
          let fitted = fitBeside(whole, now.view, footNow().rest, 20, s);
          for (let again = 0; again < 2; again++) {
            standAll(world, zoomNow, fitted, undefined, CITY);
            if (!whole) break;
            fitted = fitBeside(whole, now.view, footNow().rest, 20, s);
          }
          if (!whole) return fitted;
          // Never past what the camera can be written at: a fit below its reach was painted, then put back up when written — an overshoot.
          const least = (camera.current?.range.min ?? 0) / zoomNow;
          if (fitted.s >= least) return fitted;
          /*
           * AS FAR OUT AS THE CAMERA GOES, AND EVERYTHING INSIDE WHAT IT SHOWS
           * from there: the city in the middle of the window's part for it,
           * and the names and views placed again inside that part — closer
           * together, rather than past the window's edge (a phone's City).
           */
          const city = unionOf([...world.plots.values()]) ?? whole;
          const area = cityShown();
          const at = cameraPutting(middle(city), middle(area), least);
          standAll(world, zoomNow, at, shownAt(CITY), CITY);
          return at;
        }
      }
      /*
       * THE HOME BESIDE THE CITY: the city framed in the part the page leaves
       * it — left of the panel on a desk, over the sheet on a phone — never
       * the whole window, where the districts nearest the page stood behind it.
       *
       * AND READ AT A SIZE (Graview HQ feature:f-one-face-home-nearby-reads-at-size):
       * never further out than `homeReadableZoom`. Where the whole city
       * stands beside the page at that zoom or closer, it is framed whole;
       * where it does not, the districts the home's views show are framed,
       * and the rest of the city is a pan away. Fitted whole at any zoom the
       * camera reaches, a rich app's plots were drawn at three fifths of a
       * record page's, and its boards could not be read.
       */
      if (lvl === PANEL && (now.where.type === "home" || now.where.type === "overview")) {
        const city = unionOf([...world.plots.values()]);
        if (city) {
          const shown = nearbyShown();
          const fit = fitCamera(city, shown, 16, s);
          const least = Math.max(homeReadableZoom(now.view), camera.current?.range.min ?? 0) / zoomNow;
          // Said on the city, for a reader of the page: whether the whole city stands beside the page here.
          box.current?.toggleAttribute("data-graview-nearby-holds-the-city", fit.s >= least);
          if (fit.s >= least) return fit;
          // The districts the home's views show, in the order the page shows them.
          const kinds = [...new Set(markedOnPage().flatMap((id) => {
            const kind = store.graph.getNode(id)?.kind as string | undefined;
            return kind ? [kind] : [];
          }))];
          const plots = kinds.flatMap((kind) => {
            const plot = world.plots.get(kind);
            return plot ? [plot] : [];
          });
          // As many of them as stand beside the page together at the least zoom: the first the page shows first.
          const what = framedTogether(plots, shown, least);
          // A page that shows no records: the city's middle in the middle of its side, the rest a pan away.
          if (!what) return cameraPutting(middle(city), middle(shown), least);
          /*
           * THE CITY AS NEAR THE MIDDLE OF ITS SIDE AS ITS VIEWS' DISTRICTS
           * LET IT, they in the side whole: at the zoom that fits them where
           * they fit closer (never closer than the home's Nearby), else at the
           * least. Fitted on them alone, the city stood off to one side of a
           * narrow strip with room to come to its middle.
           */
          const close = fitCamera(what, shown, 16, s);
          const held = cameraPutting(middle(city), middle(shown), Math.max(close.s, least));
          const lo = project(held, { x: what.x, y: what.y });
          const hi = project(held, { x: what.x + what.width, y: what.y + what.height });
          const shift = (low: number, high: number, from: number, to: number) => (low < from ? from - low : high > to ? to - high : 0);
          // Kept a little off the side's edge, as the fit is: never so far in that the city could come nearer the middle than it does.
          const keep = HOME_EDGE;
          return { s: held.s, x: held.x + shift(lo.x, hi.x, shown.x + keep, shown.x + shown.width - keep), y: held.y + shift(lo.y, hi.y, shown.y + keep, shown.y + shown.height - keep) };
        }
      }
      if (lvl === CITY || now.where.type === "home" || now.where.type === "overview") {
        const city = unionOf([...world.plots.values()]);
        const middleOfCity = city ? middle(city) : anchor;
        return cameraPutting(middleOfCity, aimAt(CITY, now.view), s);
      }
      if (lvl === PANEL && now.where.type === "record") {
        const framed = nearbyFraming(now.where.id, anchor, s, zoomNow);
        nearbyZoom = zoomNow * framed.s;
        return framed;
      }
      if (lvl === PANEL) nearbyZoom = null;
      return cameraPutting(anchor, aimAt(lvl === PAGE ? PANEL : lvl, now.view, footRoom()), s);
    };

    /** Start a move of the camera to a level. */
    /*
     * THE CAMERA WRITTEN, THE PICTURE'S PIXELS ARE NEW: the Scene lays the
     * city out again at the zoom written, and what stood where the move
     * ended — through the camera it ended at — stands there in the new
     * pixels: carried over at once, so the frame after the move draws every
     * board and name where the frame before did.
     */
    const rebase = (to: Live) => {
      const at = (p: Point): Point => project(to, p);
      const box = (b: Box): Box => ({ ...at(b), width: b.width * to.s, height: b.height * to.s });
      slots = new Map([...slots].map(([key, p]) => [key, at(p)] as const));
      posts = new Map([...posts].map(([key, length]) => [key, length * to.s] as const));
      names = new Map([...names].map(([key, b]) => [key, box(b)] as const));
      whole = whole ? box(whole) : null;
      settle = null;
      drawnThrough = null;
      handReadAt = -Infinity;
      world = { plots: new Map([...world.plots].map(([key, b]) => [key, box(b)] as const)), buildings: new Map([...world.buildings].map(([key, b]) => [key, key.startsWith(REST_KEY) ? wordOnScreen(to, b) : box(b)] as const)) };
    };
    const moveTo = (cam: SceneCamera, toLevel: number, anchor: Point, now: number, arm = true) => {
      regrow = false;
      reframeArmed = arm && toLevel === PANEL && state.current.where.type === "record";
      const from = painted;
      /*
       * A PAGE CHOSEN AT REST LEAVES FROM WHERE ITS BOARD STANDS THERE. A
       * building pressed at the City makes its record the page, and that page's
       * board was placed nowhere yet: it would have started from where it will
       * stand beside the page, forty pixels from the building pressed. Placed
       * first where the camera rests, so the move carries it from there.
       */
      // Where everything is drawn now is where it moves from: the page's own board, placed only now, joins them from where it stands at rest.
      const namesFrom = drawnNames(now);
      const slotsFrom = drawnSlots(now);
      const scalesFrom = drawnScales(now);
      const own = state.current.current;
      if (rest !== PAGE && !move && !slots.has(own) && level(painted)) {
        standAll(world, cam.zoom(), LEVEL_LIVE, shownAt(rest), rest);
        const at = slots.get(own);
        if (at) slotsFrom.set(own, at);
      }
      settle = null;
      const to = cameraFor(toLevel, anchor, cam.zoom());
      placeFor(toLevel, to, cam.zoom());
      const fromAltitude = altitude;
      if (state.current.lessMotion) {
        cam.liveTo(to);
        painted = to;
        altitude = toLevel;
        rest = toLevel;
        cityFoot = "";
        cam.commit();
        rebaseNext = to;
        committedAt = performance.now();
        ownZoom = cam.zoom();
        return;
      }
      move = {
        from,
        to,
        fromAltitude,
        toAltitude: toLevel,
        about: anchor,
        start: now,
        foot: footNow().key,
        names: namesFrom,
        slots: slotsFrom,
        scales: scalesFrom,
        done: () => {
          rest = toLevel;
          altitude = toLevel;
          cityFoot = "";
          cam.commit();
          rebaseNext = to;
          committedAt = performance.now();
          ownZoom = null;
        },
      };
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      /*
       * A STALL IS NOT A LEAP. A move is clocked by the wall, and a frame the
       * page could not draw (a chosen page's route drawn in one long task)
       * left the next to catch the whole stall up at once: the page leapt a
       * third of its way. A gap past 34 ms is taken out of the move's clock,
       * so the move slows through it rather than jumps.
       */
      if (lastTick > 0 && now - lastTick > 34) {
        // And a settle after a re-read the same way: on a slow machine it goes over as many frames as on a quick one.
        const lost = now - lastTick - 1000 / 60;
        if (move) move.start += lost;
        if (settle) settle.start += lost;
        /*
         * And the moment the hand has been off the city: a stall is no time
         * the hand was seen off it. A finger put down in a stall reaches the
         * page only after the frame that ends it, so counted, a pinch let go
         * of and a pan begun straight after (on a slow phone, as the zoom is
         * laid out) had been "off a moment" before the pan's finger was
         * heard: the zoom was placed for under it, and every board slid off
         * its district as the ground began to move (one-face's
         * `duringAPinchThatPansEveryBoardAndNameStaysFastenedToItsDistrictEveryFrame`,
         * "a pinch let go of, and a pan straight after", under GRAVIEW_SLOW=4).
         * One frame counts as half the moment at most, so no single stall
         * lets go, and a machine whose every frame is slow lets go as soon.
         */
        handAt += Math.max(0, now - lastTick - LET_GO_MS / 2);
      }
      calmRun = lastTick > 0 && now - lastTick < 50 ? calmRun + 1 : 0;
      lastTick = now;
      if (rebaseNext) {
        rebase(rebaseNext);
        rebaseNext = null;
      }
      const holder = box.current;
      const plane = sheet.current;
      const cam = camera.current;
      if (!holder || !plane || !cam) return;
      const at = state.current;
      const asking = motion.current;

      /*
       * WHILE THE PAGE IS READ the Scene is not drawn at all: no room, no
       * scroll, no pointer, no keyboard. Asked out, it is drawn a frame
       * before anything moves, laid out, and the camera aimed out of sight
       * where stepping out begins; only then does the page move.
       */
      const drawn = at.out || rest !== PAGE || move !== null || asking.scrubbing || altitude > 0.001;
      if (!drawn) {
        if (holder.style.display !== "none") {
          holder.style.display = "none";
          holder.style.visibility = "hidden";
          plane.style.transform = "";
          plane.style.opacity = "";
          plane.style.borderRadius = "";
          // A full page's room above and below again: the shell's own (the gutter the frame sets itself).
          plane.style.removeProperty("--graview-frame-top");
          plane.style.removeProperty("--graview-frame-foot");
          draw([], 0);
        }
        return;
      }
      if (holder.style.display === "none") {
        holder.style.display = "block";
        return;
      }

      /* THE CAMERA AS IT IS: a move between stops painted now, or the view's own. */
      const live = cam.live();
      const between = !level(live);
      // Settling: a move written into the view not yet laid out, or written too recently for a new one to be painted safely.
      const settling = cam.moving() && !between;
      // Written too recently for a new move to be painted safely: the Scene settles what is painted a beat after a commit.
      const calm = now - committedAt >= QUIET_MS;
      if (between) {
        /*
         * A HAND ON THE CITY MID-SETTLE: what was going over to a new place
         * stops where it is drawn, fastened to the ground the hand moves —
         * a settle carried on under a pan slid every board and name across
         * the ground while the hand had it (Graview HQ
         * feature:f-one-face-pinch-and-pan-together-holds). The pan let go
         * of holds them there, as any pan does — unless, stopped half-way
         * between two placings, two stand on each other: then the city is
         * placed afresh, each going on from where it is drawn.
         */
        if (!move && !asking.scrubbing && settle && now - settle.start < SETTLE_MS) {
          slots = drawnSlots(now);
          names = drawnNames(now);
          scales = drawnScales(now);
          settle = null;
          heldHalfWay = true;
        }
        /*
         * THE CITY LAID OUT AGAIN UNDER THE HAND. On a slow machine the view
         * takes a let-go zoom or pan after the next gesture has begun — a
         * second turn of a pinch, a pan straight after one — and the city is
         * laid out anew beneath the hand's offset. Drawn on through the city
         * as last read, a line's end stood off its building and every board
         * off its district until the hand let go (one-face's
         * `atNearbyAPinchOverTheCityZoomsItAndThePanelAndTheLevelStay` and
         * `duringAPinchThatPansEveryBoardAndNameStaysFastenedToItsDistrictEveryFrame`,
         * under GRAVIEW_SLOW=4). Read again through the camera painted now,
         * and what was drawn carried by what the districts say moved; a zoom
         * among it is placed for once the hand is off, as any hand's zoom is.
         */
        const laid = laidOut(holder);
        if (!move && !asking.scrubbing && world.plots.size > 0 && laid !== laidAt) {
          const before = world;
          world = beneath(readWorld(holder), live);
          laidAt = laid;
          const carry = carriedBetween(before.plots, world.plots);
          if (carry) {
            slots = carriedThrough(carry, drawnSlots(now));
            names = carriedThrough(carry, drawnNames(now));
            scales = drawnScales(now);
            posts = new Map([...posts].map(([one, length]) => [one, length * carry.s] as const));
            whole = whole ? { ...project(carry, whole), width: whole.width * carry.s, height: whole.height * carry.s } : null;
            settle = null;
            if (Math.abs(carry.s - 1) >= 1e-3) regrow = true;
          }
        }
        painted = live;
        drawnThrough = live;
      }
      else if (!settling) {
        painted = LEVEL_LIVE;
        /*
         * THE CITY READ AGAIN ONLY WHEN IT MAY HAVE MOVED: a camera written,
         * the window, the views or what stands at the foot changed, or a while gone by (a record added
         * lays its district out again) — never every frame of a page at rest.
         */
        const readKey = `${at.view.width}x${at.view.height}|${at.boards.length}|${at.current}|${zoomNowOf(cam)}|${holder.querySelector(".graview-plots > g")?.getAttribute("transform") ?? ""}|${footNow().key}`;
        // An empty city is read again every frame until it has laid out; a pan moves the city's own transform, which is in the key.
        /*
         * NEVER PLACED AGAIN FOR WHERE A MOVE LEFT. The first frame of a move
         * paints the camera it starts from, which is a level's: read again
         * there (a slow machine's frame long past the half-second), the
         * level being left was placed again over the one headed for, without
         * the part beside the page it is placed inside — and the names, slid
         * along to stay in it, leapt sideways. Under way, the city is placed
         * only for where the move ends.
         */
        if (world.plots.size === 0 || (!move && (readKey !== lastReadKey || committedAt > lastRead || now - lastRead > 500))) {
          const before = world;
          world = readWorld(holder);
          laidAt = laidOut(holder);
          if (move) placeFor(move.toAltitude, move.to, cam.zoom());
          else {
            /*
             * LETTING GO OF A PAN, NOTHING MOVES (Graview HQ
             * feature:f-one-face-pan-stops-still). What was drawn was placed
             * in the picture's pixels as last read; a pan or a zoom written
             * into the view since (the hand's, let go of; a drag begun on a
             * board, a scroll) has laid the city out again elsewhere, and
             * the old numbers drawn now stood where the pan began — every
             * board and name snapped back and slid over. Carried by what
             * the districts say moved, they stand where the last frame drew
             * them, and settle from there.
             */
            // Where the districts disagree (one grew under a record added as the hand panned), the camera the last frame drew through says it.
            const carry = carriedBetween(before.plots, world.plots) ?? drawnThrough;
            const drawnBefore = carry ? { slots: carriedThrough(carry, drawnSlots(now)), names: carriedThrough(carry, drawnNames(now)), scales: drawnScales(now) } : { slots: drawnSlots(now), names: drawnNames(now), scales: drawnScales(now) };
            // At the City everything stands inside what the camera shows; the camera was fitted to it.
            // A pan, not a zoom: a name is a size on the screen, and at another zoom it is placed again for it.
            /*
             * A HAND'S PAN, not the city moved another way: the Scene's hand
             * painted between stops (`drawnThrough`), or this face's layers
             * panned the view. After a level move the face rebased onto its
             * own camera, and the city settling a pixel or two from it after
             * is placed fresh for the level, as it always was.
             */
            const byHand = drawnThrough !== null || nudged.current || now - handReadAt < LET_GO_MS;
            if (drawnThrough !== null || nudged.current) handReadAt = now;
            nudged.current = false;
            // A hand that writes each move into the view (a drag begun on a sign) is a hand on the city too.
            if (byHand) handAt = now;
            const panned = byHand && carry !== null && carry !== LEVEL_LIVE && Math.abs(carry.s - 1) < 1e-3;
            /*
             * What is held is where each stands, not where a settle caught part
             * way had it: two boards half-way between two placings may stand on
             * each other, and held there they would stay so. A settle a hand
             * came on in the middle of stopped where it was drawn: held there,
             * unless two stand on each other (`heldHalfWay`).
             */
            /*
             * A HAND'S ZOOM WRITTEN WHILE THE HAND IS STILL ON (Graview HQ
             * feature:f-one-face-pinch-and-pan-together-holds): a pinch a
             * beat still, a wheel's zoom with a pan straight after, two
             * fingers let go of and one put down again. Placed again for the
             * new zoom there and then, the boards and names went off over a
             * settle while the hand moved the ground on under them. Carried
             * by the zoom instead — where the last frame drew them, fastened
             * to the ground — and placed again for the zoom only once the
             * hand has been off the city a moment (`regrow`); a zoom written
             * before that is carried the same.
             */
            if (byHand && carry !== null && carry !== LEVEL_LIVE && (!panned || regrow)) {
              slots = new Map(drawnBefore.slots);
              names = new Map(drawnBefore.names);
              scales = new Map(drawnBefore.scales);
              posts = new Map([...posts].map(([one, length]) => [one, length * carry.s] as const));
              whole = whole ? { ...project(carry, whole), width: whole.width * carry.s, height: whole.height * carry.s } : null;
              settle = null;
              regrow = true;
            } else {
              const goals = { slots: carriedThrough(carry ?? LEVEL_LIVE, slots), names: carriedThrough(carry ?? LEVEL_LIVE, names), scales: new Map(scales) };
              const holds = standAll(world, cam.zoom(), LEVEL_LIVE, shownAt(rest), rest, panned ? goals : undefined);
              // What a pan let go of put away and placed again comes up where it lands, as one placed for the first time does: it was not seen where it stood.
              const from = panned && holds.size > 0 ? { slots: new Map([...drawnBefore.slots].filter(([one]) => holds.has(one))), names: new Map([...drawnBefore.names].filter(([kind]) => holds.has(`name:${kind}`))), scales: drawnBefore.scales } : drawnBefore;
              settle = { ...from, start: now };
              regrow = false;
            }
            heldHalfWay = false;
            drawnThrough = null;
          }
          lastRead = now;
          lastReadKey = readKey;
        }
      }
      /*
       * A NEW PAGE'S BOARD IS PLACED THE FRAME IT IS DRAWN. Chosen by Find, a
       * link or a building, the page is its own board until it moves — and
       * with no place yet it stood a frame on its district's middle, then on
       * its board: a jump before the move began. Placed at once, where the
       * camera rests.
       */
      /*
       * THE HAND OFF THE CITY A MOMENT, a zoom it wrote is placed for: each
       * board and name goes from where it is drawn to where it stands at the
       * new zoom, as a zoom let go of always did — once nothing is moving
       * the ground under them. A finger down is a hand on the city, moving
       * it or not yet: a pan put down straight after a pinch is let go of
       * moves no ground until the browser has seen it move past a touch's
       * slop, and on a slow phone that was past the moment, so the zoom was
       * placed for under the finger and the boards slid off their districts
       * as the pan began (one-face's
       * `duringAPinchThatPansEveryBoardAndNameStaysFastenedToItsDistrictEveryFrame`,
       * "a pinch let go of, and a pan straight after", under GRAVIEW_SLOW=4
       * on GitHub's runner).
       */
      if (between || settling || cam.pinching() || asking.held) handAt = now;
      if (regrow && world.plots.size > 0 && rest !== PAGE && !move && !asking.scrubbing && level(painted) && now - handAt >= LET_GO_MS) {
        regrow = false;
        settle = { slots: drawnSlots(now), names: drawnNames(now), scales: drawnScales(now), start: now };
        standAll(world, cam.zoom(), LEVEL_LIVE, shownAt(rest), rest);
      }
      if (world.plots.size > 0 && rest !== PAGE && !move && level(painted) && !slots.has(at.current) && placedFor !== at.current) {
        placedFor = at.current;
        standAll(world, cam.zoom(), LEVEL_LIVE, shownAt(rest), rest);
      }
      const anchor = world.plots.size > 0 ? anchorIn(at.where, world) : null;
      const zoomNow = settling && laidZoom !== null ? laidZoom : cam.zoom();
      if (!settling) laidZoom = zoomNow;
      const placeKey = `${keyOf(at.where)}|${at.view.width}x${at.view.height}`;

      /* At the page, the camera waits where stepping out begins: aimed for each place before anything moves. */
      let ready = rest !== PAGE || move !== null || asking.scrubbing;
      if (!ready && anchor && !settling) {
        // Painted, not written into the view: the move starts from it in this same frame, and only its end is written.
        const want = cameraFor(PAGE, anchor, zoomNow);
        if (Math.hypot(want.x - painted.x, want.y - painted.y) + Math.abs(want.s - painted.s) * 100 > 0.5) {
          cam.liveTo(want);
          painted = want;
        }
        ready = true;
      }

      /* WHAT IS ASKED: a level (Up, Down, a press), or a scrub of the altitude by a hand on the page. */
      if (ready && calm && anchor && asking.level !== null && !move && !settling && (placeKey === lastPlace || drawnSince(placeKey, now))) {
        const toLevel = asking.level;
        asking.level = null;
        // The level it rests at, asked again: back to that level's framing, if a hand has moved the camera from it.
        const offFraming = () => {
          const want = cameraFor(rest, anchor, zoomNow);
          return Math.hypot(want.x - painted.x, want.y - painted.y) + Math.abs(want.s - painted.s) * 100 > 2;
        };
        if (toLevel !== rest || placeKey !== lastPlace || (rest !== PAGE && offFraming())) moveTo(cam, toLevel, anchor, now);
        lastPlace = placeKey;
      }
      // A scrub ended another way (a press without a drag, a pointer canceled) leaves no place it left from behind.
      if (!asking.scrubbing) scrubbedFrom = null;
      if (ready && calm && anchor && asking.scrub !== 0 && !settling) {
        // As far as the hand has gone, but no more than a step a frame: a hand ahead of the camera is caught up with, never jumped to.
        const delta = Math.max(-0.12, Math.min(0.12, asking.scrub));
        asking.scrub -= delta;
        move = null;
        const target = Math.max(PAGE, Math.min(CITY, altitude + delta));
        // The cameras of the levels either side, the one rested at as it is (a pan the person made is kept).
        const lower = Math.floor(target);
        const upper = Math.min(CITY, lower + 1);
        // The level rested at is the camera as the person left it there — a pinch or a pan over the city beside the page kept — so the scrub leaves from where it is, never from a jump back to the framing.
        const camOf = (lvl: number) => (lvl === rest && rest !== PAGE ? (restCam ??= painted) : cameraFor(lvl, anchor, zoomNow));
        const placed = cameraBetween(camOf(lower), camOf(upper), anchor, target - lower);
        cam.liveTo(placed);
        painted = placed;
        altitude = target;
        handSince = now;
        asking.scrubbing = true;
        scrubbedFrom ??= placeKey;
      }
      if (asking.scrubbing && !asking.held && now - handSince > LET_GO_MS && !settling && calm) {
        asking.scrubbing = false;
        restCam = null;
        /*
         * SCRUBBED TO A LEVEL, THE PAGE IS AT HOME THERE. The place a scrub
         * leaves from, still the place when it settles, is the place it
         * settles at: said so, or the city read it as another place gone to
         * at the City and took it down to Nearby (`moveTo(…PANEL…)` below) —
         * the slider dragged from the Page up to the Map came back down to
         * Nearby 0.8 s after it rested, on any machine (one-face's
         * `draggingTheSliderScrubsTheLevels`, read once the face rests). A
         * place chosen while the scrub went on is still gone to as one.
         */
        if (scrubbedFrom === placeKey) lastPlace = placeKey;
        scrubbedFrom = null;
        if (anchor) moveTo(cam, restingLevel(altitude), anchor, now, false);
      }

      /* A VIEW'S RECORDS SAID AFTER NEARBY WAS FRAMED: framed again, the one camera moving there from where it is. */
      if (reframeAsked && !move && !asking.scrubbing && !settling && calm && anchor) {
        reframeAsked = false;
        if (rest === PANEL && at.where.type === "record" && framingKeyNow(at.where.id) !== framedKey) {
          reframeArmed = false;
          moveTo(cam, PANEL, anchor, now, false);
        }
      }

      /* A MOVE UNDER WAY: the camera set from how far it has got. */
      if (move) {
        /*
         * WHAT STANDS AT THE FOOT CHANGED UNDER WAY — the legend opens as the
         * level it is shown at is headed for — and the camera's end is
         * worked out again from it, in this frame: the fit and the aim read
         * the rects as they are, never as they were when the move began.
         */
        const foot = footNow().key;
        if (foot !== move.foot) {
          // From where the camera is painted now, toward the new end: never a jump in the middle of the move.
          move.foot = foot;
          move.from = painted;
          move.fromAltitude = altitude;
          move.start = now;
          move.names = drawnNames(now);
          move.slots = drawnSlots(now);
          move.scales = drawnScales(now);
          move.to = cameraFor(move.toAltitude, move.about, cam.zoom());
          placeFor(move.toAltitude, move.to, cam.zoom());
        }
        const t = clamp01((now - move.start) / MOVE_MS);
        const e = ease(t);
        const placed = cameraBetween(move.from, move.to, move.about, e);
        cam.liveTo(placed);
        painted = placed;
        altitude = move.fromAltitude + (move.toAltitude - move.fromAltitude) * e;
        if (t >= 1) {
          const finished = move;
          move = null;
          finished.done();
        }
      } else if (!asking.scrubbing && !settling) {
        /*
         * AT REST, OR THE PERSON'S OWN HAND ON THE SCENE: a pinch or a
         * ctrl+wheel over the city zooms its camera and moves no level — at
         * Nearby and the City alike. A level is the page's to step.
         */
        const effective = zoomNow * painted.s;
        // The zoom a move just written into the view settles a beat later: it is the face's own once it is still.
        if (ownZoom === null && calm) ownZoom = effective;
        /*
         * AT THE CITY THE CAMERA IS FREE. A pinch or a wheel there moves
         * closer to whatever is under the hand and back out — the views
         * standing there seen nearer — and never goes down into one: that is
         * choosing a view, or the control. The Scene keeps the camera within
         * its reach, so the city is never lost.
         */
        if (rest === CITY && !move) {
          altitude = CITY;
          /*
           * The legend opened or put away at the City: the city is fitted
           * again beside it — unless the person has moved the camera there
           * since it came to the City, which is theirs to keep.
           */
          const foot = footNow().key;
          const where = `${zoomNowOf(cam)}|${holder.querySelector(".graview-plots > g")?.getAttribute("transform") ?? ""}`;
          if (cityFoot === "") {
            // Recorded once the camera written at the City has settled.
            if (calm) {
              cityFoot = foot;
              cityAt = where;
            }
          } else if (foot !== cityFoot && calm && anchor) {
            cityFoot = foot;
            if (where === cityAt) moveTo(cam, CITY, anchor, now);
          }
          if (ownZoom !== null && Math.abs(Math.log(effective / ownZoom)) > 0.001) ownZoom = effective;
        } else if (rest === PANEL) {
          /*
           * AT NEARBY THE CAMERA IS FREE TOO (Graview HQ
           * feature:f-one-face-explore-city-beside-panel). A pinch or a
           * ctrl+wheel over the city beside the page moves closer to what is
           * under the hand and back out, a drag or a scroll pans it, and the
           * page and the level stay where they are: a level is stepped by a
           * pinch over the page, the control or the keys — and the control
           * and the keys at Nearby bring the camera back to its framing.
           */
          if (ownZoom !== null && Math.abs(Math.log(effective / ownZoom)) > 0.001) ownZoom = effective;
          if (placeKey === lastPlace) altitude = PANEL;
        } else if (!(rest !== PAGE && placeKey !== lastPlace)) altitude = rest;
      }

      /*
       * THE PANEL SIZED BY HAND: the city beside it follows on the one
       * camera in the same frame — painted while the edge moves, written
       * into the view once when it is let go, never fitted again after.
       */
      const panelNow = `${panelBox(at.view).x},${panelBox(at.view).y},${panelBox(at.view).width}`;
      if (rest === PANEL && !move && !asking.scrubbing && anchor && !settling && panelNow !== lastPanel) {
        if (lastPanel !== "") {
          const want = cameraFor(PANEL, anchor, zoomNow);
          cam.liveTo(want);
          painted = want;
          resized = true;
        }
        lastPanel = panelNow;
      } else if (rest !== PANEL) lastPanel = "";
      if (resized && !asking.resizing && !move && rest === PANEL) {
        resized = false;
        cam.commit();
        // A panel sized by hand is not a hand's pan of the city: what it leaves beside the page is placed afresh for it, as the districts say it moved.
        drawnThrough = null;
        handReadAt = -Infinity;
        committedAt = performance.now();
        ownZoom = null;
      }

      // Moving to another place at a level above the page: the camera flies there and stays at that level.
      if (rest !== PAGE && !move && !asking.scrubbing && anchor && placeKey !== lastPlace && !settling && calm && holder.querySelector("[data-graview-settled]") && drawnSince(placeKey, now)) {
        // The same place in a window of another size (the Talk panel docked or put away, the window resized): the camera refits at the level it is at.
        const samePlace = lastPlace?.startsWith(`${keyOf(at.where)}|`) === true;
        lastPlace = placeKey;
        /*
         * A RECORD OPENED BESIDE THE CITY WHERE IT IS SEEN IS LIT WHERE IT
         * STANDS. Pressed at Nearby (or opened by a link or a pill) with its
         * building in the part of the city the page leaves, the camera does
         * not move: every building keeps its box to the pixel, and only the
         * boards and names go over a moment to where they stand for it.
         */
        const building = at.where.type === "record" ? world.buildings.get(at.where.id) : undefined;
        if (rest === PANEL && building && level(painted) && inside(project(painted, { x: building.x + building.width / 2, y: building.y + building.height / 2 }), nearbyShown())) {
          settle = { slots: drawnSlots(now), names: drawnNames(now), scales: drawnScales(now), start: now };
          standAll(world, zoomNow, LEVEL_LIVE, shownAt(rest), rest);
        } else {
          // Chosen at the city — a Find result, a link — a page lands beside the city, as a view chosen there does.
          moveTo(cam, rest === CITY && !samePlace ? PANEL : rest, anchor, now);
        }
      }

      /* THE PAGE: its box from the altitude, then — past the panel — moved and scaled into its board, as the camera has it this frame. */
      const a = altitude;
      // Out, or asked out and waiting for the camera to be aimed: the page is not back in until nothing asks it out.
      const away = a > 0.001 || move !== null || asking.scrubbing || (asking.level !== null && asking.level > PAGE) || asking.scrub !== 0;
      holder.style.visibility = away ? "visible" : "hidden";
      // Drawn but not yet moved out, or on its way between levels, the city takes no pointer and no keyboard, as the boards do not: a press lands where the move ends.
      const reachable = away && !move && !(rest === PAGE && !asking.scrubbing);
      if (holder.inert === reachable) holder.inert = !reachable;
      holder.style.opacity = String(a >= PANEL ? 1 : ease(clamp01(a * 1.3)));
      const phone = at.view.width <= PHONE;
      const panel = panelBox(at.view);
      const pageAt = pageBox(a, at.view);
      /* The boards' size this frame: their width in the picture, carried through the camera painted now. */
      // A size on the screen at most, as `standAll` placed them: at Nearby the camera is close.
      const boardWidth = Math.max(Math.min(boardWidthFor(at.view) * zoomNow * painted.s, boardMost(at.view, at.where, zoomNow * painted.s)), boardLeast(at.view));
      // The view the page goes into is as wide as it will be where the move ends: held, so the page shrinks one way only.
      const intoWidth = move && move.toAltitude >= CITY ? Math.max(Math.min(boardWidthFor(at.view) * zoomNow * move.to.s, boardMost(at.view, at.where, zoomNow * move.to.s)), boardLeast(at.view)) : boardWidth;
      // Across a move, each board goes from where it stood to where it will stand, as the names do: the page's own with them, so a page chosen at the City leaves from the board pressed.
      const gone = goneAt(now);
      const carried = gone.t;
      const slotNow = (key: string): Point | undefined => blend(gone.slots?.get(key), slots.get(key), carried);
      const ownSlot = slotNow(at.current);
      const ownFoot = ownSlot ? project(painted, ownSlot) : anchor ? project(painted, anchor) : { x: at.view.width / 2, y: at.view.height / 2 };
      const standing = away && a > PANEL ? standingAt(a, panel, ownFoot, intoWidth) : null;
      if (away) {
        plane.style.left = `${pageAt.x.toFixed(2)}px`;
        plane.style.top = `${pageAt.y.toFixed(2)}px`;
        plane.style.width = `${pageAt.width.toFixed(2)}px`;
        plane.style.height = `${(standing ? standing.height : pageAt.height).toFixed(2)}px`;
        plane.style.transformOrigin = SHEET_ORIGIN;
        plane.style.transform = standing ? standingCss(standing) : "none";
        plane.style.opacity = "1";
        // As a board its corners are a board's, the camera's scale undone.
        plane.style.borderRadius = `${(a >= PANEL ? 10 / (standing?.scale ?? 1) : 10 * a).toFixed(2)}px`;
        if (standing && plane.scrollTop !== 0 && a > 1.9) plane.scrollTop = 0;
        // Its gutter and its room above and below, a full page's at the page and a panel's beside the city, every step between drawn (written only when a pixel changes).
        for (const [name, value] of Object.entries(frameSpacingAt(a))) if (plane.style.getPropertyValue(name) !== value) plane.style.setProperty(name, value);
      } else {
        plane.style.transform = "";
        plane.style.opacity = "";
        plane.style.borderRadius = "";
      }
      /* The Connected list grows into the page as it becomes the panel, and folds away as the page becomes its board. */
      const grown = a <= PANEL ? clamp01((a - 0.55) / 0.45) : 1 - clamp01((a - PANEL) / 0.4);
      const list = connected.current;
      if (list) {
        const inner = list.firstElementChild as HTMLElement | null;
        list.style.height = `${((inner?.scrollHeight ?? 0) * ease(grown)).toFixed(2)}px`;
        list.style.opacity = String(ease(grown));
      }

      /*
       * THE BOARDS: each on its slot, through this frame's camera, at the
       * page's own size scaled — a size on the screen at most. The views
       * stand at Nearby as at the City; the page's own board is the page
       * itself, and is drawn only once the page has become it.
       */
      const shownBoards = a >= PANEL ? 1 : ease(clamp01((a - 0.6) / 0.4));
      const shownOwn = ease(clamp01((a - 1.25) / 0.6));
      const layer = boardLayer.current;
      if (layer) {
        const reachable = a > 0.95 && !move;
        if (layer.inert === reachable) layer.inert = !reachable;
        layer.setAttribute("data-graview-boards-shown", shownBoards.toFixed(3));
      }
      /*
       * NOTHING OF THE CITY'S UNDER THE BAR, THE PAGE OR THE LEVEL CONTROL —
       * after a hand's pan too, which carries what was placed with the city
       * until it is placed again: a board or a district's name that a pan
       * has brought under one of them is put away (unseen, unreached) until
       * it comes out again.
       */
      const keepOut: readonly Box[] = move ? [] : keptOutNow();
      const under = (b: Box) => keepOut.some((k) => Math.min(b.x + b.width, k.x + k.width) - Math.max(b.x, k.x) > 1 && Math.min(b.y + b.height, k.y + k.height) - Math.max(b.y, k.y) > 1);
      // Every board and name a press reaches this frame: a line's ring under or against one of them is not offered.
      pressable.length = 0;
      for (const [key, button] of boardEls.current ?? []) {
        /*
         * A board that had no place where the move began (its district out
         * of sight) comes up where it will stand as the move goes on, and one
         * that will have none goes down where it stood: never one frame from
         * nowhere to full.
         */
        const goal = slots.get(key);
        const was = gone.slots?.get(key);
        const arriving = gone.slots !== null && goal !== undefined && was === undefined ? carried : 1;
        const leaving = gone.slots !== null && goal === undefined && was !== undefined ? 1 - carried : 1;
        const slot = goal ? slotNow(key) : gone.slots && was ? was : undefined;
        const w = boardWidth * scaleFrom(gone, key);
        const h = w / BOARD_ASPECT;
        const footAt = slot ? project(painted, slot) : null;
        const covered = key !== at.current && footAt !== null && under({ x: footAt.x - w / 2, y: footAt.y - h, width: w, height: h });
        // Put away under the bar or the control by a pan (a phone's City is panned to reach it): said, for whoever reads the page.
        button.toggleAttribute("data-graview-under", covered);
        const seen = slot && !covered ? (key === at.current ? shownOwn : shownBoards) * arriving * leaving : 0;
        /*
         * This page's own board, drawn wherever it stands (it is the page on
         * its way into a board), is not offered to a press where the bar or
         * the control stands over it: a press there lands on them (the
         * Harbor's home at the City, 844 wide, its board under the bar —
         * the watch's control-covered, seen once one-face waited for the
         * face to rest).
         */
        const ownUnder = key === at.current && footAt !== null && under({ x: footAt.x - w / 2, y: footAt.y - h, width: w, height: h });
        // Not seen, it is not reached: out of the keyboard's order and the pointer's, as a board going away is.
        const reached = seen > 0.5 && (key === at.current ? a > 1.5 && !ownUnder : a > 0.95) && !move;
        // The keyboard on its own board as the bar comes over it goes to the level control, not to the page's body.
        if (ownUnder && !reached && document.activeElement === button) fab.current?.querySelector<HTMLElement>("[data-graview-one-face-dock] button, [data-graview-one-face-dock] [role='slider']")?.focus({ preventScroll: true });
        if (button.inert === reached) button.inert = !reached;
        if (!slot || seen <= 0.001) {
          if (button.style.opacity !== "0") button.style.opacity = "0";
          button.style.pointerEvents = "none";
          continue;
        }
        const foot = footAt ?? project(painted, slot);
        button.style.left = `${(foot.x - w / 2).toFixed(2)}px`;
        button.style.top = `${(foot.y - h).toFixed(2)}px`;
        button.style.width = `${w.toFixed(2)}px`;
        button.style.height = `${h.toFixed(2)}px`;
        button.style.opacity = key === at.current ? (shownOwn > 0.001 ? "1" : "0") : seen.toFixed(3);
        button.style.setProperty("--graview-sign-post", `${((posts.get(key) ?? SIGN_POST * zoomNow) * painted.s).toFixed(2)}px`);
        button.style.pointerEvents = reached ? "auto" : "none";
        if (reached) pressable.push({ x: foot.x - w / 2, y: foot.y - h, width: w, height: h });
        const face = button.firstElementChild as HTMLElement | null;
        if (face) face.style.transform = `scale(${(w / boardFaceWidth(at.view)).toFixed(5)})`;
      }
      /*
       * THE DISTRICTS' NAMES come up with the views, and the Scene's own
       * names stand down as they do: one name a district at every altitude.
       * Each is placed through this frame's camera, a size on the screen.
       */
      const shownNames = a >= PANEL ? 1 : ease(clamp01((a - 0.6) / 0.4));
      holder.style.setProperty("--graview-one-face-plates", (1 - shownNames).toFixed(3));
      holder.toggleAttribute("data-graview-names-said", shownNames > 0.999);
      // Across a move, each name goes from where it stood to where it will stand, as far as the camera has gone: never a jump; one with nowhere to come from comes up where it stands, one going away goes down where it stood.
      const along = gone.t;
      for (const [kind, el] of tagEls.current) {
        const goal = names.get(kind);
        const from = gone.names?.get(kind);
        const was = from ?? goal;
        const fade = gone.names && goal && !from ? along : gone.names && !goal && from ? 1 - along : 1;
        const place = goal ?? (gone.names ? from : undefined);
        const seen = place ? shownNames * fade : 0;
        const reached = seen > 0.95 && !move && a > 0.95;
        if (el.inert === reached) el.inert = !reached;
        if (!place || !was || seen <= 0.001) {
          if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "visible";
        el.style.opacity = seen.toFixed(3);
        /*
         * The name's middle goes from where it was to where it will be. Its box
         * at the end of a move is the size it is in the picture there — a size
         * on the screen taken through a camera much further out is many times
         * wider in the picture — so the middle is carried, never the left edge
         * with the width at the end: that put a name a hundred pixels off in
         * the first frame of a move to the City.
         */
        const top = project(painted, { x: was.x + was.width / 2 + (place.x + place.width / 2 - (was.x + was.width / 2)) * along, y: was.y + (place.y - was.y) * along });
        el.style.left = `${(top.x - el.offsetWidth / 2).toFixed(2)}px`;
        el.style.top = `${top.y.toFixed(2)}px`;
        const covered = under({ x: top.x - el.offsetWidth / 2, y: top.y, width: el.offsetWidth, height: el.offsetHeight });
        el.toggleAttribute("data-graview-under", covered);
        if (!covered && reached) pressable.push({ x: top.x - el.offsetWidth / 2, y: top.y, width: el.offsetWidth, height: el.offsetHeight });
        if (covered) {
          el.style.visibility = "hidden";
          el.inert = true;
        }
      }
      /*
       * EACH RECORD'S TALK, on its building's shoulder, through this frame's
       * camera: up with the districts' names, only where its building is
       * drawn this frame, and put away where the bar, the page or the
       * control stands over it.
       */
      // Each badge's size is measured once, when it is drawn, never in a frame after a write: no layout forced a frame.
      for (const [id, el] of talkEls.current) {
        const building = world.buildings.get(id);
        const drawn = building !== undefined && shownNames > 0.001;
        const reached = drawn && shownNames > 0.95 && !move && a > 0.95;
        if (el.inert === reached) el.inert = !reached;
        if (!drawn) {
          if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
          continue;
        }
        const size = talkSizes.current.get(el) ?? { width: 34, height: 24 };
        // On the building's right shoulder, below the name it says over its roof: attached to it, and never over its words.
        const corner = project(painted, { x: building.x + building.width, y: building.y + building.height * 0.4 });
        const box = { x: corner.x - size.width * 0.3, y: corner.y - size.height / 2, width: size.width, height: size.height };
        if (under(box)) {
          el.style.visibility = "hidden";
          el.inert = true;
          continue;
        }
        el.style.visibility = "visible";
        el.style.opacity = shownNames.toFixed(3);
        el.style.left = `${box.x.toFixed(2)}px`;
        el.style.top = `${box.y.toFixed(2)}px`;
        if (reached) pressable.push(box);
      }
      /* The button that moves a level: on a phone it rides above the sheet while the page is one, and comes back to the foot at the city. */
      const button = fab.current;
      if (button) {
        const lift = phone ? (a <= PANEL ? ease(a) : 1 - ease(clamp01(a - PANEL))) : 0;
        // Over the Talk sheet where one stands at the foot (Graview HQ feature:f-talk-to-the-app): the face is laid out above it.
        button.style.bottom = `${(16 + talkSheetHeight() + lift * Math.max(0, at.view.height - panel.y + 10 - 16)).toFixed(2)}px`;
      }

      /* THE LINES, from this frame's numbers. */
      const shown = a <= PANEL ? ease(clamp01((a - 0.6) / 0.4)) : 1 - ease(clamp01((a - PANEL) / 0.45));
      const found: Drawn[] = [];
      if (shown > 0.01) {
        const pageRect = boxOf(rectIn(plane));
        const controlRect = rectIn(fab.current?.querySelector('[data-graview-one-face-dock]'));
        const area = cityArea(pageRect, at.view, controlRect ? boxOf(controlRect) : null, phone);
        // Everything that stands at the foot this frame, each its own rect: no line runs under any of them.
        const reserved = footNow().now;
        const subjectId = at.where.type === "record" ? at.where.id : null;
        const taken = new Set<string>();
        // A district the Scene draws in this frame: one it has let go of off the window has no end to give.
        const drawnPlot = (kind: string) => holder.querySelector(`[data-graview-plot="kind:${CSS.escape(kind)}"]`) !== null;
        const endOf = (target: Drawn["target"]): { at: Point; on: string } | null => {
          if (target.type === "record") {
            // Still standing in this frame (a plot shows fewer buildings as it changes): its place in the picture; else its district.
            const building = holder.querySelector(`[data-graview-building="${CSS.escape(target.id)}"]`) ? world.buildings.get(target.id) : undefined;
            if (building) return { at: project(painted, { x: building.x + building.width / 2, y: building.y + building.height / 2 }), on: "building" };
            const kind = store.graph.getNode(target.id)?.kind as string | undefined;
            const district = kind && drawnPlot(kind) ? world.plots.get(kind) : undefined;
            return district ? { at: project(painted, middle(district)), on: `kind:${kind}` } : null;
          }
          const district = drawnPlot(target.kind) ? world.plots.get(target.kind) : undefined;
          return district ? { at: project(painted, middle(district)), on: `kind:${target.kind}` } : null;
        };
        const labelFor = (target: Drawn["target"]) => {
          if (target.type !== "record") return target.kind;
          const node = store.graph.getNode(target.id);
          return node ? labelOf(store.schema.tryDefinition(node.kind as string), node as never) : target.id;
        };
        /* The page's box in sight, read once a frame for every part on it. */
        const ports = new Map<Element, DOMRect>();
        const portOf = (element: Element): DOMRect | null => {
          const port = element.closest("[data-graview-one-place]");
          if (!port) return null;
          let box = ports.get(port);
          if (!box) ports.set(port, (box = rectIn(port)));
          return box;
        };
        /* One line a record: from where it is shown, in sight on the page, to where it stands — gathered first, routed once every part is known. */
        const asked: { key: string; target: Drawn["target"]; part: Point; box: Box; visible: DOMRect; end: { at: Point; on: string }; framed: boolean }[] = [];
        /** Every part's box on the page in sight: what a line inside the page goes round. */
        const words: Box[] = [];
        // `framed`: drawn by a view (a worker view, a frame), whose words between its records the page cannot read.
        const offer = (target: Drawn["target"], part: Point, visible: DOMRect, partBox: Box, framed = false) => {
          const key = target.type === "record" ? target.id : `kind:${target.kind}`;
          // Only what is in sight on the page: a part scrolled past, or under the page's own edge, draws none.
          if (part.x < visible.left || part.x > visible.right || part.y < visible.top || part.y > visible.bottom) return;
          if (partBox.width > 0 && partBox.height > 0) words.push(partBox);
          if (taken.has(key)) return;
          const end = endOf(target);
          if (!end) return;
          taken.add(key);
          asked.push({ key, target, part, box: partBox, visible, end, framed });
        };
        /* The record page drawn by a view that names no other record: where its one line to the record leaves from. */
        let aboutPart: { readonly part: Point; readonly visible: DOMRect; readonly box: Box } | null = null;
        // The page's own parts first — a link to a record's page, a row that names one, a view's records — then the Connected rows for what the page does not show.
        const parts = [...plane.querySelectorAll<HTMLElement>(`a[href], ${RECORD_PARTS}, ${VIEW_PARTS}`)].sort((x, y) => Number(x.closest("[data-graview-connected]") !== null) - Number(y.closest("[data-graview-connected]") !== null));
        for (const element of parts) {
          if (asked.length >= MOST_LINES) break;
          if (element.closest("nav, header, [role=navigation], [role=banner]")) continue;
          const visible = portOf(element);
          if (!visible) continue;
          const boxes = recordBoxesOf(element);
          if (boxes) {
            const rect = rectIn(element);
            if (rect.width < 1 || rect.height < 1) continue;
            // Its pixels carried through its box as this frame paints it: the page scales as it moves a level.
            const scale = element.offsetWidth > 0 ? rect.width / element.offsetWidth : 1;
            let named = false;
            let about: Point | null = null;
            for (const box of boxes.boxes()) {
              if (asked.length >= MOST_LINES) break;
              if (!store.graph.getNode(box.id)) continue;
              const part = { x: rect.left + (box.x + box.width / 2) * scale, y: rect.top + (box.y + box.height / 2) * scale };
              const partBox = { x: rect.left + box.x * scale, y: rect.top + box.y * scale, width: box.width * scale, height: box.height * scale };
              if (box.id === subjectId) {
                about ??= part;
                if (partBox.width > 0 && partBox.height > 0) words.push(partBox);
                continue;
              }
              named = true;
              offer({ type: "record", id: box.id }, part, visible, partBox, true);
            }
            if (!named && subjectId !== null && aboutPart === null) {
              // From the middle of what is in sight of it, or the record's own part where it drew one.
              const top = Math.max(rect.top, visible.top);
              const bottom = Math.min(rect.bottom, visible.bottom);
              const left = Math.max(rect.left, visible.left);
              const right = Math.min(rect.right, visible.right);
              if (about) aboutPart = { part: about, visible, box: { ...about, width: 0, height: 0 } };
              else if (bottom - top >= 1 && right - left >= 1) aboutPart = { part: { x: (left + right) / 2, y: (top + bottom) / 2 }, visible, box: { x: left, y: top, width: right - left, height: bottom - top } };
            }
            continue;
          }
          const named = recordShownBy(element);
          let target: Drawn["target"] | null = null;
          if (named !== null && store.graph.getNode(named)) target = { type: "record", id: named };
          else if (element instanceof HTMLAnchorElement && element.href) {
            const resolved = at.resolve(element.pathname);
            target = resolved?.type === "record" ? { type: "record", id: resolved.id } : resolved?.type === "list" ? { type: "list", kind: resolved.kind } : null;
          }
          if (!target || (target.type === "record" && target.id === subjectId)) continue;
          const rect = rectIn(element);
          if (rect.width < 1 || rect.height < 1) continue;
          offer(target, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, visible, boxOf(rect));
        }
        if (aboutPart && subjectId !== null && asked.length < MOST_LINES) offer({ type: "record", id: subjectId }, aboutPart.part, aboutPart.visible, aboutPart.box);
        /*
         * INSIDE THE PAGE A LINE CROSSES NO ONE ELSE'S WORDS (Graview Cloud's
         * Deep Time: a row's later pills struck through the earlier ones on
         * their way to the panel's edge). Each line leaves its own part; where
         * the straight way to the edge would cross another part, it drops
         * into the gap above or below its row — the one toward where it is
         * going first — runs along it to the edge, and goes on from there.
         * Lines along one gap stand a pixel or two apart.
         *
         * ON A PHONE THE SAME, toward the sheet's top edge: along the gap to
         * the sheet's side, clear of its words, and up that side to the top —
         * never straight up across the rows above.
         *
         * IN A VIEW (a worker view, a frame) the page cannot read the words
         * between its records: the middle of a gap between two rows may be a
         * paragraph (Graview Cloud's Family tree, where the lines from a pill
         * row rose into the paragraph above it and drew a box through it). A
         * line there takes the gap below its row first, and keeps to its
         * row's own edge — never further from it than the rows' own spacing —
         * so it never runs along a gap that holds words. On a phone it never
         * goes straight up through them either.
         */
        const hits = (a: Point, b: Point, own: Box) =>
          words.some((o) => o !== own && Math.max(a.x, b.x) > o.x + 1 && Math.min(a.x, b.x) < o.x + o.width - 1 && Math.max(a.y, b.y) > o.y + 1 && Math.min(a.y, b.y) < o.y + o.height - 1);
        const edgeX = pageRect.x;
        /** Something standing on the sheet's top edge there (the control riding on it): a line up that side would leave the edge somewhere else. */
        const standsOnTheEdge = (x: number) => reserved.some((box) => x >= box.x - 3 && x <= box.x + box.width + 3 && box.y + box.height >= pageRect.y - 43 && box.y - 3 <= pageRect.y);
        const districtOf = (target: Drawn["target"]): string | null => (target.type === "record" ? ((store.graph.getNode(target.id)?.kind as string | undefined) ?? null) : target.kind);
        /*
         * ON A PHONE, ONE RISER A DISTRICT (Graview Cloud's Deep Time, the
         * Cretaceous at 390: each row's line rose up the sheet's edge on its
         * own, ten verticals side by side). Every line into one district runs
         * along its row to the same place in the sheet's margin and goes up
         * as one. The district whose lines start lowest goes up outermost, so
         * no run along a row above crosses another district's riser.
         */
        const risers = new Map<string, number>();
        if (phone) {
          const right = pageRect.x + pageRect.width;
          const onRight = !standsOnTheEdge(right - SHEET_SIDE) || standsOnTheEdge(pageRect.x + SHEET_SIDE);
          const lowest = new Map<string, number>();
          for (const one of asked) {
            const kind = districtOf(one.target);
            if (kind) lowest.set(kind, Math.max(lowest.get(kind) ?? -Infinity, one.part.y));
          }
          const order = [...lowest.keys()].sort((p, q) => lowest.get(q)! - lowest.get(p)!);
          const apart = order.length > 1 ? Math.min(3, (2 * SHEET_SIDE - 2) / (order.length - 1)) : 0;
          order.forEach((kind, rank) => risers.set(kind, onRight ? right - 2 - rank * apart : pageRect.x + 2 + rank * apart));
        }
        type Way = { readonly via: Point[]; readonly gap: number | null };
        const wayIn = (one: (typeof asked)[number]): Way => {
          const b = one.box;
          const from = leaveFrom(one.part, pageRect, phone);
          const straight = phone ? { x: one.part.x, y: Math.max(b.y, one.visible.top, from.y) } : { x: Math.max(b.x, one.visible.left, from.x), y: one.part.y };
          const plain: Way = { via: [straight, from], gap: null };
          // On a phone never straight up: the page's own words over a row (a group's label, a heading) are not parts it can go round.
          if (!phone && !hits(straight, from, b)) return plain;
          // The row it stands in: every part level with it and of a row's size, never a view's whole box.
          const level = words.filter((o) => o !== b && o.height <= b.height * 2 + 8 && o.y < b.y + b.height - 1 && o.y + o.height > b.y + 1);
          const rowTop = Math.min(b.y, ...level.map((o) => o.y));
          const rowBottom = Math.max(b.y + b.height, ...level.map((o) => o.y + o.height));
          const x = b.x + Math.min(10, b.width / 2);
          const kind = districtOf(one.target);
          const ends = phone ? [(kind !== null ? risers.get(kind) : undefined) ?? pageRect.x + pageRect.width - 2] : [edgeX];
          for (const end of ends) {
            // What stands across the way along the gap: between the part and the edge it runs to.
            const lo = Math.min(end, b.x);
            const hi = Math.max(end, b.x + b.width);
            const beside = words.filter((o) => o !== b && o.x < hi && o.x + o.width > lo);
            const above = beside.filter((o) => o.y + o.height <= rowTop + 1).reduce((most, o) => Math.max(most, o.y + o.height), -Infinity);
            const below = beside.filter((o) => o.y >= rowBottom - 1).reduce((least, o) => Math.min(least, o.y), Infinity);
            // In a view, and on a phone, no further from the row than its own spacing: what lies past that (a view's words, a group's label) the page does not go round.
            const off = (room: number) => (one.framed ? Math.min(Number.isFinite(room) ? room / 2 : FRAMED_GAP, FRAMED_GAP) : phone ? Math.min(Number.isFinite(room) ? room / 2 : PHONE_GAP, PHONE_GAP) : Number.isFinite(room) ? room / 2 : 4);
            const gaps = [
              { y: rowTop - off(rowTop - above), leave: b.y },
              { y: rowBottom + off(below - rowBottom), leave: b.y + b.height },
            ].filter((g) => g.y > one.visible.top && g.y < one.visible.bottom);
            // On a phone the gap above first, toward the sheet's top edge; in a view the gap below first; on a desk's page toward where it is going first — up for a building above the part, down for one below.
            if (one.framed || (!phone && one.end.at.y > one.part.y)) gaps.reverse();
            const wayAlong = (gap: (typeof gaps)[number]): Way => {
              const leave = { x, y: gap.leave };
              const down = { x, y: gap.y };
              const out = { x: end, y: gap.y };
              return { via: phone ? [leave, down, out, { x: end, y: pageRect.y }] : [leave, down, out], gap: Math.round(gap.y) };
            };
            for (const gap of gaps) {
              const way = wayAlong(gap);
              if (!way.via.some((p, i) => i > 0 && hits(way.via[i - 1]!, p, b))) return way;
            }
            // A phone's line goes along its row's gap all the same: across a part there, never up across the words over it.
            if (phone && gaps.length > 0) return wayAlong(gaps[0]!);
          }
          return plain;
        };
        const ways = asked.map(wayIn);
        // Lines along one gap: a pixel and a half apart, about its middle. On a phone those into one district run along it as one, into their riser.
        const along = new Map<string, number[]>();
        ways.forEach((way, at) => {
          if (way.gap === null) return;
          const key = phone ? `${way.gap}|${districtOf(asked[at]!.target) ?? ""}` : String(way.gap);
          along.set(key, [...(along.get(key) ?? []), at]);
        });
        if (phone) {
          // One shift a district along a gap that several districts' lines share.
          const byGap = new Map<string, string[]>();
          for (const key of along.keys()) {
            const [gap] = key.split("|");
            byGap.set(gap!, [...(byGap.get(gap!) ?? []), key]);
          }
          for (const keys of byGap.values()) {
            keys.forEach((key, nth) => {
              const shift = (nth - (keys.length - 1) / 2) * 1;
              for (const at of along.get(key)!) {
                const via = ways[at]!.via;
                ways[at] = { ...ways[at]!, via: via.map((p, i) => (i === 0 || i === via.length - 1 ? p : { x: p.x, y: p.y + shift })) };
              }
            });
          }
          along.clear();
        }
        for (const ats of along.values()) {
          ats.forEach((at, nth) => {
            const shift = (nth - (ats.length - 1) / 2) * 1.5;
            const via = ways[at]!.via;
            ways[at] = { ...ways[at]!, via: via.map((p, i) => (i === 0 ? p : { x: p.x, y: p.y + shift })) };
          });
        }
        asked.forEach((one, at) => {
          const via = ways[at]!.via;
          const route = routeLine(via[via.length - 1]!, one.end.at, area, phone, reserved);
          if (!route) return;
          found.push({ key: one.key, from: route.from, to: route.to, bend: route.bend, under: route.toward, on: one.end.on, target: one.target, label: labelFor(one.target), part: one.part, start: via[0]!, via: [...via.slice(0, -1), route.from] });
        });
        /*
         * MANY LINES INTO ONE DISTRICT ARE ONE LINE (Graview HQ, Cloud's test
         * of Deep Time): each part keeps its own short line to the page's
         * edge, where they meet, level with the middle of them, and one line
         * goes on from there into the district with how many it carries.
         */
        const into = new Map<string, number[]>();
        found.forEach((line, at) => {
          const kind = line.target.type === "record" ? (store.graph.getNode(line.target.id)?.kind as string | undefined) : line.target.kind;
          if (kind) into.set(kind, [...(into.get(kind) ?? []), at]);
        });
        for (const [kind, ats] of into) {
          if (ats.length < GATHER) continue;
          const end = endOf({ type: "list", kind });
          if (!end) continue;
          const parts = ats.map((at) => found[at]!.part);
          // On a phone they meet where their riser reaches the sheet's top edge.
          const riser = phone ? risers.get(kind) : undefined;
          const meet = riser !== undefined ? { x: riser, y: pageRect.y } : leaveFrom({ x: parts.reduce((sum, p) => sum + p.x, 0) / parts.length, y: parts.reduce((sum, p) => sum + p.y, 0) / parts.length }, pageRect, phone);
          const route = routeLine(meet, end.at, area, phone, reserved);
          if (!route) continue;
          ats.forEach((at, nth) => {
            const line = found[at]!;
            // Its own way to the page's edge, then along the edge to where they meet.
            found[at] = { ...line, via: [...line.via, route.from], from: route.from, to: route.to, bend: route.bend, under: route.toward, on: end.on, gathered: { kind, count: ats.length, lead: nth === 0 } };
          });
        }
      }
      draw(found, shown);

      /* Told what the frame says, when it changes: the level rested at or headed for, and whether the page is out of the window. */
      const said = `${move ? move.toAltitude : restingLevel(a)}|${away ? 1 : 0}|${move || asking.scrubbing ? 1 : 0}`;
      if (said !== lastReported) {
        lastReported = said;
        at.onAltitude({ level: move ? move.toAltitude : restingLevel(a), away, moving: move !== null || asking.scrubbing });
      }
      /* The record the page is about, marked where it stands: the one building that is "you are here". */
      const hereId = at.where.type === "record" ? at.where.id : null;
      const marked = holder.querySelector("[data-graview-here]");
      if (marked && marked.getAttribute("data-graview-building") !== hereId) marked.removeAttribute("data-graview-here");
      if (hereId && (!marked || marked.getAttribute("data-graview-building") !== hereId)) holder.querySelector(`[data-graview-building="${CSS.escape(hereId)}"]`)?.setAttribute("data-graview-here", "");
      holder.setAttribute("data-graview-altitude-now", a.toFixed(3));
      // The camera's zoom as painted in this frame, for a reader of the move (the harness holds it to going one way).
      holder.setAttribute("data-graview-camera-zoom", (zoomNow * painted.s).toFixed(4));
    };

    /*
     * A RING IS NEVER UNDER A BOARD OR A NAME, NOR AGAINST ONE: a line's end
     * that a board or a district's name stands over (or within a fingertip
     * of) offers no ring of its own — a press there landed on the board, and
     * one beside it was a small target crowded by a larger one. The line
     * still ends there; the board or the name is what is pressed.
     */
    const pressable: Box[] = [];
    const besidePressable = (to: Point): boolean => pressable.some((b) => to.x > b.x - 20 && to.x < b.x + b.width + 20 && to.y > b.y - 20 && to.y < b.y + b.height + 20);
    /* The overlay, written in the frame it is measured in: no React state per frame. */
    const draw = (found: readonly Drawn[], opacity: number) => {
      const control = rectIn(fab.current?.querySelector('[data-graview-one-face-dock]')) ?? null;
      const svg = overlay.current;
      const ringLayer = rings.current;
      if (!svg || !ringLayer) return;
      svg.style.opacity = String(opacity);
      ringLayer.style.opacity = String(opacity);
      // No lines, no group of their ends: nothing of it outside the page's landmarks while the page is read.
      ringLayer.hidden = found.length === 0;
      const keep = new Set(found.map((line) => line.key));
      for (const [key, drawn] of lines) {
        if (keep.has(key)) continue;
        drawn.g.remove();
        drawn.ring.remove();
        lines.delete(key);
      }
      /* One marker where several lines end together: the first one's, the rest drawn without a ring of their own. */
      const ringsAt: Point[] = [];
      for (const line of found) {
        let drawn = lines.get(line.key);
        if (!drawn) {
          const g = document.createElementNS(NS, "g");
          const path = document.createElementNS(NS, "path");
          path.setAttribute("fill", "none");
          path.setAttribute("stroke", "var(--graview-accent)");
          path.setAttribute("stroke-width", "1.5");
          path.setAttribute("stroke-opacity", "0.8");
          path.setAttribute("stroke-linecap", "round");
          const dot = document.createElementNS(NS, "circle");
          dot.setAttribute("r", "2.5");
          dot.setAttribute("fill", "var(--graview-accent)");
          const arrow = document.createElementNS(NS, "path");
          arrow.setAttribute("fill", "var(--graview-accent)");
          g.append(path, dot, arrow);
          svg.append(g);
          const ring = document.createElement("button");
          ring.type = "button";
          ring.setAttribute("data-testid", "one-place-ring");
          ring.style.cssText = "position:fixed;width:16px;height:16px;padding:0;border-radius:8px;border:2px solid var(--graview-accent);background:color-mix(in srgb, var(--graview-accent) 18%, transparent);cursor:pointer;";
          const key = line.key;
          ring.addEventListener("click", () => lines.get(key)?.open());
          ringLayer.append(ring);
          drawn = { g, path, dot, arrow, ring, open: () => {} };
          lines.set(line.key, drawn);
        }
        const target = line.target;
        const gathered = line.gathered;
        drawn.open = gathered ? () => latest.current.openKind(gathered.kind, PANEL) : () => (target.type === "record" ? latest.current.openRecord(target.id, PANEL) : latest.current.openKind(target.kind, PANEL));
        // Gathered, only the first of them draws the line they share, and its count; the rest draw their own short line to where they meet.
        const shared = !gathered || gathered.lead;
        const { from, to } = line;
        const bend = line.bend;
        drawn.g.setAttribute("data-graview-line", line.key);
        drawn.g.setAttribute("data-graview-line-on", line.on);
        drawn.g.toggleAttribute("data-graview-line-under", line.under !== null);
        drawn.g.setAttribute("data-graview-line-from", `${from.x.toFixed(2)},${from.y.toFixed(2)}`);
        drawn.g.setAttribute("data-graview-line-start", `${line.start.x.toFixed(2)},${line.start.y.toFixed(2)}`);
        if (gathered) drawn.g.setAttribute("data-graview-line-gathered", `kind:${gathered.kind}`);
        else drawn.g.removeAttribute("data-graview-line-gathered");
        if (gathered?.lead) drawn.g.setAttribute("data-graview-line-count", String(gathered.count));
        else drawn.g.removeAttribute("data-graview-line-count");
        drawn.g.setAttribute("data-graview-line-part", `${line.part.x.toFixed(2)},${line.part.y.toFixed(2)}`);
        drawn.g.setAttribute("data-graview-line-to", `${to.x.toFixed(2)},${to.y.toFixed(2)}`);
        drawn.g.setAttribute("data-graview-line-bend", `${bend.x.toFixed(2)},${bend.y.toFixed(2)}`);
        if (line.under) drawn.g.setAttribute("data-graview-line-toward", `${line.under.x.toFixed(2)},${line.under.y.toFixed(2)}`);
        else drawn.g.removeAttribute("data-graview-line-toward");
        const leg = line.via.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
        drawn.path.setAttribute("d", shared ? `${leg} Q${bend.x.toFixed(2)},${bend.y.toFixed(2)} ${to.x.toFixed(2)},${to.y.toFixed(2)}` : leg);
        drawn.dot.setAttribute("cx", line.start.x.toFixed(2));
        drawn.dot.setAttribute("cy", line.start.y.toFixed(2));
        // The shared line's marker says how many it carries: wide enough for the number, and a fingertip's size.
        const size = gathered?.lead ? 22 : 16;
        const wide = gathered?.lead ? Math.max(22, 10 + 7 * String(gathered.count).length) : 16;
        // Written only where it changed: text set again as it was is a node taken out and another put in, which a page that says it has drawn waits out (HQ f-city-drawn-waits-its-cap).
        const count = gathered?.lead ? String(gathered.count) : "";
        if (drawn.ring.textContent !== count) drawn.ring.textContent = count;
        drawn.ring.style.width = `${wide}px`;
        drawn.ring.style.height = `${size}px`;
        drawn.ring.style.borderRadius = `${size / 2}px`;
        drawn.ring.style.font = gathered?.lead ? "600 11px/1 system-ui, sans-serif" : "";
        drawn.ring.style.color = gathered?.lead ? "var(--graview-ink)" : "";
        drawn.ring.style.background = gathered?.lead ? "var(--graview-panel, Canvas)" : "color-mix(in srgb, var(--graview-accent) 18%, transparent)";
        if (!shared) {
          drawn.arrow.setAttribute("d", "");
          drawn.ring.style.display = "none";
        } else if (line.under) {
          // An arrow at the page's edge, pointing on toward the building under the page.
          const angle = Math.atan2(line.under.y - to.y, line.under.x - to.x);
          const tip = { x: to.x + Math.cos(angle) * 7, y: to.y + Math.sin(angle) * 7 };
          const left = { x: to.x + Math.cos(angle + 2.4) * 6, y: to.y + Math.sin(angle + 2.4) * 6 };
          const right = { x: to.x + Math.cos(angle - 2.4) * 6, y: to.y + Math.sin(angle - 2.4) * 6 };
          drawn.arrow.setAttribute("d", `M${tip.x.toFixed(2)},${tip.y.toFixed(2)} L${left.x.toFixed(2)},${left.y.toFixed(2)} L${right.x.toFixed(2)},${right.y.toFixed(2)} Z`);
          // The marker toward a building out of sight is the way to it: its name said, a press flies there.
          const crowded = ringsAt.some((p) => Math.hypot(p.x - to.x, p.y - to.y) < 28) || besidePressable(to);
          drawn.ring.style.display = crowded ? "none" : "";
          if (!crowded) ringsAt.push(to);
          drawn.ring.style.left = `${(to.x - wide / 2).toFixed(2)}px`;
          drawn.ring.style.top = `${(to.y - size / 2).toFixed(2)}px`;
        } else {
          drawn.arrow.setAttribute("d", "");
          /*
           * A SHARED LINE'S COUNT IS ALWAYS SAID: where its district's middle
           * has a board or a name beside it (which takes the press there), the
           * count stands back along the line, at the nearest place clear of them.
           */
          let at = to;
          if (gathered?.lead && besidePressable(to)) {
            for (let t = 0.95; t >= 0.4; t -= 0.05) {
              const p = { x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * bend.x + t * t * to.x, y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * bend.y + t * t * to.y };
              if (!besidePressable(p)) {
                at = p;
                break;
              }
            }
          }
          // An end under the bar, or under the control at the foot, is not offered: they stand over it.
          const under = control && at.x > control.left - 10 && at.x < control.right + 10 && at.y > control.top - 10 && at.y < control.bottom + 10;
          const crowded = ringsAt.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < 28) || besidePressable(at);
          drawn.ring.style.display = at.y < (state.current.view.top ?? 0) + 8 || under || crowded ? "none" : "";
          if (!crowded) ringsAt.push(at);
          drawn.ring.style.left = `${(at.x - wide / 2).toFixed(2)}px`;
          drawn.ring.style.top = `${(at.y - size / 2).toFixed(2)}px`;
        }
        if (gathered) {
          const plural = pluralOf(store, gathered.kind);
          drawn.ring.setAttribute("data-graview-to", `kind:${gathered.kind}`);
          drawn.ring.setAttribute("aria-label", `${gathered.count} ${plural.toLowerCase()} here: open the ${plural} list`);
          drawn.ring.title = `${gathered.count} ${plural.toLowerCase()}`;
        } else {
          drawn.ring.setAttribute("data-graview-to", line.target.type === "record" ? line.target.id : `kind:${line.target.kind}`);
          drawn.ring.setAttribute("aria-label", line.target.type === "record" ? `Open ${line.label}` : `Open the ${line.label} list`);
          drawn.ring.title = line.label;
        }
      }
    };

    frame = requestAnimationFrame(tick);
    const said = sheet.current;
    said?.addEventListener(RECORD_BOXES_MOVED, askReframe);
    // The person's own hand on the city: a press, a drag, a wheel, a pinch.
    const city = box.current;
    const hands = ["pointerdown", "wheel", "touchstart"] as const;
    for (const type of hands) city?.addEventListener(type, byHand, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      said?.removeEventListener(RECORD_BOXES_MOVED, askReframe);
      for (const type of hands) city?.removeEventListener(type, byHand, { capture: true });
      for (const drawn of lines.values()) {
        drawn.g.remove();
        drawn.ring.remove();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * A HAND ON A SIGN MOVES THE CITY. The boards, the districts' names and
   * their chips, and the rings at the lines' ends stand over the city in a
   * layer of their own, so a drag, a wheel or a pinch that began on one of
   * them reached nothing: the city stalled under the pointer. Begun there, a
   * drag past a few pixels pans the city's own camera by as far as the hand
   * goes (and the press that began it opens nothing), two fingers zoom it
   * about their middle, and the wheel pans or, with ctrl, zooms it — as over
   * open ground. A press that does not move still opens what it is on.
   */
  useEffect(() => {
    const layers = [boardLayer.current, tagLayer.current, talkLayer.current, rings.current].filter((el): el is HTMLDivElement => el !== null);
    const DRAG = 6;
    const down = new Map<number, { x: number; y: number }>();
    let dragging = false;
    let pinchFrom: number | null = null;
    let swallow = false;
    const spread = () => {
      const [a, b] = [...down.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    /*
     * A FINGER ON A SIGN IS ONE OF THE HAND'S (Graview HQ
     * feature:f-one-face-pinch-and-pan-together-holds). Two fingers, one on
     * a board and one on the ground beside it, were two gestures: the one on
     * the board panned the city's view, a layout a move, the one on the
     * ground dragged its picture, and nothing zoomed — the boards and names,
     * placed through the picture, stood still while the view moved the
     * ground under them. Every touch here is handed to the Scene's own hand,
     * read with those on the ground: two fingers anywhere over the city are
     * one pinch, which zooms and pans the picture together, and the boards
     * and names are drawn through it every frame. One finger alone on a sign
     * still drags the city from here.
     */
    const handed = (event: PointerEvent): boolean => {
      const cam = camera.current;
      if (event.pointerType !== "touch" || !cam) return false;
      cam.finger(event);
      return cam.pinching();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      down.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (handed(event)) {
        dragging = true;
        pinchFrom = null;
        return;
      }
      dragging = false;
      pinchFrom = down.size === 2 ? spread() : null;
    };
    const onMove = (event: PointerEvent) => {
      const was = down.get(event.pointerId);
      const cam = camera.current;
      if (!was || !cam) return;
      // Two fingers over the city are the Scene's pinch: it zooms and pans the picture, and nothing here moves the view.
      if (handed(event)) {
        dragging = true;
        down.set(event.pointerId, { x: event.clientX, y: event.clientY });
        return;
      }
      const dx = event.clientX - was.x;
      const dy = event.clientY - was.y;
      if (down.size >= 2) {
        down.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const now = spread();
        if (pinchFrom && now > 0) {
          const [a, b] = [...down.values()];
          cam.zoomTo(cam.zoom() * (now / pinchFrom), (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
          pinchFrom = now;
          dragging = true;
        }
        return;
      }
      if (!dragging && Math.hypot(dx, dy) < DRAG) return;
      if (!dragging) {
        dragging = true;
        try {
          (event.target as Element | null)?.setPointerCapture?.(event.pointerId);
        } catch {
          // A pointer the page did not see go down keeps no capture; the moves still come here.
        }
      }
      nudged.current = true;
      cam.panBy(dx, dy);
      down.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    const onUp = (event: PointerEvent) => {
      if (!down.has(event.pointerId)) return;
      handed(event);
      down.delete(event.pointerId);
      if (dragging) swallow = true;
      if (down.size === 0) {
        dragging = false;
        pinchFrom = null;
      }
    };
    // The press that ended a drag opens nothing.
    const onClick = (event: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const onWheel = (event: WheelEvent) => {
      const cam = camera.current;
      if (!cam) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      if (event.ctrlKey || event.metaKey) cam.zoomTo(cam.zoom() * Math.exp(-event.deltaY * unit * 0.01), event.clientX, event.clientY);
      else {
        nudged.current = true;
        cam.panBy(-event.deltaX * unit, -event.deltaY * unit);
      }
    };
    /*
     * A SCROLL OVER A DISTRICT PANS TOO. The Scene leaves a lens's wheel to
     * the lens, and a district's plot is a view of its own there, so a
     * two-finger scroll that happened to start over a district moved
     * nothing. On this face a district scrolls nothing of its own: the
     * scroll pans the city, as over open ground. A part that does scroll (a
     * scroll region, a pane, a worker view drawn there, whose own scroll this
     * face cannot see into) keeps its own wheel.
     */
    const holder = box.current;
    const onPlotWheel = (event: WheelEvent) => {
      const target = event.target as Element | null;
      if (event.ctrlKey || event.metaKey || !target?.closest("[data-graview-plot]") || target.closest(".graview-scroll, [data-graview-overlay], .graview-zoom, [data-worker-view]")) return;
      const cam = camera.current;
      if (!cam) return;
      event.preventDefault();
      event.stopPropagation();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      nudged.current = true;
      cam.panBy(-event.deltaX * unit, -event.deltaY * unit);
    };
    holder?.addEventListener("wheel", onPlotWheel, { passive: false, capture: true });
    for (const layer of layers) {
      layer.addEventListener("pointerdown", onDown, true);
      layer.addEventListener("pointermove", onMove, true);
      layer.addEventListener("pointerup", onUp, true);
      layer.addEventListener("pointercancel", onUp, true);
      layer.addEventListener("click", onClick, true);
      layer.addEventListener("wheel", onWheel, { passive: false });
    }
    return () => {
      holder?.removeEventListener("wheel", onPlotWheel, { capture: true });
      for (const layer of layers) {
        layer.removeEventListener("pointerdown", onDown, true);
        layer.removeEventListener("pointermove", onMove, true);
        layer.removeEventListener("pointerup", onUp, true);
        layer.removeEventListener("pointercancel", onUp, true);
        layer.removeEventListener("click", onClick, true);
        layer.removeEventListener("wheel", onWheel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * A building pressed, above the page: its record, in the panel, the camera
   * flying to it. The Scene's blocks take no press of their own (their tile
   * does, for the district), so the building is found by where each stands.
   * The end of a drag is the camera's, not a press.
   */
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const pressed = (event: React.MouseEvent) => {
    const from = downAt.current;
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 6) return;
    let id: string | null = null;
    let front = -Infinity;
    for (const building of box.current?.querySelectorAll("[data-graview-building]") ?? []) {
      const r = building.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) continue;
      if (r.bottom > front) {
        front = r.bottom;
        id = building.getAttribute("data-graview-building");
      }
    }
    if (!id || !store.graph.getNode(id)) {
      // Bare ground, or a district's own tile, which the Scene takes: at the city, no view is chosen any more.
      if (!(event.target as Element | null)?.closest?.("[data-graview-plot], .graview-kind-card, button, a")) onGround();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    // A building is a record: its own page, beside the city, the camera coming down to it.
    openRecord(id, PANEL);
  };

  return (
    <>
      <div
        ref={box}
        data-testid="one-place-city"
        onPointerDownCapture={(event) => {
          downAt.current = { x: event.clientX, y: event.clientY };
        }}
        onClickCapture={pressed}
        /*
         * While the page is read the city is laid out, out of sight, so the
         * first frame out has it to move: no pointer, no keyboard, no room
         * in the page — and what of it reaches past the window is inside a
         * box that scrolls, as a phone's sideways row would be.
         */
        /* Under a host's strip nothing of the city is drawn (Graview HQ feature:f-host-top-inset): cut at the strip's foot, its places in the window kept as they are. */
        style={{ position: "fixed", inset: 0, zIndex: ONE_FACE_LAYERS.city, display: "none", visibility: "hidden", overflow: "hidden", containerType: "size", ...(view.host > 0 ? { clipPath: `inset(${view.host}px 0 0 0)` } : {}) }}
      >
        {/* One set of lines on this face: nothing is chosen on the Scene, so it draws no lines of its own from a choice and no outline of one. */}
        {/* The Scene's own zoom and its signs past the edge are not this face's: the control at the foot and the camera are. */}
        {sceneSheet === null ? null : <style>{sceneSheet}</style>}
        <style>{CITY_CSS}</style>
        <Scene renderer="dom" blur={false} animate={false} camera={camera} seenPart={seenPart} options={sceneOptions} style={{ width: "100%", height: "100%" }} />
      </div>
      <svg ref={overlay} aria-hidden="true" data-testid="one-place-lines" width={view.width} height={view.height} style={{ position: "fixed", left: 0, top: 0, zIndex: ONE_FACE_LAYERS.marks, pointerEvents: "none", overflow: "visible", opacity: 0, ...belowTheStrip(view.host) }} />
      {/* Each line's end, a ring the keyboard and the pointer reach: that record, in the panel. */}
      <div ref={rings} hidden role="group" aria-label="What this page shows, on the map" style={{ position: "fixed", left: 0, top: 0, width: 0, height: 0, zIndex: ONE_FACE_LAYERS.marks, opacity: 0, ...belowTheStrip(view.host) }} />
      {/*
        * EACH DISTRICT'S NAME, AND ITS OWN CONTROLS: the name opens the
        * district's list beside the city; its problems, where it has any,
        * are a chip beside it that opens them — what the Scene's district
        * card offered, said by this face where it stands.
        */}
      <div ref={tagLayer} role="region" aria-label="The districts" data-testid="one-place-names" style={{ position: "fixed", left: 0, top: 0, width: 0, height: 0, zIndex: ONE_FACE_LAYERS.marks, ...belowTheStrip(view.host) }}>
        {districtNames.map((one) => (
          <span
            key={one.kind}
            ref={(el) => {
              if (el) tagEls.current.set(one.kind, el);
              else tagEls.current.delete(one.kind);
            }}
            data-graview-district-tag={one.kind}
            className="graview-one-place-district"
            style={{ visibility: "hidden" }}
          >
            {opensList(one.kind) ? (
              <button type="button" data-graview-district-open={one.kind} aria-label={`${one.plural}, ${one.count === 0 && one.exact ? "none yet" : seenCountSaid(one)}: open the list`} title={`${one.plural}, ${seenCountSaid(one)}`} onClick={() => openKind(one.kind, PANEL)}>
                <span data-graview-district-tag-name="">{one.plural}</span> <span data-graview-district-tag-count="">{one.count === 0 && one.exact ? "none yet" : seenCountSaid(one)}</span>
              </button>
            ) : (
              // A list this seat is not offered: the district says its name and count, and opens nothing.
              <span data-graview-district-closed={one.kind} title={`${one.plural}, ${seenCountSaid(one)}`}>
                <span data-graview-district-tag-name="">{one.plural}</span> <span data-graview-district-tag-count="">{one.count === 0 && one.exact ? "none yet" : seenCountSaid(one)}</span>
              </span>
            )}
            {one.problems > 0 ? (
              <button type="button" data-graview-district-problems={one.kind} aria-label={`${one.problems} ${one.problems === 1 ? "problem" : "problems"} in ${one.plural}`} title={`${one.problems} ${one.problems === 1 ? "problem" : "problems"} in ${one.plural}: press to see them`} onClick={() => face?.openPath(`/problems?kind=${encodeURIComponent(one.kind)}`, PANEL)}>
                ⚠ {one.problems}
              </button>
            ) : null}
          </span>
        ))}
      </div>
      {talk.length > 0 ? (
        <div ref={talkLayer} role="group" aria-label="What is said about records" data-testid="one-place-talk" style={{ position: "fixed", left: 0, top: 0, width: 0, height: 0, zIndex: ONE_FACE_LAYERS.marks, ...belowTheStrip(view.host) }}>
          {talk.map((one) => (
            <button
              key={one.id}
              type="button"
              ref={(el) => {
                if (el) talkEls.current.set(one.id, el);
                else talkEls.current.delete(one.id);
              }}
              data-graview-talk={one.id}
              data-count={one.count}
              {...(talkOpen && talkLit.includes(one.id) ? { "data-lit": "" } : {})}
              className="graview-one-place-talk"
              aria-label={`${one.count} ${one.count === 1 ? "message" : "messages"} about ${one.name}: read them`}
              title={`${one.count} ${one.count === 1 ? "message" : "messages"} about ${one.name}`}
              style={{ visibility: "hidden" }}
              onClick={() => {
                wantThread(one.id);
                openRecord(one.id, PANEL);
              }}
            >
              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 2.5h8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5.5L3 10.5v-2H2a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
              </svg>
              {one.count}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** A record something is said about: its id, its name, and how many messages there are about it. */
interface Talked {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

/**
 * HOW MUCH IS SAID ABOUT EACH RECORD, as it changes: every message about
 * a record, not removed, in any room the store serves this reader —
 * counted in place, with no fetch of the rooms' own entry. Drawn again
 * only when what it says moves.
 */
function useTalkAbout(store: Store<AnySchema>, roles: readonly string[] | undefined, person: string | undefined, principal?: Principal): readonly Talked[] {
  const read = (): string => {
    // No talk on the city where the host turned chat off (Graview HQ feature:f-host-turns-chat-off).
    if (!talkOn(store)) return "";
    const rooms = roomsOfSchema(store.schema) ?? {};
    const counts = new Map<string, number>();
    for (const one of talkSeenOf(store as never, principal) as readonly { readonly room: string; readonly about?: string; readonly removed?: boolean; readonly asker?: string; readonly shared?: string }[]) {
      if (one.removed || typeof one.about !== "string") continue;
      // A conversation with the AI (the framework's rooms, `~asks` and `~design`) is counted for whoever asked it, or once it is shared with them, whatever store the page was handed.
      if (one.room.startsWith("~")) {
        if (!readsSharedTalk(one.shared, principal) && (person === undefined || servedAsker(one.asker) !== person)) continue;
      } else if (!rooms[one.room]) continue;
      // A room the seat's roles do not read is counted for nobody here, whatever store the page was handed.
      const read = rooms[one.room]?.read;
      if (read && !(roles ?? []).some((role) => read.includes(role))) continue;
      counts.set(one.about, (counts.get(one.about) ?? 0) + 1);
    }
    // With each record's name, so a record renamed is said by its new name.
    return JSON.stringify([...counts].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([id, count]) => {
      const node = store.graph.getNode(id);
      return node ? [[id, count, labelOf(store.schema.tryDefinition(node.kind as string) as never, node as never)]] : [];
    }));
  };
  const [said, setSaid] = useState(read);
  useEffect(() => {
    setSaid(read());
    return store.subscribe(() => setSaid(read()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, (roles ?? []).join(","), person, readsSharedTalk("editors", principal)]);
  return useMemo(() => {
    if (said === "") return [];
    return (JSON.parse(said) as [string, number, string][]).map(([id, count, name]) => ({ id, count, name }));
  }, [said]);
}

export type { PageWhere };

/** The one kind a view stands on: a kind's list, or a view of one kind; null for the home, a view of several kinds and the connections. */
export function signKindOf(where: PageWhere): string | null {
  if (where.type === "list") return where.kind;
  if (where.type === "place" && where.kinds.length === 1) return where.kinds[0]!;
  return null;
}
