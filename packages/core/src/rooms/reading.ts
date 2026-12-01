import type { guessIntent, touchesIn } from "./read-words.js";

/*
 * WHAT A MESSAGE IS AND WHAT IT NAMES, READ ONLY ONCE SOMEBODY SAYS ONE
 * (Graview HQ feature:f-talk-to-the-app). The guess at a message's intent
 * and the reader of its `@` mentions and links are fetched when a page
 * posts, edits or keeps a message (`readTalk`), never with the page: a page
 * that never says anything never loads them. Outside a page — a server, a
 * worker, a test — they are fetched as soon as this module is, so the acts
 * there read every message. The acts are synchronous, so they read what has
 * arrived (`talkReading`); a message said before it has is kept without an
 * intent, and what it touched is read when somebody asks (`touchpointsOf`).
 */

/** The two readers of a message, once fetched. */
export interface TalkReading {
  readonly guessIntent: typeof guessIntent;
  readonly touchesIn: typeof touchesIn;
}

let read: TalkReading | undefined;
let reading: Promise<TalkReading> | undefined;

/** The readers of a message, where they have arrived; undefined before, and asked for then, so the next message said is read. */
export function talkReading(): TalkReading | undefined {
  if (!read) void readTalk().catch(() => undefined);
  return read;
}

/**
 * FETCH THE READERS OF A MESSAGE, once: what a page awaits before it posts,
 * edits or keeps a message. A failed fetch is not kept, so the next asks
 * again. A literal specifier only: a worker refuses a computed one.
 */
export function readTalk(): Promise<TalkReading> {
  return (reading ??= import("./read-words.js").then(
    (words) => (read = { guessIntent: words.guessIntent, touchesIn: words.touchesIn }),
    (error: unknown) => {
      reading = undefined;
      throw error;
    },
  ));
}

// No page here: read every message from the start.
if (typeof (globalThis as { document?: unknown }).document === "undefined") void readTalk().catch(() => undefined);
