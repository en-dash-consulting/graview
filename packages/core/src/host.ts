/**
 * `@graview/core/host` — KINDS THE HOST KEEPS (Graview HQ feature:f-host-backed-kinds).
 *
 * A declaration may say that a kind's records are kept by its host — a
 * service's own tables, a payments account, a code host — and read from it
 * as the seat asking: `"host": "<collection>"` on the kind, and on each act
 * that changes one, `"host": "<act>"` with `"by"`. The store keeps none of
 * those records, and derives no edit, create or remove for them.
 *
 * Only a declaration its host marked as its own may say so. The mark is a
 * value made in code (`systemDeclaration`), naming the exact declarations it
 * covers by hash (`declarationHash`); a document cannot carry it, and
 * `compileDocument(raw, { system })` refuses `host` without it. A host
 * hands its `KindHost` only to an app compiled under the mark
 * (`compiledAsItsHostsOwn`). A host's, on no page; no `node:` builtin.
 */
export type { HostActBy, HostActed, HostCollection, HostFound, HostManifest, HostQuery, HostRecord, HostRefused, HostWhere, KindHost } from "./host/types.js";
export { compiledAsItsHostsOwn, hostKeysOf, isSystemDeclaration, type SystemDeclaration } from "./host/mark.js";
export { declarationHash, manifestProblem, systemDeclaration } from "./host/system.js";
export { hostKindsOf } from "./host/declared.js";
export { hostKindFindings, type HostKindCheck } from "./host/findings.js";
