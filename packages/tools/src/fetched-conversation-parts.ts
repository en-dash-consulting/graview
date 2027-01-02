/*
 * WHAT THE SEAT'S RESPONDERS FETCH WITH THE FIRST ASK, as a page and Node
 * load them. Reached as `#graview-tools/conversation-parts`, from
 * `./conversation.ts` alone, so a page's bundler keeps this module in its
 * chunk. In workerd the package's `imports` hands
 * `./bundled-conversation-parts.ts` instead, which imports them up front
 * (`./agent/fetched-parts.ts` says why). Literal specifiers, as workerd asks.
 */

/* Where the words ask to go (`resolveAsk`), read first and without a model. */
export const going = (): Promise<typeof import("./go.js")> => import("./go.js");

/* The framing, the turn and the reading, fetched with the first ask a model answers. */
export const withModel = (): Promise<typeof import("./seat-model.js")> => import("./seat-model.js");
