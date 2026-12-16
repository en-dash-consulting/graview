import type { AnySchema, GraviewApp, PresenceChannel, Principal } from "@graview/core";
import { PagesApp, type PageContext } from "@graview/pages";
import type { HostAi } from "@graview/tools";
import { useMemo } from "react";
import { todoApp, type TodoStore } from "../domain/app.js";
import { thingsBrand } from "../domain/brand.js";
import type { TodoSchema } from "../domain/schema.js";
import { thingsDesign } from "./design.js";
import { todoSeat, todoStudio } from "./seat.js";
import { today } from "./when.js";
import { todoViews } from "./views.js";

type S = TodoSchema;

export interface ThingsFaceProps {
  readonly store: TodoStore;
  /** Which seat the face opens in; the bar offers the other. */
  readonly principal?: Principal;
  /** Whether the store behind it is remembered (see `open.ts`). */
  readonly remembers: boolean;
  /** Who else is here, where `open()` carries a channel. */
  readonly presence?: PresenceChannel;
  /** The host's model, as the host decided it. Things has none of its own. */
  readonly ai?: HostAi;
  /** Where the face is mounted when it does not own the root: the desk mounts it at `/todo`. */
  readonly basename?: string;
  /** The app as it stands, when a plan changed it in development (`dev-change.ts`); the declared one otherwise. */
  readonly app?: GraviewApp<AnySchema>;
  /** Anything else the host lends the face, over what Things gives it. */
  readonly context?: Partial<PageContext<S>>;
}

/**
 * THINGS, ON ONE FACE: one `PagesApp`, as `graview create` writes it. Every
 * page stands over the app's own city, and one control at the window's
 * foot moves the page itself from Page to Nearby to Map. The bar's bell
 * holds the seat in its Activity and the one menu the studio
 * (`seat.tsx`). Things' own design (`design.tsx`) replaces every surface.
 *
 * The same face at Things' own port (`main.tsx`) and on the desk, so what a
 * person sees of Things is one thing wherever it is opened.
 */
export function ThingsFace({ store, principal, remembers, presence, ai, basename, app, context }: ThingsFaceProps) {
  const views = useMemo(() => todoViews(app ?? (todoApp as never)), [app]);
  return (
    <PagesApp
      {...(basename ? { basename } : {})}
      context={{
        store,
        brand: thingsBrand,
        signature: true,
        invariantContext: { today: today() },
        /*
         * THE SEAT. The pages list the kinds this seat may see and withhold
         * the acts it may not, from the app's own policy, and the city under
         * them narrows by the same — `?as=user-sam` sits somebody down.
         */
        ...(principal ? { principal } : {}),
        remembers,
        // The app's pictures: the registry the city draws from, so every named lens is a page and a view on its district.
        views,
        settings: todoApp.settings ?? [],
        app: (app ?? todoApp) as typeof todoApp,
        ...(presence ? { presence } : {}),
        ...(ai ? { ai } : {}),
        // The seat in the bell's Activity, the studio in the one menu under "Keeping this app".
        seat: todoSeat,
        studio: todoStudio,
        ...context,
      }}
      // Things' own face over the same derivations: every surface replaced, nothing reaching past the framework.
      registry={thingsDesign(todoApp.schema)}
    />
  );
}
