import { counted, isCurrent, isListItem, itemNamed, kindListOf, kindPath, ofKinds, offersTouches, labelOf, onePerPicture, placeLabel, placeSlug, sharesItsName, type AnySchema, type Store, type Place } from "@graview/core";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { kindFacts } from "./facts.js";
import { ViewBoundary } from "@graview/react/drawing";
import { PageOfItsOwn, ViewModeProvider, bleeds, bleedsFull, isDefaultView, listPageViewOf, type ViewProps } from "@graview/react/provider";
import { arrange, arrangeable, formatArrangement, parseArrangement } from "@graview/core/arrange";
import { useLayoutEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { DerivedForm } from "./form.js";
import { placePath, pluralSlug, recordPath } from "./registry.js";
import { type PageContext, useStoreTick } from "./page-context.js";
import {
  DISPLAY,
  Glance,
  KindMark,
  glanceRuns,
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
import { NamedAbove, PlacePageHead, SpecLinks } from "@graview/primitives/pages";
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
 * A KIND WITH NO PICTURE OF ITS OWN, DRAWN ANYWAY.
 *
 * `registerDefaultViews` titles nothing, so a new app has no places — and
 * until the gallery, no pictures on its pages at all. A group view the app
 * wrote for the kind (untitled, so not a place) is the picture; the
 * framework's own group view is a panel of six chips in the corner of a
 * frame, so the card draws a CONTACT SHEET instead: each member at summary
 * fidelity — the same card the scene stands in the district — laid out in
 * rows. Given no registry whatsoever the members are named as chips, so the
 * card is still a picture of what is there rather than a blank.
 */
function KindOnPage<S extends AnySchema>({ context, kind }: { context: PageContext<S>; kind: string }) {
  const { store, views, invariantContext } = context;
  const members = membersOf(store, kind);
  const definition = store.schema.tryDefinition(kind);
  const plural = pluralOf(store, kind);
  const group = views?.resolve(kind, { cardinality: "many", fidelity: "full" });
  const Group = group?.view as ComponentType<ViewProps<S>> | undefined;
  const flagged = [...new Set(store.violations(invariantContext).flatMap((violation) => violation.nodeIds))];
  if (Group && !isDefaultView(Group)) {
    return (
      <ViewBoundary kind={kind} view={plural} said="">
        <Group nodes={members} label={plural} fidelity="full" cardinality="many" mode="fullscreen" selected={false} {...(flagged.length > 0 ? { flagged } : {})} />
      </ViewBoundary>
    );
  }
  const Summary = views?.resolve(kind, { cardinality: "one", fidelity: "summary" })?.view as ComponentType<ViewProps<S>> | undefined;
  /*
   * THE FRAMEWORK'S OWN CARD IS NOT DRAWN HERE (feature:f-start-apps-look-designed). Its
   * summary is the scene's: a bordered panel with a chip per fact, each chip
   * a border and a dot of its own — so a kind's picture on the home was a
   * box of boxes of boxes, the facts cut mid-word. The sheet says each record
   * as the list page does: its name, and its glance under it in quiet words,
   * spacing between them and no frame but the picture's. A card the app
   * wrote (a spec's, a host's view) is the app's picture, and is drawn.
   */
  const ownCard = Summary !== undefined && !isDefaultView(Summary);
  // A typeset entry is a third of a card's height, so the frame holds half as many again.
  const SHEET = ownCard ? 8 : 12;
  const shown = members.slice(0, SHEET);
  return (
    <div
      data-testid="kind-sheet"
      style={
        // From the top, as a page is read: a sheet longer than the frame runs off its foot, never off its head.
        ownCard
          ? { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gridAutoRows: "max-content", alignContent: "start", gap: 12, padding: 24 }
          : Summary
            ? { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gridAutoRows: "max-content", alignContent: "start", gap: "18px 28px", padding: "24px 28px" }
            : { display: "flex", flexWrap: "wrap", alignContent: "start", gap: "10px 24px", padding: "24px 28px" }
      }
    >
      {shown.map((node) =>
        ownCard ? (
          <Summary
            key={node.id}
            node={node}
            fidelity="summary"
            cardinality="one"
            mode="fullscreen"
            selected={false}
            {...(flagged.includes(node.id) ? { flagged: [node.id] } : {})}
          />
        ) : Summary ? (
          <SheetEntry key={node.id} node={node} definition={definition} flagged={flagged.includes(node.id)} />
        ) : (
          <span key={node.id} style={{ fontWeight: 500, color: "var(--graview-ink)" }}>
            {labelOf(definition, node)}
          </span>
        ),
      )}
      {members.length > SHEET ? (
        <span style={{ ...quiet, alignSelf: "center", padding: "0 6px" }}>
          +{members.length - SHEET} more {plural.toLowerCase()}
        </span>
      ) : null}
    </div>
  );
}

/** One record on a kind's sheet: its name, a broken rule's mark beside it, and its glance in quiet words under it. */
function SheetEntry({ node, definition, flagged }: { readonly node: { id: string; kind: string } & Record<string, unknown>; readonly definition: Parameters<typeof labelOf>[0]; readonly flagged: boolean }) {
  const name = labelOf(definition, node);
  const runs = glanceRuns(node, definition as Parameters<typeof glanceRuns>[1], name);
  return (
    <span data-testid="sheet-entry" style={{ display: "grid", gap: 3, minWidth: 0, alignContent: "start" }}>
      <span style={{ fontWeight: 600, lineHeight: 1.3, overflowWrap: "anywhere", color: flagged ? "var(--graview-warn)" : "var(--graview-ink)" }}>
        {name}
        {flagged ? <span aria-label="a rule is broken here"> ⚠</span> : null}
      </span>
      {runs.length > 0 ? (
        <span style={{ fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          <Glance runs={runs} />
        </span>
      ) : null}
    </span>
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

/**
 * The scale a picture is drawn at inside its card. The frame's width is
 * measured and the lens is laid out WIDER than the card by this factor, so
 * its type lands near ten pixels whether the card is 560 wide on a desk or
 * 358 on a phone — the same legibility at every width, rather than a fixed
 * natural width that was readable in one column and mush in the other.
 */
const PICTURE_SCALE = 0.72;
/** A frame's width before anything has measured it: about half of a desk's two-across gallery. */
const PICTURE_WIDTH_UNMEASURED = 540;
const PICTURE_ASPECT = 16 / 10;

function useMeasuredWidth(fallback: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const measured = element.getBoundingClientRect().width;
      if (measured > 0) setWidth((was) => (Math.abs(was - measured) < 0.5 ? was : measured));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return { ref, width };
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

/**
 * A CARD OF THE GALLERY: the picture drawn live and inert — nothing in it is
 * a second control — with its name and how much it is over. The whole card
 * is the way to the picture's page. A picture with nothing in it says so and
 * names the act that would begin it, rather than showing a blank frame.
 */
export function GalleryCard<S extends AnySchema>({ context, entry, small = false }: { context: PageContext<S>; entry: GalleryEntry; /** Under the jobs: its name at the reading size. */ small?: boolean }) {
  const { store, brand, principal } = context;
  const { ref, width } = useMeasuredWidth(PICTURE_WIDTH_UNMEASURED);
  const near = useNearTheWindow(ref);
  const natural = width / PICTURE_SCALE;
  // Empty only where nothing it is over holds a record: a picture over several kinds is not empty while any of them holds one.
  const empty = !pictureHolds(context, entry);
  const definition = store.schema.tryDefinition(entry.kind);
  const beginning =
    empty
      ? kindFacts(store, entry.kind, {
          ...(principal ? { principal } : {}),
          ...(context.invariantContext ? { context: context.invariantContext } : {}),
        }).actions.affordances[0]
      : undefined;
  const isPlace = entry.place !== undefined;
  return (
    <Link
      to={entry.to}
      data-testid={isPlace ? "place-card" : "kind-card"}
      className="graview-gallery-card"
      style={{ ...plain, display: "grid", gap: 10, alignContent: "start", minWidth: 0 }}
    >
      <span
        ref={ref}
        data-testid={isPlace ? "place-picture" : "kind-picture"}
        aria-hidden="true"
        inert
        style={{
          display: "block",
          position: "relative",
          width: "100%",
          aspectRatio: `${PICTURE_ASPECT}`,
          overflow: "hidden",
          borderRadius: 12,
          border: "1px solid var(--graview-edge)",
          background: "var(--graview-panel)",
          pointerEvents: "none",
        }}
      >
        {/* A lens fills what it is given, so it is given the whole frame at natural size, stretched by a one-row grid, and scaled down to the card. */}
        <span
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: natural,
            height: natural / PICTURE_ASPECT,
            display: "grid",
            gridTemplateRows: "minmax(0, 1fr)",
            transform: `scale(${PICTURE_SCALE})`,
            transformOrigin: "0 0",
          }}
        >
          {/*
            * A PICTURE IN A LINK LINKS NOWHERE ITSELF (the ninth walk, W-200): the
            * card is the link, so the records a lens draws in it are not, or a
            * board's cards nested an <a> in this one — markup a browser's parser
            * takes apart, and React says so on every visit to the home.
            */}
          {near ? (
            <SpecLinks.Provider value={null}>
              {entry.place ? <LensOnPage context={context} place={entry.place} /> : <KindOnPage context={context} kind={entry.kind} />}
            </SpecLinks.Provider>
          ) : null}
        </span>
        {empty ? (
          <span
            data-testid="picture-empty"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeContent: "center",
              justifyItems: "center",
              gap: 2,
              padding: 20,
              textAlign: "center",
            }}
          >
            <span
              style={{
                display: "grid",
                gap: 2,
                padding: "10px 16px",
                borderRadius: 10,
                border: "1px solid var(--graview-edge)",
                background: "var(--graview-ground)",
                color: "var(--graview-ink)",
              }}
            >
              <span style={{ fontFamily: DISPLAY, fontWeight: "var(--graview-weight-display)" }}>No {pluralOf(store, entry.kind).toLowerCase()} yet</span>
              {beginning ? <span style={quiet}>Begin with “{beginning.label}”</span> : null}
            </span>
          </span>
        ) : null}
      </span>
      <span style={{ display: "grid", gap: 2, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {isPlace ? null : <KindMark kind={entry.kind} brand={brand} schema={store.schema} size={8} />}
          <span style={{ fontFamily: DISPLAY, fontSize: small ? "var(--graview-text-body)" : "var(--graview-text-heading)", fontWeight: "var(--graview-weight-display)", lineHeight: 1.3, overflowWrap: "anywhere", textWrap: "balance" }}>{entry.title}</span>
        </span>
        <span style={quiet}>
          {entry.place ? overOf(store, kindsOfPlace(context, entry.place), entry.place.across) : overOf(store, entry.kind)}
          {!isPlace && definition?.description ? ` · ${definition.description}` : null}
        </span>
      </span>
    </Link>
  );
}

/** A place as a card — the gallery's card, over one titled picture. */
export function PlaceCard<S extends AnySchema>({ context, place }: { context: PageContext<S>; place: Place }) {
  return <GalleryCard context={context} entry={{ key: placeKey(place), kind: place.kind, title: place.title, to: pathOfPlace(context, place), place }} />;
}

export const cards: React.CSSProperties = {
  display: "grid",
  gap: "32px 28px",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(420px, 100%), 1fr))",
};

/** The gallery under the jobs: the same cards, smaller — two across at a phone's width, three or four on a desk. */
const smallCards: React.CSSProperties = {
  display: "grid",
  gap: "20px 16px",
  gridTemplateColumns: "repeat(auto-fill, minmax(clamp(140px, 22%, 260px), 1fr))",
};

/*
 * A card's frame answers the hand: its edge brightens under the pointer and
 * under focus. A stylesheet rather than state, because a hundred cards
 * should not each hold a hover flag, and because a focus ring drawn by the
 * browser on a whole card is the right ring.
 */
const GALLERY_CSS = `
.graview-gallery-card > span:first-child { transition: border-color 160ms ease, box-shadow 160ms ease; }
.graview-gallery-card:hover > span:first-child,
.graview-gallery-card:focus-visible > span:first-child { border-color: var(--graview-edge-bright); box-shadow: 0 1px 0 var(--graview-edge), 0 10px 30px -18px var(--graview-ink); }
`;

/**
 * THE GALLERY: every picture the app has, large and live, and a card for
 * every kind that has none — so no installation lands on an empty page,
 * and the pictures are the biggest thing on it.
 */
export function Gallery<S extends AnySchema>({
  context,
  small = false,
  only,
}: {
  context: PageContext<S>;
  /** Under the jobs (f-design-composer): the same pictures, three across a desk and two a phone, what the app holds after what its people came to do. */
  small?: boolean;
  /** The pictures to draw, where not every one: the home with something in it draws none of a kind with nothing (f-built-in-home-few-records-no-zeros). */
  only?: (entry: GalleryEntry) => boolean;
}) {
  useStoreTick(context.store);
  const entries = only ? galleryOf(context).filter(only) : galleryOf(context);
  if (entries.length === 0) return null;
  return (
    <section style={small ? smallCards : cards} data-testid="gallery" {...(small ? { "data-small": "" } : {})}>
      <style>{GALLERY_CSS}</style>
      {entries.map((entry) => (
        <GalleryCard key={entry.key} context={context} entry={entry} small={small} />
      ))}
    </section>
  );
}

/**
 * THE INDEX OF PICTURES, at its own address: the same gallery the home
 * lands on, for a link that means "the pictures" and nothing else.
 */
export function DefaultPlacesPage<S extends AnySchema>({ context }: { context: PageContext<S> }) {
  const { store } = context;
  useStoreTick(store);
  const places = onePerPicture(placesOf(context)).filter((place) => !place.hidden);
  const entries = galleryOf(context);
  return (
    <PageMain context={context} style={wide}>
      <header style={{ display: "grid", gap: 12 }}>
        <p style={eyebrow}>{places.length === 0 ? "None of its own yet" : `${places.length} ${places.length === 1 ? "picture" : "pictures"}`}</p>
        <PageTitle context={context}>Pictures</PageTitle>
        <p style={lede}>
          {places.length === 0
            ? "Nothing here has a picture of its own yet, so each kind is drawn as the scene draws it. Title a group view and it appears here by name."
            : "The ways this installation looks at what it holds — each one the same picture the scene shows, here as a page."}
        </p>
      </header>
      {entries.length > 0 ? (
        <div style={cards} data-testid="places">
          {entries.map((entry) => (
            <GalleryCard key={entry.key} context={context} entry={entry} />
          ))}
        </div>
      ) : null}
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
            <Onward>The pictures there are</Onward>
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
