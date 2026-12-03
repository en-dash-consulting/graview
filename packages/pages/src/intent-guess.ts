import { guessIntent, intentFor, type Intent, type IntentContext, type IntentGuesser } from "@graview/core/rooms";
import { useEffect, useState } from "react";

/** How long the words stand still before the host is asked what they are: not on every key. */
export const HOST_GUESS_PAUSE_MS = 350;

/** How long the host's guess is waited for: past it, the app's own stands. */
export const HOST_GUESS_WITHIN_MS = 2500;

/** The host's guess, waited for only so long: past it, no answer, which leaves the app's own (`intentFor`). */
export function within(host: IntentGuesser, ms: number): IntentGuesser {
  return (text, context) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<undefined>((resolve) => (timer = setTimeout(() => resolve(undefined), ms)));
    return Promise.race([Promise.resolve().then(() => host(text, context)), late]).finally(() => clearTimeout(timer));
  };
}

/**
 * WHAT THE WORDS IN THE COMPOSER ARE (Graview HQ
 * feature:f-talk-host-intent-guesser): the app's own guess
 * (`guessIntent`) at once, on every key — the composer never waits for
 * anything — and, where the host lends a guesser (`intentGuesser` on
 * `mount`), the host's answer once the words have stood still a moment,
 * for as long as they are the words it was asked about. A host that
 * declines, throws or is not back in time leaves the app's own guess.
 */
export function useIntentGuess(text: string, context: IntentContext, host?: IntentGuesser): Intent {
  const own = guessIntent(text, context);
  const [answered, setAnswered] = useState<{ readonly text: string; readonly acts: string; readonly host: IntentGuesser; readonly intent: Intent } | null>(null);
  // The acts said as one string, so a context made again each draw asks again only when they change.
  const acts = (context.acts ?? []).map((act) => `${act.name}\u0001${act.title ?? ""}`).join("\u0000");
  useEffect(() => {
    if (!host || text.trim() === "") return undefined;
    let live = true;
    const timer = setTimeout(() => {
      void intentFor(text, context, within(host, HOST_GUESS_WITHIN_MS)).then((intent) => {
        if (live) setAnswered({ text, acts, host, intent });
      });
    }, HOST_GUESS_PAUSE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `context` is read through `acts`, said as one string.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, text, acts]);
  // Taken only while it answers these words, these acts and this guesser.
  return answered !== null && host !== undefined && answered.text === text && answered.acts === acts && answered.host === host ? answered.intent : own;
}
