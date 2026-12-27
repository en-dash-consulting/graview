import { TYPE_TEXT } from "./text/typing-hook.js";
import { EDIT_MESSAGE, POST_MESSAGE, REMOVE_MESSAGE } from "./rooms/shape.js";

/*
 * THE NAMES A STORE OR A ROOM ANSWERS FOR ITSELF (Graview HQ
 * feature:f-refuse-shadowing-store-acts). Every store answers `keep-link`,
 * `vote-suggestion`, `propose-changes` and (with typing loaded) `type-text`, and the host's talk posts, edits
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

/*
 * The store's names said here, not imported: the modules that make those
 * acts carry their schemas, and an edit or a page that only asks whether a
 * name is taken should not (a test holds each equal to its act's).
 */
const KEEP_LINK = "keep-link";
const VOTE_SUGGESTION = "vote-suggestion";
const PROPOSE_CHANGES = "propose-changes";

/** The acts every store answers beside an app's own. */
export const STORE_ACTS: readonly string[] = [KEEP_LINK, VOTE_SUGGESTION, PROPOSE_CHANGES, TYPE_TEXT];

/** The plain-named acts a room's messages are posted, edited and removed with, which a host brings where it turns talk on. */
export const TALK_ACTS: readonly string[] = [POST_MESSAGE, EDIT_MESSAGE, REMOVE_MESSAGE];

const DOES: Readonly<Record<string, string>> = {
  [KEEP_LINK]: "keeps a link a person chose to keep",
  [VOTE_SUGGESTION]: "votes on a suggestion",
  [PROPOSE_CHANGES]: "proposes changes for review",
  [TYPE_TEXT]: "keeps what a person types into a field",
  [POST_MESSAGE]: "posts a message in the rooms a host brings",
  [EDIT_MESSAGE]: "edits a message in the rooms a host brings",
  [REMOVE_MESSAGE]: "removes a message in the rooms a host brings",
};

/** A name the act could take instead, said in the fix. */
const INSTEAD: Readonly<Record<string, string>> = {
  [KEEP_LINK]: "save-link",
  [VOTE_SUGGESTION]: "rate-suggestion",
  [PROPOSE_CHANGES]: "suggest-changes",
  [TYPE_TEXT]: "write-text",
  [POST_MESSAGE]: "send-message",
  [EDIT_MESSAGE]: "change-message",
  [REMOVE_MESSAGE]: "delete-message",
};

/**
 * Whether a host's talk could bring a room's acts to the app: not where it
 * declares rooms of its own (`room-act-taken` refuses those names there)
 * nor where it declares a `message` kind of its own, which talk never folds
 * over.
 */
export const talkMayCome = (declaresRooms: boolean, ownMessageKind: boolean): boolean => !declaresRooms && !ownMessageKind;

/** Whether an app's own act may not take this name: one of the store's acts, or one of talk's where talk may come. */
export const isStoreActName = (name: string, talk = true): boolean => STORE_ACTS.includes(name) || (talk && TALK_ACTS.includes(name));

/** What follows an act's name in the sentence it is refused or warned with: "the act \"keep-link\" is …". */
export const storeActTaken = (name: string): string => `the name the framework's own act ${DOES[name] ?? "answers for itself"} under; an act of the app's own by that name takes its place, and the framework's is never reached`;

/** The fix: another name for the act, with one to take. */
export const storeActRename = (name: string): string => `Give the act another name, like "${INSTEAD[name] ?? `${name}-own`}".`;
