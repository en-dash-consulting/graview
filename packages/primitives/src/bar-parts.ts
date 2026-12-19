import type { LazyModule } from "@graview/react/provider";
import { createContext, useContext, type ComponentType } from "react";
import type { BarGo } from "./app-bar.js";
import type { MenuPartProps } from "./menu-items.js";

/*
 * WHAT THE BAR FETCHES, LENT BY WHAT DRAWS IT (Graview HQ
 * feature:f-host-pages-wear-the-bar). The app bar and the one menu draw at
 * once and fetch what is behind them: in an app the bar's panes, which reach
 * the inbox, the problems and the store under them. A host's own page draws
 * the same bar with no app, and a bundler puts every file the panes share
 * with the bar in the page's first chunk: naming them here cost a page with
 * no store the store, about 300 KB it never ran. So the bar names no door.
 * `whole-bar.tsx`, which every app draws, lends it the panes; `host-bar.tsx`
 * lends it the menu's own items alone (`host-menu-pane.tsx`).
 */
export interface BarParts {
  /** Fetches what is behind the menu, before a press asks for it. */
  readonly prefetch: () => void;
  /** A part of the one menu: the first drawn says, once, when it did not arrive (FR-139); the rest are quiet. */
  readonly SaidPart: ComponentType<MenuPartProps>;
  readonly QuietPart: ComponentType<MenuPartProps>;
  /** What only an app's bar draws, and only under a provider: who else is here, the places' foot, a change said aloud, the place menu. */
  readonly app?: {
    readonly panes: LazyModule<typeof import("./bar-panes.js")>;
    readonly Here: ComponentType<{ readonly scene: boolean; readonly compact: boolean }>;
    readonly TidyFoot: ComponentType<{ readonly id: string; readonly scene: boolean; readonly reach: BarGo; readonly done: () => void }>;
  };
}

export const BarPartsContext = createContext<BarParts | null>(null);

/** What was lent to the bar drawn here. */
export function useBarParts(): BarParts {
  const parts = useContext(BarPartsContext);
  if (!parts) throw new Error("The bar was drawn with nothing lent to it: draw `AppBar` or `OneMenu` from whole-bar.tsx, or `HostBar`.");
  return parts;
}
