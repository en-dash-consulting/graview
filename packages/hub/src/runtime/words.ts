import { dayOfMoment } from "@graview/core";
import { readWhenTyped } from "@graview/core/words";
import type { ActSummary, KindSummary, RouteSummary } from "./shape.js";

/*
 * ROUTE'S PLAIN MATCHING, which needs no model (moved from Graview Cloud's
 * `workers/cloud/src/route.ts`, unchanged in what it ranks): the words of each
 * app's shape, a day said the way people say one, and the words of the
 * records and acts of the few apps that match. A host's tie-break ranks only
 * when this leaves several close. Its rankings are pinned by the parity
 * tests beside it, on the fixtures Cloud's own tests used.
 */

/** Words that say nothing about which app or record. */
const STOP = new Set(
  "a an the and or but of to for in on at by with from into onto about as is are was were be been being it its this that these those there here my our your their his her me us we you i they he she them can could would should will shall do does did please just also now then so up out over all any some every each one ones what which who whom when where how than too very not no yes s".split(" "),
);
/** What a person says to change a record, make one, or take one away: the act's kind of work, never which app. */
const EDITS = new Set(["change", "update", "set", "make", "rename", "move", "switch", "swap", "edit", "replace", "reschedule", "push", "correct", "fix"]);
const ADDS = new Set(["add", "new", "create", "schedule", "log", "put", "plan", "another", "start"]);
const REMOVES = new Set(["remove", "delete", "cancel", "drop", "archive", "scrap", "erase"]);
/** Words of a day ("tomorrow", "friday"): matched as a day, never as a word of an app or a record. */
const DAY_WORDS = new Set(["today", "tonight", "tomorrow", "tmrw", "tmr", "yesterday", "week", "day", "next", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]);

/** One word as it is compared: lower case, without a possessive, a plural's ending dropped. */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/['’]s$/, "").replace(/['’]/g, "");
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(ches|shes|sses|xes|zes)$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us")) w = w.slice(0, -1);
  return w;
}

/** The words of a text that could name something, stemmed. */
export function wordsOf(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? []).map(stem).filter((w) => w.length > 1 && !STOP.has(w));
}

/** The words a sentence names things with: no verbs of editing, making or removing, and no words of a day. */
export function namingWords(said: string): Set<string> {
  return new Set(wordsOf(said).filter((w) => !EDITS.has(w) && !ADDS.has(w) && !REMOVES.has(w) && !DAY_WORDS.has(w)));
}

/** What kind of work the sentence asks for, from its verbs; null when it says none. */
export function workOf(said: string): "edit" | "add" | "remove" | null {
  const words = wordsOf(said);
  if (words.some((w) => REMOVES.has(w))) return "remove";
  if (words.some((w) => ADDS.has(w))) return "add";
  if (words.some((w) => EDITS.has(w))) return "edit";
  return null;
}

/** Words that can begin to name a day; a run of words without one is never read as a day ("at 6" is a time). */
const DAY_HINT =
  /\b(today|tonight|tomorrow|tmrw|tmr|yesterday|week|weeks|days?|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sunday|monday|tuesday|wednesday|thursday|friday|saturday|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.]\d{1,2}([/.]\d{2,4})?)\b/;

/**
 * The day a sentence names, read as every date box in Graview reads one
 * (`readWhenTyped`), against the app's today: the longest run of words that
 * names a day, so "next friday" wins over "friday".
 */
export function dayNamed(said: string, today: string): { readonly day: string; readonly phrase: string } | null {
  const words = said
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^\p{L}\p{N}/.:-]+/gu, " ")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  for (let n = Math.min(4, words.length); n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const phrase = words.slice(i, i + n).join(" ");
      if (!DAY_HINT.test(phrase)) continue;
      // A run that takes in a word of no day ("dinner tomorrow") is not read whole; its shorter runs are.
      const read = readWhenTyped(phrase, { today, time: false });
      if (read?.day) return { day: read.day, phrase };
    }
  }
  return null;
}

/** The day a record's value falls on, in the app's zone: a day as itself, a wall time as written, an instant on the app's clock. */
export function dayOfValue(value: unknown, zone: string | null): string | null {
  if (typeof value !== "string" || value.length < 10) return null;
  return dayOfMoment(value, zone ?? undefined) ?? null;
}

export interface Scored {
  readonly score: number;
  /** What matched, in words, for the candidate's `why`. */
  readonly why: readonly string[];
}

/** How well an app's shape matches the sentence's naming words (and whether it keeps days, when one was said). */
export function scoreApp(s: RouteSummary, words: ReadonlySet<string>, dayWasSaid: boolean): Scored {
  const name = new Set(wordsOf(s.name));
  const kinds = new Map<string, string>();
  for (const k of s.kinds) for (const w of [...wordsOf(k.noun), ...wordsOf(k.plural), ...wordsOf(k.kind)]) kinds.set(w, k.plural);
  const acts = new Set(s.acts.flatMap((a) => wordsOf(a.title)).filter((w) => !EDITS.has(w) && !ADDS.has(w) && !REMOVES.has(w)));
  const about = new Set(wordsOf(s.about));
  let score = 0;
  const why: string[] = [];
  for (const w of words) {
    if (name.has(w)) {
      score += 3;
      why.push(`its name says “${w}”`);
    } else if (kinds.has(w)) {
      score += 2;
      why.push(`it keeps ${kinds.get(w)}`);
    } else if (acts.has(w)) score += 1;
    else if (about.has(w)) score += 1;
  }
  if (dayWasSaid && s.kinds.some((k) => k.dates.length > 0)) score += 0.5;
  return { score, why };
}

/** How well a record matches: the words of its label, its kind named, and the day said on one of its date fields. */
export function scoreRecord(label: string, kind: KindSummary | undefined, dates: readonly (string | null)[], words: ReadonlySet<string>, day: string | null): Scored & { readonly onDay: boolean } {
  const own = new Set(wordsOf(label));
  let score = 0;
  for (const w of words) if (own.has(w)) score += 2;
  if (kind && [...wordsOf(kind.noun), ...wordsOf(kind.plural)].some((w) => words.has(w))) score += 1;
  const onDay = day !== null && dates.includes(day);
  if (onDay) score += 3;
  // A day was said, the record keeps days, and none is that day: it is some other day's.
  else if (day !== null && kind && kind.dates.length > 0 && score > 0) score -= 2;
  return { score, why: [], onDay };
}

/** A record's label as an answer, a `why` or a tie-break is handed it: people's text on one line, cut to `max` characters. */
export function labelLine(label: string, max = 120): string {
  const one = label.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

/**
 * How many of the leading candidates (scores best first) are close to the
 * best: at least `close` of its score. Only these are handed to a tie-break,
 * so it reorders the close ones and never lifts one plain matching left well behind.
 */
export function closeCount(scores: readonly number[], close: number): number {
  const best = scores[0] ?? 0;
  let n = 0;
  while (n < scores.length && scores[n]! >= best * close) n++;
  return n;
}

/** How well an act fits the work asked and the record (or the kind to make). */
export function scoreAct(act: ActSummary, said: string, work: "edit" | "add" | "remove" | null, recordKind: string | null, kindsNamed: ReadonlySet<string>): number {
  const words = new Set(wordsOf(said));
  const title = new Set([...wordsOf(act.title), ...wordsOf(act.name.replace(/-/g, " "))]);
  let score = 0;
  for (const w of words) if (title.has(w)) score += 1.5;
  const edits = /^(edit|set|change|rename)-/.test(act.name);
  const removes = /^(remove|delete|archive)-/.test(act.name);
  if (work === "edit" && edits) score += 3;
  if (work === "add" && act.creates.length > 0) score += 3;
  if (work === "remove" && removes) score += 3;
  if (recordKind && act.on.includes(recordKind)) score += 2;
  else if (recordKind && work !== "add") score -= 3;
  if (!recordKind && act.creates.some((k) => kindsNamed.has(k))) score += 2;
  // A record named and no verb: changing it is what is most often meant.
  if (work === null && recordKind && edits) score += 1;
  return score;
}

/** Plain confidences: each score's share of the squared scores (a clear lead reads as one), a ranking, not a promise. */
export function plainConfidences(scores: readonly number[]): number[] {
  const weight = (score: number) => Math.max(0, score) ** 2;
  const total = scores.reduce((n, score) => n + weight(score), 0);
  return scores.map((score) => (total > 0 ? Math.round((weight(score) / total) * 100) / 100 : 0));
}

/** A runner-up this close to the best (its score over the best's) makes the call ambiguous: the tie-break ranks the close ones. */
export const CLOSE = 0.7;
/** A record matches below this as noise (one shared word of a kind, a day on the wrong record). */
export const RECORD_FLOOR = 2;
/** The acts ranked for one candidate; the first the store says may run is offered. */
export const MOST_TRIED = 3;
