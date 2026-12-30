// SHA-256 (FIPS 180-4) and HMAC-SHA-256, synchronous and portable: no `node:` builtin, no WebCrypto.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/*
 * One encoder and one schedule for every hash: a hash is synchronous and
 * runs to the end, so nothing else uses them while it does. A withheld op's
 * opaque batch is a hash per batch (`withheld:<16 hex>`), thousands of them
 * when a seat is served a long log, so a hash allocates as little as it can.
 */
const ENCODER = new TextEncoder();
const SCHEDULE = new Uint32Array(64);
const STATE = new Uint32Array(8);
const HEX = Array.from({ length: 256 }, (_, byte) => byte.toString(16).padStart(2, "0"));

/** SHA-256 of a string's UTF-8 bytes, as lowercase hex. */
export function sha256Hex(text: string): string {
  const h = digest(ENCODER.encode(text));
  let hex = "";
  for (let i = 0; i < 8; i++) {
    const word = h[i]!;
    hex += HEX[word >>> 24]! + HEX[(word >>> 16) & 0xff]! + HEX[(word >>> 8) & 0xff]! + HEX[word & 0xff]!;
  }
  return hex;
}

/** SHA-256 of bytes, as its 32 bytes. */
function sha256Bytes(data: Uint8Array): Uint8Array {
  const h = digest(data);
  const out = new Uint8Array(32);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) view.setUint32(i * 4, h[i]!);
  return out;
}

const BLOCK = 64;

/**
 * HMAC-SHA-256 (RFC 2104) of a text's UTF-8 bytes under a key's: the 32
 * bytes. Synchronous, as `sha256Hex` is, so a store can mint with it.
 */
export function hmacSha256(key: string, text: string): Uint8Array {
  let k: Uint8Array = ENCODER.encode(key);
  if (k.length > BLOCK) k = sha256Bytes(k);
  const message = ENCODER.encode(text);
  const inner = new Uint8Array(BLOCK + message.length);
  const outer = new Uint8Array(BLOCK + 32);
  for (let i = 0; i < BLOCK; i++) {
    inner[i] = (k[i] ?? 0) ^ 0x36;
    outer[i] = (k[i] ?? 0) ^ 0x5c;
  }
  inner.set(message, BLOCK);
  outer.set(sha256Bytes(inner), BLOCK);
  return sha256Bytes(outer);
}

/** The eight words of SHA-256 over `data`, in the shared state (read before the next hash). */
function digest(data: Uint8Array): Uint32Array {
  const bitLength = data.length * 8;
  const padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 2 ** 32));
  view.setUint32(padded.length - 4, bitLength >>> 0);

  const h = STATE;
  h[0] = 0x6a09e667;
  h[1] = 0xbb67ae85;
  h[2] = 0x3c6ef372;
  h[3] = 0xa54ff53a;
  h[4] = 0x510e527f;
  h[5] = 0x9b05688c;
  h[6] = 0x1f83d9ab;
  h[7] = 0x5be0cd19;
  const w = SCHEDULE;
  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!;
      const b = w[i - 2]!;
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a: number = h[0]!;
    let b: number = h[1]!;
    let c: number = h[2]!;
    let d: number = h[3]!;
    let e: number = h[4]!;
    let f: number = h[5]!;
    let g: number = h[6]!;
    let hh: number = h[7]!;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0;
    h[1] = (h[1]! + b) >>> 0;
    h[2] = (h[2]! + c) >>> 0;
    h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0;
    h[5] = (h[5]! + f) >>> 0;
    h[6] = (h[6]! + g) >>> 0;
    h[7] = (h[7]! + hh) >>> 0;
  }
  return h;
}

/** Where a SHA-256 taken in parts stands: its eight words, the bytes not yet a whole block, and how many bytes it has read. */
export interface Sha256State {
  readonly h: readonly number[];
  /** The bytes past the last whole block, as hex. */
  readonly tail: string;
  readonly length: number;
}

/**
 * SHA-256 TAKEN IN PARTS, its state handed back between them (a fingerprint
 * of a graph read a page at a time, `@graview/core/storage`'s
 * `snapshotHashStep`): bytes go in as they are read, the state is said as
 * plain data, and the digest is the one `sha256Hex` gives the whole.
 */
export class Sha256 {
  private readonly h: Uint32Array;
  private tail: Uint8Array;
  private length: number;

  constructor(state?: Sha256State) {
    this.h = state ? Uint32Array.from(state.h) : Uint32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19);
    this.tail = state ? Uint8Array.from((state.tail.match(/../g) ?? []).map((byte) => parseInt(byte, 16))) : new Uint8Array(0);
    this.length = state ? state.length : 0;
  }

  /** A text's UTF-8 bytes, read on. */
  text(value: string): this {
    return this.bytes(ENCODER.encode(value));
  }

  bytes(data: Uint8Array): this {
    this.length += data.length;
    const all = new Uint8Array(this.tail.length + data.length);
    all.set(this.tail);
    all.set(data, this.tail.length);
    const whole = all.length - (all.length % 64);
    const view = new DataView(all.buffer, all.byteOffset, all.byteLength);
    for (let block = 0; block < whole; block += 64) compress(this.h, view, block);
    this.tail = all.slice(whole);
    return this;
  }

  /** Where it stands, as plain data: what the next part goes on from. */
  state(): Sha256State {
    let tail = "";
    for (const byte of this.tail) tail += HEX[byte]!;
    return { h: [...this.h], tail, length: this.length };
  }

  /** The digest of every byte read, as lowercase hex; the state is left as it was. */
  hex(): string {
    const h = Uint32Array.from(this.h);
    const bitLength = this.length * 8;
    const padded = new Uint8Array(((this.tail.length + 9 + 63) >> 6) << 6);
    padded.set(this.tail);
    padded[this.tail.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor(bitLength / 2 ** 32));
    view.setUint32(padded.length - 4, bitLength >>> 0);
    for (let block = 0; block < padded.length; block += 64) compress(h, view, block);
    let hex = "";
    for (let i = 0; i < 8; i++) {
      const word = h[i]!;
      hex += HEX[word >>> 24]! + HEX[(word >>> 16) & 0xff]! + HEX[(word >>> 8) & 0xff]! + HEX[word & 0xff]!;
    }
    return hex;
  }
}

/** One 64-byte block of `view` at `block` into the eight words `h`. */
function compress(h: Uint32Array, view: DataView, block: number): void {
  const w = new Uint32Array(64);
  for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
  for (let i = 16; i < 64; i++) {
    const a = w[i - 15]!;
    const b = w[i - 2]!;
    const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
    const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
    w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
  }
  let a: number = h[0]!;
  let b: number = h[1]!;
  let c: number = h[2]!;
  let d: number = h[3]!;
  let e: number = h[4]!;
  let f: number = h[5]!;
  let g: number = h[6]!;
  let hh: number = h[7]!;
  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const ch = (e & f) ^ (~e & g);
    const t1 = (hh + S1 + ch + K[i]! + w[i]!) >>> 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (S0 + maj) >>> 0;
    hh = g;
    g = f;
    f = e;
    e = (d + t1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) >>> 0;
  }
  h[0] = (h[0]! + a) >>> 0;
  h[1] = (h[1]! + b) >>> 0;
  h[2] = (h[2]! + c) >>> 0;
  h[3] = (h[3]! + d) >>> 0;
  h[4] = (h[4]! + e) >>> 0;
  h[5] = (h[5]! + f) >>> 0;
  h[6] = (h[6]! + g) >>> 0;
  h[7] = (h[7]! + hh) >>> 0;
}
