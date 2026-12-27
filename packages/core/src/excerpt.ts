/*
 * A LONG TEXT'S START, for a card, a row or a glance: what `{summary|excerpt}`
 * says. The record's page says it whole. A page's first load carries this
 * (a template may ask for it), so it takes out only Markdown's commonest
 * marks; a glance reads prose through `excerptOf` (excerpt-of.ts), fetched
 * with what reads a record, which takes out the rest (FR-180).
 */

/**
 * A stop that ends an abbreviation, not a sentence: "e.g.", "U.S.", "Ph.D.",
 * "Dr." — short letters between stops, or a title. A word with a stop
 * inside it that is not that ("capabilities().shipped.", "graview.dev.")
 * ends its sentence.
 */
const ABBREVIATION = /^[("'“‘]*(?:(?:[a-z]{1,3}\.){2,}|(?:dr|mr|mrs|ms|mx|st|mt|vs|jr|sr|prof|no|fig|approx)\.)$/i;

/** Whitespace as `\s` reads it, one UTF-16 unit at a time. */
const SPACE = /\s/;

/**
 * The first sentence: up to the first stop that ends one — not an
 * abbreviation's, and not before three words. Read in one pass: each stop
 * judges only the word it ends and the spaces counted so far, so a long text
 * of stops that end no sentence costs no more than its length.
 */
export function firstSentence(flat: string): string | undefined {
  let wordAt = 0;
  let spaces = 0;
  let read = 0;
  for (const stop of flat.matchAll(/[.!?](?=\s|$)/g)) {
    const end = stop.index + 1;
    for (; read < end; read++) {
      const unit = flat[read]!;
      if (unit === " ") spaces++;
      if (SPACE.test(unit)) wordAt = read + 1;
    }
    if (stop[0] === "." && ABBREVIATION.test(flat.slice(wordAt, end))) continue;
    if (spaces < 2 && end < flat.length) continue;
    return flat.slice(0, end);
  }
  return undefined;
}

/** A line's heading or quote mark, bold and code ticks, and a link's brackets. */
const MARKS = /^[#>\s]+|\*\*|`|\]|\[/gm;

/**
 * The text with `MARKS` taken out, and a link's address after its "](" up to
 * its ")". Where the address ends is read once for a run of letters and kept,
 * so many "](" in one run with no ")" read it once, not once each.
 */
function withoutMarks(text: string): string {
  let out = "";
  let from = 0;
  // The first ")" or space at or after where the address last asked began.
  let addressEnd = -1;
  MARKS.lastIndex = 0;
  for (let mark = MARKS.exec(text); mark; mark = MARKS.exec(text)) {
    out += text.slice(from, mark.index);
    let end = mark.index + mark[0].length;
    if (mark[0] === "]" && text[end] === "(") {
      if (addressEnd <= end) for (addressEnd = end + 1; addressEnd < text.length && text[addressEnd] !== ")" && !SPACE.test(text[addressEnd]!); addressEnd++);
      if (text[addressEnd] === ")") end = addressEnd + 1;
    }
    from = MARKS.lastIndex = end;
  }
  return out + text.slice(from);
}

/**
 * A long text's start: its first sentence when that is short enough, else its
 * words up to `most` characters and an ellipsis — a line's heading or quote
 * mark, bold and code ticks, and a link's address left out (FR-180).
 */
export function excerpt(text: string, most = 140): string {
  const flat = withoutMarks(text).replace(/\s+/g, " ").trim();
  const sentence = firstSentence(flat);
  if (sentence && sentence.length <= most) return sentence;
  if (flat.length <= most) return flat;
  const cut = flat.slice(0, most + 1).replace(/\s+\S*$/, "");
  const kept = cut || flat.slice(0, most);
  // The stops and spaces it ends on, read back from its end once: a long run of them is not read again from each.
  let end = kept.length;
  while (end > 0 && /[\s,;:.—-]/.test(kept[end - 1]!)) end--;
  return `${kept.slice(0, end)}…`;
}
