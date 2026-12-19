/**
 * `@graview/embed/host-bar` — THE APP'S BAR ON A PAGE OF THE HOST'S OWN
 * (Graview HQ feature:f-host-pages-wear-the-bar): a workspace's list, an
 * account, the Graverse. The bar an app draws, its one menu and all
 * (`HostBar`, `@graview/primitives/host-bar`), mounted into an element with
 * no app and no store, and none of their bytes:
 *
 *   import { mountHostBar } from "@graview/embed/host-bar";
 *
 *   const bar = mountHostBar(document.querySelector("#bar"), {
 *     name: "Workspaces", mark: LOGO, home: "/apps",
 *     tabs: [{ label: "Apps", href: "/apps", current: true }, { label: "Members", href: "/members" }],
 *     search: { label: "Search your apps", onSearch: (words) => location.assign(`/apps?q=${encodeURIComponent(words)}`) },
 *     menu: { person: "Ada Lovelace", mark: { icon: LOGO, label: "Acme" }, notifications: { href: "/notifications", unread: 3 }, host: { items: [{ label: "Account settings", href: "/settings" }] } },
 *   });
 *   bar.set({ menu: { ...menu, notifications: { href: "/notifications", unread: 0 } } });
 *
 * Give the element `min-height: 48px` (`BAR_HEIGHT`) in the page's own
 * sheet, and nothing under it moves as the bar is drawn.
 */
import { HostBar, type HostBarProps } from "@graview/primitives/host-bar";
import { createRoot } from "react-dom/client";

export { BAR_HEIGHT, HostBar } from "@graview/primitives/host-bar";
export type { BarMark, BarMenu, BarMenuBuiltIn, BarMenuCard, BarMenuHost, BarMenuItem, BarMenuSearch, BarNotifications, HostBarProps, HostBarSearch, HostBarTab } from "@graview/primitives/host-bar";

/** A mounted bar: changed in place, and taken away. */
export interface HostBarHandle {
  /** Changes what the bar holds: an option named replaces the one before it, an option left out stays. A menu open over the page stays open. */
  set(options: Partial<HostBarProps>): void;
  destroy(): void;
}

/** Draws the bar into an element. Nothing outside it is touched. */
export function mountHostBar(element: HTMLElement, options: HostBarProps): HostBarHandle {
  const root = createRoot(element);
  let held = options;
  let gone = false;
  const draw = () => root.render(<HostBar {...held} />);
  draw();
  return {
    set(next) {
      held = { ...held, ...next };
      // What a host asked for before it left the page may answer after.
      if (!gone) draw();
    },
    destroy() {
      gone = true;
      root.unmount();
    },
  };
}
