import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createPortal } from "react-dom";

/*
 * A TOOL THAT LIVES IN THE ONE MENU OPENS FROM THE MARK (Graview HQ
 * feature:f-one-menu-as-drawn). The bar holds the app, its pages and the
 * mark; Notifications, who else is here and the rest are items of the menu
 * the mark opens. Pressed there, the menu closes as their own pane opens
 * (one popover at a time), so the pane hangs from the mark where the menu
 * stood, and the keyboard goes back to the mark when it closes — never to
 * an item of a menu that is no longer open.
 */

/** The one menu's control, for a pane opened from an item inside it: drawn in the bar's tree. */
export const MenuOpenerContext = createContext<HTMLElement | null>(null);

/** Where a pane opened from inside the one menu hangs, and where the keyboard goes back to: the mark. None outside the menu. */
export function useFromTheMark(opener: HTMLElement | null | undefined): {
  readonly at?: () => { readonly x: number; readonly y: number } | null;
  readonly returnTo?: () => HTMLElement | null;
} {
  return useMemo(
    () =>
      opener
        ? {
            at: () => {
              if (!opener.isConnected) return null;
              const rect = opener.getBoundingClientRect();
              return { x: rect.right, y: rect.bottom };
            },
            returnTo: () => opener,
          }
        : {},
    [opener],
  );
}

/** The mark, where this is drawn inside the one menu. */
export const useMenuOpener = (): HTMLElement | null =>
  useContext(MenuOpenerContext);

/**
 * A pane opened from an item of the one menu, drawn beside the mark rather
 * than inside the menu: the menu closes as the pane opens, and a pane left
 * inside a closed menu would be drawn nowhere. Outside the menu, where it is.
 */
export function besideTheMark(
  pane: ReactNode,
  opener: HTMLElement | null | undefined,
): ReactNode {
  const at = opener?.parentElement;
  return at ? createPortal(pane, at) : pane;
}
