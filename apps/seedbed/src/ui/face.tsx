import type { Principal } from "@graview/core";
import { PagesApp, type PageContext } from "@graview/pages";
import type { HostAi } from "@graview/tools";
import { useMemo } from "react";
import { seedbedApp, type SeedbedStore } from "../domain/app.js";
import { seedbedBrand } from "../domain/brand.js";
import type { SeedbedSchema } from "../domain/schema.js";
import { seedbedPages } from "./pages.js";
import { GARDEN_ACTIONS, seedbedSeat, seedbedStudio } from "./seat.js";
import { seedbedViews } from "./views.js";

type S = SeedbedSchema;

export interface SeedbedFaceProps {
  readonly store: SeedbedStore;
  /** Who is at the keyboard, where a seat is declared. */
  readonly principal?: Principal;
  /** Whether the store behind it is remembered (see `open.ts`). */
  readonly remembers: boolean;
  /** The host's model, as the host decided it. The garden has none of its own. */
  readonly ai?: HostAi;
  /** Where the face is mounted when it does not own the root: the desk mounts it at `/seedbed`. */
  readonly basename?: string;
  /** Anything else the host lends the face, over what the garden gives it. */
  readonly context?: Partial<PageContext<S>>;
}

/**
 * THE FINISHED GARDEN, ON ONE FACE: one `PagesApp`, as `graview create`
 * writes it. Every page stands over the garden's own city, and one control
 * at the window's foot moves the page itself from Page to Nearby to Map.
 * The starter seat is in the bell's Activity, the studio in the one menu
 * with the way to an empty garden and back (`seat.tsx`), and the garden's
 * own plot page over the derived ones (`pages.tsx`).
 *
 * The same face at the garden's own port (`main.tsx`) and on the desk. A
 * chapter of the progression is drawn by `main.tsx` itself, at the stop
 * the chapter stands at.
 */
export function SeedbedFace({ store, principal, remembers, ai, basename, context }: SeedbedFaceProps) {
  const views = useMemo(() => seedbedViews(store.schema, { lens: true, board: true, map: false, reach: true }), [store]);
  return (
    <PagesApp
      {...(basename ? { basename } : {})}
      context={{
        store,
        brand: seedbedBrand,
        signature: true,
        ...(principal ? { principal } : {}),
        remembers,
        // The garden's pictures: every named lens a page and a view on its district.
        views,
        settings: seedbedApp.settings ?? [],
        ...(ai ? { ai } : {}),
        app: seedbedApp,
        seat: seedbedSeat,
        studio: seedbedStudio(),
        // The finished garden's own way to an empty one, and back, in the one menu.
        menu: { app: { rows: GARDEN_ACTIONS } },
        ...context,
      }}
      // The garden's own plot page, over the derived defaults for the rest.
      registry={seedbedPages(store.schema)}
    />
  );
}
