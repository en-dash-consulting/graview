/*
 * THE COMPILER, FETCHED WHEN A PAGE MUST COMPILE AFTER ALL (`./compiled.ts`),
 * as a page and Node load it, and asked for again on the next call when it
 * did not arrive (FR-139): a failed fetch is not kept. A literal specifier
 * and nothing more: this runs in workerd too, which refuses an `import()`
 * whose specifier is computed at run time when it loads the script.
 *
 * Reached as `#graview-core/compiler`, from `./compiled.ts` alone. In
 * workerd the package's `imports` hands `./bundled-compiler.ts` instead,
 * which imports it up front: a Worker is one file, so a fetch there buys
 * nothing, and esbuild wraps every module a fetched one reaches in a lazy
 * initializer whose bytes the Worker carries all the same.
 */
let compiling: Promise<typeof import("./document/compile.js")> | undefined;
export const compiler = (): Promise<typeof import("./document/compile.js")> =>
  (compiling ??= import("./document/compile.js").catch((error: unknown) => {
    compiling = undefined;
    throw error;
  }));
