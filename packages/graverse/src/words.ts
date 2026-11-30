import type { SeenShape } from "@graview/hub/runtime";

/*
 * THE GRAVERSE'S WORDS: a kind said as its app says it, never by its id; a
 * count with its noun; how long ago; and a query's terms, one to take away.
 */

/** "1 app", "3 apps". */
export const counted = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** A kind's noun as its app's declaration says it: "player", never `player_v2`. */
export function nounOf(shape: SeenShape | undefined, kind: string): string {
  return shape?.kinds.find((one) => one.kind === kind)?.noun ?? "record";
}

/** A kind's plural as its app's declaration says it. */
export function pluralOf(shape: SeenShape | undefined, kind: string): string {
  return shape?.kinds.find((one) => one.kind === kind)?.plural ?? "records";
}

/** "just now", "5 minutes ago", "2 hours ago", "yesterday", "3 days ago", "4 months ago": how long before `now` a moment was. */
export function agoWords(at: string | number | Date, now: string | number | Date = Date.now()): string {
  const minutes = Math.floor((new Date(now).getTime() - new Date(at).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 1) return "just now";
  if (minutes < 60) return minutes === 1 ? "a minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "an hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 60) return days === 1 ? "yesterday" : `${days} days ago`;
  const months = Math.round(days / 30);
  return months < 24 ? `${months} months ago` : `${Math.round(days / 365)} years ago`;
}

/** A query's terms as a person wrote them: words, quoted phrases and conditions (`status=open`). */
export function termsOf(query: string): string[] {
  return query.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
}

/** The query with one of its terms taken away. */
export function withoutTerm(query: string, index: number): string {
  return termsOf(query)
    .filter((_, i) => i !== index)
    .join(" ");
}

/** A sentence a host said, begun with a capital: "only a seed: …" reads "Only a seed: …". */
export const sentence = (text: string): string => (text ? text[0]!.toUpperCase() + text.slice(1) : text);
