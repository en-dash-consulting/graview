import { canonicalize } from "../document/canonical.js";
import { FIELD_TYPES } from "../document/schema.js";
import { sha256Hex } from "../sha256.js";
import type { HostManifest } from "./types.js";

/*
 * A DECLARATION ITS HOST MARKED AS ITS OWN (Graview HQ feature:f-host-backed-kinds).
 *
 * No document can say it is one. The mark is a value made in code, by
 * `systemDeclaration`, and known by identity: a copy of it, a value with its
 * shape read from JSON, or one made by another copy of this module is not
 * one. It names the exact declarations it covers by their canonical hash, so
 * a change to one, by anybody, is no longer covered.
 *
 * An app compiled with a mark that covers its document is remembered here
 * too, by identity: a store, a handler and the hub are handed a `KindHost`
 * only for such an app. Small, and reached by the compile a page may fetch;
 * the rest of `@graview/core/host` is on no page.
 */

/** A host's mark on the declarations it keeps kinds for: what its manifest promises, and the hashes of the declarations it covers. */
export interface SystemDeclaration {
  readonly manifest: HostManifest;
  readonly hashes: readonly string[];
}

const MINTED = new WeakSet<object>();
const MARKED = new WeakSet<object>();

const HASH = /^[0-9a-f]{64}$/;
const TYPES = new Set<string>(FIELD_TYPES);

function frozen<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const key of Object.keys(value)) frozen((value as Record<string, unknown>)[key]);
    Object.freeze(value);
  }
  return value;
}

/** What is wrong with a manifest, in words; undefined when it is one. */
export function manifestProblem(manifest: unknown): string | undefined {
  const collections = (manifest as { collections?: unknown } | null)?.collections;
  if (collections === null || typeof collections !== "object" || Array.isArray(collections)) return "a manifest names its collections: { collections: { <name>: { fields, acts } } }";
  for (const [name, collection] of Object.entries(collections as Record<string, unknown>)) {
    const c = collection as { fields?: unknown; acts?: unknown; relations?: unknown } | null;
    if (c === null || typeof c !== "object") return `the collection "${name}" is not an object`;
    if (c.fields === null || typeof c.fields !== "object" || Array.isArray(c.fields)) return `the collection "${name}" names its fields by type`;
    for (const [field, type] of Object.entries(c.fields as Record<string, unknown>)) if (typeof type !== "string" || !TYPES.has(type)) return `the field "${field}" of "${name}" has no type a declaration knows`;
    if (!Array.isArray(c.acts) || c.acts.some((act) => typeof act !== "string")) return `the collection "${name}" lists its acts by name`;
    if (c.relations !== undefined && (c.relations === null || typeof c.relations !== "object" || Object.values(c.relations).some((to) => typeof to !== "string"))) return `the collection "${name}" names each relation's collection`;
  }
  return undefined;
}

/**
 * MARKS DECLARATIONS AS THE HOST'S OWN, in code: `compileDocument(raw, { system })`
 * then compiles one of them though it keeps kinds in the host. `hashes` are
 * `declarationHash` of each declaration the host ships. Hand it only for the
 * app it is for; a builder's app, a copy, a template or an import is never one.
 */
export function systemDeclaration(given: { readonly manifest: HostManifest; readonly hashes: readonly string[] }): SystemDeclaration {
  const problem = manifestProblem(given?.manifest);
  if (problem) throw new TypeError(`systemDeclaration: ${problem}`);
  if (!Array.isArray(given.hashes) || given.hashes.length === 0 || given.hashes.some((hash) => typeof hash !== "string" || !HASH.test(hash))) throw new TypeError("systemDeclaration: hashes are declarationHash() of each declaration it covers, one at least");
  const mark = frozen({ manifest: JSON.parse(JSON.stringify(given.manifest)) as HostManifest, hashes: [...given.hashes] });
  MINTED.add(mark);
  return mark;
}

/** Whether a value is a mark `systemDeclaration` made here: by identity, never by its shape. */
export function isSystemDeclaration(value: unknown): value is SystemDeclaration {
  return value !== null && typeof value === "object" && MINTED.has(value);
}

/** A declaration's hash, as a mark names it: its canonical JSON (keys sorted), as given, hashed. Text or a value. */
export function declarationHash(raw: unknown): string {
  return sha256Hex(canonicalize(typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw));
}

/** Remembers an app as compiled with its host's mark. The compile's alone. */
export function markCompiled(app: object): void {
  MARKED.add(app);
}

/** Whether an app was compiled here from a declaration its host marked as its own: only such an app is handed a `KindHost`. */
export function compiledAsItsHostsOwn(app: unknown): boolean {
  return app !== null && typeof app === "object" && MARKED.has(app);
}
