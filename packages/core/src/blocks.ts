/*
 * `@graview/core/blocks` — a view's blocks resolved against a record, and
 * the computed values they read.
 *
 * An entry of its own, not part of `@graview/core/document`: a hosted page
 * imports that barrel up front to compile its document, and a bundler
 * places a whole module in every chunk that can reach it — so a resolver
 * only the faces call, once they are fetched to draw, rode in what every
 * hosted page loads first. The views that draw blocks, the pages and an
 * agent's seat import it from here, and it loads when they do.
 */
export { blocksName, compileBlocks, fieldSpecsOf, isTallBlock, resolveBlocks, safeHref, sayNumber, whatBlocksSay } from "./document/blocks.js";
export type { BlockContext, BlocksSaid, ListGroupOf, MetaRun, ResolvedBlock, ResolvedList, SpecBlock } from "./document/blocks.js";
export { computedNames, computedValues, withComputed } from "./document/computed-values.js";
/** Whether a place's opening already said a group's count (`saysCount`), read from its resolved blocks (`openingSaid`). */
export { openingSaid, saysCount } from "./document/says-count.js";
// What a kind's computed values can read, through every kind they reach: which changes can move them (HQ feature:f-hq-feels-laggy).
export { computedReach, computedSays } from "./document/computed-values.js";
export type { ComputedReach } from "./document/computed-reach.js";
export { factNames, factValues } from "./document/fact-values.js";
export type { ComputedRecord, ComputedValues, PlainComputed } from "./document/computed-values.js";
export { blockContextFor, CARD_BUDGET, PAGE_BUDGET } from "./document/block-context.js";
// What a drawn record asks of its files (FR-162): here, not in the main entry a hosted page loads up front.
export { fileFieldsOf, fileWords, firstPicture, sizeWords, typeWords, videoClock } from "./schema/file-fields.js";
// One declared field in the document's words: `url`, `date`, `enum`, `image` (FR-162).
export { fieldSpecOf } from "./document/field-spec.js";
export type { BlockContextOptions, BlockSource } from "./document/block-context.js";
// Whether a home's own blocks already say the app's line, so the face and `describePlace` say it once (Roadmap f-better-bare-app-defaults).
export { homeSaysTheLine } from "./document/says-the-line.js";
