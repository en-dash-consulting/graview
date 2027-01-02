/*
 * THE SAME PARTS AS `./fetched-conversation-parts.ts`, IMPORTED UP FRONT:
 * what `#graview-tools/conversation-parts` resolves to under the `workerd`
 * condition. A page and Node never take it.
 */
import * as go from "./go.js";
import * as seatModel from "./seat-model.js";
import type * as fetched from "./fetched-conversation-parts.js";

export const going: typeof fetched.going = () => Promise.resolve(go);
export const withModel: typeof fetched.withModel = () => Promise.resolve(seatModel);
