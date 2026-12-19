/*
 * `@graview/core/check` — the checker, and the app read out in words: what
 * `graview check`, `graview describe` and `graview docs` say of a
 * declaration, and a document or a template compiled WITH the checker.
 *
 * An entry of its own, not part of `@graview/core` or
 * `@graview/core/document`: a hosted page imports both barrels up front, and
 * a bundler places a whole module in every chunk that can reach it — so the
 * checker's reach (the city, the figures, the order things are made in)
 * rode in what every hosted page loads first, though the page compiles with
 * `compileDocumentWithoutCheck` and never asks for a verdict. A host, the
 * command line and a test import the checker from here.
 */
export { checkApp, formatFindings } from "./cli/check.js";
// What a frame view is not lent, said (HQ f-view-served-font-weights-and-frames): `graview view check` says it of a frame view's page.
export { actsFromFrame } from "./permissions/acts-from-frame.js";
export { facesNotLentToFrames, frameFaceFix, frameFaceNotLentSentence } from "./css/frame-faces.js";
// The names every record keeps of its own, and the code a kind declaring one is refused with (Graview HQ feature:f-record-last-touched), for a host's release gate.
export { CREATED_AT, CREATED_BY, TOUCHED_FIELD_TAKEN, TOUCHED_FIELDS, UPDATED_AT, UPDATED_BY } from "./graph/touched.js";
export { arrangementFindings, placeRolesFindings } from "./app-places.js";
export type { CheckOptions, CheckResult, Finding, Severity } from "./cli/check.js";
// A shared app cannot point at a personal one (Graview HQ feature:f-any-record-reference): judged where a host says where apps live.
export { personalLinkRefusal, personalLinks, personalLinkSentence } from "./personal-links.js";
export type { AppPlace, AppPlaces, PersonalLink } from "./personal-links.js";
export { compileDocument } from "./document/compile-checked.js";
// The look judged alone (Roadmap f-design-critic): what `graview check` says of clutter, focus and repetition, with the edits.
export { designFindings } from "./document/design-findings.js";
export type { DesignJob, DesignOptions } from "./document/design-findings.js";
export { instantiateTemplate, templateFindings } from "./document/instantiate-template.js";
export { describeApp } from "./cli/describe.js";
export type { DescribeOptions } from "./cli/describe.js";
export { generateAgentsMd, generateLlmsTxt } from "./cli/docs.js";
// What reads the clock (FR-176): the rules and computed fields a host's tick judges again when the day turns.
export { clockReaders } from "./clock-readers.js";
export type { ClockReaders } from "./clock-readers.js";
// Which records hold a value in a cited field with nothing cited (Roadmap f-field-cites-marker), as `graview check --seed` says them.
export { seedLinks, uncitedIn, uncitedValues } from "./cited.js";
export { citesOf } from "./schema/cites.js";
export type { UncitedValue } from "./cited.js";
