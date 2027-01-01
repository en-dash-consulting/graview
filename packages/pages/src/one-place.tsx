import { LOCAL_LAYERS, OVERVIEW_PATH, ONE_FACE_LAYERS, hueFor, labelOf, layer, listSeenBy, pluralLabel, type AnySchema } from "@graview/core";
import { countedSeen, countSeen } from "@graview/core/count";
import { RECORD_BOXES_ATTRIBUTE, RECORD_BOXES_MOVED, recordBoxesOf } from "@graview/core/record-boxes";
import { retryingImport } from "@graview/core/retry";
import { barPlaces, HOME_KEY, PastBar } from "@graview/primitives/pages";
import { lazyPart, useGraview, usePlayback, useTheKeyboardLandsSomewhere } from "@graview/react/provider";
import { Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { useHref, useLocation, useNavigate } from "react-router";
import { recordFacts } from "./facts.js";
import { useStoreTick, type PageContext } from "./page-context.js";
import { pluralOf } from "./page-typography.js";
import { kindOfSlug, recordPath, pluralSlug } from "./registry.js";
import { OneFaceContext, type OneFace } from "./one-place-control.js";
import { HeldHere } from "./held-element.js";
import { useFocusClear } from "./focus-clear.js";
import { lowestSaidPart } from "./foot-room.js";
import { useStepsAside } from "./steps-aside.js";
import { talkDockWidth, talkSheetHeight } from "./talk-door.js";
import { BOARD_ASPECT, boardFaceWidth, belowTheStrip, boardsInTheirPlaces, faceView, sameFit, titleThatFits, frameOrigin, frameSpacing, ONE_FACE_BOX, smallWindow, CITY, LEVEL_NAMES, nearestThatWay, PAGE, PANEL, panelBox, panelRange, panelStoreKey, PHONE, type Box, type PageWhere, type TitleFit, type View } from "./one-place-geometry.js";

/**
 * PAGES AND THE SCENE ARE ONE PLACE (Graview HQ feature:f-page-zooms-out-to-the-city).
 *
 * The routed page is read over the Scene's own city — the `Scene` of
 * `@graview/react`, mounted underneath in the same provider the pages draw
 * with — and altitude is the Scene's own camera. There is one face: no
 * switch between a scene and the pages, and no record "drive-in" of the
 * Scene's own. The page the person is reading is the one element that
 * moves, continuously, every step drawn:
 *
 * - L0, THE PAGE: the routed page, the whole window; the city not seen.
 * - L1, BESIDE THE CITY: the same page, its box narrowed to a column beside
 *   the city (a sheet from the foot on a phone), the camera pulled back to
 *   its place, and a Connected list grown into its foot — what the record
 *   is linked to, each row with a line to its building.
 * - L2, THE CITY: every page and view of the app a board standing on its
 *   place — the home, each kind's list, each lens — and this page among
 *   them, shrunk into its own board. Choosing a board (a press, Enter, or
 *   the button that comes down) comes down to that page beside the city.
 *
 * One button at the window's bottom left rises and comes down a level and
 * says which level this is; Alt and the arrows, and Escape for down, do the
 * same from the keyboard; a pinch or ctrl and the wheel over the page beside
 * the city scrub the camera, and the page with it, as far as the hand goes,
 * settling to the nearest level when let go. Over the city, at Nearby and
 * the City, a pinch zooms the camera and a drag pans it, and the level
 * stays. The address is the page's
 * route at every level, so Back and Forward work.
 *
 * The city's part (`one-place-city.tsx`) — the Scene, the camera, the
 * lines, the boards' places — is fetched as the page first draws.
 */
const OnePlaceCity = lazyPart(retryingImport(() => import("./one-place-city.js").then((module) => ({ default: module.OnePlaceCity }))), { under: true });

const lessMotion = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/* The window, less the Talk panel docked at its right (or its sheet over a phone's foot) (Graview HQ feature:f-talk-to-the-app): the page, the city and the boards lay out beside it, never under it. */
const windowSize = () => ({ width: (document.documentElement.clientWidth || window.innerWidth) - talkDockWidth(), height: window.innerHeight - talkSheetHeight() });
/** The box the one face is held to (`inBox`): its own size, inside its edges. */
const boxSize = (box: HTMLElement) => ({ width: box.clientWidth, height: box.clientHeight });

/** What the frame asks the camera for, read by the city part each frame. */
export interface Motion {
  /** A level to move to (the button, a key, a press), taken when it is read. */
  level: number | null;
  /** How far a hand on the page has scrubbed the altitude since the last frame. */
  scrub: number;
  /** A scrub under way, until the hand lets go. */
  scrubbing: boolean;
  /** Fingers on the glass: nothing settles while they are. */
  held: boolean;
  /** The panel's edge being dragged: the camera follows it, and is written into the view when let go. */
  resizing: boolean;
}

/** One of the app's pages and views, as it stands in the city: a board. */
export interface Board {
  readonly key: string;
  readonly label: string;
  /** Its path on this face. */
  readonly path: string;
  /** What it is, said to a screen reader: the home, a list, a view, a record's page. */
  readonly eyebrow: string;
  /** What it is, drawn over its title: "90 species", "View · species", "Front page". */
  readonly says: string;
  /** What a list shows, live: the first few of its records' names, drawn on its sign. A view draws its own picture, so says none of them. */
  readonly lines: readonly string[];
  readonly kind?: string | undefined;
  readonly where: PageWhere;
}

/** What the city part is handed. */
export interface OnePlaceCityProps {
  /** The place the page stands on. */
  readonly where: PageWhere;
  /** Whether the page has left the window (or is asked to): the Scene is drawn, and its view is the overview, only then. */
  readonly out: boolean;
  /** The box the face is held to (`inBox`), or null for the window: every layer and every rectangle is placed from its corner. */
  readonly frame?: RefObject<HTMLElement | null>;
  /** The page's own element: the one thing that moves between the levels. */
  readonly sheet: RefObject<HTMLDivElement | null>;
  /** The Connected list's box in the page, grown as the page becomes the panel. */
  readonly connected: RefObject<HTMLDivElement | null>;
  /** The boards, and which is this page's. */
  readonly boards: readonly Board[];
  readonly current: string;
  /** Each board's button, by key, and the layer that holds them. */
  readonly boardEls: RefObject<Map<string, HTMLButtonElement>>;
  readonly boardLayer: RefObject<HTMLDivElement | null>;
  /** The button that moves a level: a phone's rides above the sheet. */
  readonly fab: RefObject<HTMLDivElement | null>;
  readonly view: { readonly width: number; readonly height: number; readonly top: number; readonly host: number; readonly panel?: number; readonly share?: number };
  readonly lessMotion: boolean;
  /** What an address on the page is: a record, a kind's list, or nothing of the city's. */
  readonly resolve: (pathname: string) => PageWhere | null;
  /** That record (or that kind's list), at a level. */
  readonly openRecord: (id: string, level: number) => void;
  readonly openKind: (kind: string, level: number) => void;
  /** Whether this seat is offered a kind's own list (`listSeenBy`): a district's name opens it only then. */
  readonly opensList: (kind: string) => boolean;
  /** A press on bare ground: at the city, no view chosen. */
  readonly onGround: () => void;
  readonly motion: { readonly current: Motion };
  /** Told as the level rested at or headed for, whether the page is out of the window, or whether it is moving, changes. */
  readonly onAltitude: (now: { readonly level: number; readonly away: boolean; readonly moving: boolean }) => void;
  /** The Scene's own rules, for a host whose sheet has none of them (`PageContext.sceneRules`): written with the city. */
  readonly sceneRules?: PageContext<AnySchema>["sceneRules"];
}

/** What the page's address is in the city. */
function whereOf(schema: AnySchema, has: (id: string) => string | undefined, pathname: string, placeKinds: (as: string) => readonly string[]): PageWhere {
  if (pathname === OVERVIEW_PATH) return { type: "overview" };
  const segments = pathname.split("/").filter(Boolean).map((one) => {
    try {
      return decodeURIComponent(one);
    } catch {
      return one;
    }
  });
  if (segments.length === 0) return { type: "home" };
  if (segments[0] === "places" && segments.length === 2) {
    const kinds = placeKinds(segments[1]!);
    return kinds.length > 0 ? { type: "place", as: segments[1]!, kinds } : { type: "home" };
  }
  const kind = kindOfSlug(schema, segments[0]!);
  if (kind && segments.length === 1) return { type: "list", kind };
  if (kind && segments.length === 2 && has(segments[1]!) === kind) return { type: "record", id: segments[1]!, kind };
  return { type: "home" };
}

/** The first few names a view of these kinds lists, for its sign. */
function firstOf(store: PageContext<AnySchema>["store"], kinds: readonly string[]): readonly string[] {
  const names: string[] = [];
  for (const kind of kinds) {
    for (const node of store.graph.nodesOfKind(kind as never)) {
      if (names.length >= 3) return names;
      names.push(labelOf(store.schema.tryDefinition(kind), node as never));
    }
  }
  return names;
}

/** Which board a place is. */
const boardKeyOf = (where: PageWhere, boards: readonly Board[]): string => {
  if (where.type === "record") return `record:${where.id}`;
  const found = boards.find((board) =>
    where.type === "home" || where.type === "overview"
      ? board.where.type === "home"
      : where.type === "list"
        ? board.where.type === "list" && board.where.kind === where.kind
        : board.where.type === "place" && board.where.as === where.as,
  );
  return found?.key ?? HOME_KEY;
};

/*
 * THE CONTROL'S TOOLTIPS, ON INTENT. A pointer passing over shows nothing:
 * a tooltip comes after the pointer has rested on a part for TIP_DELAY_MS,
 * and goes TIP_HIDE_MS after it leaves. Once one has shown, the next part
 * the pointer rests on shows its own at once, for TIP_WARM_MS after the last
 * went (the way along the stops). The keyboard's focus shows it at once; a
 * finger, only a long press.
 */
const TIP_DELAY_MS = 600;
const TIP_HIDE_MS = 100;
const TIP_WARM_MS = 300;
const TIP_PRESS_MS = 500;
/** When a tooltip of the control was last put away, for the warm window. */
let tipHiddenAt = -Infinity;
/** Until when a focus this face put on the control itself (a page with nothing else to take it) shows no tooltip. */
let quietFocusUntil = -Infinity;
/** When a pointer last went down: a focus that follows a press is the pointer's, and shows no tooltip. */
let pressedAt = -Infinity;
/** When a key last went down: whichever of the two came last started what follows. */
let keyedAt = -Infinity;
if (typeof document !== "undefined") {
  const pressed = () => (pressedAt = performance.now());
  document.addEventListener("pointerdown", pressed, { capture: true, passive: true });
  // A pinch is a hand's too: a trackpad's (a wheel with Ctrl or Cmd) and Safari's gesture.
  document.addEventListener("wheel", (event) => (event.ctrlKey || event.metaKey) && pressed(), { capture: true, passive: true });
  document.addEventListener("gesturestart", pressed, { capture: true, passive: true });
  document.addEventListener("keydown", () => (keyedAt = performance.now()), { capture: true, passive: true });
}

/** Marks the level control while it holds a keyboard a press moved there: no focus ring, until a key is pressed on it. */
const HELD_QUIET = "data-graview-held-quiet";

/*
 * THE KEYBOARD HELD ON THE LEVEL CONTROL THROUGH A MOVE. Headed for the
 * Map, the page is made inert as the move starts, and the boards are out of
 * reach until it ends: the keyboard on either fell to the document's body
 * for the whole move, a second and more on a slow device. It waits on the
 * control's stop for the level the move goes to instead ("Map: you are
 * here", pressed) — where a press started it, and what a screen reader
 * says as the level the person is going to — and the end of the move puts
 * it on the board, as before. Moved there after a press, the stop shows no
 * focus ring and no tooltip: the pointer, not the keyboard, chose it.
 */
function holdOnControl(control: HTMLElement | null): HTMLElement | null {
  const stop = control?.querySelector<HTMLElement>('[data-graview-one-face-stops] button[aria-pressed="true"]') ?? control?.querySelector<HTMLElement>("[data-graview-one-face-mini] [role='slider']") ?? null;
  if (!stop) return null;
  const pressed = pressedAt > keyedAt;
  quietFocusUntil = performance.now() + 400;
  // Marked before the focus, so no frame draws its ring; taken off again if the focus did not land.
  if (pressed) stop.setAttribute(HELD_QUIET, "");
  // `focusVisible` where the browser takes it; the mark where it does not.
  stop.focus({ preventScroll: true, ...(pressed ? { focusVisible: false } : {}) } as FocusOptions);
  if (document.activeElement !== stop) {
    stop.removeAttribute(HELD_QUIET);
    return null;
  }
  if (pressed) {
    const speak = () => {
      stop.removeAttribute(HELD_QUIET);
      stop.removeEventListener("keydown", speak);
      stop.removeEventListener("blur", speak);
    };
    stop.addEventListener("keydown", speak);
    stop.addEventListener("blur", speak);
  }
  return stop;
}

interface IntentTip {
  /** What is shown, and how far from the control's left edge; null when nothing is. */
  readonly shown: { readonly text: string; readonly left: number } | null;
  /** The handlers a part takes to have its tooltip shown on intent. */
  readonly on: (text: string) => {
    readonly onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
    readonly onFocus: (event: ReactFocusEvent<HTMLElement>) => void;
    readonly onBlur: () => void;
  };
}

function useIntentTip(): IntentTip {
  const [shown, setShown] = useState<IntentTip["shown"]>(null);
  const showing = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const clear = () => window.clearTimeout(timer.current);
  useEffect(() => clear, []);
  const show = (el: HTMLElement, text: string) => {
    clear();
    const host = el.closest("[data-graview-tip-host]");
    const left = host ? Math.max(0, el.getBoundingClientRect().left - host.getBoundingClientRect().left) : 0;
    showing.current = true;
    setShown({ text, left });
  };
  const hide = (after: number) => {
    clear();
    const go = () => {
      if (showing.current) tipHiddenAt = performance.now();
      showing.current = false;
      setShown(null);
    };
    if (after > 0) timer.current = window.setTimeout(go, after);
    else go();
  };
  const on: IntentTip["on"] = (text) => ({
    onPointerEnter: (event) => {
      if (event.pointerType === "touch") return;
      const el = event.currentTarget;
      clear();
      if (showing.current || performance.now() - tipHiddenAt < TIP_WARM_MS) show(el, text);
      else timer.current = window.setTimeout(() => show(el, text), TIP_DELAY_MS);
    },
    onPointerLeave: (event) => {
      if (event.pointerType !== "touch") hide(TIP_HIDE_MS);
    },
    onPointerDown: (event) => {
      if (event.pointerType !== "touch") return;
      const el = event.currentTarget;
      clear();
      timer.current = window.setTimeout(() => show(el, text), TIP_PRESS_MS);
    },
    onPointerUp: (event) => {
      // A finger lifted: what a long press showed stays a moment to be read; a tap showed nothing.
      if (event.pointerType === "touch") hide(showing.current ? 1500 : 0);
    },
    onPointerCancel: () => hide(0),
    onFocus: (event) => {
      // The keyboard's focus (or one moved there for it), not a press's.
      if (performance.now() < quietFocusUntil) return;
      if (event.currentTarget.matches(":focus-visible") || performance.now() - pressedAt > 400) show(event.currentTarget, text);
    },
    onBlur: () => hide(0),
  });
  return { shown, on };
}

/** The tooltip itself: one for the control, over the part it is about. */
function Tip({ id, tip, said }: { readonly id: string; readonly tip: IntentTip; readonly said: string }) {
  // The level's own tooltip is the description the stop and the slider are given, and says only that; another part's words are shown in one of their own.
  const own = !tip.shown || tip.shown.text === said;
  return (
    <>
      <span id={id} role="tooltip" data-graview-one-face-tip="" data-graview-shown={tip.shown && own ? "" : undefined} style={{ left: tip.shown?.left ?? 0 }}>
        {said}
      </span>
      <span aria-hidden="true" data-graview-one-face-tip="" data-graview-shown={tip.shown && !own ? "" : undefined} style={{ left: tip.shown?.left ?? 0 }}>
        {own ? "" : tip.shown!.text}
      </span>
    </>
  );
}

/** Where this browser keeps whether the legend is shown beside the city. */
const LEGEND_KEY = "graview.one-face.legend";

/** Where this browser keeps whether the control is the three levels or a slider. */
const CONTROL_KEY = "graview.one-face.control";

/** The keys that go straight to each level, Page, Nearby and City. */
const LEVEL_KEYS = ["1", "2", "3"] as const as readonly string[];

/** Where this browser keeps whether the level's single keys are on (WCAG 2.1.4: they can be turned off). */
const KEYS_KEY = "graview.one-face.keys";
const keysOn = (): boolean => {
  try {
    return window.localStorage.getItem(KEYS_KEY) !== "off";
  } catch {
    return true;
  }
};

/** Typing somewhere: the keys are the field's, not the altitude's. */
const typingIn = (target: EventTarget | null): boolean => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || (target instanceof HTMLElement && target.isContentEditable);

export function OnePlace<S extends AnySchema>({
  context,
  page,
  onFace,
  children,
}: {
  readonly context: PageContext<S>;
  /** The routed page, drawn once into this element before the face arrived: moved into the sheet, never drawn again (`router.tsx`). */
  readonly page?: HTMLElement | null | undefined;
  /** Told the face once it is here, and null once it goes: the page, drawn where it was first drawn, reads the face through it. */
  readonly onFace?: ((face: OneFace | null) => void) | undefined;
  /** The page, where it is drawn here (a server's drawing, where nothing moves). */
  readonly children?: ReactNode;
}) {
  const { views } = useGraview<S>();
  const store = context.store as unknown as PageContext<AnySchema>["store"];
  const schema = store.schema as AnySchema;
  // The views' signs say what their records are now: drawn again as the store changes.
  const tick = useStoreTick(store);
  const location = useLocation();
  const navigate = useNavigate();
  const base = useHref("/").replace(/\/$/, "");
  const address = `${location.pathname}${location.search}`;
  const has = useCallback((id: string) => store.graph.getNode(id)?.kind as string | undefined, [store]);
  const placeKinds = useCallback((as: string) => [...new Set(views.places().filter((place) => place.as === as).flatMap((place) => (place.kind ? [place.kind as string] : [])))], [views]);
  const where = useMemo(() => whereOf(schema, has, location.pathname, placeKinds), [schema, has, location.pathname, placeKinds]);
  const [size, setView] = useState(() => (typeof window === "undefined" ? { width: 1280, height: 800 } : windowSize()));
  /* The app's bar, fixed at the window's top at every level: its slot, and how tall it stands. */
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const barRoot = useRef<HTMLDivElement | null>(null);
  const holdBar = useCallback((el: HTMLDivElement | null) => {
    barRoot.current = el;
    setBar(el);
  }, []);
  /*
   * THE KEYBOARD LANDS SOMEWHERE ON THE BAR TOO. The bar stands outside the
   * page's root, which keeps the rule for what the page holds; a control in
   * its menus that goes away or is disabled under the keyboard — the seat's
   * button once its turn is taken, in the bell's Activity — gives the
   * keyboard to what still stands around it, as it does on the page.
   */
  useTheKeyboardLandsSomewhere(barRoot);
  const [barHeight, setBarHeight] = useState(0);
  /*
   * THE ROOM A HOST KEEPS ABOVE THE BAR (Graview HQ feature:f-host-top-inset):
   * `--graview-host-top`, on the document or any element around the face (the
   * mount's `hostTop` writes it on the embed's), read as the height of an
   * element sized by it, so any length a host writes is read in pixels, and
   * read again as it changes. A face held to a box is where its host put the
   * box, and keeps none.
   */
  const hostProbe = useRef<HTMLDivElement | null>(null);
  const [hostTop, setHostTop] = useState(0);
  useEffect(() => {
    if (!bar || typeof ResizeObserver === "undefined") return;
    const measure = () => setBarHeight(Math.ceil(bar.getBoundingClientRect().height));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [bar]);
  /* A host that draws the bar itself (an embed's) is handed the slot, and draws its bar there. */
  const toldSlot = context.onBarSlot;
  useLayoutEffect(() => {
    if (!toldSlot) return;
    toldSlot(bar);
    return () => toldSlot(null);
  }, [bar, toldSlot]);
  /*
   * THE PANEL AS THE PERSON SIZED IT: dragged by its inner edge, or stepped
   * by the arrow keys there — a desk's panel's width, a phone's sheet's
   * height (the share of the window above it). Kept in this browser for
   * this app (its address and its name: two apps on one host keep their
   * own), for the moves between levels to start and end from, and over the
   * width the panel opens at (`context.panel`, 55% of a desk's window).
   */
  const phoneNow = size.width <= PHONE;
  const appKey = `${base || "/"}|${context.app?.name ?? context.brand?.name ?? (schema.kinds as readonly string[]).join(",")}`;
  const panelKey = panelStoreKey(appKey, phoneNow);
  const [panelSize, setPanelSize] = useState<number | undefined>(() => {
    try {
      const kept = typeof window === "undefined" ? null : window.localStorage.getItem(panelStoreKey(appKey, windowSize().width <= PHONE));
      return kept === null ? undefined : Number(kept) || undefined;
    } catch {
      return undefined;
    }
  });
  // Across the phone's width the size is the other device's: read again for it.
  useEffect(() => {
    try {
      const kept = window.localStorage.getItem(panelKey);
      setPanelSize(kept === null ? undefined : Number(kept) || undefined);
    } catch {
      setPanelSize(undefined);
    }
  }, [panelKey]);
  /** The size, now; kept in this browser once the hand lets go (`keepPanel`), not on every move. */
  const sizePanel = useCallback((to: number | undefined) => setPanelSize(to), []);
  const panelHeld = useRef(panelSize);
  panelHeld.current = panelSize;
  const keepPanel = useCallback(() => {
    try {
      const to = panelHeld.current;
      if (to === undefined) window.localStorage.removeItem(panelKey);
      else window.localStorage.setItem(panelKey, String(Math.round(to * 1000) / 1000));
    } catch {
      // A browser that keeps nothing keeps the size for this visit.
    }
  }, [panelKey]);
  const share = context.panel;
  const view = useMemo(() => ({ ...faceView(size, { host: hostTop, bar: barHeight }), ...(panelSize !== undefined ? { panel: panelSize } : {}), ...(share !== undefined ? { share } : {}) }), [size, hostTop, barHeight, panelSize, share]);
  const motion = useRef<Motion>({ level: where.type === "overview" ? CITY : null, scrub: 0, scrubbing: false, held: false, resizing: false });
  // What the camera says: the level rested at or headed for, and whether the page is out of the window.
  const [now, setNow] = useState<{ level: number; away: boolean; moving: boolean }>({ level: PAGE, away: where.type === "overview", moving: false });
  const sheet = useRef<HTMLDivElement>(null);
  const connected = useRef<HTMLDivElement>(null);
  const fab = useRef<HTMLDivElement>(null);
  const boardLayer = useRef<HTMLDivElement>(null);
  const boardEls = useRef(new Map<string, HTMLButtonElement>());
  /** The board last given the keyboard at the city: the button that comes down goes into it. */
  const chosen = useRef<string | null>(null);
  /** Put down at the city by a press on the ground or Escape: the keyboard is not put back on a view until a level is moved. */
  const deselected = useRef(false);
  const kept = useRef<{ readonly scrollY: number; readonly address: string } | null>(null);
  /*
   * THE FRAME: the window, or the box the face is held to (`inBox`) — the
   * element marked `data-graview-one-face-box` that holds it, the
   * containing block of every layer below. Its size is the view's, and the
   * page scrolls inside it rather than the window.
   */
  // Embedded, held to a box unless its host says otherwise (the embed says `false` where the host's page is the app).
  const inBox = context.inBox ?? context.embedded === true;
  const frame = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const probe = hostProbe.current;
    if (inBox || !probe) {
      setHostTop(0);
      return;
    }
    const measure = () => {
      const tall = Math.max(0, Math.round(probe.getBoundingClientRect().height));
      setHostTop((was) => (was === tall ? was : tall));
    };
    measure();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    watch?.observe(probe);
    return () => watch?.disconnect();
  }, [inBox]);
  /* What stands under the bar and places itself from the window (a banner, the Talk panel) is told the room moved. */
  const hostTopWas = useRef(0);
  useEffect(() => {
    if (hostTopWas.current === hostTop) return;
    hostTopWas.current = hostTop;
    window.dispatchEvent(new Event("resize"));
  }, [hostTop]);
  useLayoutEffect(() => {
    const box = inBox ? (sheet.current?.parentElement?.closest<HTMLElement>(`[${ONE_FACE_BOX}]`) ?? null) : null;
    frame.current = box;
    if (!box) {
      const resized = () => setView(windowSize());
      resized();
      window.addEventListener("resize", resized);
      return () => window.removeEventListener("resize", resized);
    }
    const resized = () => setView((was) => {
      const next = boxSize(box);
      return next.width === was.width && next.height === was.height ? was : next;
    });
    resized();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resized);
    watch?.observe(box);
    window.addEventListener("resize", resized);
    return () => {
      watch?.disconnect();
      window.removeEventListener("resize", resized);
    };
  }, [inBox]);
  /** Where the page is scrolled: the window's scroll, or the page's own in a box. */
  const scrolledTo = (): number => (frame.current ? (sheet.current?.scrollTop ?? 0) : window.scrollY);

  /*
   * THE BOARDS: every page and view the app offers — its home, each kind's
   * list, each lens, as the bar's places list them, lists and lenses alike
   * — and, on a record's page, that record's own.
   */
  const boards = useMemo<readonly Board[]>(() => {
    const places = barPlaces({ store: store as never, principal: context.principal, views: context.views }).filter((place) => !place.hidden);
    /*
     * WHAT EACH BOARD SAYS IT IS. A view's board listed the first records of
     * its kind, as its kind's list did: ten views on a rich app drew alike,
     * and none looked like itself. A list's board says how many it holds
     * and its first; a view's says whose view it is, over its own
     * title; the home's and the connections' say what they are.
     */
    const out: Board[] = places.map((place) => {
      const where = whereOf(schema, has, place.path.split("?")[0]!, placeKinds);
      const list = where.type === "list";
      const kind = place.kind as string | undefined;
      const seen = kind ? countSeen(store, undefined, { kind }) : { count: 0, exact: true };
      const count = seen.count;
      const says =
        place.group === "home"
          ? "Front page"
          : place.key === "connections"
            ? "The kinds, linked"
            : list && kind
              ? count === 0 && seen.exact
                ? `No ${pluralOf(store, kind).toLowerCase()} yet`
                : countedSeen(store.schema, kind, seen)
              : kind
                ? `View · ${pluralOf(store, kind).toLowerCase()}`
                : "A view";
      return {
        key: place.key,
        label: place.label,
        path: place.path,
        eyebrow: place.group === "home" ? "home" : place.group === "lists" ? "list" : "view",
        says,
        lines: list && kind ? firstOf(store, [kind]).slice(0, 1) : [],
        kind: place.kind,
        where,
      };
    });
    if (where.type === "record") {
      const node = store.graph.getNode(where.id);
      out.push({ key: `record:${where.id}`, label: node ? labelOf(store.schema.tryDefinition(node.kind as string), node as never) : where.id, path: recordPath(schema, where.kind, where.id), eyebrow: "page", says: "", lines: [], kind: where.kind, where });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, context.principal, context.views, schema, has, placeKinds, where, tick]);
  const current = boardKeyOf(where, boards);
  /* While the history is played, a view that comes into being rises out of the city, and one that goes sinks back into it. */
  const rising = Boolean(usePlayback()?.open) && !lessMotion();
  const { drawn: standing, leaving, sunk } = useLeavingBoards(boards, rising, boardEls);

  /** Out of the window: where the page was scrolled, for the page as it moves and for the way back in. */
  const keep = () => {
    if (!now.away && !kept.current) kept.current = { scrollY: scrolledTo(), address };
  };
  const goLevel = useCallback(
    (level: number) => {
      const to = Math.max(PAGE, Math.min(CITY, level));
      if (to > PAGE) keep();
      motion.current.level = to;
      // The page leaves the window in this commit, so the first frame of the move draws it where it was.
      if (to > PAGE) setNow((was) => (was.away ? was : { ...was, away: true }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [now.away, address],
  );

  /* Out of the window, the page keeps its own scroll; in again, the window takes it back. */
  useLayoutEffect(() => {
    const plane = sheet.current;
    if (!plane) return;
    if (now.away) {
      if (kept.current) plane.scrollTop = kept.current.address === address ? kept.current.scrollY : 0;
      return;
    }
    const was = kept.current;
    kept.current = null;
    if (!was) return;
    const top = was.address === address ? was.scrollY : 0;
    // In a box the page scrolls itself, and the host's window is left where it is.
    if (frame.current) plane.scrollTop = top;
    else window.scrollTo({ left: 0, top, behavior: "instant" as ScrollBehavior });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now.away]);

  /* The overview's own address is the city, standing over the home: the address the home's. */
  useEffect(() => {
    if (where.type !== "overview") return;
    motion.current.level = CITY;
    setNow((was) => ({ ...was, away: true }));
    navigate(`/${location.search}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where.type]);

  /** Another place, at a level: its address, and the camera asked to that level there. */
  /*
   * THE PAGE CHOSEN IS DRAWN FIRST, THEN IT MOVES. Asked for at the same
   * moment as the address, the level began to move the page that was being
   * left while the chosen one's route was still drawing — on a slow machine
   * one long task, which landed inside the move as a leap. The level is
   * asked once the new address has drawn and been painted.
   */
  const pendingLevel = useRef<{ readonly path: string; readonly level: number } | null>(null);
  useEffect(() => {
    const pending = pendingLevel.current;
    if (!pending || pending.path !== location.pathname) return;
    pendingLevel.current = null;
    const frame = requestAnimationFrame(() => {
      motion.current.level = pending.level;
    });
    return () => cancelAnimationFrame(frame);
  }, [location.pathname]);
  const openAt = useCallback(
    (path: string, level: number) => {
      // The page this is (asked by its path alone, or narrowed as it is): only the level moves. Narrowed otherwise (`/problems?kind=…` from `/problems`), it is gone to.
      if (path.includes("?") ? path === `${location.pathname}${location.search}` : path === location.pathname) return goLevel(level);
      if (level > PAGE) keep();
      kept.current = level > PAGE ? { scrollY: 0, address: path } : null;
      pendingLevel.current = { path: path.split("?")[0]!, level };
      if (level > PAGE) setNow((was) => (was.away ? was : { ...was, away: true }));
      navigate(path);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.pathname, goLevel, navigate],
  );
  const openRecord = useCallback(
    (id: string, level: number) => {
      const kind = has(id);
      if (kind) openAt(recordPath(schema, kind, id), level);
    },
    [has, schema, openAt],
  );
  /* A kind's list said for roles this seat holds none of is not opened from the scene (Graview HQ feature:f-kind-list-roles-every-door): its records still are. */
  const opensList = useCallback((kind: string) => listSeenBy(context.views?.items?.(), kind, context.principal), [context.views, context.principal]);
  /* A press that would open such a list says why it opens nothing (Graview HQ feature:f-kind-list-roles-last-doors): heard politely and seen at the foot of the page, then gone. */
  const [listKept, setListKept] = useState<{ readonly sentence: string; readonly at: number } | null>(null);
  useEffect(() => {
    if (!listKept) return;
    const gone = setTimeout(() => setListKept(null), 3200);
    return () => clearTimeout(gone);
  }, [listKept]);
  const openKind = useCallback(
    (kind: string, level: number) => {
      // A place that shows this kind is already its page.
      if (where.type === "place" && where.kinds.includes(kind)) return goLevel(level);
      if (opensList(kind)) openAt(`/${pluralSlug(schema, kind)}`, level);
      else setListKept({ sentence: `The list of ${pluralLabel(schema, kind).toLowerCase()} is not open to you.`, at: Date.now() });
    },
    [schema, where, goLevel, openAt, opensList],
  );

  const resolve = useCallback(
    (pathname: string): PageWhere | null => {
      const path = base && pathname.startsWith(base) ? pathname.slice(base.length) || "/" : pathname;
      const found = whereOf(schema, has, path, placeKinds);
      return found.type === "record" || found.type === "list" ? found : null;
    },
    [base, schema, has, placeKinds],
  );

  /** Into a board, beside the city: this page's own, or another's. */
  const intoBoard = useCallback(
    (key: string) => {
      const board = boards.find((one) => one.key === key);
      if (!board || key === current) return goLevel(PANEL);
      openAt(board.path, PANEL);
    },
    [boards, current, goLevel, openAt],
  );
  /** To a level from here: from the city down, into the board the keyboard chose, if it chose another. */
  const goTo = useCallback(
    (level: number) => {
      const to = Math.max(PAGE, Math.min(CITY, level));
      if (now.level === CITY && to < CITY && chosen.current && chosen.current !== current) {
        const board = boards.find((one) => one.key === chosen.current);
        if (board) return openAt(board.path, to);
      }
      goLevel(to);
    },
    [now.level, current, boards, goLevel, openAt],
  );
  const rise = useCallback(() => goTo(now.level + 1), [goTo, now.level]);
  const descend = useCallback(() => goTo(now.level - 1), [goTo, now.level]);

  /*
   * A PINCH, OR CTRL AND THE WHEEL, SCRUBS THE ALTITUDE: on the page and on
   * the panel this face moves the camera itself, as far as the hand goes;
   * over the city the Scene's own hand zooms it, and the level stays.
   * Nothing snaps: let go, it settles to the nearest level.
   * Alt and the up arrow rise a level, Alt and the down arrow (or Escape)
   * come down one — never while the keys are writing in a field.
   */
  /**
   * NO VIEW CHOSEN: the keyboard off every view, onto the views' own group,
   * and the city as it is. A press on bare ground at the city does it, and
   * Escape there.
   */
  const deselect = useCallback(() => {
    chosen.current = null;
    deselected.current = true;
    boardLayer.current?.focus({ preventScroll: true });
  }, []);
  /** Out of the window's flow, ready for a hand to move the camera. */
  const beginAway = useCallback(() => {
    if (latest.current.now.away) return;
    latest.current.keep();
    setNow((was) => (was.away ? was : { ...was, away: true }));
  }, []);
  const onGround = useCallback(() => {
    if (latest.current.now.level === CITY && !latest.current.now.moving) latest.current.deselect();
  }, []);
  const latest = useRef({ now, rise, descend, deselect, keep, goTo });
  latest.current = { now, rise, descend, deselect, keep, goTo };
  useEffect(() => {
    const onPage = (target: EventTarget | null) => target instanceof Node && sheet.current?.contains(target) === true;
    const begin = () => {
      if (!latest.current.now.away) {
        latest.current.keep();
        setNow((was) => (was.away ? was : { ...was, away: true }));
      }
    };
    let pinch: number | null = null;
    const apart = (touches: TouchList) => Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);
    const touchStart = (event: TouchEvent) => {
      motion.current.held = event.touches.length > 0;
      /*
       * A PINCH IS THE BROWSER'S OWN ON THE PAGE: there it zooms the page's
       * words for whoever needs them larger, and a level is moved by the
       * control, its keys, or Alt and the arrows. Ctrl and the wheel, a
       * trackpad's pinch, are the browser's own over the page too. Beside the
       * city two fingers on the page scrub the altitude; over the city, and
       * at the City, the Scene's own hand zooms the camera.
       */
      const nearby = latest.current.now.level === PANEL && latest.current.now.away && !latest.current.now.moving;
      const mine = nearby && onPage(event.touches[0]?.target ?? null) && onPage(event.touches[1]?.target ?? null);
      pinch = event.touches.length === 2 && mine ? apart(event.touches) : null;
    };
    const touchMove = (event: TouchEvent) => {
      if (pinch === null || event.touches.length !== 2) return;
      event.preventDefault();
      begin();
      const distance = apart(event.touches);
      // Fingers together is out: the altitude rises as far as they have closed.
      motion.current.scrub += Math.log(pinch / distance) * 1.6;
      pinch = distance;
    };
    const touchEnd = (event: TouchEvent) => {
      motion.current.held = event.touches.length > 0;
      if (event.touches.length < 2) pinch = null;
    };
    /*
     * A TRACKPAD'S PINCH OVER THE PANEL (ctrl and the wheel, as the browser
     * says one) steps the level, as two fingers on a phone's sheet do: it
     * scrubs the altitude, Page↔Nearby↔City, settling to the nearest when let
     * go. Over the city beside it the same pinch is the city's own and only
     * zooms the camera (`one-place-city.tsx`); a plain scroll over the panel
     * scrolls the page. At Page the pinch is the browser's own.
     */
    /*
     * SAFARI'S TRACKPAD PINCH is a GestureEvent, its `scale` how far the
     * fingers have gone since they began: over the panel it scrubs the
     * altitude as a pinch on a phone's sheet does (and the page is not
     * zoomed by the browser while it is out of the window). Two fingers on
     * glass are the touches' (above), never read twice.
     */
    let gestureFrom: number | null = null;
    const gestureStart = (event: Event) => {
      const now = latest.current.now;
      if (!onPage(event.target) || !now.away || pinch !== null) return;
      event.preventDefault();
      gestureFrom = now.level === PANEL && !now.moving ? 1 : null;
    };
    const gestureChange = (event: Event) => {
      if (!onPage(event.target) || !latest.current.now.away || pinch !== null) return;
      event.preventDefault();
      if (gestureFrom === null) return;
      const scale = (event as Event & { scale?: number }).scale ?? 1;
      if (!(scale > 0)) return;
      begin();
      motion.current.held = true;
      // Fingers together is out: the altitude rises as far as they have closed.
      motion.current.scrub += Math.log(gestureFrom / scale) * 1.6;
      gestureFrom = scale;
    };
    const gestureEnd = () => {
      if (gestureFrom !== null) motion.current.held = false;
      gestureFrom = null;
    };
    const wheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !onPage(event.target)) return;
      // Safari says a pinch as a gesture as well: read once, from the gesture.
      if (gestureFrom !== null) {
        event.preventDefault();
        return;
      }
      const now = latest.current.now;
      if (!now.away) return;
      // Out of the window, the browser never zooms the page under the hand: the pinch is the face's.
      event.preventDefault();
      if (!motion.current.scrubbing && (now.level !== PANEL || now.moving)) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      begin();
      // Fingers together (the wheel's down) is out: the altitude rises as far as the camera's zoom would fall.
      motion.current.scrub += event.deltaY * unit * 0.016;
    };
    const key = (event: KeyboardEvent) => {
      // Never with the browser's own chords (its zoom is Cmd or Ctrl and plus, minus, 0), never while the keys are writing, never into a view's frame.
      const target = (event.composedPath()[0] ?? event.target) as EventTarget | null;
      if (event.defaultPrevented || event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.shiftKey || typingIn(target)) return;
      // In a box, only while the keyboard is in it: on somebody else's page a key pressed elsewhere is that page's, and moves no face in it.
      if (frame.current && !(event.target instanceof Node && frame.current.contains(event.target))) return;
      // Where the keys mean something of their own — a menu, a list to type into, a grid — they are theirs.
      if (target instanceof Element && target.closest('[role="menu"], [role="listbox"], [role="combobox"], [role="grid"], [role="textbox"], [role="spinbutton"], [role="tree"], [data-testid="talk-panel"]')) return;
      if (document.querySelector("[data-graview-overlay]:not([hidden])")) return;
      const level = latest.current.now.level;
      // 1, 2 and 3: Page, Nearby and City. [ and ]: down and up a level — unless the keys were turned off in the legend.
      if (!event.altKey && !keysOn()) {
        if (LEVEL_KEYS.includes(event.key) || event.key === "[" || event.key === "]") return;
      }
      const stop = !event.altKey ? LEVEL_KEYS.indexOf(event.key) : -1;
      if (stop >= 0) {
        event.preventDefault();
        // The level's own key, at Nearby or the City, brings the camera back to that level's framing after a hand moved it.
        if (stop !== level || level > PAGE) latest.current.goTo(stop);
        return;
      }
      const up = (event.altKey && event.key === "ArrowUp") || (!event.altKey && event.key === "]");
      // Escape at the city puts down the view the keyboard chose, and stays at the city; below it, it comes down a level.
      if (!event.altKey && event.key === "Escape" && level === CITY) {
        if (boardLayer.current?.contains(document.activeElement)) {
          event.preventDefault();
          latest.current.deselect();
        }
        return;
      }
      const down = (event.altKey && event.key === "ArrowDown") || (!event.altKey && (event.key === "Escape" || event.key === "["));
      if (up && level < CITY) {
        event.preventDefault();
        latest.current.rise();
      } else if (down && level > PAGE) {
        event.preventDefault();
        latest.current.descend();
      }
    };
    window.addEventListener("touchstart", touchStart, { passive: true, capture: true });
    window.addEventListener("touchmove", touchMove, { passive: false, capture: true });
    window.addEventListener("touchend", touchEnd, { capture: true });
    window.addEventListener("touchcancel", touchEnd, { capture: true });
    window.addEventListener("wheel", wheel, { passive: false, capture: true });
    window.addEventListener("gesturestart", gestureStart, { passive: false, capture: true });
    window.addEventListener("gesturechange", gestureChange, { passive: false, capture: true });
    window.addEventListener("gestureend", gestureEnd, { capture: true });
    document.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("touchstart", touchStart, { capture: true });
      window.removeEventListener("touchmove", touchMove, { capture: true });
      window.removeEventListener("touchend", touchEnd, { capture: true });
      window.removeEventListener("touchcancel", touchEnd, { capture: true });
      window.removeEventListener("wheel", wheel, { capture: true });
      window.removeEventListener("gesturestart", gestureStart, { capture: true });
      window.removeEventListener("gesturechange", gestureChange, { capture: true });
      window.removeEventListener("gestureend", gestureEnd, { capture: true });
      document.removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onAltitude = useCallback((told: { level: number; away: boolean; moving: boolean }) => {
    setNow((was) => (was.level === told.level && was.away === told.away && was.moving === told.moving ? was : told));
  }, []);

  /*
   * WHERE THE KEYBOARD WAITS. At the city the page takes none: it waits on
   * this page's own board, laid over it, unless it is already on a board or
   * the button. Headed back down, a keyboard left on a board (going out of
   * reach) goes to the page's title.
   */
  const cameFrom = useRef(now.level);
  /** The control's stop the keyboard waits on through a move to the Map (`holdOnControl`), and the board it was on, if one was. */
  const held = useRef<{ readonly on: HTMLElement; readonly from: HTMLElement | null } | null>(null);
  /** A board that let the keyboard go to nothing, and when: the boards go out of reach in the camera's frame, which can come before the commit that says a move began. */
  const dropped = useRef<{ readonly el: HTMLElement; readonly at: number } | null>(null);
  useEffect(() => {
    const layer = boardLayer.current;
    if (!layer) return;
    const out = (event: FocusEvent) => {
      if (event.relatedTarget === null && event.target instanceof HTMLElement) dropped.current = { el: event.target, at: performance.now() };
    };
    layer.addEventListener("focusout", out);
    return () => layer.removeEventListener("focusout", out);
  }, []);
  useLayoutEffect(() => {
    const active = document.activeElement;
    // In a box of somebody else's page the keyboard is placed only while it is in the box: opening at a level, or moved by the host, it is not taken from the host's page.
    if (frame.current && !(active instanceof Node && frame.current.contains(active))) {
      cameFrom.current = now.level;
      held.current = null;
      return;
    }
    const onBoards = boardLayer.current?.contains(active) === true;
    // Only a move between levels places the keyboard: a page that opens at Page leaves it where the routed face puts it, as the derived pages do.
    const moved = cameFrom.current !== now.level;
    cameFrom.current = now.level;
    // Still where a move to the Map put it to wait.
    const holding = held.current !== null && active === held.current.on ? held.current : null;
    if (now.level === CITY && now.moving) {
      if (holding) return;
      held.current = null;
      // On the page (inert from this commit), on a board (out of reach until the move ends), or fallen already: it waits on the control.
      const falling = active === null || active === document.body || sheet.current?.contains(active) === true || onBoards;
      if (!falling) return;
      const on = holdOnControl(fab.current);
      const fell = dropped.current && performance.now() - dropped.current.at < 500 && (active === null || active === document.body) ? dropped.current.el : null;
      dropped.current = null;
      if (on) held.current = { on, from: onBoards ? (active as HTMLElement) : fell };
      return;
    }
    held.current = null;
    if (now.level === CITY) {
      // A board it was on before a move at the Map takes it back, where the board is still reached.
      const from = holding?.from;
      if (from && from.isConnected && !from.closest("[inert], [data-graview-leaving]") && from.style.pointerEvents !== "none") {
        from.focus({ preventScroll: true });
        if (document.activeElement === from) return;
      }
      if (deselected.current || (!holding && (onBoards || fab.current?.contains(active) || bar?.contains(active)))) return;
      // Not held through a move, the keyboard is placed only where nobody put it: fallen to nothing, or on the page the city made inert. A field a person opened beside the face (Chat's) keeps it through a move that starts and ends at the Map, as the city refitting beside a docked panel is.
      if (!holding && !(active === null || active === document.body || sheet.current?.contains(active) === true)) return;
      const own = boardEls.current.get(current);
      own?.focus({ preventScroll: true });
      // Its own board under the bar is not reached (inert): the keyboard goes to the first board that is, or to the level control, never left on the page's body.
      if (!own || document.activeElement !== own) {
        const reached = [...boardEls.current.values()].find((el) => !el.inert && el.style.pointerEvents !== "none" && !el.hasAttribute("data-graview-leaving"));
        (reached ?? fab.current?.querySelector<HTMLElement>("button, [role='slider']"))?.focus({ preventScroll: true });
      }
      return;
    }
    chosen.current = null;
    deselected.current = false;
    if (!onBoards && !holding && (active !== document.body || !moved)) return;
    const title = sheet.current?.querySelector<HTMLElement>("main h1, h1:not([data-graview-app-bar] h1)");
    /*
     * A page with no title of its own (a view drawn in place of a record's
     * page) takes the keyboard on its main part; only a page with none of
     * that either puts it on the control — on the level it is at, its
     * tooltip quiet: the first stop lit by a focus ring, "Page (1)" up, read
     * as a second level chosen.
     */
    const landing = title ?? sheet.current?.querySelector<HTMLElement>("main, [role=main]") ?? null;
    if (landing) {
      if (!landing.hasAttribute("tabindex")) {
        landing.setAttribute("tabindex", "-1");
        if (landing !== title) landing.setAttribute("data-graview-focus-landing", "");
      }
      landing.focus({ preventScroll: true });
    } else {
      quietFocusUntil = performance.now() + 400;
      (fab.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? fab.current?.querySelector<HTMLButtonElement>("button"))?.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now.level, now.moving, current, bar]);

  const face = useMemo<OneFace>(() => ({ level: now.level, goLevel, openRecord, openPath: openAt, bar }), [now.level, goLevel, openRecord, openAt, bar]);
  // The page drawn where it was first drawn reads the face from there: told it as it changes, before the frame is painted.
  useLayoutEffect(() => {
    onFace?.(face);
  }, [face, onFace]);
  useLayoutEffect(() => () => onFace?.(null), [onFace]);
  /* What scrolls the page keeps the room the control and the bar stand in, so the keyboard is never left under either (`focus-clear.ts`). */
  useFocusClear({ control: fab, sheet, bar, ownScroll: now.away || inBox, again: `${now.level}:${now.moving}:${now.away}` });

  const away = now.away;
  /*
   * IN THE PANEL: out of the window and at Nearby or above (headed there,
   * or resting) — the page as a column beside the city, not a full page. The
   * page says so (`data-graview-in-panel`, which each worker view's root
   * takes too), and its gutter and its room above and below are a panel's.
   */
  const inPanel = away && now.level >= PANEL;
  // The page as one element: in the page's own flow while it is read, the window's box and then the panel's once it moves (`one-place-city.tsx` sets its box each frame).
  const sheetStyle: CSSProperties = away
    ? {
        position: "fixed",
        left: 0,
        top: view.top,
        width: view.width,
        height: view.height - view.top,
        // At the city it is its board, and scrolls nothing: no scrollable region holding nothing the keyboard reaches.
        overflowY: now.level >= CITY && !now.moving ? "hidden" : "auto",
        overflowX: "hidden",
        zIndex: ONE_FACE_LAYERS.page,
        background: "var(--graview-ground, Canvas)",
        boxShadow: "0 18px 50px rgba(0,0,0,0.20)",
        outline: "1px solid var(--graview-edge)",
        // At the city it takes no pointer: its board, laid over it, does.
        pointerEvents: now.level >= CITY || now.moving ? "none" : "auto",
        willChange: "transform, left, top, width, height",
        // Its own sizes for its words: it is a narrower page as a panel.
        containerType: "inline-size",
        // Out of the window's flow the page is under the bar already: the room it kept for it is none.
        ["--graview-one-face-bar" as string]: "0px",
        // Its gutter and its room above and below: set each frame by the city part, from the altitude (`frameSpacingAt`), so they move with the page's box.
      }
    : inBox
      ? {
          /*
           * READ IN A BOX, the page is the box's under the bar, and scrolls
           * itself: the window's box is the box's (the containing block of
           * every layer here), so it is already where stepping out begins,
           * and the host's page scrolls on around it.
           */
          position: "fixed",
          left: 0,
          top: view.top,
          width: view.width,
          height: view.height - view.top,
          overflowY: "auto",
          overflowX: "hidden",
          overscrollBehavior: "contain",
          zIndex: ONE_FACE_LAYERS.page,
          background: "var(--graview-ground, Canvas)",
          containerType: "inline-size",
          ["--graview-one-face-bar" as string]: "0px",
          ...(frameSpacing(false) as CSSProperties),
        }
      : { display: "contents", ["--graview-one-face-bar" as string]: `${view.top}px`, ...(frameSpacing(false) as CSSProperties) };
  const subject = where.type === "record" ? where.id : null;
  const whole = useWholeView(sheet, `${where.type}:${subject ?? ""}`);

  /* The arrow keys among the boards: the nearest that way. */
  const boardKeys = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const ways: Record<string, "left" | "right" | "up" | "down"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
    const way = ways[event.key];
    if (!way || event.altKey || event.metaKey || event.ctrlKey) return;
    const at = (event.target as Element).closest<HTMLButtonElement>("[data-graview-board]");
    if (!at) return;
    const boxOf = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    };
    const others = [...boardEls.current.entries()].filter(([, el]) => el !== at && Number(el.style.opacity || 0) > 0.5 && el.getBoundingClientRect().width > 0).map(([key, el]) => ({ key, box: boxOf(el) }));
    const next = nearestThatWay(boxOf(at), others, way);
    event.preventDefault();
    if (next) boardEls.current.get(next)?.focus({ preventScroll: true });
  };

  return (
    <OneFaceContext.Provider value={face}>
      {/* THE APP'S BAR, fixed at the window's top over the page and the city alike: the shell draws it here (`page-shell.tsx`). First in the document, as the derived pages have it, so Tab reaches the bar before the page's own links at every level; its layer, not its place, sets it over the rest. */}
      <div ref={hostProbe} aria-hidden="true" data-graview-host-top="" style={{ position: "fixed", left: 0, top: 0, width: 0, height: "var(--graview-host-top, 0px)", visibility: "hidden", pointerEvents: "none" }} />
      <div ref={holdBar} data-testid="one-place-bar" data-graview-one-face-bar="" style={{ position: "fixed", left: 0, right: 0, top: view.host, zIndex: ONE_FACE_LAYERS.bar, background: "var(--graview-ground, Canvas)" }} />
      <Suspense fallback={null}>
        <OnePlaceCity where={where} out={now.away} frame={frame} sheet={sheet} connected={connected} boards={standing} current={current} boardEls={boardEls} boardLayer={boardLayer} fab={fab} view={view} lessMotion={lessMotion()} resolve={resolve} openRecord={openRecord} openKind={openKind} opensList={opensList} onGround={onGround} motion={motion} onAltitude={onAltitude} {...(context.sceneRules ? { sceneRules: context.sceneRules } : {})} />
      </Suspense>
      <p role="status" aria-live="polite" data-graview-list-kept="" style={listKept ? LIST_KEPT : LIST_KEPT_UNSEEN}>
        {listKept ? <span key={listKept.at}>{listKept.sentence}</span> : null}
      </p>
      <div ref={sheet} data-graview-one-place={now.level} {...(away ? { "data-graview-away": "" } : {})} {...(inPanel ? { "data-graview-in-panel": "" } : {})} data-graview-standing-on={where.type === "record" ? where.id : where.type === "list" ? `kind:${where.kind}` : where.type} style={sheetStyle}>
        <div {...(now.level >= CITY ? { inert: true, "aria-hidden": true } : {})} style={away ? { minHeight: "100%", display: "flex", flexDirection: "column" } : { display: "contents" }}>
          {/* Under a host's bar (an embed's, in the slot) the shell keeps no room for it: the page keeps it here. */}
          {context.embedded ? <div aria-hidden="true" data-graview-bar-room="" style={{ height: "var(--graview-one-face-bar, 0px)", flex: "0 0 auto" }} /> : null}
          {/* Over a view that is the record's whole page, what it is linked to comes first: seen, and reached by the keyboard and a screen reader, before the view. */}
          {away && subject && whole ? <Connected store={store} id={subject} box={connected} sheet={sheet} openRecord={openRecord} whole /> : null}
          {page ? <HeldHere host={page} /> : children}
          {/* What the record is linked to, grown into the page as it becomes the panel: its rows the lines leave from. */}
          {away && subject && !whole ? <Connected store={store} id={subject} box={connected} sheet={sheet} openRecord={openRecord} whole={false} /> : null}
          {/* Room at the page's foot only where the control would stand over the page's last words: none where the foot is empty beside it. */}
          {away ? null : <FootRoom fab={fab} sheet={sheet} inBox={inBox} />}
        </div>
      </div>
      {/*
        * THE BOARDS: every page and view of the app, standing on its place
        * at the city. Placed each frame by the city part; this page's own
        * is laid over the page as it stands there, clear, so the keyboard
        * and a press reach it. Under the lines: a line to a building behind
        * a board is drawn over it, never cut by it. Over the page all the
        * same: they follow it in the document, on its layer.
        */}
      <div ref={boardLayer} role="group" aria-label="The app's views" data-testid="one-place-boards" tabIndex={-1} onKeyDown={boardKeys} hidden={now.level < PANEL && !now.moving} style={{ position: "fixed", left: 0, top: 0, width: 0, height: 0, zIndex: ONE_FACE_LAYERS.page, ...belowTheStrip(view.host) }}>
        {standing.map((board) => (
          <button
            key={board.key}
            ref={(el) => {
              if (el) boardEls.current.set(board.key, el);
              else boardEls.current.delete(board.key);
            }}
            type="button"
            data-graview-board={board.key}
            {...(rising ? { "data-graview-rising": "" } : {})}
            {...(leaving.has(board.key) ? { "data-graview-leaving": "", tabIndex: -1, "aria-hidden": true } : {})}
            // A board going is gone once its sink has played out and it is flat: the sink's own end, not a clock, nor a rise's that ends in the frame it is marked going.
            onTransitionEnd={leaving.has(board.key) ? (event) => void (event.target === event.currentTarget && event.propertyName === "transform" && flat(event.currentTarget) && sunk(board.key)) : undefined}
            data-graview-board-path={board.path}
            {...(board.key === current ? { "aria-current": "page" as const } : {})}
            aria-label={`${board.label}, ${board.eyebrow}${board.key === current ? ", the one you were on" : ""}`}
            title={board.label}
            onClick={() => intoBoard(board.key)}
            onFocus={() => {
              chosen.current = board.key;
            }}
            className="graview-one-place-board"
            // In the layer's own box, not each a layer of its own: every board's post is drawn under every board (`LOCAL_LAYERS.beneath`), so a post that has to cross another board runs behind its words, never over them.
            style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, padding: 0, margin: 0, border: "none", background: "none", cursor: "pointer", overflow: "visible", display: "block", opacity: 0, color: "inherit", font: "inherit", textAlign: "start" }}
          >
            {board.key === current ? null : <BoardFace board={board} width={boardFaceWidth(view)} height={boardFaceWidth(view) / BOARD_ASPECT} small={smallWindow(view)} />}
          </button>
        ))}
      </div>
      {now.level === PANEL && !now.moving ? <PanelEdge view={view} size={sizePanel} keep={keepPanel} motion={motion} frame={frame} /> : null}
      <Altitude box={fab} level={now.level} moving={now.moving} goTo={goTo} where={where} chosen={chosen} boards={boards} current={current} store={store} motion={motion} begin={beginAway} />
      <style>{ONE_PLACE_CSS}</style>
    </OneFaceContext.Provider>
  );
}

/**
 * A BOARD'S FACE: the top of its page as the page draws it — what it is,
 * its title — at the page's own size, scaled by the city part
 * with the camera, so a board and the page that becomes one read alike.
 * A title too long for it is cut whole, with an ellipsis; the board's own
 * name (`title`, and what a screen reader is told) is the whole of it.
 * Its lines break only between words: where a word is too wide for the
 * line its type is drawn smaller, as far as the face's smallest words,
 * so the word is read whole; one wider still is cut on its own line with
 * an ellipsis, never broken across two (`titleThatFits`).
 */
function BoardFace({ board, width, height, small }: { readonly board: Board; readonly width: number; readonly height: number; readonly small: boolean }) {
  // A small window's face is narrower and its words fewer to a line: its title on two lines, broken between words.
  // A title drawn smaller to keep a word whole goes no smaller than what the face says it is: a phone's board is drawn with that at 9 pixels.
  const sizes = small ? { pad: "16px 16px 0", says: "2.125rem", title: "2.25rem", least: "2.125rem" } : { pad: "22px 34px 0", says: "2.25rem", title: "3.5rem", least: "2.25rem" };
  const titleEl = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<TitleFit | null>(null);
  useLayoutEffect(() => {
    const el = titleEl.current;
    if (!el) return;
    const measure = () => {
      const pen = measuringPen();
      if (!pen || el.clientWidth === 0) return;
      const style = getComputedStyle(el);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      pen.font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(sizes.title) * rem}px ${style.fontFamily}`;
      // A pixel spare: the page's own line and the pen's may round apart.
      const next = titleThatFits(board.label, el.clientWidth - 1, (text) => pen.measureText(text).width, parseFloat(sizes.least) / parseFloat(sizes.title));
      setFit((was) => (sameFit(was, next) ? was : next));
    };
    measure();
    // The boards' layer is put away below Nearby, where the title has no width to measure: measured again once it has one.
    const shown = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => measure());
    shown?.observe(el);
    // A typeface still loading draws wider or narrower once it has: measured again then.
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) measure();
    });
    // And each typeface that loads later, as a page's own brand may.
    const loaded = () => measure();
    document.fonts?.addEventListener?.("loadingdone", loaded);
    return () => {
      live = false;
      shown?.disconnect();
      document.fonts?.removeEventListener?.("loadingdone", loaded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.label, width, small]);
  // In the reader's own units: the title's size, as much smaller as its widest word asked.
  const titleSize = fit && fit.size < 1 ? `calc(${sizes.title} * ${fit.size.toFixed(4)})` : sizes.title;
  const hue = board.kind ? `hsl(${Math.round(hueFor(board.kind))} 55% 52%)` : "var(--graview-accent)";
  const view = board.eyebrow === "view";
  return (
    <div data-graview-board-face="" aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, width, height, transformOrigin: "0 0", background: "var(--graview-ground, Canvas)", border: "3px solid var(--graview-edge)", borderTop: `10px solid ${hue}`, borderRadius: 18, overflow: "hidden", boxShadow: "0 18px 40px rgba(0,0,0,0.28)", pointerEvents: "none" }}>
      {/* A view's board is drawn as a view: a band of its kind's color behind what it is, where a list's is a plain card. */}
      <div lang="en" style={{ padding: sizes.pad, ...(view ? { background: `linear-gradient(color-mix(in srgb, ${hue} 16%, transparent), transparent 85%)`, height: "100%", boxSizing: "border-box" } : {}) }}>
        <div data-graview-board-says="" style={{ fontSize: sizes.says, lineHeight: 1.2, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: view ? hue : "var(--graview-ink-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{board.says}</div>
        {/* Two lines before it is cut, broken between words only: no system's type splits "Researchers" across them. */}
        <div ref={titleEl} data-graview-board-title="" style={{ marginTop: 6, fontSize: titleSize, lineHeight: 1.15, fontWeight: 650, color: "var(--graview-ink)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "normal", wordBreak: "normal", hyphens: "manual" }}>
          {/* A word still too wide is cut on its line, whole in the page's words: the board's name is all of it. */}
          {fit && fit.words.map((word) => word.text).join("") === board.label && fit.words.some((word) => word.cut) ? fit.words.map((word, i) => (word.cut ? <span key={i} dir="auto" style={{ display: "inline-block", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", verticalAlign: "top" }}>{word.text}</span> : word.text)) : board.label}
        </div>
        {/* What a list shows, live: the first of its records, as its page lists them — where the card has room for it under a title on two lines. */}
        <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
          {(small ? [] : board.lines).map((line, index) => (
            <div key={index} style={{ display: "flex", alignItems: "center", gap: 16, padding: "10px 16px", borderRadius: 12, border: "2px solid var(--graview-edge)", fontSize: "2.125rem", color: "var(--graview-ink-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              <span style={{ flex: "0 0 auto", width: 18, height: 18, borderRadius: 9, border: `3px solid ${hue}` }} />
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{line}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** One pen for measuring every board's title in its type: none where the page has no canvas to measure with (a test's document). */
let pen: OffscreenCanvasRenderingContext2D | null | undefined;
function measuringPen(): OffscreenCanvasRenderingContext2D | null {
  if (pen === undefined) pen = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("2d");
  return pen;
}

/** How long a board takes to rise out of the city or sink into it, as a building does while the history plays. */
const RISE_MS = 420;

/**
 * THE VIEWS GOING while the history is played: each board that was drawn
 * and is no longer, kept as it last stood, where it stood among the others,
 * until it has sunk — the same element, by its key — unless it comes back
 * first, when it rises again from wherever it had got to. None kept now,
 * outside playback. Worked out in the render the boards change in (state
 * set from the last render's list, as React has it), so a view going keeps
 * its element.
 *
 * GONE WHEN IT HAS COME DOWN, not on a clock started as it was worked out,
 * as a building is (`useLeaving` in `@graview/react`'s plots): on a slow
 * machine the render, the commit and the style a scrub sets off can take
 * most of the sink's own time before the sink begins. Its sink's end takes
 * it away; a clock started once the sink is on the page, twice the sink's
 * length, is only for where none plays.
 */
function useLeavingBoards(boards: readonly Board[], rising: boolean, boardEls: RefObject<Map<string, HTMLButtonElement>>): { readonly drawn: readonly Board[]; readonly leaving: ReadonlySet<string>; readonly sunk: (key: string) => void } {
  const key = boards.map((board) => board.key).join("\n");
  const [seen, setSeen] = useState({ key, boards });
  const [gone, setGone] = useState<ReadonlyMap<string, Board>>(new Map());
  if (seen.boards !== boards) {
    // The boards as last drawn, kept so one that goes sinks as it last stood.
    setSeen({ key, boards });
    if (seen.key !== key) {
      const here = new Set(boards.map((board) => board.key));
      const next = new Map([...gone].filter(([one]) => !here.has(one)));
      if (rising) for (const board of seen.boards) if (!here.has(board.key) && board.where.type !== "record" && !next.has(board.key)) next.set(board.key, board);
      setGone(next);
    }
  }
  // When each going board's sink was first on the page.
  const began = useRef(new Map<string, number>());
  useEffect(() => {
    if (!rising && gone.size > 0) return setGone(new Map());
    const now = performance.now();
    for (const one of [...began.current.keys()]) if (!gone.has(one)) began.current.delete(one);
    if (gone.size === 0) return;
    for (const one of gone.keys()) if (!began.current.has(one)) began.current.set(one, now);
    const last = (one: string) => (began.current.get(one) ?? 0) + RISE_MS * 2;
    const next = Math.min(...[...gone.keys()].map(last));
    const timer = window.setTimeout(() => setGone((was) => new Map([...was].filter(([one]) => last(one) > performance.now() + 4))), Math.max(0, next - performance.now()) + 8);
    return () => window.clearTimeout(timer);
  }, [gone, rising]);
  const sunk = useCallback((one: string) => setGone((was) => (was.has(one) ? new Map([...was].filter(([other]) => other !== one)) : was)), []);
  // The order last drawn, so a board going keeps its place among the others: an element moved is drawn anew, and its sink lost.
  const before = useRef<readonly string[]>([]);
  const drawn = useMemo(() => (rising ? boardsInTheirPlaces(boards, [...gone.values()], before.current) : boards), [boards, gone, rising]);
  useEffect(() => {
    before.current = drawn.map((board) => board.key);
  }, [drawn]);
  const leaving = useMemo(() => new Set<string>(rising ? gone.keys() : []), [gone, rising]);
  /*
   * Each sink and each rise back clocked from the first frame that draws
   * it, as a building's is: a transition's clock starts at the style change
   * that sets it off, and a scrub's render goes on in the same task after
   * it, so on a slow machine a board taken back part way down stood full in
   * a frame. And a board new to the city, rising from it, the same way.
   */
  const shownBefore = useRef<{ readonly leaving: ReadonlySet<string>; readonly drawn: ReadonlySet<string> } | null>(null);
  useLayoutEffect(() => {
    const was = shownBefore.current;
    const keys = new Set(drawn.map((board) => board.key));
    shownBefore.current = { leaving, drawn: keys };
    // Outside playback nothing rises or sinks; the boards' first drawing is left as the browser starts it.
    if (!rising || !was) return;
    for (const one of keys) {
      if (was.drawn.has(one) && leaving.has(one) === was.leaving.has(one)) continue;
      const el = boardEls.current.get(one);
      if (el) fromTheFirstFrame(el);
    }
  }, [drawn, leaving, rising, boardEls]);
  return { drawn, leaving, sunk };
}

/**
 * The transitions an element's style just set off, begun again from the
 * frame that next draws it rather than from the task that set them off,
 * however long that task runs on.
 */
function fromTheFirstFrame(el: Element): void {
  if (typeof el.getAnimations !== "function" || typeof CSSTransition === "undefined") return;
  // The style as committed, so what it sets off has begun.
  void getComputedStyle(el).transform;
  for (const one of el.getAnimations()) {
    if (!(one instanceof CSSTransition)) continue;
    one.pause();
    one.currentTime = 0;
    one.play();
  }
}

/** Whether a board has sunk all the way: its height, as drawn now, none. */
function flat(el: Element): boolean {
  const transform = getComputedStyle(el).transform;
  return transform !== "none" && Math.abs(new DOMMatrixReadOnly(transform).d) < 0.01;
}

const ONE_PLACE_CSS = `
.graview-one-place-edge::after { content: ""; position: absolute; border-radius: 3px; background: color-mix(in srgb, var(--graview-ink) 28%, transparent); transition: background 120ms; }
.graview-one-place-edge[aria-orientation="vertical"]::after { left: 5px; top: 50%; width: 4px; height: 44px; margin-top: -22px; }
.graview-one-place-edge[aria-orientation="horizontal"]::after { top: 11px; left: 50%; height: 5px; width: 40px; margin-left: -20px; }
.graview-one-place-edge:hover::after, .graview-one-place-edge:focus-visible::after { background: var(--graview-accent); }
.graview-one-place-edge:focus-visible { outline: none; }
.graview-one-place-board { touch-action: none; }
.graview-one-place-board::after { content: ""; position: absolute; z-index: ${LOCAL_LAYERS.beneath}; left: 50%; top: 100%; width: 2px; height: var(--graview-sign-post, 10px); margin-left: -1px; background: color-mix(in srgb, var(--graview-ink) 35%, transparent); }
.graview-one-place-board::before { content: ""; position: absolute; z-index: ${LOCAL_LAYERS.beneath}; left: 50%; top: calc(100% + var(--graview-sign-post, 10px)); width: 18px; height: 6px; margin: -3px 0 0 -9px; border-radius: 50%; background: rgba(0,0,0,0.28); }
.graview-one-place-board[data-graview-rising] { transform-origin: 50% 100%; transform: scaleY(1); transition: transform ${RISE_MS}ms cubic-bezier(.33,0,.2,1); }
@starting-style { .graview-one-place-board[data-graview-rising] { transform: scaleY(0); } }
.graview-one-place-board[data-graview-rising][data-graview-leaving] { transform: scaleY(0); pointer-events: none; }
.graview-one-place-board[aria-current] { outline: 2px solid color-mix(in srgb, var(--graview-accent) 60%, transparent); outline-offset: 3px; border-radius: 4px; }
[data-graview-past-slot] > * { pointer-events: auto; margin: 0 !important; }
[data-graview-focus-landing]:focus { outline: none; }
.graview-one-place-board:focus-visible { outline: 3px solid var(--graview-accent); outline-offset: 4px; border-radius: 6px; }
.graview-one-place-board:hover [data-graview-board-face] { border-color: var(--graview-accent); }
[data-graview-one-face-stops] { display: inline-flex; align-items: stretch; height: 32px; padding: 2px; gap: 2px; border-radius: 8px; border: 1px solid var(--graview-edge); background: var(--graview-panel, Canvas); box-shadow: 0 1px 2px rgba(0,0,0,0.12); box-sizing: border-box; }
[data-graview-one-face-stops] button { position: relative; display: inline-flex; align-items: center; justify-content: center; min-width: 52px; padding: 0 10px; border: none; border-radius: 6px; background: none; color: var(--graview-ink-muted); font: inherit; font-size: 0.8125rem; font-weight: 500; cursor: pointer; white-space: nowrap; }
[data-graview-one-face-stops] button:hover { color: var(--graview-ink); background: color-mix(in srgb, var(--graview-ink) 7%, transparent); }
[data-graview-one-face-stops] button[aria-pressed="true"] { color: var(--graview-ink); font-weight: 600; background: color-mix(in srgb, var(--graview-accent) 18%, transparent); cursor: default; }
[data-graview-one-face-stops] button[data-graview-key-stop] { min-width: 30px; padding: 0 8px; margin-left: 2px; box-shadow: -1px 0 0 0 var(--graview-edge); border-radius: 0 6px 6px 0; }
[data-graview-one-face-stops] button:focus-visible, [data-graview-one-face-slider]:focus-visible { outline: 2px solid var(--graview-accent); outline-offset: 1px; }
[data-graview-one-face-stops] button[data-graview-held-quiet]:focus-visible, [data-graview-one-face-slider][data-graview-held-quiet]:focus-visible { outline: none; }
[data-graview-one-face-tip] { position: absolute; left: 0; bottom: calc(100% + 6px); padding: 4px 8px; border-radius: 6px; border: 1px solid var(--graview-edge); background: var(--graview-panel, Canvas); color: var(--graview-ink); font-size: 0.75rem; white-space: nowrap; pointer-events: none; opacity: 0; }
[data-graview-one-face-tip][data-graview-shown] { opacity: 1; }
[data-graview-one-face-mini]:has([aria-expanded="true"]) > [data-graview-one-face-tip], [data-graview-one-face-stops]:has([data-testid="altitude-key"][aria-expanded="true"]) > [data-graview-one-face-tip] { opacity: 0; }
/* Put away, the same control made shorter: one row, the stops' height, border and type — the level's name, the track, and the way back to all three. */
[data-graview-one-face-mini] { display: inline-flex; align-items: stretch; height: 32px; padding: 2px; gap: 2px; border-radius: 8px; border: 1px solid var(--graview-edge); background: var(--graview-panel, Canvas); box-shadow: 0 1px 2px rgba(0,0,0,0.12); box-sizing: border-box; }
[data-graview-mini-word] { display: inline-flex; align-items: center; justify-content: center; min-width: 54px; padding: 0 4px; border: none; border-radius: 6px; background: color-mix(in srgb, var(--graview-accent) 18%, transparent); color: var(--graview-ink); font: inherit; font-size: 0.8125rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
[data-graview-mini-word]:hover { background: color-mix(in srgb, var(--graview-accent) 26%, transparent); }
[data-graview-mini-word]:focus-visible { outline: 2px solid var(--graview-accent); outline-offset: 1px; }
/* The chevron: a small glyph in a 24-pixel target (a thumb's 44 on a phone), reaching over the row's own padding. */
[data-graview-mini-tool] { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; width: 24px; height: 26px; margin: 0 -2px 0 -4px; padding: 0; border: none; border-radius: 6px; background: none; color: var(--graview-ink-muted); cursor: pointer; }
[data-graview-mini-tool]:hover { color: var(--graview-ink); }
[data-graview-mini-tool]:focus-visible { outline: 2px solid var(--graview-accent); outline-offset: -2px; }
@media (max-width: 600px), (pointer: coarse) {
  [data-graview-one-face-stops] { height: 48px; } [data-graview-one-face-stops] button { min-width: 64px; min-height: 44px; } [data-graview-one-face-stops] button[data-graview-key-stop] { min-width: 44px; }
  [data-graview-one-face-mini] { height: 48px; }
  [data-graview-mini-word] { min-width: 60px; min-height: 44px; }
  [data-graview-mini-tool] { width: 44px; height: 44px; margin: 0; }
  [data-testid="altitude-key-pane"] { padding-right: 48px !important; }
  [data-testid="altitude-key-pane"] [data-testid="altitude-key-hide"] { width: 44px !important; height: 44px !important; top: 0 !important; right: 0 !important; }
  [data-testid="altitude-keys-turn"] { min-height: 44px !important; min-width: 44px !important; }
}
`;

/**
 * WHERE YOU ARE, AND THE WAY UP AND DOWN: one slim control at the window's
 * bottom left, the bar's own size and manner — three stops, named, Page ·
 * Nearby · City, the one you are at lit, and a press on another going
 * there, every step drawn. Up and down are the stops either side; Alt and
 * the arrows (and Escape, down) move one from the keyboard. Where the city
 * is in sight, its Key is the control's last stop, opening above it. The
 * level is said aloud as it changes.
 */
function Altitude({
  box,
  level,
  moving,
  goTo,
  where,
  chosen,
  boards,
  current,
  store,
  motion,
  begin,
}: {
  readonly box: RefObject<HTMLDivElement | null>;
  readonly level: number;
  readonly moving: boolean;
  /** Go to a level: down from the city into the board the keyboard chose, if it chose one. */
  readonly goTo: (level: number) => void;
  readonly where: PageWhere;
  readonly chosen: RefObject<string | null>;
  readonly boards: readonly Board[];
  readonly current: string;
  readonly store: PageContext<AnySchema>["store"];
  readonly motion: { readonly current: Motion };
  /** The page out of the window's flow, ready to move: a drag of the slider starts there. */
  readonly begin: () => void;
}) {
  /*
   * ALL THREE LEVELS, OR ONE SLIM SLIDER. Shown whole the first time — a
   * person learns there are three levels by reading their names — and put
   * away into a slider naming only the level you are at whenever that is
   * asked for, kept in this browser.
   */
  const [small, setSmall] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(CONTROL_KEY) === "slider";
    } catch {
      return false;
    }
  });
  const keepSmall = (to: boolean) => {
    setSmall(to);
    try {
      window.localStorage.setItem(CONTROL_KEY, to ? "slider" : "levels");
    } catch {
      // A browser that keeps nothing keeps the choice for this visit.
    }
  };
  useEffect(() => {
    // A notice placed above what stands at the foot places itself again: this has changed its width.
    if (!moving) window.dispatchEvent(new Event("graview:foot-moved"));
  }, [level, moving]);
  const kind = where.type === "record" || where.type === "list" ? where.kind : null;
  const into = boards.find((board) => board.key === (chosen.current ?? current));
  /** What a press on each stop does, said. */
  const saying = (stop: number): string => {
    if (stop === level) return `${LEVEL_NAMES[stop]}: you are here`;
    if (stop === PAGE) return level === CITY && into && into.key !== current ? `Page: “${into.label}”, alone` : "Page: this page alone";
    if (stop === PANEL) return level === CITY ? `Nearby: ${into ? `“${into.label}”` : "this page"} beside its place on the map` : `Nearby: this page beside ${kind ? `the ${pluralOf(store, kind).toLowerCase()} district` : "the map"}`;
    return "Map: every page and view of the app";
  };
  /*
   * THE LEGEND IS A BUTTON. It starts put away — the Key, the control's
   * last stop, opens it — beside the city and on the page alike: open by
   * default it stood over a quarter of a desk's window at the City on the
   * first visit, over the districts it was there to explain. Opened beside
   * the city, it is kept open in this browser until it is put away, and
   * kept put away after; read from this browser as the control mounts, so
   * the swap of the pages' plain routes for this face keeps it.
   */
  const [legendCity, setLegendCity] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(LEGEND_KEY) === "shown";
    } catch {
      return false;
    }
  });
  const [legendPage, setLegendPage] = useState(false);
  const keyOpen = level === PAGE ? legendPage : legendCity;
  const setKeyOpen = (to: boolean | ((was: boolean) => boolean)) => {
    const next = typeof to === "function" ? to(keyOpen) : to;
    if (level === PAGE) return setLegendPage(next);
    setLegendCity(next);
    try {
      window.localStorage.setItem(LEGEND_KEY, next ? "shown" : "hidden");
    } catch {
      // Kept for this visit.
    }
  };
  const tipId = useId();
  const tip = `${LEVEL_NAMES[level]} (${LEVEL_KEYS[level]}) · [ and ] to move`;
  const intent = useIntentTip();
  const stopTips = [PAGE, PANEL, CITY].map((stop) => intent.on(stop === level ? tip : `${LEVEL_NAMES[stop]} (${LEVEL_KEYS[stop]})`));
  const keys = (stop: number): string => [LEVEL_KEYS[stop], stop === level + 1 ? "] Alt+ArrowUp" : stop === level - 1 ? "[ Alt+ArrowDown Escape" : ""].filter(Boolean).join(" ");
  // Below the window while a person scrolls a page on toward its end, back on the first scroll the other way (`useStepsAside`).
  const aside = useStepsAside(box, level === PAGE && !moving);
  return (
    <div ref={box} role="region" aria-label="Where you are" data-testid="altitude" data-graview-one-face-level={level} data-graview-foot="" {...(aside ? { "data-graview-aside": "" } : {})} style={{ position: "fixed", left: "calc(16px + var(--graview-nav-side, 0px))", right: "calc(16px + var(--graview-talk-dock, 0px))", bottom: "calc(16px + var(--graview-talk-sheet, 0px))", zIndex: ONE_FACE_LAYERS.control, display: "flex", flexWrap: "wrap-reverse", alignItems: "flex-end", gap: 8, pointerEvents: "none", transform: aside ? "translateY(calc(100% + 24px + env(safe-area-inset-bottom, 0px)))" : "none", transition: lessMotion() ? "none" : "transform 220ms ease" }}>
      {/* The legend over the control, in the same column: the room the camera keeps at the foot is theirs together. */}
      <div data-graview-one-face-dock="" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: keyOpen && !small ? 30 : 8, pointerEvents: "none" }}>
      {keyOpen ? <CityKey close={() => setKeyOpen(false)} /> : null}
      {small ? (
        <div role="group" aria-label="Level" data-graview-one-face-mini="" data-graview-tip-host="" style={{ pointerEvents: "auto", position: "relative" }}>
          {/* The level's name, in the stops' own type: pressed, it opens the legend, as the Key does when the levels are shown whole. */}
          <button type="button" data-testid="altitude-key" data-graview-mini-word="" aria-expanded={keyOpen} aria-label={`${LEVEL_NAMES[level]}: show the legend, what the map's marks mean and the keys`} {...intent.on("Legend")} onClick={() => setKeyOpen((open) => !open)} onKeyDown={(event) => {
            if (event.key !== "Escape" || !keyOpen) return;
            event.preventDefault();
            event.stopPropagation();
            setKeyOpen(false);
          }}>
            <span data-testid="altitude-mini-word">{LEVEL_NAMES[level]}</span>
          </button>
          <LevelSlider level={level} goTo={goTo} motion={motion} begin={begin} describedBy={tipId} tip={intent.on(tip)} />
          <button type="button" data-testid="altitude-size" aria-expanded={false} aria-label="Show all three levels" {...intent.on("Show all three levels")} onClick={() => keepSmall(false)} data-graview-mini-tool="">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 3l3 3-3 3" /></svg>
          </button>
          <Tip id={tipId} tip={intent} said={tip} />
        </div>
      ) : (
      <div role="group" aria-label={`Altitude: ${LEVEL_NAMES[level]!.toLowerCase()}, ${level + 1} of 3`} data-graview-one-face-stops="" data-graview-tip-host="" style={{ pointerEvents: "auto", position: "relative" }}>
        {[PAGE, PANEL, CITY].map((stop) => (
          <button
            key={stop}
            type="button"
            data-testid={`altitude-stop-${stop}`}
            {...(stop === level + 1 ? { "data-graview-rise": "" } : stop === level - 1 ? { "data-graview-descend": "" } : {})}
            aria-pressed={stop === level}
            aria-label={saying(stop)}
            aria-keyshortcuts={keys(stop)}
            {...(stop === level ? { "aria-describedby": tipId } : {})}
            {...stopTips[stop]!}
            // The board the keyboard chose keeps it: a press here goes into it.
            onPointerDown={(event) => {
              event.preventDefault();
              stopTips[stop]!.onPointerDown(event);
            }}
            // The level it is at, pressed at Nearby or the City, brings the camera back to that level's framing.
            onClick={() => (stop === level && level === PAGE ? undefined : goTo(stop))}
          >
            {LEVEL_NAMES[stop]}
            {/* With the Key open, each stop's key stands over it. */}
            {keyOpen ? (
              <kbd data-testid={`altitude-keycap-${stop}`} aria-hidden="true" style={{ position: "absolute", top: -22, left: "50%", transform: "translateX(-50%)", minWidth: 18, padding: "1px 5px", borderRadius: 4, border: "1px solid var(--graview-edge)", background: "var(--graview-panel, Canvas)", color: "var(--graview-ink)", font: "inherit", fontSize: "0.75rem", lineHeight: 1.4, textAlign: "center" }}>
                {LEVEL_KEYS[stop]}
              </kbd>
            ) : null}
          </button>
        ))}
        <button type="button" data-testid="altitude-key" data-graview-key-stop="" aria-expanded={keyOpen} aria-label="Key: what the map's marks mean" {...intent.on("Key: what the map's marks mean")} onClick={() => setKeyOpen((open) => !open)} onKeyDown={(event) => {
              // The Key's Escape is the Key's: it puts the Key away, and nothing moves a level.
              if (event.key !== "Escape" || !keyOpen) return;
              event.preventDefault();
              event.stopPropagation();
              setKeyOpen(false);
            }}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              <circle cx="7" cy="7" r="5.6" />
              <path d="M7 6.4v3.4" />
              <circle cx="7" cy="4.3" r="0.4" fill="currentColor" />
            </svg>
          </button>
        <Tip id={tipId} tip={intent} said={tip} />
        <button type="button" data-testid="altitude-size" data-graview-key-stop="" aria-expanded={true} aria-label="Put the levels away into a slider" {...intent.on("Put the levels away into a slider")} onClick={() => keepSmall(true)}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3L5 6l3 3" /></svg>
        </button>
      </div>
      )}
      </div>
      {/* THE APP AS IT WAS, played at every level: the timeline stands beside the control (above it, where the window is narrow), so a scrub moves the city at the city and the page beside it. */}
      <div data-graview-past-slot="" style={{ flex: "1 1 300px", minWidth: 0, maxWidth: 720, pointerEvents: "none" }}>
        <PastBar face="pages" />
      </div>
      <span role="status" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
        {moving ? "" : LEVEL_NAMES[level]}
      </span>
    </div>
  );
}

/**
 * THE LEVELS AS A SLIDER: a short track with a stop for each level and a
 * thumb at the one you are at, its name beside it. Dragged, the camera
 * follows the thumb the whole way and settles at the nearest stop when it
 * is let go, as a pinch does; pressed on the track, or moved by the arrows,
 * Home and End, or 1, 2 and 3, it goes to a stop.
 */
/** The collapsed control's track, and its thumb. */
const TRACK = 64;
const THUMB = 14;

function LevelSlider({ level, goTo, motion, begin, describedBy, tip }: { readonly level: number; readonly goTo: (level: number) => void; readonly motion: { readonly current: Motion }; readonly begin: () => void; readonly describedBy: string; readonly tip: ReturnType<IntentTip["on"]> }) {
  const track = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const altitudeNow = () => Number(document.querySelector('[data-testid="one-place-city"]')?.getAttribute("data-graview-altitude-now") ?? level) || 0;
  const atPointer = (clientX: number): number => {
    const box = track.current?.getBoundingClientRect();
    if (!box || box.width === 0) return level;
    // The stops stand inside the track, half a thumb in from each end.
    return Math.max(0, Math.min(CITY, ((clientX - box.left - THUMB / 2) / Math.max(1, box.width - THUMB)) * CITY));
  };
  const shown = dragging ?? level;
  const named = LEVEL_NAMES[Math.round(shown)]!;
  return (
    <div
      role="slider"
      tabIndex={0}
      data-testid="altitude-slider"
      aria-label="Level"
      aria-valuemin={PAGE}
      aria-valuemax={CITY}
      aria-valuenow={level}
      aria-valuetext={LEVEL_NAMES[level]}
      aria-keyshortcuts="1 2 3 [ ]"
      aria-describedby={describedBy}
      onPointerEnter={tip.onPointerEnter}
      onPointerLeave={tip.onPointerLeave}
      onFocus={tip.onFocus}
      onBlur={tip.onBlur}
      onKeyDown={(event) => {
        const to = event.key === "ArrowLeft" || event.key === "ArrowDown" ? level - 1 : event.key === "ArrowRight" || event.key === "ArrowUp" ? level + 1 : event.key === "Home" ? PAGE : event.key === "End" ? CITY : null;
        if (to === null || event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        goTo(Math.max(PAGE, Math.min(CITY, to)));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        motion.current.held = true;
        // Out of the page's flow and a hand on the camera from the first touch: the frame does not put the page back before the thumb moves.
        motion.current.scrubbing = true;
        moved.current = false;
        begin();
        setDragging(atPointer(event.clientX));
      }}
      onPointerMove={(event) => {
        if (dragging === null) return;
        const to = atPointer(event.clientX);
        if (Math.abs(to - (dragging ?? to)) > 0.02) moved.current = true;
        setDragging(to);
        // The camera follows the thumb: as far as it has gone since the last frame, as a pinch scrubs it.
        motion.current.scrub = to - altitudeNow();
      }}
      onPointerUp={(event) => {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        const to = dragging;
        setDragging(null);
        motion.current.held = false;
        // A press without a drag goes to the stop pressed; a drag settles where the camera lets it go, at the nearest.
        if (!moved.current) {
          motion.current.scrubbing = false;
          motion.current.scrub = 0;
          if (to !== null) goTo(Math.round(to));
        }
      }}
      onPointerCancel={() => {
        setDragging(null);
        motion.current.held = false;
        motion.current.scrub = 0;
      }}
      // The pointer lost with neither an up nor a cancel (the control drawn again under it): the hand is off all the same, or the city waits on it for good.
      // (It also follows every up: there it only says again that the hand is off, and the scrub's last step is left to be taken.)
      onLostPointerCapture={() => {
        motion.current.held = false;
        setDragging(null);
      }}
      data-graview-one-face-slider=""
      style={{ position: "relative", flex: "none", display: "inline-flex", alignItems: "center", width: TRACK, padding: 0, cursor: "pointer", touchAction: "none", outline: "none", borderRadius: 6 }}
    >
      <div ref={track} aria-hidden="true" style={{ position: "relative", width: "100%", height: 2, borderRadius: 1, background: "var(--graview-edge)" }}>
        {/* A tick on the line at each stop, and the thumb on the one you are at — all inside the track's ends. */}
        {[PAGE, PANEL, CITY].map((stop) => (
          <span key={stop} style={{ position: "absolute", left: `calc(${THUMB / 2}px + ${stop / CITY} * (100% - ${THUMB}px))`, top: "50%", width: 2, height: 8, marginLeft: -1, marginTop: -4, borderRadius: 1, background: "var(--graview-ink-muted)" }} />
        ))}
        <span data-testid="altitude-thumb" style={{ position: "absolute", left: `calc(${THUMB / 2}px + ${shown / CITY} * (100% - ${THUMB}px))`, top: "50%", width: THUMB, height: THUMB, marginLeft: -THUMB / 2, marginTop: -THUMB / 2, borderRadius: THUMB / 2, background: "var(--graview-accent)", boxShadow: "0 1px 3px rgba(0,0,0,0.3)", transition: dragging === null ? "left 200ms ease" : "none" }} />
      </div>
      {/* While dragged the word under the thumb is said here; at rest the button beside it says it. */}
      <span data-testid="altitude-word" aria-hidden="true" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {named}
      </span>
    </div>
  );
}

/**
 * THE ROOM THE PAGE KEEPS AT ITS FOOT FOR THE CONTROL — only as much as
 * keeps the control off the page's content when it is scrolled to its end.
 * Every part with words or a control whose column the control stands in
 * (the control's width, and a little air) is measured where it would be at
 * the scroll's end: the room is what lifts the lowest of them clear of the
 * control's top. A footer whose words stand at its right, the control at
 * its empty left, keeps no room at all.
 */
function FootRoom({ fab, sheet, inBox }: { readonly fab: RefObject<HTMLDivElement | null>; readonly sheet: RefObject<HTMLDivElement | null>; readonly inBox: boolean }) {
  const room = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const plane = sheet.current;
      const holder = fab.current;
      const spacer = room.current;
      if (!plane || !holder || !spacer) return;
      const parts = [holder.querySelector("[data-graview-one-face-dock]"), ...holder.querySelectorAll("[data-graview-past-slot] > *")].flatMap((el) => {
        const r = el?.getBoundingClientRect();
        return r && r.width > 0 && r.height > 0 ? [r] : [];
      });
      if (parts.length === 0) return setHeight(0);
      // What scrolls the page: the window, or in a box the page itself — each measured from its own top.
      const top0 = inBox ? plane.getBoundingClientRect().top : 0;
      const scrollY = inBox ? plane.scrollTop : window.scrollY;
      const tall = inBox ? plane.clientHeight : window.innerHeight;
      const whole = (inBox ? plane.scrollHeight : document.documentElement.scrollHeight) - spacer.offsetHeight;
      const end = Math.max(0, whole - tall);
      // Only what ends in the last screen and 400 pixels of the scroll can be under the control there: the walk passes over every box that ends above it.
      const lowest = lowestSaidPart(plane, spacer, { from: end + tall - 400 + top0 - scrollY, columns: parts, top0, scrollY });
      if (lowest === -Infinity) return setHeight(0);
      // The control's top where it rests, and air above it: the lowest such part ends there at the scroll's end.
      const top = Math.min(...parts.map((part) => part.top)) - top0 - 8;
      const need = Math.ceil(lowest - top + tall - whole);
      setHeight((was) => (Math.abs(was - Math.max(0, need)) < 1 ? was : Math.max(0, need)));
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    soon();
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(soon);
    // The page is in the window's flow here (its box is the document's): the body's size is the page's. In a box, the page's own.
    // In a box, the page itself and the sheet it scrolls in (the wrapper between them draws no box of its own).
    const content = inBox ? sheet.current?.querySelector("[data-graview-one-face-page]") : document.body;
    if (content) sized?.observe(content);
    if (inBox && sheet.current) sized?.observe(sheet.current);
    if (fab.current) sized?.observe(fab.current);
    const changed = typeof MutationObserver === "undefined" ? null : new MutationObserver(soon);
    if (sheet.current) changed?.observe(sheet.current, { childList: true, subtree: true, characterData: true });
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(frame);
      sized?.disconnect();
      changed?.disconnect();
      window.removeEventListener("resize", soon);
    };
  }, [fab, sheet, inBox]);
  return <div ref={room} aria-hidden="true" data-graview-altitude-room="" style={{ height }} />;
}

/** The level's keys, said as they are now, with the one button that turns them off or back on (WCAG 2.1.4). A bare checkbox read as "off" while the keys worked; the line itself says which it is. */
function KeysLine() {
  const [on, setOn] = useState(keysOn);
  const turn = () => {
    const next = !on;
    setOn(next);
    try {
      window.localStorage.setItem(KEYS_KEY, next ? "on" : "off");
    } catch {
      // Kept for this visit only.
    }
  };
  const button = (
    <button
      type="button"
      data-testid="altitude-keys-turn"
      aria-pressed={on}
      aria-label={on ? "Level keys are on: turn them off" : "Level keys are off: turn them on"}
      onClick={turn}
      style={{ display: "inline-flex", alignItems: "center", minHeight: 24, minWidth: 24, marginLeft: 6, padding: "0 4px", verticalAlign: "middle", border: "none", background: "none", color: "var(--graview-accent)", font: "inherit", textDecoration: "underline", textUnderlineOffset: 2, cursor: "pointer" }}
    >
      {on ? "Turn off" : "Turn on"}
    </button>
  );
  return (
    <p data-testid="altitude-key-keys" data-graview-keys={on ? "on" : "off"} style={{ margin: "0 0 6px", color: "var(--graview-ink-muted)" }}>
      <strong style={{ fontWeight: 600, color: "var(--graview-ink)" }}>Keys</strong>
      {on ? ": 1 Page · 2 Nearby · 3 Map · [ down · ] up" : " are off: Alt ↑ up · Alt ↓ down"}
      {button}
    </p>
  );
}

/** What the city's marks mean, as this face draws them: nothing it does not draw. */
function CityKey({ close }: { readonly close: () => void }) {
  const swatch = (inner: ReactNode) => <span aria-hidden="true" style={{ display: "inline-flex", width: 18, height: 14, alignItems: "center", justifyContent: "center" }}>{inner}</span>;
  const rows: readonly (readonly [ReactNode, string, string])[] = [
    [swatch(<span style={{ width: 14, height: 10, borderRadius: 2, border: "1.5px solid var(--graview-edge)", borderTopWidth: 3, borderTopColor: "var(--graview-accent)", background: "var(--graview-ground)" }} />), "View", "a page of the app. Click to open it."],
    [swatch(<svg width="18" height="12" viewBox="0 0 18 12"><path d="M9 1 17 6 9 11 1 6Z" fill="none" stroke="var(--graview-edge)" strokeWidth="1.4" /></svg>), "District", "all the records of one kind."],
    [swatch(<svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1 13 4 7 7 1 4Z" fill="color-mix(in srgb, var(--graview-ink) 30%, var(--graview-panel))" /><path d="M1 4v6l6 3V7Z" fill="color-mix(in srgb, var(--graview-ink) 18%, var(--graview-panel))" /><path d="M13 4v6l-6 3V7Z" fill="color-mix(in srgb, var(--graview-ink) 24%, var(--graview-panel))" /></svg>), "Building", "one record."],
    [swatch(<svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 1 13 4 7 7 1 4Z" fill="var(--graview-warn)" /><path d="M1 4v6l6 3V7Z" fill="color-mix(in srgb, var(--graview-warn) 70%, black)" /><path d="M13 4v6l-6 3V7Z" fill="color-mix(in srgb, var(--graview-warn) 85%, black)" /></svg>), "Orange roof", "needs your attention."],
    [swatch(<svg width="18" height="12" viewBox="0 0 18 12"><path d="M1 11 Q9 1 17 6" fill="none" stroke="var(--graview-accent)" strokeWidth="1.5" /></svg>), "Line", "links something on the page to its record."],
    [swatch(<span style={{ width: 18, height: 3, borderRadius: 2, background: "var(--graview-edge)" }} />), "Road", "these kinds are linked."],
  ];
  return (
    <div
      role="region"
      aria-label="What the map's marks mean"
      data-testid="altitude-key-pane"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      style={{ pointerEvents: "auto", position: "relative", width: "max-content", maxWidth: "calc(100vw - 32px)", padding: "8px 28px 8px 10px", borderRadius: 8, border: "1px solid var(--graview-edge)", background: "var(--graview-panel, Canvas)", color: "var(--graview-ink)", boxShadow: "0 1px 2px rgba(0,0,0,0.12)", fontSize: "0.75rem", lineHeight: 1.35 }}
    >
      <button type="button" data-testid="altitude-key-hide" aria-label="Put the legend away" onClick={close} style={{ position: "absolute", top: 2, right: 2, width: 24, height: 24, padding: 0, border: "none", borderRadius: 4, background: "none", color: "var(--graview-ink-muted)", font: "inherit", cursor: "pointer" }}>
        ×
      </button>
      <KeysLine />
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 3 }}>
        {rows.map(([mark, term, words]) => (
          <li key={term} style={{ display: "grid", gridTemplateColumns: "18px 1fr", gap: 10, alignItems: "start", lineHeight: "18px" }}>
            {/* The swatch centered on the first line of its words. */}
            <span style={{ display: "flex", height: 18, alignItems: "center" }}>{mark}</span>
            <span>
              <strong style={{ fontWeight: 600 }}>{term}</strong>: {words}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * CONNECTED: what the record is linked to that its page does not already
 * show — a relation the page draws as a section of its own is not said
 * again — at the page's foot, in its flow, never over its words. Grown in
 * as the page becomes the panel (its box's height is set each frame); each
 * row is the record it names, and a line leaves the page's edge level with
 * it for that record's building. Nothing at all when the page shows every
 * one. What the Scene's own record view said under the record ("why this is
 * here", "the list it is on") is here when the page does not say it.
 *
 * A PAGE THAT IS A VIEW'S WHOLE (Graview HQ brief
 * b-cloud-2026-11-13-connected-under-a-view): a tall view can put what the
 * record is connected to far below the first window, or under nothing that
 * says it is there. Then Connected stands at the page's top, every record
 * it is linked to said there at once, small, under how many there are; a
 * line leaves from the view's own part for a record where that part is in
 * sight, and from here where it is not.
 */
/** Whether the page the sheet holds is a view's whole (`data-graview-whole-view`), as it is drawn now. */
function useWholeView(sheet: RefObject<HTMLDivElement | null>, at: string): boolean {
  const [whole, setWhole] = useState(false);
  useLayoutEffect(() => {
    const plane = sheet.current;
    if (!plane) return;
    const read = () => setWhole(plane.querySelector("[data-graview-whole-view]") !== null);
    read();
    const watch = typeof MutationObserver === "undefined" ? null : new MutationObserver(read);
    watch?.observe(plane, { childList: true, subtree: true });
    return () => watch?.disconnect();
  }, [sheet, at]);
  return whole;
}

function Connected({ store, id, box, sheet, openRecord, whole }: { readonly store: PageContext<AnySchema>["store"]; readonly id: string; readonly box: RefObject<HTMLDivElement | null>; readonly sheet: RefObject<HTMLDivElement | null>; readonly openRecord: (id: string, level: number) => void; readonly whole: boolean }) {
  const tick = useStoreTick(store);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const facts = useMemo(() => recordFacts(store, id), [store, id, tick]);
  /* What the page shows already: every record a part of it marks, outside this list. */
  const [onPage, setOnPage] = useState<ReadonlySet<string> | null>(null);
  useLayoutEffect(() => {
    const plane = sheet.current;
    if (!plane) return;
    const read = () => {
      const shown = new Set<string>();
      for (const part of plane.querySelectorAll(`[data-graview-pick], [data-graview-record], [data-record], a[href], [${RECORD_BOXES_ATTRIBUTE}]`)) {
        if (box.current?.contains(part)) continue;
        /* A view drawn where the page cannot read (a worker view, a frame): the records its host says it shows, in sight or not. */
        const drawn = recordBoxesOf(part);
        if (drawn) {
          for (const one of drawn.shows()) shown.add(one);
          continue;
        }
        const marked = part.getAttribute("data-graview-pick") ?? part.getAttribute("data-graview-record") ?? part.getAttribute("data-record");
        if (marked) shown.add(marked);
        else if (part instanceof HTMLAnchorElement) {
          if (part.origin !== window.location.origin) continue;
          try {
            const last = decodeURIComponent(part.pathname.split("/").filter(Boolean).at(-1) ?? "");
            if (last) shown.add(last);
          } catch {
            // An address that is no record's.
          }
        }
      }
      setOnPage((was) => (was && was.size === shown.size && [...shown].every((one) => was.has(one)) ? was : shown));
    };
    read();
    const watch = typeof MutationObserver === "undefined" ? null : new MutationObserver(read);
    watch?.observe(plane, { childList: true, subtree: true });
    plane.addEventListener(RECORD_BOXES_MOVED, read);
    return () => {
      watch?.disconnect();
      plane.removeEventListener(RECORD_BOXES_MOVED, read);
    };
  }, [sheet, box, id, tick]);
  const groups = (facts?.links ?? []).map((group) => ({ ...group, targets: whole ? group.targets : group.targets.filter((target) => !onPage?.has(target.id)) })).filter((group) => group.targets.length > 0);
  const total = groups.reduce((sum, group) => sum + group.targets.length, 0);
  if (onPage === null || total === 0) return <div ref={box} data-graview-connected-box="" hidden />;
  if (whole) {
    return (
      <div ref={box} data-graview-connected-box="" data-graview-connected-at="top" style={{ height: 0, opacity: 0, overflow: "hidden", background: "var(--graview-panel, Canvas)", borderBottom: "1px solid var(--graview-edge)", flex: "0 0 auto" }}>
        <section data-graview-connected={total} aria-label="Connected" style={{ padding: "8px 18px 10px" }}>
          <h2 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>
            Connected <span style={{ fontWeight: 400, color: "var(--graview-ink-faint)" }}>· {total}</span>
          </h2>
          {groups.map((group) => (
            <div key={`${group.edgeKind}|${group.direction}`} style={{ marginTop: 4 }}>
              <div style={{ fontSize: "0.75rem", color: "var(--graview-ink-muted)" }}>{group.description ?? group.edgeKind}</div>
              <ul style={{ listStyle: "none", margin: "2px 0 0", padding: 0, display: "flex", flexWrap: "wrap", gap: 4 }}>
                {group.targets.map((target) => (
                  <li key={target.id}>
                    <button type="button" data-graview-record={target.id} onClick={() => openRecord(target.id, PANEL)} style={{ display: "inline-flex", alignItems: "center", minHeight: 26, padding: "2px 8px", border: "1px solid var(--graview-edge)", borderRadius: 999, background: "none", color: "var(--graview-ink)", font: "inherit", fontSize: "0.8125rem", cursor: "pointer" }}>
                      {target.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
    );
  }
  return (
    <div ref={box} data-graview-connected-box="" style={{ height: 0, opacity: 0, overflow: "hidden", background: "var(--graview-panel, Canvas)", borderTop: "1px solid var(--graview-edge)", flex: "0 0 auto" }}>
      <section data-graview-connected={total} aria-label="Also connected" style={{ padding: "10px 18px 12px" }}>
        <h2 style={{ margin: "0 0 6px", fontSize: "0.95rem" }}>
          Also connected <span style={{ fontWeight: 400, color: "var(--graview-ink-faint)" }}>· {total}</span>
        </h2>
        {groups.map((group) => (
          <div key={`${group.edgeKind}|${group.direction}`} style={{ marginTop: 6 }}>
            <div style={{ fontSize: "0.75rem", color: "var(--graview-ink-muted)" }}>{group.description ?? group.edgeKind}</div>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {group.targets.map((target) => (
                <li key={target.id}>
                  <button type="button" data-graview-record={target.id} onClick={() => openRecord(target.id, PANEL)} style={{ display: "block", width: "100%", textAlign: "start", padding: "4px 0", border: "none", background: "none", color: "var(--graview-ink)", font: "inherit", fontSize: "0.9rem", cursor: "pointer", minHeight: 32 }}>
                    {target.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}

export { PHONE };

/**
 * THE PANEL'S INNER EDGE, TO DRAG: a desk's panel wider or narrower by its
 * left edge, a phone's sheet higher or lower by its top. A separator the
 * keyboard reaches: the arrows step it, Home and End go to its least and
 * most, a double press puts it back. The city beside it follows on the one
 * camera as it moves (`one-place-city.tsx`).
 */
function PanelEdge({ view, size, keep, motion, frame }: { readonly view: View; readonly size: (to: number | undefined) => void; readonly keep: () => void; readonly motion: { readonly current: Motion }; readonly frame: RefObject<HTMLElement | null> }) {
  const phone = view.width <= PHONE;
  const range = panelRange(view);
  const panel = panelBox(view);
  const now = view.panel ?? range.default;
  const clamp = (value: number) => Math.max(range.min, Math.min(range.max, value));
  const bar = view.top ?? 0;
  // The pointer in the frame's terms: the window's, or the box's the face is held to.
  const fromPointer = (event: { clientX: number; clientY: number }) => {
    const at = frameOrigin(frame.current);
    return phone ? (event.clientY - at.y - bar) / Math.max(1, view.height - bar) : view.width - 12 - (event.clientX - at.x);
  };
  const step = phone ? 0.04 : 24;
  const said = phone ? `${Math.round((1 - now) * 100)}% of the window` : `${Math.round(now)} pixels wide`;
  return (
    <div
      role="separator"
      aria-orientation={phone ? "horizontal" : "vertical"}
      aria-label={phone ? "The sheet's height" : "The panel's width"}
      // A phone's sheet is said by how much of the window it takes: the more, the higher its top.
      aria-valuenow={Math.round(phone ? (1 - now) * 100 : now)}
      aria-valuemin={Math.round(phone ? (1 - range.max) * 100 : range.min)}
      aria-valuemax={Math.round(phone ? (1 - range.min) * 100 : range.max)}
      aria-valuetext={said}
      tabIndex={0}
      data-testid="one-place-panel-edge"
      title="Drag to size the panel; double-click to put it back"
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        motion.current.resizing = true;
      }}
      onPointerMove={(event) => {
        if (!motion.current.resizing) return;
        size(clamp(fromPointer(event)));
      }}
      onPointerUp={(event) => {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        motion.current.resizing = false;
        keep();
      }}
      onPointerCancel={() => {
        motion.current.resizing = false;
      }}
      onDoubleClick={() => {
        size(undefined);
        requestAnimationFrame(keep);
      }}
      onKeyDown={(event) => {
        // A phone's sheet grows as its top goes up: the share above it shrinks.
        const grow = phone ? -step : step;
        const to =
          event.key === "Home" ? (phone ? range.max : range.min) : event.key === "End" ? (phone ? range.min : range.max) : event.key === (phone ? "ArrowUp" : "ArrowLeft") ? now + grow : event.key === (phone ? "ArrowDown" : "ArrowRight") ? now - grow : null;
        if (to === null) return;
        event.preventDefault();
        size(clamp(to));
        requestAnimationFrame(keep);
      }}
      className="graview-one-place-edge"
      style={
        phone
          ? { position: "fixed", left: panel.x + panel.width / 2 - 32, top: panel.y - 14, width: 64, height: 28, zIndex: ONE_FACE_LAYERS.edge, cursor: "row-resize", touchAction: "none" }
          : { position: "fixed", left: panel.x - 8, top: panel.y + 16, width: 14, height: panel.height - 32, zIndex: ONE_FACE_LAYERS.edge, cursor: "col-resize", touchAction: "none" }
      }
    />
  );
}

/** Where a press that opens nothing says why: at the foot of the page, over the city, as "Link copied" is said. */
const LIST_KEPT: CSSProperties = { position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", margin: 0, padding: "6px 12px", borderRadius: 8, fontSize: "0.875rem", maxWidth: "min(90vw, 36rem)", background: "var(--graview-panel)", color: "var(--graview-ink)", border: "1px solid var(--graview-edge)", boxShadow: "var(--graview-lift-low)", zIndex: layer("toast"), pointerEvents: "none" };
const LIST_KEPT_UNSEEN: CSSProperties = { position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 };
