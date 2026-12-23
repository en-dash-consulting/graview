import {
  isInlineSvg,
  labelOf,
  nameOfAuthor,
  personIndicator,
  type AnyGraphNode,
  type Brand,
} from "@graview/core";
import {
  POPOVER_STYLE,
  useGraviewIfAny,
  usePopover,
} from "@graview/react/provider";
import { hoverChipsOn } from "@graview/tools/frame";
import {
  Fragment,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  appOrder,
  FACE_EVENT,
  menuParts,
  searchAt,
  toolStyle,
  type BarAction,
  type BarFaces,
  type BarMenu,
  type BarScheme,
  type BarShare,
  type BarStatus,
  type BarMenuItem,
  type BarAppSegment,
} from "./app-bar.js";
import { AppMark } from "./app-title.js";
import { unreadOf } from "./badge-count.js";
import { useBarParts } from "./bar-parts.js";
import { useMarkup } from "./markup.js";
import type { MenuPartProps as PartProps } from "./menu-items.js";
import { MenuOpenerContext } from "./menu-opener.js";

/*
 * THE ONE MENU, AS DRAWN (Graview HQ feature:f-one-menu-as-drawn).
 *
 * 0.3.0 put everything the bar had held into one long list — search first,
 * then a row per line under four headings — and left the bar as crowded as
 * it was. The menu is a card now, opened from the mark at the bar's top
 * right, and the bar holds only the app, its pages and the mark.
 *
 *   the app's part  — headed by the app's mark and its name, the sharing
 *                     state under the name where the host says it, and the
 *                     person's avatar in the corner (who you are, the seats,
 *                     opened in place); then a grid of short items: the
 *                     host's (Sharing, Settings, Rename), Chat and
 *                     Notifications (the face's own tools, drawn into
 *                     `own`), the scene and the pages, History, Display;
 *   a divider, then
 *   the workspace's card — ("This workspace": Switch, Other apps,
 *                     Settings), a section of its own between rules;
 *   above them all, the host's few words where it gives some (`banner`):
 *                     a title, a line and a link, folded once and kept so;
 *   the host's part — headed by the host's full logo as given, and its
 *                     words only where it says them: its items (Graverse,
 *                     Account settings), Search, unless the host places it
 *                     elsewhere (`search.at`), and the support chat last.
 *
 * A part with nothing in it is not drawn. The bar draws the control and the
 * card's frame at once; the items behind it are fetched with the bar's panes
 * when it is first reached for. Notifications, who else is here and the
 * rest open their own pane from the mark as the menu closes
 * (`useFromTheMark`), and the keyboard goes back to the mark.
 */

/** The person's indicator's height in the bar, in CSS pixels: the tile's own, in a control a tool's size (30px). */
const INDICATOR_SIZE = 28;

const MENU_CSS = `
.graview-one-menu{box-sizing:border-box;width:min(340px,calc(100vw - 16px));max-height:min(80vh,640px);overflow:auto;padding:16px;border-radius:14px;border:1px solid var(--graview-edge);background:var(--graview-float);box-shadow:var(--graview-lift-high);color:var(--graview-ink);font-family:var(--graview-font-body,system-ui)}
.graview-one-menu[hidden]{display:none}
.graview-one-menu-part{display:grid;gap:12px;margin:0;padding:0}
.graview-one-menu-part+.graview-one-menu-part{margin-top:16px;padding-top:16px;border-top:1px solid var(--graview-edge)}
.graview-one-menu-head{display:flex;align-items:center;gap:10px;min-height:32px;margin:0;font-size:1rem;font-weight:600;line-height:1.25;color:var(--graview-ink)}
.graview-one-menu-named{display:grid;min-width:0;flex:1 1 auto}
.graview-one-menu-named>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.graview-one-menu-status{display:inline-flex;align-items:center;gap:5px;font-size:.8125rem;font-weight:400;color:var(--graview-ink-muted)}
.graview-one-menu-status .graview-bar-host-mark{width:12px;height:12px;font-size:.75rem}
.graview-one-menu-corner{display:flex;align-items:center;gap:6px;margin-left:auto;flex:0 0 auto}
.graview-one-menu-avatar{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:34px;padding:0 4px;margin:0;border-radius:8px;border:0;background:none;color:var(--graview-ink);font:inherit;cursor:pointer}
.graview-one-menu-avatar:hover,.graview-one-menu-avatar[aria-expanded=true]{background:color-mix(in srgb,var(--graview-ink) 7%,transparent)}
.graview-one-menu-indicator{display:inline-flex;line-height:0;color:var(--graview-ink)}
.graview-one-menu-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 8px;margin:0 -8px}
.graview-one-menu-wide{grid-column:1/-1}
.graview-one-menu-grid>:is(.graview-one-menu-own,.graview-bar-inbox),.graview-one-menu-own>.graview-bar-inbox{display:contents}
.graview-one-menu-grid :is(.graview-one-menu-item,.graview-bar-tool,[data-testid=standing-link]){position:relative;display:flex!important;align-items:center;justify-content:flex-start!important;gap:6px;box-sizing:border-box;width:100%;min-width:0!important;height:auto!important;min-height:36px;margin:0;padding:6px 8px!important;border:0!important;border-radius:8px!important;background:none!important;box-shadow:none;font:inherit;font-size:.875rem!important;font-weight:500!important;line-height:1.25!important;letter-spacing:normal;text-transform:none;text-align:left;text-decoration:none;color:var(--graview-ink)!important;cursor:pointer}
.graview-one-menu-grid :is(.graview-one-menu-item,.graview-bar-tool,[data-testid=standing-link]):hover{background:color-mix(in srgb,var(--graview-ink) 7%,transparent)!important}
.graview-one-menu-grid :is(.graview-one-menu-item,.graview-bar-tool,[data-testid=standing-link]):is([aria-pressed=true],[aria-expanded=true]){background:color-mix(in srgb,var(--graview-accent) 14%,transparent)!important;font-weight:600!important}
.graview-one-menu-grid .graview-bar-tool>svg{display:none}
.graview-one-menu [data-testid=standing]{display:none!important}
.graview-one-menu-grid [data-testid=standing-link]{gap:8px}
.graview-one-menu-grid [data-testid=standing-link]::after{content:attr(aria-label)}
.graview-one-menu-grid .graview-bar-tool .graview-bar-badge{position:static;margin-left:2px;transform:none}
.graview-one-menu-grid .graview-bar-host-mark{width:14px;height:14px;font-size:.8125rem}
.graview-bar-tool-word{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.graview-one-menu-grid .graview-bar-tool-word{position:static;width:auto;height:auto;overflow:visible;clip:auto;white-space:normal}
.graview-one-menu-card{display:grid;gap:4px;padding:10px 12px 6px;border-radius:10px;background:color-mix(in srgb,var(--graview-ink) 4%,transparent)}
.graview-one-menu-card>.graview-one-menu-head{min-height:24px;font-size:.875rem}
.graview-one-menu-card .graview-one-menu-grid{margin:0 -6px}
.graview-one-menu-head .graview-bar-host-mark{width:24px;height:24px;font-size:1.25rem}
.graview-one-menu-head .graview-bar-host-mark svg{width:24px;height:24px}
.graview-one-menu-head .graview-one-menu-logo{display:inline-flex;align-items:center;flex:0 1 auto;width:auto;max-width:100%;height:24px;font-size:1.25rem;line-height:1}
.graview-one-menu-head .graview-one-menu-logo :is(svg,img){display:block;width:auto;max-width:100%;height:24px}
.graview-one-menu .graview-profile-keeping{display:grid;grid-column:1/-1;gap:2px;margin:0;padding:0 8px}
.graview-one-menu .graview-profile-keeping:not(:has(button,a)){display:none}
.graview-one-menu .graview-profile-keeping>*{justify-self:stretch}
.graview-one-menu-person{display:grid;gap:4px;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--graview-ink) 4%,transparent)}
.graview-one-menu-person[hidden]{display:none}
.graview-one-menu-opener{position:relative}
.graview-one-menu-opener::before{content:"";position:absolute;inset:calc(50% - 22px) 0}
.graview-one-menu-opener:hover{background:color-mix(in srgb,var(--graview-ink) 7%,transparent)!important}
.graview-one-menu-opener[data-unread]::after,.graview-bar-menu-at:has([data-testid=inbox-count],[data-testid=inbox-dot]) .graview-one-menu-opener::after{content:"";position:absolute;top:calc(50% + 4.5px);left:calc(50% + 7.5px);width:8px;height:8px;border-radius:999px;background:var(--graview-accent);box-shadow:0 0 0 2px var(--graview-badge-ring,var(--graview-bar))}`;

const NO_ITEMS: readonly BarMenuItem[] = [];

/** Words a list is said by in the control's name. */
function sayList(words: readonly string[]): string {
  return words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/**
 * THE ONE MENU'S CONTROL AND THE CARD IT OPENS (Graview HQ feature:f-one-menu-as-drawn).
 * The app bar draws it at its right end; a host with a bar of its own — the
 * desk — stands it at the end of that bar, handing the same `menu`.
 */
export function OneMenu({
  name,
  brand,
  compact = false,
  faces,
  scheme,
  history = false,
  menu,
  appItems = NO_ITEMS,
  hostItems = NO_ITEMS,
  keeping,
  profileHref,
  signature = false,
  person: said = true,
  openFind,
  findWith,
  setOwn,
  actions,
  status,
  share,
  here,
  tools,
  onOpener,
}: {
  /** The app's name: the app part's head, and what the menu is called. */
  readonly name: string;
  /** The app's brand, for its mark at the app part's head. */
  readonly brand: Brand | undefined;
  /** A phone's bar. */
  readonly compact?: boolean | undefined;
  /** The scene and the pages, two of the app part's items. */
  readonly faces?: BarFaces | undefined;
  /** The scheme, chosen under Display. */
  readonly scheme?: BarScheme | undefined;
  /** Whether the app part offers History. */
  readonly history?: boolean | undefined;
  /** The menu as the host fills it: its mark, its items, its part, where search stands. */
  readonly menu?: BarMenu | undefined;
  /** The face's own items for the app part (its conversations, the host's support). */
  readonly appItems?: readonly BarMenuItem[] | undefined;
  /** The face's own rows for the host's part, its last (the host's support chat); they draw that part where the host hands none. */
  readonly hostItems?: readonly BarMenuItem[] | undefined;
  /** The keeper's ways in, under the app part's items. */
  readonly keeping?: ReactNode;
  readonly profileHref?: ((userId: string) => string) | undefined;
  readonly signature?: boolean | undefined;
  /** Whether the avatar says who you are and offers the seats, where a provider is. */
  readonly person?: boolean | undefined;
  /** Opens this app's Find over the bar's row; none, and the menu offers no Search of the app's own. */
  readonly openFind?: (() => void) | undefined;
  /** Hands a `"first"` box's words to this app's Find. */
  readonly findWith?: ((words: string) => void) | undefined;
  /** Where the face draws its own tool (Notifications), among the app part's items. */
  readonly setOwn?: ((element: HTMLElement | null) => void) | undefined;
  /** The host's buttons (FR-227), items of the host's part. */
  readonly actions?: readonly BarAction[] | undefined;
  /** The host's word on who can open the app, under the app's name. */
  readonly status?: BarStatus | undefined;
  /** The host's Share, an item that opens its sentence in place. */
  readonly share?: BarShare | undefined;
  /** Who else is here, beside the avatar. */
  readonly here?: ReactNode;
  /** The face's tools: the standing, and where a face draws it here, its Notifications; among the items.  */
  readonly tools?: ReactNode;
  /** Told the control, for a pane opened from inside the menu to hang from. */
  readonly onOpener?: ((element: HTMLElement | null) => void) | undefined;
}) {
  const graview = useGraviewIfAny();
  const popover = usePopover("app-menu");
  const open = popover.open;
  const { prefetch: reach, SaidPart, QuietPart, app: anApp } = useBarParts();
  // Fetched once the page has drawn and is idle, so the first press opens a whole menu (FR-139); asked again on each open.
  useEffect(() => whenIdle(reach), [reach]);
  useEffect(() => {
    if (open) reach();
  }, [open, reach]);
  const [everOpened, setEverOpened] = useState(false);
  if (open && !everOpened) setEverOpened(true);
  const ids = `graview-one-menu-${useId().replace(/:/g, "")}`;
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const holdTrigger = popover.trigger.ref;
  const holdOpener = useCallback(
    (element: HTMLElement | null) => {
      holdTrigger(element);
      setOpener(element);
    },
    [holdTrigger],
  );
  const toldOpener = useRef(onOpener);
  toldOpener.current = onOpener;
  useEffect(() => toldOpener.current?.(opener), [opener]);
  const putAway = useRef(() => popover.setOpen(false));
  putAway.current = () => popover.setOpen(false);

  /* A part asked to go to the other face (`FACE_EVENT`): gone to as the menu's item would, without opening the menu. */
  const held = useRef(faces);
  held.current = faces;
  useEffect(() => {
    if (!opener) return;
    const go = (event: Event) => {
      const one =
        held.current?.[(event as CustomEvent<"scene" | "pages">).detail];
      if (!one || one.current) return;
      one.reach?.();
      one.go();
    };
    opener.addEventListener(FACE_EVENT, go);
    return () => opener.removeEventListener(FACE_EVENT, go);
  }, [opener]);

  /*
   * A FACE'S OWN TOOL PRESSED IN THE MENU PUTS THE MENU AWAY: Notifications opens its pane from the mark. Heard
   * on the element, not through React: the tools are portals from the face's
   * tree, whose presses never bubble through this one.
   */
  const [own, holdOwn] = useState<HTMLElement | null>(null);
  useEffect(() => setOwn?.(own), [own, setOwn]);
  const [handed, holdHanded] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const pressed = (event: Event) => {
      const target =
        event.target instanceof Element
          ? event.target.closest("button,a")
          : null;
      // The inbox's own press opens its pane, which puts the menu away itself.
      if (
        target &&
        target.getAttribute("aria-haspopup") === null &&
        !target.hasAttribute("data-graview-popover-trigger")
      )
        queueMicrotask(() => putAway.current());
    };
    const at = [own, handed].filter((one): one is HTMLElement => one !== null);
    for (const one of at) one.addEventListener("click", pressed);
    return () => {
      for (const one of at) one.removeEventListener("click", pressed);
    };
  }, [own, handed]);

  /*
   * WHO IS AT THIS KEYBOARD, where a provider says: the seat's own record
   * where the installation declares one, else the principal named as the
   * app names an author. A visitor the host offers a way in is nobody yet.
   * On a page with no app, whom the host says (`menu.person`).
   */
  const person = said && graview !== null;
  const me: AnyGraphNode | undefined =
    graview && graview.principal.id !== undefined
      ? graview.store.graph.getNode(graview.principal.id)
      : undefined;
  const who = !graview
    ? (menu?.person ?? "")
    : me !== undefined
      ? labelOf(graview.store.schema.tryDefinition(me.kind as string), me)
      : graview.principal.id === undefined
        ? "Nobody in particular"
        : nameOfAuthor(graview.principal, {
            graph: graview.store.graph as never,
            schema: graview.store.schema,
            seats: graview.seats,
            people: graview.people,
          });
  const visitor = Boolean(person && graview?.signIn);
  const [personOpen, setPersonOpen] = useState(false);

  const finds = openFind !== undefined;
  const at = searchAt(menu);
  /*
   * A HOST'S NOTIFICATIONS ARE DRAWN ONLY WHERE THERE IS NO APP (Graview HQ
   * feature:f-host-pages-wear-the-bar): inside one the row is the app's own
   * inbox, whose count is the app's, so a host hands one menu to both and
   * neither draws two. In the host's part where it hands one, else the
   * place's own, where the app's row stands in an app.
   */
  // `omit` leaves out an app's own items; these are the host's, given by it alone.
  const notes = graview ? undefined : menu?.notifications;
  const noteIn = !notes ? null : menu?.host !== undefined ? "host" : "app";
  const unread = unreadOf(notes);
  const hostActions = actions ?? [];
  // The host's buttons are the host's part's where it has one, else the app's.
  // A host's part with nothing in it is not drawn (`menuParts`); its buttons alone give it one.
  const hostPart =
    hostActions.length > 0 &&
    (menu?.host !== undefined || menu?.mark !== undefined);
  const appHas =
    Boolean(faces) ||
    history ||
    Boolean(scheme) ||
    appItems.length > 0 ||
    keeping !== undefined ||
    person ||
    noteIn === "app" ||
    Boolean(share) ||
    // A face draws its own tools there; a host's page has no face.
    Boolean(setOwn && anApp) ||
    (!hostPart && hostActions.length > 0) ||
    (graview?.settings.length ?? 0) > 0 ||
    Boolean(graview && hoverChipsOn(graview.ai));
  const parts = [...menuParts({ menu, finds, app: appHas })];
  if ((hostPart || hostItems.length > 0 || noteIn === "host") && !parts.includes("host")) parts.push("host");
  const searches = at !== "none" && (finds || Boolean(menu?.search?.onSearch));
  // Search falls to the app's part where the host's part it was placed in is not drawn.
  const searchIn = !searches
    ? null
    : at === "host" && !parts.includes("host")
      ? "app"
      : at;
  const close = () => popover.setOpen(false);
  // The parts in the order they are drawn: the first says, once, when it did not arrive.
  const drawn: PartProps["which"][] = parts.flatMap(
    (part): PartProps["which"][] =>
      part === "app"
        ? ["app", "app-after"]
        : part === "host"
          ? ["host"]
          : part === "card"
            ? ["card"]
            : ["search"],
  );
  if (signature) drawn.push("foot");
  // The app's part in the host's order; the first of it fetched says, once, when it did not arrive.
  const segments = appOrder(menu);
  const firstDrawn = segments.findIndex(
    (one) => !("builtIn" in one) || (one.builtIn !== "tools" && one.builtIn !== "keeping"),
  );
  const part = (which: PartProps["which"], segment?: BarAppSegment, said = which === drawn[0]) => {
    if (!everOpened) return null;
    const Drawn = said ? SaidPart : QuietPart;
    return (
      <Suspense fallback={null}>
        <Drawn
          which={which}
          segment={segment}
          appName={name}
          menu={menu}
          faces={faces}
          scheme={scheme}
          history={history}
          appItems={appItems}
          hostItems={hostItems}
          openFind={openFind}
          findWith={findWith}
          searchIn={searchIn}
          actions={
            which === "host" ||
            ((which === "app-after" ||
              (which === "segment" &&
                segment !== undefined &&
                "builtIn" in segment &&
                segment.builtIn === "buttons")) &&
              !hostPart)
              ? hostActions
              : []
          }
          share={share}
          notifications={noteIn === "host" ? (which === "host" ? notes : undefined) : notes}
          me={me}
          who={who}
          profileHref={profileHref}
          close={close}
        />
      </Suspense>
    );
  };

  // A menu that would hold nothing is not drawn: no control opens an empty card.
  if (parts.length === 0 && signature === false) return null;
  const mark = menu?.mark;
  const hostName = menu?.host?.label ?? mark?.label;
  const card = menu?.host?.card;
  // Named for whose it is and what it holds: "Nora — menu: Homeflow and Graview".
  // Named for the person where they have a name of their own; a seat nobody named ("somebody") is just the menu.
  const named =
    (graview ? person && graview.principal.id !== undefined : said) &&
    !visitor &&
    who !== "" &&
    !/^(somebody|nobody in particular)$/i.test(who);
  const label = `${visitor ? "Not signed in — menu" : named ? `${who} — menu` : "Menu"}${unread > 0 ? `, ${unread} unread ${unread === 1 ? "notification" : "notifications"}` : ""}: ${sayList([name, ...(parts.includes("host") && hostName ? [hostName] : [])])}`;

  return (
    <div
      className="graview-bar-menu-at"
      style={{
        position: "relative",
        flex: "0 0 auto",
        display: "flex",
        alignItems: "center",
      }}
    >
      <style>{MENU_CSS}</style>
      <button
        type="button"
        className="graview-one-menu-opener"
        data-testid="app-menu-open"
        {...popover.trigger}
        ref={holdOpener}
        onClick={popover.toggle}
        onPointerEnter={reach}
        onFocus={reach}
        aria-label={label}
        title={named ? who : "Menu"}
        // What the scene and the pages are called here, for a first look's hint before the menu has been opened.
        {...(faces
          ? { "data-scene": faces.scene.label, "data-pages": faces.pages.label }
          : {})}
        // The badge, where the host says some are unread and no app's inbox does.
        {...(unread > 0 ? { "data-unread": unread } : {})}
        // A tool's size on the bar like every other control, the indicator's tile drawn 28px tall in it; its ::before reaches 44px tall about its middle, and it is wider than 44 already, so a finger finds it.
        style={{ ...toolStyle, padding: "0 3px" }}
      >
        <Indicator
          who={named ? who : ""}
          visitor={visitor}
          picture={menu?.avatar}
          size={INDICATOR_SIZE}
          testId="profile-mark"
        />
      </button>
      <MenuOpenerContext.Provider value={opener}>
        <div
          {...popover.pane}
          role="dialog"
          aria-label={`${name} — menu`}
          data-testid="app-menu"
          data-graview-offstage=""
          hidden={!open}
          className="graview-one-menu"
          {...(compact ? { "data-sheet": "" } : {})}
          style={POPOVER_STYLE}
        >
          {/* The host's few words, above every part, a search box placed first too (Graview HQ feature:f-menu-how-to-use-banner). */}
          {menu?.banner ? part("banner", undefined, false) : null}
          {parts.includes("search") ? (
            <div
              role="group"
              aria-label="Search"
              data-testid="app-menu-search"
              data-menu-part="search"
              className="graview-one-menu-part"
            >
              {part("search")}
            </div>
          ) : null}
          {parts.includes("app") ? (
            <section
              aria-labelledby={`${ids}-app`}
              data-testid="app-menu-part-app"
              data-menu-part="app"
              className="graview-one-menu-part"
            >
              <div className="graview-one-menu-head">
                {/* Drawn once the menu has been opened, as its items are: a mark that is a path is an image, and a closed menu asks for nothing. */}
                {everOpened ? (
                  <AppMark brand={brand} size={24} testId="app-menu-mark" />
                ) : null}
                <span className="graview-one-menu-named">
                  <span id={`${ids}-app`} data-testid="app-menu-app-name">
                    {name}
                  </span>
                  {status ? <StatusLine status={status} /> : null}
                </span>
                <span className="graview-one-menu-corner">
                  {here}
                  {person ? (
                    <button
                      type="button"
                      className="graview-one-menu-avatar"
                      data-testid="profile-open"
                      aria-expanded={personOpen || visitor}
                      aria-controls={`${ids}-person`}
                      aria-label={visitor ? "Not signed in" : `You: ${who}`}
                      title={visitor ? "Not signed in" : who}
                      onClick={() => setPersonOpen((was) => !was)}
                    >
                      <Indicator
                        who={named ? who : ""}
                        visitor={visitor}
                        picture={menu?.avatar}
                        size={22}
                        testId="app-menu-avatar"
                      />
                    </button>
                  ) : null}
                </span>
              </div>
              {person ? (
                <div
                  id={`${ids}-person`}
                  className="graview-one-menu-person"
                  data-testid="app-menu-person"
                  hidden={!(personOpen || visitor)}
                >
                  {part("person")}
                </div>
              ) : null}
              <div
                className="graview-one-menu-grid"
                data-testid="app-menu-items"
              >
                {/*
                  * In the host's order (`appOrder`): its items and the framework's
                  * own, each where it put it, those it left out not drawn. The
                  * face's tools and the keeper's ways in are mounted whether or
                  * not the menu is open: a pane or a studio opened from them outlives it.
                  */}
                {segments.map((segment, at) =>
                  "builtIn" in segment && segment.builtIn === "tools" ? (
                    <Fragment key="tools">
                      {/* The face's own tool — Notifications — drawn here by the face, whether or not the menu is open. */}
                      {setOwn ? (
                        <div
                          ref={holdOwn}
                          className="graview-one-menu-own"
                          data-graview-bar-own=""
                        />
                      ) : null}
                      {/* The face's tools handed to the bar — the standing, and on a shell of the pages' own, its Notifications. */}
                      {tools ? (
                        <div ref={holdHanded} className="graview-one-menu-own">
                          {tools}
                        </div>
                      ) : null}
                      {noteIn === "app" ? part("segment", segment) : null}
                    </Fragment>
                  ) : "builtIn" in segment && segment.builtIn === "keeping" ? (
                    keeping !== undefined ? (
                      <div
                        key="keeping"
                        className="graview-profile-keeping"
                        data-testid="profile-keeping"
                      >
                        {keeping}
                      </div>
                    ) : null
                  ) : (
                    <Fragment key={"builtIn" in segment ? segment.builtIn : `items-${at}`}>
                      {part("segment", segment, drawn[0] === "app" && at === firstDrawn)}
                    </Fragment>
                  ),
                )}
              </div>
            </section>
          ) : null}
          {/* The workspace's card, a section of its own between the app's part and the host's. */}
          {parts.includes("card") && card ? (
            <section
              aria-label={card.label}
              data-testid="app-menu-card"
              data-menu-part="card"
              className="graview-one-menu-part"
            >
              {part("card")}
            </section>
          ) : null}
          {/* The host's part, last: headed by its logo, drawn whole as given, and its words only where it says them. */}
          {parts.includes("host") ? (
            <section
              {...(menu?.host?.label !== undefined
                ? { "aria-labelledby": `${ids}-host` }
                : { "aria-label": hostName ?? "More" })}
              data-testid="app-menu-part-host"
              data-menu-part="host"
              className="graview-one-menu-part"
            >
              {mark || menu?.host?.label !== undefined ? (
                <div className="graview-one-menu-head">
                  {mark ? <HostLogo icon={mark.icon} /> : null}
                  {menu?.host?.label !== undefined ? (
                    <span id={`${ids}-host`}>{menu.host.label}</span>
                  ) : null}
                </div>
              ) : null}
              {part("host")}
            </section>
          ) : null}
          {signature ? part("foot") : null}
        </div>
      </MenuOpenerContext.Provider>
    </div>
  );
}

/** The host's sharing state, under the app's name: its word, the sentence its description; a link where it has an `href`. */
function StatusLine({ status }: { readonly status: BarStatus }) {
  const said = `graview-status-said-${useId().replace(/:/g, "")}`;
  const own =
    status.icon &&
    status.icon !== "lock" &&
    status.icon !== "globe" &&
    status.icon !== "people"
      ? status.icon
      : undefined;
  const words = (
    <>
      {own ? <MarkIcon icon={own} testId="app-status-mark" /> : null}
      <span className="graview-bar-status-words">{status.label}</span>
    </>
  );
  return (
    <span className="graview-one-menu-status">
      {status.href !== undefined ? (
        <a
          data-testid="app-status"
          href={status.href}
          {...(status.target ? { target: status.target, rel: "noopener" } : {})}
          title={status.description}
          aria-describedby={said}
          style={{ color: "inherit" }}
        >
          {words}
        </a>
      ) : (
        <span
          data-testid="app-status"
          title={status.description}
          aria-describedby={said}
        >
          {words}
        </span>
      )}
      <span id={said} className="graview-bar-said">
        {status.description}
      </span>
    </span>
  );
}

/** Whether a mark is an image's address rather than markup or a glyph. */
const isImageAddress = (icon: string): boolean => /^(https?:|data:image\/|blob:|\/|\.{1,2}\/)/.test(icon.trim());

/** The host's logo at its part's head, drawn whole as given at its own width — never cut into a tile; hidden from a reader, the part's name says it. */
function HostLogo({ icon }: { readonly icon: string }) {
  const markup = useMarkup(isInlineSvg(icon) ? icon : undefined);
  if (markup)
    return <span className="graview-one-menu-logo" data-testid="app-menu-host-mark" aria-hidden="true" dangerouslySetInnerHTML={markup} />;
  if (isImageAddress(icon))
    return (
      <span className="graview-one-menu-logo" data-testid="app-menu-host-mark" aria-hidden="true">
        <img src={icon} alt="" />
      </span>
    );
  return <span className="graview-one-menu-logo" data-testid="app-menu-host-mark" aria-hidden="true">{icon}</span>;
}

/** The host's mark: an inline `<svg>` drawn as one, anything else as the glyph it is; hidden from a reader, the label says it. */
function MarkIcon({
  icon,
  testId = "app-menu-host-mark",
}: {
  readonly icon: string;
  readonly testId?: string;
}) {
  const markup = useMarkup(isInlineSvg(icon) ? icon : undefined);
  return markup ? (
    <span
      className="graview-bar-host-mark"
      data-testid={testId}
      aria-hidden="true"
      dangerouslySetInnerHTML={markup}
    />
  ) : (
    <span
      className="graview-bar-host-mark"
      data-testid={testId}
      aria-hidden="true"
    >
      {icon}
    </span>
  );
}

/**
 * THE PERSON'S INDICATOR (Graview HQ feature:f-one-menu-as-drawn, shape B
 * by feature:f-indicator-shape-b, the tile alone by
 * feature:f-indicator-bigger-tile-no-dot): a tile holding the person — the
 * host's picture of them, else their initials — and nothing else, the tile empty
 * for nobody in particular or a visitor not signed in. The same at the bar's
 * top right on every page, whatever the app's nav (`personIndicator`,
 * `@graview/core`, which the Graverse page draws too).
 */
function Indicator({
  who,
  visitor,
  picture,
  size,
  testId,
}: {
  readonly who: string;
  readonly visitor: boolean;
  readonly picture?: string | undefined;
  readonly size: number;
  readonly testId: string;
}) {
  const id = `graview-indicator-${useId().replace(/:/g, "")}`;
  const shown = visitor
    ? undefined
    : picture !== undefined && isInlineSvg(picture)
      ? `data:image/svg+xml;utf8,${encodeURIComponent(picture)}`
      : picture;
  const initials = visitor ? "" : initialsOf(who);
  return (
    <span
      className="graview-one-menu-indicator"
      data-testid={testId}
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html: personIndicator({
          size,
          id,
          ...(shown ? { picture: shown } : {}),
          initials,
        }),
      }}
    />
  );
}

/** One letter for one word, the first and last for more: "Nora" → N, "Ada Lovelace" → AL. */
export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => /\p{L}|\p{N}/u.test(word[0] ?? ""));
  if (words.length === 0) return "";
  return (
    words.length === 1 ? words[0]![0]! : `${words[0]![0]}${words.at(-1)![0]}`
  ).toUpperCase();
}

/** When the page is idle and online — or, where the browser cannot say when it is idle, a little after it has drawn. */
function whenIdle(then: () => void): () => void {
  const go = () => {
    if (typeof navigator === "undefined" || navigator.onLine !== false) then();
  };
  const idle = globalThis as {
    requestIdleCallback?: (
      run: () => void,
      options?: { timeout: number },
    ) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (idle.requestIdleCallback) {
    const asked = idle.requestIdleCallback(go, { timeout: 5000 });
    return () => idle.cancelIdleCallback?.(asked);
  }
  const later = setTimeout(go, 2500);
  return () => clearTimeout(later);
}
