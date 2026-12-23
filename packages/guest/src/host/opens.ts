import type { AnySchema, FileValue } from "@graview/core";
import { telHref, typedFieldOf } from "@graview/core/words";
import { linkAddress } from "./external-links.js";
import { fileFieldKind, storedFilesOf } from "./marks.js";

/*
 * WHAT A FRAME MAY HAVE OPENED (HQ
 * feature:f-frame-view-window-open-form-file): what a record's field holds,
 * where the app declares the field as a url, an email, a phone or a file.
 * The frame names the record and the field; the address is the record's,
 * read by the host. Judged here for a page and for a headless run alike: no
 * DOM.
 */

/** What a field a frame may open holds. */
export type OpensAs = "url" | "email" | "phone" | "file";

type Def = { readonly type?: string; readonly format?: string; readonly innerType?: unknown; readonly checks?: readonly unknown[] };
const defOf = (schema: unknown): Def | undefined => (schema as { _zod?: { def?: Def } } | undefined)?._zod?.def;

/** Which of them a field's schema is — under optional, default and nullable — or undefined for any other field. */
export function opensAs(schema: unknown): OpensAs | undefined {
  if (schema === undefined) return undefined;
  if (fileFieldKind(schema)) return "file";
  if (typedFieldOf(schema) === "phone") return "phone";
  for (let def = defOf(schema); def; def = defOf(def.innerType)) {
    if (def.type !== "string") continue;
    for (const format of [def.format, ...(def.checks ?? []).map((check) => defOf(check)?.format)]) if (format === "url" || format === "email") return format;
  }
  return undefined;
}

/** A field's schema, by its kind and name: the kind's own, never what an object carries by its prototype. */
export function fieldOf(schema: AnySchema, kind: string, field: string): unknown {
  const shape = (schema.tryDefinition(kind as never)?.fields as { readonly shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  return Object.hasOwn(shape, field) ? shape[field] : undefined;
}

export type Opens =
  | { readonly ok: true; readonly as: "url" | "email" | "phone"; readonly address: string }
  | { readonly ok: true; readonly as: "file"; readonly file: FileValue }
  | { readonly ok: false; readonly says: string };

/** An address a record holds, where a link may go to it: http(s) naming nobody's password, `mailto:` or `tel:`. */
function webAddress(value: string): string | undefined {
  const held = linkAddress(value);
  if (held) return held;
  try {
    const { protocol, hostname, username, password, href } = new URL(value);
    return protocol === "http:" && hostname !== "" && username === "" && password === "" ? href : undefined;
  } catch {
    return undefined;
  }
}

/** The same sentence for a record that is none, one the viewer may not see and one the view was not handed: which of them it is, is not the view's to learn. */
export const NO_SUCH_RECORD = "This view was handed no such record.";

/** What a record's field opens, or why nothing: `record` undefined where the view was not handed it, or the viewer may not see it. */
export function opensWhat(schema: AnySchema, record: Readonly<Record<string, unknown>> | undefined, field: string, index = 0): Opens {
  if (!record) return { ok: false, says: NO_SUCH_RECORD };
  const as = opensAs(fieldOf(schema, String(record["kind"]), field));
  if (!as) return { ok: false, says: `A view opens a url, an email, a phone or a file a record holds, and “${field.slice(0, 60)}” is none.` };
  const nothing = { ok: false, says: `The record holds nothing in “${field}” to open.` } as const;
  if (as === "file") {
    const file = storedFilesOf(record[field])[index];
    return !file ? nothing : keptFile(file.href) ? { ok: true, as, file } : { ok: false, says: NOT_KEPT };
  }
  const value = record[field];
  if (typeof value !== "string" || value.trim() === "") return nothing;
  const address = as === "url" ? webAddress(value.trim()) : as === "phone" ? telHref(value) : /^[^\s@?&#%/:]+@[^\s@?&#%/:]+$/.test(value.trim()) ? `mailto:${value.trim()}` : undefined;
  return address ? { ok: true, as, address } : { ok: false, says: `What the record holds in “${field}” is no address this page opens.` };
}

/*
 * A FILE THE HOST KEEPS, and nothing else it serves: where an upload
 * (`/graview/files/…`, the dev door's `/__graview/files/…`) or the app's own
 * asset is, by its name alone. A record's file says any path of the host's,
 * and whoever may write the field wrote it.
 */
export const keptFile = (href: string): boolean => /^\/(?:graview\/(?:files|assets)|__graview\/files)\/[\w-][\w.-]*$/.test(href);
export const NOT_KEPT = "A view is handed only a file this app keeps, and the record's is an address of another kind.";

/** A manifest's `files`, read: whether one of them is this kind's field. */
export const readsFile = (files: readonly string[] | undefined, kind: string, field: string): boolean => (files ?? []).includes(`${kind}.${field}`);
