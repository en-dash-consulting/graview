import { aiThroughDevServer } from "@graview/tools";
import { themeCss, type Scheme } from "@graview/primitives";
import { applySettings } from "@graview/react";
import { createRoot } from "react-dom/client";
import { PagesApp } from "@graview/pages";
import { open } from "./open.js";
import { rotaApp } from "./domain/app.js";
import { rotaBrand } from "./domain/brand.js";
import { RotaApp, rotaSeat, rotaStudio, SEATS, today } from "./ui/app.js";
import { rotaDesign } from "./ui/design.js";
import { rotaViews } from "./ui/views.js";

/*
 * ONE FACE. The roster is one `PagesApp` at `/`, as Things is: every page
 * stands over the Scene's own city, and one control at the window's foot
 * moves the page itself from Page to Nearby to Map. `?scene=off` reads the
 * pages as the routed face alone (`sceneUnderPages: false`).
 *
 * `/scene/` is not part of the example. It draws the Scene's own face
 * (`RotaApp`, in `ui/app.tsx`) only so the harnesses of the Scene's own
 * hand keep driving it until they are moved onto the one face. Nothing
 * links a person there.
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

export function applyScheme(scheme: Scheme): void {
  // The declared brand, not the framework's own — and the brand's KIT comes
  // with it, so the one relation this app has is drawn the way Rota says.
  sheet.replaceSync(themeCss(scheme, rotaBrand));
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
 * THE SAME WAY IT OPENS ANYWHERE — its own port, the launcher, or against a
 * running `graview serve`. One function, so "where is my data" has one
 * answer per address rather than one per entry point.
 */
const opened = await open().catch((error: unknown): Promise<never> => {
  cannotOpen(error);
  return new Promise<never>(() => {});
});

/*
 * A SERVER THAT WOULD NOT OPEN THE ROSTER is said, and the way on is asked
 * for. `graview serve` answers only a page handed the address it printed,
 * which carries its run's key; a link from somewhere that never saw the
 * terminal (the desk's) names the server without it. So the page says
 * what the server said and asks for that address, and opens again with it.
 */
function cannotOpen(error: unknown): void {
  const box = document.createElement("main");
  box.style.cssText = "font: 16px/1.5 system-ui, sans-serif; margin: 2rem; max-width: 40rem; display: grid; gap: 0.75rem";
  const said = document.createElement("p");
  said.setAttribute("role", "alert");
  said.textContent = `Rota could not open the roster: ${error instanceof Error ? error.message : String(error)}`;
  const form = document.createElement("form");
  form.dataset["testid"] = "server-address";
  form.style.cssText = "display: grid; gap: 0.5rem";
  const label = document.createElement("label");
  label.htmlFor = "server-address";
  label.textContent = "The address graview serve printed (start it with pnpm serve:rota)";
  const input = document.createElement("input");
  input.id = "server-address";
  input.type = "url";
  input.required = true;
  input.placeholder = "http://localhost:5196/?graview_key=…";
  input.autocomplete = "off";
  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "Open the roster there";
  button.style.justifySelf = "start";
  form.append(label, input, button);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const next = new URL(window.location.href);
    next.searchParams.set("server", input.value.trim());
    window.location.assign(next.toString());
  });
  box.append(said, form);
  document.body.replaceChildren(box);
  input.focus();
}
const { store, principal, remembers } = opened;

applySettings(rotaApp.settings ?? []);

/*
 * A REFUSAL THE SERVER MADE IS SAID OUT LOUD. `openRemote` has already
 * taken the hopeful change back; what is left is telling somebody, in the
 * policy's own words. An alert is blunt and it is honest — a demo that
 * swallowed the sentence would be hiding the one thing this arrangement
 * exists to show.
 */
opened.onRefusal((reason) => {
  (window as unknown as Record<string, unknown>)["__rotaRefused"] = reason;
  window.alert(reason);
});
(window as unknown as Record<string, unknown>)["__rotaOps"] = () => opened.intents();

/*
 * A MODEL IN DEVELOPMENT. Started with `ANTHROPIC_API_KEY=… pnpm dev`, the
 * dev server lends the seat one through its door (`aiDevProxy`), holding
 * the key itself; without a key the seat says how to turn it on. Only in a
 * dev build: a built page asks no door and says what any product says.
 */
const ai = (import.meta as { env?: { DEV?: boolean } }).env?.DEV ? await aiThroughDevServer() : undefined;

const root = document.getElementById("root");
if (!root) throw new Error("no #root");

if (!sceneOwnFace) {
  createRoot(root).render(
    <PagesApp
      context={{
        ...(ai ? { ai } : {}),
        store,
        brand: rotaBrand,
        signature: true,
        // `?scene=off`: the routed face alone, with its switch to the Scene's own face (the fixture at `/scene/`).
        ...(sceneOff ? { sceneUnderPages: false, sceneHref: "/scene/?scene=off" } : {}),
        invariantContext: { today: today() },
        principal,
        remembers,
        // The app's pictures: every named lens a page and a view on its district, the nav the bar.
        views: rotaViews(),
        settings: rotaApp.settings ?? [],
        app: rotaApp,
        // The seats a reader may take, the seat in Activity and the studio under "Keeping this app", as on Things' one face.
        seats: SEATS,
        seat: rotaSeat,
        studio: rotaStudio,
      }}
      registry={rotaDesign(rotaApp.schema)}
    />,
  );
} else {
  createRoot(root).render(
    <RotaApp
      {...(ai ? { ai } : {})}
      store={store}
      principal={principal}
      remembers={remembers}
      syncUrl
      renderer="auto"
      initialScheme={scheme}
      onSchemeChange={applyScheme}
    />,
  );
}

// A flag a harness can wait for, rather than a timer and a hope.
(window as unknown as Record<string, unknown>)["__rotaReady"] = {
  renderer: "auto",
  scheme,
  // What the opening had to run to get here: empty on an ordinary visit, one
  // operation on a browser that was holding a roster from before the rule.
  migrated: opened.migrated,
  // Where the roster lives: this browser, or a folder on a server.
  where: opened.where,
};
