import { PagesApp, type PageContext } from "@graview/pages";
import { StudioPlace } from "@graview/studio";
import type { HostAi } from "@graview/tools";
import { useMemo } from "react";
import { gauntletApp, type GauntletStore } from "../domain/app.js";
import { gauntletBrand } from "../domain/brand.js";
import type { GauntletSchema } from "../domain/schema.js";
import { openingSeat, SEATS } from "./seats.js";
import { views as gauntletViews } from "./views.js";

type S = GauntletSchema;

export interface GauntletFaceProps {
  readonly store: GauntletStore;
  /** The host's model, as the host decided it. */
  readonly ai?: HostAi;
  /** Anything else the host lends the face. */
  readonly context?: Partial<PageContext<S>>;
}

/**
 * THE PROGRAM, ON ONE FACE: one `PagesApp`, as `graview create` writes it,
 * and deliberately nothing of its own beyond the studio — the derived
 * pages over the program's own city, Page · Nearby · Map at the window's
 * foot. What this example adds is the data, so whatever goes wrong here is
 * the framework's, not this file's.
 */
export function GauntletFace({ store, ai, context }: GauntletFaceProps) {
  const views = useMemo(() => gauntletViews(), []);
  return (
    <PagesApp
      context={{
        ...(ai ? { ai } : {}),
        store,
        brand: gauntletBrand,
        signature: true,
        remembers: true,
        principal: openingSeat(),
        seats: SEATS,
        views,
        settings: gauntletApp.settings ?? [],
        app: gauntletApp,
        // The app's own declaration, in the one menu under "Keeping this app".
        studio: <StudioPlace app={gauntletApp} />,
        ...context,
      }}
    />
  );
}
