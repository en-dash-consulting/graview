import type { SiteDeclaration } from "../site.js";
import type { AnySchema, KindOfSchema } from "../schema/schema.js";
import { arrangedPagesOf, type ViewItem } from "../view-items.js";
import type { NavDeclaration } from "../nav.js";

/** One node, or a group of them standing in for a kind. */
export type Cardinality = "one" | "many";

/**
 * How much of a node is drawn. This is the axis that keeps receded text
 * legible: a calendar at depth switches to a denser summary view rather than
 * scaling down into mush.
 *
 * - `full`    live DOM, captured every frame it moves
 * - `summary` captured on change into a cached texture
 * - `glyph`   painted in the shader, never captured
 */
export type Fidelity = "full" | "summary" | "glyph";

export const FIDELITIES: readonly Fidelity[] = ["full", "summary", "glyph"];

/** Views form a matrix, not a list. This names one cell of it. */
export interface ViewCell {
  readonly cardinality: Cardinality;
  readonly fidelity: Fidelity;
}

export interface ViewRegistration<V = unknown> {
  readonly kind: string;
  readonly cardinality: Cardinality;
  readonly fidelity: Fidelity;
  readonly view: V;
  /** The place's name, when the registration gave it one. */
  readonly title?: string;
  /** The other kind of a picture over two, when the registration said so. */
  readonly across?: string;
  /** A place beside the kind's own pictures (`ViewMeta.beside`). */
  readonly beside?: boolean;
  /** Every kind the one picture is over, when it is over several (`ViewMeta.over`). */
  readonly over?: readonly string[];
  /** A place kept off the lists (`ViewMeta.hidden`). */
  readonly hidden?: boolean;
  /** The name the host keeps this view by (`ViewMeta.name`). */
  readonly name?: string;
  /** A lens the declaration declares (`ViewMeta.declared`). */
  readonly declared?: boolean;
  /** The roles it is drawn for (`ViewMeta.roles`); everybody where unsaid. */
  readonly roles?: readonly string[];
}

/**
 * What a registration may say about itself beyond the cell it fills.
 *
 * A `title` on a group view makes it a PLACE: a lens over the gardeners is
 * "Who tends what", and an interface can list it, press it, and say where
 * you are. Without a name a lens was only reachable by focusing the group
 * it happened to be registered on, and once you had clicked into a member
 * there was no way to know it existed, let alone get back to it.
 */
export interface ViewMeta {
  readonly title?: string;
  /** Its address word (`/places/<as>`): a view's id (format 2), its title's address word where unsaid. */
  readonly as?: string;
  /** Other address words it answers to: a view's aliases, which an older address still lands on. */
  readonly aliases?: readonly string[];
  /**
   * For a picture over TWO kinds — a coverage matrix of practices against
   * concerns — the other kind. A drive-in for such a picture stands on the
   * road between the two plots rather than on one of them.
   */
  readonly across?: string;
  /**
   * A PLACE BESIDE THE KIND'S OWN PICTURES: reached by its name, never what
   * the kind draws when an address names no picture. A lens a reader kept
   * from the seat, or one kept into a declaration while the app is open,
   * joins the places without taking its kind's default picture from the
   * app's own registration.
   */
  readonly beside?: boolean;
  /**
   * ONE PICTURE OVER SEVERAL KINDS: every kind it is registered on. A
   * timetable of talks and workshops is registered on both kinds, so either
   * district goes in to it; this says the registrations are one picture, so
   * every list of places names it once.
   */
  readonly over?: readonly string[];
  /**
   * A PLACE KEPT OFF THE LISTS: reached by its address, a link or
   * `graview.navigate`, but not offered by the bar's places, the page list
   * or the home's gallery — a link target of a custom home rather than a
   * way of looking a person picks. It never takes its kind's own cell
   * either: what a kind draws when an address names no picture is a place
   * a person can find.
   */
  readonly hidden?: boolean;
  /**
   * THE NAME THE HOST KEEPS THIS VIEW BY: a script view's manifest name
   * (`registerWorkerView` says it). What the place menu hands the host's
   * `keptViews` to hide, show, delete and restore it (Roadmap
   * f-place-menu-views); a view the app's own code registers says none,
   * and the place menu offers it neither.
   */
  readonly name?: string;
  /**
   * A LENS THE DECLARATION DECLARES (`app.lenses`), registered by
   * `registerDeclaredLenses`: hidden and deleted as a change to the
   * declaration (`set-view-hidden`, `remove-view`), by whoever may change it.
   */
  readonly declared?: boolean;
  /**
   * WHAT THE PICTURE IS, for whoever matches an ask to the places: a
   * shipped lens's name ("columns", "calendar"…), or "view" for a worker
   * view. The menu reads it to offer the board an app has before drawing
   * a second one.
   */
  readonly lens?: string;
  /** The other kinds the picture reads beyond its own: a worker view's manifest `reads.kinds`. */
  readonly reads?: readonly string[];
  /**
   * The acts it may ask for, by name: a worker view's manifest `acts`. A view
   * that may make its kind's records is a form for the kind, which the bar
   * lists beside the kind's list (Roadmap f-frame-form-grouped-by-kind).
   */
  readonly acts?: readonly string[];
  /**
   * WHO IS DRAWN IT (Graview HQ feature:f-places-and-views-by-role): the
   * roles that see this view or place, `"visitor"` for somebody who never
   * joined. A seat that holds none of them is not drawn it, not offered it
   * and told nothing of it, on every face (`viewsSeenBy`, `seesByRole`).
   * Everybody where unsaid.
   */
  readonly roles?: readonly string[];
}

/** A named group view: somewhere to go, by name. */
export interface Place {
  readonly kind: string;
  readonly title: string;
  /** The other kind, when the picture is over two. */
  readonly across?: string;
  /**
   * The short name this place answers to in a stop, from its title.
   *
   * A kind may have SEVERAL pictures — the week and the month are two
   * questions about one pile of tasks — and a stop that could only say
   * which GROUP you were looking at could not say which of them. So a place
   * is addressable: `focus=aggregate:task&in.view=the-month`.
   */
  readonly as: string;
  /**
   * EVERY KIND THIS ONE PICTURE IS OVER, when it is over several: the
   * timetable of talks and workshops is a place on each kind — either
   * district goes in to it — and one place in every list (`onePerPicture`).
   */
  readonly over?: readonly string[];
  /** Kept off the lists (`ViewMeta.hidden`): reached by its address, a link or `navigate`, never offered. */
  readonly hidden?: boolean;
  /** The name the host keeps it by (`ViewMeta.name`): a script view's. */
  readonly name?: string;
  /** A lens the declaration declares (`ViewMeta.declared`). */
  readonly declared?: boolean;
  /** What the picture is (`ViewMeta.lens`): a shipped lens's name, or "view" for a worker view. */
  readonly lens?: string;
  /** The other kinds it reads beyond its own (`ViewMeta.reads`). */
  readonly reads?: readonly string[];
  /** The acts it may ask for (`ViewMeta.acts`). */
  readonly acts?: readonly string[];
  /** The roles it is drawn for (`ViewMeta.roles`); everybody where unsaid. */
  readonly roles?: readonly string[];
}

/**
 * A VIEW THE HOST KEEPS, AS THE DECLARATION'S ARRANGEMENT NAMES IT: a
 * script view's manifest (its `name`, `title`, `attach` and `cardinality`;
 * a `WorkerViewManifest` is one), and whether the host keeps it off the
 * lists. The declaration names one as `view:<its name>` in `pages.order`,
 * `pages.first` and `pages.primary`; a host hands its views to
 * `editDocument`, `compileDocument` and `placesOf` (`views`) so a title
 * resolves to that name and the places list it where it is ordered.
 */
export interface HostView {
  readonly name: string;
  readonly title?: string;
  /** The kind it is a picture of, or "home". */
  readonly attach: string;
  readonly cardinality?: "one" | "many";
  /** Kept off the lists by the host. */
  readonly hidden?: boolean;
  /** What it reads beyond its own kind: its place says `reads.kinds` (`Place.reads`); and, of a kind, only the fields `reads.fields` lists for it. A rename carries each (`editDocument`). */
  readonly reads?: { readonly kinds?: readonly string[]; readonly edges?: readonly string[]; readonly fields?: Readonly<Record<string, readonly string[]>> };
  /** The acts it may ask for, by name or as `{ act }`: its place says their names (`Place.acts`). */
  readonly acts?: readonly (string | { readonly act: string })[];
  /** The fields files dropped on it go in, each a kind and its field: a rename of either carries them. */
  readonly accepts?: readonly { readonly kind: string; readonly field: string }[];
  /** The pictures it draws: the kinds, or the fields by kind (`GuestPictures`); a rename of a kind or a field carries them. */
  readonly pictures?: unknown;
  /**
   * Its script, where the host hands it to `editDocument`: a rename then
   * says whether the source still names the old key, since a manifest is
   * carried and a script is not (HQ feature:f-rename-carries-kept-views).
   */
  readonly source?: string;
  /** The roles it is drawn for, `"visitor"` among them (`ViewMeta.roles`); everybody where unsaid. */
  readonly roles?: readonly string[];
  /** The app's forms it sends (`forms` in its manifest), each run as the visitor a host mints for the answer. */
  readonly forms?: readonly string[];
  /** A page in a sandboxed frame (`registerFrameView`), not a worker view: it is handed only the faces the app lends with their file. */
  readonly frame?: boolean;
}

/** How the arrangement names a host's view: `view:<its manifest name>`. */
export const VIEW_REFERENCE = "view:";

/** A place as the lists compare it: its name, its kind, and every kind when it is one picture over several. */
type Pictured = { readonly as: string; readonly kind: string; readonly over?: readonly string[] };

/** Whether two places are one picture: one name, and one picture over both kinds. */
export const samePicture = (a: Pictured, b: Pictured): boolean => a.as === b.as && (a.over ?? [a.kind]).includes(b.kind);

/**
 * EACH PICTURE ONCE: a picture over several kinds is a place on each, and
 * listed under the first of them that is here. What every list of places
 * reads — the bars, the pages, Find, the seat's places.
 */
export const onePerPicture = <P extends Pictured>(places: readonly P[]): P[] => places.filter((place, at) => !places.slice(0, at).some((held) => samePicture(held, place)));

/**
 * WHAT A LIST OF PLACES OFFERS (Roadmap f-hidden-view-leaves-the-bar): none
 * kept off the lists (`hidden`) — not even the one open, which stays open
 * at its address, where a link and `navigate` still reach it. Hidden from
 * the place menu, a place leaves the bar's row, its drop-down and the
 * scene's tabs at once, and Show puts it back. What every bar reads.
 */
export const offeredPlaces = <P extends { readonly hidden?: boolean | undefined }>(places: readonly P[]): readonly P[] => places.filter((place) => !place.hidden);

/** A place's own name in an address: its title, lower-cased and hyphenated. */
export function placeSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * A kind's list on the routed face: `/<its plural, as a slug>` — the
 * declared plural, else the kind's name as written and an "s", so a route
 * does not move when the words a kind is said in do.
 */
export function kindPath(schema: { tryDefinition(kind: string): { readonly plural?: string } | undefined }, kind: string): string {
  return `/${placeSlug(schema.tryDefinition(kind)?.plural ?? `${kind}s`)}`;
}

/** One record's page on the routed face: its kind's list, then its id, encoded. */
export function recordPath(schema: { tryDefinition(kind: string): { readonly plural?: string } | undefined }, kind: string, id: string): string {
  return `${kindPath(schema, kind)}/${encodeURIComponent(id)}`;
}

/**
 * A named place on the routed face: `/places/<as>`, and `?of=<the kind's
 * plural>` when another kind has a place of the same name (`sharesItsName`).
 */
export function placePath(as: string, of?: string): string {
  return `/places/${encodeURIComponent(as)}${of ? `?of=${encodeURIComponent(of)}` : ""}`;
}

/** Whether another kind has a DIFFERENT picture of this one's name, so its address has to say which kind's. */
export function sharesItsName(place: Pictured, places: readonly Pictured[]): boolean {
  return places.some((other) => other.as === place.as && !samePicture(place, other));
}

/**
 * WHAT A PLACE IS CALLED IN A LIST: its title, and — when another kind has
 * a different picture of the same name — whose, "The timetable · talks",
 * so two entries never read alike.
 */
export function placeLabel(place: Pictured & { readonly title: string }, places: readonly (Pictured & { readonly title?: string })[], schema: { tryDefinition(kind: string): { readonly plural?: string } | undefined }): string {
  /* Two views of one title at two addresses (format 2 gives each its own id) read alike as much as two at one address do. */
  const readsAlike = sharesItsName(place, places) || places.some((other) => other.title === place.title && other.kind !== place.kind && !samePicture(place, other));
  return readsAlike ? `${place.title} · ${(schema.tryDefinition(place.kind)?.plural ?? `${place.kind}s`).toLowerCase()}` : place.title;
}

/** One view given as the home's body (FR-81), with the name a host's view registered it under (FR-202). */
export interface HomeRegistration<V = unknown> {
  readonly view: V;
  readonly name?: string;
  /** The roles it is drawn for (`ViewMeta.roles`); everybody where unsaid. */
  readonly roles?: readonly string[];
}

export interface ViewRegistry<S extends AnySchema, V = unknown> {
  /**
   * Registering a view for a kind the schema never declared is a typecheck
   * failure — `K` is constrained to the schema's kinds, so the mistake
   * surfaces at build time rather than at render.
   */
  register<K extends KindOfSchema<S>>(
    kind: K,
    cell: ViewCell,
    view: V,
    meta?: ViewMeta,
  ): ViewRegistry<S, V>;
  /** The exact cell, with no fallback. */
  lookup(kind: string, cell: ViewCell): V | undefined;
  /** Every named group view, in registration order. */
  places(): readonly Place[];
  /**
   * The best available view for a cell: exact match, then a coarser fidelity,
   * then the primitive fallback the caller supplies.
   *
   * `as` asks for one PLACE in particular — the month rather than the week
   * over the same tasks. A name nothing was registered under falls through
   * to the cell's own view rather than drawing nothing, because an address
   * naming a place that has since been renamed should land you somewhere.
   */
  resolve(kind: string, cell: ViewCell, as?: string): ViewRegistration<V> | undefined;
  all(): readonly ViewRegistration<V>[];
  /**
   * Every registration in the order it was made, a replaced one included —
   * so one registry can be laid over another and land as it was written
   * (`layerViews`), where `all()` answers only what each cell holds now.
   */
  registrations(): readonly ViewRegistration<V>[];
  kindsWithViews(): readonly string[];
  /**
   * THE DECLARATION'S ARRANGEMENT OF ITS PLACES (FR-80), held where the
   * places are held: every face that reads the places reads this beside
   * them — the routed face's gallery and nav, the city's order, the view
   * an app opens on. `arrange` sets it (the last word wins); a registry
   * that was never arranged answers undefined, and every face keeps the
   * declaration's own order.
   *
   * Beside it, the app's views (`viewItems`, format 2): every face reads a
   * kind's list — its filters, order, groups, export, roles, the view it
   * opens as — from its list item (`kindListOf(views.items?.(), kind)`).
   */
  arrange?(arrangement: PagesArrangement | undefined, items?: readonly ViewItem[]): ViewRegistry<S, V>;
  arrangement?(): PagesArrangement | undefined;
  /** The app's views as its declaration says them (`viewItems`); none where it was never arranged with any. */
  items?(): readonly ViewItem[];
  /**
   * THE HOME'S OWN VIEW (FR-81), which no kind owns: what both faces draw
   * as the home's body in place of the derived one: a home written as blocks
   * once there is something to show, any other view with records or without.
   * `home` sets it (the last word wins); a registry
   * that was never given one answers undefined and the home is derived.
   *
   * A host's view says its `name` (FR-202), so the host's tidying can keep
   * a deleted one undrawn whatever order the views registered in: `homes`
   * is every home given, in that order, and the tidied registry's
   * `homeView` is the last one not deleted.
   */
  home?(view: V | undefined, meta?: { readonly name?: string; readonly roles?: readonly string[] }): ViewRegistry<S, V>;
  homeView?(): V | undefined;
  homes?(): readonly HomeRegistration<V>[];
  /**
   * TAKES A PLACE AWAY: the named place `as` over `kind`, and the views it
   * answers to by that name. What the kind draws by default is untouched,
   * so a place registered `beside` leaves no trace. A lens kept from the
   * seat and then taken back goes this way.
   */
  forget?(kind: string, as: string): ViewRegistry<S, V>;
  /**
   * WHETHER THE HOST'S TIDYING TOOK A REGISTRATION AWAY (FR-238): deleted,
   * or a titled one hidden — what `registrations()`, every registration as
   * it was made, does not say. A registry nothing tidies has none, and
   * takes nothing away.
   */
  tidied?(registration: ViewRegistration<V>): boolean;
}

const key = (kind: string, cell: ViewCell, as = "") =>
  `${kind}|${cell.cardinality}|${cell.fidelity}|${as}`;

/** Fidelity fallback order, coarsest-first from a given starting point. */
function fallbacks(fidelity: Fidelity): Fidelity[] {
  switch (fidelity) {
    case "full":
      return ["full", "summary", "glyph"];
    case "summary":
      return ["summary", "full", "glyph"];
    case "glyph":
      return ["glyph", "summary", "full"];
  }
}

export function createViewRegistry<S extends AnySchema, V = unknown>(
  _schema: S,
): ViewRegistry<S, V> {
  const entries = new Map<string, ViewRegistration<V>>();
  /** Every named place, in the order it was registered. */
  const named: Place[] = [];
  /** Every registration, in the order it was made. */
  const order: ViewRegistration<V>[] = [];

  let arranged: PagesArrangement | undefined;
  let viewItems: readonly ViewItem[] = [];
  const homes: HomeRegistration<V>[] = [];

  const registry: ViewRegistry<S, V> = {
    arrange(arrangement, items) {
      if (arrangement !== undefined) arranged = arrangement;
      if (items !== undefined) viewItems = items;
      return registry;
    },
    // As a face reads it: a list named by its item's id is its kind, and a list item kept off the lists is hidden as `pages.hide` hides it.
    arrangement: () => arrangedPagesOf(arranged, viewItems),
    items: () => viewItems,
    home(view, meta) {
      if (view !== undefined) homes.push({ view, ...(meta?.name !== undefined ? { name: meta.name } : {}), ...(meta?.roles ? { roles: meta.roles } : {}) });
      return registry;
    },
    homeView: () => homes.at(-1)?.view,
    homes: () => homes,
    register(kind, cell, view, meta) {
      // One picture over several kinds says so on each registration and each place it makes; one kept off the lists, likewise.
      const over = { ...(meta?.over?.[1] ? { over: meta.over } : {}), ...(meta?.hidden ? { hidden: true } : {}), ...(meta?.name ? { name: meta.name } : {}), ...(meta?.declared ? { declared: true } : {}), ...(meta?.roles ? { roles: meta.roles } : {}) };
      const registration: ViewRegistration<V> = {
        kind,
        cardinality: cell.cardinality,
        fidelity: cell.fidelity,
        view,
        ...(meta?.title ? { title: meta.title } : {}),
        ...(meta?.across ? { across: meta.across } : {}),
        ...(meta?.beside ? { beside: true } : {}),
        ...over,
      };
      /*
       * A titled registration fills its cell AND stands on its own.
       *
       * The cell is what a group draws by default and the last registration
       * wins it, as it always has — an app replacing the framework's own
       * view is the whole point of the registry. The named copy is what
       * makes a SECOND picture of one group reachable: the week and the
       * month are two questions about one pile of tasks, and before this a
       * kind could only ever have one answer.
       */
      order.push(registration);
      // A place beside the kind's pictures, or one kept off the lists, is reached by its name alone.
      if (!meta?.beside && !over.hidden) entries.set(key(kind, cell), registration);
      if (meta?.title) {
        const as = meta.as ?? placeSlug(meta.title);
        entries.set(key(kind, cell, as), registration);
        for (const alias of meta.aliases ?? []) if (!entries.has(key(kind, cell, alias))) entries.set(key(kind, cell, alias), registration);
        if (cell.cardinality === "many" && !named.some((place) => place.kind === kind && place.as === as)) {
          named.push({ kind, title: meta.title, as, ...(meta.across ? { across: meta.across } : {}), ...over, ...(meta.lens ? { lens: meta.lens } : {}), ...(meta.reads?.length ? { reads: meta.reads } : {}), ...(meta.acts?.length ? { acts: meta.acts } : {}) });
        }
      }
      return registry;
    },
    places: () => named,
    forget(kind, as) {
      for (const fidelity of FIDELITIES) entries.delete(key(kind, { cardinality: "many", fidelity }, as));
      const at = named.findIndex((place) => place.kind === kind && place.as === as);
      if (at >= 0) named.splice(at, 1);
      return registry;
    },
    lookup(kind, cell) {
      return entries.get(key(kind, cell))?.view;
    },
    resolve(kind, cell, as) {
      if (as) {
        for (const fidelity of fallbacks(cell.fidelity)) {
          const found = entries.get(key(kind, { cardinality: cell.cardinality, fidelity }, as));
          if (found) return found;
        }
      }
      for (const fidelity of fallbacks(cell.fidelity)) {
        const found = entries.get(key(kind, { cardinality: cell.cardinality, fidelity }));
        if (found) return found;
      }
      // A `one` view standing in for `many` is wrong; a `many` view standing
      // in for `one` is merely dull. Only fall back in the safe direction.
      if (cell.cardinality === "one") {
        for (const fidelity of fallbacks(cell.fidelity)) {
          const found = entries.get(key(kind, { cardinality: "many", fidelity }));
          if (found) return found;
        }
      }
      return undefined;
    },
    registrations: () => order,
    all() {
      return [...entries.values()];
    },
    kindsWithViews() {
      return [...new Set([...entries.values()].map((e) => e.kind))];
    },
  };

  return registry;
}

/**
 * WHERE THE HOME PUTS THINGS AND WHERE THE APP OPENS (FR-80).
 *
 *   pages: { order: ["offer", "package", "signal"], hide: ["party"], first: "The offers" }
 *
 * `order` is the kinds in the order the home, the routed face's nav and the
 * city at altitude walk them; kinds it does not name follow in the order
 * they were declared. `hide` takes kinds off the home — their cards and
 * counts — and nowhere else: a hidden kind keeps its list, its records,
 * its links and its search results. `first` is where the app opens: a
 * place by its title or address word, a kind by its name or plural, or
 * `"home"`. `scene` and `pages` are what the bar's switch calls the two
 * faces (FR-137).
 */
export interface PagesArrangement {
  /**
   * WHAT COMES FIRST IN THE PLACES: kinds by name, and the host's views
   * as `view:<its manifest name>` — a view named here is listed among the
   * kinds' lists where it is named, not with the other pictures. A view
   * not registered here yet is passed over until it is.
   *
   *   pages: { order: ["view:to-do", "task", "project"] }
   */
  readonly order?: readonly string[];
  /**
   * KINDS KEPT OFF THE BAR'S PLACES AND THE FRONT PAGE: each still at its
   * address, in Find, and reached from wherever it is linked; the bar
   * lists one only while it is the place you are on.
   */
  readonly hide?: readonly string[];
  /** Where a new visit lands: a place's title, a kind, `view:<name>` for a host's view, or "home". */
  readonly first?: string;
  /**
   * WHETHER THE APP OFFERS ITS HISTORY (Roadmap f-host-opens-history): on
   * when unsaid. `false` offers it nowhere — no History in the one menu,
   * no "As it was" on a row of Activity, and a host's `showHistory()`
   * answers `false` — for an app whose graph is its seed alone, with
   * nothing to look back on.
   *
   *   pages: { history: false }
   */
  readonly history?: boolean;
  /**
   * THE PLACES THAT STAND ON THE BAR (FR-145, ranked): kinds by name or
   * plural and pictures by title or address word, each of which stands on
   * the bar's row beside Home when there is room; every other place folds
   * into "More". Unsaid, the bar derives it (`supportingKinds`): the main
   * kinds and their pictures stand, the machinery folds. At most
   * `MOST_STANDING` stand however many are named.
   *
   *   pages: { primary: ["task", "list", "The week"] }
   */
  readonly primary?: readonly string[];
  /**
   * HOW THE APP'S NAV IS DRAWN (Graview HQ feature:f-nav-styles-declared):
   * the full-width `bar` (unsaid), a `pill` that ends before the one
   * menu's control, or a `side` nav that lists the app's views at the
   * page's left; and the parts it leaves out (`NAV_PARTS`). On a phone
   * every style draws as the pill.
   *
   *   pages: { nav: { style: "side", omit: ["people"] } }
   */
  readonly nav?: NavDeclaration;
  /**
   * A SITE (Graview HQ feature:f-site-starter-and-site-mode): the app's home
   * is a public website, and its visitors get the design alone — no bar,
   * Find, way back or trail, and no theme stylesheet — while its members
   * keep theirs (`siteFaceFor`, `site.ts`).
   *
   *   pages: { site: { desk: "/desk", mark: true } }
   */
  readonly site?: SiteDeclaration;
}

/**
 * ONE KIND'S LIST, AS THE DECLARATION OPENS IT, read from its list item
 * (`kindListOf`, `view-items.ts`): what it offers to filter by, the order
 * it opens in, and how it opens grouped — the item's `options` — with
 * whether it exports, the view it opens as and the roles it is for. The
 * order and the grouping are where the list starts, not a rule: a person
 * sorts or groups it another way, and the address says so.
 *
 *   { id: "requests", of: "request", draws: "list", options: {
 *     filters: ["status", "area"],
 *     sort: { by: "votes", direction: "desc", then: "label" },
 *     group: { by: "status", order: ["new", "planned", "done", "declined"], closed: ["done", "declined"] },
 *   } }
 */
export interface KindList {
  readonly filters?: readonly string[];
  /** A field, a computed field or `label`, lowest first — or with a direction and a tiebreak. */
  readonly sort?: string | KindListSort;
  /** A choice or yes-or-no field — or with the groups' order and which are closed. */
  readonly group?: string | KindListGroup;
  /** `false`: the list offers nobody "Export CSV" (Roadmap f-view-export-csv). On when unsaid. */
  readonly export?: boolean;
  /**
   * THE PLACE THIS LIST OPENS AS (Roadmap f-display-options-switch), by its
   * id (or title): a lens over the kind, drawn under the list's own heading at the
   * list's own address, with the list the app draws by itself one link away.
   */
  readonly opens?: string;
  /**
   * WHO IS DRAWN THIS LIST (Graview HQ feature:f-kind-list-roles): the roles
   * its page is for, `"visitor"` among them, as a lens's `roles` are. A seat
   * holding none is not offered it in the bar, `placesOf` or the static
   * page, and its address lands as one the app does not have. Its records
   * are not hidden: the sights decide those, and a record's own page still
   * opens for a seat that may see it. Everybody where unsaid.
   */
  readonly roles?: readonly string[];
}

export interface KindListSort {
  /** `label`, a field, or a computed field (a rank worked out from the record). */
  readonly by: string;
  /** `asc` (lowest, earliest, A to Z first) when unsaid. */
  readonly direction?: "asc" | "desc";
  /** What orders records that tie: a key, ascending, or `{ by, direction }`. */
  readonly then?: string | { readonly by: string; readonly direction?: "asc" | "desc" };
}

export interface KindListGroup {
  /** A choice field, or a yes-or-no field (its values `"true"` and `"false"`). */
  readonly by: string;
  /** The groups in this order; the values it leaves out follow in their declared order. */
  readonly order?: readonly string[];
  /** The groups drawn last and closed, each said with its count ("done · 12"): what is finished with. */
  readonly closed?: readonly string[];
}
