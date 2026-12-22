import { isInlineSvg, type AnyGraphNode } from "@graview/core";
import { useId, useState } from "react";
import type {
  BarAction,
  BarAppSegment,
  BarFaces,
  BarMenu,
  BarMenuBanner,
  BarMenuItem,
  BarMenuSearchAt,
  BarNotifications,
  BarScheme,
  BarShare,
} from "./app-bar.js";
import { useMarkup } from "./markup.js";
import { badgeCount, unreadOf } from "./badge-count.js";

/*
 * THE ONE MENU'S ITEMS THAT NEED NO APP (Graview HQ
 * feature:f-host-pages-wear-the-bar): the host's part, the workspace's card,
 * search, a host's notifications, and how any item is drawn. `menu-pane.tsx`
 * draws them beside what only an app has — its seats, its history, its
 * settings; a page with no app draws these alone (`host-menu-pane.tsx`) and
 * fetches nothing of a store. Nothing here may import what reaches one.
 */

/* The menu's own rules, fetched with its items. */
export const MENU_ITEMS_CSS = `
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
.graview-one-menu-count{box-sizing:border-box;min-width:16px;height:16px;margin-left:2px;padding:0 4px;border-radius:8px;background:var(--graview-accent);color:var(--graview-accent-ink);font-size:.625rem;font-weight:700;line-height:16px;text-align:center;font-variant-numeric:tabular-nums}
.graview-one-menu-share{display:grid;gap:8px;margin:2px 8px 8px;font-size:.875rem;line-height:1.45}
.graview-one-menu-share[hidden]{display:none}
.graview-one-menu-share p{margin:0;color:var(--graview-ink-muted)}
.graview-one-menu-share-links{display:flex;flex-wrap:wrap;gap:4px 16px}
.graview-one-menu-banner{display:grid;gap:4px;margin:0 0 16px;padding:0 0 14px;border-bottom:1px solid var(--graview-edge)}
.graview-one-menu-banner-title{display:flex;align-items:center;gap:6px;margin:0;font-size:.875rem;font-weight:600;line-height:1.3;color:var(--graview-ink)}
button.graview-one-menu-banner-title{width:100%;height:auto!important;min-height:28px;margin:-4px 0;padding:0!important;border:0!important;border-radius:6px;background:none!important;box-shadow:none!important;font:inherit;font-size:.875rem;font-weight:600;letter-spacing:normal;text-transform:none;text-align:left;color:var(--graview-ink)!important;cursor:pointer}
button.graview-one-menu-banner-title:focus-visible{outline:2px solid var(--graview-accent);outline-offset:2px}
.graview-one-menu-banner-title .graview-one-menu-chevron{margin-left:auto}
.graview-one-menu-banner-title[aria-expanded=false] .graview-one-menu-chevron{transform:rotate(-90deg)}
.graview-one-menu-banner[data-folded]{gap:0;padding-bottom:10px}
.graview-one-menu-banner-said{display:grid;gap:4px}
.graview-one-menu-banner-said[hidden]{display:none}
.graview-one-menu-banner-said p{margin:0;font-size:.8125rem;line-height:1.45;color:var(--graview-ink-muted)}
.graview-one-menu-banner-said a{justify-self:start;font-size:.8125rem;font-weight:600;line-height:1.45;color:var(--graview-accent);text-decoration:none}
.graview-one-menu-banner-said a:hover{text-decoration:underline;text-underline-offset:2px}
.graview-one-menu-share-links :is(a,button){display:inline-flex;align-items:center;min-height:28px;padding:0;border:0;background:none;box-shadow:none;font:inherit;font-weight:600;color:var(--graview-accent);text-decoration:none;cursor:pointer}`;

export interface MenuPartProps {
  readonly which: "banner" | "search" | "app" | "app-after" | "segment" | "card" | "host" | "person" | "foot";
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
  /** The host's notifications, where this part draws their row: on a page with no app alone. */
  readonly notifications?: BarNotifications | undefined;
  readonly me: AnyGraphNode | undefined;
  readonly who: string;
  readonly profileHref?: ((userId: string) => string) | undefined;
  readonly close: () => void;
}

/** The name a banner is remembered folded under, in this browser, where its host names none. */
export const BANNER_KEPT = "graview:menu-banner";

/** Where a banner's folding is kept: under the host's name for it, else the one name. */
export const bannerKey = (banner: Pick<BarMenuBanner, "rememberAs">): string => (banner.rememberAs ? `${BANNER_KEPT}:${banner.rememberAs}` : BANNER_KEPT);

/** Whether this person folded the banner, as this browser kept it: never where nothing can be kept. */
function keptFolded(key: string): boolean {
  try {
    return globalThis.localStorage?.getItem(key) === "folded";
  } catch {
    return false;
  }
}

function keepFolded(key: string, folded: boolean): void {
  try {
    if (folded) globalThis.localStorage?.setItem(key, "folded");
    else globalThis.localStorage?.removeItem(key);
  } catch {
    // A browser that keeps nothing folds it for this page alone.
  }
}

/**
 * A FEW WORDS AT THE MENU'S TOP (Graview HQ feature:f-menu-how-to-use-banner):
 * the host's "How to use", set as type over the card, never a box — its
 * title, one line and a link, a rule under it as between the parts. The
 * title is a disclosure (`aria-expanded`) where it may be folded: it opens
 * expanded, and once folded it stays folded for this person on every page
 * and visit, kept in this browser under the host's name for it. Its link
 * opens in place unless the host says where.
 */
export function BannerPart({ menu, close }: Pick<MenuPartProps, "menu" | "close">) {
  const banner = menu?.banner;
  const id = `graview-one-menu-banner-${useId().replace(/:/g, "")}`;
  const key = banner ? bannerKey(banner) : BANNER_KEPT;
  const folds = banner?.collapsible !== false;
  const [folded, setFolded] = useState(() => folds && keptFolded(key));
  if (!banner) return null;
  const shut = folds && folded;
  return (
    <div className="graview-one-menu-banner" data-testid="app-menu-banner" {...(shut ? { "data-folded": "" } : {})}>
      {folds ? (
        <button
          type="button"
          className="graview-one-menu-banner-title"
          data-testid="app-menu-banner-toggle"
          // The keyboard lands on the menu's first row, as without a banner; Shift+Tab reaches it.
          data-graview-not-first=""
          aria-expanded={!shut}
          aria-controls={id}
          onClick={() => {
            const next = !shut;
            setFolded(next);
            keepFolded(key, next);
          }}
        >
          <span>{banner.title}</span>
          <span aria-hidden="true" className="graview-one-menu-chevron">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" focusable="false"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
          </span>
        </button>
      ) : (
        <p className="graview-one-menu-banner-title" data-testid="app-menu-banner-title">{banner.title}</p>
      )}
      <div id={id} className="graview-one-menu-banner-said" data-testid="app-menu-banner-said" hidden={shut}>
        <p>{banner.body}</p>
        {banner.link ? (
          <a
            href={banner.link.href}
            data-testid="app-menu-banner-link"
            data-graview-not-first=""
            {...(banner.link.target ? { target: banner.link.target, rel: "noopener" } : {})}
            onClick={close}
          >
            {banner.link.label}
          </a>
        ) : null}
      </div>
    </div>
  );
}

/**
 * SEARCH AT THE CARD'S TOP, where the host asks for it there (`"first"`): a
 * box whose first keystroke closes the menu and goes on in this app's Find
 * on the bar, the words and the keyboard with it — and, where the host
 * reaches further, its search, handed the words typed (the box then keeps
 * them until Enter takes them to Find, or the host's item is pressed).
 */
export function SearchBox({ appName, menu, findWith, close }: MenuPartProps) {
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
export function SearchItems({ menu, openFind, close }: MenuPartProps) {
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

/** The workspace's card, a section of its own: its name (and its mark where given), then its items. */
export function CardPart(props: MenuPartProps) {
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
export function HostPart(props: MenuPartProps) {
  const { menu, searchIn, actions, hostItems, close } = props;
  const asked = menu?.search?.index;
  const searchIndex = asked === undefined ? undefined : Math.max(0, Math.min(Math.trunc(asked), menu?.host?.items?.length ?? 0));
  return (
    <>
      <div
        className="graview-one-menu-grid"
        data-testid="app-menu-host-part-items"
      >
        <NotificationsItem {...props} />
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

/**
 * A HOST'S NOTIFICATIONS, ON A PAGE WITH NO APP (Graview HQ
 * feature:f-host-pages-wear-the-bar): the row the app's own inbox has in an
 * app, the same word and the same badge, going to the host's own page of
 * them. Nothing where the card hands it none (`one-menu.tsx`, `noteIn`).
 */
export function NotificationsItem({ notifications, close }: Pick<MenuPartProps, "notifications" | "close">) {
  if (!notifications) return null;
  const { href, target, onSelect } = notifications;
  const unread = unreadOf(notifications);
  const Entry = (href !== undefined ? "a" : "button") as "a";
  return (
    <Entry
      className="graview-one-menu-item"
      data-testid="app-menu-notifications"
      aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      {...(href !== undefined ? { href, ...(target ? { target, rel: "noopener" } : {}) } : { type: "button" as const })}
      onClick={() => {
        close();
        onSelect?.();
      }}
    >
      <span>Notifications</span>
      {unread > 0 ? (
        <span className="graview-one-menu-count" data-testid="app-menu-notifications-count" aria-hidden="true">
          {badgeCount(unread)}
        </span>
      ) : null}
    </Entry>
  );
}

/** The host's buttons (FR-227), as items: each named by its label, its mark beside it. */
export function HostButtons({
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

/** Items, each a cell of the grid they stand in. Nothing where there are none. */
export function Items({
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
