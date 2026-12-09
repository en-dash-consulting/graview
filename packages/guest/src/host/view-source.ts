/*
 * A VIEW WITH NO BUILD (FR-96).
 *
 * A chat writes a worker view as one plain script against the `graview`
 * global — no imports, no bundler, no copy of the protocol — and the host
 * makes it a worker: the runtime first (view-runtime.generated.ts: Remote
 * DOM's polyfill, the hardening, the channel, the global), then the view,
 * one strict classic script. A module worker is not an option: Chromium
 * refuses one from a `blob:` URL in an opaque origin, which is where a
 * chat's widget runs (FR-71).
 *
 * The hardened worker has no `eval`, no function constructor and no
 * `importScripts`; the one way left to load code is `import()`, which is
 * syntax, so a view whose text says `import` anywhere — in code, a string or
 * a comment — is refused before it runs. A keyword cannot be spelled with
 * an escape, so the text is the whole truth. `export` makes a classic script
 * a syntax error, and is refused with a sentence rather than a failed start.
 */

/** What in a view's source keeps the host from running it, in sentences. Empty when it may run. */
export function checkViewSource(source: string): readonly string[] {
  const findings: string[] = [];
  if (typeof source !== "string") return ["A view's source is text."];
  if (/\bimport\b/.test(source)) findings.push("It says import: a view loads nothing, so the word may not appear in it at all, even in a string or a comment.");
  if (/\bimportScripts\b/.test(source)) findings.push("It names importScripts: a view loads nothing.");
  if (/^\s*export\b/m.test(source)) findings.push("It exports something: a view is a plain script that draws through the graview global, not a module.");
  if (/\brequire\s*\(/.test(source)) findings.push("It calls require(): a view has no modules to require.");
  return findings;
}

/*
 * AN APP'S SHARED VIEW SCRIPT (HQ feature:f-views-share-derived-logic).
 *
 * What several of an app's views work out alike — who has a kid on a day, a
 * caregiver's hours, which covers and skips stand — is written once, as one
 * more plain script, and every worker view of the app runs it first: in the
 * same worker, against the same `graview` global, held to the same words a
 * view is. Nothing is loaded: the host joins the two texts before the worker
 * is made, so the shared script gets exactly what a view gets, and no more.
 */

/** Where an app keeps its shared view script beside its views: `views/_shared.js`. A view's name never starts with `_`, so no view can be called it. */
export const SHARED_VIEW_SCRIPT = "_shared";

/** The shared script, said to a person: what a problem names. */
export const SHARED_SCRIPT_SAID = "The app's shared view script";

/** What in an app's shared view script keeps the host from running it, in sentences that name it. Empty when it may run. */
export function checkSharedViewSource(source: string): readonly string[] {
  if (typeof source !== "string") return [`${SHARED_SCRIPT_SAID} is text.`];
  return checkViewSource(source).map((finding) => finding.replace(/^It /, `${SHARED_SCRIPT_SAID} `));
}

/*
 * THE TWO, JOINED. The view runs inside the shared script's own function, so
 * it sees every name the shared script declares, and may declare one of the
 * same name for itself without a clash: its own function shadows it. What
 * the shared script throws as it first runs is said as the shared script's;
 * what the view throws stays the view's. Neither is wrapped in a block, so a
 * function the shared script declares is the script's, as written.
 */
const BEGUN = "__graviewViewBegun__";

/** The body a view runs as, after the app's shared script when there is one: `source` itself when there is none. */
export function withSharedScript(source: string, shared: string | undefined): string {
  if (shared === undefined || shared === "") return source;
  return [
    `var ${BEGUN} = false;`,
    "try {",
    "(function () {",
    '"use strict";',
    shared,
    `;${BEGUN} = true;`,
    "(function () {",
    '"use strict";',
    source,
    "})();",
    "})();",
    /* A shared script that returned before the view began leaves the view never run: said, not drawn as nothing. */
    `if (!${BEGUN}) throw new Error("returned before the view began");`,
    "} catch (error) {",
    `if (${BEGUN}) throw error;`,
    `throw new Error(${JSON.stringify(`${SHARED_SCRIPT_SAID} failed: `)} + (error && error.message ? error.message : String(error)));`,
    "}",
  ].join("\n");
}
