/*
 * THE COMPILER IMPORTED UP FRONT: what `#graview-core/compiler` resolves to
 * under the `workerd` condition, the one a Worker's bundler (wrangler)
 * resolves with. A page and Node never take it, so a hosted page still
 * fetches the compiler only when it must compile (`./fetched-compiler.ts`).
 */
import * as compile from "./document/compile.js";
import type * as fetched from "./fetched-compiler.js";

export const compiler: typeof fetched.compiler = () => Promise.resolve(compile);
