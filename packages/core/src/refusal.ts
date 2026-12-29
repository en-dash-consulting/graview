import { MissingRecordError } from "./graph/graph.js";
import { UndoBlockedError } from "./ops/undo.js";
import { PermissionDeniedError } from "./permissions/types.js";
import { ActRefusal, type RefusalReason } from "./refused.js";

export { REFUSAL_REASONS } from "./refused.js";
export type { RefusalReason } from "./refused.js";

/** A refusal as the wire carries it: the code, the sentence a person reads, and who could. */
export interface WireRefusal {
  readonly reason: RefusalReason;
  readonly sentence: string;
  /** The roles that would be allowed, when the policy knows them. Absent when it names none. */
  readonly wouldNeed?: readonly string[];
}

/**
 * WHAT A SEAT IS TOLD OF A CHANGE OVER THE APP'S LIMITS: one sentence, the
 * same for every seat (and one more for a change larger than one change may
 * be, `LARGER_THAN_ONE_CHANGE`). The `LimitError`'s own message, the
 * numbers in it, is the host's to log.
 */
export const OVER_THE_APPS_LIMITS = "This change would take the app past what it may hold, so nothing changed.";

/** What a seat is told of one change larger than one change may be: the same for every seat, with no count. */
export const LARGER_THAN_ONE_CHANGE = "This change is larger than one change may be, so nothing changed; make it in smaller parts.";

/** An act that read past what an app served through its port holds (`ReadsPastItsWorkingSet`), said by the act's name alone. */
const readsTheWholeApp = (act: string): string => `“${act}” reads the whole app, which an app served through its port does not hold in memory yet; it was refused and nothing changed.`;

/**
 * THE SENTENCE A SEAT IS TOLD OF AN ERROR: its own message, but for a
 * change over the app's limits (`OVER_THE_APPS_LIMITS`, `LARGER_THAN_ONE_CHANGE`) and an act that
 * read past its working set naming what it read, each said in words of
 * their own. Every surface that hands a refusal to a seat — the wire, the
 * agent's tools, another app's write — says it so.
 */
export function sentenceToSeat(error: unknown): string {
  if (error instanceof Error && error.name === "LimitError") return String((error as { readonly code?: unknown }).code).startsWith("perOp.") ? LARGER_THAN_ONE_CHANGE : OVER_THE_APPS_LIMITS;
  if (error instanceof Error && error.name === "ReadsPastItsWorkingSet") {
    const { act, kinds } = error as Error & { readonly act?: unknown; readonly kinds?: unknown };
    if (typeof act === "string" && Array.isArray(kinds) && kinds.length > 0) return readsTheWholeApp(act);
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * THE STORE'S OWN ERRORS, READ INTO A REASON. An `ActRefusal` says its
 * own (`refused` for an act's rule, FR-119). Anything else that is not one
 * of the store's refusals — a bare `Error` a mutation throws, an invariant,
 * an id that is taken — is `invalid`, in its own words: a bare throw may be
 * a rule or a slip, and only the act can say which, by throwing an
 * `ActRefusal`.
 */
export function refusalOf(error: unknown): WireRefusal {
  const sentence = sentenceToSeat(error);
  if (error instanceof PermissionDeniedError) {
    const roles = error.refusal.wouldNeed;
    return { reason: "forbidden", sentence, ...(roles.length > 0 ? { wouldNeed: [...roles] } : {}) };
  }
  if (error instanceof MissingRecordError) return { reason: "missing", sentence };
  // Over the app's limits (`@graview/core/limits`): refused whole, in the one sentence every seat is told of it.
  if (error instanceof Error && error.name === "LimitError") return { reason: "limit", sentence };
  // An act's own refusal says its reason (FR-110).
  if (error instanceof ActRefusal) return { reason: error.reason, sentence: error.sentence };
  if (error instanceof UndoBlockedError) return { reason: error.check.reason ?? "invalid", sentence };
  return { reason: "invalid", sentence };
}
