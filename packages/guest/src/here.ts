/**
 * THE RULE FOR A PLACE A WORKER VIEW KEEPS IN THE ADDRESS (`graview.here`,
 * protocol.ts): what a host and a headless run alike hold a value to before
 * it is kept, and what an address is held to before a view is handed it.
 * A module of its own, with no imports: neither a frame guest's client nor
 * a view's runtime carries it, since the host is the one that judges.
 */

/**
 * How long a string is in bytes as UTF-8, counted here: an isolate a headless
 * run is handed may have no `TextEncoder`. Not a number where it holds half
 * a character, a surrogate without its pair: an address carries none, and
 * what came back would not be what was kept.
 */
function utf8Bytes(value: string): number {
  let bytes = 0;
  for (let at = 0; at < value.length; at += 1) {
    const unit = value.charCodeAt(at);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff && (value.charCodeAt(at + 1) & 0xfc00) === 0xdc00) {
      /* A pair of surrogates is one character of four bytes. */
      bytes += 4;
      at += 1;
    } else if (unit >= 0xd800 && unit <= 0xdfff) return Number.NaN;
    else bytes += 3;
  }
  return bytes;
}

/** The longest place a view may keep in the address, in bytes as UTF-8: every one of them written as three characters still fits an address. */
export const HERE_MOST_BYTES = 512;

/**
 * WHAT A PLACE KEPT FOR ONE SEAT BEGINS WITH IN THE ADDRESS, the host's to
 * write and to take off: a view that keeps its values apart (`keepsApart`,
 * host/total.ts) is handed none that begins with it.
 */
export const SEAT_PLACE = "~";

/**
 * WHY A PLACE MAY NOT BE KEPT, in a sentence, or nothing: the one rule, for a
 * host and a headless run alike. Never quotes the value, which is the view's.
 */
export function hereRefusal(value: unknown): string | undefined {
  if (value === null) return undefined;
  if (typeof value !== "string") return "A view's place is a string or null (graview.here(\"members\"), graview.here(null)); JSON.stringify anything else, so this one was not kept.";
  if (value.startsWith(SEAT_PLACE)) return `A view's place does not begin with "${SEAT_PLACE}", which the host writes itself, so this one was not kept.`;
  /* A string longer in characters than the limit is longer in bytes: not counted to learn so. */
  const bytes = value.length > HERE_MOST_BYTES ? value.length : utf8Bytes(value);
  if (Number.isNaN(bytes)) return "A view's place is whole characters, and this one holds half of one (a surrogate without its pair), which no address carries, so it was not kept.";
  if (bytes > HERE_MOST_BYTES) return `A view's place is at most ${HERE_MOST_BYTES} bytes, and this one is longer, so it was not kept: keep an id or a word in it, never a record's text.`;
  return undefined;
}
