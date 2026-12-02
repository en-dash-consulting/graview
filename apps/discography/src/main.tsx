import { aiThroughDevServer } from "@graview/tools";
import { PagesApp } from "@graview/pages";
import { themeCss, type Scheme } from "@graview/primitives";
import { browserStartsFresh, createBrowserAdapter, forgetFreshParam, openStore } from "@graview/ship/browser";
import { createRoot } from "react-dom/client";
import { discographyApp } from "./domain/app.js";
import seed from "./data/seed.json";
import { discographyBrand } from "./domain/brand.js";
import { DiscographyApp, discographySeat, discographyStudio } from "./ui/app.js";
import { linerNotes } from "./ui/design.js";
import { discographySchema } from "./domain/schema.js";
import { views } from "./ui/views.js";
import { openingSeat, SEATS } from "./ui/seats.js";

/*
 * ONE FACE. The discography is one `PagesApp` at `/`, as Things is: every
 * page stands over the Scene's own city, and one control at the window's
 * foot moves the page itself from Page to Nearby to Map. `?scene=off` reads
 * the pages as the routed face alone (`sceneUnderPages: false`).
 *
 * `/scene/` is not part of the example. It draws the Scene's own face
 * (`DiscographyApp`, in `ui/app.tsx`) only so the harnesses of the Scene's
 * own hand — its districts, its drive-in, its GPU capture path — keep
 * driving it until they are moved onto the one face. Nothing links a
 * person there.
 */
const sceneOwnFace = window.location.pathname === "/scene" || window.location.pathname.startsWith("/scene/");
const sceneOff = new URLSearchParams(window.location.search).get("scene") === "off";

const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];

const STORED = "graview:scheme";

function initialScheme(): Scheme {
  const asked = new URLSearchParams(window.location.search).get("theme");
  if (asked === "light" || asked === "dark") return asked;
  try {
    const stored = localStorage.getItem(STORED);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // A scheme that cannot be remembered still applies for this visit.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyScheme(scheme: Scheme): void {
  sheet.replaceSync(themeCss(scheme, discographyBrand));
  document.documentElement.dataset["graviewScheme"] = scheme;
  try {
    localStorage.setItem(STORED, scheme);
  } catch {
    // Same again: not being able to remember is not a reason to fail.
  }
}

const scheme = initialScheme();
applyScheme(scheme);

/*
 * A MODEL IN DEVELOPMENT. Started with `ANTHROPIC_API_KEY=… pnpm dev`, the
 * dev server lends the seat one through its door (`aiDevProxy`), holding
 * the key itself; without a key the seat says how to turn it on. Only in a
 * dev build: a built page asks no door and says what any product says.
 */
const ai = (import.meta as { env?: { DEV?: boolean } }).env?.DEV ? await aiThroughDevServer() : undefined;

/*
 * THE GPU CAPTURE PATH, asked for by name: `?gpu=1`, in a Chromium that
 * captures (Canary with `--enable-blink-features=CanvasDrawElement`). Loaded
 * only then, so the page a person opens carries none of it; where it cannot
 * capture, every view is drawn on the DOM path as it is without the flag.
 */
const asked = new URLSearchParams(window.location.search);
const gpu =
  asked.get("gpu") === "1" && "gpu" in navigator
    ? (await import("@graview/render/gpu")).attachGpu({
        // `&budget=0`: a harness starving the capture budget, to see views handed to the DOM path.
        ...(asked.has("budget") ? { captureBudget: Number(asked.get("budget")) } : {}),
        // A harness counts what each frame captured, deferred and handed back, and where each view was drawn.
        onFrame: (frame, compositor) => {
          (window as unknown as Record<string, unknown>)["__graviewGpuPlaced"] = () =>
            compositor.placements().map((placed) => ({
              id: placed.element.getAttribute("data-graview-view"),
              x: placed.transform[12],
              y: placed.transform[13],
              width: placed.width * placed.transform[0],
              height: placed.height * placed.transform[5],
            }));
          const seen = ((window as unknown as Record<string, unknown>)["__graviewGpu"] ??= { frames: 0, captures: 0, deferred: 0, missed: 0, drawn: 0 }) as Record<string, number>;
          seen["frames"]! += 1;
          seen["captures"]! += frame.captureCount;
          seen["deferred"]! += frame.deferred.length;
          seen["missed"]! += frame.missed.length;
          seen["drawn"] = frame.draws.length;
        },
      })
    : undefined;

const root = document.getElementById("root");
if (!root) throw new Error("no #root");

/*
 * THE APP REMEMBERS. Persistence is the op log; `openStore` is the lifecycle
 * every deployment repeats. Here it is the browser adapter, so an edit
 * survives a reload, attributed and undoable. `?fresh=1` returns to empty;
 * a driven browser starts fresh unless it asks to remember (`?remember=1`),
 * so a harness specifies the app rather than its own residue.
 */
const opened = await openStore({
  app: discographyApp,
  adapter: createBrowserAdapter(),
  fresh: browserStartsFresh(),
  seed: seed as never,
});
forgetFreshParam();

if (!sceneOwnFace) {
  createRoot(root).render(
    <PagesApp
      context={{
        ...(ai ? { ai } : {}),
        store: opened.store,
        brand: discographyBrand,
        signature: true,
        // `?scene=off`: the routed face alone, with its switch to the Scene's own face (the fixture at `/scene/`).
        ...(sceneOff ? { sceneUnderPages: false, sceneHref: "/scene/?scene=off" } : {}),
        remembers: true,
        principal: openingSeat(),
        seats: SEATS,
        /*
         * THE APP'S PICTURES. Handed the registry the city draws from, the
         * pages land on a gallery of them — every kind as
         * a card until you title a lens, then the lens by its name — with
         * the map of the kinds and the seat on every route.
         */
        views: views(),
        settings: discographyApp.settings ?? [],
        app: discographyApp,
        // The seat in Activity and the studio under "Keeping this app", as on Things' one face.
        seat: discographySeat,
        studio: discographyStudio,
      }}
      // Your own pages over the derived ones: see ui/pages.tsx.
      registry={linerNotes(discographySchema)}
    />,
  );
} else {
  createRoot(root).render(
    <DiscographyApp store={opened.store} {...(ai ? { ai } : {})} {...(gpu ? { attachRenderer: gpu } : {})} remembers syncUrl initialScheme={scheme} onSchemeChange={applyScheme} />,
  );
}

// A flag a harness can wait for, rather than a timer and a hope.
(window as unknown as Record<string, unknown>)["__graviewReady"] = { scheme };
