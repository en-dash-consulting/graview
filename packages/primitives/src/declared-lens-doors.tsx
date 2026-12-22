import { retryingImport } from "@graview/core/retry";
import { declaredLenses, placeSlug, type AnySchema, type DrawnLens, type GraviewApp } from "@graview/core";
import { lazyModule, type ReactViewRegistry, type ViewComponent, type ViewProps } from "@graview/react/provider";
import { Suspense } from "react";
import { readerLenses, type KeptLens } from "./reader-lenses.js";

/**
 * A DECLARED LENS DRAWS (FR-79), REGISTERED BEFORE IT IS FETCHED.
 *
 * Every lens an app declares with a title is a place: a pill on the bar, a
 * drive-in from altitude, a page at `/places/<as>` — drawn from the
 * declaration alone, so a document a chat wrote and a TypeScript app that
 * never registered a view both get their pictures. `declaredLenses` (in
 * `@graview/core`) decides which lenses draw and with what options, the
 * same list `graview check` and `graview describe` read; this registers a
 * door for each over every kind it stands on, at both cells a place fills
 * (many × full, many × summary).
 *
 * The factories themselves — the timeline, the calendar, the coverage
 * grid, the board, the plan, the reach — are fetched when a door is first
 * drawn (`./declared-lenses.tsx`), as the framework's own views are
 * (FR-57): a page that never draws a lens never carries one.
 *
 * And the declaration's arrangement (FR-80) goes on the registry beside the
 * places, so every face that reads the places reads where they go.
 */
const heavy = lazyModule(retryingImport(() => import("./declared-lenses.js")));

/** Fetch the shipped lenses' factories; resolved, every door draws in the commit it is first drawn in. Rejected when they did not arrive, and asked for again on the next call (FR-139). */
export function fetchDeclaredLenses(): Promise<void> {
  return heavy.load().then(() => undefined);
}

interface DoorProps {
  readonly lens: DrawnLens;
  readonly view: ViewProps<AnySchema>;
}

function Drawn({ lens, view }: DoorProps) {
  const View = heavy.current!.declaredLensView(lens);
  return <View {...view} />;
}

/* Drawn once the factories are here; until then the line, and they are asked for again (FR-139). */
const Arriving = heavy.part((_, props: DoorProps) => <Drawn {...props} />, { what: "This picture" });

/** The view a declared lens draws as, behind a door: the lens itself once its factory is here. */
function doorFor<S extends AnySchema>(lens: DrawnLens): ViewComponent<S> {
  const Door = (view: ViewProps<S>) => {
    // Drawn at once when the factories are here, and the same element either way (`lazyModule`).
    return (
      <Suspense fallback={null}>
        <Arriving lens={lens} view={view as unknown as ViewProps<AnySchema>} />
      </Suspense>
    );
  };
  // A place drawn from blocks is a page's own column of words and cards: it flows with the page, never a box that scrolls inside itself.
  if (lens.lens === "blocks") (Door as { flows?: boolean }).flows = true;
  /*
   * A COVERAGE ON ITS OWN PAGE IS A TABLE, AND A TABLE SCROLLS WITH THE PAGE
   * (feature:f-designed-apps-next-pass): it stood in a bordered box most of
   * the window tall that scrolled on its own, its last rows cut at the box's
   * foot. It reads to its end down the page, and stacks where its columns
   * would not fit.
   */
  if (lens.lens === "coverage") (Door as { scrollsWithPage?: boolean }).scrollsWithPage = true;
  /*
   * A place drawn from blocks that opens with a headline hands it to its page (`lede`): the page says it
   * as the line under its title, in place of its count, and the lens leaves it out (`PlacePageHead`).
   */
  const opening = lens.lens === "blocks" ? (lens.options as { blocks?: readonly { headline?: unknown }[] }).blocks?.[0] : undefined;
  if (typeof opening?.headline === "string") (Door as { lede?: unknown }).lede = opening;
  // A place declared `"create": false` is read, not written: its page offers no form to begin its kind.
  if (lens.create === false) (Door as { creates?: boolean }).creates = false;
  return Door;
}

const home = lazyModule(retryingImport(() => import("./home-view.js")));

/** Fetch the home view's drawing: the blocks, and nothing of the lenses. Asked for again after it failed (FR-139). */
export function fetchHomeView(): Promise<void> {
  return home.load().then(() => undefined);
}

interface HomeDoorProps {
  readonly blocks: readonly unknown[];
  readonly view: ViewProps<AnySchema>;
}

function HomeDrawn({ blocks, view }: HomeDoorProps) {
  const View = home.current!.homeView(blocks);
  return <View {...view} />;
}

const HomeArriving = home.part((_, props: HomeDoorProps) => <HomeDrawn {...props} />, { what: "The home" });

/** The home view (FR-81) behind a door, fetched when the home first draws it. */
function homeDoor<S extends AnySchema>(blocks: readonly unknown[]): ViewComponent<S> {
  const door = (view: ViewProps<S>) => {
    return (
      <Suspense fallback={null}>
        <HomeArriving blocks={blocks} view={view as unknown as ViewProps<AnySchema>} />
      </Suspense>
    );
  };
  /*
   * A home written as blocks says the app's line itself, under its own
   * headline (`HomeLine`, FR-131). The mark is read by `Symbol.for`, so the
   * routed face's home asks without importing anything of this.
   */
  Object.defineProperty(door, Symbol.for("graview.home-blocks"), { value: true });
  return door;
}

/**
 * Registers every lens the declaration draws as a named place, lays the
 * declaration's arrangement on the registry, and gives it the home's own
 * view when the declaration writes one. Returns the registry.
 *
 * A TypeScript app calls it once over the registry it builds (or starts from
 * `declaredViews(app)`); the embed calls it for every app it mounts.
 * Registered last, a lens is what its kind draws when an address names no
 * picture, as any registration made last is.
 */
export function registerDeclaredLenses<S extends AnySchema>(registry: ReactViewRegistry<S>, app: Pick<GraviewApp<S>, "schema" | "lenses" | "pages" | "home" | "viewItems">): ReactViewRegistry<S> {
  // The home's own view, when the declaration writes one (FR-81): both faces draw it in place of the derived home's body.
  if (app.home && app.home.length > 0) registry.home?.(homeDoor<S>(app.home));
  doors(registry, app);
  registry.arrange?.(app.pages, app.viewItems ?? []);
  return registry;
}

/** Each lens that draws, a door over every kind it stands on; `beside`, a place that takes no kind's default picture and no name a place has. */
function doors<S extends AnySchema>(registry: ReactViewRegistry<S>, app: Pick<GraviewApp<S>, "schema" | "lenses" | "viewItems">, beside?: true): void {
  for (const lens of declaredLenses(app as GraviewApp<S>).drawn) {
    if (beside && registry.places().some((place) => place.title === lens.title)) continue;
    const Door = doorFor<S>(lens);
    // Every kind it stands on, so a picture over several is named once in every list (`onePerPicture`); the registry keeps it only when it is several.
    const meta = { title: lens.title, as: lens.as, ...(lens.aliases ? { aliases: lens.aliases } : {}), lens: lens.lens, ...(lens.across ? { across: lens.across } : {}), ...(beside ? { beside } : {}), ...(lens.hidden ? { hidden: true } : {}), over: lens.kinds, ...(beside ? {} : { declared: true }), ...(lens.roles ? { roles: lens.roles } : {}) };
    for (const kind of lens.kinds) {
      registry.register(kind as never, { cardinality: "many", fidelity: "full" }, Door, meta);
      registry.register(kind as never, { cardinality: "many", fidelity: "summary" }, Door, meta);
    }
  }
}

/**
 * LENSES JOINING THE PLACES WHILE THE APP IS OPEN — a lens a reader kept
 * from the seat, or one just kept into the declaration — registered beside
 * the app's own: each a door under its name, reached by it, and never what
 * its kind draws when an address names no picture. A lens whose name a
 * place already has, or that does not draw, is passed over.
 */
export function registerLensPlaces<S extends AnySchema>(registry: ReactViewRegistry<S>, schema: S, kept: readonly KeptLens[]): void {
  // A kept lens is a view beside the app's own, at its title's address word.
  if (kept.length > 0) doors(registry, { schema, viewItems: kept.map(({ lens, title, on, ...rest }) => ({ ...rest, id: placeSlug(title), title, of: on, draws: lens })) as never }, true);
}

/** Lays the reader's own kept lenses beside the app's places in `registry`, once a face opens (`reader-lenses.ts`). */
export function registerReaderLenses<S extends AnySchema>(registry: ReactViewRegistry<S>, schema: S, app: string): void {
  registerLensPlaces(registry, schema, readerLenses(app));
}
