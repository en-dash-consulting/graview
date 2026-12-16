// The whole program is held in this page, so it judges a sight that hides a field itself (Roadmap f-field-sight).
import "@graview/core/field-sight";
import { aiThroughDevServer } from "@graview/tools";
import { themeCss, type Scheme } from "@graview/primitives";
import { browserStartsFresh, createBrowserAdapter, forgetFreshParam, openStore } from "@graview/ship/browser";
import { createRoot } from "react-dom/client";
import { gauntletApp } from "./domain/app.js";
import seed from "./data/seed.json";
import { gauntletBrand } from "./domain/brand.js";
import { GauntletApp } from "./ui/app.js";
import { GauntletFace } from "./ui/face.js";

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
  sheet.replaceSync(themeCss(scheme, gauntletBrand));
  document.documentElement.dataset["graviewScheme"] = scheme;
  try {
    localStorage.setItem(STORED, scheme);
  } catch {
    // Not being able to remember is not a reason to fail.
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

const root = document.getElementById("root");
if (!root) throw new Error("no #root");

/*
 * The browser adapter, so an edit survives a reload; a driven browser
 * starts fresh unless it asks to remember (`?remember=1`), so a harness
 * specifies the app rather than its own residue.
 */
const opened = await openStore({
  app: gauntletApp,
  adapter: createBrowserAdapter(),
  fresh: browserStartsFresh(),
  seed: seed as never,
});
forgetFreshParam();

/*
 * ONE FACE. The program is one `PagesApp` at `/`, as Things is: every page
 * stands over the program's own city, and one control at the window's foot
 * moves the page itself from Page to Nearby to Map. `?scene=off` reads the
 * pages as the routed face alone (`sceneUnderPages: false`).
 *
 * `/scene/` is not part of the example. It draws the Scene's own face
 * (`GauntletApp`, in `ui/app.tsx`) only so the harnesses of the Scene's own
 * hand keep driving it until they are moved onto the one face. Nothing
 * links a person there.
 */
const sceneOwnFace = window.location.pathname === "/scene" || window.location.pathname.startsWith("/scene/");
const sceneOff = new URLSearchParams(window.location.search).get("scene") === "off";

if (!sceneOwnFace) {
  createRoot(root).render(
    <GauntletFace
      store={opened.store}
      {...(ai ? { ai } : {})}
      // `?scene=off`: the routed face alone, with its switch to the Scene's own face (the fixture at `/scene/`).
      {...(sceneOff ? { context: { sceneUnderPages: false, sceneHref: "/scene/?scene=off" } } : {})}
    />,
  );
} else {
  createRoot(root).render(
    <GauntletApp store={opened.store} {...(ai ? { ai } : {})} remembers syncUrl initialScheme={scheme} onSchemeChange={applyScheme} />,
  );
}

// A flag a harness can wait for, rather than a timer and a hope.
(window as unknown as Record<string, unknown>)["__graviewReady"] = { scheme };
