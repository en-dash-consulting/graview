import type { AppRooms } from "./shape.js";

/**
 * TALK, AS ITS HOST SUPPLIES IT (Graview HQ feature:f-talk-to-the-app): one
 * switch a host passes where it opens the store (`StoreOptions.talk`,
 * `openStore`'s and `openRemote`'s `storeOptions`, `createStoreHandler`'s
 * `talk`, `talk` on `mount` and `<Embed>`), so no app declares rooms by
 * hand. `true` is the standard set (`STANDARD_ROOMS`): a room for everybody,
 * a thread on any record, and a room to the owners for requests and
 * reports. An app's own rooms stand beside them; `chat: false` still turns
 * every room off.
 */
export interface TalkOptions {
  /** The rooms the host brings: `"standard"` (unsaid) or rooms of its own, merged with the app's (the app's win a word they share). */
  readonly rooms?: "standard" | AppRooms;
  /**
   * WHAT VISITORS MAY SAY — people on a link who never joined the app.
   * `false` (unsaid): nothing, in any room. `"limited"`: a request or a
   * report to the owners, never a message in a room. How often, and who
   * moderates, is the host's.
   */
  readonly visitors?: false | "limited";
  /**
   * WHETHER A VISITOR'S MESSAGE MAY CARRY PICTURES (Graview HQ
   * feature:f-chat-pictures), where the owner allowed it. `false` (unsaid):
   * a visitor says it in words, and a picture they add is refused. Members
   * attach pictures wherever they may post.
   */
  readonly visitorPictures?: boolean;
}

/** The switch as a host passes it: on (`true`, the standard set), off (`false`, unsaid), or said in full. */
export type TalkSwitch = boolean | TalkOptions;

/** What a store keeps of the switch once it is on: its visitors' say. */
export interface TalkSettings {
  readonly visitors: false | "limited";
  /** Set only where the owner let visitors attach pictures (`TalkOptions.visitorPictures`). */
  readonly visitorPictures?: true;
}
