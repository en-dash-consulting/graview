import { lendAiChunks } from "./ai-chunks.js";
import { EVERY_AI_CHUNK } from "./every-ai-chunk.js";
import { assetSrc, faviconHref, pagesTitle, sceneTitle, type AnySchema, type AppVideo, type HostFiles, type ViewerState, type KeptViews, type ResolveApp } from "@graview/core";
import { BesideTheMap, HostAssetsContext, HostMenuItems, HostFilesContext, HostReelContext, HostViewerStateContext, KeptViewsProvider, PanFree, Scene, useGraview, useHostAssets, useHostReel, useNavigation, UrlSync, useTheKeyboardLandsSomewhere, type HostMenuItem, type Scheme, type SceneProps } from "@graview/react";
import type { ToolCall } from "@graview/tools";
import { useCallback, useMemo, useState, type ReactNode, useRef } from "react";
import { withOverview } from "@graview/layout/view";
import { LinesKey } from "./lines-key.js";
import { MapPanel } from "./map-panel-door.js";
import { ShowInstallation } from "./installation.js";
import { Profile, type HostAction } from "./profile.js";
import { createNoticeBoard, frameworkVoice, NoticeBoardContext, Notices, sceneReportWhere, type NoticeBoard, type NoticeReport, type NoticeReporting } from "./notices.js";
import { DraftDoor } from "./draft-door.js";
import { appKeyOf } from "./reader-lenses.js";
import { registerReaderLenses } from "./declared-lens-doors.js";
import { AppBar, type AppMenuRow, type BarAction, type BarFind, type BarShare, type BarStatus } from "./app-bar.js";
import { SceneSkips } from "./scene-skips.js";
import { useScenePlaces } from "./scene-places.js";
import { SceneBarTools, SceneTrail } from "./scene-bar.js";
import { useCallLog } from "./call-log.js";
import { SceneWayBack } from "./scene-way-back.js";
import { PastBar } from "./past-bar.js";
import { BackOut, Inspector, OverviewButton, Standing } from "./workbench/index.js";
import { useFavicon, useThemeColor } from "./app-title.js";
import { useViewportHeight } from "./primitives/measure.js";
import { ResolveAppContext } from "./resolve-app-context.js";
import { FirstLookDoor, type FirstLook } from "./first-look-door.js";
import { GhostDoor, InlineAiSections } from "./inline-ai-door.js";
import { NotifyDoor, NotifySections } from "./notify-door.js";
import { SectionBetterDoor, SectionBetterSections } from "./section-door.js";
import { BoardMoveSections } from "./board-move-section.js";
import { ViewTidyingSections } from "./view-tidying-sections.js";
import { QuickAskDoor } from "./quick-ask-door.js";

/**
 * The shell: everything an application's window holds that is not about
 * its domain.
 *
 * The one app bar (`AppBar`, FR-131) — the app's mark and name, the way
 * home; the switch between the scene and the pages (FR-137); what the scene
 * shows and every picture it can (FR-144, FR-145); Find, Activity when
 * something has happened, the standing and the person — exactly as an
 * embed's scene face wears it, so the whole-page app and an embed are one
 * app on both faces. Then the scene with its key, the altitude control, what
 * the picture is doing (`SceneTrail`), the quick ask and the inspector.
 * Three apps carried this same eighty lines each and drifted; now an app
 * supplies a home, a sentence for when nothing is wrong, and whatever seat
 * it wants to give an agent, and the rest is derived.
 *
 * Landmarks are here too, once: the bar is the banner and says the app's
 * name as the page's one heading, and a main region holds the scene.
 */
export interface ShellProps {
  /** The view id that is "home" for the trail and for Escape; null for the whole graph. */
  readonly home?: string | null;
  /** What Standing says when no rule is broken. */
  readonly standing?: string;
  /** The seat in Activity, given Activity's own call recorder. */
  readonly seat?: (onCall: (call: ToolCall) => void) => ReactNode;
  /** Where the routed face lives — the switch's "Pages" and the way home go there; null, and the bar has no switch. */
  readonly pagesHref?: string | null;
  /** Whether the store is remembered in this browser (the rail says so, and offers the way back). */
  readonly remembers?: boolean;
  /** Whether the view rides the URL. */
  readonly syncUrl?: boolean;
  /** The path the scene draws on: `auto`, the default, is the GPU where this browser can and the DOM path elsewhere (see `Scene`). */
  readonly renderer?: "gpu" | "dom" | "auto";
  readonly attachRenderer?: SceneProps["attachRenderer"];
  /** Whether the scene's receded planes are blurred; on unless turned off here or by the reader's reduced motion or transparency. */
  readonly blur?: boolean;
  readonly scheme: Scheme;
  readonly onScheme: (scheme: Scheme) => void;
  /**
   * Where a person's own record lives on the routed face. Given, the
   * profile pane links to it; absent, the pane says who you are without
   * pretending there is somewhere to go.
   */
  readonly profileHref?: (userId: string) => string;
  /**
   * The way into the app's own declaration — `<StudioPlace app={...} />`
   * from `@graview/studio`, which an app passes because only the app knows
   * which declaration it is running.
   *
   * A slot rather than a direct import: the shell would otherwise depend on
   * the studio, the studio already depends on the shell's own primitives,
   * and the cycle would be real rather than a typing accident.
   */
  readonly studio?: ReactNode;
  /**
   * THE HOST'S OWN ACTIONS (FR-72): links or presses drawn in the profile
   * menu under who is signed in — a hosting service's "Your apps", say.
   */
  readonly hostActions?: readonly HostAction[];
  /**
   * THE HOST'S BUTTONS ON THE BAR (FR-227): presses — "Send feedback", say
   * — drawn on the app bar itself, before the standing and the person,
   * folded into one control on a narrow bar. A host's, never the app's.
   */
  readonly barActions?: readonly BarAction[];
  /** THE HOST'S ROWS IN THE APP MENU (Roadmap f-app-bar-calm), after the scene and the pages. */
  readonly appMenu?: readonly AppMenuRow[];
  /** A HOST'S SHARE beside the people (Roadmap f-app-bar-calm): who can open the app, in a sentence, and where that changes. */
  readonly share?: BarShare;
  /** A HOST'S STATUS beside its tools (Roadmap f-bar-status-item): a word and a mark, its sentence on hover and as its description. */
  readonly status?: BarStatus;
  /**
   * THE HOST'S "REPORT THIS" (FR-237): given, every warning or error toast
   * the framework raises itself carries a button that hands the host the
   * toast's words, where the reader is and the framework's version. The
   * host's own notices carry none.
   */
  readonly onReport?: (report: NoticeReport) => void;
  /**
   * A GRAVIEW SIGNATURE: a quiet "Built with Graview" at the foot of the
   * person's menu, linking to graview.dev. Off by default — an app leads
   * with its own name and mark; Graview's own examples turn it on.
   */
  readonly signature?: boolean;
  /**
   * THE QUICK ASK (Roadmap f-quick-ask-framework): ⌘K opens a command bar
   * beside what is selected, and words asked there are answered on a card
   * beside it. On by default where the host gave a model; `false` draws
   * none. A host that stored the Ask box's `"field"` or `"hidden"` reads it
   * with `quickAskOf`.
   */
  readonly quickAsk?: boolean;
  /**
   * A BOARD OF NOTICES (FR-75), made with `createNoticeBoard()`: what the
   * app or its host says on it is drawn over the scene — banners at its
   * top, toasts at its foot — and said aloud.
   */
  readonly notices?: NoticeBoard;
  /**
   * THE HOST'S FILES (FR-163), when the provider around the shell was not
   * handed them: where a picture or a document put on a record is sent.
   */
  readonly files?: HostFiles;
  /** Where what a worker view keeps for its viewer goes (`graview.mine`). Unsaid, for the visit. */
  readonly viewerState?: ViewerState;
  /** The app's own video (HQ f-view-names-app-video), when the provider around the shell was not handed it: what `<graview-video data-app="reel">` plays. */
  readonly reel?: AppVideo;
  /**
   * WHERE THE HOST SERVES THE APP'S OWN IMAGES (Roadmap
   * f-brand-marks-under-app-base), when the provider around the shell was
   * not handed it: `assetsAt(path)` for a path under `/graview/assets/` —
   * the logo, the page icon — and an image a script view draws by its path.
   */
  readonly assetsAt?: (path: string) => string;
  /**
   * THE HOST'S WAY TO NAME ANOTHER APP (FR-171), when the provider around
   * the shell was not handed it: `resolveApp(address, viewer)` answers
   * `{ name, icon?, headline?, href }`, `{ denied: true }` or `null`, and an
   * app-link field draws as that app. Given here, it is asked before the
   * provider's.
   */
  readonly resolveApp?: ResolveApp;
  /**
   * A FIRST LOOK, ONCE: a short run of hints beside the app's own controls —
   * the switch between the scene and the pages, the problems count,
   * Activity and the quick ask, each skipped where it is not drawn — then out
   * of the way. `true` remembers it in this browser; `{ seen, onDone, steps }`
   * hands that to the host and adds its own hints, each naming a control
   * (`FirstLookAnchor`). Off unless given.
   */
  readonly firstLook?: FirstLook;
  /**
   * THE HOST'S VIEWS, AS THE PLACE MENU TIDIES THEM (Roadmap
   * f-place-menu-views), when the provider around the shell was not handed
   * them — `KeptViews`, as `mount` takes it: a place in the bar's drop-down
   * opens the scene's menu with Hide and Delete for a view this viewer may
   * tidy, and the drop-down's foot lists what is Hidden and Recently
   * deleted.
   */
  readonly keptViews?: KeptViews;
  /**
   * THE HOST'S OWN ROWS OF THE CONTEXT MENU (Roadmap
   * f-host-context-menu-items), added to the provider's: drawn after every
   * row of the framework's, each `{ id, label, run, hint?, offered? }` run
   * with the record id or place slug under the pointer and the app's link
   * (`HostMenuAt`).
   */
  readonly menuItems?: readonly HostMenuItem[];
}

export function Shell<S extends AnySchema>({ keptViews, menuItems, ...props }: ShellProps) {
  // The whole-page Shell draws the AI where the host gives a model: its doors fetch what the page lends (`ai-chunks.ts`).
  lendAiChunks(EVERY_AI_CHUNK);
  const face = keptViews ? (
    <KeptViewsProvider keptViews={keptViews}>
      <ShellFace<S> {...props} />
    </KeptViewsProvider>
  ) : (
    <ShellFace<S> {...props} />
  );
  return menuItems ? <HostMenuItems items={menuItems}>{face}</HostMenuItems> : face;
}

function ShellFace<S extends AnySchema>({
  home = null,
  standing = "Everything is in order",
  seat,
  pagesHref = "/pages",
  remembers = false,
  syncUrl = false,
  renderer = "auto",
  attachRenderer,
  blur = true,
  scheme,
  onScheme,
  profileHref,
  studio,
  hostActions,
  barActions,
  appMenu,
  share,
  status,
  onReport,
  signature = false,
  quickAsk = true,
  notices,
  files,
  viewerState,
  reel,
  assetsAt: ownAssetsAt,
  resolveApp,
  firstLook,
}: Omit<ShellProps, "keptViews" | "menuItems">) {
  const { brand, views, store } = useGraview<S>();
  const { view, go } = useNavigation();
  /* The lenses this reader kept from the seat, beside the app's own places, before anything draws them. */
  useState(() => registerReaderLenses(views, store.schema, appKeyOf(brand, store.schema)));
  /* The board the app speaks on: the host's, else the shell's own — a kept lens is said there, with Take back. */
  const [ownBoard] = useState(() => createNoticeBoard());
  const board = notices ?? ownBoard;
  // What the app's own surfaces say on it is the framework's, which a host's Report this may answer (FR-237).
  const voice = useMemo(() => frameworkVoice(board), [board]);
  const spot = useRef(view);
  spot.current = view;
  const report = useMemo<NoticeReporting | undefined>(() => (onReport ? { tell: onReport, where: () => sceneReportWhere(spot.current.focusId) } : undefined), [onReport]);
  // The Shell owns the whole page, so the page wears the brand's icon (FR-124) where the host serves it, and its colors.
  const providedAssetsAt = useHostAssets();
  /* The reel the provider around the Shell was handed, where the Shell was handed none (HQ f-reel-mount-tests-and-frames). */
  const providedReel = useHostReel();
  const assetsAt = ownAssetsAt ?? providedAssetsAt;
  useFavicon(assetSrc(assetsAt, faviconHref(brand)));
  useThemeColor(brand);
  // An act that removes what the keyboard stood on lands it on what still stands.
  const shell = useRef<HTMLDivElement>(null);
  useTheKeyboardLandsSomewhere(shell);
  // The picture the notices are drawn over (FR-75).
  const picture = useRef<HTMLElement>(null);
  const scene = useCallback(() => picture.current, []);
  // Where a first look finds the app's own controls.
  const inShell = useCallback(() => shell.current, []);
  const [calls, onCall] = useCallLog();
  // Where the bar keeps Find and the face's own tool, once it has drawn them.
  const [barFind, setBarFind] = useState<BarFind | null>(null);
  // What the scene shows, and every picture it can (FR-144).
  const scenePlaces = useScenePlaces();
  // The screen's height, measured again when a phone turns (FR-165): `100vh` kept the first one.
  const screen = useViewportHeight();
  const arrangement = views.arrangement?.();
  /*
   * THE WAY HOME: the app's front page on the pages, as an embed's is; with
   * no pages, the scene's home stop — from above, where it names none.
   */
  const homeWay = pagesHref
    ? { href: pagesHref, current: false }
    : {
        go: () => go(home ? { ...view, focusId: home, overview: false } : withOverview(view, true)),
        current: home ? view.focusId === home && !view.overview : Boolean(view.overview),
      };

  const drawn = (
    <NoticeBoardContext.Provider value={voice}>
    {/* A district opened here is listed in the panel beside the map. */}
    <BesideTheMap.Provider value={true}>
    <div ref={shell} style={{ display: "flex", flexDirection: "column", height: screen ?? "100dvh", overflow: "hidden" }}>
      {syncUrl ? <UrlSync /> : null}
      {/*
        * THE ONE APP BAR, as an embed's scene face wears it: the same parts
        * under the same test ids, one row on a desk and on a phone.
        */}
      <AppBar
        brand={brand}
        name={brand?.name ?? "Graview"}
        description={brand?.subtitle}
        home={homeWay}
        {...(pagesHref
          ? {
              faces: {
                scene: { label: sceneTitle(arrangement), current: true, go: () => undefined },
                // The pages are on their own address.
                pages: { label: pagesTitle(arrangement), current: false, go: () => window.location.assign(pagesHref) },
              },
            }
          : {})}
        places={[]}
        current={null}
        reach={{}}
        scenePlaces={scenePlaces}
        onFind={setBarFind}
        skips={<SceneSkips />}
        {...(barActions ? { actions: barActions } : {})}
        {...(appMenu ? { appMenu } : {})}
        {...(share ? { share } : {})}
        {...(status ? { status } : {})}
        // The scheme, in the app menu: light or dark, which the Shell's host keeps.
        scheme={{ value: scheme, onChoose: (chosen) => (chosen === "system" ? undefined : onScheme(chosen)), offers: ["light", "dark"] }}
        tools={
          <>
            <Standing clean={standing} />
            {/*
              * WHO YOU ARE, AND WHAT YOU SET FOR YOURSELF — last on the bar,
              * where every application in the world puts it. The seat
              * switcher lives inside it: "who am I" and "be somebody else"
              * are one question. The installation and the studio are behind
              * it too, with the other things only the keeper can use.
              */}
            <Profile<S>
              {...(profileHref ? { profileHref } : {})}
              {...(hostActions ? { hostActions } : {})}
              signature={signature}
              keeping={
                <>
                  <ShowInstallation<S> />
                  {studio}
                </>
              }
            />
          </>
        }
      />
      {/* The scene's Find and its Activity, in the bar's places for them. */}
      <SceneBarTools<S> find={barFind} calls={calls} remembers={remembers} {...(seat ? { seat: seat(onCall) } : {})} />
      {/* Escape backs out to home, whatever the app says home is. */}
      <BackOut home={home} />
      {/* The scene's box is the container the panes size against (cqh), so
          a pane never reaches past the picture it belongs to — here or in
          an embed the size of a paragraph. */}
      {/* Focusable only programmatically: where the keyboard lands when the
          pane it was in stops existing (see `Inspector`). */}
      <main
        ref={picture}
        tabIndex={-1}
        style={{ position: "relative", flex: "1 1 auto", minHeight: 0, containerType: "size", outline: "none" }}
      >
        <Scene renderer={renderer} blur={blur} {...(attachRenderer ? { attachRenderer } : {})} />
        {/* What the picture is doing — the past, a move, a raised relation — each with its way back, on the picture. */}
        <SceneTrail home={home} />
        {/* The altitude control, on the picture it controls. */}
        <OverviewButton />
        {/* What the lines mean, beside Up: the picture's own key. */}
        <LinesKey<S> />
        {/* What floats over the picture is not told the pan (`PanFree`): a drag let go of draws none of it again. */}
        <PanFree>
        {/* A panel the AI drew, in place of the picture. */}
        <DraftDoor />
        {/* THE QUICK ASK: ⌘K's bar beside what is selected, and the answers it leaves there as cards. */}
        <QuickAskDoor face="scene" on={quickAsk} />
        {/* What is chosen from altitude — a lens, a record's links, a district — beside the map, at a size a person reads. */}
        <MapPanel<S> />
        {/* The acts at the pointer: right-click, or the acts key on a card, is the context menu. */}
        {/* The acts at the pointer, the inline AI's part of the menu where the host gave a model, and "Notify me…" (Roadmap f-notify-subscriptions). */}
        {/* And "Move to ›" on a card on a status board. */}
        <NotifySections>
          <BoardMoveSections>
            <InlineAiSections>
              {/* Hide and Delete for a place, opened from the bar's places (Roadmap f-place-menu-views). */}
              <ViewTidyingSections>
                {/* "Make this better" on a section of a worker view (Roadmap f-make-this-section-better). */}
                <SectionBetterSections>
                  <Inspector placement="menu" />
                </SectionBetterSections>
              </ViewTidyingSections>
            </InlineAiSections>
          </BoardMoveSections>
        </NotifySections>
        {/* The sheet "Notify me…" opens, already filled in. */}
        <NotifyDoor />
        {/* A section a menu is open on, outlined; its card, where "Make this better" was asked. */}
        <SectionBetterDoor />
        {/* What the inline AI proposed and has not made: Accept, Accept some, Dismiss, then its undo. */}
        <GhostDoor />
        {/* After an act, the way back on the board, and ⌘Z (FR-153): as on the pages. */}
        <SceneWayBack />
        {/* The app as it was, and the way through it (Roadmap f-playback): over the picture while the timeline is open. */}
        <PastBar face="scene" />
        </PanFree>
      </main>
      <Notices board={board} anchor={scene} report={report} />
      {firstLook ? <FirstLookDoor firstLook={firstLook} root={inShell} app={appKeyOf(brand, store.schema)} /> : null}
    </div>
    </BesideTheMap.Provider>
    </NoticeBoardContext.Provider>
  );
  const resolved = resolveApp ? <ResolveAppContext.Provider value={resolveApp}>{drawn}</ResolveAppContext.Provider> : drawn;
  const assetsHeld = ownAssetsAt ? <HostAssetsContext.Provider value={ownAssetsAt}>{resolved}</HostAssetsContext.Provider> : resolved;
  const filed = files ? <HostFilesContext.Provider value={files}>{assetsHeld}</HostFilesContext.Provider> : assetsHeld;
  const stateHeld = viewerState ? <HostViewerStateContext.Provider value={viewerState}>{filed}</HostViewerStateContext.Provider> : filed;
  /* Always held, so a reel handed, changed or taken away moves only the value: the views under it are pushed again, never mounted afresh. */
  return <HostReelContext.Provider value={reel ?? providedReel}>{stateHeld}</HostReelContext.Provider>;
}
