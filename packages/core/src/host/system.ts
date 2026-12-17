import { canonicalize } from "../document/canonical.js";
import { error } from "../document/findings.js";
import { FIELD_TYPES } from "../document/schema.js";
import { sha256Hex } from "../sha256.js";
import { hostManifestFindings, hostShapeFindings } from "./declared.js";
import { keepMark, type SystemDeclaration } from "./mark.js";
import type { HostManifest } from "./types.js";

/*
 * THE HOST'S MARK, MADE (Graview HQ feature:f-host-backed-kinds): in the
 * host's own code, for the declarations it ships. On no page.
 */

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

/** A declaration's hash, as a mark names it: its canonical JSON (keys sorted), as given, hashed. Text or a value. */
export function declarationHash(raw: unknown): string {
  return sha256Hex(canonicalize(typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw));
}

/**
 * MARKS DECLARATIONS AS THE HOST'S OWN, in code: `compileDocument(raw, { system, app })`
 * then compiles one of them though it keeps kinds in the host. `hashes` are
 * `declarationHash` of each declaration the host ships, and `app` the host's
 * own id for the one app it marks: the same text compiled for any other app
 * (a copy, a remix, another account's) is refused as
 * `system-declaration-for-another-app`. Make one for each app it is for,
 * never for a builder's app, a template or an import.
 */
export function systemDeclaration(given: { readonly manifest: HostManifest; readonly hashes: readonly string[]; readonly app: string }): SystemDeclaration {
  const problem = manifestProblem(given?.manifest);
  if (problem) throw new TypeError(`systemDeclaration: ${problem}`);
  if (!Array.isArray(given.hashes) || given.hashes.length === 0 || given.hashes.some((hash) => typeof hash !== "string" || !HASH.test(hash))) throw new TypeError("systemDeclaration: hashes are declarationHash() of each declaration it covers, one at least");
  if (typeof given.app !== "string" || given.app.length === 0 || given.app.length > 300) throw new TypeError("systemDeclaration: app is the host's own id for the one app it marks");
  const mark: SystemDeclaration = frozen({ manifest: JSON.parse(JSON.stringify(given.manifest)) as HostManifest, hashes: [...given.hashes], app: given.app });
  const covered = new Set(mark.hashes);
  keepMark(mark, (raw, document, app) =>
    // Made for one app: the same text compiled for any other — a copy, a remix, another account's — is not covered.
    app !== mark.app
      ? { refused: [error("system-declaration-for-another-app", "", "this declaration keeps records in the host, and its host marked it for another app than the one it is compiled for", "compile it with the mark made for this app, or keep these records in the app")] }
      : covered.has(declarationHash(raw))
      ? { findings: [...hostShapeFindings(document), ...hostManifestFindings(document, mark.manifest)] }
      : { refused: [error("system-declaration-changed", "", "this declaration keeps records in the host, and it is not one its host marked as its own: it was changed, or it is another", "its host's own release changes it, never an edit")] },
  );
  return mark;
}
