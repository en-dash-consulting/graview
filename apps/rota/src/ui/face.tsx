import type { PresenceChannel, Principal } from "@graview/core";
import { PagesApp, type PageContext } from "@graview/pages";
import type { HostAi } from "@graview/tools";
import { useMemo } from "react";
import { rotaApp, type RotaStore } from "../domain/app.js";
import { rotaBrand } from "../domain/brand.js";
import type { RotaSchema } from "../domain/schema.js";
import { rotaDesign } from "./design.js";
import { rotaSeat, rotaStudio } from "./seat.js";
import { SEATS } from "./seats.js";
import { today } from "./when.js";
import { rotaViews } from "./views.js";

type S = RotaSchema;

export interface RotaFaceProps {
  readonly store: RotaStore;
  /** Which seat the face opens in; the bar offers the others. */
  readonly principal?: Principal;
  /** Whether the store behind it is remembered (see `open.ts`). */
  readonly remembers: boolean;
  /** Who else is here, where `open()` carries a channel. */
  readonly presence?: PresenceChannel;
  /** The host's model, as the host decided it. */
  readonly ai?: HostAi;
  /** Where the face is mounted when it does not own the root: the desk mounts it at `/rota`. */
  readonly basename?: string;
  /** Anything else the host lends the face, over what Rota gives it. */
  readonly context?: Partial<PageContext<S>>;
}

/**
 * THE ROSTER, ON ONE FACE: one `PagesApp`, as `graview create` writes it.
 * Every page stands over the roster's own city, and one control at the
 * window's foot moves the page itself from Page to Nearby to Map. The three
 * seats are on the bar, the seat that fills the gaps in the bell's
 * Activity and the studio in the one menu (`seat.tsx`); Rota's own design
 * (`design.tsx`) replaces every surface.
 *
 * The same face at Rota's own port (`main.tsx`), against a served roster,
 * and on the desk.
 */
export function RotaFace({ store, principal, remembers, presence, ai, basename, context }: RotaFaceProps) {
  const views = useMemo(() => rotaViews(), []);
  return (
    <PagesApp
      {...(basename ? { basename } : {})}
      context={{
        ...(ai ? { ai } : {}),
        store,
        brand: rotaBrand,
        signature: true,
        invariantContext: { today: today() },
        ...(principal ? { principal } : {}),
        remembers,
        // The app's pictures: every named lens a page and a view on its district, the nav the bar.
        views,
        settings: rotaApp.settings ?? [],
        app: rotaApp,
        ...(presence ? { presence } : {}),
        // The seats a reader may take, the seat in Activity and the studio under "Keeping this app".
        seats: SEATS,
        seat: rotaSeat,
        studio: rotaStudio,
        ...context,
      }}
      registry={rotaDesign(rotaApp.schema)}
    />
  );
}
