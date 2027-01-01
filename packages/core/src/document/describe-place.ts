import { readSeen } from "../count-seen.js";
import { mapPointOf } from "../map-point.js";
import { lowerFirst } from "../capital.js";
import type { GraviewApp } from "../app.js";
import type { AnyGraphNode, GraphReader } from "../graph/types.js";
import type { Principal } from "../permissions/types.js";
import type { Store } from "../store.js";
import { declaredLenses, orderKinds } from "../places.js";
import { placesOf, type AppPlace } from "../app-places.js";
import { listSeenBy, seesByRole } from "../views/seen-by-role.js";
import { arrangedPagesOf, itemsOf } from "../view-items.js";
import type { AnySchema } from "../schema/schema.js";
import { fieldWords, humanizeField, isCurrent, labelOf, pluralOf } from "../schema/define-node.js";
import { pageSections, readableFields, whoIn } from "../schema/reading.js";
import { recordPath } from "../views/types.js";
import { isoToday } from "../days.js";
import { columnMoves, columnOf, statusColumns } from "../columns.js";
import { coverageParts } from "./describe-coverage.js";
import type { DescribedFact, DescribedHostView, DescribedItem, DescribedMasthead, DescribedPart, DescribedProblem, DescribePlaceResult, PlaceDescription } from "./described.js";
import { sortForGrid } from "../grid-sort-order.js";
import type { ResolvedBlock } from "./blocks.js";
import { resolveFor, type ResolveForOptions } from "./resolve-for.js";
import { homeSaysTheLine } from "./says-the-line.js";
import { openingSaid, saysCount } from "./says-count.js";
import { computedValues, withComputed, type ComputedRecord, type PlainComputed } from "./computed-values.js";
import { computedOf } from "./computed.js";
import { isInlineSvg, logoOf, markHref } from "../theme/marks.js";
import { excerptOf, markdownWords } from "../excerpt-of.js";
import { visitorForm, type VisitorForm } from "../mutations/visitor-form.js";
import { creatingActs, describeActForm, describeVisitorForm, formLines } from "./describe-forms.js";
import type { DescribedForm, DescribedVideo } from "./described.js";

/*
 * WHAT A PLACE SHOWS, WITHOUT A BROWSER (FR-89).
 *
 * A chat that has just changed an app wants to know what a person now
 * sees — on a phone, as a partner — before it says "done". It cannot open
 * a browser; it can ask this. `describePlace` says what a place shows one
 * seat: its headings, its figures as they are drawn, its lists with each
 * record's title and what its card or row says, the headings of a grouped
 * list, the words an empty list says, and any problem — a block that
 * could not be worked out, an expression refused. As data, and as text.
 *
 * It is not a second renderer. A place's blocks are worked out by
 * `resolveBlocks`, which is what the faces draw from; the graph is the
 * seat's own (`store.seenBy`), so a partner is told of exactly the offers
 * the partner's face lists. What a listed record says is what the face
 * draws for it: its kind's card or row spec, resolved the same way, or —
 * for a kind with none — the default card's title and glance, or the
 * default row's title.
 *
 * Width changes layout, not content, today: no block is hidden at 390.
 * What it does change is said — a card list's columns (one on a phone).
 */

export interface DescribePlaceOptions<S extends AnySchema> {
  /** The app whose place this is: its home, lenses, views and arrangement. */
  readonly app: GraviewApp<S>;
  /** The viewport's width in CSS pixels; 390 is a phone. 1440 when unsaid. */
  readonly width?: number;
  /** The day it is, for dates said relatively; today when unsaid. */
  readonly today?: string;
  /**
   * The views the host keeps, by their manifests (`DescribedHostView`). A
   * record's page whose kind has a view of one says where it is drawn — at
   * the head, then the kind's page slot, then the facts — or, where the
   * view replaces the page, the view alone, and that the slot is not drawn.
   * A kind's list page whose kind has a view of many that replaces the page
   * is that view under the heading (FR-203).
   */
  readonly views?: readonly DescribedHostView[];
}

/** The sentence a view that asked for WebGL is said with where a picture of its place could not draw it (Graview HQ feature:f-frame-view-poster-for-pictures). */
const WEBGL_NOT_DRAWN = "this view asked for WebGL, which pictures can't draw";

/** What a view the host keeps asked for that its picture could not draw, as its part says it: never described as drawn. */
function notDrawnOf(view: Pick<DescribedHostView, "asked" | "poster"> | undefined): { readonly asked?: readonly "webgl"[]; readonly notDrawn?: string; readonly poster?: true } {
  if (!view?.asked?.includes("webgl")) return {};
  return { asked: ["webgl"], notDrawn: WEBGL_NOT_DRAWN, ...(typeof view.poster === "string" && view.poster !== "" ? { poster: true as const } : {}) };
}

/**
 * A PAGE SLOT A VIEW SHADOWS: a kind whose page blocks (`views.<kind>.page`)
 * are never drawn, because the host keeps a view of one of its records that
 * replaces the page (`replaces: "page"`). A view that does not replace the
 * page draws the slot under it, so it shadows nothing. For a host's problems
 * beside `graview check`'s, which does not see the host's views.
 */
export function shadowedPageSlots(app: Pick<GraviewApp<AnySchema>, "viewSpecs" | "schema">, views: readonly DescribedHostView[]): readonly DescribedProblem[] {
  const specs = (app.viewSpecs ?? {}) as Readonly<Record<string, { page?: readonly unknown[] }>>;
  return views
    .filter((view) => view.cardinality === "one" && view.replaces === "page" && (specs[view.attach]?.page?.length ?? 0) > 0)
    .map((view) => {
      const noun = kindWord(app.schema, view.attach, 1);
      return { at: `views.${view.attach}.page`, says: `The view "${view.name}" replaces ${withArticle(noun)}'s page, so its page slot is never drawn: leave out replaces to draw the slot under the view, or draw what the slot says in the view.` };
    });
}

const withArticle = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;

/** Cards are at least 15rem, with 10px between, in a column of the face's width less its gutters. */
const CARD = 240;
const GAP = 10;
const FACE = 1160;
const GUTTERS = 40;
const PHONE = 640;
/** How deep a list's records say their own lists before they are names, as the faces draw them. */
const MAX_LIST_DEPTH = 3;

const columnsAt = (width: number) => Math.max(1, Math.floor((Math.min(width, FACE) - GUTTERS + GAP) / (CARD + GAP)));

/**
 * Say what a place shows one seat. `place` is a `placesOf` entry or its
 * slug ("home", "the-offers", "offers"), or a record's id. A place nobody
 * declared is refused with the places there are.
 */
export function describePlace<S extends AnySchema>(store: Store<S>, principal: Principal, place: string | AppPlace, options: DescribePlaceOptions<S>): DescribePlaceResult {
  const { app } = options;
  const width = options.width ?? 1440;
  const today = options.today ?? store.today() ?? isoToday(app.brand?.timeZone);
  const seen = store.seenBy(principal);
  const schema = seen.schema as AnySchema;
  const graph = seen.graph as unknown as GraphReader;
  // A kind's current records, as every list this place draws reads them.
  const current = (kind: string) => graph.nodesOfKind(kind).filter((node) => isCurrent(schema.tryDefinition(kind), node));
  /* Only the host's views this seat is drawn (Graview HQ feature:f-places-and-views-by-role): one said for roles it holds none of is told of nowhere here. */
  const hostViews = options.views?.filter((view) => seesByRole(view.roles, principal));
  // A titled view of many the host keeps is a place of the app's, by the slug the router gives it; only the places this seat is drawn.
  const places = placesOf(app as never, { ...(hostViews ? { views: hostViews } : {}), principal });
  const asked = typeof place === "string" ? place.trim() : place.slug;
  const samePlace = (one: AppPlace, other: AppPlace) => one.slug === other.slug && one.kind === other.kind;
  /* A place handed whole is described only where it is one of this seat's, or no place of the app's at all. */
  const handed = typeof place === "string" ? undefined : places.find((one) => samePlace(one, place)) ?? (placesOf(app as never, options.views ? { views: options.views } : {}).some((one) => samePlace(one, place)) ? undefined : place);
  const found = typeof place === "string" ? places.find((one) => one.slug === asked || one.title === asked || one.address === asked) : handed;
  const record = !found && typeof place === "string" ? graph.getNode(asked) : undefined;
  // A visitor's form (`forms.<name>`), by its address: `/forms/<name>`, or `forms/<name>`.
  const formName = !found && !record ? /^\/?forms\/(.+)$/.exec(asked)?.[1] : undefined;
  const visitor = formName !== undefined ? visitorForm(app, formName) : undefined;
  if (visitor) return { ok: true, description: visitorFormPlace(schema, visitor, width) };
  if (!found && !record) return { ok: false, error: `"${asked}" is not a place this app has, nor a record this seat can see.`, places: [...places.map((one) => one.slug), ...Object.keys(app.forms ?? {}).map((name) => `forms/${name}`)] };

  const problems: DescribedProblem[] = [];
  const views = (app.viewSpecs ?? {}) as Readonly<Record<string, { card?: readonly unknown[]; row?: readonly unknown[]; page?: readonly unknown[] }>>;
  const columns = columnsAt(width);
  // Resolved as every face resolves them (`resolveFor`): over the seat's graph, money in the app's brand currency (FR-100), a page's budget where drawn once and a card's where many.
  const resolved = (node: AnyGraphNode | null, options: ResolveForOptions) => resolveFor(seen, null, node, { app, today, ...options });

  /** A record as a list draws it: its kind's card or row, or the default's. */
  const item = (node: AnyGraphNode, as: "card" | "row" | "name", depth: number): DescribedItem => {
    const definition = schema.tryDefinition(node.kind);
    const title = labelOf(definition, node);
    if (as === "name") return { id: node.id, kind: node.kind, title, parts: [] };
    const spec = views[node.kind]?.[as];
    if (spec) {
      const said = resolved(node, { slot: as });
      const [first, ...rest] = said;
      /*
       * A card's first title is its panel's title; a row's — or its first
       * headline — leads its line. A row whose blocks name the record
       * nowhere is drawn with the record's name first (`blocksName`), and
       * said with it: the title is what leads the line either way.
       */
      const titled = first?.t === "title" || (as === "row" && first?.t === "headline");
      return { id: node.id, kind: node.kind, title: titled ? first.text : title, parts: say(titled ? rest : said, depth, `views.${node.kind}.${as}`, ` (${node.id})`, titled ? 1 : 0) };
    }
    // The default card and row: its title, and what a glance at it says (FR-39, FR-83) — a row's on one line after its name (Roadmap f-better-bare-app-defaults).
    const read = (definition as { computed?: object } | undefined)?.computed ? withComputed(schema, graph, node, { today, timeZone: app.brand?.timeZone, locale: app.brand?.locale }) : node;
    const fields = readableFields(read as Record<string, unknown>, definition, { limit: 3, said: [title], glance: true, noReader: true, locale: app.brand?.locale, timeZone: app.brand?.timeZone, who: whoIn(graph as never, schema) });
    if (as === "row") return { id: node.id, kind: node.kind, title, parts: fields.length > 0 ? [{ t: "text", text: fields.map((field) => (field.long ? excerptOf(field.stored, { markdown: field.markdown, most: 100 }) : field.alone)).join(" · ") }] : [] };
    return { id: node.id, kind: node.kind, title, parts: fields.map((field) => ({ t: "text", text: field.alone })) };
  };

  /** What the place's headline and its line say: a group's count they said is not said again (`saysCount`), as the face leaves it off. */
  let opening = "";

  /** Resolved blocks as parts, their problems noted at their paths. */
  function say(blocks: readonly ResolvedBlock[], depth: number, at: string, about = "", offset = 0): DescribedPart[] {
    const out: DescribedPart[] = [];
    blocks.forEach((block, i) => {
      const path = `${at}.${i + offset}`;
      if ("problem" in block && block.problem) problems.push({ at: `${path}${about}`, says: block.problem });
      switch (block.t) {
        case "title":
          out.push({ t: "heading", level: 3, text: block.text });
          return;
        case "text":
          // A Markdown field drawn as prose is said as its words (FR-180).
          // A line of facts with a choice in it is said as it is drawn (`runs`): each choice as it reads, a chip a space from what is beside it, two runs of words a dot apart.
          out.push({ t: "text", text: block.markdown ? markdownWords(block.text) : block.runs ? runsSaid(block.runs) : block.text, ...(block.tone ? { tone: block.tone } : {}), ...(block.mono ? { mono: true as const } : {}) });
          return;
        case "badge":
          out.push({ t: "badge", text: block.text });
          return;
        case "field":
          out.push({ t: "field", label: block.label, text: block.text, ...(block.mono ? { mono: true as const } : {}) });
          return;
        case "image":
          // What it holds, beside its words: a page that draws the place draws the pictures themselves.
          out.push({ t: "field", label: block.label, text: block.text, ...(block.files.length > 0 ? { files: block.files } : {}) });
          return;
        case "progress":
          out.push({ t: "progress", label: block.label, text: block.text });
          return;
        case "group":
          out.push(...say(block.blocks, depth, `${path}.group`, about));
          return;
        case "when":
          out.push(...say(block.blocks, depth, `${path}.show`, about));
          return;
        case "divider":
        case "figure":
          return;
        case "headline":
          out.push({ t: "heading", level: block.level, text: block.text });
          return;
        case "number":
          out.push({ t: "figure", text: block.text, ...(block.label ? { label: block.label } : {}) });
          return;
        case "list": {
          if (block.failed) {
            out.push({ t: "text", text: "—" });
            return;
          }
          if (block.members.length === 0) {
            if (block.empty) out.push({ t: "list", as: block.as, columns: 1, groups: [], empty: block.empty });
            return;
          }
          const next = depth + 1;
          const as = next > MAX_LIST_DEPTH ? "name" : block.as;
          // A group's heading is drawn with how many it holds — every one listed, not only the page drawn — and said so.
          const groups = (block.groups ?? [{ value: null, members: block.members }]).map((group) => ({
            ...("heading" in group && group.heading ? ((count) => ({ heading: group.heading, ...(saysCount(opening, count) ? {} : { count }) }))((block.everyGroup?.find((every) => every.value === group.value) ?? group).members.length) : {}),
            items: group.members.map((node) => item(node, as, next)),
          }));
          out.push({ t: "list", as, columns: as === "card" ? columns : 1, groups, ...(block.more > 0 ? { more: block.more } : {}) });
          return;
        }
      }
    });
    return out;
  }

  let parts: DescribedPart[] = [];
  let masthead: DescribedMasthead | undefined;
  let drawnBy: PlaceDescription["drawnBy"];
  let described: PlaceDescription["place"];
  let forms: readonly DescribedForm[] = [];
  if (record) {
    // A record's page: its page spec's blocks, then its facts, as the routed face lays it.
    drawnBy = "record";
    const definition = schema.tryDefinition(record.kind);
    const title = labelOf(definition, record);
    described = { slug: record.id, title, kind: record.kind, address: recordPath(schema, record.kind, record.id) };
    const page = views[record.kind]?.page;
    /* A view the host keeps of one of its records: at the head, the slot under it; or, replacing the page, alone (Roadmap feature:page-slot-blocks-…). */
    const view = hostViews?.find((one) => one.attach === record.kind && one.cardinality === "one");
    if (view) parts.push({ t: "view", name: view.name, ...(view.title ? { title: view.title } : {}), ...(view.replaces === "page" ? { replaces: true as const } : {}), ...(view.parts ? { parts: view.parts } : {}), ...notDrawnOf(view) });
    if (view?.replaces === "page") {
      drawnBy = `view:${view.name}`;
      problems.push(...shadowedPageSlots(app as never, [view]));
    } else {
      if (page) parts.push(...say(resolved(record, { slot: "page" }), 1, `views.${record.kind}.page`));
      const read = (definition as { computed?: object } | undefined)?.computed ? withComputed(schema, graph, record, { today, timeZone: app.brand?.timeZone, locale: app.brand?.locale }) : record;
      // In the order and the groups its page declares (FR-148), each value as stored: a draft's paragraphs kept (FR-146).
      for (const section of pageSections(definition, readableFields(read as Record<string, unknown>, definition, { said: [title], page: true, locale: app.brand?.locale, timeZone: app.brand?.timeZone, who: whoIn(graph as never, schema) }))) {
        if (section.title) parts.push({ t: "heading", level: 2, text: section.title });
        for (const field of section.fields) parts.push({ t: "field", label: field.label, text: field.value, ...(field.long ? { long: true as const } : {}), ...(field.markdown ? { markdown: true as const } : {}), ...(field.files && field.files.length > 0 ? { files: field.files } : {}) });
      }
    }
  } else {
    const at = found!;
    described = { slug: at.slug, title: at.title, kind: at.kind, address: at.address };
    const lens = at.lens ? declaredLenses(app as never).drawn.find((one) => one.as === at.slug && (at.kind === null || one.kinds.includes(at.kind))) : undefined;
    // Where a kind's records are listed, the acts that make one are offered — unless the lens's page leaves them off (`create: false`): each form said field by field, as this seat is asked it.
    /* A kind's list page a view of many the host keeps replaces (FR-203): the view alone under the heading, and no form but what it offers. */
    const listView = at.kind !== null && at.view === undefined && !lens ? hostViews?.find((one) => one.attach === at.kind && one.cardinality === "many" && one.replaces === "page" && !one.hidden) : undefined;
    if (at.kind !== null && lens?.create !== false && at.view === undefined && !listView) forms = creatingActs(store, principal, at.kind).map((act) => describeActForm(store, principal, act));
    if (at.view !== undefined && !lens) {
      /*
       * A VIEW'S OWN PLACE (`/places/<slug>`, a titled view of many the host
       * keeps): drawn by the view alone, as a lens's place is by the lens —
       * whether it flows with the page or keeps a frame, as the host said,
       * and what it drew when the host ran it headless.
       */
      const view = hostViews?.find((one) => one.name === at.view);
      drawnBy = `view:${at.view}`;
      parts.push({ t: "view", name: at.view, title: view?.title ?? at.title, ...(typeof view?.flows === "boolean" ? { flows: view.flows } : {}), ...(view?.parts ? { parts: view.parts } : {}), ...notDrawnOf(view) });
    } else if (at.kind === null) {
      const brand = app.brand;
      const name = brand?.name ?? app.name;
      const light = logoOf(brand)?.light;
      const logo = light && markHref(light) ? light : undefined;
      masthead = {
        name,
        ...(brand?.subtitle && brand.subtitleDrawn !== false ? { subtitle: brand.subtitle } : {}),
        ...(logo ? { logo: { alt: brand?.logoAlt ?? name, ...(isInlineSvg(logo) ? { drawn: "inline SVG" as const } : { drawn: "image" as const, src: logo }) } } : {}),
      };
      /*
       * AN EMPTY APP OPENS ON ITS WAY IN, as the face draws it (Roadmap
       * f-better-bare-app-defaults): a home of blocks about records that do
       * not exist yet would be a page of noughts, so the face draws the
       * derived home — "Nothing here yet.", and where to begin — until there
       * is anything this seat can see, and this says the same.
       */
      /*
       * …and a seat that sees only its own record (Roadmap f-built-in-home-few-records-no-zeros), the
       * graph holding records it may not see, is told the same way in: an act it may take, never a home
       * whose beginning names one it may not. A kind kept from the seat is no part of what it sees.
       */
      // Not a kind kept from this seat (an administered module's it does not administer, one it sees none of) or a disabled module's: the routed home lists neither (FR-174).
      const kept = new Set([...store.kindsKeptFrom(principal), ...store.modules.disabledKinds]);
      const arranged = arrangedPagesOf(app.pages, itemsOf(app));
      const hidden = new Set([...(arranged?.hide ?? []), ...kept]);
      // Nor a kind whose own list is said for roles this seat holds none of (Graview HQ feature:f-kind-list-roles), as the routed home leaves it off.
      const shown = orderKinds(schema.kinds as readonly string[], arranged?.order).filter((kind) => !hidden.has(kind) && listSeenBy(itemsOf(app), kind, principal));
      const me = store.personOf(principal);
      // Where to begin, in the act's own words: one this seat may take, as the face's home names it.
      const begins = shown
        .map((kind) => ({ kind, act: store.allMutations().find((mutation) => (mutation.creates ?? []).includes(kind as never) && store.permits({ name: mutation.name, args: {} }, principal).ok) }))
        .find((one) => one.act !== undefined);
      // Nothing the home lists but the seat's own record, and somewhere it may begin: the way in.
      const beginsHere = begins !== undefined && !shown.some((kind) => current(kind).some((node) => node.id !== me));
      // Read as the sighted count reads (`readSeen`), led by the seat's sight: two records it sees are enough to say one is not its own, and a count cut at its budget held more than that. A cut says only that the kind holds more records than the budget, as every "at least" does (docs/larger-apps.md, D3).
      const anything = (schema.kinds as readonly string[]).some((kind) => !kept.has(kind) && ((read) => !read.exact || read.records.some((node) => node.id !== me))(readSeen(seen as never, undefined, { kind }, { limit: 2 })));
      /*
       * A VIEW THE HOST KEEPS OF THE HOME IS THE HOME (Graview HQ
       * feature:f-home-view-draws-on-an-empty-app), as the routed face draws
       * it: the last one this seat is drawn and nobody hid, with records or without — a
       * design says its own empty state — ahead of the home's blocks.
       */
      const homeView = hostViews?.filter((one) => one.attach === "home" && !one.hidden).at(-1);
      if (homeView) {
        drawnBy = `view:${homeView.name}`;
        parts.push({ t: "view", name: homeView.name, ...(homeView.title ? { title: homeView.title } : {}), ...(homeView.parts ? { parts: homeView.parts } : {}), ...notDrawnOf(homeView) });
      } else if (app.home && anything) {
        drawnBy = "blocks";
        // On the routed face the home is the page: its first headline is the page's own h1.
        const home = resolved(null, {});
        opening = openingSaid(home);
        parts = say(home, 0, "views.home");
        // The app's line is said once (Roadmap f-better-bare-app-defaults): a home whose own headline or line already says it is not given it again under the name.
        const line = masthead.subtitle;
        if (line !== undefined && homeSaysTheLine(app.home, line)) {
          const { subtitle: _said, ...rest } = masthead;
          masthead = rest;
        }
      } else {
        drawnBy = "derived";
        parts.push({ t: "heading", level: 1, text: app.name ?? "Home" });
        const counts = beginsHere ? [] : shown.map((kind) => ({ kind, count: current(kind).length })).filter((one) => one.count > 0);
        for (const { kind, count } of counts) parts.push({ t: "text", text: `${count} ${kindWord(schema, kind, count)}` });
        if (counts.length === 0) {
          parts.push({ t: "text", text: "Nothing here yet." });
          if (begins) parts.push({ t: "text", text: `Begin with “${begins.act!.title ?? begins.act!.name}”, under ${pluralOf(schema, begins.kind)}.` });
        }
      }
    } else if (lens?.lens === "blocks") {
      drawnBy = "lens:blocks";
      const place = resolved(null, { blocks: (lens.options["blocks"] as readonly unknown[]) ?? [] });
      opening = openingSaid(place);
      parts = say(place, 0, `lenses.${lens.index}.options.blocks`);
    } else if (lens?.lens === "columns") {
      /*
       * A STATUS BOARD (FR-97) is groups in words: each column a heading with
       * how many it holds, in the field's declared order, and under it each
       * record by its card — the seat's own records, so a count is what that
       * seat's board shows.
       */
      drawnBy = "lens:columns";
      const bindings = (lens.options["bindings"] ?? {}) as Readonly<Record<string, { readonly column?: string }>>;
      for (const kind of Object.keys(bindings)) {
        const field = bindings[kind]?.column;
        if (!field) continue;
        const columns = statusColumns(schema, kind, field);
        // In the order the lens draws its cards (`options.sort`), as they were written where it says none.
        const members = sortForGrid(current(kind), lens.options["sort"], (node, key) => (key === "label" ? labelOf(schema.tryDefinition(node.kind), node) : (node as Record<string, unknown>)[key]));
        if (Object.keys(bindings).length > 1) parts.push({ t: "heading", level: 2, text: kindWord(schema, kind, 2).replace(/^./, (c) => c.toUpperCase()) });
        parts.push({ t: "text", text: `${members.length} ${kindWord(schema, kind, members.length)} in columns by ${fieldWords(schema.tryDefinition(kind), field).toLowerCase()}.` });
        const groups = columns
          .map((column) => ({ column, items: members.filter((node) => columnOf(node as Record<string, unknown>, field, columns) === column.value).map((node) => item(node, "card", 1)) }))
          // The column of records with no value is there only while something is in it.
          .filter(({ column, items }) => column.value !== null || items.length > 0)
          .map(({ column, items }) => ({ heading: `${column.label} (${items.length})`, items }));
        parts.push({ t: "list", as: "card", columns: 1, groups });
        // The moves this seat's board offers (FR-108), column by column, each by the act it runs — read from its own cards, so a step's condition counts.
        const by = new Map<string, Set<string>>();
        for (const node of members) for (const move of columnMoves(store, principal, node as never, field, columns)) by.set(move.to, (by.get(move.to) ?? new Set()).add(`"${move.title}"`));
        const ways = columns.filter((column) => column.value !== null && by.has(column.value)).map((column) => `to ${column.label} by ${[...by.get(column.value!)!].join(" or ")}`);
        parts.push({ t: "text", text: ways.length > 0 ? `Moves: ${ways.join("; ")}.` : "Moves: none for this seat." });
      }
    } else if (lens?.lens === "map") {
      // A map (HQ feature:f-map-lens) in words: the records it pins, by name, and how many it has no point for — said, never dropped.
      drawnBy = "lens:map";
      const bindings = (lens.options["bindings"] ?? {}) as Readonly<Record<string, Parameters<typeof mapPointOf>[1]>>;
      for (const kind of Object.keys(bindings)) {
        const members = current(kind);
        const pinned = members.filter((node) => mapPointOf(node, bindings[kind]) !== undefined);
        const missing = members.length - pinned.length;
        parts.push({ t: "text", text: `A map of ${pinned.length} ${kindWord(schema, kind, pinned.length)}${missing > 0 ? `; ${missing} ${kindWord(schema, kind, missing)} ${missing === 1 ? "has" : "have"} no place yet` : ""}.` });
        parts.push({ t: "list", as: "name", columns: 1, groups: [{ items: pinned.map((node) => item(node, "name", 1)) }] });
      }
    } else if (lens?.lens === "coverage") {
      // A coverage grid (FR-112): each row's columns and through what, each column's count, and who has none.
      drawnBy = "lens:coverage";
      parts = coverageParts(schema, graph, lens.options as unknown as Parameters<typeof coverageParts>[2]);
    } else if (lens) {
      // A picture's geometry is not words: say what it is over, and the records it draws.
      drawnBy = `lens:${lens.lens}`;
      const members = lens.kinds.flatMap((kind) => current(kind));
      parts.push({ t: "text", text: `A ${lens.lens} of ${members.length} ${lens.kinds.map((kind) => kindWord(schema, kind, members.length)).join(" and ")}.` });
      parts.push({ t: "list", as: "name", columns: 1, groups: [{ items: members.map((node) => item(node, "name", 1)) }] });
    } else if (listView) {
      drawnBy = `view:${listView.name}`;
      parts.push({ t: "heading", level: 1, text: at.title });
      parts.push({ t: "view", name: listView.name, ...(listView.title ? { title: listView.title } : {}), replaces: true, ...(listView.parts ? { parts: listView.parts } : {}), ...notDrawnOf(listView) });
    } else {
      // A kind's list page: each current record by its row.
      drawnBy = "derived";
      const members = current(at.kind);
      parts.push({ t: "heading", level: 1, text: at.title });
      if (members.length === 0) parts.push({ t: "list", as: "row", columns: 1, groups: [], empty: `No ${kindWord(schema, at.kind, 0)} yet.` });
      else parts.push({ t: "list", as: "row", columns: 1, groups: [{ items: members.map((node) => item(node, "row", 1)) }] });
    }
  }
  const seat = principal.kind === "system" ? "the system" : (principal.roles ?? []).length > 0 ? (principal.roles ?? []).join(", ") : principal.kind;
  const variant = width < PHONE ? "phone" : "wide";
  // The home is about no one record, and so are the app's facts: said beside it, worked out over this seat's graph.
  const facts = described.kind === null ? factsOf(schema, graph, app.brand) : [];
  const description: Omit<PlaceDescription, "text"> = { ...(masthead ? { masthead } : {}), ...(facts.length > 0 ? { facts } : {}), place: described, seat, width, variant, drawnBy: drawnBy!, parts, ...(forms.length > 0 ? { forms } : {}), problems };
  return { ok: true, description: { ...description, text: placeText(description) } };
}

/** A visitor's form's own place (`/forms/<name>`): its title, its words, and what it asks — as the visitor the host mints is asked it, whoever asks. */
function visitorFormPlace(schema: AnySchema, form: VisitorForm, width: number): PlaceDescription {
  const parts: DescribedPart[] = [{ t: "heading", level: 1, text: form.title }, ...(form.intro ? [{ t: "text" as const, text: form.intro }] : [])];
  const description: Omit<PlaceDescription, "text"> = {
    place: { slug: `forms/${form.name}`, title: form.title, kind: null, address: `/forms/${form.name}` },
    seat: `a visitor (${form.role})`,
    width,
    variant: width < PHONE ? "phone" : "wide",
    drawnBy: "form",
    parts,
    forms: [describeVisitorForm(schema, form)],
    problems: [],
  };
  return { ...description, text: placeText(description) };
}

/**
 * The whole graph's facts, each as words, worked out over `graph` — read
 * as `factValues` reads them, from the record-less computed values, so the
 * module that exports it is reached only by what asks for it.
 */
function factsOf(schema: AnySchema, graph: GraphReader, brand?: { readonly timeZone?: string | undefined; readonly locale?: string | undefined }): DescribedFact[] {
  const worked = computedValues(schema, graph, null, { timeZone: brand?.timeZone, locale: brand?.locale });
  const said = (value: PlainComputed): string =>
    Array.isArray(value) ? value.map(said).join(", ") : value === null ? "nothing" : typeof value === "boolean" ? (value ? "yes" : "no") : typeof value === "object" ? (value as ComputedRecord).label : String(value);
  return [...computedOf(schema)].map(([name, entry]) => {
    const label = entry.label ?? humanizeField(name);
    return Object.hasOwn(worked.values, name) ? { name, label, value: said(worked.values[name]!) } : { name, label, refused: worked.refused[name] ?? "it could not be worked out" };
  });
}

function kindWord(schema: AnySchema, kind: string, count: number): string {
  const definition = schema.tryDefinition(kind) as { noun?: string; plural?: string } | undefined;
  if (count === 1) return definition?.noun ?? kind;
  const plural = pluralOf(schema, kind);
  return lowerFirst(plural);
}

/** A description as plain text: a heading as `#`s, a list's records as bullets under their group's heading, indented by depth. */
export function placeText(description: Omit<PlaceDescription, "text">): string {
  const lines: string[] = [`${description.place.title} (${description.place.address}) — as ${description.seat}, ${description.width} wide (${description.variant}).`];
  const top = description.masthead;
  if (top) lines.push(`Masthead: ${top.logo ? `the logo ("${top.logo.alt}", ${top.logo.drawn === "image" ? top.logo.src : "inline SVG"}), ` : ""}${top.name}${top.subtitle ? ` — ${top.subtitle}` : ""}`);
  const walk = (parts: readonly DescribedPart[], indent: string) => {
    for (const part of parts) {
      switch (part.t) {
        case "heading":
          lines.push(`${indent}${"#".repeat(part.level)} ${part.text}`);
          break;
        case "text":
          lines.push(`${indent}${part.text}`);
          break;
        case "badge":
          lines.push(`${indent}[${part.text}]`);
          break;
        case "field":
        case "progress":
          lines.push(`${indent}${part.label}: ${part.text}`);
          break;
        case "figure":
          lines.push(`${indent}${part.text}${part.label ? ` — ${part.label}` : ""}`);
          break;
        case "list":
          if (part.groups.length === 0) {
            if (part.empty) lines.push(`${indent}(${part.empty})`);
            break;
          }
          for (const group of part.groups) {
            if (group.heading) lines.push(`${indent}${group.heading}${group.count !== undefined ? ` (${group.count})` : ""}:`);
            for (const one of group.items) {
              lines.push(`${indent}${group.heading ? "  " : ""}- ${one.title}`);
              walk(one.parts, `${indent}${group.heading ? "    " : "  "}`);
            }
          }
          if (part.as === "card" && part.columns > 1) lines.push(`${indent}(cards, ${part.columns} across)`);
          if (part.more) lines.push(`${indent}and ${part.more} more`);
          break;
        case "view":
          lines.push(`${indent}[the view "${part.title ?? part.name}"${part.replaces ? ", in place of the page" : ""}${part.flows === true ? ", flowing with the page" : part.flows === false ? ", in a frame of its own" : ""}]`);
          /* What a picture of it could not draw, and the still drawn in its place, before anything it is said to have drawn. */
          if (part.notDrawn) lines.push(`${indent}  (${part.notDrawn}${part.poster ? "; its poster is drawn in its place" : ""})`);
          if (part.parts) walk(part.parts, `${indent}  `);
          break;
      }
    }
  };
  walk(description.parts, "");
  // Each form it offers, field by field in the order asked; a star is one that must be answered.
  for (const form of description.forms ?? []) lines.push(...formLines(form));
  if (description.facts) {
    lines.push("Facts of the whole graph (what fact('<name>') reads):");
    for (const fact of description.facts) lines.push(`- ${fact.label} (${fact.name}): ${fact.value ?? `not worked out — ${fact.refused}`}`);
  }
  /* Each video a view places, and whether it plays: what an agent reads to confirm a hero (f-video-hero). */
  if (description.videos && description.videos.length > 0) {
    lines.push("Videos:");
    for (const video of description.videos) lines.push(`- ${videoLine(video)}`);
  }
  if (description.problems.length > 0) {
    lines.push("Problems:");
    for (const problem of description.problems) lines.push(`- ${problem.at}: ${problem.says}`);
  }
  return lines.join("\n");
}

/** A placed video in one line: what it shows, where it is, what the browser is handed, how it plays, and whether it will. */
export function videoLine(video: DescribedVideo): string {
  if (video.provider) return `${video.text} (${video.source}, ${video.link}): ${video.poster ? "with a poster" : "no poster"}; ${video.playable ? "plays in place once a person presses it, with its link beside it; playable" : `not playable: ${video.why ?? "its link is drawn alone"}`}.`;
  const how = video.autoplay ? "plays as a background, muted and looping, with no controls" : "plays with the browser's controls";
  return `${video.text} (${video.app ? `the app's ${video.app}` : `${video.field} of ${video.record}`}): ${video.source}${video.duration !== undefined ? `, ${Math.round(video.duration)} s` : ""}, ${video.poster ? "with a poster" : "no poster"}; ${how}${video.cover ? ", filling its box" : ""}; ${video.playable ? "playable" : `not playable: ${video.why ?? "it is not a video a browser plays"}`}.`;
}

/** A line of facts as its face draws it: a chip a space from what is beside it, two runs of words a dot apart. */
function runsSaid(runs: readonly { readonly text: string; readonly field?: string }[]): string {
  return runs.map((run, at) => (at === 0 ? "" : run.field === undefined && runs[at - 1]!.field === undefined ? " · " : " ") + run.text).join("");
}
