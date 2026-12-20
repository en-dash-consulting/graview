/*
 * `@graview/core/findable` — HOW AN APP IS FOUND BY SEARCH AND AI (Graview
 * HQ feature:f-app-found-by-search-and-ai): the properties each kind of
 * record may fill in schema.org's words, the field the framework guesses
 * for each where the declaration says none, and the checker's words for a
 * `findable` that names what the app has not got.
 *
 * On no page. `graview check` reads it, and `@graview/pages/found`, which
 * writes the outputs — the head, the structured data, the sitemap, the
 * robots rules, `llms.txt` and the Markdown pages — from what a signed-out
 * visitor is served. The shape (`AppFindable`) is on `@graview/core`.
 */
import type { GraviewApp } from "./app.js";
import { placesOf } from "./app-places.js";
import type { AppFindable, FindableKind, FindableType } from "./findable-shape.js";
import { error, warning, type Finding } from "./document/findings.js";
import { FindableObjectSpec, FindableSpec } from "./document/findable-spec.js";
import type { GraviewDocument } from "./document/schema.js";
import { BOOKKEEPING_DATE, kindDateField } from "./kind-date.js";
import type { AnySchema } from "./schema/schema.js";
import { datedFieldsOf } from "./schema/reading.js";
import { fileFieldsOf } from "./schema/file-fields.js";
import { isMarkdownField } from "./schema/markdown.js";
import { typedFieldOf } from "./schema/typed-field-of.js";

export type { AppFindable, FindableHide, FindableKind, FindableType } from "./findable-shape.js";

/** Every type a kind may say it is, and its name in schema.org. A record of a `faq` kind is a `Question`; its list is an `FAQPage`. */
export const FINDABLE_TYPES: Readonly<Record<FindableType, string>> = {
  event: "Event",
  place: "Place",
  product: "Product",
  article: "Article",
  person: "Person",
  faq: "Question",
};

/** The properties each type fills from a field, beyond its name (the record's label) and its address. `name` and `description` are every type's. */
export const FINDABLE_PROPERTIES: Readonly<Record<FindableType, readonly string[]>> = {
  event: ["name", "description", "startDate", "endDate", "location", "image", "organizer"],
  place: ["name", "description", "address", "geo", "telephone", "image", "openingHours"],
  product: ["name", "description", "image", "sku", "brand", "price"],
  article: ["name", "description", "datePublished", "dateModified", "author", "image", "articleBody"],
  person: ["name", "description", "jobTitle", "image", "email", "telephone", "worksFor"],
  faq: ["name", "answer"],
};

/** What a kind that says no type fills: its name and its description. */
export const PLAIN_PROPERTIES: readonly string[] = ["name", "description", "image"];

/** The properties a relation may fill, by the label of the record it reaches: who organized it, where it is, who wrote it. */
export const RELATION_PROPERTIES: ReadonlySet<string> = new Set(["location", "organizer", "author", "worksFor", "brand"]);

type Definition = { readonly fields?: unknown; readonly edges?: unknown; readonly computed?: unknown; readonly fieldRoles?: Readonly<Record<string, string>> } | undefined;

const shapeOf = (definition: Definition): Readonly<Record<string, unknown>> => (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};

/**
 * WHAT AN APP SAYS, READ SAFELY: its `findable` where it has the shape the
 * checker holds it to, `{}` (the defaults) where it says none, and `false`
 * — off — where it says something malformed, so an app compiled loosely
 * is told of nothing rather than failing every answer.
 */
export function findableOfApp(app: { readonly findable?: unknown }): AppFindable | false {
  if (app.findable === undefined) return {};
  return FindableSpec.safeParse(app.findable).success ? (app.findable as AppFindable | false) : false;
}

/** The names a property may be filled from: a field, a computed field, a place field's point, a relation. */
export function fillableNames(definition: Definition): { readonly fields: readonly string[]; readonly relations: readonly string[] } {
  const shape = shapeOf(definition);
  return {
    fields: [...Object.keys(shape), ...Object.keys(shape).filter((name) => typedFieldOf(shape[name]) === "place").map((name) => `${name}Geo`), ...Object.keys((definition?.computed as Record<string, unknown> | undefined) ?? {})],
    relations: Object.keys((definition?.edges as Record<string, unknown> | undefined) ?? {}),
  };
}

const named = (names: readonly string[], ...wanted: string[]): string | undefined => names.find((name) => wanted.includes(name.toLowerCase()));

/**
 * THE FIELD EACH PROPERTY IS FILLED FROM, for one kind: what the
 * declaration says, then — for a property it leaves out — the field the
 * framework guesses: the kind's date for when it happens or was published,
 * a place field for where, its first picture field for its image, a field
 * named for the property. Never a phone number or an address to write to,
 * which only a declaration fills.
 */
export function findableFieldsOf(definition: Definition, said: FindableKind | undefined): Readonly<Record<string, string>> {
  const type = said?.is;
  const allowed = type ? FINDABLE_PROPERTIES[type] : PLAIN_PROPERTIES;
  const shape = shapeOf(definition);
  const names = Object.keys(shape);
  const guess: Record<string, string | undefined> = {};
  const dates = datedFieldsOf(definition as never);
  const date = kindDateField(dates, definition?.fieldRoles?.["when"]);
  const pictures = fileFieldsOf(definition);
  const place = names.find((name) => typedFieldOf(shape[name]) === "place");
  guess["image"] = pictures[0];
  guess["description"] = named(names, "description", "summary", "about");
  if (type === "event") {
    guess["startDate"] = date?.name;
    guess["endDate"] = dates.find((field) => field.name !== date?.name && /^(end|ends|until|endDate|endsAt|finish)$/i.test(field.name))?.name;
    guess["location"] = place ?? named(names, "location", "venue", "where", "place", "address");
  } else if (type === "place") {
    guess["address"] = place ?? named(names, "address", "location");
    guess["geo"] = place ? `${place}Geo` : undefined;
    guess["openingHours"] = named(names, "openinghours", "hours");
  } else if (type === "product") {
    guess["price"] = named(names, "price", "cost");
    guess["sku"] = named(names, "sku");
    guess["brand"] = named(names, "brand", "maker");
  } else if (type === "article") {
    guess["datePublished"] = dates.find((field) => /^(published|publishedAt|publishedOn|datePublished)$/i.test(field.name))?.name ?? date?.name;
    guess["dateModified"] = dates.find((field) => BOOKKEEPING_DATE.test(field.name) && /updated|modified|edited/i.test(field.name))?.name;
    guess["author"] = named(names, "author", "byline", "by");
    guess["articleBody"] = names.find((name) => isMarkdownField(shape[name])) ?? named(names, "body", "text", "content");
  } else if (type === "person") {
    guess["jobTitle"] = named(names, "jobtitle", "role", "position", "title");
  } else if (type === "faq") {
    guess["answer"] = named(names, "answer", "reply") ?? names.find((name) => isMarkdownField(shape[name]));
  }
  const out: Record<string, string> = {};
  for (const property of allowed) {
    const field = said?.fields?.[property] ?? guess[property];
    if (field !== undefined) out[property] = field;
  }
  return out;
}

/* ------------------------------------------------------------- the checker */

export type FindableFindingCode = "findable-kind" | "findable-place" | "findable-property" | "findable-field" | "findable-answer" | "findable-long";

export interface FindableFinding {
  readonly code: FindableFindingCode;
  readonly severity: "error" | "warning";
  /** Dotted under `findable`: `hide.kinds.0`, `kinds.game.fields.startDate`. */
  readonly at: string;
  readonly message: string;
  readonly fix: string;
}

const quoted = (names: Iterable<string>): string => [...names].map((name) => `"${name}"`).join(", ") || "none";

/** Every finding about an app's `findable`, in the order it is written. */
export function findableFindings<S extends AnySchema>(findable: AppFindable | false | undefined, app: GraviewApp<S>): FindableFinding[] {
  if (!findable || !FindableSpec.safeParse(findable).success) return [];
  const out: FindableFinding[] = [];
  const kinds = app.schema.kinds as readonly string[];
  (findable.hide?.kinds ?? []).forEach((kind, index) => {
    if (!kinds.includes(kind)) out.push({ code: "findable-kind", severity: "error", at: `hide.kinds.${index}`, message: `findable hides "${kind}", which is not a kind of this app.`, fix: `Name one of its kinds: ${quoted(kinds)}.` });
  });
  const places = placesOf(app);
  (findable.hide?.places ?? []).forEach((place, index) => {
    const said = place.trim().toLowerCase();
    if (!places.some((one) => one.slug === said || one.address === place.trim() || one.title.toLowerCase() === said)) {
      out.push({ code: "findable-place", severity: "error", at: `hide.places.${index}`, message: `findable hides "${place}", which is not a place of this app.`, fix: `Name one of its places: ${quoted(places.map((one) => one.slug))}.` });
    }
  });
  for (const [kind, said] of Object.entries(findable.kinds ?? {})) {
    if (!kinds.includes(kind)) {
      out.push({ code: "findable-kind", severity: "error", at: `kinds.${kind}`, message: `findable says what "${kind}" is, which is not a kind of this app.`, fix: `Name one of its kinds: ${quoted(kinds)}.` });
      continue;
    }
    const definition = app.schema.tryDefinition(kind) as Definition;
    const allowed = said.is ? FINDABLE_PROPERTIES[said.is] : PLAIN_PROPERTIES;
    const { fields, relations } = fillableNames(definition);
    for (const [property, field] of Object.entries(said.fields ?? {})) {
      const at = `kinds.${kind}.fields.${property}`;
      if (!allowed.includes(property)) {
        out.push({ code: "findable-property", severity: "error", at, message: `${said.is ? `A ${said.is}` : `A kind that says no type`} has no property "${property}".`, fix: `Fill one of ${quoted(allowed)}${said.is ? "" : ", or say what the kind is (is)"}.` });
      } else if (!fields.includes(field) && !(RELATION_PROPERTIES.has(property) && relations.includes(field))) {
        out.push({ code: "findable-field", severity: "error", at, message: `"${kind}" has no field "${field}" to fill ${property} from.`, fix: `Name one of its fields: ${quoted(RELATION_PROPERTIES.has(property) ? [...fields, ...relations] : fields)}.` });
      }
    }
    if (said.is === "faq" && findableFieldsOf(definition, said)["answer"] === undefined) {
      out.push({ code: "findable-answer", severity: "warning", at: `kinds.${kind}`, message: `"${kind}" is a question, and nothing says which field holds its answer, so search is told the question alone.`, fix: `Say it: fields: { answer: "<field>" }.` });
    }
  }
  if (findable.title !== undefined && findable.title.length > 60) out.push({ code: "findable-long", severity: "warning", at: "title", message: `findable's title is ${findable.title.length} characters; a search result shows about 60.`, fix: "Say it in 60 characters or fewer." });
  if (findable.description !== undefined && findable.description.length > 160) out.push({ code: "findable-long", severity: "warning", at: "description", message: `findable's description is ${findable.description.length} characters; a search result shows about 160.`, fix: "Say it in 160 characters or fewer." });
  return out;
}

/** The shape of a document's `findable`, said as the compiler says a document's: nothing, when it is one. */
export function findableShapeFindings(findable: unknown, at = "findable"): Finding[] {
  if (findable === undefined || findable === false) return [];
  // An object is judged as the object it means to be, so a wrong key is said where it stands rather than as "not false".
  const parsed = (typeof findable === "object" && findable !== null && !Array.isArray(findable) ? FindableObjectSpec : FindableSpec).safeParse(findable);
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => {
    const path = [at, ...issue.path.map(String)].join(".");
    const keys = (issue as { keys?: readonly string[] }).keys;
    return keys
      ? error("unknown-key", path, `${keys.map((k) => `"${k}"`).join(", ")} ${keys.length === 1 ? "is" : "are"} not part of a Graview document here`, "findable says title, description, ai, hide and kinds; a kind says is and fields")
      : error("shape", path, issue.message);
  });
}

/** A document's `findable`, judged with its own sentences at its own paths, over the app it compiles to. */
export function documentFindableFindings<S extends AnySchema>(document: GraviewDocument, app: GraviewApp<S>): Finding[] {
  if (document.findable === undefined) return [];
  const shape = findableShapeFindings(document.findable);
  if (shape.length > 0) return shape;
  return findableFindings(document.findable as AppFindable | false, app).map((finding) => (finding.severity === "warning" ? warning : error)(finding.code, `findable.${finding.at}`, finding.message, finding.fix));
}
