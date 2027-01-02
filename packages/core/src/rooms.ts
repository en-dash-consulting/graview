/*
 * `@graview/core/rooms` — WHERE THE PEOPLE IN AN APP TALK TO EACH OTHER
 * (Graview HQ feature:f-chat-rooms).
 *
 * The declaration's `rooms`, read: each resolved with its defaults
 * (`roomsOf`), the thread a record has (`threadOf`), what was said in a
 * room or thread as a seat is served it (`messagesIn`), what a person has
 * not read (`unreadFor`) and whom a message mentions (`mentionsIn`); the
 * replies filed under the message they answer (`threadsIn`), every
 * conversation a seat may read (`conversationsOf`) and how much is said
 * about each record (`talkAbout`); who may
 * read, post, edit and remove; and what the checker says of them
 * (`roomFindings`). What `defineApp` and a compiled document fold in — the
 * message kind and its three acts — is `withRooms`. An entry of its own,
 * fetched by a page that draws a room, a thread or an unread count. The
 * shapes (`AppRooms`, `RoomDeclaration`, `MessageRecord`) are on
 * `@graview/core`.
 *
 * TALK TO THE APP (Graview HQ feature:f-talk-to-the-app): the rooms a host
 * supplies with one switch (`talk`, `STANDARD_ROOMS`, `talkRooms`; `withTalk` is on `@graview/core`), what each
 * message is (`INTENTS`, `INTENT_LABELS`, `guessIntent`, `intentFor`) and
 * what a message or a thread touched (`touchpointsOf`, `threadTouchpoints`,
 * `threadsTouching`); where a request to the owners stands and what its host
 * held back there (`SET_REQUEST_STATUS`, `REQUEST_STATUSES`, `HIDE_MESSAGE`,
 * named in the framework's own form, `FRAMEWORK_ACT_PREFIX`), and who its
 * owners are (`ownerRolesOf`, `OWNER_ROLE`).
 *
 * MORE THAN PEOPLE (Graview HQ feature:f-mention-any-marked-kind-and-act-as):
 * what `@` may name, badged and grouped (`mentionablesOf`), whom naming a
 * record reaches (`whomMentionReaches`, `reachedBy`, `reaches`) by the
 * resolvers a developer or a host registers (`registerMentionResolver`)
 * and the framework's own (`DEFAULT_MENTION_RESOLVERS`); an agent's persona
 * and who acts as it (`holderOf`, `ACT_AS`, `STOP_ACTING_AS`), and what the
 * checker says of them (`mentionFindings`); and where no kind is the
 * people (`declaresPeople`), the members the host names.
 */
export { ANY_RECORD, FRAMEWORK_ACT_PREFIX, HIDE_MESSAGE, INTENT_LABELS, INTENTS, isFrameworkActName, isIntent, REQUEST_STATUS_LABELS, REQUEST_STATUSES, SET_MESSAGE_INTENT, SET_REQUEST_STATUS, type RequestAction, type RequestActionResult, type RequestAsked, type RequestStatus } from "./rooms/shape.js";
export type { Intent } from "./rooms/shape.js";
export { guessIntent, intentFor } from "./rooms/intent.js";
export type { IntentContext, IntentGuesser } from "./rooms/intent.js";
export { touchesIn } from "./rooms/touches.js";
export { threadTouchpoints, threadsTouching, touchpointsOf } from "./rooms/touchpoints.js";
export type { TalkStore, ThreadTouch, Touchpoints, TouchKind } from "./rooms/touchpoints.js";
export { COMMENTS_ROOM, EVERYONE_ROOM, OWNERS_ROOM, STANDARD_ROOMS, talkOptionsOf, talkRooms } from "./rooms/talk.js";
export type { TalkOptions, TalkSettings, TalkSwitch } from "./rooms/talk-shape.js";
export { AI_ROOM_ACTS, ASKS_ROOM, DESIGN_ROOM, FRAMEWORK_ROOMS, frameworkRoomTitle, isFrameworkRoom, KEEP_AI_TURN, SETTLE_AI_TURN, SHARE_CONVERSATION } from "./rooms/shape.js";
export type { AiDoor, ConversationShare, FrameworkRoom } from "./rooms/shape.js";
export { EDIT_MESSAGE, LONGEST_MESSAGE, LONGEST_ROOM_TITLE, MESSAGE_KIND, MOST_PICTURES, MOST_ROOMS, POST_MESSAGE, REMOVE_MESSAGE, REOPEN_THREAD, RESOLVE_THREAD, ARCHIVE_THREAD, UNARCHIVE_THREAD, ROOM_ACTS, ROOMS_READ_STATE, roomKey, THREAD_ACTS } from "./rooms/shape.js";
export type { AppRooms, MessageRecord, RoomDeclaration } from "./rooms/shape.js";
export { isKeptTalk, keptTalkIn, KEPT_TALK_TAKEN } from "./rooms/held.js";
export { linkSeatsOf, READ_BY_LINK, readByLink } from "./rooms/link-readers.js";
export type { LinkSeat } from "./rooms/link-readers.js";
export { aiRoomActs, foldedAppOfSchema, foldRooms, editorRolesOf, frameworkRoomSights, OWNER_ROLE, ownerRolesOf, isPlaceless, messageKind, roomActs, roomSights, isRoomsOwn, roomsFolded, roomsPolicy, ROOMS_GRANT, SIGN_IN_TO_ASK, unfoldedApp, withoutTalk, withRooms, mentionsOnIn } from "./rooms/kind.js";
export { allMessages, answersRequests, appRooms, askerSeenAs, conversationsOf, hasRooms, isThreadArchived, isResolved, isSetAside, isVisitorPrincipal, mayAttachPictures, mayEdit, messageGist, mayPostIn, mayReadToOwners, mayReadShared, talkSeenBy, talksAsVisitor, mayReadAiTurn, mayReadRoom, mayRemove, mayResolve, mentionsIn, messagesIn, readUpToOf, roomsOf, roomWords, speakerOf, talkAbout, threadKey, threadOf, threadRootOf, talkSeatOf, threadsIn, threadsOf, unreadFor } from "./rooms/read.js";
export type { Conversation, ConversationsOptions, MessageThread, ReadUpTo, ResolvedRoom, TalkSeat, Unread } from "./rooms/read.js";
export { appRoomFindings, documentRoomFindings, roomFindings, roomWorldOfApp } from "./rooms/findings.js";
export type { RoomActsOptions } from "./rooms/kind.js";
export type { RoomFinding, RoomFindingCode, RoomWorld } from "./rooms/findings.js";
export { supportContextOf, memorySupport, SUPPORT_CONTEXT_FRICTION } from "./rooms/support.js";
export type { MemorySupport, SupportContext, SupportDraft, SupportMessage, SupportReply, SupportTransport, SupportDeclaration } from "./rooms/support.js";
export { declaresPeople, DEFAULT_MENTION_RESOLVERS, LINKED_PEOPLE_RESOLVER, mentionablesOf, mentionResolversOf, PEOPLE_RESOLVER, PERSONA_RESOLVER, reachedBy, reaches, registerMentionResolver, whomMentionReaches } from "./rooms/mentions.js";
export type { MentionContext, MentionedRecord, MentionGraph, Mentionable, MentionablesOptions, MentionReach, MentionResolver, ReachOptions } from "./rooms/mentions.js";
export { ACT_AS, CLAIM_MINUTES, holderOf, isPersonaKind, LONGEST_CLAIM_MINUTES, ownersOf, PERSONA_ACTS, PERSONA_HELD_FIELDS, PERSONA_OWNER, PERSONA_RULES, loadPersonas, personaActsOf as personaActs, personaKindsOf, STOP_ACTING_AS } from "./rooms/persona.js";
export type { PersonaHolder, PersonaRecord } from "./rooms/persona.js";
export { appMentionFindings, documentMentionFindings, mentionFindings } from "./rooms/mention-findings.js";
export type { MentionFinding, MentionFindingCode, MentionKind } from "./rooms/mention-findings.js";
