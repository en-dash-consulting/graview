import { isPlaceless } from "./rooms/kind.js";
import type { GraviewApp } from "./app.js";
import { LENSES_THAT_LIST, listsRecords } from "./lenses-that-list.js";
import { arrangedEntries, bindsOf, declaredLenses, HOME_SLUG, isShippedLens, MOST_STANDING, openingOf, OVERVIEW_PATH, OVERVIEW_SLUG, SCENE_TITLE, viewReference, type PlaceFinding, type ShippedLensName } from "./places.js";
import type { AnySchema } from "./schema/schema.js";
import type { Principal } from "./permissions/types.js";
import { listRolesOf, seesByRole } from "./views/seen-by-role.js";
import { declaredRolesOf, rolesListFindings, type PlaceRolesFinding } from "./views/roles-list.js";
import { allLabel, nounOf, pluralLabel, pluralOf } from "./schema/define-node.js";
import { arrangedPagesOf, hiddenListKinds, listItemTitle, isLensItem, isListItem, itemsOf, ofKinds, VIEW_ID, type ViewItem } from "./view-items.js";
import { kindPath, onePerPicture, placePath, placeSlug, samePicture, sharesItsName, type HostView, type PagesArrangement, type Place } from "./views/types.js";

/*
 * EVERY PLACE AN APP HAS, AND WHAT ITS ARRANGEMENT ASKS THAT IT CANNOT
 * HONOR. A file of its own (FR-179): the seat lists the places an ask can
 * go to, a host lists them when an app is opened and the checker judges
 * the arrangement — none of it before a page draws its bar, which reads
 * the places that stand from `./places.ts` (`@graview/core/seat`,
 * `@graview/core/check`).
 */


/**
 * What the arrangement asks that the declaration cannot honor: kinds and
 * places that do not exist, and lenses kept off the lists that cannot be.
 * `views` are the host's (`HostView`), when it says them: a `view:<name>`
 * none of them is, is a warning; unsaid, a view the app's own registry does
 * not hold is only a note — the host registers its views as the page opens.
 */
export function arrangementFindings<S extends AnySchema>(app: GraviewApp<S>, options: { readonly views?: readonly HostView[] } = {}): readonly PlaceFinding[] {
  const places = placesOfLenses(app, options.views);
  const pages = arrangedPagesOf(app.pages, itemsOf(app));
  const findings: PlaceFinding[] = [];
  const items = itemsOf(app);
  findings.push(...viewItemFindings(app));
  /* A VIEW KEPT OFF THE LISTS says so with true or false, and "EXPORT CSV" is switched with true or false on a view that has a list to write (Roadmap f-view-export-csv). */
  items.forEach((item, index) => {
    const at = `views.items.${index}`;
    const named = typeof item.title === "string" && item.title.trim() ? `"${item.title.trim()}"` : at;
    const hidden: unknown = item.hidden;
    if (hidden !== undefined && typeof hidden !== "boolean") {
      findings.push({ severity: "warning", code: "view-hidden-not-a-boolean", path: `${at}.hidden`, message: `${named} says hidden is ${JSON.stringify(hidden)}, which is not true or false, so it is listed.`, fix: `Write "hidden": true to keep it off the lists, or drop it.` });
    }
    const exported: unknown = item.export;
    if (exported !== undefined && typeof exported !== "boolean") {
      findings.push({ severity: "warning", code: "view-export-not-a-boolean", path: `${at}.export`, message: `${named} says export is ${JSON.stringify(exported)}, which is not true or false, so it offers "Export CSV".`, fix: `Write "export": false to offer it to nobody, or drop it.` });
    } else if (exported !== undefined && isLensItem(item) && isShippedLens(item.draws) && !listsRecords(item.draws)) {
      findings.push({ severity: "warning", code: "view-export-lists-no-records", path: `${at}.export`, message: `${named} says export, but the ${item.draws} lens lists no records, so it has nothing to export and the switch does nothing.`, fix: `Drop "export": only a list and ${LENSES_THAT_LIST.join(", ")} list records.` });
    }
  });
  findings.push(...duplicateViewFindings(app));
  const taken = places.find((place) => place.as === OVERVIEW_SLUG);
  if (taken) {
    findings.push({
      severity: "warning",
      code: "pages-overview-taken",
      path: "pages",
      message: `The place "${taken.title}" has the address the scene keeps (${OVERVIEW_PATH}), so the bar's "${SCENE_TITLE}" and it cannot both be reached there.`,
      fix: `Give "${taken.title}" another title (or another "as"): the scene keeps ${OVERVIEW_PATH} whatever the declaration calls it.`,
    });
  }
  // A place titled as a kind's list is: the bar shows the place, and folds the list into More as "All <plural>" (`barPlaces`).
  const declaredKinds = app.schema.kinds as readonly string[];
  for (const place of onePerPicture(places.filter((one) => declaredKinds.includes(one.kind)))) {
    const kind = declaredKinds.find((one) => pluralLabel(app.schema, one).toLowerCase() === place.title.trim().toLowerCase());
    if (kind === undefined) continue;
    findings.push({
      severity: "warning",
      code: "pages-place-named-as-a-list",
      path: "pages",
      message: `The place "${place.title}" has the name of the list of every ${nounOf(app.schema.tryDefinition(kind), kind)}, so the bar names the place "${place.title}" and folds the list into More as "${allLabel(app.schema, kind)}" (still at ${kindPath(app.schema, kind)}).`,
      fix: `Give "${place.title}" a title that says what it shows of them, or leave it: the place is the one the bar calls "${place.title}".`,
    });
  }
  if (!pages) return findings;
  const kinds = app.schema.kinds as readonly string[];
  /*
   * A HOST'S VIEW BY NAME (`view:<name>`), in the order, the first place or
   * on the bar: where the host is not here to say its views, a name the
   * app's own registry does not hold is drawn once the host registers it.
   */
  const viewWords: [word: string, path: string][] = [
    ...(pages.order ?? []).map((word, index): [string, string] => [word, `pages.order.${index}`]),
    ...(pages.primary ?? []).map((word, index): [string, string] => [word, `pages.primary.${index}`]),
    ...(pages.first !== undefined ? [[pages.first, "pages.first"] as [string, string]] : []),
  ];
  for (const [word, path] of viewWords) {
    const name = viewReference(word);
    if (name === undefined || places.some((place) => place.name === name)) continue;
    const said = options.views?.find((view) => view.name === name);
    findings.push(
      options.views
        ? {
            severity: "warning",
            code: "pages-view-unknown",
            path,
            message: said ? `${path} names the view "${name}", which is not a picture of a kind (it ${said.attach === "home" ? "is the home's" : "draws one record"}), so it is passed over.` : `${path} names the view "${name}", which this app's host does not keep, so it is passed over.`,
            fix: `Name a view the host keeps by its name (${options.views.filter((view) => view.attach !== "home" && view.cardinality !== "one").map((view) => `"view:${view.name}"`).join(", ") || "it keeps none"}), or take it out.`,
          }
        : {
            severity: "note",
            code: "pages-view-not-drawn-here",
            path,
            message: `${path} names the view "${name}", which the host registers as the page opens: not drawn here yet, it stands where it is named once it is, and is passed over until then.`,
            fix: `Nothing to change if the host keeps a view by that name. Its manifest's "name" is what follows "view:".`,
          },
    );
  }
  for (const part of ["order", "hide"] as const) {
    (pages[part] ?? []).forEach((kind, index) => {
      if (part === "order" && viewReference(kind) !== undefined) return;
      if (!kinds.includes(kind)) {
        findings.push({ severity: "warning", code: "pages-kind-unknown", path: `pages.${part}.${index}`, message: `pages.${part} names "${kind}", which is not a kind, so it is passed over.`, fix: `Use one of: ${kinds.join(", ")}.` });
      }
    });
  }
  (pages.primary ?? []).forEach((word, index) => {
    const opening = openingOf(word, app.schema, places);
    if ((opening === undefined && viewReference(word) === undefined) || opening?.to === "home") {
      findings.push({
        severity: "warning",
        code: "pages-primary-unknown",
        path: `pages.primary.${index}`,
        message:
          opening?.to === "home"
            ? `pages.primary names "${word}", but Home always stands on the bar, so it is passed over.`
            : `pages.primary names "${word}", which is not a kind or a place, so it is passed over.`,
        fix: `Name a kind (${kinds.join(", ")}) or a place (${places.map((place) => `"${place.title}"`).join(", ") || "none is declared"}).`,
      });
    }
  });
  (pages.primary ?? []).forEach((word, index) => {
    const opening = openingOf(word, app.schema, places);
    if (opening?.to === "place" && opening.place.hidden) {
      findings.push({
        severity: "warning",
        code: "pages-primary-hidden",
        path: `pages.primary.${index}`,
        message: `pages.primary names "${word}", a lens kept off the lists (hidden), so the bar cannot stand it up.`,
        fix: `Show the lens (set-view-hidden with "hidden": false), or leave it out of pages.primary.`,
      });
    }
  });
  if ((pages.primary?.length ?? 0) > MOST_STANDING - 1) {
    findings.push({
      severity: "warning",
      code: "pages-primary-many",
      path: "pages.primary",
      message: `pages.primary names ${pages.primary!.length} places, and at most ${MOST_STANDING - 1} stand beside Home: the rest fold into "More" anyway.`,
      fix: `Name the ${MOST_STANDING - 1} a person reaches for most.`,
    });
  }
  if (pages.first !== undefined && openingOf(pages.first, app.schema, places) === undefined && viewReference(pages.first) === undefined) {
    findings.push({
      severity: "warning",
      code: "pages-first-unknown",
      path: "pages.first",
      message: `pages.first is "${pages.first}", which is not a place, a kind or "home", so the app opens at its home.`,
      fix: `Name a place (${places.map((place) => `"${place.title}"`).join(", ") || "none is declared"}), a kind, or "home".`,
    });
  }
  // A drawn home and another first place: each does one thing, and a reader of the declaration is told which.
  const opening = openingOf(pages.first, app.schema, places);
  if (opening !== undefined && opening.to !== "home" && ((app.home?.length ?? 0) > 0 || app.views?.homeView?.() !== undefined)) {
    const titled = opening.to === "place" ? undefined : listItemTitle(items, opening.kind);
    const where = opening.to === "place" ? `"${opening.place.title}"` : titled !== undefined ? `"${titled}"` : `the ${pluralOf(app.schema, opening.kind)} list`;
    findings.push({
      severity: "note",
      code: "pages-first-beside-home",
      path: "pages.first",
      message: `pages.first lands a new visit on ${where}; the home the declaration draws stays Home — on the bar, and at "/" for every press and link after the visit lands.`,
      fix: `Nothing to change if that is the intent. To open on the drawn home, take pages.first away (or set it to "home").`,
    });
  }
  return findings;
}

/**
 * WHAT THE APP'S VIEWS SAY WRONGLY OF THEMSELVES (format 2): an id that is
 * no address word, or one two views share; an alias another view answers
 * to; a list of no kind, or two lists of one kind; a list opening as a view
 * that is not over its kind. What a lens draws is `declaredLenses`' to say.
 */
export function viewItemFindings<S extends AnySchema>(app: GraviewApp<S>): readonly PlaceFinding[] {
  const items = itemsOf(app);
  const kinds = app.schema.kinds as readonly string[];
  const findings: PlaceFinding[] = [];
  const ids = new Map<string, number>();
  const lists = new Map<string, number>();
  items.forEach((item, index) => {
    const at = `views.items.${index}`;
    const named = typeof item.title === "string" && item.title.trim() ? `"${item.title.trim()}"` : at;
    if (typeof item.id !== "string" || !VIEW_ID.test(item.id)) {
      findings.push({ severity: "warning", code: "view-id-shape", path: `${at}.id`, message: `${named} has the id ${JSON.stringify(item.id)}, which is not an address word, so nothing can name it.`, fix: `Give it an id of lower case letters, digits and dashes${typeof item.title === "string" && placeSlug(item.title) ? `, like "${placeSlug(item.title)}"` : ""}.` });
    } else if (ids.has(item.id)) {
      findings.push({ severity: "warning", code: "view-id-taken", path: `${at}.id`, message: `${named} has the id "${item.id}", which views.items.${ids.get(item.id)} has too, so one address would name two views and the later is not drawn.`, fix: "Give each view its own id." });
    } else ids.set(item.id, index);
    if (isListItem(item)) {
      const of = ofKinds(item);
      if (of.length !== 1 || !kinds.includes(of[0]!)) {
        findings.push({ severity: "warning", code: "view-list-of", path: `${at}.of`, message: `${named} is a list of ${JSON.stringify(item.of)}, which is not one kind, so it opens no list.`, fix: `Say "of": one of ${kinds.map((kind) => `"${kind}"`).join(", ")}.` });
      } else if (lists.has(of[0]!)) {
        findings.push({ severity: "warning", code: "view-list-twice", path: at, message: `${named} is a second list of ${pluralOf(app.schema, of[0]!)} (views.items.${lists.get(of[0]!)} is the first), and a kind has one list, so it is passed over.`, fix: `Say everything about the ${pluralOf(app.schema, of[0]!)} list in views.items.${lists.get(of[0]!)}, or draw another picture of them with a lens.` });
      } else lists.set(of[0]!, index);
    }
  });
  items.forEach((item, index) => {
    (Array.isArray(item.aliases) ? item.aliases : []).forEach((alias, at) => {
      if (typeof alias === "string" && VIEW_ID.test(alias) && !ids.has(alias)) return;
      findings.push({ severity: "warning", code: "view-alias", path: `views.items.${index}.aliases.${at}`, message: `views.items.${index} answers to ${JSON.stringify(alias)}, which ${typeof alias === "string" && ids.has(alias) ? "is another view's id" : "is not an address word"}, so no link reaches it by that word.`, fix: "Take the alias away, or give it a word no view is called." });
    });
  });
  // A list opens as a view over its kind (Roadmap f-display-options-switch), named by its id or its title.
  const drawn = declaredLenses(app).drawn;
  items.forEach((item, index) => {
    const kind = isListItem(item) ? ofKinds(item)[0] : undefined;
    if (kind === undefined || item.opens === undefined) return;
    const opens = String(item.opens);
    if (drawn.some((lens) => lens.kinds.includes(kind) && (lens.as === opens || lens.as === placeSlug(opens) || placeSlug(lens.title) === placeSlug(opens)))) return;
    findings.push({ severity: "warning", code: "list-opens-no-place", path: `views.items.${index}.opens`, message: `The ${kind} list opens as "${opens}", which is not a view over ${kind}, so it opens as a list.`, fix: `Name a lens over ${kind} by its id, or take "opens" away.` });
  });
  return findings;
}

/**
 * A HOST'S VIEW AS A PLACE: a titled picture of a kind, by its manifest
 * name, at `/places/<its title as a slug>` — none for the home's view, a
 * view of one record, or a view with no title. What the router reads, and
 * what a headless check of a view's links reads to know the places of the
 * views the host keeps (`runWorkerViewHeadless`'s `views`).
 */
export function viewPlaceOf(view: HostView): Place | undefined {
  if (view.attach === "home" || view.cardinality === "one" || !view.title) return undefined;
  // Its acts and what it reads, as the place a page registers for it says them (`registerWorkerView`), so the bar and the seat agree.
  return { kind: view.attach, title: view.title, as: placeSlug(view.title), name: view.name, lens: "view", ...(view.hidden ? { hidden: true } : {}), ...(view.reads?.kinds?.length ? { reads: view.reads.kinds } : {}), ...(view.acts?.length ? { acts: view.acts.map((one) => (typeof one === "string" ? one : one.act)) } : {}), ...(view.roles ? { roles: view.roles } : {}) };
}

/** The places a declaration's lenses make, with any its registered views name, and the host's views it is told of. */
function placesOfLenses<S extends AnySchema>(app: GraviewApp<S>, views: readonly HostView[] = []): readonly Place[] {
  const out: Place[] = [];
  for (const lens of declaredLenses(app).drawn) {
    // One picture over several kinds is a place on each, and says so (`over`): every list names it once.
    for (const kind of lens.kinds) out.push({ kind, title: lens.title, as: lens.as, ...(lens.across ? { across: lens.across } : {}), ...(lens.kinds.length > 1 ? { over: lens.kinds } : {}), ...(lens.hidden ? { hidden: true } : {}), ...(lens.roles ? { roles: lens.roles } : {}) });
  }
  for (const place of [...(app.views?.places?.() ?? []), ...views.flatMap((view) => viewPlaceOf(view) ?? [])]) {
    if (!out.some((held) => held.kind === place.kind && held.as === place.as)) out.push(place);
  }
  return out;
}

/**
 * ONE OF AN APP'S NAMED PLACES, as a host lists them (FR-79, FR-80): what it
 * is called, what it is over, and its address on each face — `address` on
 * the routed face, `stop` in the scene's fragment.
 */
export interface AppPlace {
  /** The address word: a place's `as`, a kind's plural, or `home`. */
  readonly slug: string;
  readonly title: string;
  /** The kind it is over; null for the home. A picture over several kinds is listed once, under the first. */
  readonly kind: string | null;
  /** Every kind a picture over several is over — the timetable of talks and workshops — each one's district going in to it. */
  readonly over?: readonly string[];
  readonly cardinality: "many";
  /** Its path on the routed face: `/`, `/<plural>`, `/places/<as>`. */
  readonly address: string;
  /** Its stop in the scene: `#view=<as>`, `#focus=aggregate:<kind>`, or `#`. */
  readonly stop: string;
  /** Which shipped lens draws it, when a declared lens does. */
  readonly lens?: ShippedLensName;
  /** The host's name for it, when it is a view the host keeps (its manifest's `name`): what `view:<name>` names. */
  readonly view?: string;
  /** A kind left off the home by `pages.hide`, or a lens kept off the lists (`hidden`); still reachable at its address. */
  readonly hidden?: boolean;
  /** Where the app opens (`pages.first`). */
  readonly first?: boolean;
  /** The roles it is drawn for (a view's `roles`, a kind's list item's among them); everybody where unsaid. */
  readonly roles?: readonly string[];
}

/**
 * EVERY PLACE AN APP HAS, by name: the home, each declared lens that draws
 * (and each place its registered views name, when the app carries them),
 * and each kind — in the arrangement's order. What Graview Cloud's
 * connector lists when an app is opened, and what a chat can send somebody
 * to. `views` are the host's own (its kept script views' manifests): each
 * titled picture of a kind is a place, `name` its manifest's, listed where
 * `pages.order` names it (`view:<name>`) and first where `pages.first` does.
 */
export function placesOf<S extends AnySchema>(app: GraviewApp<S>, options: { readonly views?: readonly HostView[]; readonly principal?: Principal } = {}): readonly AppPlace[] {
  /* Given a seat, only the places it is drawn (Graview HQ feature:f-places-and-views-by-role): one said for roles it holds none of is not listed, nor first. */
  const lensPlaces = placesOfLenses(app, options.views);
  const items = itemsOf(app);
  const pages = arrangedPagesOf(app.pages, items);
  const all = placesFrom(app.schema, options.principal ? lensPlaces.filter((place) => seesByRole(place.roles, options.principal)) : lensPlaces, { ...(pages ? { pages } : {}), items, lenses: declaredLenses(app).drawn, home: (app.home?.length ?? 0) > 0 });
  /* A kind's own list said for roles it holds none of, likewise (Graview HQ feature:f-kind-list-roles); its records are still the sights'. */
  return options.principal ? all.filter((place) => seesByRole(place.roles, options.principal)) : all;
}

/**
 * THE SAME LIST FROM WHAT A FACE HOLDS: the schema, the places its view
 * registry names, and the arrangement — what `placesOf` makes from the
 * declaration, for a seat handed a store and its views rather than the app.
 * One builder, so the two can never name, address or order a place
 * differently.
 */
export function placesFrom(
  schema: AnySchema,
  lensPlaces: readonly Place[],
  options: { readonly pages?: PagesArrangement; readonly items?: readonly ViewItem[]; readonly lenses?: readonly { readonly as: string; readonly kinds: readonly string[]; readonly lens: ShippedLensName }[]; readonly home?: boolean } = {},
): readonly AppPlace[] {
  const { pages } = options;
  // The framework's own kinds — a room's messages — are read in their room, never a list of the app's (Graview HQ feature:f-chat-rooms).
  const kindsDeclared = (schema.kinds as readonly string[]).filter((kind) => !isPlaceless(schema.tryDefinition(kind)));
  const places = lensPlaces.filter((place) => kindsDeclared.includes(place.kind));
  const opening = openingOf(pages?.first, schema, places);
  const hidden = new Set(pages?.hide ?? []);
  // The kinds and the host's views `order` names, in its order: a view it names is listed there, among the kinds, not with the other pictures.
  const arranged = arrangedEntries(kindsDeclared, pages?.order, places);
  const kinds = arranged.flatMap((entry) => (entry.view ? [] : [entry.kind]));
  const ordered = arranged.flatMap((entry) => (entry.view ? [entry.view] : []));
  const out: AppPlace[] = [
    { slug: HOME_SLUG, title: "Home", kind: null, cardinality: "many", address: "/", stop: "#", ...(opening?.to === "home" || (opening === undefined && options.home) ? { first: true } : {}) },
    // The scene, a place like the others (FR-132): its stop rides on its address.
    { slug: OVERVIEW_SLUG, title: SCENE_TITLE, kind: null, cardinality: "many", address: OVERVIEW_PATH, stop: "#" },
  ];
  // A picture over several kinds once, under the first of them in the arrangement's order.
  const byKind = onePerPicture([...places].sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind)));
  const entryOf = (place: Place): AppPlace => {
    const lens = options.lenses?.find((one) => one.as === place.as && one.kinds.includes(place.kind));
    const shared = sharesItsName(place, places);
    return {
      slug: place.as,
      title: place.title,
      kind: place.kind,
      ...(place.over ? { over: place.over.filter((kind) => kindsDeclared.includes(kind)) } : {}),
      cardinality: "many",
      address: placePath(place.as, shared ? kindPath(schema, place.kind).slice(1) : undefined),
      stop: shared ? `#focus=aggregate:${place.kind}&in.view=${encodeURIComponent(place.as)}` : `#view=${encodeURIComponent(place.as)}`,
      ...(lens ? { lens: lens.lens } : {}),
      ...(place.name !== undefined ? { view: place.name } : {}),
      ...(place.hidden ? { hidden: true } : {}),
      ...(place.roles ? { roles: place.roles } : {}),
      ...(opening?.to === "place" && opening.place.as === place.as && (opening.place.kind === place.kind || place.over?.includes(opening.place.kind)) ? { first: true } : {}),
    };
  };
  for (const place of byKind) if (!ordered.some((view) => samePicture(view, place))) out.push(entryOf(place));
  for (const entry of arranged) {
    if (entry.view) {
      out.push(entryOf(entry.view));
      continue;
    }
    const kind = entry.kind;
    out.push({
      slug: kindPath(schema, kind).slice(1),
      title: listItemTitle(options.items, kind) ?? pluralLabel(schema, kind),
      kind,
      cardinality: "many",
      address: kindPath(schema, kind),
      stop: `#focus=aggregate:${kind}`,
      ...(hidden.has(kind) ? { hidden: true } : {}),
      ...(listRolesOf(options.items, kind) ? { roles: listRolesOf(options.items, kind)! } : {}),
      ...(opening?.to === "kind" && opening.kind === kind ? { first: true } : {}),
    });
  }
  return out;
}

/*
 * TWO VIEWS THAT SHOW THE SAME THING (Graview HQ
 * feature:f-page-zooms-out-to-the-city, docs/pages-and-lenses-are-one.md).
 *
 * Pages and lenses are becoming one thing: a view, at its own address, that
 * stands in the city as a board like every other. While they come together
 * an app may say the same view twice — two lenses with different titles
 * over the same picture, or a lens that is nothing but a kind's list, which
 * the kind's own list page already is. Each is a board, a place on the bar
 * and an address a person has to choose between for nothing. The checker
 * says which to keep, and the fix is the document edit that takes the other
 * away (`remove-view`), so a host applies it rather than anybody editing by
 * hand.
 */

/** A value said the same whatever order its keys were written in. */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value as Record<string, unknown>).filter((key) => (value as Record<string, unknown>)[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
  return JSON.stringify(value) ?? "undefined";
};

/** The kinds a view is a picture of, in order. */
export function kindsOfView(item: ViewItem): readonly string[] {
  const of = ofKinds(item);
  if (of.length > 0) return of;
  const bindings = (item.bindings ?? {}) as Readonly<Record<string, unknown>>;
  if (bindsOf({ name: item.draws }) === "entities") return [...new Set(Object.values(bindings).flatMap((binding) => (binding && typeof binding === "object" && typeof (binding as { kind?: unknown }).kind === "string" ? [(binding as { kind: string }).kind] : [])))];
  return Object.keys(bindings);
}

/** What a view draws, said once: two views with the same words draw the same picture. */
const pictureOf = (item: ViewItem): string =>
  canonical({ name: item.draws, kinds: [...kindsOfView(item)].sort(), bindings: item.bindings ?? {}, options: item.options ?? {}, arrangedBy: item.arrangedBy ?? null, create: item.create ?? true, export: item.export ?? true });

/** The kind whose whole list a blocks view is and nothing more — one block, `all('<kind>')` — or null. */
export function onlyAKindsList(lens: Pick<ViewItem, "draws" | "options">, kinds: readonly string[]): string | null {
  if (lens.draws !== "blocks") return null;
  const blocks = (lens.options as { blocks?: unknown } | undefined)?.blocks;
  if (!Array.isArray(blocks) || blocks.length !== 1) return null;
  const block = blocks[0] as Record<string, unknown> | null;
  if (!block || typeof block !== "object") return null;
  const extra = Object.keys(block).filter((key) => key !== "list" && key !== "as");
  if (extra.length > 0 || typeof block["list"] !== "string") return null;
  const said = /^\s*all\(\s*['"]([^'"]+)['"]\s*\)\s*$/.exec(block["list"]);
  return said && kinds.includes(said[1]!) ? said[1]! : null;
}

export function duplicateViewFindings<S extends AnySchema>(app: GraviewApp<S>): readonly PlaceFinding[] {
  const items = itemsOf(app);
  const kinds = app.schema.kinds as readonly string[];
  // Named by the arrangement as the bar and the opening read it: by title, by its id, or as a host's view.
  const named = (item: ViewItem) => {
    const title = String(item.title ?? "");
    const said = new Set([title.trim().toLowerCase(), placeSlug(title), item.id, `view:${placeSlug(title)}`]);
    return [...(app.pages?.primary ?? []), ...(app.pages?.first ? [app.pages.first] : [])].some((one) => said.has(one.trim().toLowerCase()) || said.has(placeSlug(one)));
  };
  const hiddenKinds = new Set([...(app.pages?.hide ?? []), ...hiddenListKinds(items)]);
  const findings: PlaceFinding[] = [];
  const seen = new Map<string, number>();
  items.forEach((item, index) => {
    const title = typeof item.title === "string" ? item.title.trim() : "";
    // A list is the list; untitled is no place; hidden is no place on the bar; one for some seats only is not the list every seat has.
    if (!isLensItem(item) || !title || item.hidden === true) return;
    const list = item.create === false || item.roles !== undefined ? null : onlyAKindsList(item, kinds);
    if (list && hiddenKinds.has(list)) return;
    if (list) {
      const plural = pluralLabel(app.schema, list);
      // Named by the arrangement, the place is not removed out from under it: the arrangement is pointed at the list first.
      if (named(item)) {
        findings.push({
          severity: "note",
          code: "view-duplicates-another",
          path: `views.items.${index}`,
          message: `The view "${title}" shows every ${nounOf(app.schema.tryDefinition(list), list)} as a list and nothing else, which is what the ${plural} page (${kindPath(app.schema, list)}) already shows. The arrangement names "${title}", so it stays until the arrangement names the list instead.`,
          fix: `Name "${list}" where pages names "${title}", then remove "${title}" ({"op": "remove-view", "title": "${title}"}).`,
        });
        return;
      }
      findings.push({
        severity: "warning",
        code: "view-duplicates-another",
        path: `views.items.${index}`,
        message: `The view "${title}" shows every ${nounOf(app.schema.tryDefinition(list), list)} as a list and nothing else, which is what the ${plural} page (${kindPath(app.schema, list)}) already shows — two boards and two places for one view. Keep the ${plural} page.`,
        fix: `Remove "${title}" ({"op": "remove-view", "title": "${title}"}); to say more than the list, give it a headline or a figure and it is a view of its own.`,
        edits: [{ op: "remove-view", title }],
      });
      return;
    }
    const picture = pictureOf(item);
    const first = seen.get(picture);
    if (first === undefined) {
      seen.set(picture, index);
      return;
    }
    const earlier = items[first]!;
    const earlierTitle = String(earlier.title).trim();
    // Keep the one the arrangement names (first, or on the bar's row); else the one said first.
    const keepLater = named(item) && !named(earlier);
    const [keep, drop, dropAt] = keepLater ? [title, earlierTitle, first] : [earlierTitle, title, index];
    if (keepLater) seen.set(picture, index);
    findings.push({
      severity: "warning",
      code: "view-duplicates-another",
      path: `views.items.${dropAt}`,
      message: `The views "${keep}" and "${drop}" draw the same ${item.draws} of the same ${kindsOfView(item).map((kind) => pluralLabel(app.schema, kind).toLowerCase()).join(" and ") || "records"}, with the same options — two boards and two places for one view. Keep "${keep}"${keepLater ? ", which the arrangement names" : ", said first"}.`,
      fix: `Remove "${drop}" ({"op": "remove-view", "title": "${drop}"}), and point any link to it at "${keep}".`,
      edits: [{ op: "remove-view", title: drop }],
    });
  });
  return findings;
}

/*
 * THE ROLES A PLACE OR A VIEW IS SAID FOR, JUDGED (Graview HQ
 * feature:f-places-and-views-by-role). A roles list names roles the app
 * declares — its policy's roles, the roles its grants and sights name, a
 * form's role — or `"visitor"`, somebody who never joined. A role nobody
 * declares is a typo that hides a place from everybody, so `graview check`
 * refuses it.
 */

/** What the declaration's lenses and the host's views say wrongly of the roles they are drawn for. */
export function placeRolesFindings<S extends AnySchema>(app: GraviewApp<S>, views: readonly HostView[] = []): readonly PlaceRolesFinding[] {
  const declared = declaredRolesOf(app);
  const out: PlaceRolesFinding[] = [];
  // A kind's own list said for roles as a picture is (Graview HQ feature:f-kind-list-roles): every view of the app.
  itemsOf(app).forEach((item, index) => {
    const kind = isListItem(item) ? ofKinds(item)[0] : undefined;
    const who = kind !== undefined ? `The list of ${pluralOf(app.schema, kind)}` : typeof item.title === "string" && item.title ? `"${item.title}"` : `views.items.${index}`;
    out.push(...rolesListFindings((item as { roles?: unknown }).roles, declared, who, `views.items.${index}.roles`));
  });
  for (const view of views) out.push(...rolesListFindings((view as { roles?: unknown }).roles, declared, `The view "${view.name}"`, `views.${view.name}.roles`));
  return out;
}
