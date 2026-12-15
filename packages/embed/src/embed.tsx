import { openSupport, supportRowLabel } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { addressOf, kindPath, listSeenBy, OVERVIEW_PATH, pagesTitle, pathWithin, placePath, recordPath, sceneTitle, roleSeatKey, viewsSeenBy, type AnySchema, type Brand, type GraviewApp, type Person, type Place, type Principal, type Store } from "@graview/core";
import { EMPTY_VIEW, fromUrl, kindsOf, toUrl, withFocus, withOverview, type ViewState } from "@graview/layout/view";
import { appKeyOf, BarFindContext, descentTarget, fetchFrameworkViews, fetchNotices, frameworkViewDoors, frameworkVoice, NoticeBoardContext, sceneReportWhere, useWidth, type AppMenuRow, type BarFind, type BarScheme, type BarShare, type BarStatus } from "@graview/primitives/frame";
import type { StudioOffered, StudioOnApply, StudioPlace as StudioPlaceType } from "@graview/studio";
import { createNoticeBoard, quickAskOf, type Notice, type NoticeHandle } from "@graview/primitives/frame";
import { afterFirstDraw, createPartsWatch, ErrorReportContext, GraviewProvider, lazyModule, markLanded, openingView, PageDoorContext, PartsWatchContext, createHistoryDoor, HistoryDoorContext, useNavigation, type AwaySummary, type ErrorReport, type HostNotification, type PageDoor, type PartsWatch, type Scheme, type ReactViewRegistry } from "@graview/react/provider";
import { AddressBar, atTheBareHome, faceAtAddress, holdsNothing, landing, placed, stopAtAddress, whereTheSceneOpens } from "./address.js";
import { hashHref, openedInHash, standsAgainstWindow } from "./routing.js";
import { createContext, createElement, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from "react";
import type { EmbedWhere } from "./where.js";
import { useDrawnSignal } from "./drawn.js";
import { draftWaits, fetchDraftHost, Settling, useDraft, type EmbedDraftView } from "./draft.js";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  AUTO_SCENE_HEIGHT,
  FaceBoundary,
  barLeaves,
  FrameBar,
  FrameFirstLook,
  FrameNotices,
  hostBarOf,
  InBarSlot,
  rootStyle,
  hostBarProps,
  type HostBar,
  placeOfPath,
  providerProps,
  storeOf,
  storeSwitches,
  useErrorReport,
  useFrame,
  useIntrinsicHeight,
  useReady,
  titleBelow,
  useSteering,
  useViews,
  type EmbedFace,
  type EmbedHostContext,
  type EmbedRemote,
  type FrameOptions,
} from "./frame.js";

/*
 * EACH FACE, FETCHED WHEN IT IS DRAWN (FR-57). Every face was imported
 * outright, so a page that drew the pages carried the scene, the seat's
 * panel and the inspector, and one that drew the scene carried the routed face
 * and its router — Graview Cloud's hosted page loaded 1.1 MB before the app
 * drew. The frame, the bar and the provider are here; each face is a
 * chunk of its own, fetched as it is first drawn, and the frame stands
 * empty for that one request. The studio is the scene's, fetched only when
 * it is offered (`./scene-face.tsx`).
 */
type PagesContentProps = Parameters<typeof import("./pages-content.js").PagesContent<AnySchema>>[0];
type PictureFaceProps = Parameters<typeof import("./picture-face.js").PictureFace<AnySchema>>[0];
type SceneFaceProps = Parameters<typeof import("./scene-face.js").SceneFace<AnySchema>>[0];

/**
 * A FACE BEHIND A DOOR: fetched the first time it is drawn, or before that
 * when a host asks (`preload`). Drawn once its module is here, it draws in
 * the same commit as the frame, with nothing suspended; drawn before, it
 * suspends until it arrives. Which of the two an instance is, it stays: a
 * component that changed from the lazy wrapper to the module's own would be
 * a different element, and the face would be drawn again from nothing.
 *
 * One that does not arrive — the network away as it was first drawn — says
 * so in its place with "Try again", and is asked for again when the browser
 * is back online, when it is drawn again or the button is pressed; it never
 * throws into the embed (FR-139, `lazyModule`).
 */
function door<P extends object>(load: () => Promise<ComponentType<P>>, options: { readonly what?: string; readonly quiet?: boolean } = {}) {
  const face = lazyModule(load);
  const Face = face.part((Drawn, props: P) => createElement(Drawn, props), options);
  return { Face, fetch: (): Promise<void> => face.load().then(() => undefined), here: (): boolean => face.current !== undefined || face.failed };
}

/* Each face draws the framework's own views, so it fetches them beside its own chunk (`frameworkViewDoors`). */
const withViews = <T,>(face: Promise<T>): Promise<T> => Promise.all([face, fetchFrameworkViews()]).then(([loaded]) => loaded);
/*
 * EACH FACE, LENT BY THE ENTRY (Graview HQ feature:f-embed-smaller-offline-entry).
 * The frame names no face module itself: `@graview/embed` lends every face,
 * the studio and the AI (`every-face.tsx`), and `@graview/embed/offline`
 * the faces without them (`offline.tsx`), so a bundle of the one carries
 * nothing only the other reaches.
 */
export interface EmbedParts {
  readonly scene: () => Promise<{ readonly SceneFace: ComponentType<SceneFaceProps>; readonly SceneKeeping: ComponentType<object> }>;
  readonly pages: () => Promise<{ readonly PagesContent: ComponentType<PagesContentProps> }>;
  readonly picture: () => Promise<{ readonly PictureFace: ComponentType<PictureFaceProps> }>;
  /** The studio, drawn where an embed offers it and the host did not hand it in (`studio.place`): none where the entry offers no studio. */
  readonly studio?: () => Promise<{ readonly StudioPlace: typeof StudioPlaceType }>;
}
let parts: EmbedParts | undefined;
/** Lend the frame its faces: the entry that defines `mount` does, before anything is drawn. */
export function lendEmbedParts(lent: EmbedParts): void {
  parts = lent;
}
/* A part asked for before anything was lent is refused as a chunk that did not arrive, never thrown into the embed. */
const lentPart = <K extends keyof EmbedParts>(name: K, missing: string): ReturnType<NonNullable<EmbedParts[K]>> =>
  ((parts?.[name] as (() => Promise<unknown>) | undefined)?.() ?? Promise.reject(new Error(missing))) as ReturnType<NonNullable<EmbedParts[K]>>;
const NO_FACE = "No face is lent to the embed: mount it from @graview/embed or @graview/embed/offline.";
/* Each chunk asked for again with a URL of its own after it failed (`retryingImport`). */
const sceneChunk = retryingImport(() => lentPart("scene", NO_FACE));
const pagesChunk = retryingImport(() => lentPart("pages", NO_FACE));
const pictureChunk = retryingImport(() => lentPart("picture", NO_FACE));
const scene = door(() => withViews(sceneChunk().then((face) => face.SceneFace)), { what: "This view" });
// In the person's menu, which says once, at its top, what did not arrive.
const sceneKeeping = door(() => sceneChunk().then((face) => face.SceneKeeping), { quiet: true });
const pages = door(() => withViews(pagesChunk().then((face) => face.PagesContent)), { what: "This page" });
const picture = door(() => withViews(pictureChunk().then((face) => face.PictureFace)), { what: "This picture" });
const SceneFace = scene.Face;
const SceneKeeping = sceneKeeping.Face;
const PagesContent = pages.Face;
const PictureFace = picture.Face;

/**
 * FETCH A FACE BEFORE IT IS DRAWN (FR-57). A host that knows which face it
 * will open on — Graview Cloud's shell knows from the window's width before
 * it has fetched the document — starts the face's chunk now, beside its own
 * requests, rather than after `mount`; and an embed mounted once the face is
 * here draws it in the first commit. With no face named, every face.
 */
export function preload(...faces: readonly EmbedFace[]): Promise<void> {
  const asked = faces.length > 0 ? faces : (["scene", "pages", "picture"] as const);
  const doors = new Set(asked.flatMap(doorsOf));
  // Resolved when they are here or did not arrive: a face that did not is asked for again as it is drawn (FR-139).
  // What draws a notice too: every face draws them.
  return Promise.all([...[...doors].map((one) => one.fetch()), fetchNotices()]).then(
    () => undefined,
    () => undefined,
  );
}

/** The doors a face is drawn through. */
const doorsOf = (face: EmbedFace): readonly { fetch(): Promise<void>; here(): boolean }[] => (face === "pages" ? [pages] : face === "picture" ? [picture] : [scene, sceneKeeping]);

/** Whether a face can be drawn now, with nothing to wait for: its chunks here, or failed (it then says so in its place). */
const faceIsHere = (face: EmbedFace): boolean => doorsOf(face).every((door) => door.here());

/*
 * THE SCENE WAITS FOR ITSELF A MOMENT, NOT FOR A PLACEHOLDER. A face drawn
 * before its chunk was here suspended into the ground that stands in for
 * it, and React then holds the face back for 300 ms after a placeholder is
 * shown, so that one does not flicker: the scene took a third of a second
 * from a press at a desk though it was here in a tenth. So a press for the
 * scene fetches it first, the page it leaves drawn meanwhile — for at most
 * `SWITCH_WAITS`, after which the ground stands in for it as before, so a
 * press on a slow network is still answered at once. A second press
 * meanwhile is the one that is kept. The pages are drawn at once, as ever:
 * a place picked in the moment Pages is pressed goes to that place (FR-140).
 */
const SWITCH_WAITS = 150;
let switching = 0;
function whenFaceIsHere(face: EmbedFace, go: () => void): void {
  if (faceIsHere(face)) return go();
  const mine = ++switching;
  const once = () => {
    if (mine !== switching) return;
    switching += 1;
    go();
  };
  void preload(face).then(once);
  setTimeout(once, SWITCH_WAITS);
}

/*
 * THE OTHER FACE, FETCHED WHILE NOTHING ELSE IS. At a desk, once a face is
 * drawn and the page is idle, the other face's chunks are fetched, so the
 * switch draws it at once. On a phone they are fetched when a hand reaches
 * for the switch instead: its network is the page's to spend first.
 */
const DESK_WIDTH = 768;
function useOtherFaceWhenIdle(shown: EmbedFace, width: number | null): void {
  const desk = width !== null && width >= DESK_WIDTH;
  useEffect(() => {
    if (!desk || shown === "picture") return undefined;
    const other: EmbedFace = shown === "pages" ? "scene" : "pages";
    if (faceIsHere(other)) return undefined;
    const idle = globalThis as { requestIdleCallback?: (run: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const fetchIt = () => void preload(other);
    // Once the place has first drawn (FR-194): an idle moment before then is the place's own.
    let stop = () => {};
    const wait = afterFirstDraw(() => {
      if (idle.requestIdleCallback && idle.cancelIdleCallback) {
        const asked = idle.requestIdleCallback(fetchIt, { timeout: 4000 });
        stop = () => idle.cancelIdleCallback?.(asked);
      } else {
        const later = setTimeout(fetchIt, 1500);
        stop = () => clearTimeout(later);
      }
    });
    return () => (wait(), stop());
  }, [shown, desk]);
}

/**
 * Committed with the face, never before it: a lazy face suspends its whole
 * boundary, so this mounts in the same commit the face first draws in.
 */
function Drawn({ asked, shown, onDrawn }: { readonly asked: EmbedFace; readonly shown: EmbedFace; readonly onDrawn: (asked: EmbedFace, shown: EmbedFace) => void }) {
  useLayoutEffect(() => onDrawn(asked, shown), [asked, shown, onDrawn]);
  return null;
}

/** The face's place while its chunk is on its way: the box it will fill, the ground it will be drawn on. */
function Arriving({ auto, scene }: { readonly auto: boolean; readonly scene: boolean }) {
  return (
    <div
      data-embed-content=""
      aria-busy="true"
      style={{ flex: auto ? (scene ? `0 0 ${AUTO_SCENE_HEIGHT}px` : "0 0 auto") : "1 1 auto", minHeight: 0, background: "var(--graview-ground)" }}
    />
  );
}

/*
 * THE STUDIO, WHEN IT IS TURNED ON. Imported outright, it was about 104 kB
 * minified of every embed — `studio: false` included, which never draws
 * it. A product's bundler splits it off here, and a page fetches it only
 * when an embed offers the studio; until it arrives, the person's menu
 * simply has no studio in it yet. A host that hands it in (`studio.place`,
 * FR-63) has it drawn in the frame's own render.
 */
const StudioPlace = lazyModule(retryingImport(() => lentPart("studio", "This embed offers no studio: hand one in (studio.place)."))).part(
  (studio, props: Parameters<typeof StudioPlaceType>[0]) => <studio.StudioPlace {...props} />,
  // Quiet: the person's menu it sits in says once, at its top, what did not arrive (FR-139).
  { quiet: true },
);

/**
 * A GRAVIEW IN SOMEBODY ELSE'S PAGE.
 *
 * The Shell assumes it owns the window: the viewport is its height, the
 * document is its theme, the address bar is its view state. An embed owns
 * one element. So the theme is scoped to that element, the panes size
 * against the picture's own box, the routed face runs on a memory router,
 * the store lives in memory and starts from the seed, and the view state is
 * a prop rather than a URL — unless the host's page IS the app and it hands
 * over the address bar (`routing: "address"`, FR-106). Everything else — the scene, the rails, the
 * inspector, the pages — is the framework's own, unchanged.
 */

export { AUTO_SCENE_HEIGHT };

export interface EmbedOptions<S extends AnySchema = AnySchema> extends FrameOptions<S> {
  /**
   * Which face to open on. Omitted, the stop decides: at altitude the
   * Graview, anything else the scene — the app's overview, one of its
   * places (FR-132).
   */
  readonly face?: EmbedFace;
  /** The scene's view state, as the fragment the app itself would put in its address bar. */
  readonly stop?: string;
  /**
   * THE APP'S NAME AS A HEADING (FR-25, FR-131): the level the app bar says
   * the name at, for a reader moving by headings — `1` when the host's page
   * is the app, `2` (the default) inside somebody else's article, `false`
   * when the host's own heading already names it. Each page's own title is
   * said under it, at the level below the app's.
   */
  readonly heading?: 1 | 2 | 3 | 4 | 5 | 6 | false;
  /**
   * Below this width the scene and the Graview give way to the routed face,
   * and come back above it — unless the reader asks for the overview on the
   * bar, which is then drawn whatever the width. Off by default.
   */
  readonly pagesBelow?: number;
  /**
   * WHAT BECOMES OF THE STUDIO (FR-19). Offered by default, in the
   * person's menu for the seat that keeps the app, writing through a dev
   * server's door or handing over files. `false` leaves it out: a hosted reader cannot
   * save a declaration, so is not offered one to change. `{ onApply }`
   * keeps it and hands the host what the checker passed, writing nothing
   * itself: the host makes it a proposal, a version, a review.
   */
  readonly studio?: false | EmbedStudio;
  /**
   * TOLD WHEN A PLACE HAS DRAWN AND SETTLED (FR-188): once the place the
   * reader is on — its face here, every part drawn on it arrived, the fonts
   * and images loaded, each worker view drawn (or failed, its plain face
   * drawn instead) — has not moved for a moment. It is handed the place as
   * `where()` says it. The embed's root wears `data-graview-drawn` (the
   * place's path) from then until the reader moves: a move takes it off in
   * the same commit, and the next place puts it back as it settles. A host
   * picturing a place waits for the attribute rather than a guess.
   */
  readonly onDrawn?: (place: EmbedWhere) => void;
  /**
   * THE QUICK ASK on both faces (Roadmap f-quick-ask-framework): ⌘K's
   * command bar beside what is selected, and the answer cards it leaves.
   * On by default where `ai` gives a model; `false` draws none. It replaced
   * the 0.1.30 Ask box's `seat: "field" | "hidden"`: a stored value of that is
   * read with `quickAskOf`, and handed here it is read the same way.
   */
  readonly quickAsk?: boolean;
  /**
   * WHERE TO OPEN, AS `handle.where()` SAID IT (FR-116): the face, the page
   * on Pages and the scene's stop, over `face`, `path` and `stop`, settled
   * in this app — what it no longer has falls back to its nearest parent. A
   * host that must remount on a new declaration hands the old place back here.
   */
  readonly at?: EmbedWhere;
  /**
   * A VIEW PROPOSED AND NOT KEPT (FR-187): a worker view's manifest and its
   * `source` (or `worker`), drawn for the seat at the keyboard where its
   * manifest attaches — the home, a kind's list, a record — over the app's
   * own views, and marked "Draft — <title> · Not kept". A kept view of the
   * same name is the one it stands in for. Nothing of it is kept: it is in
   * no store and no `keptViews`, the place menu offers it nothing, and it
   * is gone when the page closes. The worker's host is fetched before the
   * embed draws, only when a draft is handed. `handle.setDraftView` swaps
   * it for another, or none, without a remount.
   */
  readonly draftView?: EmbedDraftView | null;
}

export type { EmbedDraftView, ForkedViewDefaults } from "./draft.js";

/** The studio an embed offers, for a host that keeps the declaration itself. */
export interface EmbedStudio {
  /**
   * Handed what the checker passed; the studio writes nothing itself. A
   * host that could not keep it returns, or resolves to, `{ ok: false,
   * findings }`, and the studio shows those and stays open (FR-60).
   */
  readonly onApply: StudioOnApply;
  /**
   * What the studio's picture is to the host's page (FR-58). Inside an
   * embed it is a labeled region by default, never a second `<main>`;
   * "main" is for a host whose page has none of its own and whose whole
   * body is the studio.
   */
  readonly landmark?: "main" | "region";
  /**
   * Who is offered it (FR-59). The host has already decided who may build,
   * so its word stands over the app's policy, which grants the app's people
   * and stays on the store for everything else: `true`, `false`, or a
   * function of the store and the seat. Omitted, the app's policy decides.
   */
  readonly offered?: StudioOffered;
  /**
   * THE STUDIO, HANDED IN (FR-63): `StudioPlace` from `@graview/studio`,
   * imported by the host outright. The embed imports the studio when it is
   * turned on, so a page that never turns it on never fetches it — and a
   * page whose whole point is the studio paid a round trip for its chunk
   * before anything drew. Handed in, the studio is in the host's own bundle,
   * no `@graview/studio` module is left in a lazy chunk, and the studio
   * draws in the same render as the embed. A flag could not do this: what
   * a bundler splits is decided by what the code imports, not by a value.
   */
  readonly place?: typeof StudioPlaceType;
}

export interface EmbedProps<S extends AnySchema = AnySchema> extends EmbedOptions<S> {
  /** Called when the bar's switch moves between the scene and the pages (FR-137); the host decides the face. */
  readonly onFace?: (face: EmbedFace) => void;
  /** Told, once, the face the embed opened on when the host named none (FR-136): the home's, or the scene. */
  readonly onOpening?: (face: EmbedFace) => void;
  /** Called when a seat is taken in the person's menu; the host decides who sits. */
  readonly onSeat?: (principal: Principal) => void;
  /**
   * TOLD WHEN A FACE IS ON THE PAGE (FR-57). Each face is fetched as it is
   * first drawn, so the frame stands before the face does; this is called
   * with the face asked for once it has drawn (below `pagesBelow`, drawn
   * as the pages that stand in for it), each time the face changes. What
   * `handle.drawn()` waits for; `onDrawn` waits for the place to settle.
   */
  readonly onFaceDrawn?: (face: EmbedFace) => void;
}

/**
 * The scene's view for a face and a stop.
 *
 * A STOP THAT NAMES A PLACE GOES THERE HERE TOO. `#view=the-season` is the
 * link a page can write — `placeHref` spells it — and the scene's URL sync
 * has resolved it to the group the place is a picture of since it existed.
 * The embed read its `stop` through `fromUrl` alone, so a host page saying
 * `data-stop="#view=the-season"` landed at the default view with the
 * season's pill unpressed: the pasted-link problem, one level up again.
 */
function viewFor(face: EmbedFace, stop: string | undefined, kinds: readonly string[], places: readonly Place[], opening?: ViewState): ViewState {
  // No stop: where the declaration says the app opens (FR-80), else nowhere in particular.
  return landing(face, placed(stop ? fromUrl(stop) : (opening ?? EMPTY_VIEW), places), kinds);
}

/** The face a stop implies: a stop at altitude opens the Graview, anything else the scene (FR-132). */
export function faceOf(stop: string | undefined): EmbedFace {
  return stop && fromUrl(stop).overview ? "graview" : "scene";
}

/**
 * WHETHER AN APP OPENS ON ITS HOME (FR-136): it has a home view — the
 * declaration's home blocks, or a worker view attached to "home" — and its
 * declaration names no other first place (`pages.first`).
 */
export function opensOnTheHome(app: Pick<GraviewApp<AnySchema>, "pages">, views: { homeView?(): unknown }): boolean {
  if (views.homeView?.() === undefined) return false;
  const first = app.pages?.first?.trim();
  return first === undefined || first === "" || first === "/" || first.toLowerCase() === "home";
}

export function Embed<S extends AnySchema>(props: EmbedProps<S>) {
  const [, ready] = useState(false);
  const arrived = useCallback(() => ready(true), []);
  const drew = useRef(false);
  // A place handed back is settled before the embed draws: until the rules for it are here, nothing stands in the element.
  if (props.at && !settling) return <Settling onReady={arrived} fetch={fetchSettling} />;
  // A draft is drawn with the app's own views from the first frame (FR-187): until the worker's host is here, nothing stands in the element.
  // One handed later (`setDraftView`) is drawn in once the host arrives, never by drawing the embed again from nothing.
  if (!drew.current && draftWaits(props.draftView)) return <Settling onReady={arrived} fetch={fetchDraftHost} />;
  drew.current = true;
  return <Drawing<S> {...props} />;
}

function Drawing<S extends AnySchema>(props: EmbedProps<S>) {
  const { app, stop, bar = true, standing = "Everything is in order", principal, heading = 2 } = props;
  const { rootRef, scope, css, scheme, store, presence, brand, auto, height } = useFrame(props);
  const draft = useDraft(props.draftView);
  const views = useViews<S>(props, frameworkViewDoors, draft.over) as never;
  /*
   * THE PLACES THIS SEAT IS DRAWN (Graview HQ feature:f-places-and-views-by-role): what the embed itself works out
   * from them — where a stop or an address lands, the picture face — reads the registry with the places and views
   * said for roles it holds none of taken out. The providers under it are handed `views` and take them out themselves.
   */
  const seatDrawn = useRef(principal);
  seatDrawn.current = principal;
  const drawnAs = roleSeatKey(principal ?? { kind: "human" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => viewsSeenBy(views as ReactViewRegistry<S>, seatDrawn.current ?? { kind: "human" }) as ReactViewRegistry<S>, [views, drawnAs]);
  // The parts each place this embed draws waits for until they have drawn (FR-188).
  const [parts] = useState(createPartsWatch);
  /*
   * THE FACE IT OPENS ON (FR-136). When the host names none: the home, when
   * the app has a home view and the declaration names no other first place
   * — the front page a chat wrote is the page the app opens on, on a desk
   * as on a phone — else the scene, as before. A host that names a face, a
   * stop or a place handed back is drawn what it asked for; under address
   * routing, what the address names — and the bare address, naming no face,
   * is the home's when there is a home view, whatever face the host names:
   * the host is told the pages (`onFace`), as if the reader had pressed it.
   */
  const based = props.basePath === undefined ? {} : { basePath: props.basePath };
  /* The board the app speaks on, the host's or the frame's own: the one drawn is the one a face says the way back on (FR-153). */
  const [ownBoard] = useState(createNoticeBoard);
  const notices = props.notices ?? ownBoard;
  // The app's own address for a path within it, under address routing.
  const addressAt = (path: string) => addressOf(path, based);
  const routed = { ...(props.routing ? { routing: props.routing } : {}), ...based };
  /*
   * PAGES AND THE SCENE AS ONE FACE (FR-239), unless the host says `false`
   * (Graview HQ feature:f-one-face-by-default): the routed face over the
   * Scene's own city, so there is no scene face to open on or switch to —
   * the overview is the Map over the home — and only a picture is drawn
   * as itself. Held to the embed's own box unless the host's page is the
   * app and hands it the address bar, or its fragment (`inBox`).
   */
  const oneFace = props.sceneUnderPages !== false;
  const inBox = oneFace && !standsAgainstWindow(props.routing);
  const theOne = (face: EmbedFace): EmbedFace => (oneFace && face !== "picture" ? "pages" : face);
  const [opened] = useState<EmbedFace>(() => {
    const given = props.at?.face;
    if (given) return given;
    const decided = stop === undefined && opensOnTheHome(app, views as ReactViewRegistry<S>) ? "pages" : faceOf(stop);
    const face = faceAtAddress({ ...routed, face: decided });
    // Kept as it opened, so a host that turns the one face off later is drawn the face it would have opened on; told as drawn.
    if (props.face === undefined) props.onOpening?.(theOne(face));
    return face;
  });
  const [homeFirst, setHomeFirst] = useState(() => props.face !== undefined && props.face !== "pages" && !props.at && stop === undefined && atTheBareHome(routed) && opensOnTheHome(app, views as ReactViewRegistry<S>));
  const toldHome = useRef(props.onFace);
  toldHome.current = props.onFace;
  useLayoutEffect(() => {
    if (!homeFirst) return;
    toldHome.current?.("pages");
    setHomeFirst(false);
  }, [homeFirst]);
  const face = homeFirst ? "pages" : theOne(props.face ?? opened);
  const kinds = app.schema.kinds as readonly string[];
  const address = props.routing === "address";
  // The routed face's path in the fragment (Graview HQ feature:f-embed-hash-routing); the face itself is held as under memory routing.
  const hashed = props.routing === "hash";
  const at = useMemo(() => (props.at ? settling!.settleAt(props as never, store.seenBy(principal ?? { kind: "human" }) as never, seen.places()) : undefined), []);
  // The first view only: after it, where the reader goes is theirs. Under address routing, a stop in the fragment is where it starts.
  // Where the declaration says the app opens (FR-80): the first view, and the scene's when the pages leave it holding nothing (FR-157).
  const opens = useMemo(() => openingView(views as ReactViewRegistry<S>, app.schema), [views, app.schema]);
  /*
   * THE SCENE AT ITS ROOT OPENS ON THE OVERVIEW. A scene with nowhere to
   * be — no stop, in the address or handed, no place handed back, no path
   * but the overview's, no first place in the declaration — opened
   * descended on nothing, a near-empty floor with the kinds' tiles along its
   * foot, where the overview's own address (`graview preview`) opens on the
   * whole thing from above. It opens there too, as the scene does when "Up"
   * is pressed: a stop set later goes down to it as before.
   */
  const initialView = useMemo(() => {
    const asked = at?.stop ?? (address ? stopAtAddress(props.basePath) : undefined) ?? stop;
    const atTheRoot = face === "scene" && asked === undefined && opens === undefined && (props.path === undefined || isOverview(props.path));
    return atTheRoot ? whereTheSceneOpens(undefined) : viewFor(face, asked, kinds, seen.places(), opens);
  }, []);
  // A visit that opened on the scene landed there: the pages, drawn later by a press on Home, open on the home (`hasLanded`).
  const [openedOn] = useState(face);
  useEffect(() => {
    if (openedOn !== "pages") markLanded(views as object);
  }, [openedOn, views]);
  /*
   * THE PAGE ON THE ROUTED FACE, KEPT (FR-116): where it is, or last was,
   * so the overview and back is the same page, and `where()` can say it.
   * Under memory routing the routed face opens on it; under address routing
   * the address is where it is. The overview's own address is never a
   * page of the routed face: it is the scene (FR-132).
   */
  const pagesAt = useRef<{ path: string; asked: string | undefined }>(undefined as never);
  // On the one face the overview's address is the routed face's own: the Map over the home (FR-239).
  const pageOf = (path: string | undefined): string => (path === undefined || (isOverview(path) && !oneFace) ? "/" : path);
  // A kind's own list is a page a stop names only for a seat it is drawn for (`listSeenBy`, Graview HQ feature:f-kind-list-roles-last-doors).
  const listOpens = (kind: string): boolean => listSeenBy(seen.arrangement?.(), kind, seatDrawn.current ?? { kind: "human" });
  // On the one face a stop with no path names the page it opens at: there is no scene to stop in.
  const firstPage = (): string | undefined => props.path ?? (oneFace && !address && !at ? pageOfStop(stop, app.schema, (id) => store.graph.getNode(id)?.kind as string | undefined, seen.places(), listOpens) : undefined);
  // Under hash routing the fragment says where it opens (a link, a reload, Back), else the page it would have opened on is written there.
  pagesAt.current ??= { path: pageOf(hashed ? openedInHash(at?.path ?? firstPage()) : (at?.path ?? (address ? (face === "pages" ? (pathWithin(window.location.pathname, props.basePath) ?? "/") + window.location.search : "/") : firstPage()))), asked: props.path };
  if (props.path !== pagesAt.current.asked) pagesAt.current = { path: pageOf(props.path), asked: props.path };
  const told = useRef(props.onNavigate);
  told.current = props.onNavigate;
  const onNavigate = useCallback((path: string, how: Parameters<NonNullable<EmbedProps["onNavigate"]>>[1]) => {
    pagesAt.current.path = path;
    told.current?.(path, how);
  }, []);
  // Where the routed face is, said by its router as it moves, for the bar's tabs (FR-131).
  const { at: pageAt, setAt: setPageAt, steering, steer } = useSteering(pagesAt.current.path);
  const whereabouts = useContext(Whereabouts);
  if (whereabouts) whereabouts.pages = () => pagesAt.current.path;
  // The scene's view, kept where a host's Report this can read the record it is focused on (FR-237) — `mount`'s own whereabouts, or a React host's.
  const [ownSpot] = useState<Whereabouts>(() => ({}));
  const spot = whereabouts ?? ownSpot;
  // What the app's own surfaces say on the board is the framework's, which a host's Report this may answer (FR-237).
  const voice = useMemo(() => frameworkVoice(notices), [notices]);
  const toggled = useRef<((face: EmbedFace, path?: string, stop?: string) => void) | undefined>(undefined);
  // A page Back or Forward landed on is where the routed face is, though its router reports no arrival (FR-137).
  const landed = useCallback((path: string) => void (pagesAt.current.path = path), []);
  /*
   * NARROW, THE PAGES (FR-13). Below `pagesBelow` the scene and the Graview
   * give way to the routed face, and come back when there is room: the
   * face the host asked for is kept, only what is drawn changes — until the
   * reader asks for the overview themselves, which is then drawn whatever
   * the width (FR-132).
   */
  const width = useWidth(rootRef);
  const [overviewAsked, setOverviewAsked] = useState(false);
  const narrow = props.pagesBelow !== undefined && width !== null && width < props.pagesBelow && (face === "scene" || face === "graview") && !overviewAsked;
  const shown: EmbedFace = narrow ? "pages" : face;
  // Whether the scene drawn is one the reader asked for where the pages stand in for it.
  const standsAside = useRef(false);
  standsAside.current = overviewAsked && props.pagesBelow !== undefined && width !== null && width < props.pagesBelow && (face === "scene" || face === "graview");
  if (whereabouts) whereabouts.shown = shown;
  // The scene's face the reader was last on, to go back to from a page: the Graview at altitude, or the scene.
  const sceneFace = useRef<EmbedFace>(face === "graview" ? "graview" : "scene");
  if (shown === "scene" || shown === "graview") sceneFace.current = shown;
  /*
   * THE OVERVIEW'S ADDRESS IS ITS PLACE'S (FR-132). Under address routing
   * the scene is at `<base>/places/overview`, its stop in the fragment; a
   * link to a stop at the bare base — every link written before the scene
   * was a place — opens it, and the address is tidied to the place's.
   */
  useState(() => {
    if (!address || typeof window === "undefined" || shown === "pages" || shown === "picture") return;
    const { pathname, search, hash } = window.location;
    if (pathWithin(pathname, props.basePath) !== "/") return;
    window.history.replaceState(window.history.state, "", `${addressAt(OVERVIEW_PATH)}${search}${hash}`);
  });
  useIntrinsicHeight(rootRef, shown, props.onIntrinsicHeight);
  // The one face draws no other face: nothing to fetch while the page is idle.
  useOtherFaceWhenIdle(oneFace ? "picture" : shown, width);
  const report = useErrorReport(props.onError, shown);
  const ready = useReady(props.onReady, shown);
  const drawnTold = useRef(props.onFaceDrawn);
  drawnTold.current = props.onFaceDrawn;
  const drawn = useCallback((asked: EmbedFace, drew: EmbedFace) => {
    ready(drew);
    drawnTold.current?.(asked);
  }, [ready]);
  const [barFind, setBarFind] = useState<BarFind | null>(null);
  // The one face's bar slot, once the face has drawn it: the bar stands there (FR-239).
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const places = seen.places();

  /*
   * MOVING BETWEEN THE OVERVIEW AND A PAGE (FR-132): one press on a tab.
   * Under address routing the address goes first, as a step Back undoes;
   * under memory routing the host is told the face, and — as for any page —
   * the path, the overview's being `/places/overview`.
   */
  const latest = useRef({ shown, onFace: props.onFace });
  latest.current = { shown, onFace: props.onFace };
  const toFace = useCallback((next: EmbedFace, path?: string, stop?: string) => {
    if (address) {
      toggled.current?.(next, path, stop);
      return;
    }
    latest.current.onFace?.(next);
    told.current?.(next === "pages" ? (path ?? pagesAt.current.path) : OVERVIEW_PATH, "push");
  }, [address]);
  /*
   * The stop a page's way to the scene names ("In the scene ↗") is
   * landed on once: it is let go when the reader leaves the scene and when
   * the host sets a stop of its own, so it never holds the scene after.
   */
  const [overviewStop, setOverviewStop] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (shown === "pages") setOverviewStop(undefined);
  }, [shown]);
  const hostStop = useRef(stop);
  useEffect(() => {
    if (hostStop.current === stop) return;
    hostStop.current = stop;
    setOverviewStop(undefined);
  }, [stop]);
  const toOverview = useCallback((stop?: string) => {
    if (latest.current.shown !== "pages") return;
    setOverviewAsked(true);
    setOverviewStop(stop);
    if (face === "scene" || face === "graview") {
      // Narrow, the scene was standing aside for the pages: the reader asked for it.
      whenFaceIsHere(face, () => {
        if (address) window.history.pushState(null, "", `${addressAt(OVERVIEW_PATH)}${stop ?? ""}`);
        else told.current?.(OVERVIEW_PATH, "push");
      });
      return;
    }
    whenFaceIsHere(sceneFace.current, () => toFace(sceneFace.current, undefined, stop));
  }, [address, face, props.basePath, toFace]);
  const toPage = useCallback((path: string) => {
    if (latest.current.shown === "pages") {
      // The face may still be arriving: the path waits for it (FR-140).
      if (!steering.go.current) pagesAt.current.path = path;
      steer(path);
      return;
    }
    pagesAt.current.path = path;
    setPageAt(path);
    if (standsAside.current) {
      // Narrow, the pages stand in for the host's face again: the scene was the reader's ask, and the host's face is kept for when there is room.
      setOverviewAsked(false);
      if (address) window.history.pushState(null, "", addressAt(path));
      else told.current?.(path, "push");
      return;
    }
    toFace("pages", path);
  }, [steering, steer, setPageAt, toFace, address, props.basePath]);
  /* A stop set later (`setStop`) goes, on the one face, to the page it names, as the first one opened there. */
  const stopWas = useRef(stop);
  useEffect(() => {
    if (stopWas.current === stop) return;
    stopWas.current = stop;
    if (!oneFace || address) return;
    const page = pageOfStop(stop, app.schema, (id) => store.graph.getNode(id)?.kind as string | undefined, seen.places(), listOpens);
    if (page) toPage(page);
  }, [stop, oneFace, address, app.schema, store, views, toPage]);
  const arrangement = (views as ReactViewRegistry<S>).arrangement?.();
  const onPages = shown === "pages";
  /* The address a link to a page carries: the host's, where it says one; the app's own under address routing, `#/…` under hash routing; none under memory routing, where a path of the face is no page of the host's. */
  const hostHref = props.hrefOf;
  const hrefOf = hostHref ?? (address ? addressAt : hashed ? hashHref : undefined);
  /* The app's link a host's own row of the menu is handed, on either face (Roadmap f-host-context-menu-items): its home on the host's page, else the host's page itself. */
  const homeHref = useRef(hrefOf);
  homeHref.current = hrefOf;
  const menuLink = useCallback(() => new URL(homeHref.current?.("/") ?? `${location.pathname}${location.search}`, location.href).href, []);
  /* Where the scene's preview of a view sends a reader for the whole of it (Roadmap f-view-content-height): its place, or the record's page, on the pages. */
  const pageDoor = useMemo<PageDoor>(
    () => ({ open: toPage, ...(hostHref ? { href: hostHref } : address ? { href: (path: string) => addressOf(path, props.basePath === undefined ? {} : { basePath: props.basePath }) } : hashed ? { href: hashHref } : {}) }),
    [toPage, address, hashed, props.basePath, hostHref],
  );

  /*
   * THE EMBED IS ITSELF A LANDMARK.
   *
   * `label` named every landmark INSIDE ("Chapter 13 · Places") and left the
   * root a plain div — so on somebody else's page the bar, the seats and
   * the picture sat outside any landmark at all (axe `region`), and a reader
   * moving by landmark could not reach the app, let alone tell two of them
   * apart at the top. A named region is what the label was for.
   *
   * Without a label it takes the app's own name, and two unlabeled embeds
   * of one app are then two regions with one name — which is the ambiguity
   * the docs warn about, said out loud by `landmark-unique` instead of
   * silently.
   */
  return (
    <section
      ref={rootRef}
      className={scope}
      aria-label={props.label ?? app.name}
      data-graview-embed={shown}
      data-graview-scheme={scheme}
      {...(narrow ? { "data-graview-embed-narrow": "" } : {})}
      // The one face held to this box: every layer of it is placed from here, and clipped here (`PageContext.inBox`).
      {...(inBox && shown === "pages" ? { "data-graview-one-face-box": "" } : {})}
      // Its own stacking context: every layer inside it (the scene's corner control, a panel) is ordered inside it, never over the host's page.
      style={rootStyle(height, auto, oneFace && shown === "pages" ? (inBox ? "box" : "window") : false, props.hostTop)}
    >
      <style>{css}</style>
      <ErrorReportContext.Provider value={report}>
      <FrameNotices
        rootRef={rootRef}
        board={notices}
        onReport={props.onReport}
        where={() => (shown === "pages" ? placeOfPath(pageAt) : shown === "picture" ? { place: "picture" } : sceneReportWhere(spot.view?.focusId))}
      />
      {/* A first look at the app's own controls, once, over whichever face is drawn. */}
      <FrameFirstLook rootRef={rootRef} firstLook={props.firstLook} app={appKeyOf(brand ?? { name: app.name }, app.schema)} ai={props.ai} />
      <FaceBoundary module="@graview/react" report={report} content>
      <PartsWatchContext.Provider value={parts}>
      <GraviewProvider store={store} views={views} initialView={initialView} scheme={scheme} {...providerProps(props, presence, brand)} menuLink={menuLink} {...(props.onSeat ? { onSeat: props.onSeat } : {})}>
        <NoticeBoardContext.Provider value={voice}>
        <Faces face={shown} stop={overviewStop ?? stop} kinds={kinds} places={places} opens={opens} />
        <Watch into={spot} />
        <DrawnSignal rootRef={rootRef} face={face} shown={shown} path={pageAt} stop={stop} draft={draft.n} onDrawn={props.onDrawn} parts={parts} />
        {/* THE ADDRESS BAR, when the host's page is the app (FR-106): the face follows it, and the scene, drawn, keeps its stop in the fragment. */}
        {address ? <AddressBar pagesWere={at?.path} basePath={props.basePath} shown={shown} onFace={props.onFace} toggle={toggled} kinds={kinds} places={places} opens={opens} landed={landed} oneFace={oneFace} /> : null}
        {/*
          * THE ONE APP BAR (FR-131): the app's name, said once as the
          * heading — the workbench says its name to a reader moving by
          * headings (FR-25) — the switch between the scene and the pages
          * (FR-137), the place you are on (FR-138), Find, the standing and
          * the person. Not on a picture alone.
          */}
        {bar && shown !== "picture" ? (
          <FaceBoundary module="@graview/embed" report={report}>
            <InBarSlot oneFace={oneFace && shown === "pages"} slot={oneFace && shown === "pages" ? barSlot : null}>
            <FrameBar
              name={brand?.name ?? app.name}
              heading={heading}
              named={barLeaves(bar).name !== false}
              history={barLeaves(bar).history !== false}
              // On the one face there is nothing to switch to: the city is the camera rising (FR-239).
              faces={barLeaves(bar).faces === false || oneFace ? undefined : {
                scene: { label: sceneTitle(arrangement), current: !onPages, go: () => toOverview(), reach: () => void preload(sceneFace.current) },
                // The pages, back at the page the reader was on.
                pages: { label: pagesTitle(arrangement), current: onPages, go: () => toPage(pagesAt.current.path), reach: () => void preload("pages") },
              }}
              at={onPages ? pageAt : null}
              without={props.pages?.without()}
              home={{ ...(hrefOf?.("/") !== undefined ? { href: hrefOf("/") } : {}), go: () => toPage("/"), current: onPages && pageAt.split("?")[0] === "/" }}
              reach={{ ...(hrefOf ? { href: hrefOf } : {}), go: (place) => toPage(place.path) }}
              standing={standing}
              hostActions={props.support ? [...(props.hostActions ?? []), { label: supportRowLabel(props.support.title), onSelect: () => void openSupport(props.support!) }] : props.hostActions}
              barActions={props.barActions}
              appMenu={props.appMenu}
              schemeChoice={props.schemeChoice}
              share={props.share}
              status={props.status}
              keeping={onPages ? undefined : <Keeping app={app} studio={props.studio} report={report} />}
              onFind={setBarFind}
            />
            </InBarSlot>
          </FaceBoundary>
        ) : null}
        <BarFindContext.Provider value={barFind}>
        <FaceBoundary key={shown} module={shown === "pages" || shown === "picture" ? "@graview/pages" : "@graview/react"} report={report} content>
          <Suspense fallback={<Arriving auto={auto} scene={shown !== "pages" && shown !== "picture"} />}>
            {shown === "picture" ? (
              <PictureFace scope={scope} store={store as never} views={seen as never} as={(stop ? fromUrl(stop).within?.["view"] : undefined) ?? ""} />
            ) : shown === "pages" ? (
              <PagesContent
                store={store as never}
                views={views as never}
                presence={presence}
                auto={auto}
                brand={brand}
                steering={steering}
                overview={toOverview}
                scope={scope}
                scheme={scheme}
                titleLevel={titleBelow(heading)}
                quickAsk={quickAskOf(props.quickAsk)}
                onBarSlot={setBarSlot}
                props={{ ...props, onNavigate, ...(address ? {} : { path: pagesAt.current.path }) } as never}
              />
            ) : (
              <PageDoorContext.Provider value={pageDoor}>
                <SceneFace address={address} auto={auto} scheme={scheme} scope={scope} quickAsk={quickAskOf(props.quickAsk)} />
              </PageDoorContext.Provider>
            )}
            <Drawn asked={face} shown={shown} onDrawn={drawn} />
          </Suspense>
        </FaceBoundary>
        </BarFindContext.Provider>
        </NoticeBoardContext.Provider>
      </GraviewProvider>
      </PartsWatchContext.Provider>
      </FaceBoundary>
      </ErrorReportContext.Provider>
    </section>
  );
}

/** Whether a path on the routed face is the overview's own (FR-132). */
const isOverview = (path: string): boolean => path.split(/[?#]/)[0] === OVERVIEW_PATH;

/**
 * THE PAGE A STOP NAMES, ON THE ONE FACE: there is no scene to stop in, so
 * a stop handed with no path is where the page opens — the overview the
 * Map over the home, a record focused its page, a kind's group or card its
 * list, a place's view (`#view=the-season`) that place. A stop that names
 * none of these names no page, and nor does a kind's group or card whose
 * list `listOpens` says the seat is not drawn.
 */
export function pageOfStop(stop: string | undefined, schema: AnySchema, kindOf: (id: string) => string | undefined, places: readonly Place[], listOpens: (kind: string) => boolean = () => true): string | undefined {
  if (!stop) return undefined;
  const view = fromUrl(stop);
  if (view.overview) return OVERVIEW_PATH;
  const named = view.within?.["view"];
  if (named !== undefined && places.some((place) => place.as === named)) return placePath(named);
  const focus = view.focusId;
  if (!focus) return undefined;
  const kind = kindOf(focus);
  if (kind) return recordPath(schema, kind, focus);
  const [only, ...more] = kindsOf(focus);
  return only !== undefined && more.length === 0 && (schema.kinds as readonly string[]).includes(only) && listOpens(only) ? kindPath(schema, only) : undefined;
}

/** What `mount` reads `where()` from: the scene's view, the page on the routed face, and the face drawn. */
interface Whereabouts {
  view?: ViewState;
  pages?: () => string;
  shown?: EmbedFace;
}
const Whereabouts = createContext<Whereabouts | null>(null);

/** Keeps the scene's view where `where()` can read it. */
function Watch({ into }: { readonly into: Whereabouts }) {
  into.view = useNavigation().view;
  return null;
}

/**
 * SAYS WHEN THE PLACE HAS DRAWN AND SETTLED (FR-188), on the root, and to
 * the host: watched again from nothing each time the reader moves — another
 * page, another stop on the scene, another face — or another draft is
 * handed (`setDraftView`), so the attribute comes off in the commit that
 * moved and goes back on once the new place settles.
 */
function DrawnSignal({ rootRef, face, shown, path, stop, draft, onDrawn, parts }: { readonly rootRef: { readonly current: HTMLElement | null }; readonly face: EmbedFace; readonly shown: EmbedFace; readonly path: string; readonly stop: string | undefined; readonly draft: number; readonly onDrawn: EmbedOptions["onDrawn"]; readonly parts: PartsWatch }) {
  const { view } = useNavigation();
  const onScene = shown === "scene" || shown === "graview";
  const sceneStop = toUrl(view);
  /*
   * A PAN IS NOT ANOTHER PLACE. Where the camera stands is in the stop, so
   * every drag let go of took the attribute off and watched the place settle
   * again — a measure of the whole page every 50 ms for a fifth of a second
   * — and told the host the same place had drawn once more. The place is the
   * stop less its pan: what is drawn there does not change when it moves.
   */
  const { pan: _moved, ...still } = view;
  const placeStop = view.pan ? toUrl(still) : sceneStop;
  // Where the reader is, as `where()` says it: the overview's path on the scene, with its stop.
  const place: EmbedWhere = { face, path: onScene ? OVERVIEW_PATH : shown === "picture" ? (stop ?? "#") : path, stop: sceneStop };
  useDrawnSignal(rootRef, `${shown} ${onScene ? placeStop : place.path} ${draft}`, place, onDrawn, parts);
  return null;
}

/*
 * SETTLING A PLACE IN A NEW APP, fetched when one is handed over (FR-116):
 * a declaration changes rarely, and a page that never swaps one never loads
 * the rules for what falls back to what.
 */
let settling: typeof import("./where.js") | undefined;
const whereChunk = retryingImport(() => import("./where.js"));
/* Asked for again when the browser is back online, or every ten seconds, until it arrives (FR-139). */
const fetchSettling = (): Promise<void> =>
  whereChunk().then(
    (module) => void (settling = module),
    () => new Promise<void>((resolve) => {
      const again = () => {
        window.removeEventListener("online", again);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(again, 10_000);
      window.addEventListener("online", again);
    }).then(fetchSettling),
  );

/** Keeps the scene's view in step with the face and stop props. */
function Faces({ face, stop, kinds, places, opens }: { face: EmbedFace; stop: string | undefined; kinds: readonly string[]; places: readonly Place[]; opens: ViewState | undefined }) {
  const { view, go } = useNavigation();
  const last = useRef({ face, stop });
  // A layout effect, so a face set through the handle is on the page when
  // the handle's call returns rather than one tick later.
  useLayoutEffect(() => {
    const stopChanged = last.current.stop !== stop;
    const faceChanged = last.current.face !== face;
    const wasPages = last.current.face === "pages";
    last.current = { face, stop };
    if (!stopChanged && !faceChanged) return;
    // The pages face has no view, and a picture is its stop; a stop set
    // while there lands when the scene comes back. Otherwise a face change
    // keeps where you were and only rises or descends.
    if (face === "pages" || face === "picture") return;
    const next =
      (stopChanged || wasPages) && stop !== undefined
        ? viewFor(face, stop, kinds, places)
        : wasPages && holdsNothing(view)
          ? // Back from a page that held nothing in the scene (FR-157): where the scene opens.
            landing(face, whereTheSceneOpens(opens), kinds)
        : face === "graview"
          ? withOverview(view, true)
          : view.overview
            ? withFocus(withOverview(view, false), descentTarget(view, kinds))
            : view;
    go(next);
  }, [face, stop, kinds, view, go, opens]);
  return null;
}

/**
 * THE WAYS INTO THE APP, in the person's menu on the overview, for the seat
 * that keeps it: the installation's own districts, and the app's own
 * declaration — inside the embed's box, because a studio that escaped onto
 * somebody else's page would be the rudest thing this package could do.
 */
function Keeping({ app, studio, report }: { readonly app: GraviewApp<AnySchema>; readonly studio: EmbedOptions["studio"] | undefined; readonly report: ErrorReport }) {
  return (
    <>
      <Suspense fallback={null}>
        <SceneKeeping />
      </Suspense>
      {studio !== false ? (
        <FaceBoundary module="@graview/studio" report={report}>
          <StudioOnTheBar app={app} studio={studio} />
        </FaceBoundary>
      ) : null}
    </>
  );
}

/**
 * The studio's place in the person's menu: the one the host handed in, drawn
 * at once (FR-63), or the embed's own, fetched when it is first drawn.
 */
function StudioOnTheBar({ app, studio }: { readonly app: GraviewApp<AnySchema>; readonly studio: EmbedStudio | undefined }) {
  const props = {
    app,
    within: "box" as const,
    ...(studio ? { onApply: studio.onApply } : {}),
    ...(studio?.landmark ? { landmark: studio.landmark } : {}),
    ...(studio?.offered !== undefined ? { offered: studio.offered } : {}),
  };
  const Handed = studio?.place;
  if (Handed) return <Handed {...props} />;
  return (
    <Suspense fallback={null}>
      <StudioPlace {...props} />
    </Suspense>
  );
}

export interface EmbedHandle {
  /**
   * WHERE THE READER IS (FR-116): the face, the path of the place they are
   * on — the overview's (`/places/overview`) on the scene (FR-132) — and the
   * scene's stop, for a host that must remount to hand back as
   * `mount(…, { at })`.
   */
  where(): EmbedWhere;
  /**
   * A NEW DECLARATION UNDER THE READER (FR-116): the app and its store — or a
   * remote, whose presence comes with it — swapped in place. The face, the
   * page on Pages and the scene's stop are kept; what the app no longer has
   * falls back to its nearest parent. The seat, the seats, the people, the
   * scheme, the brand asked for and the notices stay; what is drawn is drawn
   * again, so an open menu, a scroll and a half-typed field do not.
   *
   * THE NEW APP'S NAME (FR-128): a `label` that was the app's own name
   * follows the app, so a renamed app says its new name — the embed's
   * accessible name, its heading, each landmark inside — without a reload;
   * a label the host chose stays. `{ label }` says which.
   */
  setApp(app: GraviewApp<AnySchema>, store: Store<AnySchema> | EmbedRemote<AnySchema>, options?: { readonly label?: string }): void;
  /** What the embed is called (FR-128): its accessible name, its heading, and the name each landmark inside is said after. */
  setLabel(label: string): void;
  /** The host's own actions in the profile menu (FR-72), now. */
  setHostActions(actions: EmbedOptions["hostActions"]): void;
  /** The host's buttons on the bar (FR-227), now: given, they are drawn from the next render; `undefined` takes them off. */
  setBarActions(actions: EmbedOptions["barActions"]): void;
  /** The host's rows in the app menu (Roadmap f-app-bar-calm), now; `undefined` takes them off. */
  setAppMenu(rows: readonly AppMenuRow[] | undefined): void;
  /** The host's Share beside the people (Roadmap f-app-bar-calm), now: who can open the app changed, say; `undefined` takes it off. */
  setShare(share: BarShare | undefined): void;
  /** The host's status beside its tools (Roadmap f-bar-status-item), now: who can open the app changed, say; `undefined` takes it off. */
  setStatus(status: BarStatus | undefined): void;
  /** The scheme the app menu offers (Roadmap f-scheme-choice-mount), now: the person's choice as the host keeps it; `undefined` takes it off. */
  setSchemeChoice(choice: BarScheme | undefined): void;
  /** The host's notifications in the inbox (Roadmap f-app-bar-calm), now; `undefined` takes them off. */
  setNotifications(notifications: readonly HostNotification[] | undefined): void;
  setFace(face: EmbedFace): void;
  setStop(stop: string): void;
  /**
   * Goes to a path within the app's own routes (FR-106): a host that keeps
   * its own history hands back the path its Back arrived at. The overview's
   * path (`/places/overview`) is the scene (FR-132); any other is a page.
   */
  setPath(path: string): void;
  setScheme(scheme: Scheme): void;
  /** Put another principal at the keyboard; the store and its history stay. */
  setSeat(principal: Principal): void;
  /** Offer other seats, or none: a seat switcher is drawn only for two or more. */
  setSeats(seats: EmbedOptions["seats"]): void;
  /** The quick ask on both faces, now (`quickAsk` in the options): on, or off. */
  setQuickAsk(on: boolean): void;
  /** Name other people: an agent who first acts after the page opened is named from the next render. */
  setPeople(people: readonly Person[]): void;
  /** What the host now says about its frame: the chat's theme changed, say. */
  setHostContext(context: EmbedHostContext): void;
  /** Re-dress the embed: another brand, or the same brand with a different kit. */
  setBrand(brand: Brand | undefined): void;
  /**
   * WHAT THE APP'S OWN ACTOR DID WHILE THE READER WAS AWAY, now (FR-212):
   * the `whileAway` a host works out once the page has drawn, handed over
   * without holding the page back; the Suggested tray says it from the
   * next render, and `undefined` says nothing again.
   */
  setWhileAway(away: AwaySummary | undefined): void;
  /**
   * ANOTHER VIEW PROPOSED AND NOT KEPT, OR NONE (FR-187): the draft drawn
   * where it attaches swapped in place, without a remount — the store, the
   * place and the seat stay. `data-graview-drawn` comes off in the call and
   * returns once the new draft has drawn and settled; `null` draws the
   * app's own views again.
   */
  setDraftView(draft: EmbedDraftView | null): void;
  /**
   * Resolves once the face now asked for is drawn (FR-57). The frame is on
   * the page when `mount` returns; each face is fetched as it is first
   * drawn, so a host or a test that needs the face itself waits for this —
   * after `mount`, and after `setFace`.
   */
  drawn(): Promise<void>;
  /**
   * SAYS SOMETHING IN THE APP'S OWN NOTICES (FR-75): a toast that goes by
   * itself, or a banner that stays until it is cleared, in the framework's
   * floating panel over the face, on the ladder's top rung, and aloud. The
   * handle it returns changes it in place or clears it.
   */
  notify(notice: Notice): NoticeHandle;
  /**
   * OPENS THE APP'S HISTORY FROM THE HOST'S OWN MENU (Roadmap
   * f-host-opens-history): the timeline History in the app menu opens —
   * every change, the app as it was at each, played back, and "Restore to
   * here" — at now, on whichever face this mount draws, and on no other
   * mount over the same store; the keyboard goes on to its scrubber where
   * nothing else holds it. Whether a timeline will draw: `false` on the
   * picture, which draws none, and after `unmount`; `false` too before the
   * face has drawn, which then opens it as it arrives; and always `false`
   * where the app's declaration switches History off
   * (`pages: { history: false }`), which opens nothing.
   */
  showHistory(): boolean;
  readonly store: Store<AnySchema>;
  unmount(): void;
}

interface Setters {
  app(swap: Swap): void;
  face(face: EmbedFace): void;
  stop(stop: string): void;
  path(path: string): void;
  scheme(scheme: Scheme): void;
  seat(principal: Principal): void;
  seats(seats: EmbedOptions["seats"]): void;
  quickAsk(on: boolean): void;
  people(people: readonly Person[]): void;
  hostContext(context: EmbedHostContext): void;
  brand(brand: Brand | undefined): void;
  whileAway(away: AwaySummary | undefined): void;
  label(label: string | undefined): void;
  hostActions(actions: EmbedOptions["hostActions"]): void;
  barActions(actions: EmbedOptions["barActions"]): void;
  hostBar(bar: HostBar): void;
  draft(draft: EmbedDraftView | null): void;
}

/** A new declaration and where the reader was, for the next drawing of the embed. */
interface Swap {
  readonly app: GraviewApp<AnySchema>;
  readonly remote: EmbedRemote<AnySchema>;
  readonly at: EmbedWhere;
  readonly n: number;
}

/** The options with a new declaration in them: where the reader was stands for the path and the stop the host first gave. */
function swapped<S extends AnySchema>({ path: _path, stop: _stop, ...options }: EmbedOptions<S>, swap: Swap): EmbedOptions<S> {
  return { ...options, app: swap.app as never, at: swap.at, remote: swap.remote as never, ...(swap.remote.presence ? { presence: swap.remote.presence } : {}) };
}

/**
 * Mounts an app into an element and hands back the controls. The first
 * render is synchronous, so what comes back is already on the page.
 */
export function mount<S extends AnySchema>(element: HTMLElement, options: EmbedOptions<S>): EmbedHandle {
  let store: Store<AnySchema> = (options.store ?? options.remote?.store ?? storeOf(options.app, options.seed, storeSwitches(options))) as never;
  const board = options.notices ?? createNoticeBoard();
  // This mount's own way to the timeline (Roadmap f-host-opens-history): closed with it.
  const historyDoor = createHistoryDoor();
  let setters: Setters | null = null;
  const here: Whereabouts = {};
  let swaps = 0;
  // What the embed is called, and the app it was called after (FR-128).
  let label = options.label;
  let named: GraviewApp<AnySchema> = options.app as never;
  // A new declaration on its way (FR-116): `drawn()` waits for it.
  let swapping: Promise<void> = Promise.resolve();
  // Which face is asked for, which is drawn, and who is waiting for the one asked for.
  // Under address routing, the face the address names (FR-106). A host that names
  // none is told the face the app opens on as it first draws (FR-136).
  const namedFace = options.at?.face ?? options.face;
  const opening: EmbedFace | undefined = namedFace === undefined ? undefined : faceAtAddress({ ...options, face: namedFace });
  let asked: EmbedFace = opening ?? faceOf(options.stop);
  // On the one face every face asked for but a picture is drawn as the pages (FR-239).
  const drawnAs = (face: EmbedFace): EmbedFace => (options.sceneUnderPages !== false && face !== "picture" ? "pages" : face);
  let drawnFace: EmbedFace | null = null;
  let waiting: (() => void)[] = [];
  const onFaceDrawn = (face: EmbedFace) => {
    historyDoor.settle();
    drawnFace = face;
    if (face !== drawnAs(asked)) return;
    const done = waiting;
    waiting = [];
    for (const resolve of done) resolve();
  };
  function Host() {
    const [face, setFace] = useState<EmbedFace | undefined>(opening);
    const [stop, setStop] = useState<string | undefined>(options.stop);
    const [path, setPath] = useState<string | undefined>(options.path);
    const [scheme, setScheme] = useState<Scheme | "auto">(options.scheme ?? "auto");
    const [principal, setSeat] = useState<Principal | undefined>(options.principal);
    const [seats, setSeats] = useState<EmbedOptions["seats"]>(options.seats);
    const [quickAsk, setQuickAsk] = useState<boolean | undefined>(options.quickAsk);
    const [people, setPeople] = useState<readonly Person[] | undefined>(options.people);
    const [hostContext, setHostContext] = useState<EmbedHostContext | undefined>(options.hostContext);
    const [brand, setBrand] = useState<Brand | undefined>(options.brand);
    const [whileAway, setWhileAway] = useState<AwaySummary | undefined>(options.whileAway);
    const [called, setCalled] = useState<string | undefined>(options.label);
    const [hostActions, setHostActions] = useState<EmbedOptions["hostActions"]>(options.hostActions);
    const [barActions, setBarActions] = useState<EmbedOptions["barActions"]>(options.barActions);
    const [hostBar, setHostBar] = useState<HostBar>(() => hostBarOf(options));
    const [swap, setSwap] = useState<Swap | undefined>(undefined);
    const [draft, setDraft] = useState<EmbedDraftView | null | undefined>(options.draftView);
    setters = {
      app: (next) => {
        setSwap(next);
        setPath(undefined);
        setStop(undefined);
      },
      face: setFace, stop: setStop, path: setPath, scheme: setScheme, seat: setSeat, seats: setSeats, quickAsk: setQuickAsk, people: setPeople, hostContext: setHostContext, brand: setBrand, whileAway: setWhileAway, label: setCalled, hostActions: setHostActions, barActions: setBarActions, hostBar: (bar) => setHostBar((held) => ({ ...held, ...bar })), draft: setDraft };
    return (
      <HistoryDoorContext.Provider value={historyDoor}>
      <Whereabouts.Provider value={here}>
      <Embed<S>
        key={swap?.n ?? 0}
        {...(swap ? swapped(options, swap) : options)}
        store={store as never}
        notices={board}
        {...(face !== undefined ? { face } : {})}
        onOpening={(opened) => {
          asked = opened;
          historyDoor.unsettle();
        }}
        {...(stop !== undefined ? { stop } : {})}
        {...(path !== undefined ? { path } : {})}
        {...(principal ? { principal } : {})}
        {...(seats ? { seats } : {})}
        {...(quickAsk !== undefined ? { quickAsk } : {})}
        {...(people ? { people } : {})}
        {...(hostContext ? { hostContext } : {})}
        {...(brand ? { brand } : {})}
        whileAway={whileAway}
        label={called}
        hostActions={hostActions}
        barActions={barActions}
        {...hostBarProps(hostBar)}
        draftView={draft}
        scheme={scheme}
        onFace={(next) => {
          asked = next;
          historyDoor.unsettle();
          setFace(next);
        }}
        onSeat={setSeat}
        onFaceDrawn={onFaceDrawn}
      />
      </Whereabouts.Provider>
      </HistoryDoorContext.Provider>
    );
  }
  const where = (): EmbedWhere => {
    const focus = here.view?.focusId;
    const kind = focus ? store.graph.getNode(focus)?.kind : undefined;
    // On the scene the place is the overview, and its stop rides on it (FR-132).
    const onScene = (here.shown ?? drawnAs(asked)) === "scene" || (here.shown ?? drawnAs(asked)) === "graview";
    return { face: drawnAs(asked), path: onScene ? OVERVIEW_PATH : (here.pages?.() ?? options.path ?? "/"), stop: here.view ? toUrl(here.view) : (options.stop ?? "#"), ...(kind ? { kind } : {}) };
  };
  const root: Root = createRoot(element);
  flushSync(() => root.render(<Host />));
  return {
    get store() {
      return store;
    },
    where,
    setApp: (app, given, asked) => {
      const remote: EmbedRemote<AnySchema> = "graph" in given ? { store: given } : given;
      // The app on the page stays drawn until the rules for settling the place in the new one are here.
      const swap = () => {
        const at = where();
        store = remote.store;
        // A label that was the app's own name is the new app's (FR-128); one the host chose stays, unless it says another.
        label = asked?.label ?? (label === named.name ? app.name : label);
        named = app;
        flushSync(() => {
          setters?.label(label);
          setters?.app({ app, remote, at, n: ++swaps });
          historyDoor.forget();
        });
      };
      if (settling) swap();
      else swapping = swapping.then(fetchSettling).then(swap);
    },
    setFace: (face) => {
      if (face !== asked) historyDoor.unsettle();
      asked = face;
      flushSync(() => setters?.face(face));
    },
    setStop: (stop) => flushSync(() => setters?.stop(stop)),
    setPath: (path) =>
      flushSync(() => {
        // The overview's path is the scene; any other path is a page (FR-132). On the one face it is the Map over the home, a page of the routed face (FR-239).
        if (isOverview(path) && options.sceneUnderPages === false) {
          if (asked === "pages" || asked === "picture") {
            asked = "scene";
            historyDoor.unsettle();
            setters?.face("scene");
          }
          return;
        }
        setters?.path(path);
        if (asked !== "pages") {
          asked = "pages";
          historyDoor.unsettle();
          setters?.face("pages");
        }
      }),
    setScheme: (scheme) => flushSync(() => setters?.scheme(scheme)),
    setSeat: (principal) => flushSync(() => setters?.seat(principal)),
    setSeats: (seats) => flushSync(() => setters?.seats(seats)),
    setQuickAsk: (on) => flushSync(() => setters?.quickAsk(on)),
    setPeople: (people) => flushSync(() => setters?.people(people)),
    setHostContext: (context) => flushSync(() => setters?.hostContext(context)),
    setBrand: (brand) => flushSync(() => setters?.brand(brand)),
    setWhileAway: (away) => flushSync(() => setters?.whileAway(away)),
    setDraftView: (draft) => flushSync(() => setters?.draft(draft)),
    setLabel: (given) => {
      label = given;
      flushSync(() => setters?.label(given));
    },
    setHostActions: (actions) => flushSync(() => setters?.hostActions(actions)),
    setBarActions: (actions) => flushSync(() => setters?.barActions(actions)),
    setAppMenu: (appMenu) => flushSync(() => setters?.hostBar({ appMenu })),
    setShare: (share) => flushSync(() => setters?.hostBar({ share })),
    setStatus: (status) => flushSync(() => setters?.hostBar({ status })),
    setSchemeChoice: (schemeChoice) => flushSync(() => setters?.hostBar({ schemeChoice })),
    setNotifications: (notifications) => flushSync(() => setters?.hostBar({ notifications })),
    /* Drawn is the face asked for — below `pagesBelow`, drawn as the pages that stand in for it. */
    drawn: () => swapping.then(() => (drawnFace === drawnAs(asked) ? undefined : new Promise<void>((resolve) => waiting.push(resolve)))),
    notify: (notice) => {
      let said: NoticeHandle | undefined;
      flushSync(() => {
        said = board.notify(notice);
      });
      return said!;
    },
    showHistory: () => historyDoor.show({ focus: true }),
    unmount: () => {
      historyDoor.close();
      root.unmount();
    },
  };
}


/**
 * Mount each element as the reader comes near it.
 *
 * Twelve applications at once is a lot to ask of a first paint; each mounts
 * when the reader is a screen away, and stays. A sweep on scroll rather than
 * an IntersectionObserver: a fast scroll can jump an element through the
 * observer's margin between two of its checks, and a picture that stayed
 * "loading…" because the reader scrolled quickly is worse than a sweep that
 * costs one rectangle per element per frame.
 */
export function mountWhenNear(
  elements: Iterable<HTMLElement>,
  mountOne: (element: HTMLElement) => void,
  options: { readonly near?: number } = {},
): () => void {
  const near = options.near ?? 900;
  const waiting = new Set(elements);
  let pending = false;
  const sweep = () => {
    pending = false;
    for (const element of waiting) {
      const rect = element.getBoundingClientRect();
      // Near below, on screen, or already scrolled past: all of these are
      // places a reader can be looking at next.
      if (rect.top < innerHeight + near && rect.bottom > -near) {
        waiting.delete(element);
        mountOne(element);
      }
    }
  };
  const later = () => {
    if (pending || waiting.size === 0) return;
    pending = true;
    requestAnimationFrame(sweep);
  };
  addEventListener("scroll", later, { passive: true });
  addEventListener("resize", later, { passive: true });
  sweep();
  return () => {
    removeEventListener("scroll", later);
    removeEventListener("resize", later);
  };
}
