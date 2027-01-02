/*
 * THE PARTS A SEAT FETCHES WHEN IT FIRST NEEDS THEM, as a page and Node load
 * them. Reached as `#graview-tools/tool-parts`, from `./tools.ts` alone, so
 * a page's bundler keeps this module in its chunk. In workerd the package's
 * `imports` hands `./bundled-parts.ts` instead, which imports the same parts
 * up front: a Worker is one file, so a fetch there buys nothing, and esbuild
 * wraps every module a fetched one reaches in a lazy initializer whose bytes
 * the Worker carries all the same.
 *
 * Each `import()` has a literal specifier and nothing more: tools runs in
 * workerd, which refuses an `import()` whose specifier is computed at run
 * time.
 */

/** A part fetched once when first asked for, and asked for again on the next ask when it did not arrive (FR-139). */
const lazily =
  <T>(load: () => Promise<T>): (() => Promise<T>) => {
    let held: Promise<T> | undefined;
    return () =>
      (held ??= load().catch((error: unknown) => {
        held = undefined;
        throw error;
      }));
  };

/* The describer, fetched when a place is first asked about. */
export const describer = lazily((): Promise<typeof import("@graview/core/describe")> => import("@graview/core/describe"));

/*
 * THE WORDS BEFORE ANY ANSWER (FR-159): the words a broken rule's line is
 * said in, fetched before every call, not only a problems call. Once they
 * are here every judgment carries its line, and a rule that wrote no
 * sentence of its own says its values in its message — what a model, and a
 * connector's chat, reads; an act's `introduces` and `resolves` are judged
 * by the engine as it applies, so a seat's first act answered without values
 * when nothing had asked for the problems yet. Handed to the engine by name,
 * so a bundler that drops an import nothing names, or a judge set aside
 * since, cannot leave them out. A call answers without them when they did
 * not arrive, and the next asks again; once here, every call after waits on
 * nothing.
 */
export const judgingWithLines = async (): Promise<void> => {
  (await import("@graview/core/lines").catch(() => undefined))?.judgeWithLines();
};

/* The bounded reads (FR-167), fetched with the first read: a seat that is never asked carries none of them. */
export const reads = lazily((): Promise<typeof import("./reads.js")> => import("./reads.js"));

/* The drafting engine, fetched when a view is first asked for (draft_view, keep_lens): a seat that never asks carries none of it. */
export const drafter = lazily((): Promise<typeof import("../draft.js")> => import("../draft.js"));

/* One act on several records, fetched when a seat first does one. */
export const several = lazily((): Promise<typeof import("../several.js")> => import("../several.js"));

/* Notify me (Roadmap f-notify-subscriptions), fetched with a seat's first subscribe, unsubscribe or list. */
export const subscribing = lazily((): Promise<typeof import("./subscribe-run.js")> => import("./subscribe-run.js"));
