/*
 * THE SAME PART AS `./fetched-model-parts.ts`, IMPORTED UP FRONT: what
 * `#graview-tools/model-parts` resolves to under the `workerd` condition. A
 * page and Node never take it.
 */
import * as go from "./go.js";
import type * as fetched from "./fetched-model-parts.js";

export const going: typeof fetched.going = () => Promise.resolve(go);
