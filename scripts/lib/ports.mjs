/**
 * EVERY PORT A HARNESS NAMES, MOVED TOGETHER.
 *
 * The harnesses drive dev servers on fixed ports, and a second checkout —
 * a worktree an agent works in — that ran one on the same ports drove (or
 * refused to borrow) the first checkout's servers. `GRAVIEW_PORT_BASE`
 * moves every one of them: a port is `base + (port − 5190)`, so with
 * `GRAVIEW_PORT_BASE=5600` todo is on 5603, seedbed on 5604, rota on 5605.
 * Unset, every port is the one written here or in the app's vite config.
 *
 * A harness never writes a port number: it names what it serves — an app
 * under `apps/` (its vite config says the port) or one of `OWN` below — and
 * asks `portFor(name)` for the port or `at(name)` for the address. Every
 * port lies in 5190–5289, so a moved base keeps them all in one block of a
 * hundred (5600–5699 for a worktree).
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** The first port of the block, which a moved base takes the place of. */
export const PORT_FLOOR = 5190;
/** How many ports the block holds: every port a harness names is below the floor plus this. */
export const PORT_SPAN = 100;

/** The ports a harness serves that are no app's dev server, by what they are. */
export const OWN = {
  /** `graview serve` of the rota's data, for `verify-served` and `verify-desk` to open from a folder on a server. */
  served: 5196,
  /** `graview preview` of a grants app whose sight ends at a time, for `verify-served` to watch a grant leave an open page. */
  "served-time": 5249,
  /** `servePreview` of an app that keeps a kind in a host made in the script, for `verify-preview` to read it live as a seat (Graview HQ feature:f-host-backed-kinds). */
  "preview-host": 5217,
  /** `graview serve` of Things' data, for `verify-rooms` to sit two people in one room from two browsers (Graview HQ feature:f-chat-rooms). */
  "rooms-served": 5206,
  /** A host's page for an app that declares no people, for `verify-rooms` to name the host's members in chat (Graview HQ feature:f-at-offers-an-apps-members). */
  "rooms-members": 5218,
  /** `graview preview` of a Cloud document and its seed, for `verify-preview`; and the `graview shots` it runs after. */
  preview: 5200,
  "preview-shots": 5201,
  /** `graview preview` of the RSVP document, for `verify-preview` to answer its form for a visitor at `/forms/rsvp`. */
  "preview-form": 5202,
  /** `graview preview` of the RSVP document declared `on-publish`, for `verify-preview` to read it as a reader before and after a publish. */
  "preview-publishing": 5203,
  /** `graview preview` of the org document given an opening screen, for `verify-preview` to see it cover the page until a place has drawn (Roadmap f-splash-in-document). */
  "preview-splash": 5205,
  /** `graview preview` of a near-first app given the home `composeDesign` proposes, for `verify-preview` to read with no records and with one, two and three (Roadmap f-first-home-leads-with-jobs-not-zeros). */
  "preview-first-home": 5207,
  /** `graview preview` of the Roadmap's briefs, for `verify-typed-together` to type into one brief from two seats at once (Roadmap f-collab-text). */
  "typed-together": 5252,
  /** `graview preview` of the meetings document, for `verify-date-inputs` to type and pick a meeting's start and end on both faces. */
  "date-inputs": 5254,
  /** `graview preview` of a made-up field survey of a thousand records, for `verify-scene-at-scale` to time a hand on its scene. */
  "scene-at-scale": 5204,
  /** The discography's production build, `vite preview`, for `verify-scale`. */
  "discography-preview": 5198,
  /** The app `smoke-create` scaffolds, and the linked one after it. */
  created: 5280,
  linked: 5281,
  /** The site `smoke-create` scaffolds with --template site, built and served: its design at /, the desk at /desk. */
  "created-site": 5265,
  /** `guest-sandbox`'s host page, and the chat's stand-in that frames a widget; it also logs what reaches it. */
  "guest-host": 5282,
  /** `guest-sandbox`'s other origin: the frame guests, and the widget's sandbox proxy. */
  "guest-sandbox": 5283,
  /** `graview preview` of the architecture recipe's document, and the recipe's product face over it on a dev server of its own, for `verify-face-recipe`. */
  "face-recipe-preview": 5240,
  "face-recipe": 5241,
  /** `graview preview` of a list whose rows say six facts each, for `verify-face-recipe` to measure the name's column at a desk and a tablet. */
  "face-recipe-rows": 5242,
  /** `guest-sandbox`'s attacker for the open kit: every request and every connection that reaches it is a view getting out. */
  "guest-attacker": 5279,
  /** The scratch app `rehearse-studio` writes, and the model it stands in for. */
  rehearsal: 5285,
  "rehearsal-model": 5286,
  /** The host's page `verify-studio` mounts the studio into through the embed, as Graview Cloud's builder does. */
  "studio-host": 5287,
  /** The host's page `verify-chrome` mounts the embed into, with a host's own actions, notices and the seat put away. */
  "chrome-host": 5288,
  /** The host's page `verify-declared` mounts a document's declared lenses and arrangement into (FR-79, FR-80). */
  "declared-host": 5284,
  /** The host's page `verify-menu` mounts the tasks' status board and a view that marks its own columns into, to right-click a column. */
  "menu-host": 5212,
  /** The host's page `verify-section` mounts the tasks into with a worker view of three named sections, to make one of them better (Roadmap f-make-this-section-better). */
  "section-host": 5213,
  /** The host's page `verify-present` mounts the tasks into with a deck that presents full screen and a view said for the owners (Graview HQ feature:f-places-and-views-by-role). */
  "present-host": 5215,
  /** The host's page `verify-present-together` mounts the tasks into, three people presenting one deck over a shared presence channel (Graview HQ feature:f-present-lead-and-follow). */
  "present-together-host": 5216,
  /** The host's page `verify-page-better` mounts the tasks into with a door to change the app and the host's views, to make a built-in page better (Roadmap f-make-any-page-better). */
  "page-better-host": 5214,
  /** Deep Time at its size on the one face — eleven kinds, 294 records, ten worker views — for `verify-one-face` to hold City and Nearby to reading clean (`lib/one-face-rich-host.mjs`). */
  "one-face-rich": 5226,
  /** The host's page `verify-told` mounts a document into whose sight keeps the people from a member (Roadmap f-menu-learns). */
  "told-host": 5247,
  /** The host's page `verify-address` serves an app at under a base path, and an article beside it (FR-106). */
  "address-host": 5278,
  /** The host's page `verify-brand` mounts the En Dash document into, to see the whole brand drawn on both faces (FR-124, FR-125). */
  "brand-host": 5276,
  /** The host's page `verify-chrome-quiet` mounts the org app and Cloud's vendor template into, to count pills and cut-off names (FR-113, FR-117, FR-118). */
  "quiet-host": 5277,
  /** The host's page `verify-offline` mounts the embed into, to take the browser offline before the person's menu has arrived (FR-139). */
  "offline-host": 5274,
  /** The host's page `verify-drawn-once` mounts Cloud's workshop into, to see a selected record drawn by one thing (FR-141–FR-143). */
  "drawn-once-host": 5273,
  /** The host's page `verify-files` mounts a house's repairs into, and the dev server's files door beside it (FR-162, FR-163). */
  "files-host": 5263,
  /** The host's page `verify-growing` mounts a roadmap grown large into: filters that stay usable, cards read at a glance. */
  "growing-host": 5258,
  /** The host's page `verify-video-embeds` mounts a view into that plays a YouTube and a Vimeo video, its providers stood in for (HQ f-view-video-embeds). */
  "embeds-host": 5234,
  /** The host's page `verify-drawn` mounts a roadmap into with a late font, a late image and a view that fails, to hold `data-graview-drawn` to what a person sees (FR-188). */
  "drawn-host": 5259,
  /** A host's own page and its Graverse page, outside any app, wearing the app's bar, for `verify-chrome-quiet` and `verify-graverse` (Graview HQ feature:f-host-pages-wear-the-bar). */
  "host-bar-host": 5235,
  /** The host's page `verify-nav-styles` mounts the org document into, its nav as the address says (Graview HQ feature:f-nav-styles-declared). */
  "nav-styles-host": 5261,
  /** The host's page `verify-screen-reader` mounts a roadmap into, in two tabs sat down as two people, to hear what a screen reader is told. */
  "screen-reader-host": 5256,
  /** The host's page `verify-blank-facts` mounts a staffing firm's placements into, sat down as staffing or as a reader. */
  "blank-facts-host": 5233,
  /** The host's page `verify-field-types` mounts a choir's rehearsals into: a phone to call, a place to map, a duration said and summed. */
  "field-types-host": 5257,
  /** The host's page `verify-app-links` mounts purchase scenarios that link other apps into, with a resolver of its own (FR-171). */
  "app-links-host": 5268,
  /** The host's page `verify-workflows` mounts a household's routines, plans, events and grocery lists into, with three workflows and a log of their runs (Roadmap f-jobs-declared). */
  "workflows-host": 5236,
  /** The host's page `verify-repeats` mounts a running club whose practice repeats every Tuesday into: occurrences drawn, the next one said. */
  "repeats-host": 5262,
  /** The host's page `verify-long-text` mounts a workshop whose deliverable holds an email drafted in full into (FR-146–FR-148). */
  "long-text-host": 5271,
  /** `calendar-sync-demo`'s meetings app, kept in step with the Google test calendar for a person to try by hand. */
  "calendar-sync-demo": 5267,
  /** The host's page `verify-frame-lines` draws a roadmap's pages over its city into, with a worker view and a frame guest that mark their records, to hold the lines from them to their buildings. */
  "frame-lines-host": 5244,
  /** The host's page `verify-view-return` draws a roadmap's pages into, its views' code and a frame arriving late, to see what stands as a person goes back to a page. */
  "view-return-host": 5246,
  /** The page `verify-view-place` draws a roadmap's home into, a worker view that keeps its tab, its open record and its search in the address, served as one file with the route in the fragment and at the address bar. */
  "view-place-host": 5248,
  /** The host's page `verify-focus-clear` draws a long roadmap into on the one face, a record's page drawn by a worker view, to tab through it with the level control standing over the page's foot. */
  "focus-clear-host": 5270,
  /** The host's page `verify-viewport` mounts the embed into at the screen's height, to turn a phone and back (FR-165). */
  "viewport-host": 5266,
  /** The host's page `verify-a11y` mounts Cloud's two shapes of app into, inside `#graview-app`, for axe. */
  "a11y-host": 5269,
  /** `pnpm site:serve`: docs/site served as graview.dev serves it, so the site's own font loads (a file:// page cannot load one). */
  "site-preview": 5275,
  /** `verify-first-load`'s two previews of Cloud's shell: the roadmap at the Roadmap's size, and a small team's tasks. */
  "first-load-roadmap": 5250,
  "first-load-tasks": 5251,
  /** `verify-large-app`'s preview of Cloud's shell over a large app (2,758 records) with its own worker views: opening, moving, scrolling and a change from another session, timed. */
  "large-app": 5260,
  /** `verify-tracer`'s server of the large app's tasks through a node:sqlite storage port: a seat's list window, paged, reached by another seat's act and caught up after a reload (Graview HQ feature:f-tracer-bullet-one-kind-at-a-million). */
  tracer: 5264,
  /** `graview preview --port-store memory --trust-seat-headers` of the large app, for `verify-port-page` to open on windows from a page bundling `openWindowed` alone, as a keeper, a reader and the visitor (Graview HQ feature:f-page-opens-on-windows). */
  "port-page": 5245,
  /** `graview preview` of a small team's tasks mounted whole as the one face (`sceneUnderPages`), for `verify-embed-one-face`. */
  "embed-one-face": 5272,
  /** The local hub `verify-hub` starts under a GRAVIEW_HOME of its own (FR-242); a person's hub listens on 4977, outside the block, unless told. */
  hub: 5229,
  /** `graview preview --data` of a checkout, for `verify-hub` to register from its page's menu. */
  "hub-preview": 5230,
  /** The local hub `verify-linked-apps` starts under a GRAVIEW_HOME of its own, reading one app's records for another's page (HQ feature:f-linked-records-in-views). */
  "linked-hub": 5208,
  /** `graview serve --hub` of the app whose records `verify-linked-apps` links. */
  "linked-org": 5209,
  /** `graview preview` of the app that links them, with a worker view, for `verify-linked-apps`. */
  "linked-hr": 5210,
  /** The page `verify-linked-apps` mounts the HR app in with a frame view of a departure, the Org app's records read in the page (HQ feature:f-frame-views-get-linked-reader). */
  "linked-frame-host": 5211,
  /** The local hub `verify-graverse` starts under a GRAVIEW_HOME of its own, serving the Graverse page over three apps (FR-245). */
  graverse: 5231,
  /** The local hub `verify-graverse-app` starts under a GRAVIEW_HOME of its own, over three apps with stores of their own, for what the Graverse app keeps and the plans it applies (Graview HQ feature:f-graverse-app-and-plans). */
  "graverse-app": 5232,
  /** The OpenAI-shaped stand-in `verify-studio` points the studio's remote model at. */
  "studio-model": 5289,
};

/** The port an app's vite config claims for its dev server: one under `apps/` by name, or one beside the checkout by its absolute path. */
function configPort(app) {
  const where = isAbsolute(app) ? resolve(app, "vite.config.ts") : resolve(repoRoot, "apps", app, "vite.config.ts");
  const config = readFileSync(where, "utf8");
  // `port: moved(5193)`: the config moves its own dev server onto the base, and says the port it claims.
  const port = Number(/server:\s*\{[^}]*port:\s*(?:moved\()?(\d+)/.exec(config)?.[1]);
  if (!port) throw new Error(`${isAbsolute(app) ? where : `apps/${app}/vite.config.ts`} names no server port`);
  return port;
}

/** A port as written, moved onto `GRAVIEW_PORT_BASE` when it is set. */
export function moved(port) {
  if (!Number.isInteger(port) || port < PORT_FLOOR || port >= PORT_FLOOR + PORT_SPAN) {
    throw new Error(`port ${port} is outside ${PORT_FLOOR}–${PORT_FLOOR + PORT_SPAN - 1}, the block GRAVIEW_PORT_BASE moves`);
  }
  const base = process.env["GRAVIEW_PORT_BASE"];
  if (!base) return port;
  const at = Number(base);
  if (!Number.isInteger(at) || at < 1024) throw new Error(`GRAVIEW_PORT_BASE=${base} is not a port to start a block at`);
  return at + (port - PORT_FLOOR);
}

/**
 * The port for what a harness serves: an app under `apps/` by its directory
 * (`"todo"`), or one of `OWN` by name (`"served"`), moved onto the base.
 * An app beside the checkout — a walk's, named by its absolute path — is
 * served where its own config says: `graview create --port` may have put
 * it outside the block, and then the port is that project's to choose.
 */
export function portFor(name) {
  if (typeof name !== "string") throw new Error(`portFor takes what is served by name, not ${JSON.stringify(name)}`);
  if (isAbsolute(name)) {
    const port = configPort(name);
    return port >= PORT_FLOOR && port < PORT_FLOOR + PORT_SPAN ? moved(port) : port;
  }
  return moved(Object.hasOwn(OWN, name) ? OWN[name] : configPort(name));
}

/** The address of what a harness serves: `at("todo")` is `http://localhost:5193`, or 5603 on a base of 5600. */
export function at(name) {
  return `http://localhost:${portFor(name)}`;
}

/**
 * Every port a harness names, moved onto the base: each app under `apps/`
 * whose vite config claims one (with its directory, so a server there can
 * be told apart from somebody else's), and each of `OWN`.
 *
 * @returns {{ name: string, port: number, app: string | null }[]}
 */
export function namedPorts() {
  const apps = readdirSync(resolve(repoRoot, "apps")).flatMap((name) => {
    try {
      return [{ name, port: portFor(name), app: resolve(repoRoot, "apps", name) }];
    } catch {
      // No vite config, or one that serves nothing in development (apps/spike).
      return [];
    }
  });
  return [...apps, ...Object.keys(OWN).map((name) => ({ name, port: portFor(name), app: null }))];
}

/** What the desk (apps/launcher) links to and probes: the apps it surveys, and the store server one demo opens from. */
export const DESK_SERVES = ["todo", "seedbed", "rota", "served"];

/** Each name's port, moved: what the launcher's vite config hands the page as `__GRAVIEW_PORTS__`. */
export function portsFor(names) {
  return Object.fromEntries(names.map((name) => [name, portFor(name)]));
}

/** An address read from somewhere else (a demo's stop), with any port in the block moved onto the base. */
export function movedIn(text) {
  return text.replace(/localhost:(\d+)/g, (whole, port) => {
    const number = Number(port);
    return number >= PORT_FLOOR && number < PORT_FLOOR + PORT_SPAN ? `localhost:${moved(number)}` : whole;
  });
}
