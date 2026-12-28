import { hmacSha256 } from "../sha256.js";

/*
 * A WINDOW'S CURSOR AS A PAGE HOLDS IT: where a page ended, sealed by its
 * host, so the page can hand it back for the next page and read nothing
 * from it. Sealed for a seat and the list it pages; a cursor sealed for
 * another seat or list, one changed by a byte, and one that was never
 * sealed are not cursors at all.
 *
 * Synchronous, over the portable HMAC-SHA-256 (`../sha256.ts`), because a
 * door's answers are: an open is answered at one instant of the sight
 * clock, between the changes the store tells, and a window's page reaches
 * its socket before any change that follows it. Web Crypto's `subtle` would
 * answer later, after other asks and changes ran.
 *
 * A cursor is `c.` and base64url of a nonce, a tag and the position
 * encrypted: the position XORed with HMAC-SHA-256 blocks keyed apart from
 * the tag and drawn from the nonce, then the tag an HMAC-SHA-256 over what
 * it is sealed for, the nonce and the encrypted position, checked before
 * anything is decrypted. The position is sealed as its key's bytes, padded
 * to `PAD` bytes, so every cursor is one length but where a key is longer
 * than `PAD` allows. Each sealing draws a fresh nonce, so two cursors at
 * the same place read differently. A cursor is read only as the one text
 * it was written as. What it is sealed for names the app's store the host
 * says it is (`cursorScope`), so one host key over many apps hands no app
 * a cursor another app's door would take.
 */

/** Where a page ended, as the door hands it back to the store. */
export interface CursorPosition {
  /** The K key the page ended after, as the store's cursor says it. */
  readonly after: string;
  /** Whether the page ended where its read stopped under its budget, rather than on its last record. */
  readonly cut: boolean;
}

/** Seals and opens cursors under one host key. */
export interface CursorSeal {
  /** The cursor a page is handed for `position`, sealed for `bound` (who asked and what list). */
  seal(bound: string, position: CursorPosition): string;
  /** The position a cursor names, where it was sealed under this key for `bound`; undefined otherwise. */
  open(bound: string, cursor: unknown): CursorPosition | undefined;
}

const PREFIX = "c.";
const NONCE = 16;
const TAG = 16;
/** A position is padded to a whole number of these bytes: one block holds a key of 636 bytes. */
const PAD = 640;
/** The longest cursor taken: four times what the door takes as a kind's name, padded. */
const MOST_CURSOR = 4096;
/** The shortest host key taken, in characters. */
export const LEAST_CURSOR_KEY = 32;


function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return undefined;
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(padded + "=".repeat((4 - (padded.length % 4)) % 4)), (c) => c.charCodeAt(0));
  } catch {
    return undefined;
  }
  // Only the one way of writing these bytes: no other text opens to the same cursor.
  return base64url(bytes) === text ? bytes : undefined;
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** Equal bytes, compared whole whatever differs first. */
function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/** A fresh secret for a door no host handed a key: its cursors are good for that door alone. */
export function freshCursorKey(): string {
  return hex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

/** Cursors sealed under a host's key. */
export function cursorSeal(key: string): CursorSeal {
  if (typeof key !== "string" || key.length < LEAST_CURSOR_KEY) throw new TypeError(`A cursor key is a secret of at least ${LEAST_CURSOR_KEY} characters.`);
  // Two keys from the host's, one to tag and one to encrypt, so neither is used for both.
  const tagKey = hex(hmacSha256(key, "graview:window-cursor:tag"));
  const streamKey = hex(hmacSha256(key, "graview:window-cursor:stream"));
  const xor = (data: Uint8Array, nonce: string): Uint8Array => {
    const out = new Uint8Array(data.length);
    for (let block = 0; block * 32 < data.length; block++) {
      const stream = hmacSha256(streamKey, `${nonce}.${block}`);
      for (let i = 0; i < 32 && block * 32 + i < data.length; i++) out[block * 32 + i] = data[block * 32 + i]! ^ stream[i]!;
    }
    return out;
  };
  const tagOf = (bound: string, nonce: string, sealed: Uint8Array): Uint8Array => hmacSha256(tagKey, JSON.stringify([bound, nonce, base64url(sealed)])).subarray(0, TAG);
  return {
    seal(bound, position) {
      const key = fromBase64url(position.after);
      if (!key || key.length > 0xffff) throw new RangeError("A cursor seals a key the store wrote.");
      // A version, whether the read stopped there, the key's length, and its bytes, then nothing.
      const padded = new Uint8Array(Math.ceil((key.length + 4) / PAD) * PAD);
      padded[0] = 1;
      padded[1] = position.cut ? 1 : 0;
      padded[2] = key.length >> 8;
      padded[3] = key.length & 0xff;
      padded.set(key, 4);
      const nonceBytes = globalThis.crypto.getRandomValues(new Uint8Array(NONCE));
      const nonce = base64url(nonceBytes);
      const sealed = xor(padded, nonce);
      const tag = tagOf(bound, nonce, sealed);
      const whole = new Uint8Array(NONCE + TAG + sealed.length);
      whole.set(nonceBytes, 0);
      whole.set(tag, NONCE);
      whole.set(sealed, NONCE + TAG);
      return PREFIX + base64url(whole);
    },
    open(bound, cursor) {
      if (typeof cursor !== "string" || cursor.length > MOST_CURSOR || !cursor.startsWith(PREFIX)) return undefined;
      const whole = fromBase64url(cursor.slice(PREFIX.length));
      if (!whole || whole.length < NONCE + TAG + PAD || (whole.length - NONCE - TAG) % PAD !== 0) return undefined;
      const nonce = base64url(whole.subarray(0, NONCE));
      const sealed = whole.subarray(NONCE + TAG);
      if (!same(whole.subarray(NONCE, NONCE + TAG), tagOf(bound, nonce, sealed))) return undefined;
      const plain = xor(sealed, nonce);
      const length = (plain[2]! << 8) | plain[3]!;
      if (plain[0] !== 1 || (plain[1] !== 0 && plain[1] !== 1) || 4 + length > plain.length) return undefined;
      return { after: base64url(plain.subarray(4, 4 + length)), cut: plain[1] === 1 };
    },
  };
}
