import { numberAsRead } from "../days.js";

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** A whole number from zero to ninety-nine in words; anything else in figures. */
export function inWords(n: number, locale?: string): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return numberAsRead(n, locale);
  if (n < 20) return ONES[n]!;
  return n % 10 === 0 ? TENS[n / 10]! : `${TENS[Math.floor(n / 10)]}-${ONES[n % 10]}`;
}

/**
 * Whether these words already say this count, in figures or as `|words`
 * says it, and not inside another number ("twenty-six" is not a five). A
 * group's heading leaves off a count its place's headline or the line
 * under it already said: "Nine decisions in force" over "In force 9" said
 * it twice on one screen. The face draws by it and `describePlace` says by it.
 */
export function saysCount(said: string, count: number): boolean {
  if (said === "") return false;
  const as = [String(count), count.toLocaleString("en-US"), inWords(count)].map((one) => one.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(^|[^\\w-])(${as.join("|")})(?![\\w-])`, "i").test(said);
}

/** What a place's opening says — its headline and the line under it — lowercased, for `saysCount`. */
export function openingSaid(blocks: readonly { readonly t: string; readonly text?: unknown }[]): string {
  return blocks
    .slice(0, 2)
    .filter((block) => block.t === "headline" || block.t === "text")
    .map((block) => (typeof block.text === "string" ? block.text : ""))
    .join(" ")
    .toLowerCase();
}
