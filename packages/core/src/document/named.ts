import { asNameTable } from "../own.js";
import type { GraviewDocument } from "./schema.js";

/**
 * THE DOCUMENT'S TABLES OF NAMES, holding only what it declares: its kinds,
 * each kind's fields, relations and computed fields, its acts, views, rooms
 * and lists. A rule or a template that names `constructor` or `toString`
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
    ...(pages ? { pages } : {}),
  } as GraviewDocument;
}
