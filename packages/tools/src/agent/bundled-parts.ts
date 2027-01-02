/*
 * THE SAME PARTS AS `./fetched-parts.ts`, IMPORTED UP FRONT: what
 * `#graview-tools/tool-parts` resolves to under the `workerd` condition, the
 * one a Worker's bundler (wrangler) resolves with. A Worker ships as one
 * file, so every part is in it either way; imported, none of them wraps what
 * it reaches in a lazy initializer. A page and Node never take this
 * condition, so they still fetch each part when it is first asked for.
 */
import * as describe from "@graview/core/describe";
import * as lineWords from "@graview/core/lines";
import * as readParts from "./reads.js";
import * as draft from "../draft.js";
import * as onSeveral from "../several.js";
import * as subscribeRun from "./subscribe-run.js";
import type * as fetched from "./fetched-parts.js";

export const describer: typeof fetched.describer = () => Promise.resolve(describe);
export const judgingWithLines: typeof fetched.judgingWithLines = async () => {
  lineWords.judgeWithLines();
};
export const reads: typeof fetched.reads = () => Promise.resolve(readParts);
export const drafter: typeof fetched.drafter = () => Promise.resolve(draft);
export const several: typeof fetched.several = () => Promise.resolve(onSeveral);
export const subscribing: typeof fetched.subscribing = () => Promise.resolve(subscribeRun);
