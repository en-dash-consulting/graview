/**
 * THE KEY CODEC: a tuple written as bytes whose byte order is the tuple's
 * order (docs/larger-apps.md, D2). A port compares keys as bytes and knows
 * nothing else of them; core writes every index as tuples through this
 * codec, so an index's order is the same on every host.
 *
 * The order this codec keeps, stated once:
 *
 * - **Tuples** compare part by part; a tuple sorts before every longer
 *   tuple it begins (`["a"]` < `["a", 1]`).
 * - **Parts of different types** sort by type: `null` < number < string <
 *   folded text < bytes. An index never mixes types in one position by
 *   design; the order is stated so that a mistake sorts the same everywhere.
 * - **Numbers** by value, as float64: -Infinity < -1 < 0 < 0.5 < Infinity.
 *   `-0` is written as `0`. NaN is refused.
 * - **Strings** (ids, ranks, names) by code point (a string holding a lone
 *   surrogate is refused: it has no UTF-8), which is the byte order
 *   of their UTF-8: `"B"` < `"a"`, `"n10"` < `"n2"`, `"\uE000"` < `"😀"`
 *   (JavaScript's own `<` compares UTF-16 units and puts those two the other
 *   way round).
 * - **Folded text** (`{ folded: "…" }`, the order of an indexed text field,
 *   D11) by its fold first: compatibility forms folded (`"Ａ"` as `"A"`),
 *   marks folded (`"É"` as `"E"`), case folded one code point at a time
 *   (`"ß"` as `"ss"`, `"Σ"` as `"σ"` wherever it stands), spaces trimmed
 *   and each run of them one space, runs of ASCII digits by value (`"a2"` < `"a10"`), the rest by code point. Letters
 *   Unicode does not decompose (`"ø"`, `"ł"`, `"æ"`) and digits other than
 *   ASCII's stay as they are, ordered by code point;
 *   text whose folds are equal then by code point of the text as written
 *   (`"File"` < `"file"`, `"a02"` < `"a2"`). The fold uses no locale.
 * - **Bytes** (`Uint8Array`) byte by byte, shorter first.
 */

/** One part of a key's tuple. */
export type KeyPart = null | number | string | FoldedText | Uint8Array;

/** Text kept in the folded order (D11): an indexed text field's value. */
export interface FoldedText {
  readonly folded: string;
}

/** A key as the port holds it: bytes, compared byte by byte. */
export type Key = Uint8Array;

/** A value as the port holds it: bytes the port never reads. */
export type Bytes = Uint8Array;

const TAG_NULL = 0x01;
const TAG_NUMBER = 0x10;
const TAG_STRING = 0x20;
const TAG_FOLDED = 0x30;
const TAG_BYTES = 0x40;
/** A byte no part begins with: appended to a key, it is past every key that extends it. */
const PAST_EVERY_PART = 0xff;
/** Where a run of digits stands in a fold: where the digit `0` stands in code point order. */
const DIGIT_RUN = 0x30;

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

/** Compares two keys byte by byte, shorter first where one begins the other: the order every port keeps. */
export function compareKeys(a: Key, b: Key): number {
  const most = Math.min(a.length, b.length);
  for (let i = 0; i < most; i++) {
    const d = a[i]! - b[i]!;
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}

/** Whether two keys are the same bytes. */
export function sameKey(a: Key, b: Key): boolean {
  return compareKeys(a, b) === 0;
}

class Writer {
  private bytes: number[] = [];
  byte(b: number): void {
    this.bytes.push(b);
  }
  /** Bytes with every 0x00 written as 0x00 0xFF, then a 0x00 that ends them: shorter sorts first, and nothing after leaks in. */
  escaped(from: Uint8Array): void {
    for (const b of from) {
      this.bytes.push(b);
      if (b === 0x00) this.bytes.push(0xff);
    }
    this.bytes.push(0x00);
  }
  raw(from: Uint8Array): void {
    for (const b of from) this.bytes.push(b);
  }
  done(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

/** A float64's bytes in an order bytes compare by: negatives inverted, the sign of the rest flipped. */
function numberBytes(n: number): Uint8Array {
  if (Number.isNaN(n)) throw new RangeError("A key cannot hold NaN: it has no place in an order.");
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, n === 0 ? 0 : n);
  const bytes = new Uint8Array(view.buffer);
  if (bytes[0]! & 0x80) for (let i = 0; i < 8; i++) bytes[i] = ~bytes[i]! & 0xff;
  else bytes[0] = bytes[0]! ^ 0x80;
  return bytes;
}

function numberOf(bytes: Uint8Array): number {
  const copy = Uint8Array.from(bytes);
  if (copy[0]! & 0x80) copy[0] = copy[0]! ^ 0x80;
  else for (let i = 0; i < 8; i++) copy[i] = ~copy[i]! & 0xff;
  return new DataView(copy.buffer).getFloat64(0);
}

/**
 * Text folded for order: case and marks folded, each run of ASCII digits
 * written by its value (a marker where digits sort, its count of
 * significant digits, then the digits), the rest as UTF-8.
 */
export function foldBytes(text: string): Uint8Array {
  // Lower-cased whole first, as a name is compared (`nameKey`), so two texts that compare equal as names fold alike ("ẞ" lowers to "ß", as "ß" does).
  // Then each code point on its own, so no letter folds by what stands beside it (Greek's final sigma); upper then lower, so "ß" folds as "ss".
  let cased = "";
  for (const c of text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()) cased += c.toUpperCase().toLowerCase();
  // Spaces trimmed and each run of them one space, as a name is compared (`nameKey`): two names that compare equal fold alike.
  const folded = cased.trim().replace(/\s+/g, " ");
  const out: number[] = [];
  let i = 0;
  while (i < folded.length) {
    const c = folded.charCodeAt(i);
    if (c >= 0x30 && c <= 0x39) {
      let end = i;
      while (end < folded.length && folded.charCodeAt(end) >= 0x30 && folded.charCodeAt(end) <= 0x39) end++;
      let start = i;
      while (start < end - 1 && folded.charCodeAt(start) === 0x30) start++;
      const digits = folded.slice(start, end);
      out.push(DIGIT_RUN);
      if (digits.length < 0xff) out.push(digits.length);
      else out.push(0xff, (digits.length >>> 24) & 0xff, (digits.length >>> 16) & 0xff, (digits.length >>> 8) & 0xff, digits.length & 0xff);
      for (let d = 0; d < digits.length; d++) out.push(digits.charCodeAt(d));
      i = end;
      continue;
    }
    const cp = folded.codePointAt(i)!;
    const width = cp > 0xffff ? 2 : 1;
    for (const b of encoder.encode(folded.slice(i, i + width))) out.push(b);
    i += width;
  }
  return Uint8Array.from(out);
}

/** A string's UTF-8, refusing a lone surrogate, which UTF-8 cannot hold: two such strings would otherwise be one key. */
function utf8(text: string): Uint8Array {
  // Most parts are ASCII (ids, ranks, kinds, relations): their bytes are their code units, without the encoder's cost per call.
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit > 0x7f) return encoder.encode(utf8Checked(text));
    out[i] = unit;
  }
  return out;
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function utf8Checked(text: string): string {
  if (LONE_SURROGATE.test(text)) throw new RangeError("A key cannot hold a string with a lone surrogate: UTF-8 has no bytes for it.");
  return text;
}

/** A tuple as order-preserving bytes. */
export function encodeKey(tuple: readonly KeyPart[]): Key {
  const w = new Writer();
  for (const part of tuple) {
    if (part === null) w.byte(TAG_NULL);
    else if (typeof part === "number") {
      w.byte(TAG_NUMBER);
      w.raw(numberBytes(part));
    } else if (typeof part === "string") {
      w.byte(TAG_STRING);
      w.escaped(utf8(part));
    } else if (part instanceof Uint8Array) {
      w.byte(TAG_BYTES);
      w.escaped(part);
    } else if (typeof part === "object" && typeof part.folded === "string") {
      w.byte(TAG_FOLDED);
      w.escaped(foldBytes(utf8Checked(part.folded)));
      w.escaped(utf8(part.folded));
    } else throw new TypeError(`A key part is null, a number, a string, { folded } or bytes, not ${typeof part}.`);
  }
  return w.done();
}

/** Reads one escaped run from `at`; answers its bytes and where the next part starts. */
function unescape(key: Key, at: number): [Uint8Array, number] {
  const out: number[] = [];
  let i = at;
  for (;;) {
    if (i >= key.length) throw new RangeError("A key ends inside a part: it was not written by encodeKey.");
    const b = key[i]!;
    if (b === 0x00) {
      if (key[i + 1] === 0xff) {
        out.push(0x00);
        i += 2;
        continue;
      }
      return [Uint8Array.from(out), i + 1];
    }
    out.push(b);
    i++;
  }
}

/** The tuple a key was written from, part for part: `decodeKey(encodeKey(t))` equals `t` (with `-0` read as `0`). */
export function decodeKey(key: Key): KeyPart[] {
  const parts: KeyPart[] = [];
  let i = 0;
  while (i < key.length) {
    const tag = key[i++];
    if (tag === TAG_NULL) parts.push(null);
    else if (tag === TAG_NUMBER) {
      if (i + 8 > key.length) throw new RangeError("A key ends inside a number.");
      parts.push(numberOf(key.subarray(i, i + 8)));
      i += 8;
    } else if (tag === TAG_STRING) {
      const [bytes, next] = unescape(key, i);
      parts.push(decoder.decode(bytes));
      i = next;
    } else if (tag === TAG_BYTES) {
      const [bytes, next] = unescape(key, i);
      parts.push(bytes);
      i = next;
    } else if (tag === TAG_FOLDED) {
      const [, afterFold] = unescape(key, i);
      const [text, next] = unescape(key, afterFold);
      parts.push({ folded: decoder.decode(text) });
      i = next;
    } else throw new RangeError(`A key holds a part tagged ${tag}, which encodeKey never writes.`);
  }
  return parts;
}

/** A range `[from, to)` for a scan or a range delete. */
export interface KeyRange {
  readonly from: Key;
  readonly to: Key;
}

/** Every key that begins with this tuple's parts, the tuple's own key included. */
export function prefixRange(tuple: readonly KeyPart[]): KeyRange {
  const from = encodeKey(tuple);
  const to = new Uint8Array(from.length + 1);
  to.set(from);
  to[from.length] = PAST_EVERY_PART;
  return { from, to };
}

/** The whole key space: every key core writes lies inside it. A range delete over it deletes the app. */
export const EVERY_KEY: KeyRange = { from: new Uint8Array(0), to: Uint8Array.of(PAST_EVERY_PART) };

/** A number as a value (a count, a head, a format): eight bytes, big-endian float64. */
export function encodeNumber(n: number): Bytes {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, n);
  return new Uint8Array(view.buffer);
}

/** The number `encodeNumber` wrote. */
export function decodeNumber(bytes: Bytes): number {
  if (bytes.length !== 8) throw new RangeError(`A number value is eight bytes, not ${bytes.length}.`);
  return new DataView(bytes.buffer, bytes.byteOffset, 8).getFloat64(0);
}

/**
 * Every key whose part after `tuple` is a string beginning with `prefix`:
 * external ids by prefix, terms from their first letters. Exact, since no
 * UTF-8 byte is 0xFF.
 */
export function stringPrefixRange(tuple: readonly KeyPart[], prefix: string): KeyRange {
  const from = encodeKey([...tuple, prefix]);
  // The prefix's own key ends with the 0x00 that closes the string: drop it, and 0xFF is past every string that continues it.
  const open = from.subarray(0, from.length - 1);
  const to = new Uint8Array(open.length + 1);
  to.set(open);
  to[open.length] = PAST_EVERY_PART;
  return { from: open, to };
}

/**
 * Where the texts that fold as `text` begin, after `tuple`: every key whose
 * next part is folded text with that fold is at or past it, and every key
 * whose fold sorts before is before it. A range over an indexed text field
 * is cut here, by the fold alone, so its case and its marks land together.
 */
export function foldedBound(tuple: readonly KeyPart[], text: string): Key {
  const w = new Writer();
  w.raw(encodeKey(tuple));
  w.byte(TAG_FOLDED);
  w.escaped(foldBytes(utf8Checked(text)));
  return w.done();
}
