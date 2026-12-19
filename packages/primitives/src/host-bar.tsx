/**
 * `@graview/primitives/host-bar` — THE APP'S BAR ON A HOST'S OWN PAGE
 * (Graview HQ feature:f-host-pages-wear-the-bar).
 *
 * A service that serves Graview apps has pages of its own outside any of
 * them: a workspace's list, an account, the Graverse. A person goes between
 * the two all day, and the pages wore a bar each. This is the bar an app
 * draws — `app-bar.tsx`, the same component, its one menu and all — with no
 * app under it: the host's mark and the place's name, its tabs where an
 * app's places stand, its search beside the person's indicator, and the
 * indicator as the one menu, filled by the same `BarMenu` a host hands an
 * app.
 *
 * It reaches no store: `whole-bar.tsx` lends the bar an app's panes, this
 * one lends it the menu's items alone (`bar-parts.ts`). Nothing in its files
 * may import a barrel of this package, or what only an app draws.
 */
import { logoScheme, SCHEMES, type Brand, type BrandLogo, type Scheme, type ThemeTokens } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { lazyModule } from "@graview/react/provider";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AppBar, type BarMenu, type BarPlace } from "./app-bar.js";
import { BarPartsContext, type BarParts } from "./bar-parts.js";
import { findBoxStyle, useFindKey } from "./find-box.js";
import type { MenuPartProps } from "./menu-items.js";
import { themeVariables } from "./theme.js";

export { BAR_HEIGHT } from "./app-bar.js";
export type { BarMark, BarMenu, BarMenuBuiltIn, BarMenuCard, BarMenuHost, BarMenuItem, BarMenuSearch, BarNotifications } from "./app-bar.js";

/** One of a host page's tabs, standing where an app's places do: on the row while they fit, then under "More", and on a phone as one control. */
export interface HostBarTab {
  readonly label: string;
  readonly href: string;
  /** Whether this is the one the reader is on. */
  readonly current?: boolean;
}

/** The host page's search, in the bar beside the person's indicator: asked with Enter. */
export interface HostBarSearch {
  readonly onSearch: (words: string) => void;
  /** What the box is called and says while it is empty: "Search" unless told. */
  readonly label?: string;
  /** The words it opens with: what this page was searched for. */
  readonly words?: string;
}

export interface HostBarProps {
  /** The place's name: the page's heading on the bar, and the way home. */
  readonly name: string;
  /** The host's mark beside the name: inline SVG or an image's address, one for each scheme where it needs two. */
  readonly mark?: string | BrandLogo;
  /** Where the name goes; this page's own address unless told. */
  readonly home?: string;
  readonly tabs?: readonly HostBarTab[];
  /** None, and the bar draws no search. */
  readonly search?: HostBarSearch;
  /** The one menu, as a host fills it in an app: its card, its items, its logo — and who is here (`person`, `avatar`) and their `notifications`. */
  readonly menu?: BarMenu;
  /** The level the name is said at: 1 unless told; `false` where the page has a heading of its own. */
  readonly heading?: 1 | 2 | 3 | 4 | 5 | 6 | false;
  /** The scheme it is drawn in: the reader's system's unless told; `"page"` draws it with the `--graview-*` tokens the page has set (a mark given for each scheme then follows the reader's system). */
  readonly scheme?: Scheme | "system" | "page";
  /** The host's own tokens for each scheme (a brand's `schemes`); Graview's unless told. */
  readonly schemes?: Readonly<Record<Scheme, ThemeTokens>>;
}

/* The menu's items, fetched when the menu is first reached for: none of what only an app's menu holds. */
const items = lazyModule(retryingImport(() => import("./host-menu-pane.js")));
const ITEMS: BarParts = {
  prefetch: items.prefetch,
  SaidPart: items.part((pane, props: MenuPartProps) => <pane.MenuPart {...props} />, { what: "The menu" }),
  QuietPart: items.part((pane, props: MenuPartProps) => <pane.MenuPart {...props} />, { quiet: true }),
};

export function HostBar({ name, mark, home = "", tabs = NO_TABS, search, menu, heading = 1, scheme = "system", schemes = SCHEMES }: HostBarProps) {
  const scope = `graview-host-bar-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const brand = useMemo(() => ({ name, schemes, ...(mark !== undefined ? { logo: mark } : {}) }) as Brand, [name, mark, schemes]);
  const css = useMemo(() => sheetOf(`.${scope}`, scheme, brand), [scope, scheme, brand]);
  const places = useMemo(() => tabs.map((tab, at): BarPlace => ({ key: `tab-${at}`, label: tab.label, path: tab.href, group: "tabs" })), [tabs]);
  const current = tabs.findIndex((tab) => tab.current);
  return (
    <div className={scope} data-graview-host-bar="">
      {css ? <style>{css}</style> : null}
      <BarPartsContext.Provider value={ITEMS}>
        <AppBar
          brand={brand}
          name={name}
          heading={heading}
          home={{ href: home, current: false }}
          places={places}
          current={current < 0 ? null : `tab-${current}`}
          placesLabel={`${name} pages`}
          reach={FOLLOWED}
          tools={null}
          history={false}
          find={search !== undefined}
          findBox={search ? <HostSearch {...search} /> : undefined}
          menu={menu}
        />
      </BarPartsContext.Provider>
    </div>
  );
}

const NO_TABS: readonly HostBarTab[] = [];
/* A tab is an ordinary link: the browser follows it. */
const FOLLOWED = { href: (path: string) => path };

/** The bar's tokens on its own element, so nothing of the host's page is dressed and the menu, in the top layer, still has them. */
function sheetOf(at: string, scheme: Scheme | "system" | "page", brand: Brand): string {
  const one = (which: Scheme) => {
    // Of a mark given for each scheme, the one this scheme draws.
    const other = logoScheme(brand, which) === "dark" ? "light" : "dark";
    const tokens = scheme === "page" ? "" : `${at}{color-scheme:${which};${themeVariables(brand.schemes[which]).replace(/\s*\n\s*/g, "")}}`;
    return `${tokens}${at} [data-graview-scheme-only="${other}"]{display:none}`;
  };
  return scheme === "system" || scheme === "page" ? `@media (prefers-color-scheme:light){${one("light")}}@media (prefers-color-scheme:dark){${one("dark")}}` : one(scheme);
}

/** The host's search box: an app's Find box, asked with Enter; Escape empties it, and an empty one lets go of the keys, as Find does. */
function HostSearch({ onSearch, label = "Search", words = "" }: HostBarSearch) {
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(words);
  // A page searched again says its new words in the same box, the keyboard where it was.
  useEffect(() => setTyped(words), [words]);
  useFindKey(input, () => undefined);
  const emptied = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (typed) setTyped("");
    else input.current?.blur();
  };
  return (
    <form
      role="search"
      style={{ display: "flex", flex: "1 1 auto", minWidth: 0, margin: 0 }}
      onSubmit={(event) => {
        event.preventDefault();
        if (typed.trim()) onSearch(typed.trim());
      }}
    >
      <input ref={input} type="search" data-testid="host-search" aria-label={label} placeholder={label} aria-keyshortcuts="/ Meta+K Control+K" autoComplete="off" enterKeyHint="search" value={typed} onChange={(event) => setTyped(event.target.value)} onKeyDown={emptied} style={findBoxStyle(typed !== "")} />
    </form>
  );
}
