import type { HostAi } from "@graview/tools";
import { aggregateId, EMPTY_VIEW, type ViewState } from "@graview/layout";
import { GraviewProvider, type Scheme, type SceneProps } from "@graview/react";
import { Shell } from "@graview/primitives";
import type { Principal } from "@graview/core";
import { useMemo, useState } from "react";
import example from "../data/example.json";
import { createRotaStore, rotaApp, type RotaStore } from "../domain/app.js";
import { rotaBrand } from "../domain/brand.js";
import type { RotaSchema } from "../domain/schema.js";
import { rotaViews } from "./views.js";
import { today } from "./when.js";

type S = RotaSchema;

export { EXAMPLE_TODAY, today } from "./when.js";

/* The seats are their own module (`seats.ts`), read by the one face and by this fixture alike. */
export { SEATS, openingSeat } from "./seats.js";
import { SEATS, openingSeat } from "./seats.js";

/** The roster opens on the week, which is what a rota on a wall shows. */
export const HOME = aggregateId("shift");
export const INITIAL_VIEW: ViewState = { ...EMPTY_VIEW, focusId: HOME };

export function createRotaUiStore(when: string = today()): RotaStore {
  return createRotaStore({
    snapshot: example as never,
    invariantOptions: { context: { today: when } },
  });
}

export interface RotaAppProps {
  readonly store?: RotaStore;
  readonly initialView?: ViewState;
  readonly syncUrl?: boolean;
  readonly renderer?: "gpu" | "dom" | "auto";
  readonly attachRenderer?: SceneProps["attachRenderer"];
  readonly initialScheme?: Scheme;
  readonly onSchemeChange?: (scheme: Scheme) => void;
  readonly remembers?: boolean;
  readonly principal?: Principal;
  /** The host's model for the seat — a dev server's, when it holds a key (`aiThroughDevServer`). */
  readonly ai?: HostAi;
}

export function RotaApp({
  store,
  initialView = INITIAL_VIEW,
  syncUrl = false,
  renderer = "auto",
  attachRenderer,
  initialScheme = "light",
  onSchemeChange,
  remembers = false,
  principal,
  ai,
}: RotaAppProps) {
  const created = useMemo(() => store ?? createRotaUiStore(), [store]);
  const views = useMemo(() => rotaViews(), []);
  const [scheme, setScheme] = useState<Scheme>(initialScheme);

  return (
    <GraviewProvider
      {...(ai ? { ai } : {})}
      store={created}
      views={views}
      initialView={initialView}
      scheme={scheme}
      brand={rotaBrand}
      principal={principal ?? openingSeat()}
      seats={SEATS}
      settings={rotaApp.settings ?? []}
      app={rotaApp}
    >
      <Shell<S>
        home={HOME}
        standing="Every shift is covered"
        // Graview's own example, so it signs itself — quietly, in the one menu.
        signature
        seat={rotaSeat}
        profileHref={(userId) => `/people/${userId}`}
        // The fixture at `/scene/`: its way back to the pages is the app's root.
        pagesHref="/"
        studio={rotaStudio}
        remembers={remembers}
        syncUrl={syncUrl}
        renderer={renderer}
        scheme={scheme}
        onScheme={(next) => {
          setScheme(next);
          onSchemeChange?.(next);
        }}
        {...(attachRenderer ? { attachRenderer } : {})}
      />
    </GraviewProvider>
  );
}

/* The seat and the studio are the one face's (`seat.tsx`); this fixture stands them where the Scene's own face had them. */
export { rotaSeat, rotaStudio } from "./seat.js";
import { rotaSeat, rotaStudio } from "./seat.js";
