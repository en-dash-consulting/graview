import { MOST_WALKED, type LinkedRead, type LinkedReader, type LinkedRecord, type LinkedRecordAnswer, type LinkedRecordRef, type LinkedRecords, type LinkedViewer, type LinkedWalk, type LinkedWalkAnswer, type LinkedWalked } from "./linked.js";

/*
 * WHAT A PAGE READS ANOTHER APP'S RECORDS THROUGH (FR-171), on the main
 * entry because the provider builds one wherever a host hands it
 * `linkedRecords`: small, and nothing of zod or of the record's words.
 */

/** The most seats a bounded seat is judged as (`MOST_BOUNDS`, `permissions/policy.ts`), said here: this module carries nothing of the policy's. */
const MOST_BOUNDS = 8;
/** The most viewers one key says, every seat each is bounded by and acts for together: past them, the key says no seat it could be read as. */
const MOST_KEYED = 64;
/** One viewer, keyed whole. */
const oneKey = (viewer: LinkedViewer, left: { n: number }): string =>
  JSON.stringify([
    viewer.kind,
    viewer.id ?? null,
    Array.isArray(viewer.roles) ? [...viewer.roles].map(String).sort() : null,
    viewer.credential ?? null,
    viewer.shared === true,
    viewer.linkVisitor === true,
    viewer.visitorKey ?? null,
    viewer.seesPast ?? null,
    viewer.onBehalfOf === undefined || viewer.onBehalfOf === null || typeof viewer.onBehalfOf !== "object" ? null : viewerKey(viewer.onBehalfOf, left),
  ]);
/** A viewer and the seats it is bounded by, `MOST_BOUNDS` of them at most: one bounded deeper, or keyed past `MOST_KEYED` viewers, is keyed as no seat it could be read as. */
function viewerKey(viewer: LinkedViewer, left: { n: number } = { n: MOST_KEYED }): string {
  const keys: string[] = [];
  for (let at: LinkedViewer | undefined = viewer; at !== undefined && at !== null && typeof at === "object"; at = at.boundBy) {
    if (keys.length > MOST_BOUNDS || --left.n < 0) return `${keys.join("\u0000within\u0000")}\u0000within\u0000past`;
    keys.push(oneKey(at, left));
  }
  return keys.join("\u0000within\u0000");
}
/** Each viewer's key, said once: a reader keys every read by it. */
const KEYS = new WeakMap<object, string>();
const keyed = (viewer: LinkedViewer): string => {
  let key = KEYS.get(viewer);
  if (key === undefined) KEYS.set(viewer, (key = viewerKey(viewer)));
  return key;
};
const keyOf = (ref: LinkedRecordRef, viewer: LinkedViewer) => `${keyed(viewer)}\u0000${ref.address}\u0000${ref.kind}\u0000${ref.id}`;
const walkKeyOf = (walk: LinkedWalk, viewer: LinkedViewer) => `${keyOf(walk.from, viewer)}\u0000${walk.direction}\u0000${walk.relation}`;

/** A page's reading of far records, as one viewer: at once, from the answers in. */
export interface LinkedReads {
  /** Who it reads as: every answer it holds is this viewer's, and only theirs. */
  readonly viewer: LinkedViewer;
  /** What the rule language reads through: an answer in, or unread — and asked for, once. */
  readonly read: LinkedReader;
  /** The host's answer for one record, asked once; a throw is null. */
  ask(ref: LinkedRecordRef): Promise<LinkedRecordAnswer>;
  /** The answer in for one record, if any: undefined while it is asked. */
  answered(ref: LinkedRecordRef): LinkedRecordAnswer | undefined;
  /** The host's answer for one walk on from a far record, asked once; a throw, or a host that cannot walk, is null. */
  askWalk(walk: LinkedWalk): Promise<LinkedWalkAnswer>;
  /** Asked afresh: every answer forgotten, so the next read asks again (a far value changed). Forgetting one record forgets every walk that passed through it too: from it, or reaching it. */
  forget(ref?: LinkedRecordRef): void;
}

/**
 * WHAT A PAGE READS FAR RECORDS THROUGH, AS ONE VIEWER (FR-171): each record
 * asked of the host once, its answer kept, and `answered` told — so the page
 * reads again, and a computed value that read "not read yet" reads the far
 * value. An expression never waits: until the answer is in, it reads unread.
 */
export function linkedReads(host: LinkedRecords, viewer: LinkedViewer, answered: (ref: LinkedRecordRef) => void = () => {}): LinkedReads {
  const asked = new Map<string, Promise<LinkedRecordAnswer>>();
  const answers = new Map<string, LinkedRecordAnswer>();
  const ask = (ref: LinkedRecordRef): Promise<LinkedRecordAnswer> => {
    const key = keyOf(ref, viewer);
    let answer = asked.get(key);
    if (!answer) {
      answer = Promise.resolve()
        .then(() => host.resolve(ref, viewer))
        .then(
          (found) => (isAnswer(found) ? found : null),
          () => null,
        )
        .then((found) => {
          if (asked.get(key) === answer) {
            answers.set(key, found);
            answered(ref);
          }
          return found;
        });
      asked.set(key, answer);
    }
    return answer;
  };
  const walksAsked = new Map<string, Promise<LinkedWalkAnswer>>();
  const walked = new Map<string, LinkedWalkAnswer>();
  /* The far records each walk answered passed through: the one it started at, and every one it reached. */
  const through = new Map<string, ReadonlySet<string>>();
  const askWalk = (walk: LinkedWalk): Promise<LinkedWalkAnswer> => {
    const key = walkKeyOf(walk, viewer);
    let answer = walksAsked.get(key);
    if (!answer) {
      answer = Promise.resolve()
        .then(() => (host.walk ? host.walk(walk, viewer) : null))
        .then(
          (found) => walkAnswerOf(found, walk.from.address),
          () => null,
        )
        .then((found) => {
          if (walksAsked.get(key) === answer) {
            walked.set(key, found);
            through.set(key, new Set([keyOf(walk.from, viewer), ...(Array.isArray(found) ? (found as readonly LinkedRecord[]).map((one) => keyOf(one, viewer)) : [])]));
            answered(walk.from);
          }
          return found;
        });
      walksAsked.set(key, answer);
    }
    return answer;
  };
  const read = ((ref: LinkedRecordRef): LinkedRead => {
    const key = keyOf(ref, viewer);
    if (answers.has(key)) {
      const found = answers.get(key)!;
      return found === null ? { unread: true } : "denied" in found ? { denied: true } : { record: found };
    }
    void ask(ref);
    return { unread: true };
  }) as LinkedReader;
  // A walk on from a far record, read at once as the record is: asked once, answered when in.
  const walk = (one: LinkedWalk): LinkedWalked => {
    const key = walkKeyOf(one, viewer);
    if (walked.has(key)) {
      const found = walked.get(key)!;
      return found === null ? { unread: true } : "denied" in found ? { denied: true } : { records: found };
    }
    void askWalk(one);
    return { unread: true };
  };
  const reader: LinkedReader = Object.assign(read, host.walk ? { walk } : {});
  return {
    viewer,
    read: reader,
    askWalk,
    ask,
    answered: (ref) => answers.get(keyOf(ref, viewer)),
    forget(ref) {
      if (!ref) {
        asked.clear();
        answers.clear();
        walksAsked.clear();
        walked.clear();
        through.clear();
        return;
      }
      const key = keyOf(ref, viewer);
      asked.delete(key);
      answers.delete(key);
      /*
       * Every walk that passed through it, wherever it started (HQ
       * feature:f-linked-records-in-views-follow-ups): a record a walk
       * reached may have left it, or say otherwise now. A walk not answered
       * yet may have been read before the change, so it is asked again too.
       */
      for (const kept of [...walksAsked.keys()]) {
        if (walked.has(kept) && !through.get(kept)?.has(key)) continue;
        walksAsked.delete(kept);
        walked.delete(kept);
        through.delete(kept);
      }
    },
  };
}

/** A walk's answer a page can read: the records reached in the far app it was asked of, at most `MOST_WALKED`; a refusal; or null for anything else. */
function walkAnswerOf(found: unknown, address: string): LinkedWalkAnswer {
  if (found === null || typeof found !== "object") return null;
  if (!Array.isArray(found)) return (found as { denied?: unknown }).denied === true ? { denied: true } : null;
  // Only records of the app walked in: a walk never steps out of it, whatever a host says.
  return found.filter((one): one is LinkedRecord => isAnswer(one) && one !== null && !("denied" in one) && one.address === address).slice(0, MOST_WALKED);
}

/** Whether the host's answer is one a page can read: a record with a label and fields, a refusal, or nothing. */
function isAnswer(found: unknown): found is LinkedRecordAnswer {
  if (found === null) return true;
  if (typeof found !== "object" || found === undefined) return false;
  if ((found as { denied?: unknown }).denied === true) return true;
  const record = found as Partial<LinkedRecord>;
  return typeof record.label === "string" && typeof record.id === "string" && typeof record.kind === "string" && typeof record.fields === "object" && record.fields !== null;
}
