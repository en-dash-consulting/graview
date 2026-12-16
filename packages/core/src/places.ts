import type { GraviewApp, LensDeclaration } from "./app.js";
import { parseArrangement } from "./arrangement-words.js";
import { defOf } from "./schema/zod.js";
import { gridSortProblem } from "./grid-sort.js";
import { fieldSays } from "./schema/field-words.js";
import type { AnySchema } from "./schema/schema.js";
import { kindPath, placeSlug, VIEW_REFERENCE, type PagesArrangement, type Place } from "./views/types.js";
import { own } from "./own.js";
import { isLensItem, itemsOf, ofKinds, VIEW_ID } from "./view-items.js";

/**
 * THE LENSES THIS FRAMEWORK SHIPS, AND WHAT EACH ONE TAKES AS DATA (FR-79).
 *
 * One table, read by everything that has to agree about a declared lens:
 * `graview check` (what it holds a declaration to), `graview describe`
 * (what it says is drawn), `placesOf` (what a host lists) and the
 * primitives that draw it (which factory, with which options). A lens is a
 * place because this says it can be one, and the four of them cannot
 * disagree because none of them has a list of its own.
 *
 * `options` is what a declaration may hand the factory beyond its roles —
 * data only. What a factory needs that cannot be data (a timeline's
 * `format`, a calendar's `today`) is derived where it is drawn.
 */
export const SHIPPED_LENSES = {
  timeline: { binds: "fields", requiredRoles: ["start", "end"], options: ["columns", "extent", "tick", "minWindow", "arranging"] },
  calendar: { binds: "fields", requiredRoles: ["start"], options: ["today", "range", "weekStartsOn", "perCell", "horizon", "arranging", "search", "filters"] },
  coverage: { binds: "entities", requiredRoles: ["rows", "columns", "link"], options: ["rowRef", "rowGroup", "groupOrder", "requiredGroups", "requiredVia", "badge", "columnGroup", "sort", "columnSort", "search", "filters"] },
  board: { binds: "entities", requiredRoles: ["slots", "x", "y", "fill"], options: ["fillFrom", "slotCode", "zones", "aspect", "emptyLabel", "pickTarget", "arranging", "arrange"] },
  plan: { binds: "entities", requiredRoles: ["regions", "outline"], options: ["hues", "aspect", "undrawnLabel", "strayLabel", "draw", "place", "help"] },
  reach: { binds: "nothing", requiredRoles: [], options: [] },
  /**
   * A PLACE DRAWN FROM BLOCKS (FR-81): `options.blocks` is a list from the
   * closed set the home and every card are written in — headlines, figures,
   * lists of records drawn by their own cards and rows — about no one
   * record, standing on the kind its `on` names. The data-only way to a
   * picture no shipped lens draws.
   */
  blocks: { binds: "nothing", requiredRoles: [], options: ["blocks"] },
  /**
   * A STATUS BOARD (FR-97): a kind's records in columns by one choice field
   * — `bindings: { task: { column: "status" } }` — in the field's declared
   * order, each drawn by its card, and moved between columns only by an act
   * the seat may run that sets the field (`columnMoves`): dragged, carried
   * by the keyboard, or chosen from the card's menu ("Move to ›").
   *
   * `search` names the fields the Find box looks in (it stands unasked on a
   * board of more than `SEARCH_UNASKED` cards), `filters` the ones that stand
   * as chips; `move` puts a Move button under each card; `collapsed` columns
   * open shut, `hidden` ones are not drawn, and `cap` keeps each column to
   * its newest cards, with the way to the rest.
   */
  columns: { binds: "fields", requiredRoles: ["column"], options: ["sort", "search", "filters", "move", "collapsed", "cap", "hidden"] },
  /**
   * A MAP (Graview HQ feature:f-map-lens): a kind's records pinned where they
   * are — by a place field whose point the host kept beside it (`geo.ts`),
   * `bindings: { trip: { place: "where" } }`, or by two number fields,
   * `{ trip: { lat: "latitude", lng: "longitude" } }` — drawn on a plain
   * ground fitted to its pins, and each pin a link to its record. A kind
   * with neither has nothing to pin, and does not draw (`lens-no-coordinates`).
   * Nothing is fetched from outside: a host may hand it tiles of its own.
   */
  map: { binds: "fields", requiredRoles: [], options: ["search", "filters", "arranging"] },
} as const satisfies Record<string, { binds: "fields" | "entities" | "nothing"; requiredRoles: readonly string[]; options: readonly string[] }>;

export type ShippedLensName = keyof typeof SHIPPED_LENSES;

/** The roles a timeline lays out on its axis: both must be numbers. */
export const TIMELINE_AXIS_ROLES = ["start", "end"] as const;

/** From how many cards a status board shows its Find box without being asked (`options.search`). */
export const SEARCH_UNASKED = 20;

/** The shipped lenses' names, in the order the table gives them. */
export const SHIPPED_LENS_NAMES = Object.keys(SHIPPED_LENSES) as readonly ShippedLensName[];

/**
 * AN OPTION A SHIPPED LENS DOES NOT TAKE, IN WORDS (`lens-option-unknown`):
 * what the checker warns of a declaration that carries one, and what
 * `add-view` and `lensOptionsRefused` refuse a change that brings one with
 * (FR-190). One sentence and one fix, wherever it is said.
 */
export const unknownLensOption = (name: ShippedLensName, key: string, title: string, takes: readonly string[] = SHIPPED_LENSES[name].options): { readonly message: string; readonly fix: string } => ({
  message: `The ${name} lens takes no option "${key}", so "${title}" ignores it.`,
  fix: takes.length ? `Use one of: ${takes.join(", ")}.` : `The ${name} lens takes no options; drop it.`,
});

export const isShippedLens = (name: string): name is ShippedLensName => Object.hasOwn(SHIPPED_LENSES, name);

/** The roles a lens requires: its own declaration's, or the shipped lens's when it names none. */
export function requiredRolesOf(lens: Pick<LensDeclaration, "name" | "requiredRoles">): readonly string[] {
  return lens.requiredRoles ?? (isShippedLens(lens.name) ? SHIPPED_LENSES[lens.name].requiredRoles : []);
}

/** Which shape its bindings take: its own word, or the shipped lens's when it says none. */
export function bindsOf(lens: Pick<LensDeclaration, "name" | "binds">): "fields" | "entities" {
  if (lens.binds) return lens.binds;
  return isShippedLens(lens.name) && SHIPPED_LENSES[lens.name].binds === "entities" ? "entities" : "fields";
}

/**
 * A DECLARED LENS THAT DRAWS: which factory, the place it is, the kinds it
 * stands on, and the factory's data options, resolved from the declaration's
 * bindings. Everything here is data; `@graview/primitives` turns it into a
 * view (`registerDeclaredLenses`).
 */
export interface DrawnLens {
  /** Its index in `app.viewItems`. */
  readonly index: number;
  readonly lens: ShippedLensName;
  readonly title: string;
  /** The place's address word: its id. */
  readonly as: string;
  /** Other address words it answers to (`ViewItem.aliases`): an older address still lands on it. */
  readonly aliases?: readonly string[];
  /** The kinds it is a place over: its `on`, or derived from its bindings. */
  readonly kinds: readonly string[];
  /** The other kind of a picture over two (a coverage's columns). */
  readonly across?: string;
  /** What the factory is handed, as data. */
  readonly options: Readonly<Record<string, unknown>>;
  /** Kept off the lists (`ViewItem.hidden`): reached by its address, a link or `navigate`. */
  readonly hidden?: boolean;
  /** `false`: its page leaves off the forms that begin its kind (`ViewItem.create`). */
  readonly create?: false;
  /** The roles it is drawn for (`ViewItem.roles`); everybody where unsaid. */
  readonly roles?: readonly string[];
}

/** A declared lens that does not draw, and why — what `describe` says and `check` explains. */
export interface UndrawnLens {
  /** Its index in `app.viewItems`, or in `app.lenses` where `at` says so. */
  readonly index: number;
  /** Where it is in the declaration: `views.items.<i>` or `lenses.<i>`. */
  readonly at: string;
  readonly name: string;
  readonly title?: string;
  readonly why: string;
}

/** A finding about a declared lens or the arrangement, at its path in the declaration. */
export interface PlaceFinding {
  readonly severity: "warning" | "note";
  readonly code: string;
  readonly path: string;
  readonly message: string;
  readonly fix: string;
  /** The fix as the document edits a host applies, where it can be written down. */
  readonly edits?: readonly Record<string, unknown>[];
}

export interface DeclaredLenses {
  readonly drawn: readonly DrawnLens[];
  readonly undrawn: readonly UndrawnLens[];
  readonly findings: readonly PlaceFinding[];
}

/** Keeps the names of a listed option that hold, and drops the option where none does. */
function keepListed(options: Record<string, unknown>, key: string, holds: (one: string) => boolean): void {
  const given = options[key];
  const kept = Array.isArray(given) ? given.filter((one): one is string => typeof one === "string" && holds(one)) : [];
  if (kept.length > 0) options[key] = kept;
  else delete options[key];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The values an enum field takes, read from its schema; empty when it is not one. */
/** Whether a kind's field holds a number (a number, a whole number, a length of time): what a timeline's axis is laid out in. */
function isNumberField(schema: AnySchema, kind: string, field: string): boolean {
  const shape = schema.tryDefinition(kind)?.fields.shape as Record<string, unknown> | undefined;
  let def = defOf(own(shape, field));
  while (def && (def.type === "optional" || def.type === "default" || def.type === "nullable" || def.type === "prefault")) def = defOf(def.innerType);
  return def?.type === "number";
}

/**
 * WHAT A TIMELINE IS BOUND TO, IN WORDS: spans laid out by number — minutes
 * of a day, 0 to 1440 — across columns (a weekday, a lane). Said wherever a
 * timeline is refused, with the calendar for spans of dates, so a person
 * who reached for a timeline over a project's start and end dates is told
 * which lens draws that.
 */
export const timelineBindingsWords = (kind: string, start = "start", end = "end"): string =>
  `A timeline lays out spans by number — minutes of a day, 0 to 1440 — across columns: "bindings": { "${kind}": { "start": "<a number field>", "end": "<a number field>", "column": "<a choice field, like a weekday>" } }, or "options": { "columns": ["mon", "tue", …] }. For spans of dates, draw a calendar: "draws": "calendar", "bindings": { "${kind}": { "start": "${start}", "end": "${end}" } }, "options": { "range": "month" }.`;

/** What a map pins a kind's records by: a place field whose point the host keeps beside it, or two number fields. */
export type MapCoordinates = { readonly place: string } | { readonly lat: string; readonly lng: string };

/**
 * WHAT A MAP PINS ONE KIND BY: the place field its bindings name, else
 * their latitude and longitude, else — bound to nothing — the kind's first
 * place field; `false` where it has nothing to pin by. Read over the kind's
 * fields as a type each (`place`, `number`, or anything else). A binding
 * that names no field of the kind is the binding check's to say:
 * undefined. Why it cannot, in words, is `mapProblemOf` (`map-words.ts`),
 * which the checker and `add-view` say and a page never loads.
 */
export function mapCoordinatesOf(roles: Readonly<Record<string, unknown>>, types: Readonly<Record<string, string>>): MapCoordinates | false | undefined {
  const { place, lat, lng } = roles as Record<string, string | undefined>;
  for (const field of [place, lat, lng]) if (field !== undefined && !(typeof field === "string" && Object.hasOwn(types, field))) return undefined;
  if (place !== undefined) return types[place] === "place" && { place };
  if (lat === undefined && lng === undefined) {
    const found = Object.keys(types).find((field) => types[field] === "place");
    return found !== undefined && { place: found };
  }
  return types[lat!] === "number" && types[lng!] === "number" && { lat: lat!, lng: lng! };
}

/** A kind's fields as a map reads them: a place, a number, or anything else. */
export function mapTypesOf(schema: AnySchema, kind: string): Record<string, string> {
  const definition = schema.tryDefinition(kind);
  const types: Record<string, string> = {};
  for (const field in (definition?.fields.shape as object | undefined) ?? {}) types[field] = fieldSays(definition, field) === "place" ? "place" : isNumberField(schema, kind, field) ? "number" : "";
  return types;
}

function enumValues(schema: AnySchema, kind: string, field: string): readonly string[] {
  const shape = schema.tryDefinition(kind)?.fields.shape as Record<string, unknown> | undefined;
  // Read from zod's own definition, through optional and default, rather than through the JSON-schema writer a page need not carry.
  let def = defOf(own(shape, field));
  while (def && (def.type === "optional" || def.type === "default" || def.type === "nullable" || def.type === "prefault")) def = defOf(def.innerType);
  if (def?.type !== "enum") return [];
  const values = def.entries ? Object.values(def.entries) : (def.values ?? []);
  return values.filter((value): value is string => typeof value === "string");
}

/**
 * EVERY DECLARED LENS, SORTED INTO WHAT DRAWS AND WHAT DOES NOT.
 *
 * A lens draws when it names a lens this framework ships and gives itself a
 * `title` — the title is what makes it a place: a pill on the bar, a
 * drive-in from altitude, a page at `/places/<as>`. A lens without one is
 * bindings the checker holds, as every declared lens was before FR-79. A
 * titled lens whose options or bindings cannot make a picture does not draw,
 * and says why here, so the checker and the describer give the same reason
 * the picture is missing.
 */
/** Whether a place says its roles as a list of names: what is drawn by role. Anything else is the checker's to say (`place-roles-*`), and draws for everybody. */
export const rolesSaid = (roles: unknown): roles is readonly string[] => Array.isArray(roles) && roles.every((one) => typeof one === "string");

export function declaredLenses<S extends AnySchema>(app: GraviewApp<S>): DeclaredLenses {
  const drawn: DrawnLens[] = [];
  const undrawn: UndrawnLens[] = [];
  const findings: PlaceFinding[] = [];
  const kinds = new Set(app.schema.kinds as readonly string[]);
  const edges = new Set<string>();
  for (const kind of kinds) for (const edge of Object.keys((app.schema.tryDefinition(kind)?.edges as Record<string, unknown> | undefined) ?? {})) edges.add(edge);
  const fieldsOf = (kind: string) => Object.keys((app.schema.tryDefinition(kind)?.fields.shape as Record<string, unknown> | undefined) ?? {});
  /** Each id's first view, so two views cannot share an address. */
  const taken = new Map<string, number>();
  itemsOf(app).forEach((item, index) => {
    if (typeof item.id === "string" && !taken.has(item.id)) taken.set(item.id, index);
  });

  /* A lens with no place of its own is bindings the checker holds; one this app wrote is drawn by its own views. */
  (app.lenses ?? []).forEach((lens, index) => {
    undrawn.push({ index, name: lens.name, at: `lenses.${index}`, why: isShippedLens(lens.name) ? "it is no view of the app, so it is bindings the checker holds and no place" : "it is a lens this app wrote, drawn by the app's own views" });
  });
  itemsOf(app).forEach((item, index) => {
    if (!isLensItem(item)) return;
    const at = `views.items.${index}`;
    const of = ofKinds(item);
    const lens = { name: item.draws as string, of, options: item.options, bindings: item.bindings, arrangedBy: item.arrangedBy, hidden: item.hidden, create: item.create, roles: item.roles };
    const title = typeof item.title === "string" && item.title.trim().length > 0 ? item.title.trim() : undefined;
    const skip = (why: string, finding?: Omit<PlaceFinding, "severity"> & { severity?: PlaceFinding["severity"] }) => {
      undrawn.push({ index, name: lens.name, at, ...(title ? { title } : {}), why });
      if (finding) findings.push({ severity: "warning", ...finding });
    };
    if (!isShippedLens(lens.name)) {
      return skip(`"${lens.name}" is not a lens this framework draws`, { code: "view-draws-unknown", path: `${at}.draws`, message: `${title ? `"${title}"` : `views.items.${index}`} draws "${lens.name}", which is not a list, a lens the framework ships or a host's view, so nothing draws it.`, fix: `Say "list", one of ${SHIPPED_LENS_NAMES.join(", ")}, or "view:<a host's view>" — or keep a lens this app wrote in "lenses", where the checker holds its bindings.` });
    }
    if (!title) return skip("it has no title, so it is no place to name", { code: "view-title-missing", path: `${at}.title`, message: `views.items.${index} draws ${lens.name} but has no title, so nothing names it on the bar or at its address.`, fix: "Give it a title a person would say." });
    const shipped = SHIPPED_LENSES[lens.name];
    const given = isRecord(lens.options) ? lens.options : {};
    if (lens.options !== undefined && !isRecord(lens.options)) {
      return skip("its options are not an object", { code: "lens-options-not-an-object", path: `${at}.options`, message: `"${title}" has options that are not an object.`, fix: `Write them as { "<option>": <value> }, or drop them.` });
    }
    for (const key of Object.keys(given)) {
      if (!(shipped.options as readonly string[]).includes(key)) {
        findings.push({ severity: "warning", code: "lens-option-unknown", path: `${at}.options.${key}`, ...unknownLensOption(lens.name, key, title, shipped.options) });
      }
    }
    const options: Record<string, unknown> = {};
    for (const key of shipped.options) if (given[key] !== undefined) options[key] = given[key];
    if (lens.arrangedBy) options["arrangedBy"] = parseArrangement(lens.arrangedBy);

    const bindings = isRecord(lens.bindings) ? (lens.bindings as Record<string, unknown>) : {};
    let stands: string[] = [];
    let across: string | undefined;
    const bad = (path: string, message: string, fix: string) => skip(message, { code: "lens-cannot-draw", path, message: `"${title}" cannot draw: ${message}.`, fix });

    if (shipped.binds === "fields") {
      const bound = Object.keys(bindings).filter((kind) => isRecord(bindings[kind]));
      const unknown = bound.filter((kind) => !kinds.has(kind));
      if (bound.length === 0) return bad(`${at}.bindings`, "it binds no kind", `Bind a kind's fields: "bindings": { "<kind>": { ${shipped.requiredRoles.map((role) => `"${role}": "<field>"`).join(", ")} } }.`);
      if (unknown.length > 0) return; // the binding check says so, as an error
      options["bindings"] = bindings;
      stands = bound;
      if (lens.name === "timeline") {
        /*
         * A TIMELINE'S COLUMNS. Named in the options, or read from the field
         * its `column` role is bound to when that field is a set of values —
         * a weekday, a lane. A timeline with neither has nowhere to put a
         * span, so it says so rather than drawing an empty week.
         */
        /*
         * Its axis is a number, read as `Number(value)`: a date or a word
         * bound to `start` or `end` would place every span at nothing, so
         * it does not draw, and says what does (the calendar, for dates).
         */
        for (const kind of bound) {
          const roles = bindings[kind] as Record<string, unknown>;
          for (const role of TIMELINE_AXIS_ROLES) {
            const field = roles[role];
            if (typeof field !== "string" || !fieldsOf(kind).includes(field)) continue; // the binding check says so
            if (!isNumberField(app.schema, kind, field)) {
              return bad(`${at}.bindings.${kind}.${role}`, `its ${role} "${field}" is not a number, and a timeline's axis is`, timelineBindingsWords(kind, String(roles["start"] ?? "start"), String(roles["end"] ?? "end")));
            }
          }
        }
        const columns = given["columns"];
        if (Array.isArray(columns)) {
          options["columns"] = columns.map((column) => (typeof column === "string" ? { id: column, label: column } : column));
        } else {
          const derived = bound.flatMap((kind) => {
            const roles = bindings[kind] as Record<string, unknown>;
            const field = typeof roles["column"] === "string" ? (roles["column"] as string) : typeof roles["columns"] === "string" ? (roles["columns"] as string) : undefined;
            return field ? enumValues(app.schema, kind, field) : [];
          });
          const values = [...new Set(derived)];
          if (values.length === 0) return bad(`${at}.options.columns`, "it has no columns — no option names them and no `column` role is bound to a field of set values", timelineBindingsWords(bound[0]!));
          options["columns"] = values.map((value) => ({ id: value, label: value.toUpperCase() }));
        }
        if (options["extent"] === undefined) options["extent"] = 1440;
      }
      if (lens.name === "columns") {
        // The cards' order in each column, held to each bound kind's fields.
        if (options["sort"] !== undefined) {
          const problem = bound.map((kind) => gridSortProblem(options["sort"], fieldsOf(kind), kind)).find(Boolean);
          if (problem) {
            findings.push({ severity: "warning", code: "lens-sort", path: `${at}.options.sort`, message: `"${title}" cannot order its cards: ${problem}.`, fix: `Write { "by": "<a field>", "direction": "asc" }, or drop it.` });
            delete options["sort"];
          }
        }
        // A board's columns are a field's choices: a field of free text or numbers has no columns to stand in.
        const values = new Set<string>();
        for (const kind of bound) {
          const field = (bindings[kind] as Record<string, unknown>)["column"];
          if (typeof field !== "string" || !fieldsOf(kind).includes(field)) return; // the binding check says so, as an error
          const choices = enumValues(app.schema, kind, field);
          if (choices.length === 0) {
            return bad(`${at}.bindings.${kind}.column`, `its column field "${field}" is not a choice`, `Bind "column" to a choice field of ${kind}, like a status.`);
          }
          for (const value of choices) values.add(value);
        }
        // What the board shows of itself, kept to what it can honor; the checker says what it left out (`checkDeclaredLenses`).
        if (typeof options["move"] !== "boolean") delete options["move"];
        if (!(Number.isInteger(options["cap"]) && (options["cap"] as number) >= 1 && (options["cap"] as number) <= 500)) delete options["cap"];
        for (const key of ["collapsed", "hidden"]) keepListed(options, key, (one) => values.has(one));
      }
      if (lens.name === "map") {
        /*
         * WHAT EACH BOUND KIND IS PINNED BY, resolved once here: its place
         * field, or its latitude and longitude. A kind with neither has
         * nothing to pin, so the map does not draw and says why, rather
         * than standing as an empty ground.
         */
        const pinned: Record<string, MapCoordinates> = {};
        for (const kind of bound) {
          const found = mapCoordinatesOf(bindings[kind] as Record<string, unknown>, mapTypesOf(app.schema, kind));
          if (found === undefined) return; // the binding check says so, as an error
          // Said in words by the checker (`checkDeclaredLenses`), which a page never loads.
          if (!found) return skip(`it has nothing to pin ${kind} by`);
          pinned[kind] = found;
        }
        options["bindings"] = pinned;
      }
      if (lens.name === "calendar" && options["today"] !== undefined && !(typeof options["today"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(options["today"]))) {
        return bad(`${at}.options.today`, "its today is not a date", `Write it as "YYYY-MM-DD", or leave it out and the calendar opens on the day it is drawn.`);
      }
      if (lens.name === "calendar" && options["horizon"] !== undefined) {
        /* A horizon of years: how many at the least, what the app calls them, and the first and last outright where it says them. A number is the years, called "Years". */
        const horizon = options["horizon"];
        const year = (value: unknown) => value === undefined || (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 9999);
        const whole = typeof horizon === "number" ? { years: horizon, title: "Years" } : horizon;
        const fits =
          isRecord(whole) &&
          Number.isInteger(whole["years"]) &&
          (whole["years"] as number) >= 1 &&
          (whole["years"] as number) <= 200 &&
          typeof whole["title"] === "string" &&
          whole["title"].trim().length > 0 &&
          year(whole["from"]) &&
          year(whole["to"]) &&
          Object.keys(whole).every((key) => ["years", "title", "from", "to"].includes(key)) &&
          !(typeof whole["from"] === "number" && typeof whole["to"] === "number" && whole["to"] < whole["from"]);
        if (fits) options["horizon"] = whole;
        else {
          delete options["horizon"];
          findings.push({ severity: "warning", code: "lens-horizon", path: `${at}.options.horizon`, message: `"${title}" has a horizon that is not a span of years, so it offers no span of years.`, fix: `Write { "years": 30, "title": "The career" } — "from" and "to" (years, like 1962 and 2023) only to pin its ends, which otherwise reach the first and last of its records.` });
        }
      }
      if (lens.name === "calendar" && options["range"] !== undefined && !["day", "week", "month", "quarter", "year", "years", "agenda"].includes(options["range"] as string)) {
        return bad(`${at}.options.range`, `its range "${String(options["range"])}" is not one a calendar opens at`, `Use one of: day, week, month, quarter, year, agenda.`);
      }
    } else if (shipped.binds === "entities") {
      /** A role's binding as the factory reads it: a kind, an edge, a path or a field name. */
      const role = (name: string): string | { path: readonly string[] } | undefined => {
        const binding = bindings[name] as Record<string, unknown> | undefined;
        if (!isRecord(binding)) return undefined;
        if (typeof binding["kind"] === "string") return binding["kind"];
        if (typeof binding["edge"] === "string") return binding["edge"];
        if (Array.isArray(binding["path"])) return { path: binding["path"] as string[] };
        if (typeof binding["field"] === "string") return binding["field"];
        return undefined;
      };
      for (const name of shipped.requiredRoles) if (role(name) === undefined) return; // the binding check says so, as an error
      const kindRole = lens.name === "coverage" ? "rows" : lens.name === "board" ? "slots" : "regions";
      const main = role(kindRole) as string;
      if (!kinds.has(main)) return;
      if (lens.name === "coverage") {
        const columns = role("columns") as string;
        if (!kinds.has(columns)) return;
        const link = role("link");
        if (typeof link === "string" && !edges.has(link)) return;
        Object.assign(options, { rows: main, columns, link });
        if (columns !== main) across = columns;
        /* The rows' order and the columns', each held to its own kind's fields: an order by what is not there is said, and drawn as it came. */
        for (const [key, kind] of [["sort", main], ["columnSort", columns]] as const) {
          if (options[key] === undefined) continue;
          const problem = gridSortProblem(options[key], fieldsOf(kind), kind);
          if (problem) {
            findings.push({ severity: "warning", code: "lens-sort", path: `${at}.options.${key}`, message: `"${title}" cannot order its ${key === "sort" ? "rows" : "columns"}: ${problem}.`, fix: `Write { "by": "<a field of ${kind}>", "direction": "asc" }, or drop it.` });
            delete options[key];
          }
        }
      } else if (lens.name === "board") {
        Object.assign(options, { slots: main, x: role("x"), y: role("y"), fill: role("fill") });
        for (const field of ["x", "y"]) if (!fieldsOf(main).includes(options[field] as string)) return;
      } else {
        Object.assign(options, { regions: main, outline: role("outline") });
        for (const optional of ["markers", "at", "within", "nests", "regionKind", "markerKind"]) {
          const value = role(optional);
          if (typeof value === "string") options[optional] = value;
        }
      }
      stands = [main];
    } else if (lens.name === "blocks") {
      // A place drawn from blocks stands where it is told, and draws what its blocks say (their words are checked with the views).
      if (lens.of.length === 0) return bad(`${at}.of`, "it does not say which kind it stands on", `Say "of": "<the kind it is a place of>".`);
      if (!Array.isArray(options["blocks"]) || options["blocks"].length === 0) return bad(`${at}.options.blocks`, "it has no blocks to draw", `Say "options": { "blocks": [{ "headline": "…" }, { "list": "all('<kind>')", "as": "card" }] }.`);
    } else {
      // The reach lens draws the policy, over the people: it stands where it is told, or on the people.
      const people = ["user", "person", "member"].find((kind) => kinds.has(kind));
      if (lens.of.length === 0 && !people) return bad(`${at}.of`, "it does not say which kind it stands on", `Say "of": "<the kind whose records are the people>".`);
      stands = people ? [people] : [];
    }

    if (lens.of.length > 0 || item.of !== undefined) {
      const unknownKind = lens.of.find((kind) => !kinds.has(kind));
      if (lens.of.length === 0 || unknownKind !== undefined) {
        return bad(`${at}.of`, `it stands on "${String(unknownKind ?? item.of)}", which is not a kind`, `Use one of: ${[...kinds].join(", ")}.`);
      }
      stands = [...lens.of];
      // A coverage stood on its columns is across its rows: the other kind is whichever it does not stand on.
      if (lens.name === "coverage") {
        const other = [options["rows"], options["columns"]].find((kind) => kind !== lens.of[0]);
        across = typeof other === "string" ? other : undefined;
      }
    }
    // What Find looks in and what stands as chips (Roadmap f-lens-search-filter): the arranged kind's fields — `label` its name — and its relations for chips.
    const arranges = typeof options["rows"] === "string" ? options["rows"] : stands[0];
    if (arranges !== undefined) {
      const fields = ["label", ...fieldsOf(arranges)];
      const chips = new Set(["is", ...fields, ...Object.keys((app.schema.tryDefinition(arranges)?.edges as Record<string, unknown> | undefined) ?? {})]);
      keepListed(options, "search", (one) => fields.includes(one));
      keepListed(options, "filters", (one) => chips.has(one.split(".")[0]!));
    }
    const as = typeof item.id === "string" ? item.id : "";
    if (!VIEW_ID.test(as)) return bad(`${at}.id`, `its id "${as}" is not an address word`, `Give it an id of lower case letters, digits and dashes, like "${placeSlug(title) || "the-week"}".`);
    // Two views of one id: the first is drawn, and the checker says so (`view-id-taken`).
    if (taken.get(as) !== index) return skip(`another view already has the id "${as}"`);
    const create: unknown = lens.create;
    if (create !== undefined && typeof create !== "boolean") {
      findings.push({ severity: "warning", code: "lens-create", path: `${at}.create`, message: `"${title}" says create ${JSON.stringify(create)}, which is neither true nor false, so its page keeps the forms that begin its kind.`, fix: `Say "create": false to leave them off, or drop it.` });
    }
    const aliases = (item.aliases ?? []).filter((alias) => typeof alias === "string" && VIEW_ID.test(alias) && alias !== as);
    drawn.push({ index, lens: lens.name, title, as, ...(aliases.length > 0 ? { aliases } : {}), kinds: stands, ...(across ? { across } : {}), options, ...(lens.hidden === true ? { hidden: true } : {}), ...(create === false ? { create: false as const } : {}), ...(rolesSaid(lens.roles) ? { roles: lens.roles as readonly string[] } : {}) });
  });
  return { drawn, undrawn, findings };
}

/** The most places that stand on the bar's row, Home among them, however much room it has: past it a row is a list to read, not a choice to see. */
export const MOST_STANDING = 6;

/**
 * THE KINDS THAT SUPPORT THE OTHERS, which fold into the bar's "More" when
 * the declaration names no `pages.primary`:
 *
 *   - a kind the home leaves off (`pages.hide`);
 *   - a kind of a module drawn only for those who keep it (the
 *     installation's people and invitations: `visibility: "admin"`);
 *   - a note about other things: a kind whose every tie points out at two
 *     or more kinds, and that nothing points at — a reason "about a task
 *     or a list", a comment about a plan, a person or a place.
 *
 * Everything else is a main kind. A picture stands with its kind.
 */
export function supportingKinds(
  schema: AnySchema,
  pages: PagesArrangement | undefined,
  kept: Iterable<string> = [],
): ReadonlySet<string> {
  const kinds = schema.kinds as readonly string[];
  // Each tie's far kinds, other than the kind itself; a tie to "*" reaches every kind.
  const ties = (kind: string) =>
    Object.values((schema.tryDefinition(kind)?.edges ?? {}) as Record<string, { readonly to: readonly string[] | "*" }>).map((edge) =>
      (edge.to === "*" ? kinds : edge.to).filter((far) => far !== kind),
    );
  const pointedAt = new Set(kinds.flatMap((kind) => ties(kind).flat()));
  return new Set([...(pages?.hide ?? []), ...kept, ...kinds.filter((kind) => !pointedAt.has(kind) && ties(kind).length > 0 && ties(kind).every((far) => far.length >= 2))]);
}

/**
 * What `pages.primary` names, resolved: the kinds and the places (by
 * `kind|as`) it stands up; undefined when the declaration says nothing.
 * A word that names nothing is passed over (`graview check` says so).
 */
export function primaryOf(
  pages: PagesArrangement | undefined,
  schema: AnySchema,
  places: readonly Place[],
): { readonly kinds: ReadonlySet<string>; readonly places: ReadonlySet<string> } | undefined {
  if (!pages?.primary) return undefined;
  // By address word, as `first` is read: a kind's name or plural, a place's title or `as`.
  const words = new Set(pages.primary.map(placeSlug));
  return {
    kinds: new Set((schema.kinds as readonly string[]).filter((kind) => words.has(placeSlug(kind)) || words.has(kindPath(schema, kind).slice(1)))),
    places: new Set(places.filter((place) => words.has(place.as) || words.has(placeSlug(place.title)) || (place.name !== undefined && pages.primary!.includes(VIEW_REFERENCE + place.name))).map((place) => `${place.kind}|${place.as}`)),
  };
}

/** The home's address word: what a link or a view's navigate names the app's front page by (FR-235). */
export const HOME_SLUG = "home";
/** The scene's address word (FR-132), whatever the declaration calls the scene. */
export const OVERVIEW_SLUG = "overview";
/** The scene's address on the routed face (FR-132); its stop rides on it as the fragment. */
export const OVERVIEW_PATH = `/places/${OVERVIEW_SLUG}`;
/** What the bar's switch calls the scene (FR-137), on a routed face that still draws one: the one face has no switch, and format 2 no word for it. */
export const SCENE_TITLE = "Scene";
/** What the switch calls the routed face (FR-137). */
export const PAGES_TITLE = "Pages";

/** Kinds in the arrangement's order: those `order` names first, the rest as given. */
export function orderKinds(kinds: readonly string[], order: readonly string[] | undefined): readonly string[] {
  if (!order || order.length === 0) return kinds;
  const named = order.filter((kind) => kinds.includes(kind));
  return [...new Set(named), ...kinds.filter((kind) => !named.includes(kind))];
}

/** The name of the host's view a word of the arrangement names (`view:<name>`), or undefined for any other word. */
export function viewReference(word: string): string | undefined {
  return word.startsWith(VIEW_REFERENCE) ? word.slice(VIEW_REFERENCE.length).trim() || undefined : undefined;
}

/** One entry of the arranged list: a kind's list, or a host's view `pages.order` names, at its place in the order. */
export type ArrangedEntry = { readonly kind: string; readonly view?: undefined } | { readonly kind: string; readonly view: Place };

/**
 * THE KINDS' LISTS AND THE VIEWS `pages.order` NAMES, IN ITS ORDER: what it
 * names first — a kind, or `view:<name>` for a host's view registered here
 * on one of `kinds` — then the other kinds as given. A view not registered
 * here is passed over until it is.
 */
export function arrangedEntries(kinds: readonly string[], order: readonly string[] | undefined, places: readonly Place[]): readonly ArrangedEntry[] {
  const out: ArrangedEntry[] = [];
  const listed = new Set<string>();
  for (const word of order ?? []) {
    const name = viewReference(word);
    const view = name === undefined ? undefined : places.find((one) => one.name === name && kinds.includes(one.kind));
    if (view) {
      if (!out.some((held) => held.view === view)) out.push({ kind: view.kind, view });
    } else if (name === undefined && kinds.includes(word) && !listed.has(word)) {
      listed.add(word);
      out.push({ kind: word });
    }
  }
  for (const kind of kinds) if (!listed.has(kind)) out.push({ kind });
  return out;
}

/** Where `first` opens, resolved against the places and kinds a face has. */
export type Opening = { readonly to: "home" } | { readonly to: "place"; readonly place: Place } | { readonly to: "kind"; readonly kind: string };


export function openingOf(first: string | undefined, schema: AnySchema, places: readonly Place[]): Opening | undefined {
  if (first === undefined) return undefined;
  const word = first.trim();
  if (word === "" ) return undefined;
  if (word.toLowerCase() === "home" || word === "/") return { to: "home" };
  const slug = placeSlug(word);
  // A host's view by its manifest name (`view:<name>`): where it is registered here; else nothing matches it yet.
  const place = places.find((one) => one.title === word || VIEW_REFERENCE + one.name === word) ?? places.find((one) => one.as === slug);
  if (place) return { to: "place", place };
  const kinds = schema.kinds as readonly string[];
  const kind = kinds.find((one) => one === word) ?? kinds.find((one) => kindPath(schema, one).slice(1) === slug);
  return kind ? { to: "kind", kind } : undefined;
}

/** A lens whose bindings the checker holds: one of `lenses`, or a view drawn by a lens, with where it is said. */
export type BoundLens = LensDeclaration & { readonly title?: string; readonly at: string };

/**
 * EVERY LENS WHOSE BINDINGS THE CHECKER HOLDS: each of `lenses` (no place of
 * its own) and each view drawn by a lens (`viewItems`), as one list, each at
 * its path in the declaration. What the binding checks and `describe` read.
 */
export function boundLenses(app: Pick<GraviewApp, "lenses" | "viewItems">): readonly BoundLens[] {
  return [
    ...(app.lenses ?? []).map((lens, index) => ({ ...lens, at: `lenses.${index}` })),
    ...itemsOf(app).flatMap((item, index) =>
      isLensItem(item)
        ? [{ name: item.draws, at: `views.items.${index}`, ...(typeof item.title === "string" ? { title: item.title } : {}), ...(item.bindings ? { bindings: item.bindings } : {}), ...(item.options ? { options: item.options } : {}), ...(item.arrangedBy ? { arrangedBy: item.arrangedBy } : {}) }]
        : [],
    ),
  ];
}
