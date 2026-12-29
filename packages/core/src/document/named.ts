import { asNameTable } from "../own.js";
import type { GraviewDocument } from "./schema.js";

/**
 * THE DOCUMENT'S TABLES OF NAMES, holding only what it declares: its kinds,
 * each kind's fields, relations and computed fields, its acts, views, rooms,
 * forms and lists. A rule or a template that names `constructor` or `toString`
 * finds what the document declares by that name, or nothing — never what
 * every object answers to.
 */
export function namedByName(document: GraviewDocument): GraviewDocument {
  const bare = <T>(table: T): T => (table && typeof table === "object" && !Array.isArray(table) ? (asNameTable(table as Readonly<Record<string, unknown>>) as T) : table);
  const kinds = bare(Object.fromEntries(Object.entries(document.kinds).map(([kind, spec]) => [kind, { ...spec, fields: bare(spec.fields), ...(spec.edges ? { edges: bare(spec.edges) } : {}), ...(spec.computed ? { computed: bare(spec.computed) } : {}) }])));
  const views = document.views ? bare(Object.fromEntries(Object.entries(document.views).map(([kind, slots]) => [kind, bare(slots)]))) : undefined;
  const pages = document.pages?.lists ? { ...document.pages, lists: bare(document.pages.lists) } : document.pages;
  return {
    ...document,
    kinds,
    ...(document.acts ? { acts: bare(document.acts) } : {}),
    ...(views ? { views } : {}),
    ...(document.rooms ? { rooms: bare(document.rooms) } : {}),
    ...(document.forms ? { forms: bare(document.forms) } : {}),
    ...(pages ? { pages } : {}),
  } as GraviewDocument;
}

/**
 * The same, in place, for a document being edited: a table an edit made or
 * replaced holds only what it declares too, before the next edit reads it.
 */
export function keepNamesByName(document: Record<string, unknown>): void {
  const bare = (table: unknown) => {
    if (table && typeof table === "object" && !Array.isArray(table) && Object.getPrototypeOf(table) !== null) Object.setPrototypeOf(table, null);
  };
  const kinds = document["kinds"] as Record<string, Record<string, unknown> | undefined> | undefined;
  bare(kinds);
  for (const spec of Object.values(kinds ?? {})) {
    if (!spec || typeof spec !== "object") continue;
    bare(spec["fields"]);
    bare(spec["edges"]);
    bare(spec["computed"]);
  }
  bare(document["acts"]);
  const views = document["views"] as Record<string, unknown> | undefined;
  bare(views);
  for (const slots of Object.values(views ?? {})) bare(slots);
  bare(document["rooms"]);
  bare(document["forms"]);
  bare((document["pages"] as { lists?: unknown } | undefined)?.lists);
}
