import { counted, isCurrent, numberAsRead, isListItem, itemNamed, kindListOf, kindPath, ofKinds, offersTouches, labelOf, onePerPicture, placeLabel, placeSlug, sharesItsName, type AnySchema, type Store, type Place } from "@graview/core";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { kindFacts } from "./facts.js";
import { ViewBoundary } from "@graview/react/drawing";
import { PageOfItsOwn, ViewModeProvider, bleeds, bleedsFull, isDefaultView, listPageViewOf, type ViewProps } from "@graview/react/provider";
import { arrange, arrangeable, formatArrangement, parseArrangement } from "@graview/core/arrange";
import { useContext, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { DerivedForm } from "./form.js";
import { placePath, pluralSlug, recordPath } from "./registry.js";
import { type PageContext, useStoreTick } from "./page-context.js";
import {
  Onward,
  onward,
  eyebrow,
  h2,
  lede,
  link,
  arrangedKinds,
  homeKinds,
  liveKinds,
  plain,
  pluralOf,
  quiet,
  rule,
  wide,
} from "./page-typography.js";
import { Bleed, PageMain, PageTitle } from "./page-shell.js";
import { HeadTrail } from "./place-here.js";
import { NamedAbove, PlacePageHead, SpecLinks, SpecPlace } from "@graview/primitives/pages";
import { blockContextFor, compileBlocks, resolveBlocks } from "@graview/core/blocks";


/** The address word that draws a kind's list or a record's page as the app draws it by itself, though a view or a place replaces it: `?drawn=built-in`. */
export const BUILT_IN = "built-in";

/**
 * WHETHER THE ADDRESS ASKS A KIND'S LIST FOR WHAT ONLY THE LIST CAN DO. A list
 * that opens as a place (`pages.lists.<kind>.opens`) is still that kind's
 * list: Find writes `?q=`, a link says `?archived=true` or `?<relation>=<id>`,
 * and a place cannot honor them, so the list is drawn. `filter` a picture
 * narrows itself by, and says so; a place that flows is its blocks' to say.
 */
export function addressAsksForTheList(search: URLSearchParams, edgeKinds: readonly string[], flows: boolean): boolean {
  return ["q", "archived", "by", "with", "past", "sort", "group", ...edgeKinds].some((word) => search.has(word)) || (flows && search.has("filter"));
}

/** The app's pictures this seat may see: registered places whose kind is live here. */
export function placesOf<S extends AnySchema>(context: PageContext<S>): readonly Place[] {
  const views = context.views;
  if (!views) return [];
  const live = new Set(liveKinds(context.store, context.principal));
  return views.places().filter((place) => live.has(place.kind));
}

/** The place a kind's list opens as (its list item's `opens`, a view's id), where there is one, and whether it flows with the page. */
export function listOpensAs<S extends AnySchema>(context: PageContext<S>, kind: string): { readonly place: Place; readonly flows: boolean } | undefined {
  const items = context.views?.items?.();
  const opens = kindListOf(items, kind)?.opens;
  const as = opens === undefined ? undefined : (itemNamed(items, opens)?.id ?? placeSlug(opens));
  const place = as === undefined ? undefined : placesOf(context).find((one) => one.kind === kind && one.as === as);
  if (!place) return undefined;
  return { place, flows: (context.views?.resolve(place.kind, { cardinality: "many", fidelity: "full" }, place.as)?.view as { flows?: boolean } | undefined)?.flows === true };
}

/** Every kind a picture is over that this seat sees: its own, or each kind of one picture over several. */
function kindsOfPlace<S extends AnySchema>(context: PageContext<S>, place: Place): readonly string[] {
  if (!place.over) return [place.kind];
  const live = new Set(liveKinds(context.store, context.principal));
  return place.over.filter((kind) => kind === place.kind || live.has(kind));
}

/*
 * TWO KINDS, ONE PICTURE'S NAME. Two different pictures called "The
 * timetable", one over talks and one over workshops, are two places the
 * scene tells apart by kind; a page address by name alone would send both
 * to the first. A name only one picture uses keeps its plain address — one
 * picture over both kinds among them — and a shared one says whose with
 * `?of=<plural>`.
 */
/** The key a place is drawn under: its kind and its name, since a name alone can be shared. */
export const placeKey = (place: Place): string => `place:${place.kind}:${place.as}`;

/** A place's page address, saying whose it is only when another kind shares the name. */
export function pathOfPlace<S extends AnySchema>(context: PageContext<S>, place: Place): string {
  return placePath(place.as, sharesItsName(place, context.views?.places() ?? []) ? pluralSlug(context.store.schema, place.kind) : undefined);
}

function membersOf<S extends AnySchema>(store: Store<S>, kind: string) {
  const definition = store.schema.tryDefinition(kind);
  return store.graph.nodesOfKind(kind).filter((node) => isCurrent(definition, node));
}

/** "2 plots", "12 plantings across 4 plots", "200 talks and 40 workshops" — how much a picture is over, in the schema's plurals. */
function overOf<S extends AnySchema>(store: Store<S>, kinds: string | readonly string[], across?: string): string {
  const count = (n: number, of: string) => counted(store.schema, of, n);
  const held = (typeof kinds === "string" ? [kinds] : kinds).map((kind) => count(membersOf(store, kind).length, kind)).join(" and ");
  return across ? `${held} across ${count(membersOf(store, across).length, across)}` : held;
}

/*
 * THE LENS ITSELF, ON A PAGE. The same component the scene descends into,
 * over the kind's current members, in fullscreen mode — the mode a view
 * must already render correctly in, since jacking out of the scene is a
 * promise every lens makes. Nothing here is a copy of a lens: it is the
 * lens.
 */
function LensOnPage<S extends AnySchema>({ context, place, chosen, filter, bled }: { context: PageContext<S>; place: Place; chosen?: readonly string[]; filter?: string | null; /** The slot around it spans the page already (`bleed: "full"`). */ bled?: boolean }) {
  const { store, views, invariantContext } = context;
  const registration = views?.resolve(place.kind, { cardinality: "many", fidelity: "full" }, place.as);
  const View = registration?.view as ComponentType<ViewProps<S>> | undefined;
  const flagged = [...new Set(store.violations(invariantContext).flatMap((violation) => violation.nodeIds))];
  // A picture over several kinds is handed every one of them: the page is the whole picture, not one district's share.
  const all = kindsOfPlace(context, place).flatMap((kind) => membersOf(store, kind));
  if (!View) return null;
  const members = narrowed(store, all, filter, flagged);
  /*
   * A LENS THAT THROWS SAYS SO IN ITS OWN PLACE, here as in the scene: the
   * host's views reach the pages (FR-35), so a view that cannot draw would
   * otherwise take the whole face down with it (FR-24).
   */
  return (
    <ViewBoundary kind={place.kind} view={place.title} said="">
      {/* Edge to edge on a phone, where the view says `bleed`, as on the home and a record's page (Roadmap f-bleed-on-places). */}
      <Bleed when={bleeds(View) && !bled}>
        <View
          nodes={members}
          label={place.title}
          fidelity="full"
          cardinality="many"
          mode="fullscreen"
          selected={false}
          {...(chosen && chosen.length > 0 ? { implicated: chosen } : {})}
          {...(flagged.length > 0 ? { flagged } : {})}
        />
      </Bleed>
    </ViewBoundary>
  );
}

/** What an address's `filter` comes to for a place's kinds: what it can honor, said in words, and what it cannot. */
function narrowedFrom<S extends AnySchema>(store: Store<S>, kinds: readonly string[], filter: string | null): { readonly filter: string | null; readonly said: readonly string[]; readonly dropped: readonly string[] } {
  const conditions = filter ? (parseArrangement({ filter }).filter ?? []) : [];
  if (conditions.length === 0) return { filter: null, said: [], dropped: [] };
  const offers = kinds.map((kind) => arrangeable(store.schema, kind, { touched: offersTouches(store) }));
  const kept = conditions.filter((condition) => offers.some((offer) => offer.filters.some((one) => one.key === condition.key)));
  const dropped = conditions.filter((condition) => !kept.includes(condition)).map((condition) => `filter ${condition.key}`);
  const said = kept.filter((condition) => !(condition.key === "is" && condition.value === "any")).map((condition) => (condition.key === "is" ? `that are ${condition.value}` : `where ${condition.key} is ${condition.value}`));
  return { filter: kept.length > 0 ? formatArrangement({ filter: kept }).filter ?? null : null, said, dropped };
}

/**
 * A PICTURE NARROWED BY ITS ADDRESS (`?filter=stage:building`): the members
 * the filter keeps, in the words a list's arranging line writes, judged by
 * the same arranging the list page does (this face's chunk carries it
 * already). Every member when no filter is asked.
 */
function narrowed<S extends AnySchema, N extends { readonly id: string; readonly kind: string }>(store: Store<S>, members: readonly N[], filter: string | null | undefined, flagged: readonly string[]): readonly N[] {
  const conditions = filter ? (parseArrangement({ filter }).filter ?? []) : [];
  if (conditions.length === 0) return members;
  return arrange(members as never, { filter: conditions }, { schema: store.schema, graph: store.graph as never, flagged: new Set(flagged), ...(store.appTimeZone ? { timeZone: store.appTimeZone } : {}) }).nodes as unknown as readonly N[];
}

/**
 * ONE NAMED PICTURE, AND NOTHING ELSE: the lens registered under `as`, at
 * full size, over the kind's current members — for a host that wants the
 * picture without the app around it. The embed's picture face is this; a
 * page of the app's own may use it the same way.
 */
export function PlacePicture<S extends AnySchema>({
  store,
  views,
  as,
  invariantContext,
}: {
  readonly store: Store<S>;
  readonly views: NonNullable<PageContext<S>["views"]>;
  readonly as: string;
  readonly invariantContext?: PageContext<S>["invariantContext"];
}) {
  useStoreTick(store);
  const context: PageContext<S> = { store, views, ...(invariantContext ? { invariantContext } : {}) };
  const place = views.places().find((candidate) => candidate.as === as);
  if (!place) return null;
  return <LensOnPage context={context} place={place} />;
}

/*
 * A KIND'S OWN GROUP VIEW, AS ITS PICTURE. A group view the app wrote for a
 * kind (untitled, so not a place) is how the app draws that kind's records
 * together, and the home draws it as it draws a lens. A kind with none is
 * set as rows (`KindRows`), never pictured.
 */
function KindOnPage<S extends AnySchema>({ context, kind }: { context: PageContext<S>; kind: string }) {
  const { store, views, invariantContext } = context;
  const Group = views?.resolve(kind, { cardinality: "many", fidelity: "full" })?.view as ComponentType<ViewProps<S>> | undefined;
  if (!Group) return null;
  const plural = pluralOf(store, kind);
  const flagged = [...new Set(store.violations(invariantContext).flatMap((violation) => violation.nodeIds))];
  return (
    <ViewBoundary kind={kind} view={plural} said="">
      <Group nodes={membersOf(store, kind)} label={plural} fidelity="full" cardinality="many" mode="fullscreen" selected={false} {...(flagged.length > 0 ? { flagged } : {})} />
    </ViewBoundary>
  );
}

/**
 * ONE ENTRY OF THE GALLERY: a titled place, or a kind drawn by its default
 * picture. The places come first — they are the app's own ways of looking —
 * and a kind appears only when nothing was titled over it, so naming a lens
 * replaces the kind's card rather than adding to it.
 */
export interface GalleryEntry {
  readonly key: string;
  readonly kind: string;
  readonly title: string;
  readonly to: string;
  readonly place?: Place;
}

export function galleryOf<S extends AnySchema>(context: PageContext<S>): readonly GalleryEntry[] {
  const { store } = context;
  /*
   * IN THE DECLARATION'S ORDER (FR-80): the pictures by their kind's place
   * in `pages.order`, then a card for every kind with none — less the kinds
   * `pages.hide` leaves off the home, which keep their lists and links.
   */
  const order = arrangedKinds(context);
  const all = placesOf(context);
  // A host's view `pages.order` names (`view:<name>`) comes first, where it is named; the other pictures by their kind's place.
  const named = context.views?.arrangement?.()?.order ?? [];
  const rank = (place: Place) => {
    const at = place.name === undefined ? -1 : named.indexOf(`view:${place.name}`);
    return at >= 0 ? at - named.length : order.indexOf(place.kind);
  };
  // Each picture once: one over several kinds is one card, under the first of them in the declaration's order. A lens kept off the lists is a link's to reach, not the gallery's.
  const places = onePerPicture([...all].sort((a, b) => rank(a) - rank(b))).filter((place) => !place.hidden);
  const pictured = new Set(places.flatMap((place) => place.over ?? [place.kind]));
  return [
    ...places.map((place) => ({ key: placeKey(place), kind: place.kind, title: placeLabel(place, all, store.schema), to: pathOfPlace(context, place), place })),
    ...homeKinds(context)
      .filter((kind) => !pictured.has(kind))
      .map((kind) => ({ key: `kind:${kind}`, kind, title: pluralOf(store, kind), to: `/${pluralSlug(store.schema, kind)}` })),
  ];
}

/**
 * THE RECORDS THE GALLERY DRAWS (Roadmap f-problems-in-context): every
 * current member of each kind a card pictures — a place's own kinds, and
 * each kind with no picture of its own. What the home says of a broken
 * rule is said of these; a rule broken on a record of a kind the home
 * leaves off (`pages.hide`) is the bar's count's, not the home's.
 */
export function drawnInTheGallery<S extends AnySchema>(context: PageContext<S>): ReadonlySet<string> {
  const kinds = new Set(galleryOf(context).flatMap((entry) => (entry.place ? kindsOfPlace(context, entry.place) : [entry.kind])));
  return new Set([...kinds].flatMap((kind) => membersOf(context.store, kind).map((node) => node.id)));
}

/** Whether a gallery entry's picture holds anything: any current record of any kind it is over (a place's every kind, `kindsOfPlace`). */
export function pictureHolds<S extends AnySchema>(context: PageContext<S>, entry: GalleryEntry): boolean {
  return (entry.place ? kindsOfPlace(context, entry.place) : [entry.kind]).some((kind) => membersOf(context.store, kind).length > 0);
}

/** The nearest ancestor that scrolls up and down: the box a card comes into view in. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

/*
 * A PICTURE IS DRAWN AS IT COMES NEAR THE WINDOW. The home draws every
 * picture the app has, and each is a lens fetched and laid out over every
 * record it shows: on the Roadmap, a board, a coverage and a calendar a
 * phone's reader would scroll a screen or three to reach, fetched and drawn
 * before the page answered a press. A card's picture is drawn once it is
 * within half a screen of the window, and stays; until then its frame
 * stands empty. Where nothing can say what is in view (a test's document),
 * every picture is drawn at once.
 */
function useNearTheWindow(ref: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useLayoutEffect(() => {
    const element = ref.current;
    if (near || !element) return undefined;
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watch.disconnect();
        setNear(true);
      },
      { root: scrollerOf(element), rootMargin: "50% 0px" },
    );
    watch.observe(element);
    return () => watch.disconnect();
  }, [near, ref]);
  return near;
}

/*
 * THE HOME'S KINDS, TYPESET (feature:f-derived-home-gallery-unframed). Each
 * kind was a bordered frame of a fixed height holding its records scaled
 * down to ten pixels, empty space under them: a dashboard of thumbnails.
 * Now each is a section of the page: its name as a heading with how many,
 * its first records as the rows a home written as blocks draws (one grid
 * per list, a path in mono, a date at the edge in even figures), and the
 * way to the rest under them. Rules and spacing part them, never a box.
 * Two across where the page is wide and a kind's rows are a name and a
 * line; a row with more to say, and a picture, take the whole measure. A
 * picture is the lens at the size its page draws it, as much as a short
 * window of it shows, its foot fading where it goes on.
 */
const HOME_KINDS_CSS = `
.graview-home-kinds{container-type:inline-size;min-width:0}
.graview-home-kinds>div{display:grid;grid-template-columns:minmax(0,1fr);gap:48px 56px;align-items:start}
@container (min-width:56rem){.graview-home-kinds>div{grid-template-columns:repeat(2,minmax(0,1fr))}.graview-home-kinds>div>[data-graview-wide]{grid-column:1/-1}}
.graview-home-kind{display:grid;gap:10px;min-width:0}
.graview-home-kind>h2{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;margin:0}
.graview-home-kind>h2>a{color:inherit;text-decoration:none}
.graview-home-kind>h2>a:hover{text-decoration:underline 1px color-mix(in srgb,currentColor 40%,transparent);text-underline-offset:.18em}
.graview-home-kind>h2>span{font-family:var(--graview-font-body);font-size:var(--graview-text-small);font-weight:var(--graview-weight-body);color:var(--graview-ink-muted);font-variant-numeric:tabular-nums}
.graview-home-kind-more{justify-self:start}
.graview-home-picture{display:grid;grid-template-rows:minmax(0,1fr);max-height:22rem;overflow:hidden;color:inherit;text-decoration:none}.graview-home-picture[data-graview-waiting]{height:22rem}
.graview-home-kind[data-graview-wide]>[data-testid="kind-rows"]{max-width:56rem}
.graview-home-picture .graview-arrange{display:none}
`;

/** How many of a kind's records the home lists: a short page of them, fewer under the jobs. */
const HOME_ROWS = 5;
const HOME_ROWS_SMALL = 3;

/**
 * How a kind's records are listed on the home: as the rows its list draws,
 * unless the app wrote a card for it and no row, when its cards are drawn
 * as written (feature:f-start-apps-look-designed): a design's card is the
 * app's own picture of a record.
 */
function listedAs<S extends AnySchema>(context: PageContext<S>, kind: string): "row" | "card" {
  const own = (fidelity: "glyph" | "summary") => {
    const View = context.views?.lookup(kind as never, { cardinality: "one", fidelity });
    return View !== undefined && !isDefaultView(View as never);
  };
  return !own("glyph") && own("summary") ? "card" : "row";
}

/** Whether a kind's records say more than a name and a line (cards, or rows of three columns or more): they take the whole measure rather than half of it. */
function rowsAreWide<S extends AnySchema>(context: PageContext<S>, kind: string): boolean {
  if (listedAs(context, kind) === "card") return true;
  const View = context.views?.lookup(kind as never, { cardinality: "one", fidelity: "glyph" }) as { columns?: (nodes: readonly unknown[], graph: unknown) => { readonly columns: readonly unknown[] } | null } | undefined;
  if (!View || isDefaultView(View as never)) return false;
  const members = membersOf(context.store, kind);
  return (View.columns?.(members, context.store.graph)?.columns.length ?? 0) > 2;
}

/** Whether the app drew this kind's records together itself (a group view of its own, untitled): that picture is drawn, not rows. */
function drawsItsOwnGroup<S extends AnySchema>(context: PageContext<S>, kind: string): boolean {
  const Group = context.views?.resolve(kind, { cardinality: "many", fidelity: "full" })?.view;
  return Group !== undefined && !isDefaultView(Group as never);
}

/** A kind's first records as rows: the list a home written as blocks draws, its way to the rest said by the section, not the list. */
function KindRows<S extends AnySchema>({ context, kind, rows }: { context: PageContext<S>; kind: string; rows: number }) {
  const { store, views, invariantContext } = context;
  const links = useContext(SpecLinks);
  const as = listedAs(context, kind);
  const flagged = [...new Set(store.violations(invariantContext).flatMap((violation) => violation.nodeIds))];
  // The records a broken rule names come first, in their order, so what the headline is about is on the home under it (sort is stable).
  const named = flagged.filter((id) => store.graph.getNode(id)?.kind === kind);
  const source = `all('${kind.replace(/'/g, "\\'")}')`;
  const blocks = useMemo(
    () => compileBlocks([{ list: named.length === 0 ? source : `sort(${source}, if(id in [${named.map((id) => `'${id.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`).join(", ")}], 0, 1))`, as, limit: rows }]),
    [source, named.join(" "), rows, as],
  );
  if (!views) {
    // No views at all: the names, each the way to its record.
    const definition = store.schema.tryDefinition(kind);
    return (
      <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 4 }} data-testid="kind-rows">
        {[...membersOf(store, kind)].sort((a, b) => Number(!named.includes(a.id)) - Number(!named.includes(b.id))).slice(0, rows).map((node) => (
          <li key={node.id}>
            <Link to={recordPath(store.schema, kind, node.id)} style={plain}>
              {labelOf(definition, node)}
            </Link>
          </li>
        ))}
      </ul>
    );
  }
  const { more: _more, ...withoutMore } = links ?? { href: () => "", go: () => {} };
  return (
    <div data-testid="kind-rows">
      <SpecLinks.Provider value={links ? withoutMore : null}>
        <SpecPlace blocks={blocks} slot="place" view={`home.${kind}`} {...(flagged.length > 0 ? { flagged } : {})} />
      </SpecLinks.Provider>
    </div>
  );
}

/**
 * WHERE A PICTURE STOPS, IT STOPS BETWEEN LINES. A window onto a lens held
 * a fixed height and faded at its foot, and a row stood half in it: a name
 * grayed, the line under it sliced through. The window ends above the first
 * line its height would cut, so what it shows is whole and "All of it"
 * under it goes on. Measured where the picture is drawn, again as it resizes.
 */
function useCutAtAWholeLine(ref: RefObject<HTMLElement | null>, drawn: boolean): number | null {
  const [cut, setCut] = useState<number | null>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!drawn || !box || typeof ResizeObserver === "undefined") return undefined;
    const measure = () => {
      const most = parseFloat(getComputedStyle(box).maxHeight);
      const inner = box.firstElementChild;
      if (!inner || !Number.isFinite(most) || inner.scrollHeight <= most) return setCut(null);
      const top = box.getBoundingClientRect().top;
      const lines = [...inner.querySelectorAll("*")].filter((el) => el.childElementCount === 0 && (el.textContent ?? "").trim() !== "").map((el) => el.getBoundingClientRect()).filter((at) => at.height > 0);
      let at = most;
      for (let moved = true; moved; ) {
        moved = false;
        for (const line of lines) if (line.top - top < at && line.bottom - top > at) {
          at = line.top - top;
          moved = true;
        }
      }
      setCut(Math.max(0, Math.floor(at)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    // The window, what it holds, and the drawing inside: a lens that draws late grows only the last of them.
    for (let el = box.firstElementChild, depth = 0; el && depth < 4; el = el.firstElementChild, depth++) watch.observe(el);
    return () => watch.disconnect();
  }, [ref, drawn]);
  return cut;
}

/** A picture on the home, at the size its own page draws it: a window onto the lens, the whole of it a way to its page. */
function HomePicture<S extends AnySchema>({ context, entry }: { context: PageContext<S>; entry: GalleryEntry }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const near = useNearTheWindow(ref);
  const cut = useCutAtAWholeLine(ref, near);
  return (
    // The heading is the way in for a keyboard and a reader; the picture is the same way for a hand, said once.
    /*
     * A picture not drawn yet keeps the window's room (`data-graview-waiting`):
     * an empty one stood no height at all, so a home left at its foot came
     * back by Back in WebKit to a page too short to hold the place it was left.
     */
    <Link ref={ref} to={entry.to} tabIndex={-1} aria-hidden="true" aria-label={entry.title} className="graview-home-picture" data-testid={entry.place ? "place-picture" : "kind-picture"} {...(near ? {} : { "data-graview-waiting": "" })} {...(cut === null ? {} : { style: { height: cut } })}>
      <span inert style={{ display: "grid", gridTemplateRows: "minmax(0,1fr)", minWidth: 0, pointerEvents: "none" }}>
        {near ? (
          // Named by the section's heading, and drawn as its own page draws it: no frame, no title again, no tools a picture cannot use.
          <NamedAbove.Provider value={entry.title}>
            <ViewModeProvider mode="fullscreen">
              <SpecLinks.Provider value={null}>{entry.place ? <LensOnPage context={context} place={entry.place} /> : <KindOnPage context={context} kind={entry.kind} />}</SpecLinks.Provider>
            </ViewModeProvider>
          </NamedAbove.Provider>
        ) : null}
      </span>
    </Link>
  );
}

/** One kind, or one picture, on the home: a heading with how many, then its rows or its picture, then the way to the rest. */
function HomeSection<S extends AnySchema>({ context, entry, small, wide: spans }: { context: PageContext<S>; entry: GalleryEntry; small: boolean; wide: boolean }) {
  const { store, principal } = context;
  const pictured = entry.place !== undefined || drawsItsOwnGroup(context, entry.kind);
  const members = membersOf(store, entry.kind);
  const shown = small ? HOME_ROWS_SMALL : HOME_ROWS;
  const empty = !pictureHolds(context, entry);
  const beginning = empty
    ? kindFacts(store, entry.kind, {
        ...(principal ? { principal } : {}),
        ...(context.invariantContext ? { context: context.invariantContext } : {}),
      }).actions.affordances[0]
    : undefined;
  const plural = pluralOf(store, entry.kind).toLowerCase();
  return (
    <section className="graview-home-kind" data-testid={entry.place ? "place-section" : "kind-section"} data-graview-kind={entry.kind} {...(spans ? { "data-graview-wide": "" } : {})}>
      <h2 style={{ ...h2, ...(small ? { fontSize: "var(--graview-text-body)" } : {}) }}>
        <Link to={entry.to}>{entry.title}</Link>
        <span>{entry.place ? overOf(store, kindsOfPlace(context, entry.place), entry.place.across) : numberAsRead(members.length)}</span>
      </h2>
      {empty ? (
        <p style={{ ...quiet, margin: 0 }} data-testid="picture-empty">
          No {plural} yet{beginning ? `. Begin with “${beginning.label}”.` : "."}
        </p>
      ) : pictured ? (
        <>
          <HomePicture context={context} entry={entry} />
          {/* The picture fades where it goes on: the way to all of it, said as a kind's rows say theirs. */}
          <Link to={entry.to} className="graview-home-kind-more graview-spec-link graview-spec-see-all" data-testid="picture-more">
            All of it
          </Link>
        </>
      ) : (
        <>
          <KindRows context={context} kind={entry.kind} rows={shown} />
          {members.length > shown ? (
            <Link to={entry.to} className="graview-home-kind-more graview-spec-link graview-spec-see-all" data-testid="kind-more">
              {`+${numberAsRead(members.length - shown)} more · all ${plural}`}
            </Link>
          ) : null}
        </>
      )}
    </section>
  );
}

/**
 * THE HOME'S KINDS AND PICTURES, in the declaration's order: a picture and
 * a kind whose rows say more than a line across the page, two narrower
 * kinds side by side, paired in the order a reader meets them, so what is
 * read is what is drawn, left to right and down.
 */
export function Gallery<S extends AnySchema>({
  context,
  small = false,
  only,
}: {
  context: PageContext<S>;
  /** Under the jobs (f-design-composer): the same sections with fewer rows, what the app holds after what its people came to do. */
  small?: boolean;
  /** The pictures to draw, where not every one: the home with something in it draws none of a kind with nothing (f-built-in-home-few-records-no-zeros). */
  only?: (entry: GalleryEntry) => boolean;
}) {
  useStoreTick(context.store);
  const entries = only ? galleryOf(context).filter(only) : galleryOf(context);
  if (entries.length === 0) return null;
  // In the declaration's order: two narrow ones next to each other stand side by side; one alone, and every wide one, takes the measure.
  const spans = entries.map((entry) => entry.place !== undefined || drawsItsOwnGroup(context, entry.kind) || rowsAreWide(context, entry.kind));
  const laid = entries.map((entry, at) => ({ entry, wide: spans[at]! }));
  for (let at = 0; at < laid.length; at++) {
    if (laid[at]!.wide) continue;
    if (at + 1 < laid.length && !laid[at + 1]!.wide) at++;
    else laid[at] = { ...laid[at]!, wide: true };
  }
  return (
    <section className="graview-home-kinds" data-testid="gallery" {...(small ? { "data-small": "" } : {})}>
      <style>{HOME_KINDS_CSS}</style>
      <div>
        {laid.map(({ entry, wide: spans }) => (
          <HomeSection key={entry.key} context={context} entry={entry} small={small} wide={spans} />
        ))}
      </div>
    </section>
  );
}

/**
 * THE INDEX OF THE APP'S VIEWS, at its own address: the same gallery the
 * home lands on, for a link that means "every view" and nothing else.
 * Titled as the side nav heads them, "Views": a reader is not told which
 * are lists and which are pictures (Graview HQ feature:f-nav-one-list-of-places).
 */
export function DefaultPlacesPage<S extends AnySchema>({ context }: { context: PageContext<S> }) {
  const { store } = context;
  useStoreTick(store);
  const places = onePerPicture(placesOf(context)).filter((place) => !place.hidden);
  const entries = galleryOf(context);
  return (
    <PageMain context={context} style={wide}>
      <header style={{ display: "grid", gap: 12 }}>
        <p style={eyebrow}>{places.length === 0 ? "None of its own yet" : `${places.length} ${places.length === 1 ? "view" : "views"} of its own`}</p>
        <PageTitle context={context}>Views</PageTitle>
        <p style={lede}>
          {places.length === 0
            ? "Nothing here has a view of its own yet, so each kind is listed by its first records. Title a group view and it appears here by name."
            : "The ways this installation looks at what it holds — each one the same view the scene shows, here as a page."}
        </p>
      </header>
      {/* The same sections the home sets, every one, a kind with nothing in it saying what would begin it. */}
      {entries.length > 0 ? <div data-testid="places"><Gallery context={context} /></div> : null}
    </PageMain>
  );
}

/**
 * ONE PICTURE, FULL WIDTH: the lens over the kind's current members, what
 * it is a picture of, the way to its kind as a list, and the acts that
 * begin the kind beneath it. The other places are the bar's (FR-138). A pick inside it travels to the record — on a page, choosing a
 * thing means going to it.
 */
const SAID_ABOVE = { lede: true } as const;
const UNDER_THE_HEAD = { lede: false } as const;
/* The line under a place's title: the reading size, muted, the measure of a sentence. */
const ledeStyle: React.CSSProperties = { ...lede, textWrap: "pretty" };

/**
 * THE HEADLINE A BLOCKS LENS OPENS WITH, as the line under its page's title
 * (`lede` on its door): worked out as the lens works it out — the same
 * blocks, the same store, about no one record — so the page says what the
 * lens would have. Nothing for any other picture, or a headline that could
 * not be worked out.
 */
function ledeOf<S extends AnySchema>(context: PageContext<S>, opening: unknown): string | undefined {
  if (opening === undefined) return undefined;
  const [said] = resolveBlocks(compileBlocks([opening]), blockContextFor(context.store as never, null, null, context.brand ? { money: context.brand } : {}));
  return said?.t === "headline" && !said.problem && said.text.trim() !== "" ? said.text : undefined;
}

export function DefaultPlacePage<S extends AnySchema>({ context, asList }: { context: PageContext<S>; /** Drawn at its kind's list's address, which it opens as (`pages.lists.<kind>.opens`): headed as the list. */ asList?: Place }) {
  const { store, principal } = context;
  useStoreTick(store);
  const params = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const asked = decodeURIComponent(params["as"] ?? "");
  /* A crossing chosen on the picture, by what it joins (FR-111): the picture lights it and draws to its ends. */
  const [chosen, choose] = useState<{ readonly at: string; readonly ids: readonly string[] } | null>(null);
  const of = search.get("of");
  // Narrowed by its address (`?filter=stage:building`), as a list is: what a link or a view's navigate asked for.
  const askedNarrowed = search.get("filter");
  const places = placesOf(context);
  const place = asList ?? places.find((candidate) => candidate.as === asked && (!of || pluralSlug(store.schema, candidate.kind) === of));
  /*
   * AN OLDER ADDRESS STILL LANDS (format 2): a view's alias — a picture
   * folded into another, or a place that was only a kind's list — and a
   * kind's list named by its view's id go where that view is now.
   */
  // Two pictures one title named on two kinds were one address word with `?of=`: each has an id of its own now.
  const twin = place || !of ? undefined : (context.views?.items?.() ?? []).find((item) => typeof item.title === "string" && placeSlug(item.title) === asked && ofKinds(item).some((kind) => store.schema.tryDefinition(kind) && pluralSlug(store.schema, kind) === of));
  const named = place ? undefined : (twin ?? itemNamed(context.views?.items?.(), asked));
  const movedTo = named === undefined ? undefined : isListItem(named) ? (ofKinds(named)[0] !== undefined && store.schema.tryDefinition(ofKinds(named)[0]!) ? kindPath(store.schema, ofKinds(named)[0]!) : undefined) : named.id !== asked ? `/places/${encodeURIComponent(named.id)}` : undefined;
  if (!place && movedTo !== undefined) {
    const query = search.toString();
    return <Navigate to={`${movedTo}${query ? `?${query}` : ""}`} replace />;
  }
  if (!place) {
    return (
      <PageMain context={context}>
        <PageTitle context={context}>No picture is called that.</PageTitle>
        <p style={lede}>
          <Link to="/places" style={onward}>
            <Onward>Every view there is</Onward>
          </Link>
        </p>
      </PageMain>
    );
  }
  const plural = pluralOf(store, place.kind);
  /*
   * WHAT THE ADDRESS ASKED OF IT THAT IT CAN HONOR. A word it cannot be narrowed
   * by (`?filter=nonsense:1`) narrows nothing, so it is not said to, and is
   * named as a list names one. `is:any` only widens: there is nothing to say.
   */
  const narrowing = narrowedFrom(store, kindsOfPlace(context, place), askedNarrowed);
  const narrowedTo = narrowing.filter;
  /*
   * A PLACE OF WORDS AND CARDS FLOWS WITH THE PAGE. A picture — a board, a
   * calendar — fills a frame most of the window tall and scrolls inside it;
   * a place drawn from blocks is a column of headings and cards, and in that
   * frame a list of cards became a box of its own to scroll, under the
   * page's own scroll. It is drawn in the page's column, as long as it is.
   */
  const drawnBy = context.views?.resolve(place.kind, { cardinality: "many", fidelity: "full" }, place.as)?.view as { flows?: boolean; scrollsWithPage?: boolean; creates?: boolean; ownHeading?: boolean } | undefined;
  const flows = drawnBy?.flows === true;
  // A picture that reads down the page — a coverage's table — stands in the page's column with no frame and scrolls with it, as a place of blocks does.
  const unframed = flows || drawnBy?.scrollsWithPage === true;
  /* A view that draws its own heading (Roadmap f-place-header-repeats-view-title): the title is said to a screen reader only, and no count. */
  const ownHeading = drawnBy?.ownHeading === true;
  /* Across the whole page at every width (Roadmap f-views-bleed-full-width): the lens's region spans it, and a view that says its own heading starts right under the bar. */
  const full = bleedsFull(drawnBy);
  /*
   * A PLACE THAT IS READ, NOT WRITTEN. Every place ended with the forms
   * that begin its kind; on a summary or a report that is a form nobody
   * came for. A lens declared `"create": false` leaves them off — the
   * kind's list and the bar still offer them.
   */
  const creates = drawnBy?.creates !== false;
  const headline = ledeOf(context, (drawnBy as { lede?: unknown } | undefined)?.lede);
  /* A view that is its kind's list page as well (FR-203): its list is this picture again, so it is not offered as another way to see them. */
  const isTheList = drawnBy !== undefined && context.views !== undefined && listPageViewOf(context.views, place.kind)?.view === drawnBy;
  const facts = kindFacts(store, place.kind, {
    ...(principal ? { principal } : {}),
    ...(context.invariantContext ? { context: context.invariantContext } : {}),
  });
  const creators = !creates ? [] : facts.actions.affordances
    .map((affordance) => ({ affordance, mutation: store.allMutations().find((m) => m.name === affordance.mutation) }))
    .filter((entry): entry is { affordance: typeof entry.affordance; mutation: NonNullable<typeof entry.mutation> } => entry.mutation !== undefined);
  return (
    <PageMain context={context} style={{ ...wide, gap: "var(--graview-space-6, 32px)" }} spans={full} {...(full && ownHeading ? { bleedTop: "full" as const } : {})}>
      {/*
        * No eyebrow over the title: "A PICTURE OF TASKS" said what the title
        * and the line under it say, and linked where "All tasks as a list"
        * links two lines down.
        */}
      <header style={{ display: "grid", gap: "var(--graview-space-2, 8px)" }}>
        {/* The section the picture is in, when the app named one (Roadmap gv-pages-where-am-i). */}
        <HeadTrail context={context} />
        <PageTitle context={context} unseen={ownHeading}>{asList ? plural : place.title}</PageTitle>
        {/*
          * WHAT THE PICTURE IS, NOT WHAT ONE OF ITS MEMBERS IS: how much is
          * in it, and — over two kinds — what it is across. The kind's own
          * description is in the singular, about a member, and leads the
          * kind's list page where it reads correctly. A lens that opens with a
          * headline says it here instead (`ledeOf`): one heading, one line.
          */}
        {ownHeading ? null : (
          <p style={ledeStyle} data-testid="place-lede" {...(headline !== undefined ? { "data-graview-lede": "headline" } : {})}>
            {headline ?? `${overOf(store, kindsOfPlace(context, place), place.across)}.`}
          </p>
        )}
        {/* A picture drawn from blocks lists what its blocks say (their own `where`), so it is not said to be narrowed. */}
        {askedNarrowed && !flows && narrowing.dropped.length > 0 ? (
          <p style={{ ...quiet, margin: 0 }} data-testid="place-dropped">
            This link asked for {narrowing.dropped.join(", ")}, which {plural.toLowerCase()} cannot be arranged by; the rest is shown.
          </p>
        ) : null}
        {narrowing.said.length > 0 && !flows ? (
          <p style={{ ...quiet, margin: 0 }} data-testid="place-narrowed">
            {`Only those ${narrowing.said.join(" and ")}. `}
            <Link to={`?${(() => {
              const rest = new URLSearchParams(search);
              rest.delete("filter");
              return rest.toString();
            })()}`} style={{ ...link, ...quiet }}>
              Show all
            </Link>
          </p>
        ) : null}
        {/*
          * What belongs to the picture alone: its kind as a list. The other places are the bar's (FR-138).
          * A view that draws its own heading draws what is above it too (Roadmap f-views-work-end-to-end):
          * "All playlists as a list →" over a view that says "Playlists" and its own links said it twice.
          */}
        {ownHeading ? null : (
          <p style={{ ...quiet, margin: 0, display: "flex", flexWrap: "wrap", gap: "4px 16px" }}>
            {kindsOfPlace(context, place).filter((kind) => !(isTheList && kind === place.kind)).map((kind, index) => (
              <Link key={kind} to={`/${pluralSlug(store.schema, kind)}${kindListOf(context.views?.items?.(), kind)?.opens !== undefined || (context.views !== undefined && listPageViewOf(context.views, kind) !== undefined) ? `?drawn=${BUILT_IN}${narrowedTo && kind === place.kind ? `&filter=${encodeURIComponent(narrowedTo)}` : ""}` : narrowedTo && kind === place.kind ? `?filter=${encodeURIComponent(narrowedTo)}` : ""}`} style={{ ...onward, ...quiet }} {...(index === 0 ? { "data-testid": "place-as-list" } : {})}>
                <Onward>All {(kind === place.kind ? plural : pluralOf(store, kind)).toLowerCase()} as a list</Onward>
              </Link>
            ))}
          </p>
        )}
      </header>
      {/*
        * The lens's own region: as wide as the column and most of the window
        * tall — a lens fills what it is given, and given nothing it is a
        * header — scrolling inside itself when the picture is bigger, never
        * the document. A one-row grid is what stretches the lens to it.
        */}
      {/*
        * A FRAME THAT SCROLLS IS A BOX THE KEYBOARD REACHES (Roadmap
        * f-view-a11y-audit): the picture scrolls inside it, so it takes Tab
        * and is named for the place — what a person on a keyboard scrolls
        * with the arrows and a screen reader says as they enter. A group,
        * not a region: a view drawn in it is the region of that name
        * already, and two landmarks of one name say nothing apart. A place
        * that flows with the page scrolls with the page.
        */}
      {/* Across the whole page at every width, frame and all, where the view says `bleed: "full"`. */}
      <Bleed when={full} full={full}>
      <div
        data-testid="place-lens"
        data-flows={flows ? "" : undefined}
        data-graview-unframed={unframed ? "" : undefined}
        {...(unframed ? {} : { role: "group", "aria-label": place.title, tabIndex: 0 })}
        style={
          unframed
            ? { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", maxWidth: "100%" }
            : {
                height: "min(72vh, 760px)",
                display: "grid",
                gridTemplateRows: "minmax(0, 1fr)",
                overflow: "auto",
                maxWidth: "100%",
                borderRadius: 12,
                border: "1px solid var(--graview-edge)",
                background: "var(--graview-panel)",
              }
        }
        onClick={(event) => {
          const picked = (event.target as HTMLElement | null)?.closest("[data-graview-pick]");
          const id = picked?.getAttribute("data-graview-pick");
          /*
           * A MARK OF A RELATION IS CHOSEN WHERE IT IS (FR-111). A coverage
           * cell is the crossing of two records, not a page of either: it
           * went to the column's page, so Ryan × SEO opened SEO. It stays,
           * lit with its row and its column; their names go to their pages.
           */
          const joins = picked?.getAttribute("data-graview-joins");
          if (joins) {
            try {
              const ids: unknown = JSON.parse(joins);
              if (Array.isArray(ids) && ids.every((one) => typeof one === "string")) {
                event.preventDefault();
                choose({ at: placeKey(place), ids });
                return;
              }
            } catch {
              // Not a list of ids: the mark is a plain pick.
            }
          }
          if (!id) return;
          const node = store.graph.getNode(id);
          if (!node) return;
          event.preventDefault();
          navigate(recordPath(store.schema, node.kind, id));
        }}
      >
        {/*
          * ONE TITLE, ONE FRAME (feature:f-designed-apps-next-pass): the page's
          * heading names the place, so the lens's panel does not say it again,
          * and where the place draws no frame the panel is the page — no card,
          * border and scroll box of its own inside the page's — as the map's
          * panel draws a lens.
          */}
        <NamedAbove.Provider value={place.title}>
          {/* Only where the place draws no frame: a framed lens keeps its panel's own scroller inside the frame. */}
          <AsThePage when={unframed}>
            <PlacePageHead.Provider value={headline !== undefined ? SAID_ABOVE : UNDER_THE_HEAD}>
              <PageOfItsOwn.Provider value={`place ${placeKey(place)}`}>
                <LensOnPage context={context} place={place} filter={narrowedTo} bled={full} {...(chosen?.at === placeKey(place) ? { chosen: chosen.ids } : {})} />
              </PageOfItsOwn.Provider>
            </PlacePageHead.Provider>
          </AsThePage>
        </NamedAbove.Provider>
      </div>
      </Bleed>
      {/* The acts, at a reading width: a form as wide as a gallery is a form nobody can scan. */}
      {creators.length > 0 ? (
        <div style={{ maxWidth: 760, display: "grid", gap: 40 }} data-testid="place-creators">
          {creators.map(({ affordance, mutation }) => (
            <section key={affordance.id} style={{ ...rule, display: "grid", gap: 14 }}>
              <h2 style={h2}>{mutation.title ?? mutation.name}</h2>
              {mutation.description ? <p style={{ ...quiet, margin: 0, maxWidth: "58ch" }}>{mutation.description}</p> : null}
              <DerivedForm store={store} mutation={mutation} prefilled={affordance.args} open={affordance.open} label={affordance.label} {...(principal ? { principal } : {})} />
            </section>
          ))}
        </div>
      ) : null}
    </PageMain>
  );
}

/** A lens drawn as the page itself (the panel's page variant), where its place draws no frame; else as its place's frame holds it. */
function AsThePage({ when, children }: { readonly when: boolean; readonly children: ReactNode }) {
  return when ? <ViewModeProvider mode="fullscreen">{children}</ViewModeProvider> : <>{children}</>;
}
