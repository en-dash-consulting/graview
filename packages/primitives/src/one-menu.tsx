import { isInlineSvg, labelOf, nameOfAuthor, type AnyGraphNode, type Brand } from "@graview/core";
import { POPOVER_STYLE, useGraviewIfAny, usePopover } from "@graview/react/provider";
import { hoverChipsOn } from "@graview/tools/frame";
import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { FACE_EVENT, menuSections, toolStyle, type BarFaces, type BarMenu, type BarScheme, type MenuRow, type BarMenuSectionKey } from "./app-bar.js";
import { AppMark } from "./app-title.js";
import { barPanes } from "./bar-panes-door.js";
import { useMarkup } from "./markup.js";

/*
 * ONE MENU AT THE TOP RIGHT (Graview HQ feature:f-one-menu-top-right).
 *
 * The bar had two menus: the app's, a chevron beside its name — the scene
 * and the pages, History, a host's rows, the scheme — and the person's, a
 * letter at the right end — who you are, the host's own actions, the
 * keeper's ways in, the seats, your settings. Which one held what had to be
 * learned, and a host's rows were split between them by a rule nobody saw.
 *
 * Now there is one, opened from the bar's right end — the host's mark where
 * the host gives one, else the person — and it reads from the nearest thing
 * to the farthest:
 *
 *   search      — first: what is typed goes to this app's Find, the bar's
 *                 own box, and the host's search reaches the rest;
 *   This app    — its logo and its name: the scene and the pages, History,
 *                 Conversations, the host's rows about the app, the
 *                 keeper's ways in ("Edit this app"), and Display — the
 *                 scheme and the reader's settings, opened in place;
 *   This workspace — the host's rows: switch workspace, the other apps;
 *   Global      — headed by the host's mark: who you are and the seats,
 *                 and the host's rows: account settings, sign out.
 *
 * A section with no rows is not drawn. The bar draws the control at once;
 * what is behind it is fetched with the bar's panes when it is first
 * reached for, as the person's menu was. The keeper's ways in are mounted
 * whether or not it is open, hidden while it is closed: the studio they
 * open outlives the menu.
 */

const MENU_CSS = `
.graview-one-menu{width:min(320px,calc(100vw - 24px));gap:2px}
.graview-one-menu[data-sheet]{width:var(--graview-bar-width,100vw);max-width:100vw;border-radius:0 0 12px 12px}
.graview-one-menu-section{display:grid;gap:2px;margin:0;padding:6px 0 4px}
.graview-one-menu-section+.graview-one-menu-section{border-top:1px solid var(--graview-edge)}
.graview-one-menu-section[data-menu-section=app]:not(:has(button,a,input)){display:none}
.graview-one-menu-head{display:flex;align-items:center;gap:8px;min-height:24px;margin:2px 8px 4px;font-size:.6875rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--graview-ink-muted)}
.graview-one-menu-head[data-named]{font-size:.875rem;letter-spacing:normal;text-transform:none;color:var(--graview-ink)}
.graview-one-menu-head .graview-bar-host-mark{width:16px;height:16px}
.graview-one-menu .graview-profile-keeping{gap:2px;margin:0}
.graview-one-menu .graview-profile-keeping>*{justify-self:stretch}
.graview-one-menu-opener{border-radius:999px}
${/* The bar's tool (TOOL, 30px) less its edge, written out: app-bar.js imports this module, so nothing of it is read as this module loads. */ ""}
.graview-one-menu-initial{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:999px;font-size:.8125rem;font-weight:600;background:var(--graview-panel-muted);color:var(--graview-ink);border:1px solid var(--graview-edge)}`;

const NO_ROWS: readonly MenuRow[] = [];

/** The parts behind the control, fetched with the bar's panes: the first one drawn says, once, when it did not arrive (FR-139). */
type PartProps = Parameters<typeof import("./bar-panes.js").MenuPart>[0];
const SaidPart = barPanes.part((panes, props: PartProps) => <panes.MenuPart {...props} />, { what: "The menu" });
const QuietPart = barPanes.part((panes, props: PartProps) => <panes.MenuPart {...props} />, { quiet: true });

/** Words a section is said by in the control's name. */
function sayList(words: readonly string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/**
 * THE ONE MENU'S CONTROL AND WHAT IT OPENS (Graview HQ feature:f-one-menu-top-right).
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
  appRows = NO_ROWS,
  keeping,
  profileHref,
  signature = false,
  person: said = true,
  findWith,
}: {
  /** The app's name: This app's head, and what the menu is called. */
  readonly name: string;
  /** The app's brand, for its logo at This app's head. */
  readonly brand: Brand | undefined;
  /** A phone's bar: the menu opens as a sheet as wide as the bar. */
  readonly compact?: boolean | undefined;
  /** The scene and the pages, This app's first rows. */
  readonly faces?: BarFaces | undefined;
  /** The scheme, chosen under This app. */
  readonly scheme?: BarScheme | undefined;
  /** Whether This app offers History. */
  readonly history?: boolean | undefined;
  /** The menu as the host fills it: its mark, its search, its rows for each section. */
  readonly menu?: BarMenu | undefined;
  /** The face's own rows for This app, before the host's. */
  readonly appRows?: readonly MenuRow[] | undefined;
  /** The keeper's ways in, under This app. */
  readonly keeping?: ReactNode;
  readonly profileHref?: ((userId: string) => string) | undefined;
  readonly signature?: boolean | undefined;
  /** Whether Global says who you are and offers the seats, where a provider is. */
  readonly person?: boolean | undefined;
  /** Hands what is typed at the menu's top to this app's Find; none, and the search is the host's alone. */
  readonly findWith?: ((words: string) => void) | undefined;
}) {
  const graview = useGraviewIfAny();
  const popover = usePopover("app-menu");
  const open = popover.open;
  const reach = () => barPanes.prefetch();
  // Fetched once the page has drawn and is idle, so the first press opens a whole menu (FR-139); asked again on each open.
  useEffect(() => whenIdle(reach), []);
  useEffect(() => {
    if (open) reach();
  }, [open]);
  const [everOpened, setEverOpened] = useState(false);
  if (open && !everOpened) setEverOpened(true);
  const ids = `graview-one-menu-${useId().replace(/:/g, "")}`;

  /* A part asked to go to the other face (`FACE_EVENT`): gone to as the menu's row would, without opening the menu. */
  const opener = useRef<HTMLElement | null>(null);
  const held = useRef(faces);
  held.current = faces;
  useEffect(() => {
    const element = opener.current;
    if (!element) return;
    const go = (event: Event) => {
      const one = held.current?.[(event as CustomEvent<"scene" | "pages">).detail];
      if (!one || one.current) return;
      one.reach?.();
      one.go();
    };
    element.addEventListener(FACE_EVENT, go);
    return () => element.removeEventListener(FACE_EVENT, go);
  }, []);

  /*
   * WHO IS AT THIS KEYBOARD, where a provider says: the seat's own record
   * where the installation declares one, else the principal named as the
   * app names an author. A visitor the host offers a way in is nobody yet.
   */
  const person = said && graview !== null;
  const me: AnyGraphNode | undefined = graview && graview.principal.id !== undefined ? graview.store.graph.getNode(graview.principal.id) : undefined;
  const who = !graview
    ? ""
    : me !== undefined
      ? labelOf(graview.store.schema.tryDefinition(me.kind as string), me)
      : graview.principal.id === undefined
        ? "Nobody in particular"
        : nameOfAuthor(graview.principal, { graph: graview.store.graph as never, schema: graview.store.schema, seats: graview.seats, people: graview.people });
  const visitor = Boolean(person && graview?.signIn);

  const appHas = Boolean(faces) || history || Boolean(scheme) || appRows.length > 0 || keeping !== undefined || (graview?.settings.length ?? 0) > 0 || Boolean(graview && hoverChipsOn(graview.ai));
  const sections = menuSections({ menu, finds: findWith !== undefined, app: appHas, person });
  const close = () => popover.setOpen(false);
  // The parts in the order they are drawn: the first says, once, when it did not arrive.
  const drawn: PartProps["which"][] = sections.flatMap((section): PartProps["which"][] => (section === "app" ? ["app", "app-after"] : section === "global" ? (person ? ["person", "global"] : ["global"]) : [section]));
  if (signature) drawn.push("foot");
  const part = (which: PartProps["which"]) => {
    if (!everOpened) return null;
    const Drawn = which === drawn[0] ? SaidPart : QuietPart;
    return (
      <Suspense fallback={null}>
        <Drawn which={which} appName={name} menu={menu} faces={faces} scheme={scheme} history={history} appRows={appRows} findWith={findWith} me={me} who={who} profileHref={profileHref} close={close} />
      </Suspense>
    );
  };

  // A menu that would hold nothing is not drawn: no control opens an empty pane.
  if (sections.length === 0 && signature === false) return null;
  const mark = menu?.mark;
  const lead = mark ? mark.label : visitor ? "Not signed in" : person ? who : name;
  const named: Record<BarMenuSectionKey, string> = { search: "search", app: menu?.app?.label ?? name, workspace: menu?.workspace?.label ?? "this workspace", global: menu?.global?.label ?? mark?.label ?? (visitor ? "sign in" : "you") };
  const label = `${lead} — menu: ${sayList(sections.map((section) => named[section]))}`;

  return (
    <div className="graview-bar-menu-at" style={{ position: "relative", flex: "0 0 auto" }}>
      <style>{MENU_CSS}</style>
      <button
        type="button"
        className="graview-one-menu-opener"
        data-testid="app-menu-open"
        {...popover.trigger}
        ref={(element: HTMLElement | null) => {
          popover.trigger.ref(element);
          opener.current = element;
        }}
        onClick={popover.toggle}
        onPointerEnter={reach}
        onFocus={reach}
        aria-label={label}
        title={label}
        // What the scene and the pages are called here, for a first look's hint before the menu has been opened.
        {...(faces ? { "data-scene": faces.scene.label, "data-pages": faces.pages.label } : {})}
        style={{ ...toolStyle, borderRadius: 999 }}
      >
        {mark ? <MarkIcon icon={mark.icon} /> : person ? <PersonMark who={who} visitor={visitor} /> : <MenuMark />}
      </button>
      <div
        {...popover.pane}
        role="group"
        aria-label={`${name} — menu`}
        data-testid="app-menu"
        data-graview-offstage=""
        hidden={!open}
        className="graview-bar-list graview-one-menu"
        {...(compact ? { "data-sheet": "" } : {})}
        style={POPOVER_STYLE}
      >
        {sections.includes("search") ? (
          <div role="group" aria-label="Search" data-testid="app-menu-search" data-menu-section="search" className="graview-one-menu-section">
            {part("search")}
          </div>
        ) : null}
        {sections.includes("app") ? (
          <div role="group" aria-labelledby={`${ids}-app`} data-testid="app-menu-section-app" data-menu-section="app" className="graview-one-menu-section">
            <div className="graview-one-menu-head" data-named="">
              {/* Drawn once the menu has been opened, as its rows are: a mark that is a path is an image, and a closed menu asks for nothing. */}
              {everOpened ? <AppMark brand={brand} size={18} testId="app-menu-mark" /> : null}
              <span id={`${ids}-app`} data-testid="app-menu-app-name">{menu?.app?.label ?? name}</span>
            </div>
            {part("app")}
            {/*
              * THE WAYS INTO THE APP ITSELF, for whoever keeps it — the
              * installation, "Edit this app" — plain rows like the others,
              * under no heading of their own, mounted whether or not the
              * menu is open: the studio they open outlives it. The block
              * hides itself when it holds nothing (`.graview-profile-keeping`,
              * theme.ts), as for a seat that may not edit.
              */}
            {keeping !== undefined ? (
              <div className="graview-profile-keeping" data-testid="profile-keeping">
                {keeping}
              </div>
            ) : null}
            {part("app-after")}
          </div>
        ) : null}
        {sections.includes("workspace") ? (
          <div role="group" aria-labelledby={`${ids}-workspace`} data-testid="app-menu-section-workspace" data-menu-section="workspace" className="graview-one-menu-section">
            <div id={`${ids}-workspace`} className="graview-one-menu-head">
              {menu?.workspace?.label ?? "This workspace"}
            </div>
            {part("workspace")}
          </div>
        ) : null}
        {sections.includes("global") ? (
          <div role="group" aria-labelledby={`${ids}-global`} data-testid="app-menu-section-global" data-menu-section="global" className="graview-one-menu-section">
            <div className="graview-one-menu-head" {...(mark ? { "data-named": "" } : {})}>
              {mark ? <MarkIcon icon={mark.icon} /> : null}
              <span id={`${ids}-global`}>{menu?.global?.label ?? mark?.label ?? "You"}</span>
            </div>
            {person ? part("person") : null}
            {part("global")}
          </div>
        ) : null}
        {signature ? part("foot") : null}
      </div>
    </div>
  );
}

/** The host's mark: an inline `<svg>` drawn as one, anything else as the glyph it is; hidden from a reader, the label says it. */
function MarkIcon({ icon }: { readonly icon: string }) {
  const markup = useMarkup(isInlineSvg(icon) ? icon : undefined);
  return markup ? <span className="graview-bar-host-mark" data-testid="app-menu-host-mark" aria-hidden="true" dangerouslySetInnerHTML={markup} /> : <span className="graview-bar-host-mark" data-testid="app-menu-host-mark" aria-hidden="true">{icon}</span>;
}

/** The person: the first letter of their name in a circle, or — a visitor offered a way in — a person's outline. */
function PersonMark({ who, visitor }: { readonly who: string; readonly visitor: boolean }) {
  return (
    <span aria-hidden="true" data-testid="profile-mark" className="graview-one-menu-initial">
      {visitor ? (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4">
          <circle cx="8" cy="5.5" r="2.75" />
          <path d="M2.75 14c.6-2.9 2.7-4.5 5.25-4.5s4.65 1.6 5.25 4.5" />
        </svg>
      ) : (
        (who.trim()[0] ?? "?").toUpperCase()
      )}
    </span>
  );
}

/** Three lines: the menu where there is neither a host's mark nor a person to draw. */
function MenuMark() {
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M3 4.5 H13 M3 8 H13 M3 11.5 H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** When the page is idle and online — or, where the browser cannot say when it is idle, a little after it has drawn. */
function whenIdle(then: () => void): () => void {
  const go = () => {
    if (typeof navigator === "undefined" || navigator.onLine !== false) then();
  };
  const idle = globalThis as { requestIdleCallback?: (run: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (idle.requestIdleCallback) {
    const asked = idle.requestIdleCallback(go, { timeout: 5000 });
    return () => idle.cancelIdleCallback?.(asked);
  }
  const later = setTimeout(go, 2500);
  return () => clearTimeout(later);
}
