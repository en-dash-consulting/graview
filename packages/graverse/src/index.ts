import type { AppAddress, AppCloud, DescribedApp, EverywhereAnswer, EverywhereGroup, Refused, UniverseDescription, UniverseHit } from "@graview/hub/runtime";
import { personIndicator } from "@graview/core";
import { hubClient, isPassing, type GraverseClient } from "./client.js";
import type { Manage } from "./manage.js";
import type { ChosenHit, KeptPanel } from "./kept.js";
import { samePlaces, universeLayout, type UniverseLayout } from "./layout.js";
import { connectionsLitBy, connectionsOf, connectionsOfApp, type Connection } from "./lines.js";
import { forgetUniverse, rememberedUniverse, rememberUniverse } from "./remembered.js";
import { STYLE } from "./style.js";
import { agoWords, counted, nounOf, pluralOf, sentence, termsOf, withoutTerm } from "./words.js";
import type { Space, SpaceHost, Chosen } from "./space-host.js";

/*
 * THE GRAVERSE PAGE (Graview HQ feature:f-graverse-page, FR-245).
 *
 * Every app the hub reaches, read and navigated as one: the index of spaces
 * and apps, a search box that finds across them one app's answer at a time,
 * the matches grouped by app with every field that matched, a breadcrumb
 * that says where you are, where to start, and the detail of what is
 * chosen. This is the whole page with WebGL off, and the whole page from the
 * keyboard: every app and record opens from a link here. Where WebGL is
 * there, the drawing (`./space`, which carries `three`) is fetched after the
 * page is up and drawn behind it; nothing here imports it.
 *
 * Opening an app or a record goes to it through the hub, at its own page.
 * What a person keeps across apps is their Graverse app (Graview HQ
 * feature:f-graverse-app-and-plans): a found record is bookmarked with a
 * press, a find saved, chosen results linked, merged, edited together or
 * moved to another app as a plan applied app by app; all of it drawn by
 * `./kept`, fetched once the page is up.
 */

export type { GraverseClient, HubClientWords, HubSaid } from "./client.js";
export type { Manage, ManageOptions } from "./manage.js";
export type { ChosenHit, KeptOptions, KeptPanel } from "./kept.js";
export { HUB_UNREACHED, hubClient } from "./client.js";
export { REMEMBERED_KEY } from "./remembered.js";
export type { Connection, LineReason } from "./lines.js";
export type { Chosen, Space, SpaceHost, SpaceView } from "./space-host.js";

export interface GraverseOptions {
  /** How the page asks the hub; the page's own origin unless told. */
  readonly client?: GraverseClient;
  /** Draw the space when the browser can (`auto`), or never (`false`). */
  readonly space?: "auto" | false;
  /** Where a link goes: the browser's address unless told. */
  readonly go?: (url: string) => void;
  /** Today, for how lately things changed: now unless told. */
  readonly today?: string;
  /*
   * WHAT A HOST THAT IS NOT THE LOCAL HUB TURNS OFF, SAYS AND ADDS (Graview
   * HQ feature:f-graverse-page-hosted-options). Each left out keeps the
   * page exactly as the local hub serves it.
   */
  /** "Apps on this machine" and its add, remove, use and scan: drawn unless `false`. With it off the page asks nothing of `/hub/*`. */
  readonly manage?: boolean;
  /** "Kept across apps", Save this search, Bookmark and Choose: drawn unless `false`. With it off the page calls no Graverse tool. */
  readonly kept?: boolean;
  /**
   * How many more describe calls the page makes, following `after`, until
   * every app has its counts and recency: 64 unless told. Past it the index
   * says how many apps are not counted yet, with a press that asks on.
   */
  readonly describeCalls?: number;
  /** The page's words where they name the local hub; each one a host leaves out stays as the hub says it. */
  readonly words?: GraverseWords;
  /**
   * The host's own controls, placed after the find box in a slot of their
   * own (`.gv-controls`, `data-testid="host-controls"`) and kept across
   * every drawing of the index. The page never reads or changes them.
   */
  readonly controls?: Node;
  /**
   * THE PERSON'S INDICATOR AT THE TOP RIGHT (Graview HQ
   * feature:f-one-menu-as-drawn, the tile alone by
   * feature:f-indicator-bigger-tile-no-dot): a tile and nothing else, the tile
   * holding the person — the same one every app's bar draws, here
   * free-standing, since the page has no bar. The host gives who it is and
   * what pressing it does (`onOpen`, handed the indicator to hang a menu
   * from, or `href`); left out, it is drawn with an empty tile and does
   * nothing, as on the local hub.
   */
  readonly person?: GraversePerson;
  /**
   * THE HOST'S BAR IN PLACE OF THE PAGE'S OWN HEAD (Graview HQ
   * feature:f-host-pages-wear-the-bar): handed a place at the page's top as
   * tall as an app's bar, the host draws the bar its other pages wear there
   * — `mountHostBar` from `@graview/embed/host-bar`, in the `"dark"` scheme
   * this page is in, whose name is then the page's heading. With it the page
   * draws no mark and no indicator of its own (`person` is the bar's menu's);
   * the breadcrumb and what is found stand under it. It may be fetched as it
   * is asked for: the room is kept from the first paint, and nothing moves.
   * The page carries none of the bar itself.
   */
  readonly bar?: (at: HTMLElement) => GraverseBar | Promise<GraverseBar>;
  /**
   * WHOSE UNIVERSE THIS BROWSER KEEPS (Graview HQ feature:f-graverse-legible):
   * the page keeps the universe it last drew (each app, its counts and what
   * apps share; never a record) under this name, draws it first on the next
   * visit, then reconciles it with the host's answer, and forgets it when
   * the host refuses the seat. The local hub's own page (no `client`
   * handed in, `manage` left on) keeps it as `"hub"`; a host that hands its
   * own `client` keeps nothing unless it names the seat here, so two people
   * signed in to one browser never see each other's. `false` keeps nothing.
   */
  readonly remember?: string | false;
}

/** A host's bar as drawn, taken away with the page. */
export interface GraverseBar {
  destroy(): void;
}

/** Who the indicator holds, and what pressing it does. */
export interface GraversePerson {
  /** Their name: its initials fill the tile where there is no picture, and it names the control. */
  readonly name?: string;
  /** Their picture, drawn in the tile. */
  readonly picture?: string;
  /** What the control is called: "<name> — menu" unless told. */
  readonly label?: string;
  readonly onOpen?: (indicator: HTMLElement) => void;
  readonly href?: string;
}

/** What the page says while it asks, when there are no apps, and when the host cannot be reached: plain text, as the host writes it. */
export interface GraverseWords {
  /** While the first description is asked: "Asking the hub for every app…" unless told. */
  readonly loading?: string;
  /** When the host has no app to show: the local hub's way to add one unless told. */
  readonly empty?: string;
  /** When the host could not be reached at all; handed to the client the page makes (`hubClient`), and said by it. */
  readonly unreachable?: string;
}

/** The most describe calls the page makes after the first, unless a host says otherwise. */
export const DESCRIBE_CALLS = 64;

/** How many of the apps changed most lately the first view asks for their records, and how long it waits for them before it draws. */
export const LATELY_APPS = 3;
export const LATELY_WAIT_MS = 1500;
/** How many records changed lately the first view names. */
export const LATELY_RECORDS = 5;

export interface Graverse {
  /** Settles once the universe is described and the page drawn. */
  readonly ready: Promise<void>;
  destroy(): void;
}

interface Search {
  readonly query: string;
  groups: EverywhereGroup[];
  slow: { readonly address: AppAddress; readonly name: string; readonly said: string }[];
  refused: { readonly address: AppAddress; readonly name: string; readonly said: string }[];
  answer?: EverywhereAnswer;
  callRefused?: string;
  done: boolean;
  /** What a slow app's "Ask again" carries on with. */
  next?: string;
}

const esc = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const reEsc = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether this browser can draw WebGL at all: asked of a canvas nobody sees. */
export function canDrawSpace(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Where this machine remembers whether apps are shown by their folder: a viewer's convenience, never an address. */
export const NAMES_KEY = "graverse:names";

function rememberedByFolder(): boolean {
  try {
    return window.localStorage.getItem(NAMES_KEY) === "folder";
  } catch {
    return false;
  }
}

function rememberByFolder(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(NAMES_KEY, "folder");
    else window.localStorage.removeItem(NAMES_KEY);
  } catch {
    // A browser that keeps nothing still switches, for this visit.
  }
}

/** The head of "Apps on this machine", drawn with the index from the first; its body is fetched the first time it is opened. */
const MANAGE_HEAD = `<h3 id="gv-manage-h">Apps on this machine</h3><button type="button" class="gv-act gv-disclose" aria-expanded="false" aria-controls="gv-manage-body" data-key="manage-toggle">Add, remove or find apps</button>`;

/** One letter for one word, the first and last for more: as the app bar's indicator says them. */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word[0] ?? ""));
  if (words.length === 0) return "";
  return (words.length === 1 ? words[0]![0]! : `${words[0]![0]}${words.at(-1)![0]}`).toUpperCase();
}

/** The person's indicator, free-standing at the page's top right: a button, a link, or — with nothing to open — the symbol alone. */
function indicatorOf(person: GraversePerson | undefined): HTMLElement {
  const drawn = personIndicator({ size: 28, id: "gv-indicator", ...(person?.picture ? { picture: person.picture } : {}), initials: initialsOf(person?.name ?? "") });
  const label = person?.label ?? (person?.name ? `${person.name} — menu` : "Graview");
  if (person?.href !== undefined) return el("a", { class: "gv-person", href: person.href, "aria-label": label, title: label, "data-testid": "person-indicator" }, drawn);
  if (person?.onOpen) {
    const button = el("button", { type: "button", class: "gv-person", "aria-label": label, title: label, "aria-haspopup": "dialog", "data-testid": "person-indicator" }, drawn);
    button.addEventListener("click", () => person.onOpen?.(button));
    return button;
  }
  return el("span", { class: "gv-person", role: "img", "aria-label": label, "data-testid": "person-indicator" }, drawn.replace(' aria-hidden="true"', ""));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, html = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (html) node.innerHTML = html;
  return node;
}

export function mountGraverse(root: HTMLElement, options: GraverseOptions = {}): Graverse {
  const client = options.client ?? hubClient("", undefined, options.words?.unreachable ? { unreachable: options.words.unreachable } : {});
  const withManage = options.manage !== false;
  const withKept = options.kept !== false;
  const describeCalls = Math.max(0, options.describeCalls ?? DESCRIBE_CALLS);
  /**
   * Whose universe this browser keeps: the local hub's own page (its own
   * client, managing the hub) keeps it; a host's, only under the seat it names.
   */
  const remember = options.remember === false ? null : (options.remember ?? (withManage && !options.client ? "hub" : null));
  const go = options.go ?? ((url: string) => window.location.assign(url));
  const today = () => options.today ?? new Date().toISOString();
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  /*
   * Whether the space will be drawn is known before anything is asked, so
   * the panels stand where they will stay from the first paint, and the
   * drawing is fetched while the hub is asked, not after.
   */
  const drawsSpace = options.space !== false && canDrawSpace();
  const spaceChunk: Promise<typeof import("./space.js") | null> | null = drawsSpace ? import("./space.js").catch(() => null) : null;

  if (!document.getElementById("gv-style")) document.head.append(el("style", { id: "gv-style" }, STYLE));
  const shell = el("div", { class: drawsSpace ? "gv" : "gv flat", "data-graverse": "loading" });
  // Under a host's bar the breadcrumb's row is no header of its own: the bar is the page's.
  const top = options.bar ? "div" : "header";
  shell.innerHTML = `
    <div class="gv-stage" aria-hidden="true"></div>
    <div class="gv-veil"></div>
    ${options.bar ? `<div class="gv-bar" data-testid="host-bar"></div>` : ""}
    <${top} class="gv-top">
      ${options.bar ? "" : `<h1 class="gv-mark">Graverse</h1>`}
      <nav class="gv-crumbs" aria-label="Where you are"></nav>
      <div class="gv-pill" role="status" hidden></div>
    </${top}>
    <div class="gv-body">
      <section class="gv-index" aria-labelledby="gv-index-h">
        <h2 id="gv-index-h" class="sr-only">Every app</h2>
        <form class="gv-find" role="search">
          <label class="sr-only" for="gv-q">Find anything, in any field of any app</label>
          <input id="gv-q" type="search" placeholder="Find anything, in any app" autocomplete="off" spellcheck="false" enterkeyhint="search">
        </form>
        <p class="gv-kept-said" role="status" aria-live="polite" data-testid="kept-said"></p>
        <div class="gv-names"><button type="button" class="gv-act gv-by-folder" role="switch" aria-checked="false" data-key="by-folder" data-testid="by-folder">Show apps by folder</button></div>
        <div class="gv-list"><div class="gv-listed" aria-live="polite"></div></div>
      </section>
      <section class="gv-detail" aria-label="Chosen" hidden></section>
    </div>
    <section class="gv-hint" aria-label="How to move around" hidden><p><b>Drag</b> to move · <b>Scroll</b> to zoom · <b>Right-drag</b> or <b>Option-drag</b> to turn · <b>Click</b> to choose, again to open · <b>Esc</b> steps back · <b>/</b> finds</p></section>`;
  // The host's controls, after the find box: a slot made only for a host that gives some.
  if (options.controls) {
    const slot = el("div", { class: "gv-controls", "data-testid": "host-controls" });
    slot.append(options.controls);
    shell.querySelector(".gv-find")!.after(slot);
  }
  // A landmark of its own at the page's top right, so a reader finds it as they find the rest.
  const you = () => {
    const nav = el("nav", { class: "gv-you", "aria-label": "You" });
    nav.append(indicatorOf(options.person));
    return nav;
  };
  if (options.bar) shell.classList.add("barred");
  else shell.append(you());
  root.append(shell);
  const $ = <T extends Element>(selector: string) => shell.querySelector(selector) as T;
  const stage = $<HTMLElement>(".gv-stage");
  const crumbs = $<HTMLElement>(".gv-crumbs");
  const pill = $<HTMLElement>(".gv-pill");
  const input = $<HTMLInputElement>("#gv-q");
  const list = $<HTMLElement>(".gv-listed");
  const detail = $<HTMLElement>(".gv-detail");
  const hint = $<HTMLElement>(".gv-hint");
  const byFolderSwitch = $<HTMLButtonElement>(".gv-by-folder");

  let description: UniverseDescription | null = null;
  let refused: string | null = null;
  let layout: UniverseLayout | null = null;
  let chosen: Chosen = {};
  let search: Search | null = null;
  let finding: AbortController | null = null;
  let typing: ReturnType<typeof setTimeout> | undefined;
  const clouds = new Map<AppAddress, AppCloud | Refused | "asking">();
  let space: Space | null = null;
  let mountSpace: ((stage: HTMLElement, host: SpaceHost) => Space | null) | null = null;
  let destroyed = false;
  // Drawn once its place is on the page; where it could not be, the page's own head stands there.
  const drawBar = async (draw: NonNullable<GraverseOptions["bar"]>) => {
    const at = $<HTMLElement>(".gv-bar");
    try {
      return await draw(at);
    } catch {
      const head = el("header", {});
      head.append(el("h1", { class: "gv-mark" }, "Graverse"), you());
      at.replaceChildren(head);
      return null;
    }
  };
  const bar = options.bar ? drawBar(options.bar) : null;
  /*
   * THE PAGE DRAWS AT ONCE, THEN FILLS IN (Graview HQ
   * feature:f-graverse-legible). The universe this browser kept for the seat
   * is drawn before anything is asked; otherwise every space and app is
   * drawn from the host's first answer. The counts and recency of the rest,
   * and what changed lately, come into the drawn page as they arrive, and no
   * row of the index moves to make room for them (`orderAt`). Until the first
   * of these the index says it is asking.
   */
  let gathering = true;
  /** How many times the universe was laid out: once on opening, again as more of it is described and its apps change. */
  let layouts = 0;
  /** Where the first drawing came from: what this browser kept, or the host's first answer. */
  let drawnFrom: "kept" | "hub" | null = null;
  /** Whether every app's facts have come: the page then keeps the universe for next time. */
  let whole = false;
  /** Each app's place in the index, fixed the first time it is listed, so a count or a date that arrives later moves no row. */
  const orderAt = new Map<AppAddress, string>();
  /** The records changed most lately, as the first view found them: kept as they were, so nothing reflows when more arrives. */
  let lately: readonly { readonly app: DescribedApp; readonly label: string; readonly kind: string; readonly at: string; readonly url: string }[] = [];
  /** Whether what changed lately is still being asked: its place in the index is held meanwhile. */
  let latelyAsked = false;
  /** The apps the index lights while a person points at or focuses a place to start or a line. */
  let lit: readonly AppAddress[] | null = null;
  /** Every app shown by its project's folder rather than its name: only what is shown, never an address. */
  let byFolder = rememberedByFolder();
  /*
   * The apps on this machine, managed at the end of the index: made once,
   * and kept across every drawing of the index. Its head is here from the
   * first; its body (./manage) is fetched the first time it is opened.
   */
  const manageAt = el("section", { class: "gv-manage", "aria-labelledby": "gv-manage-h", "data-testid": "manage" }, MANAGE_HEAD);
  if (withManage) $<HTMLElement>(".gv-list").append(manageAt);
  const manageToggle = manageAt.querySelector<HTMLButtonElement>(".gv-disclose")!;
  /*
   * What is kept across apps, above the apps on this machine, and the bar a
   * find's chosen results get: each made once and kept across drawings of
   * the index, their bodies drawn by ./kept once it is fetched.
   */
  const keptAt = el("section", { class: "gv-kept", "aria-labelledby": "gv-kept-h", "data-testid": "kept", hidden: "" }, `<h3 id="gv-kept-h">Kept across apps</h3>`);
  if (withKept) $<HTMLElement>(".gv-list").insertBefore(keptAt, withManage ? manageAt : null);
  const cleanupAt = el("div", { class: "gv-cleanup-at" });
  const keptStatus = $<HTMLElement>(".gv-kept-said");
  /** The results chosen in a find, by their record's whole name. */
  const chosenHits = new Map<string, ChosenHit>();
  let kept: Promise<KeptPanel | null> | null = null;
  const keptPanel = (): Promise<KeptPanel | null> =>
    (kept ??= !withKept ? Promise.resolve(null) : import("./kept.js").then(
      ({ mountKept }) =>
        destroyed
          ? null
          : mountKept(keptAt, {
              client,
              status: keptStatus,
              find: (query) => {
                input.value = query;
                find(query);
              },
              apps: () => (description?.apps ?? []).filter(readable).map((one) => ({ address: one.app.address, name: nameOf(one) })),
              made: () => void reload(),
            }),
      () => null,
    ));
  const chooseChanged = () => {
    const chosenNow = [...chosenHits.values()];
    void keptPanel().then((panel) => panel?.cleanup(cleanupAt, chosenNow, () => {
      chosenHits.clear();
      chooseChanged();
      render();
    }));
  };
  let manage: Promise<Manage | null> | null = null;
  const manageBody = (): Promise<Manage | null> =>
    (manage ??= !withManage ? Promise.resolve(null) : import("./manage.js").then(
      ({ mountManage }) => (destroyed ? null : mountManage(manageAt, { client, changed: () => reload(), byFolder: () => byFolder })),
      () => null,
    ));
  async function openManage(open: boolean, focus: boolean): Promise<void> {
    manageToggle.setAttribute("aria-expanded", String(open));
    const body = await manageBody();
    if (open) body?.show(focus);
    else body?.hide();
  }
  manageToggle.addEventListener("click", () => void openManage(manageToggle.getAttribute("aria-expanded") !== "true", true));

  const appOf = (address: AppAddress | undefined): DescribedApp | undefined => description?.apps.find((one) => one.app.address === address);
  /** An app's name as the page shows it: its folder's, when the switch says so and the hub said one. */
  const folderOf = (app: DescribedApp | undefined): string | undefined => (byFolder && app?.host.kind === "local" && app.host.folder ? app.host.folder : undefined);
  /** The folder a host other than the local hub files an app in: it groups the app under its space, never renames it. */
  const hostFolderOf = (app: DescribedApp): string | undefined => (app.host.kind === "cloud" && app.host.folder ? app.host.folder : undefined);
  const nameOf = (app: DescribedApp): string => folderOf(app) ?? app.app.name;
  const nameAt = (address: AppAddress, said: string): string => folderOf(appOf(address)) ?? said;
  /** The names the drawing labels apps by, made once for each description and switch, not on every frame. */
  let namesMade: { readonly of: UniverseDescription | null; readonly byFolder: boolean; readonly names: ReadonlyMap<AppAddress, string> | null } | null = null;
  const names = (): ReadonlyMap<AppAddress, string> | null => {
    if (namesMade?.of !== description || namesMade.byFolder !== byFolder) {
      const made = byFolder && description ? new Map(description.apps.flatMap((one) => { const folder = folderOf(one); return folder ? [[one.app.address, folder] as const] : []; })) : null;
      namesMade = { of: description, byFolder, names: made };
    }
    return namesMade.names;
  };

  /** Every line the universe has a reason for, said by the names the page shows: made once for each description and switch. */
  let linesMade: { readonly of: UniverseDescription | null; readonly names: ReadonlyMap<AppAddress, string> | null; readonly lines: readonly Connection[] } | null = null;
  const lines = (): readonly Connection[] => {
    const named = names();
    if (linesMade?.of !== description || linesMade.names !== named) linesMade = { of: description, names: named, lines: description ? connectionsOf(description, named) : [] };
    return linesMade.lines;
  };
  /** A line named by its two apps, as the page names them. */
  const lineName = (line: Connection): string => `${nameAt(line.a, appOf(line.a)?.app.name ?? line.a)} and ${nameAt(line.b, appOf(line.b)?.app.name ?? line.b)}`;
  const lineOf = (key: string | undefined): Connection | undefined => (key ? lines().find((one) => one.key === key) : undefined);
  /** Lights the lines between these apps in the drawing, or none. */
  const light = (apps: readonly AppAddress[] | null) => {
    if ((lit ?? []).join(" ") === (apps ?? []).join(" ")) return;
    lit = apps;
    space?.changed();
  };
  /** What lit the lines, so a row drawn again under the pointer does not leave them lit. */
  let litFrom: HTMLElement | null = null;
  const lights = (node: HTMLElement, apps: readonly AppAddress[]) => {
    const on = () => {
      litFrom = node;
      light(apps);
    };
    const off = () => {
      if (litFrom === node) litFrom = null;
      light(null);
    };
    node.addEventListener("pointerenter", on);
    node.addEventListener("focus", on);
    node.addEventListener("pointerleave", off);
    node.addEventListener("blur", off);
  };

  function showByFolder(): void {
    byFolderSwitch.setAttribute("aria-checked", String(byFolder));
    shell.dataset["names"] = byFolder ? "folder" : "name";
  }
  showByFolder();
  byFolderSwitch.addEventListener("click", () => {
    byFolder = !byFolder;
    rememberByFolder(byFolder);
    showByFolder();
    update();
    void manage?.then((body) => body?.redraw());
  });
  const readable = (app: DescribedApp) => app.state === "ready" || app.state === "seed-only";
  const recordsIn = (app: DescribedApp) => Object.values(app.facts?.counts ?? {}).reduce((sum, n) => sum + n, 0);
  /** Whether an app's count of records is a floor: a kind's count was cut at its budget (`AppFacts.atLeast`). */
  const cutIn = (app: DescribedApp) => (app.facts?.atLeast?.length ?? 0) > 0;
  /** A count in words: "1,204", or "at least 2,000" where it was cut. */
  const countWords = (n: number, cut: boolean) => `${cut ? "at least " : ""}${n.toLocaleString("en-US")}`;
  const recordsSaid = (app: DescribedApp) => countWords(recordsIn(app), cutIn(app));
  const changedOf = (app: DescribedApp) => app.facts?.changed ?? app.changed;
  const terms = () => (search ? termsOf(search.query).filter((term) => !/^[a-z][\w-]*(?:>=|<=|[:=<>])/i.test(term)) : []);
  const highlight = (text: string) => {
    const words = terms().filter((term) => term.length > 1);
    if (words.length === 0) return esc(text);
    // Split the text as written, then escape each piece: a term never matches inside an escaped character.
    return text
      .split(new RegExp(`(${words.map(reEsc).join("|")})`, "gi"))
      .map((piece, i) => (i % 2 === 1 ? `<mark>${esc(piece)}</mark>` : esc(piece)))
      .join("");
  };
  const matches = (): Map<AppAddress, number> | null => (search ? new Map(search.groups.map((group) => [group.app.address, group.total])) : null);

  /** The url of a record of an app's cloud: where its kind's records are under the app, then its id. */
  const recordUrl = (app: DescribedApp, cloud: AppCloud, point: AppCloud["points"][number]) => {
    const kind = cloud.kinds[point.k];
    const base = app.app.url.endsWith("/") ? app.app.url.slice(0, -1) : app.app.url;
    return `${base}${kind?.records ?? `/${encodeURIComponent(kind?.kind ?? "")}`}/${encodeURIComponent(point.id)}`;
  };

  /* ── asking ───────────────────────────────────────────────────────── */

  /** The clouds being asked, so one asked twice is waited for once. */
  const askingClouds = new Map<AppAddress, Promise<void>>();
  function askCloud(address: AppAddress): Promise<void> {
    const app = appOf(address);
    const had = clouds.get(address);
    // A cloud asked, or come, is not asked again; one refused or slow is, the next time it is chosen or approached.
    if (had === "asking") return askingClouds.get(address) ?? Promise.resolve();
    if (!app || !readable(app) || (had && "points" in had)) return Promise.resolve();
    clouds.set(address, "asking");
    const asked = client.cloud(address).then(
      (answer) => {
        clouds.set(address, answer);
        askingClouds.delete(address);
        if (destroyed || gathering) return;
        render();
        space?.changed();
      },
      () => {
        clouds.set(address, { refused: "Its records could not be read." });
        askingClouds.delete(address);
        if (destroyed || gathering) return;
        render();
      },
    );
    askingClouds.set(address, asked);
    return asked;
  }

  /**
   * WHAT CHANGED LATELY, FOR THE FIRST VIEW: the records of the apps changed
   * most lately are asked for, waited for a moment at most, and the newest
   * of them kept for the index to name. The drawing shows the same apps'
   * records where they stand.
   */
  async function gatherLately(): Promise<void> {
    if (!description) return;
    const recent = description.apps
      .filter((one) => readable(one) && !one.refused && changedOf(one))
      .sort((a, b) => (changedOf(b) ?? "").localeCompare(changedOf(a) ?? "") || a.app.address.localeCompare(b.app.address))
      .slice(0, LATELY_APPS);
    if (recent.length === 0) return;
    let waited: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.all(recent.map((one) => askCloud(one.app.address))), new Promise<void>((done) => (waited = setTimeout(done, LATELY_WAIT_MS)))]);
    clearTimeout(waited);
    lately = recent
      .flatMap((app) => {
        const cloud = clouds.get(app.app.address);
        if (!cloud || typeof cloud !== "object" || !("points" in cloud)) return [];
        return cloud.points.flatMap((point) => (point.at ? [{ app, label: point.label, kind: cloud.kinds[point.k]?.kind ?? "", at: point.at, url: recordUrl(app, cloud, point) }] : []));
      })
      .sort((a, b) => b.at.localeCompare(a.at) || a.url.localeCompare(b.url))
      .slice(0, LATELY_RECORDS);
  }

  /** Where describing stopped before every app had its facts: the cursor a press on "Count the rest" asks on from. */
  let describeNext: string | undefined;
  /** Each describe made, counted: one begun later (a reload) supersedes every one before it, which then commits nothing. */
  let describing = 0;
  /** Whether describe calls are out: "Count the rest" is offered only once none are. */
  let following = false;
  /** What this visit's answers said the apps share, and where to start: what was kept from before is said only until they have. */
  let freshOverlap: UniverseDescription["overlap"] = [];
  let freshStarts: UniverseDescription["starts"] = [];
  /** The apps this visit's answers have counted: a page that counts none of the others adds nothing. */
  const countedNow = new Set<AppAddress>();

  /** Two descriptions' overlaps and starting points, each said once: every page says those of the apps it asked. */
  const unionBy = <T>(a: readonly T[], b: readonly T[], key: (one: T) => string): T[] => {
    const seen = new Set(a.map(key));
    return [...a, ...b.filter((one) => !seen.has(key(one)))];
  };
  const overlapKey = (one: UniverseDescription["overlap"][number]) => one.apps.join(" ");
  const startKey = (one: UniverseDescription["starts"][number]) => `${one.about} ${one.apps.join(" ")}`;

  /**
   * THE HOST'S ANSWER OVER WHAT WAS DRAWN: its apps are the apps (one gone
   * is taken away, a new one added), each with its own shape; an app it has
   * not counted yet keeps the counts drawn before until its own come; and
   * what apps share is the answer's, with what was drawn before for the
   * apps still here, until the whole universe is described.
   */
  function reconcile(answer: UniverseDescription, before: UniverseDescription | null): UniverseDescription {
    const had = new Map((before?.apps ?? []).map((one) => [one.app.address, one]));
    const here = new Set(answer.apps.map((one) => one.app.address));
    const still = <T extends { readonly apps: readonly AppAddress[] }>(one: T) => one.apps.every((address) => here.has(address));
    return {
      ...answer,
      apps: answer.apps.map((one) => {
        if (one.facts || one.refused) return one;
        const kept = had.get(one.app.address)?.facts;
        if (!kept) return one;
        // Facts kept from before only of kinds the seat still sees there: a kind hidden since is said nothing of, nor lights the app.
        const seen = new Set((one.shape?.kinds ?? []).map((kind) => kind.kind));
        const changedByKind = Object.fromEntries(Object.entries(kept.changedByKind ?? {}).filter(([kind]) => seen.has(kind)));
        const changed = Object.values(changedByKind).filter((at): at is string => typeof at === "string").sort().at(-1);
        const { changed: _was, atLeast: _cut, ...rest } = kept;
        const atLeast = (kept.atLeast ?? []).filter((kind) => seen.has(kind));
        return {
          ...one,
          facts: {
            ...rest,
            seen: (kept.seen ?? []).filter((kind) => seen.has(kind)),
            counts: Object.fromEntries(Object.entries(kept.counts ?? {}).filter(([kind]) => seen.has(kind))),
            changedByKind,
            ...(changed ? { changed } : {}),
            ...(atLeast.length > 0 ? { atLeast } : {}),
          },
        };
      }),
      overlap: unionBy(answer.overlap, (before?.overlap ?? []).filter(still), overlapKey),
      starts: unionBy(answer.starts, (before?.starts ?? []).filter(still), startKey),
    };
  }

  /**
   * The universe laid out for what is described now. The drawing is handed
   * a new layout only when something moved, and slides what it drew to it.
   */
  function arrange(): void {
    if (!description) return;
    const next = universeLayout(description, { today: today() });
    if (layout && samePlaces(layout, next)) {
      layout = next;
      return;
    }
    const first = layout === null;
    layout = next;
    layouts++;
    if (!first) space?.relayout(next);
  }

  /**
   * The apps whose facts were not asked yet are asked next, following
   * `after`, at most `calls` more calls: each answer's facts are folded into
   * the drawn page as it arrives (a count fills in its row; no row moves).
   * It stops early when a page adds no facts (a host that keeps answering
   * with its slow apps) or a later describe supersedes this one. Once it
   * stops the universe is laid out again, once, and kept for next time.
   */
  async function follow(mine: number, from: string | undefined, calls: number): Promise<void> {
    let next = from;
    following = true;
    for (let more = 0; next && more < calls; more++) {
      const page: UniverseDescription | Refused = await client.describe({ after: next });
      if (destroyed || mine !== describing || !description) return;
      if ("refused" in page) {
        // The hub not reached or failing: what is drawn stays, and the rest is asked another time.
        if (isPassing(page)) break;
        refuse(page.refused);
        return;
      }
      const facts = new Map(page.apps.filter((one) => one.facts).map((one) => [one.app.address, one.facts!]));
      const added = [...facts.keys()].some((address) => !countedNow.has(address));
      for (const address of facts.keys()) countedNow.add(address);
      freshOverlap = unionBy(freshOverlap, page.overlap, overlapKey);
      freshStarts = unionBy(freshStarts, page.starts, startKey);
      description = {
        ...description,
        apps: description.apps.map((one) => (facts.has(one.app.address) ? { ...one, facts: facts.get(one.app.address)! } : one)),
        overlap: unionBy(freshOverlap, description.overlap, overlapKey),
        starts: unionBy(freshStarts, description.starts, startKey),
      };
      next = page.next;
      render();
      // A page that counted nothing new would be asked again for nothing: what is left is said, with a press to ask on.
      if (!added) break;
    }
    following = false;
    describeNext = next;
    whole = !next;
    // Described whole: what was kept from before gives way to what this visit's answers said.
    if (whole && description) description = { ...description, overlap: freshOverlap, starts: freshStarts };
    arrange();
    render();
    space?.changed();
    /*
     * Kept for next time: only what this visit's answers said, so a fact,
     * a kind or a relation the host no longer says is never kept again.
     */
    if (remember && description) {
      const counted = description.apps.map((one) => (one.facts && !countedNow.has(one.app.address) ? { ...one, facts: undefined } : one));
      rememberUniverse(remember, { ...description, apps: counted, overlap: freshOverlap, starts: freshStarts }, today());
    }
  }

  /** A seat the host refuses is shown nothing of what was kept for it, and nothing is kept. */
  function refuse(why: string): void {
    refused = why;
    following = false;
    if (remember) forgetUniverse(remember);
    description = null;
    layout = null;
    chosen = {};
    finding?.abort();
    finding = null;
    search = null;
    clouds.clear();
    lately = [];
    lit = null;
    litFrom = null;
    space?.destroy();
    space = null;
    stage.setAttribute("aria-hidden", "true");
    delete shell.dataset["space"];
    render();
  }

  /** The first describe: drawn at once over what was drawn before, and the rest followed without holding anything. */
  async function describe(): Promise<void> {
    const mine = ++describing;
    whole = false;
    // Held from the first ask: Count the rest waits for this describe's own follow.
    following = true;
    let answer: UniverseDescription | Refused;
    try {
      answer = await client.describe();
    } catch (error) {
      if (mine === describing) following = false;
      throw error;
    }
    if (destroyed || mine !== describing) return;
    if ("refused" in answer) {
      // The hub not reached or failing, with a universe drawn from what was kept: it stays drawn, kept, and said to be partly described.
      if (isPassing(answer) && description) {
        following = false;
        render();
        return;
      }
      refuse(answer.refused);
      return;
    }
    refused = null;
    freshOverlap = [...answer.overlap];
    freshStarts = [...answer.starts];
    countedNow.clear();
    for (const one of answer.apps) if (one.facts) countedNow.add(one.app.address);
    description = reconcile(answer, description);
    // What is left to count is said once following stops, not while it goes on.
    describeNext = undefined;
    arrange();
    following = !!answer.next;
    void follow(mine, answer.next, describeCalls);
  }

  /** "Count the rest": describing goes on from where it stopped, as many calls again; a reload meanwhile supersedes it. */
  async function countTheRest(): Promise<void> {
    if (!description || !describeNext || following) return;
    following = true;
    render();
    await follow(describing, describeNext, Math.max(1, describeCalls));
  }

  /**
   * The apps registered changed (added, removed, another checkout made
   * current): the universe is described again, and the drawing slides what
   * it drew to the new layout, adding and taking away apps in place.
   */
  async function reload(): Promise<void> {
    await describe();
    if (destroyed) return;
    for (const [address, cloud] of clouds) if (cloud !== "asking") clouds.delete(address);
    if (chosen.app && !appOf(chosen.app)) chosen = {};
    else if (chosen.space && !(description?.apps ?? []).some((one) => one.app.space === chosen.space)) chosen = {};
    else if (chosen.line && !lineOf(chosen.line)) chosen = {};
    // What changed lately names only apps still here.
    lately = lately.filter((one) => appOf(one.app.app.address));
    render();
    space?.changed();
    // Drawn again after a refusal, the drawing comes back too.
    if (!space && description) await mountDrawing();
  }

  function find(query: string, cursor?: string): void {
    finding?.abort();
    const trimmed = query.trim();
    if (!trimmed) {
      finding = null;
      search = null;
      update();
      return;
    }
    const control = new AbortController();
    finding = control;
    const carried = cursor && search && search.query === trimmed ? search : null;
    const now: Search = carried ? { ...carried, slow: [], refused: [], done: false } : { query: trimmed, groups: [], slow: [], refused: [], done: false };
    search = now;
    update();
    void (async () => {
      for await (const event of client.find(trimmed, { ...(cursor ? { cursor } : {}), signal: control.signal })) {
        if (control.signal.aborted || search !== now) return;
        if (event.type === "app") {
          now.groups = [...now.groups.filter((group) => group.app.address !== event.group.app.address), event.group];
        } else if (event.type === "slow") now.slow.push(event);
        else if (event.type === "refused") now.refused.push(event);
        else if (event.type === "call-refused") {
          now.callRefused = event.refused.refused;
          now.done = true;
        } else if (event.type === "done") {
          now.answer = event.answer;
          now.done = true;
          if (event.answer.next) now.next = event.answer.next;
          else delete now.next;
          // The batch's groups are the whole of this call; what came before from a cursor stays.
          for (const group of event.answer.groups) if (!now.groups.some((one) => one.app.address === group.app.address)) now.groups.push(group);
        }
        update();
      }
      if (search === now && !now.done) {
        now.done = true;
        update();
      }
    })();
  }

  /* ── choosing ─────────────────────────────────────────────────────── */

  function choose(next: Chosen, how: { readonly move?: boolean; readonly focus?: "detail" | "keep" } = {}): void {
    chosen = next;
    lit = null;
    if (next.app) void askCloud(next.app);
    update(how.focus === "detail" ? "detail" : undefined);
    if (how.move !== false) space?.frame(chosen);
  }

  /** One step back along the breadcrumb: a record to its app, an app to its space, a space to everything. */
  function back(): boolean {
    // A line chosen from an app steps back to that app; one chosen in the drawing, to everything.
    if (chosen.line) choose(chosen.app ? { space: chosen.space!, app: chosen.app } : {});
    else if (chosen.record) choose({ space: chosen.space!, app: chosen.app! });
    else if (chosen.app) choose({ space: chosen.space! });
    else if (chosen.space) choose({});
    else return false;
    return true;
  }

  function clearSearch(): void {
    input.value = "";
    find("");
  }

  /* ── drawing the page ─────────────────────────────────────────────── */

  let focusAfter: string | undefined;

  function update(focus?: "detail"): void {
    if (focus === "detail") focusAfter = "detail-heading";
    render();
    space?.changed();
  }

  /** Renders the page from the state, keeping the keyboard where it was: on the same control, or where it was sent. */
  function render(): void {
    if (destroyed) return;
    const active = document.activeElement as HTMLElement | null;
    const key = active && shell.contains(active) ? active.dataset["key"] : undefined;
    shell.classList.toggle("searching", search !== null);
    shell.classList.toggle("chosen", chosen.app !== undefined || chosen.space !== undefined || chosen.line !== undefined);
    // Ready once the universe is described whole and the first view gathered: the page settles in once.
    shell.dataset["graverse"] = description && layout && !gathering ? "ready" : refused ? "refused" : "loading";
    shell.dataset["layouts"] = String(layouts);
    if (drawnFrom) shell.dataset["drawnFrom"] = drawnFrom;
    shell.dataset["described"] = whole ? "whole" : "partly";
    manageAt.hidden = search !== null || description === null;
    keptAt.classList.toggle("gv-away", search !== null);
    // Offered only when some app has a folder to be shown by: a switch that would change nothing is not shown.
    byFolderSwitch.parentElement!.hidden = !(description?.apps ?? []).some((one) => one.host.kind === "local" && !!one.host.folder);
    renderCrumbs();
    renderPill();
    renderList();
    renderDetail();
    const want = focusAfter;
    focusAfter = undefined;
    const find = (name: string | undefined) => (name ? shell.querySelector<HTMLElement>(`[data-key="${CSS.escape(name)}"]`) : null);
    if (want) {
      const target = find(want);
      if (target) target.focus();
      else if (active && !active.isConnected) input.focus();
    } else if (active && !active.isConnected) (find(key) ?? input).focus();
    // A row that lit lines and is gone (drawn again, so never left) leaves them dark; one given the keyboard again above has lit them itself.
    if (litFrom && !litFrom.isConnected) {
      litFrom = null;
      light(null);
    }
  }

  function renderCrumbs(): void {
    const parts: { label: string; to: Chosen | null }[] = [{ label: "Everything", to: {} }];
    const app = appOf(chosen.app);
    if (chosen.space) parts.push({ label: chosen.space, to: { space: chosen.space } });
    if (app) parts.push({ label: nameOf(app), to: { space: app.app.space, app: app.app.address } });
    if (chosen.record) parts.push({ label: chosen.record.label, to: null });
    const line = lineOf(chosen.line);
    if (line) parts.push({ label: lineName(line), to: null });
    crumbs.innerHTML = "";
    const ol = el("ol");
    parts.forEach((part, i) => {
      const li = el("li");
      const last = i === parts.length - 1;
      const button = el("button", { type: "button", "data-key": `crumb:${i}`, ...(last ? { "aria-current": "location" } : {}) });
      button.textContent = part.label;
      if (!last && part.to) button.addEventListener("click", () => choose(part.to!, { focus: "detail" }));
      li.append(button);
      ol.append(li);
    });
    crumbs.append(ol);
  }

  function renderPill(): void {
    pill.hidden = search === null;
    if (!search) {
      pill.innerHTML = "";
      return;
    }
    pill.innerHTML = `<span>Showing what matches <b>${esc(search.query)}</b></span>`;
    const clear = el("button", { type: "button", "data-key": "pill-clear" });
    clear.textContent = "Clear";
    clear.addEventListener("click", () => {
      focusAfter = "find";
      clearSearch();
    });
    pill.append(clear);
  }

  const row = (key: string, html: string, onPress: () => void, extra = "") => {
    const button = el("button", { type: "button", class: `gv-row ${extra}`.trim(), "data-key": key }, html);
    button.addEventListener("click", onPress);
    return button;
  };
  const heading = (text: string) => el("h3", {}, esc(text));

  function renderList(): void {
    list.innerHTML = "";
    if (refused) {
      list.append(el("p", { class: "gv-said" }, esc(refused)));
      return;
    }
    if (!description || gathering) {
      list.append(options.words?.loading ? el("p", { class: "gv-said" }, esc(options.words.loading)) : el("p", { class: "gv-said" }, "Asking the hub for every app…"));
      return;
    }
    if (search) return renderFound(search);
    if (description.apps.length === 0) {
      if (options.words?.empty) {
        list.append(el("p", { class: "gv-said" }, esc(options.words.empty)));
        return;
      }
      list.append(el("p", { class: "gv-said" }, "No apps are registered yet. Add a folder or find the apps on this machine below, run <code>graview hub add &lt;folder&gt;</code>, or choose Register with local hub in an app's menu."));
      return;
    }
    // What changed lately, first: the newest records of the apps changed most lately, each opening where it is.
    // While they are asked their place is held, so the spaces below do not move when they come.
    if (!chosen.space && latelyAsked) {
      list.append(heading("Changed lately"));
      const held = el("ul", { "data-testid": "lately", "aria-busy": "true", class: "gv-held" });
      for (let i = 0; i < LATELY_RECORDS; i++) held.append(el("li", { "aria-hidden": "true" }));
      list.append(held);
    } else if (!chosen.space && lately.length > 0) {
      list.append(heading("Changed lately"));
      const ul = el("ul", { "data-testid": "lately" });
      for (const one of lately) {
        const li = el("li");
        li.append(
          el(
            "a",
            { class: "gv-hit gv-lately", href: one.url, "data-key": `lately:${one.url}` },
            `<span class="l1"><span class="l">${esc(one.label)}</span><span class="n">${esc(nounOf(one.app.shape, one.kind))}</span></span><span class="gv-why"><i>${esc(nameOf(one.app))}</i>${esc(agoWords(one.at, today()))}</span>`,
          ),
        );
        ul.append(li);
      }
      list.append(ul);
    }
    // Where to start, once: what the universe says asks for attention.
    if (!chosen.space && description.starts.length > 0) {
      list.append(heading("Worth a look"));
      const ul = el("ul");
      description.starts.slice(0, 5).forEach((start, i) => {
        const li = el("li");
        const button = el("button", { type: "button", class: "gv-note", "data-key": `start:${i}` }, esc(start.said));
        const first = appOf(start.apps[0]);
        // Pointed at or focused, it lights the lines between the apps it names; two apps that hold the same records open as their line.
        const between = connectionsLitBy(lines(), start.apps);
        if (between.length > 0) lights(button, start.apps);
        const line = start.apps.length === 2 && between.length === 1 ? between[0] : undefined;
        button.addEventListener("click", () => (line ? choose({ line: line.key }, { focus: "detail" }) : first && choose({ space: first.app.space, app: first.app.address }, { focus: "detail" })));
        li.append(button);
        ul.append(li);
      });
      list.append(ul);
    }
    list.append(heading("Spaces, most recent first"));
    const ul = el("ul");
    const spaces = [...new Set(description.apps.map((one) => one.app.space))];
    // Each app's place is fixed the first time it is listed: a count or a date that comes later moves no row.
    for (const one of description.apps) if (!orderAt.has(one.app.address)) orderAt.set(one.app.address, changedOf(one) ?? "");
    const orderOf = (one: DescribedApp) => orderAt.get(one.app.address) ?? "";
    const latest = (space: string) => description!.apps.filter((one) => one.app.space === space).reduce((most, one) => (orderOf(one) > most ? orderOf(one) : most), "");
    const latestSaid = (space: string) => description!.apps.filter((one) => one.app.space === space).reduce((most, one) => ((changedOf(one) ?? "") > most ? (changedOf(one) ?? "") : most), "");
    spaces.sort((a, b) => latest(b).localeCompare(latest(a)) || a.localeCompare(b));
    for (const name of spaces) {
      const apps = description.apps.filter((one) => one.app.space === name).sort((a, b) => orderOf(b).localeCompare(orderOf(a)) || nameOf(a).localeCompare(nameOf(b)) || a.app.address.localeCompare(b.app.address));
      const li = el("li");
      const when = latestSaid(name);
      li.append(row(`space:${name}`, `<span class="t">${esc(name)}</span><span class="n">${when ? esc(agoWords(when, today())) : ""}</span>`, () => choose({ space: name }, { focus: "detail" }), `space${chosen.space === name && !chosen.app ? " on" : ""}`));
      const inner = el("ul");
      // A host's folders group its apps under their space: the apps in none first, then each folder by its name.
      const folders = new Map<string, DescribedApp[]>();
      for (const app of apps) {
        const folder = hostFolderOf(app);
        if (folder) (folders.get(folder) ?? folders.set(folder, []).get(folder)!).push(app);
      }
      const appItem = (app: DescribedApp) => {
        const item = el("li");
        const sub = readable(app) ? (app.facts ? recordsSaid(app) : "") : "cannot be read";
        item.append(
          row(
            `app:${app.app.address}`,
            `<span class="t">${esc(nameOf(app))}</span><span class="n">${esc(sub)}</span>`,
            () => choose({ space: app.app.space, app: app.app.address }, { focus: "detail" }),
            `app${chosen.app === app.app.address ? " on" : ""}${readable(app) ? "" : " dark"}${hostFolderOf(app) ? " in-folder" : ""}`,
          ),
        );
        return item;
      };
      for (const app of apps) if (!hostFolderOf(app)) inner.append(appItem(app));
      for (const folder of [...folders.keys()].sort((a, b) => a.localeCompare(b))) {
        const at = el("li", { class: "gv-folder", "data-testid": "folder" });
        const named = el("span", { class: "gv-folder-name" });
        named.textContent = folder;
        const within = el("ul", { "aria-label": folder });
        for (const app of folders.get(folder)!) within.append(appItem(app));
        at.append(named, within);
        inner.append(at);
      }
      li.append(inner);
      ul.append(li);
    }
    list.append(ul);
    // Describing stopped before every app had its counts: said, with a press that asks on.
    const uncounted = layout && describeNext ? description.apps.filter((one) => readable(one) && !countedNow.has(one.app.address) && !one.refused).length : 0;
    if (uncounted > 0) {
      list.append(el("p", { class: "gv-said", "data-testid": "uncounted" }, `${esc(counted(uncounted, "app"))} not counted yet.`));
      // While counts are asked the press stays where it is, saying so, so the keyboard is not thrown off it.
      const more = el("button", { type: "button", class: "gv-act", "data-key": "count-the-rest", "data-testid": "count-the-rest", ...(following ? { "aria-disabled": "true" } : {}) }, following ? "Counting…" : "Count the rest");
      more.addEventListener("click", () => void countTheRest());
      list.append(more);
    }
  }

  function renderFound(now: Search): void {
    const total = now.groups.reduce((sum, group) => sum + group.total, 0);
    const apps = now.groups.filter((group) => group.total > 0).sort((a, b) => b.total - a.total || nameAt(a.app.address, a.app.name).localeCompare(nameAt(b.app.address, b.app.name)));
    list.append(el("p", { class: "gv-count", "data-testid": "found-count" }, `<b>${total.toLocaleString("en-US")}</b> ${total === 1 ? "match" : "matches"}${total ? ` in ${counted(apps.length, "app")}` : ""}${now.done ? "" : " so far"}`));
    // Each term, to take away; and every term at once.
    const chips = el("div", { class: "gv-chips" });
    const tokens = termsOf(now.query);
    tokens.forEach((token, i) => {
      const chip = el("button", { type: "button", class: "gv-chip", "data-key": `chip:${i}`, "aria-label": `Take away ${token}` }, `${esc(token)} <span aria-hidden="true">×</span>`);
      chip.addEventListener("click", () => {
        input.value = withoutTerm(now.query, i);
        focusAfter = "find";
        find(input.value);
      });
      chips.append(chip);
    });
    // One term is the pill's to clear; several are each taken away here.
    if (tokens.length > 1) list.append(chips);
    if (withKept) {
      const save = el("button", { type: "button", class: "gv-act", "data-key": "save-search", "data-testid": "save-search" }, "Save this search");
      save.addEventListener("click", () => void keptPanel().then((panel) => panel?.saveSearch(now.query)));
      list.append(save, cleanupAt);
    }
    if (now.callRefused) {
      list.append(el("p", { class: "gv-said" }, esc(now.callRefused)));
      return;
    }
    if (now.done && total === 0 && now.slow.length === 0) {
      list.append(el("p", { class: "gv-said" }, `Nothing matches. Find reads every field of every app you can see. You can also write <code>kind:person</code>, <code>app:pricing</code>, <code>space:neumo</code> or a field, such as <code>status=open</code> or <code>price&gt;10</code>.`));
    }
    for (const group of apps) {
      const app = appOf(group.app.address);
      const header = el("button", { type: "button", class: "gv-group", "data-key": `group:${group.app.address}` }, `<span>${esc(nameAt(group.app.address, group.app.name))}</span><span class="n">${group.total.toLocaleString("en-US")}</span>`);
      header.addEventListener("click", () => choose({ space: group.app.space, app: group.app.address }, { focus: "detail" }));
      list.append(header);
      const ul = el("ul");
      for (const hit of group.hits) ul.append(hitItem(hit, app, group));
      list.append(ul);
      if (group.total > group.hits.length) list.append(el("p", { class: "gv-said" }, `${(group.total - group.hits.length).toLocaleString("en-US")} more in ${esc(nameAt(group.app.address, group.app.name))}: add a word or a field to narrow it.`));
      if (group.more) list.append(el("p", { class: "gv-said" }, esc(group.more)));
    }
    if (now.slow.length > 0 || now.refused.length > 0) {
      list.append(heading("Not answered"));
      const ul = el("ul");
      for (const one of now.slow) ul.append(el("li", { class: "gv-said" }, `${esc(nameAt(one.address, one.name))} was slow to answer.`));
      for (const one of now.refused) ul.append(el("li", { class: "gv-said" }, `${esc(nameAt(one.address, one.name))}: ${esc(one.said)}`));
      list.append(ul);
    }
    if (now.done && now.next) {
      const again = el("button", { type: "button", class: "gv-ask", "data-key": "ask-again" }, "Ask again");
      again.addEventListener("click", () => find(now.query, now.next));
      list.append(again);
    }
  }

  function hitItem(hit: UniverseHit, app: DescribedApp | undefined, group: EverywhereGroup): HTMLElement {
    const li = el("li", { class: "gv-hit-at" });
    const noun = nounOf(app?.shape, hit.kind);
    const why = hit.why
      .filter((one) => one.field !== "label" && one.fragment)
      .slice(0, 3)
      .map((one) => `<span class="gv-why"><i>${esc(one.reading)}</i>${highlight(one.fragment)}</span>`)
      .join("");
    const link = el("a", { class: "gv-hit", href: hit.url, "data-key": `hit:${hit.url}` }, `<span class="l1"><span class="l">${highlight(hit.label)}</span><span class="n">${esc(noun)}</span></span>${why}`);
    // Kept, or chosen for a change across apps: the record named whole, as the Graverse keeps it.
    li.append(link);
    if (!withKept) return li;
    const one: ChosenHit = { address: group.app.address, app: nameAt(group.app.address, group.app.name), kind: hit.kind, id: hit.id, label: hit.label };
    const whole = `${one.address}/${one.kind}:${one.id}`;
    const acts = el("span", { class: "gv-hit-acts" });
    const keep = el("button", { type: "button", class: "gv-act", "data-key": `bookmark:${whole}`, "data-testid": "bookmark", "aria-label": `Bookmark ${hit.label}` }, "Bookmark");
    keep.addEventListener("click", () => void keptPanel().then((panel) => panel?.bookmark(one)));
    const choose = el("input", { type: "checkbox", "data-key": `choose:${whole}`, "data-testid": "choose", "aria-label": `Choose ${hit.label}` });
    choose.checked = chosenHits.has(whole);
    choose.addEventListener("change", () => {
      if (choose.checked) chosenHits.set(whole, one);
      else chosenHits.delete(whole);
      chooseChanged();
    });
    const label = el("label", { class: "gv-choose" });
    label.append(choose, " Choose");
    acts.append(keep, label);
    li.append(acts);
    return li;
  }

  function renderDetail(): void {
    const app = appOf(chosen.app);
    const line = lineOf(chosen.line);
    detail.hidden = !chosen.space && !app && !line;
    if (detail.hidden) {
      detail.innerHTML = "";
      return;
    }
    const h2 = (text: string) => `<h2 tabindex="-1" data-key="detail-heading">${esc(text)}</h2>`;
    /*
     * A LINE CHOSEN (Graview HQ feature:f-graverse-legible): what it joins,
     * every reason it is drawn, each app to open, and a find that lays their
     * records of a kind both keep side by side.
     */
    if (line) {
      detail.innerHTML = `<div class="gv-over">Connection</div>${h2(lineName(line))}`;
      const why = el("ul", { class: "gv-reasons", "data-testid": "line-reasons" });
      for (const reason of line.reasons) why.append(el("li", {}, `${esc(reason.said)}.`));
      detail.append(why);
      const acts = el("div", { class: "gv-line-acts" });
      for (const end of [line.a, line.b]) {
        const one = appOf(end);
        if (!one || !readable(one) || one.refused) continue;
        const open = el("a", { class: "gv-open", href: one.app.url, "data-key": `open:${end}`, "data-testid": "line-open" });
        open.textContent = `Open ${nameOf(one)}`;
        acts.append(open);
      }
      if (line.compare) {
        const compare = el("button", { type: "button", class: "gv-act", "data-key": "compare", "data-testid": "line-compare" });
        compare.textContent = line.compare.said;
        const query = line.compare.query;
        compare.addEventListener("click", () => {
          input.value = query;
          focusAfter = "find";
          find(query);
        });
        acts.append(compare);
      }
      detail.append(acts);
      return;
    }
    if (chosen.record && app) {
      const cloud = clouds.get(app.app.address);
      const record = chosen.record;
      detail.innerHTML = `<div class="gv-over">${esc(nounOf(app.shape, record.kind))} in ${esc(nameOf(app))}</div>${h2(record.label)}${record.at ? `<p>Changed ${esc(agoWords(record.at, today()))}</p>` : ""}`;
      const open = el("a", { class: "gv-open", href: record.url, "data-key": "open" });
      open.textContent = `Open ${record.label}`;
      detail.append(open);
      if (cloud && typeof cloud === "object" && "points" in cloud) {
        const at = cloud.points.findIndex((point) => point.id === record.id);
        const linked = at === -1 ? [] : [...new Set([...cloud.points[at]!.to, ...cloud.points.flatMap((point, i) => (point.to.includes(at) ? [i] : []))])];
        if (linked.length > 0) {
          detail.append(heading(counted(linked.length, "link")));
          const ul = el("ul");
          for (const i of linked.slice(0, 30)) {
            const point = cloud.points[i]!;
            const li = el("li");
            li.append(row(`linked:${point.id}`, `<span class="t">${esc(point.label)}</span><span class="n">${esc(nounOf(app.shape, cloud.kinds[point.k]?.kind ?? ""))}</span>`, () => choose({ space: app.app.space, app: app.app.address, record: recordOf(app, cloud, point) }, { focus: "detail" })));
            ul.append(li);
          }
          detail.append(ul);
        }
      }
      return;
    }
    if (app) {
      const host = app.host;
      const facts: string[] = [];
      if (app.facts) facts.push(`<dt>Records</dt><dd>${recordsSaid(app)}</dd>`);
      const changed = changedOf(app);
      if (changed) facts.push(`<dt>Changed</dt><dd>${esc(agoWords(changed, today()))}</dd>`);
      if (host.kind === "local") {
        const current = host.checkouts.find((one) => one.current);
        if (current?.branch) facts.push(`<dt>Branch</dt><dd>${esc(current.branch)}</dd>`);
        if (host.checkouts.length > 1) facts.push(`<dt>Checkouts</dt><dd>${host.checkouts.length}</dd>`);
        if (host.git && host.git.uncommitted > 0) facts.push(`<dt>Git</dt><dd>${esc(counted(host.git.uncommitted, "uncommitted change"))}</dd>`);
      }
      if (app.facts?.store === "seed-only" && !app.said) facts.push(`<dt>Store</dt><dd>Only a seed</dd>`);
      detail.innerHTML = `<div class="gv-over">App · ${esc(app.app.address)}</div>${h2(nameOf(app))}${app.shape?.description ? `<p>${esc(app.shape.description)}</p>` : ""}${app.said || app.refused ? `<p>${esc(sentence(app.refused ?? app.said ?? ""))}</p>` : ""}${facts.length ? `<dl>${facts.join("")}</dl>` : ""}`;
      if (readable(app) && !app.refused) {
        const open = el("a", { class: "gv-open", href: app.app.url, "data-key": "open" });
        open.textContent = `Open ${nameOf(app)}`;
        detail.append(open);
      }
      // What it is joined to, and why: each a line to choose, lit in the drawing while pointed at or focused.
      const joined = connectionsOfApp(lines(), app.app.address);
      if (joined.length > 0) {
        detail.append(heading("Connected to"));
        const ul = el("ul", { "data-testid": "connections" });
        for (const one of joined) {
          const other = appOf(one.a === app.app.address ? one.b : one.a);
          if (!other) continue;
          const li = el("li");
          const button = row(`line:${one.key}`, `<span class="t">${esc(nameOf(other))}</span><span class="n">${esc(one.reasons[0]!.short)}</span>`, () => choose({ space: app.app.space, app: app.app.address, line: one.key }, { focus: "detail" }), "line");
          button.title = one.said;
          lights(button, [one.a, one.b]);
          li.append(button);
          ul.append(li);
        }
        detail.append(ul);
      }
      const counts = Object.entries(app.facts?.counts ?? {}).filter(([, n]) => n > 0);
      if (counts.length > 0) {
        detail.append(heading("Kinds"));
        const ul = el("ul");
        for (const [kind, n] of counts.sort((a, b) => b[1] - a[1])) ul.append(el("li", { class: "gv-row" }, `<span class="t">${esc(pluralOf(app.shape, kind))}</span><span class="n">${countWords(n, app.facts?.atLeast?.includes(kind) === true)}</span>`));
        detail.append(ul);
      }
      const cloud = clouds.get(app.app.address);
      if (cloud === "asking") detail.append(el("p", {}, "Reading its records…"));
      else if (cloud && "refused" in cloud) detail.append(el("p", {}, esc(cloud.refused)));
      else if (cloud && cloud.points.length > 0) {
        detail.append(heading("Changed lately"));
        const ul = el("ul");
        for (const point of cloud.points.slice(0, 12)) {
          const li = el("li");
          const link = el("a", { class: "gv-row", href: recordUrl(app, cloud, point), "data-key": `record:${point.id}` }, `<span class="t">${esc(point.label)}</span><span class="n">${esc(nounOf(app.shape, cloud.kinds[point.k]?.kind ?? ""))}</span>`);
          li.append(link);
          ul.append(li);
        }
        detail.append(ul);
        if (cloud.beyond > 0) detail.append(el("p", {}, `${cloud.beyond.toLocaleString("en-US")} more not drawn.`));
      }
      return;
    }
    // A space: its apps.
    const apps = (description?.apps ?? []).filter((one) => one.app.space === chosen.space);
    const total = apps.reduce((sum, one) => sum + recordsIn(one), 0);
    const cut = apps.some(cutIn);
    detail.innerHTML = `<div class="gv-over">Space</div>${h2(chosen.space!)}<p>${esc(counted(apps.length, "app"))}, ${cut ? "at least " : ""}${esc(counted(total, "record"))} in all.</p>`;
    const ul = el("ul");
    for (const one of apps) {
      const li = el("li");
      li.append(row(`detail-app:${one.app.address}`, `<span class="t">${esc(nameOf(one))}</span><span class="n">${readable(one) ? recordsSaid(one) : "cannot be read"}</span>`, () => choose({ space: one.app.space, app: one.app.address }, { focus: "detail" })));
      ul.append(li);
    }
    detail.append(heading("Apps"), ul);
  }

  const recordOf = (app: DescribedApp, cloud: AppCloud, point: AppCloud["points"][number]): NonNullable<Chosen["record"]> => ({
    id: point.id,
    label: point.label,
    kind: cloud.kinds[point.k]?.kind ?? "",
    url: recordUrl(app, cloud, point),
    ...(point.at ? { at: point.at } : {}),
  });

  /* ── the keyboard and the box ─────────────────────────────────────── */

  input.addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(() => find(input.value), 160);
  });
  $<HTMLFormElement>(".gv-find").addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(typing);
    find(input.value);
  });
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const typingHere = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (event.key === "/" && !typingHere) {
      event.preventDefault();
      input.focus();
      return;
    }
    // Escape pressed in the host's bar is the bar's: it closes its menu, and steps nowhere back.
    if (event.key !== "Escape" || (event.target instanceof Element && event.target.closest(".gv-bar"))) return;
    // Escape steps back along the breadcrumb; once nothing is chosen, it clears the search.
    const was = chosen;
    if (back()) {
      event.preventDefault();
      focusAfter = was.record ? "detail-heading" : was.app ? `app:${was.app}` : `space:${was.space}`;
      if (search && was.app && !was.record) focusAfter = `group:${was.app}`;
      render();
      return;
    }
    if (search || input.value) {
      event.preventDefault();
      focusAfter = "find";
      clearSearch();
      return;
    }
    // Nothing chosen and nothing found: the drawing steps back to everything, the way it came in.
    if (space) {
      event.preventDefault();
      space.frame({});
    }
  };
  document.addEventListener("keydown", onKey);
  input.dataset["key"] = "find";

  /* ── the space, when it can be drawn ──────────────────────────────── */

  const host: SpaceHost = {
    view: () => ({ layout: layout!, description: description!, chosen, matches: matches(), hits: new Map((search?.groups ?? []).map((group) => [group.app.address, group.hits])), clouds, names: names(), today: today(), lines: lines(), lit }),
    choose: (next) => choose(next, { focus: "keep" }),
    open: (url) => go(url),
    ask: (address) => void askCloud(address),
    reducedMotion: () => reduced?.matches === true,
    inset: () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const box = (node: HTMLElement) => (node.hidden || node.offsetParent === null ? null : node.getBoundingClientRect());
      const top = (box($<HTMLElement>(".gv-top"))?.bottom ?? 0) + 8;
      const index = box($<HTMLElement>(".gv-index"));
      const chosenBox = box(detail);
      // A phone's panels are sheets along the bottom; a desk's stand at the sides.
      if (width <= 720) return { top, right: 0, bottom: height - Math.min(index?.top ?? height, chosenBox?.top ?? height) + 8, left: 0 };
      return { top, right: chosenBox ? width - chosenBox.left + 16 : 0, bottom: 40, left: index ? index.right + 16 : 0 };
    },
    recordOf: (address, point) => {
      const app = appOf(address);
      const cloud = clouds.get(address);
      return app && cloud && typeof cloud === "object" && "points" in cloud ? recordOf(app, cloud, point) : null;
    },
  };

  /** The drawing, mounted once the universe is drawn and its chunk has come; where it cannot be, the index stands alone. */
  async function mountDrawing(): Promise<void> {
    const drawn = spaceChunk ? await spaceChunk : null;
    if (destroyed || space || !description || !layout) return;
    if (!drawn) {
      shell.classList.add("flat");
      return;
    }
    try {
      mountSpace = drawn.mountSpace;
      space = mountSpace(stage, host);
    } catch {
      space = null;
    }
    if (!space) {
      shell.classList.add("flat");
      return;
    }
    stage.removeAttribute("aria-hidden");
    hint.hidden = window.innerWidth <= 720;
    shell.dataset["space"] = "drawn";
    space.changed();
  }

  /** The first view drawn: the index, then the drawing beside it; what changed lately comes into its held place when it has. */
  function drawFirst(from: "kept" | "hub"): void {
    drawnFrom = from;
    gathering = false;
    latelyAsked = true;
    render();
    void gatherLately().then(() => {
      latelyAsked = false;
      if (!destroyed) render();
    });
  }

  const ready = (async () => {
    render();
    // What this browser kept for the seat is drawn before anything is asked.
    const kept = remember ? rememberedUniverse(remember) : null;
    if (kept && kept.apps.length > 0) {
      description = { ...kept, spaces: [], noFactsYet: [], slow: [], said: "" };
      arrange();
      drawFirst("kept");
      // The drawing too, as soon as its chunk is here: it is not held for the host's answer.
      void mountDrawing();
      await describe();
    } else {
      await describe();
      if (destroyed) return;
      if (description) drawFirst("hub");
    }
    if (destroyed) return;
    // With no app registered yet, the way to add one is open.
    if (withManage && (description as UniverseDescription | null)?.apps.length === 0) void openManage(true, false);
    render();
    // What is kept across apps, drawn once the page is up, at the index's foot.
    void keptPanel().then((panel) => panel?.refresh());
    await mountDrawing();
  })();

  return {
    ready,
    destroy() {
      destroyed = true;
      finding?.abort();
      clearTimeout(typing);
      document.removeEventListener("keydown", onKey);
      space?.destroy();
      void manage?.then((body) => body?.destroy());
      void kept?.then((panel) => panel?.destroy());
      void bar?.then((one) => one?.destroy());
      shell.remove();
    },
  };
}
