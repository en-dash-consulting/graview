import { KEEP_LINK } from "./mutations/keep-link.js";
import { PROPOSE_CHANGES } from "./mutations/propose-changes.js";
import { VOTE_SUGGESTION } from "./mutations/vote-suggestion.js";
import { EDIT_MESSAGE, POST_MESSAGE, REMOVE_MESSAGE } from "./rooms/shape.js";

/*
 * THE NAMES A STORE OR A ROOM ANSWERS FOR ITSELF (Graview HQ
 * feature:f-refuse-shadowing-store-acts). Every store answers `keep-link`,
 * `vote-suggestion` and `propose-changes`, and the host's talk posts, edits
 * and removes a message with `post-message`, `edit-message` and
 * `remove-message`. A store keeps an app's own act by one of those names
 * (`store.ts`), so the framework's is never reached: a link kept, a vote, a
 * proposal or a post runs the app's act instead, and nothing says so.
 *
 * So a new act by one of these names is refused (`store-act-taken`): by
 * `graview check` of an app written in code, by an edit that adds or
 * renames an act to one, and by the checked compile of a document that
 * gains one over the version it follows. A document that already holds one
 * still compiles and loads, warned, and a store opened over either keeps
 * the app's own act as it always did. An app that declares rooms is told
 * of the room's acts by `room-act-taken` instead.
 */

/** The acts every store answers beside an app's own. */
export const STORE_ACTS: readonly string[] = [KEEP_LINK, VOTE_SUGGESTION, PROPOSE_CHANGES];

/** The plain-named acts a room's messages are posted, edited and removed with, which a host brings where it turns talk on. */
export const TALK_ACTS: readonly string[] = [POST_MESSAGE, EDIT_MESSAGE, REMOVE_MESSAGE];

const DOES: Readonly<Record<string, string>> = {
  [KEEP_LINK]: "keeps a link a person chose to keep",
  [VOTE_SUGGESTION]: "votes on a suggestion",
  [PROPOSE_CHANGES]: "proposes changes for review",
  [POST_MESSAGE]: "posts a message in the rooms a host brings",
  [EDIT_MESSAGE]: "edits a message in the rooms a host brings",
  [REMOVE_MESSAGE]: "removes a message in the rooms a host brings",
};

/** A name the act could take instead, said in the fix. */
const INSTEAD: Readonly<Record<string, string>> = {
  [KEEP_LINK]: "save-link",
  [VOTE_SUGGESTION]: "rate-suggestion",
  [PROPOSE_CHANGES]: "suggest-changes",
  [POST_MESSAGE]: "send-message",
  [EDIT_MESSAGE]: "change-message",
  [REMOVE_MESSAGE]: "delete-message",
};

/**
 * Whether an app's own act may not take this name: one of the store's acts,
 * or one of talk's where the app declares no rooms of its own (an app that
 * does is refused those by `room-act-taken`).
 */
export const isStoreActName = (name: string, declaresRooms = false): boolean => STORE_ACTS.includes(name) || (!declaresRooms && TALK_ACTS.includes(name));

/** The sentence an app's act under one of these names is refused or warned with. */
export const storeActTaken = (name: string): string => `"${name}" is the name of the act the framework ${DOES[name] ?? "answers for itself"} with; an act of the app's own by that name takes its place, and the framework's is never reached`;

/** The fix: another name for the act, with one to take. */
export const storeActRename = (name: string): string => `Give the act another name, like "${INSTEAD[name] ?? `${name}-own`}".`;
