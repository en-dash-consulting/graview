import type { ComponentProps } from "react";
import { AppBar as Bar } from "./app-bar.js";
import { barPanes } from "./bar-panes-door.js";
import { BarPartsContext, type BarParts } from "./bar-parts.js";
import type { MenuPartProps } from "./menu-items.js";
import { OneMenu as Menu } from "./one-menu.js";

/*
 * THE BAR AND THE ONE MENU AS AN APP DRAWS THEM: the components of
 * `app-bar.tsx` and `one-menu.tsx`, lent the bar's panes. These are the
 * `AppBar` and `OneMenu` every entry of this package exports.
 */

/* The menu's parts are fetched with the bar's panes: the first one drawn says, once, when it did not arrive (FR-139). Who else is here (FR-155) is drawn once somebody is, so a reader alone never fetches it; the places' foot, Hidden and Recently deleted (Roadmap f-place-menu-views), once there is something to list and the list is open. */
const PANES: BarParts = {
  prefetch: barPanes.prefetch,
  SaidPart: barPanes.part((panes, props: MenuPartProps) => <panes.MenuPart {...props} />, { what: "The menu" }),
  QuietPart: barPanes.part((panes, props: MenuPartProps) => <panes.MenuPart {...props} />, { quiet: true }),
  app: {
    panes: barPanes,
    Here: barPanes.part((panes, props) => <panes.Here {...props} />, { quiet: true }),
    TidyFoot: barPanes.part((panes, props) => <panes.TidyFoot {...props} />, { quiet: true }),
  },
};

/** The one app bar on every face: `AppBar`, `app-bar.tsx`. */
export function AppBar(props: ComponentProps<typeof Bar>) {
  return (
    <BarPartsContext.Provider value={PANES}>
      <Bar {...props} />
    </BarPartsContext.Provider>
  );
}

/** The one menu's control and the card it opens, for a host with a bar of its own in an app: `OneMenu`, `one-menu.tsx`. */
export function OneMenu(props: ComponentProps<typeof Menu>) {
  return (
    <BarPartsContext.Provider value={PANES}>
      <Menu {...props} />
    </BarPartsContext.Provider>
  );
}
