import { isIntent, type Intent } from "./shape.js";

/*
 * THE APP'S OWN GUESS AT WHAT A MESSAGE IS (Graview HQ
 * feature:f-talk-to-the-app): plain rules over the words, no model, so a
 * message is never left without one and the same words always guess the
 * same. A host that lends the app a model guesses first (`intentFor`), and
 * whoever said it switches it in one tap (`set-message-intent`).
 */

/** What the guess may read beyond the words: the acts the seat may run, by name and title. */
export interface IntentContext {
  readonly acts?: readonly { readonly name: string; readonly title?: string | undefined }[];
}

/** A host's guess, asked before the app's own: a model's, say. Undefined, or anything not an intent, leaves it to the app. */
export type IntentGuesser = (text: string, context: IntentContext) => Intent | undefined | Promise<Intent | undefined>;

const REPORT = /\b(bug|broken|breaks|crash(?:es|ed)?|error|fails?|failed|doesn'?t|does not|not working|nothing happens|does nothing)\b/i;
const REQUEST = /(^|\s)@owners?\b|\bplease (add|make|let|give|allow|change|remove|create)\b|\bcould (you|the owners?) (add|make|let|give|allow)\b/i;
const CHANGE = /\b(can|could|should) (we|the app|this app|it) (have|add|show|get|be|look|use|let)\b|\bi wish (this|the app|it)\b|\bit would be (nice|great|good|better) (if|to)\b|\bwhat if (we|the app|this)\b|\b(add|need) a (field|column|kind|view|page|choice)\b/i;
const QUESTION_START = /^(who|what|when|where|which|why|how|is|are|was|were|do|does|did|can|could|should|will|would|has|have)\b/i;
const MENTION = /(^|\s)@[\p{L}\p{N}]/u;
/** Words a sentence that asks for something done begins with, past a "please". */
const VERB = /^(?:please\s+)?([a-z]+)\b/i;

/** The verbs an act is said with: the first word of its name and of its title ("mark-done", "Mark it done": "mark"). */
function actVerbs(act: { readonly name: string; readonly title?: string | undefined }): readonly string[] {
  return [act.name, act.title ?? ""].map((said) => said.toLowerCase().split(/[^a-z0-9]+/).find((word) => word !== "") ?? "").filter((word) => word !== "");
}

/**
 * THE APP'S GUESS AT A MESSAGE'S INTENT, without a model: a request where
 * it asks the owners (`@owners`, "please add"); a change where it wishes the
 * app were otherwise ("can we", "should the app", "I wish"); a report where
 * it says something is broken ("bug", "doesn't work"); something to do where it begins with a verb
 * that names an act the seat may run; a question where it asks one (a
 * question mark, or a question's first word) and names no person; else talk.
 */
export function guessIntent(text: string, context: IntentContext = {}): Intent {
  const said = text.replace(/\s+/g, " ").trim();
  if (said === "") return "discussion";
  if (REQUEST.test(said)) return "request";
  if (CHANGE.test(said)) return "change";
  if (REPORT.test(said)) return "report";
  const verb = VERB.exec(said)?.[1]?.toLowerCase();
  if (verb && !said.endsWith("?") && (context.acts ?? []).some((act) => actVerbs(act).includes(verb))) return "act";
  if (MENTION.test(said)) return "discussion";
  if (said.endsWith("?") || QUESTION_START.test(said)) return "answer";
  return "discussion";
}

/** How a composer asks the host's guess (`intentFor`). */
export interface IntentForOptions {
  /** How long the host's guess is waited for, in milliseconds: past it, the app's own. Unsaid, as long as it takes. */
  readonly within?: number;
}

/**
 * The guess a composer posts with: the host's (a model's), where it gives
 * one, else the app's own. A host's guess that declines (anything not an
 * intent), throws, or is not back `within` the time given leaves it to the
 * app's own (`guessIntent`).
 */
export async function intentFor(text: string, context: IntentContext = {}, host?: IntentGuesser, options: IntentForOptions = {}): Promise<Intent> {
  if (host) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const asked = Promise.resolve().then(() => host(text, context));
      const late = options.within === undefined ? undefined : new Promise<undefined>((resolve) => (timer = setTimeout(() => resolve(undefined), Math.max(0, options.within!))));
      const guessed = await (late ? Promise.race([asked, late]) : asked);
      if (isIntent(guessed)) return guessed;
    } catch {
      // A host's guess that fails leaves it to the app's own.
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
  return guessIntent(text, context);
}
