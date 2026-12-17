import {
  humanizeField,
  isInlineSvg,
  type AnyGraphNode,
  type AnySchema,
} from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import {
  lazyModule,
  useGraview,
  useGraviewIfAny,
  usePlayback,
} from "@graview/react/provider";
import { hoverChipsOn } from "@graview/tools/frame";
import {
  Suspense,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { aiChunk } from "./ai-chunks.js";
import type {
  BarAction,
  BarFaces,
  BarMenu,
  BarScheme,
  BarShare,
  BarShareLink,
  BarMenuItem,
  BarMenuSearchAt,
  BarAppSegment,
  SchemeChoice,
} from "./app-bar.js";
import { choiceStyle } from "./choice.js";
import { useMarkup } from "./markup.js";
import { prefetchTimeline } from "./past-bar.js";
import { Seats } from "./seats.js";
import { SIGN_IN_ROW } from "./sign-in-row.js";
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/*
 * WHAT THE ONE MENU HOLDS (Graview HQ feature:f-one-menu-as-drawn), fetched
 * with the bar's panes when it is first reached for. The card itself — its
 * control, its parts and their heads, the avatar — is drawn at once
 * (`one-menu.tsx`); each part here fills one place in it, every item a short
 * label in its part's grid:
 *
 *   search     — a box at the card's top, where the host asks for one
 *                (`search.at: "first"`): its words go on in this app's Find;
 *   app        — Sharing (the host's Share, opened in place), the host's
 *                items about the app, the face's own (its conversations,
 *                the host's support);
 *   app-after  — the scene and the pages, History, Search where it stands
 *                here, the host's buttons where it has no part of its own,
 *                and Display — the scheme, the reader's own settings, the
 *                hover chips' switch — opened in place;
 *   card       — the workspace's card (`host.card`), a section of its own
 *                between the app's part and the host's;
 *   host       — Search where it stands here, the host's items and its
 *                buttons, and last the face's rows for it (the support chat);
 *   person     — who you are, or the host's way in for a visitor, and the
 *                seats, opened in place from the avatar;
 *   foot       — "Built with Graview", where the host asks for it.
 */

/* The menu's own rules, fetched with its items. */
const MENU_CSS = `
.graview-one-menu-contents{display:contents}
.graview-one-menu-item[data-has-items]{grid-column:1/-1}
.graview-one-menu-sub{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:-2px 0 4px 12px;padding-left:6px;border-left:1px solid var(--graview-edge)}
.graview-one-menu-sub[hidden]{display:none}
.graview-one-menu-chevron{display:inline-flex;margin-left:6px;color:var(--graview-ink-muted);transition:transform .15s}
.graview-one-menu-item[aria-expanded=true] .graview-one-menu-chevron{transform:rotate(180deg)}
.graview-one-menu-who{display:grid;gap:3px}
.graview-one-menu-who+.graview-one-menu-who{margin-top:8px}
.graview-one-menu-search{display:grid;gap:2px}
.graview-one-menu-search input{box-sizing:border-box;width:100%;height:34px;margin:0;padding:0 10px;border:1px solid var(--graview-edge);border-radius:8px;background:var(--graview-ground);color:var(--graview-ink);font:inherit;font-size:.875rem}
.graview-one-menu-settings{display:grid;gap:10px;margin:2px 8px 8px}
.graview-one-menu-settings[hidden]{display:none}
.graview-one-menu-eyebrow{margin:0;font-size:.6875rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--graview-ink-muted)}
.graview-one-menu-share{display:grid;gap:8px;margin:2px 8px 8px;font-size:.875rem;line-height:1.45}
.graview-one-menu-share[hidden]{display:none}
.graview-one-menu-share p{margin:0;color:var(--graview-ink-muted)}
.graview-one-menu-share-links{display:flex;flex-wrap:wrap;gap:4px 16px}
.graview-one-menu-share-links :is(a,button){display:inline-flex;align-items:center;min-height:28px;padding:0;border:0;background:none;box-shadow:none;font:inherit;font-weight:600;color:var(--graview-accent);text-decoration:none;cursor:pointer}`;

const SCHEME_WORDS: Record<SchemeChoice, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

/* The reader's switch for hover chips, fetched with them, only where the host offers them: a page whose host did not ask carries neither. */
const ChipsSwitch = /* @__PURE__ */ lazyModule(
  retryingImport(aiChunk("hoverChips")),
).part(
  (
    module,
    props: {
      readonly legend: CSSProperties;
      readonly style: CSSProperties;
      readonly choice: (chosen: boolean) => CSSProperties;
    },
  ) => <module.HoverChipsSwitch {...props} />,
  { quiet: true },
);

export interface MenuPartProps {
  readonly which: "search" | "app" | "app-after" | "segment" | "card" | "host" | "person" | "foot";
  /** For `segment`: one run of the app's part, the host's items or one of the framework's own (`appOrder`). */
  readonly segment?: BarAppSegment | undefined;
  readonly appName: string;
  readonly menu?: BarMenu | undefined;
  readonly faces?: BarFaces | undefined;
  readonly scheme?: BarScheme | undefined;
  readonly history: boolean;
  readonly appItems: readonly BarMenuItem[];
  /** The face's own rows for the host's part, drawn last in it. */
  readonly hostItems?: readonly BarMenuItem[] | undefined;
  /** Opens this app's Find over the bar's row; none where the bar has no Find. */
  readonly openFind?: (() => void) | undefined;
  /** Hands what is typed in a `"first"` box to this app's Find. */
  readonly findWith?: ((words: string) => void) | undefined;
  /** Where Search stands, or null where there is none. */
  readonly searchIn: BarMenuSearchAt | null;
  /** The host's buttons drawn in this part. */
  readonly actions: readonly BarAction[];
  readonly share?: BarShare | undefined;
  readonly me: AnyGraphNode | undefined;
  readonly who: string;
  readonly profileHref?: ((userId: string) => string) | undefined;
  readonly close: () => void;
}

export function MenuPart(props: MenuPartProps) {
  const { which } = props;
  return (
    <>
      <style>{MENU_CSS}</style>
      {which === "search" ? (
        <SearchBox {...props} />
      ) : which === "app" ? (
        <AppPart {...props} />
      ) : which === "app-after" ? (
        <AppAfter {...props} />
      ) : which === "segment" ? (
        <Segment {...props} />
      ) : which === "card" ? (
        <CardPart {...props} />
      ) : which === "host" ? (
        <HostPart {...props} />
      ) : which === "person" ? (
        <Person {...props} />
      ) : (
        <Signature />
      )}
    </>
  );
}

/**
 * SEARCH AT THE CARD'S TOP, where the host asks for it there (`"first"`): a
 * box whose first keystroke closes the menu and goes on in this app's Find
 * on the bar, the words and the keyboard with it — and, where the host
 * reaches further, its search, handed the words typed (the box then keeps
 * them until Enter takes them to Find, or the host's item is pressed).
 */
function SearchBox({ appName, menu, findWith, close }: MenuPartProps) {
  const [words, setWords] = useState("");
  const beyond = menu?.search?.onSearch ? menu.search : undefined;
  return (
    <div className="graview-one-menu-search">
      {findWith ? (
        <input
          type="search"
          data-testid="app-menu-search-box"
          aria-label={`Search ${appName}`}
          placeholder={`Search ${appName}…`}
          autoComplete="off"
          value={words}
          onChange={(event) => {
            const typed = event.currentTarget.value;
            if (!beyond) {
              close();
              findWith(typed);
              return;
            }
            setWords(typed);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            close();
            findWith(words);
          }}
        />
      ) : null}
      {beyond ? (
        <Item
          testId="app-menu-search-beyond"
          label={
            words
              ? `${beyond.label ?? "Search everywhere"}: “${words}”`
              : (beyond.label ?? "Search everywhere")
          }
          close={close}
          onSelect={() => beyond.onSearch?.(words)}
        />
      ) : null}
    </div>
  );
}

/** Search as an item — this app's Find, over the bar's row — and the host's search beyond it. */
function SearchItems({ menu, openFind, close }: MenuPartProps) {
  const beyond = menu?.search?.onSearch ? menu.search : undefined;
  return (
    <>
      {openFind ? (
        <Item
          testId="app-menu-search-open"
          label="Search"
          close={close}
          onSelect={openFind}
        />
      ) : null}
      {beyond ? (
        <Item
          testId="app-menu-search-beyond"
          label={beyond.label ?? "Search everywhere"}
          close={close}
          onSelect={() => beyond.onSearch?.("")}
        />
      ) : null}
    </>
  );
}

/** The app part's first items: Sharing, the host's items about the app, the face's own. */
function AppPart({ share, menu, appItems, close }: MenuPartProps) {
  return (
    <>
      {share ? <ShareItem share={share} close={close} /> : null}
      <Items
        items={(menu?.app ?? []).filter((one): one is BarMenuItem => !("builtIn" in one))}
        close={close}
        testId="app-menu-host-items"
      />
      <Items items={appItems} close={close} testId="app-menu-face-items" />
    </>
  );
}

/** One run of the app's part as the host ordered it (`appOrder`): its items, or one of the framework's own. */
function Segment(props: MenuPartProps) {
  const { segment, share, appItems, faces, history, searchIn, actions, scheme, close } = props;
  if (!segment) return null;
  if ("items" in segment) return <Items items={segment.items} close={close} testId="app-menu-host-items" />;
  switch (segment.builtIn) {
    case "share":
      return share ? <ShareItem share={share} close={close} /> : null;
    case "conversations":
      return <Items items={appItems} close={close} testId="app-menu-face-items" />;
    case "faces":
      return faces ? <Faces faces={faces} close={close} /> : null;
    case "history":
      return history ? <HistoryItem close={close} /> : null;
    case "search":
      return searchIn === "app" ? <SearchItems {...props} /> : null;
    case "buttons":
      return <HostButtons actions={actions} close={close} />;
    case "display":
      return <Display scheme={scheme} />;
    default:
      // The face's tools and the keeper's ways in are drawn by the card itself: they outlive the menu.
      return null;
  }
}

/** The scene and the pages, as two items: the one shown pressed. */
function Faces({ faces, close }: { readonly faces: BarFaces; readonly close: () => void }) {
  return (
    <div
      role="group"
      aria-label={`${faces.scene.label} or ${faces.pages.label}`}
      data-testid="app-faces"
      className="graview-one-menu-contents"
    >
      {(["scene", "pages"] as const).map((which) => {
        const one = faces[which];
        return (
          <button
            key={which}
            type="button"
            className="graview-one-menu-item"
            data-testid={`app-face-${which}`}
            aria-pressed={one.current}
            {...(one.reach && !one.current
              ? {
                  onPointerEnter: one.reach,
                  onPointerDown: one.reach,
                  onFocus: one.reach,
                }
              : {})}
            onClick={() => {
              close();
              if (!one.current) one.go();
            }}
          >
            {one.label}
          </button>
        );
      })}
    </div>
  );
}

/** The app part's other items: the scene and the pages, History, Search where it stands here, the host's buttons, Display. */
function AppAfter(props: MenuPartProps) {
  const { faces, history, scheme, searchIn, actions, close } = props;
  return (
    <>
      {faces ? (
        <div
          role="group"
          aria-label={`${faces.scene.label} or ${faces.pages.label}`}
          data-testid="app-faces"
          className="graview-one-menu-contents"
        >
          {(["scene", "pages"] as const).map((which) => {
            const one = faces[which];
            return (
              <button
                key={which}
                type="button"
                className="graview-one-menu-item"
                data-testid={`app-face-${which}`}
                aria-pressed={one.current}
                {...(one.reach && !one.current
                  ? {
                      onPointerEnter: one.reach,
                      onPointerDown: one.reach,
                      onFocus: one.reach,
                    }
                  : {})}
                onClick={() => {
                  close();
                  if (!one.current) one.go();
                }}
              >
                {one.label}
              </button>
            );
          })}
        </div>
      ) : null}
      {history ? <HistoryItem close={close} /> : null}
      {searchIn === "app" ? <SearchItems {...props} /> : null}
      <HostButtons actions={actions} close={close} />
      <Display scheme={scheme} />
    </>
  );
}

/** The workspace's card, a section of its own: its name (and its mark where given), then its items. */
function CardPart(props: MenuPartProps) {
  const { menu, close } = props;
  const card = menu?.host?.card;
  if (!card || card.items.length === 0) return null;
  return (
    <div className="graview-one-menu-card">
      <div className="graview-one-menu-head" aria-hidden="true">
        {card.icon ? <ItemMark icon={card.icon} /> : null}
        <span>{card.label}</span>
      </div>
      <div className="graview-one-menu-grid">
        <Items items={card.items} close={close} testId="app-menu-card-items" />
      </div>
    </div>
  );
}

/** The host's part: Search where it stands here, its items, its buttons, and last the face's rows for it (the support chat). */
function HostPart(props: MenuPartProps) {
  const { menu, searchIn, actions, hostItems, close } = props;
  const asked = menu?.search?.index;
  const searchIndex = asked === undefined ? undefined : Math.max(0, Math.min(Math.trunc(asked), menu?.host?.items?.length ?? 0));
  return (
    <>
      <div
        className="graview-one-menu-grid"
        data-testid="app-menu-host-part-items"
      >
        {/* Search where the host says among its items (`search.index`), else last, after its items and buttons — the support row stays the foot. */}
        <Items
          items={(menu?.host?.items ?? []).slice(0, searchIndex)}
          close={close}
          testId="app-menu-host-part"
        />
        {searchIn === "host" && searchIndex !== undefined ? <SearchItems {...props} /> : null}
        <Items
          items={(menu?.host?.items ?? []).slice(searchIndex ?? Infinity)}
          close={close}
          testId="app-menu-host-part"
        />
        <HostButtons actions={actions} close={close} />
        {searchIn === "host" && searchIndex === undefined ? <SearchItems {...props} /> : null}
        <Items items={hostItems ?? []} close={close} testId="app-menu-host-foot" />
      </div>
    </>
  );
}

/** The host's buttons (FR-227), as items: each named by its label, its mark beside it. */
function HostButtons({
  actions,
  close,
}: {
  readonly actions: readonly BarAction[];
  readonly close: () => void;
}) {
  return (
    <>
      {actions.map((action) => (
        <Item
          key={action.label}
          testId="host-bar-action"
          label={action.label}
          {...(action.icon ? { icon: action.icon } : {})}
          close={close}
          onSelect={action.onSelect}
        />
      ))}
    </>
  );
}

/**
 * HISTORY, WHERE PEOPLE LOOK FOR IT (Roadmap f-host-opens-history): one
 * item of the app's part, wherever the face keeps a playback, opens the
 * timeline at now — its ticks, its player, "Restore to here" — and the
 * keyboard goes on to its scrubber as it is drawn.
 */
function HistoryItem({ close }: { readonly close: () => void }) {
  const playback = usePlayback();
  if (!playback) return null;
  return (
    <button
      type="button"
      className="graview-one-menu-item"
      data-testid="app-menu-history"
      onPointerEnter={prefetchTimeline}
      onFocus={prefetchTimeline}
      onClick={() => {
        close();
        playback.show(playback.live.log.length, { focus: true });
      }}
    >
      History
    </button>
  );
}

/** Items, each a cell of the grid they stand in. Nothing where there are none. */
function Items({
  items,
  close,
  testId,
}: {
  readonly items: readonly BarMenuItem[];
  readonly close: () => void;
  readonly testId: string;
}) {
  if (items.length === 0) return null;
  return (
    <div
      role="group"
      data-testid={testId}
      className="graview-one-menu-contents"
    >
      {items.map((item) => (
        <Item
          key={item.label}
          label={item.label}
          {...(item.icon ? { icon: item.icon } : {})}
          {...(item.href !== undefined ? { href: item.href } : {})}
          {...(item.target ? { target: item.target } : {})}
          {...(item.onSelect ? { onSelect: item.onSelect } : {})}
          {...(item.items && item.items.length > 0 ? { items: item.items } : {})}
          close={close}
        />
      ))}
    </div>
  );
}

/** One item: a link where it has an address, else a press; its mark beside its label where it gives one. Pressed, the menu is put away. */
function Item({
  label,
  icon,
  href,
  target,
  onSelect,
  items,
  close,
  testId = "app-menu-item",
}: {
  readonly label: string;
  readonly icon?: string;
  readonly href?: string;
  readonly target?: string;
  readonly onSelect?: () => void;
  readonly items?: readonly BarMenuItem[];
  readonly close: () => void;
  readonly testId?: string;
}) {
  if (items && items.length > 0) return <ItemWithItems label={label} icon={icon} items={items} close={close} testId={testId} />;
  const Entry = (href !== undefined ? "a" : "button") as "a";
  return (
    <Entry
      className="graview-one-menu-item"
      data-testid={testId}
      {...(href !== undefined
        ? { href, ...(target ? { target, rel: "noopener" } : {}) }
        : { type: "button" as const })}
      onClick={() => {
        close();
        onSelect?.();
      }}
    >
      {icon ? <ItemMark icon={icon} /> : null}
      <span>{label}</span>
    </Entry>
  );
}

/**
 * AN ITEM WITH ITEMS UNDER IT (Graview HQ feature:f-one-menu-as-drawn):
 * App settings, Rename and Move under it. The item opens and closes them —
 * a disclosure the keyboard presses, `aria-expanded` saying which — and
 * once open they are the next stops of the keyboard, a group named for it,
 * drawn across the card under the item; each closes the menu as any item does.
 */
function ItemWithItems({
  label,
  icon,
  items,
  close,
  testId,
}: {
  readonly label: string;
  readonly icon?: string | undefined;
  readonly items: readonly BarMenuItem[];
  readonly close: () => void;
  readonly testId: string;
}) {
  const [open, setOpen] = useState(false);
  const id = `graview-menu-items-${useId().replace(/:/g, "")}`;
  return (
    <>
      <button
        type="button"
        className="graview-one-menu-item"
        data-testid={testId}
        data-has-items=""
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
      >
        {icon ? <ItemMark icon={icon} /> : null}
        <span>{label}</span>
        <span aria-hidden="true" className="graview-one-menu-chevron">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" focusable="false"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
        </span>
      </button>
      <div
        id={id}
        role="group"
        aria-label={label}
        className="graview-one-menu-sub"
        data-testid="app-menu-sub-items"
        hidden={!open}
      >
        {items.map((item) => (
          <Item
            key={item.label}
            label={item.label}
            {...(item.icon ? { icon: item.icon } : {})}
            {...(item.href !== undefined ? { href: item.href } : {})}
            {...(item.target ? { target: item.target } : {})}
            {...(item.onSelect ? { onSelect: item.onSelect } : {})}
            {...(item.items && item.items.length > 0 ? { items: item.items } : {})}
            close={close}
          />
        ))}
      </div>
    </>
  );
}

function ItemMark({ icon }: { readonly icon: string }) {
  const markup = useMarkup(isInlineSvg(icon) ? icon : undefined);
  return markup ? (
    <span
      className="graview-bar-host-mark"
      aria-hidden="true"
      dangerouslySetInnerHTML={markup}
    />
  ) : (
    <span className="graview-bar-host-mark" aria-hidden="true">
      {icon}
    </span>
  );
}

/**
 * SHARING, OPENED IN PLACE (Roadmap f-app-bar-calm, now an item of the
 * menu): the host's word — "Sharing" unless it says other — that opens, under
 * the grid, the sentence of who can open the app and the links to where that
 * changes. Escape inside it folds it and the keyboard goes back to the item.
 */
function ShareItem({
  share,
  close,
}: {
  readonly share: BarShare;
  readonly close: () => void;
}) {
  const [open, setOpen] = useState(false);
  const item = useRef<HTMLButtonElement>(null);
  const id = `graview-one-menu-share-${useId().replace(/:/g, "")}`;
  const back = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    item.current?.focus({ preventScroll: true });
  };
  const link = (one: BarShareLink, testId: string) =>
    one.href !== undefined ? (
      <a
        href={one.href}
        data-testid={testId}
        {...(one.target ? { target: one.target, rel: "noopener" } : {})}
        onClick={() => {
          one.onSelect?.();
          close();
        }}
      >
        {one.label}
      </a>
    ) : (
      <button
        type="button"
        data-testid={testId}
        onClick={() => {
          one.onSelect?.();
          close();
        }}
      >
        {one.label}
      </button>
    );
  return (
    <div className="graview-one-menu-contents" onKeyDown={back}>
      <button
        ref={item}
        type="button"
        className="graview-one-menu-item"
        data-testid="app-share-open"
        aria-expanded={open}
        aria-controls={id}
        aria-describedby={`${id}-said`}
        onClick={() => setOpen((was) => !was)}
      >
        {share.label ?? "Sharing"}
      </button>
      <div
        id={id}
        role="group"
        aria-label={share.label ?? "Sharing"}
        className="graview-one-menu-share graview-one-menu-wide"
        data-testid="app-share"
        hidden={!open}
      >
        <p id={`${id}-said`} data-testid="app-share-said">
          {share.description}
        </p>
        {share.link || share.secondLink ? (
          <div className="graview-one-menu-share-links">
            {share.link ? link(share.link, "app-share-link") : null}
            {share.secondLink
              ? link(share.secondLink, "app-share-second-link")
              : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * WHO YOU ARE (FR-131, Graview HQ f-profile-pane-says-signed-out): the
 * seat's own name and roles, the way to your own record, how the others
 * here see you — or, for a visitor the host offers a way in, that they are
 * not signed in and the way in — and the seats, where there is a choice.
 */
function Person({ me, who, profileHref, close }: MenuPartProps) {
  const { principal, seats, sharing, signIn } = useGraview<AnySchema>();
  const roles = principal.roles ?? [];
  return (
    <>
      {signIn ? (
        <div className="graview-one-menu-who">
          <strong
            data-testid="profile-signed-out"
            style={{ fontSize: "0.9375rem", fontWeight: 550 }}
          >
            Not signed in
          </strong>
          <button
            type="button"
            data-testid="profile-sign-in"
            onClick={() => {
              close();
              signIn.run();
            }}
            style={SIGN_IN_ROW}
          >
            {signIn.label}
          </button>
          {sharing ? (
            <span
              data-testid="profile-seen-as"
              style={{
                fontSize: "0.8125rem",
                color: "var(--graview-ink-muted)",
              }}
            >
              {/* Never the seat's id ("anonymous") or "A visitor" said as a name. */}
              Others here see you as a visitor
            </span>
          ) : null}
        </div>
      ) : (
        <div className="graview-one-menu-who" data-testid="profile-who">
          <span className="graview-one-menu-eyebrow">Signed in as</span>
          <strong style={{ fontSize: "0.9375rem", fontWeight: 550 }}>
            {who}
          </strong>
          <span
            style={{ fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}
          >
            {/* An app with no policy has no roles to name: "no roles" would read as a deprivation, not as no permission system. */}
            {roles.length > 0
              ? roles.map((role) => humanizeField(role)).join(", ")
              : me === undefined
                ? "This app has no sign-in; everything here is yours."
                : "No role in particular"}
          </span>
          {me !== undefined && profileHref !== undefined ? (
            <a
              href={profileHref(me.id)}
              data-testid="profile-record"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 24,
                justifySelf: "start",
                fontSize: "0.875rem",
                color: "var(--graview-accent)",
              }}
            >
              Your record ↗
            </a>
          ) : null}
          {sharing ? (
            /* How the others here see you — the name on the figure that stands where you are. */
            <span
              data-testid="profile-seen-as"
              style={{
                fontSize: "0.8125rem",
                color: "var(--graview-ink-muted)",
              }}
            >
              Seen by others as {sharing.name}
            </span>
          ) : null}
        </div>
      )}
      {seats.length > 1 ? (
        <div className="graview-one-menu-who" style={{ gap: 6 }}>
          <span className="graview-one-menu-eyebrow">Sit as somebody else</span>
          <Seats<AnySchema> />
        </div>
      ) : null}
    </>
  );
}

/**
 * DISPLAY, ONE ROW THAT OPENS IN PLACE (Graview HQ feature:f-one-menu-top-right):
 * the scheme, the reader's own settings the app declares — text size and
 * motion, say — and the hover chips' switch where the host offers them,
 * behind one row, so the menu reads at a glance. Enter opens it where it
 * stands and Tab goes on into it; Escape inside it folds it and the
 * keyboard goes back to the row, the menu still open. What it holds is
 * drawn hidden while it is folded, so nothing is fetched again on opening.
 */
function Display({ scheme }: { readonly scheme: BarScheme | undefined }) {
  const graview = useGraviewIfAny();
  const settings = graview?.settings ?? [];
  const chips = graview ? hoverChipsOn(graview.ai) : false;
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLButtonElement>(null);
  const id = `graview-one-menu-display-${useId().replace(/:/g, "")}`;
  if (!scheme && settings.length === 0 && !chips) return null;
  const offers = scheme?.offers ?? (["system", "light", "dark"] as const);
  const back = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || !open) return;
    // Back to the row, the menu still open: the menu's own Escape is not reached.
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    row.current?.focus({ preventScroll: true });
  };
  return (
    <div
      onKeyDown={back}
      data-testid="app-menu-display-group"
      className="graview-one-menu-contents"
    >
      <button
        ref={row}
        type="button"
        className="graview-one-menu-item"
        data-testid="app-menu-display"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((was) => !was)}
      >
        Display
      </button>
      <div
        id={id}
        role="group"
        aria-label="Display"
        className="graview-one-menu-settings graview-one-menu-wide"
        data-testid="app-menu-display-pane"
        hidden={!open}
      >
        {scheme ? (
          <fieldset
            data-testid="app-menu-scheme"
            style={{
              border: 0,
              margin: 0,
              padding: 0,
              display: "grid",
              gap: 5,
            }}
          >
            <legend className="graview-one-menu-eyebrow" style={{ padding: 0 }}>
              Appearance
            </legend>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {offers.map((value) => (
                <button
                  key={value}
                  type="button"
                  data-testid={`app-menu-scheme-${value}`}
                  aria-pressed={scheme.value === value}
                  onClick={() => scheme.onChoose(value)}
                  style={choiceStyle(scheme.value === value)}
                >
                  {SCHEME_WORDS[value]}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        {graview ? <Settings /> : null}
      </div>
    </div>
  );
}

/** The reader's own settings the app declares, and the hover chips' switch where the host offers them. */
function Settings() {
  const { settings, settingValues, chooseSetting, ai } =
    useGraview<AnySchema>();
  const chips = hoverChipsOn(ai);
  return (
    <>
      {settings.map((setting) => (
        <fieldset
          key={setting.name}
          data-testid={`setting-${setting.name}`}
          style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 5 }}
        >
          <legend className="graview-one-menu-eyebrow" style={{ padding: 0 }}>
            {setting.title}
          </legend>
          {setting.description ? (
            <span
              style={{
                fontSize: "0.8125rem",
                color: "var(--graview-ink-muted)",
              }}
            >
              {setting.description}
            </span>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {setting.options.map((option) => {
              const chosen =
                (settingValues[setting.name] ?? setting.initial) ===
                option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={chosen}
                  data-testid={`setting-${setting.name}-${option.value}`}
                  onClick={() => chooseSetting(setting.name, option.value)}
                  style={choiceStyle(chosen)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      {chips ? (
        <Suspense fallback={null}>
          <ChipsSwitch legend={eyebrow} style={{}} choice={choiceStyle} />
        </Suspense>
      ) : null}
    </>
  );
}

/**
 * A GRAVIEW SIGNATURE, WHEN THE HOST ASKS FOR ONE: last, small and in the
 * faint ink, because the app leads with its own name and mark. The link is
 * named "Graview" — the mark beside the word is decorative — and goes to
 * graview.dev.
 */
function Signature() {
  return (
    <p
      data-testid="graview-signature"
      style={{
        margin: "4px 8px",
        paddingTop: 8,
        borderTop: "1px solid var(--graview-edge)",
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: "0.75rem",
        fontWeight: 400,
        letterSpacing: "normal",
        textTransform: "none",
        color: "var(--graview-ink-faint)",
      }}
    >
      Built with
      <a
        href="https://graview.dev"
        target="_blank"
        rel="noopener"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          minHeight: 24,
          color: "var(--graview-ink-muted)",
          fontWeight: 600,
          textDecoration: "none",
        }}
      >
        <span
          data-testid="graview-mark"
          style={{ display: "inline-flex", lineHeight: 0 }}
          dangerouslySetInnerHTML={{ __html: MICRO_MARK }}
        />
        Graview
      </a>
    </p>
  );
}

/*
 * The kit's micro cut at 14 px, decorative beside the word — exactly what
 * `graviewSymbol({ size: 14 })` draws (a test holds them equal). Written
 * out rather than imported: the symbol's outlines sit beside the identity
 * a page loads up front.
 */
const MICRO_MARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="14" height="14" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M13 11 L3 8 L14 3 H29 L21 9"/><path d="M10 18 L3 23 L16.5 28 L29 21 L22 19"/><path d="M16.5 18.5 V23.5" stroke-linecap="round"/></g><circle cx="16.5" cy="13.5" r="2" fill="var(--graview-mark-point, currentColor)"/></svg>';

const eyebrow: CSSProperties = {
  fontSize: "0.6875rem",
  fontWeight: 600,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "var(--graview-ink-muted)",
};
