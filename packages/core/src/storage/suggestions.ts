/**
 * `@graview/core/storage/suggestions`: A SUGGESTION VOTED ON, ACCEPTED,
 * DECLINED OR WITHDRAWN, AND CHANGES PROPOSED, THROUGH A PORT STORE, each
 * judged as the memory store judges it. Apart from `@graview/core/storage`;
 * an act that votes, applied as any act, is answered there.
 */
export { acceptSuggestion, declineSuggestion, propose, voteSuggestion, withdrawSuggestion } from "./port-suggestions.js";
export type { PortAnswerOptions } from "./port-store.js";
