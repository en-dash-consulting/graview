import { canonicalize } from "./document/canonical.js";
import { respellDocument } from "./document/respell.js";
import { appFrom, asFormat2, type AppFromOptions, type CompiledDocument, type RefusedDocument } from "./document/compiled.js";

/*
 * `@graview/core/compiled` — the app a host compiled on its server, built
 * in the page (FR-123).
 *
 * An entry of its own, not part of `@graview/core/document`: a page that is
 * handed `serializeCompiled(compileDocument(doc))` as JSON needs only the
 * half of compiling that builds the app — the field schemas, the closures
 * that run acts and judge rules, the evaluator and the template renderer —
 * and none of the reader, the validator, the expression parser or the view
 * checker. Importing it from here keeps them out of the page's first chunk;
 * `appFromOrCompile` fetches the compiler only when it must compile after
 * all (no compiled app was handed, or one of another format). A page that
 * imports `@graview/core/document` up front for anything at all brings the
 * compiler back with it — a bundler places every module a chunk reaches in
 * that chunk — so what such a page says of a refusal, `sayFindings`, is
 * here too.
 */
export { appFrom, COMPILED_FORMAT, serializeCompiled } from "./document/compiled.js";
export type { ActPlan, AppFromOptions, ArgPlan, CompiledApp, CompiledDocument, EdgePlan, KindPlan, RefusedDocument, RulePlan } from "./document/compiled.js";
export { sayFindings } from "./document/findings.js";
export type { Finding } from "./document/findings.js";

/**
 * The app a host handed the page, or — when it handed none, one this build
 * cannot read, or one compiled from another document than the one handed
 * beside it — the document compiled here, as before. The compiler
 * is fetched only then, from a fixed path of the framework's own: a stale
 * compiled app cached from another build costs one more request, not a
 * broken page. `handed` is the host's answer, `{ document, compiled }` as
 * Graview Cloud's `/graview/document` serves it.
 */
export async function appFromOrCompile(handed: { readonly compiled?: unknown; readonly document: unknown }, options: AppFromOptions = {}): Promise<CompiledDocument | RefusedDocument> {
  const built = handed.compiled === undefined || !compiledFrom(handed.compiled, handed.document) ? undefined : appFrom(handed.compiled, options);
  if (built?.ok) return built;
  const { compileDocumentWithoutCheck } = await compiler();
  return compileDocumentWithoutCheck(handed.document, options);
}

/*
 * The compiler, asked for again on the next call when it did not arrive
 * (FR-139): a failed fetch is not kept. A literal specifier and nothing
 * more: this module runs in workerd too, which refuses an `import()` whose
 * specifier is computed at run time when it loads the script.
 */
let compiling: Promise<typeof import("./document/compile.js")> | undefined;
const compiler = () =>
  (compiling ??= import("./document/compile.js").catch((error: unknown) => {
    compiling = undefined;
    throw error;
  }));

/*
 * A COMPILED APP IS BUILT ONLY FOR THE DOCUMENT HANDED BESIDE IT. One kept
 * in a cache from an earlier version of the document carries that version,
 * whole and well formed, and building it would run yesterday's acts against
 * the host's today. Two that mean the same are the same canonical text, so
 * the check costs a walk of the document and none of the compiler. A
 * document in format 1 — every app its host has not moved — is read in
 * format 2 first, as the compile that made the app read it (0.3.0): told
 * apart from the upgraded document the compiled app holds, every unmoved
 * app fetched the compiler and compiled itself in the page. A key renamed within
 * the format is not a different document (FR-134): both are read in this
 * build's spelling, so a document stored as an older build wrote it is
 * built from the app this build compiled of it.
 */
function compiledFrom(compiled: unknown, document: unknown): boolean {
  const said = typeof compiled === "object" && compiled !== null ? (compiled as { readonly document?: unknown }).document : undefined;
  let handed = document;
  if (typeof handed === "string") {
    try {
      handed = JSON.parse(handed);
    } catch {
      return false;
    }
  }
  return said !== undefined && canonicalize(asFormat2(respellDocument(said).document)) === canonicalize(asFormat2(respellDocument(handed).document));
}
