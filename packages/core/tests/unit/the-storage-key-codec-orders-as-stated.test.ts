import { describe, expect, it } from "vitest";
import { nameKey } from "../../src/labels.js";
import { compareKeys, decodeKey, encodeKey, foldBytes, prefixRange, stringPrefixRange, type KeyPart } from "../../src/storage/key.js";

/*
 * THE KEY CODEC ORDERS AS IT STATES (docs/larger-apps.md, D2 and D11): each
 * list below is written in the order the codec says it keeps, and encoding
 * every part and sorting the bytes must give the list back.
 */
const inOrder = (parts: readonly KeyPart[][]): void => {
  const shuffled = parts.map((p, i) => [p, (i * 7919) % 97] as const).sort((a, b) => a[1] - b[1]).map(([p]) => p);
  const sorted = shuffled.map((p) => [p, encodeKey(p)] as const).sort((a, b) => compareKeys(a[1], b[1])).map(([p]) => p);
  expect(sorted).toEqual(parts);
};

describe("the key codec", () => {
  it("orders numbers by value, negatives and infinities included, and writes -0 as 0", () => {
    inOrder([[-Infinity], [-1e300], [-2], [-1.5], [-1], [-Number.MIN_VALUE], [0], [Number.MIN_VALUE], [0.5], [1], [2], [10], [1e300], [Infinity]]);
    expect(compareKeys(encodeKey([-0]), encodeKey([0]))).toBe(0);
    expect(() => encodeKey([Number.NaN])).toThrow(/NaN/);
  });

  it("orders strings and ids by code point, which is not JavaScript's own < for astral characters", () => {
    inOrder([[""], ["A"], ["B"], ["a"], ["a\u0000"], ["a\u0000b"], ["a\u0001"], ["ab"], ["n10"], ["n2"], ["z"], ["é"], ["\uE000"], ["😀"]]);
    expect("😀" < "\uE000").toBe(true);
  });

  it("orders folded text with case and marks folded, spaces trimmed, digit runs by value, and ties by the text as written", () => {
    inOrder([
      [{ folded: "" }],
      [{ folded: "2" }],
      [{ folded: "10" }],
      [{ folded: " a " }],
      [{ folded: "a" }],
      [{ folded: "A1" }],
      [{ folded: "a02" }],
      [{ folded: "a2" }],
      [{ folded: "a2b" }],
      [{ folded: "a10" }],
      [{ folded: "a0000000000000000000000000000000000000000099" }],
      [{ folded: "a100" }],
      [{ folded: "a99999999999999999999" }],
      [{ folded: "Apple" }],
      [{ folded: "apple" }],
      [{ folded: "eclair" }],
      [{ folded: "Éclair" }],
      [{ folded: "éclair" }],
      [{ folded: "File 9" }],
      [{ folded: "file 10" }],
      [{ folded: "Zebra" }],
    ]);
  });

  it("folds compatibility forms, case one code point at a time, and ß as ss", () => {
    const same = (a: string, b: string) => expect(compareKeys(foldBytes(a), foldBytes(b)), `${a} and ${b}`).toBe(0);
    same("ΑΣ", "ασ");
    same("Straße", "STRASSE");
    same("Ａ１", "a1");
    same("Ångström", "angstrom");
    expect(compareKeys(foldBytes("ø"), foldBytes("o"))).not.toBe(0);
  });

  it("folds alike every two names nameKey calls equal, spaces trimmed and runs of them one", () => {
    const same = (a: string, b: string) => Buffer.from(foldBytes(a)).equals(Buffer.from(foldBytes(b)));
    expect(same("  Amber   Ledger ", "amber ledger")).toBe(true);
    expect(same("amber\t\nledger", "AMBER LEDGER")).toBe(true);
    expect(same("Café\u00a0Noir", "cafe noir")).toBe(true);
    // The capital sharp s lowers to "ß" in a name, and so folds as "ß" does.
    expect(same("ẞ", "ß")).toBe(true);
    // Different names may share a fold (digit runs by value), never the other way round.
    expect(same("A-01", "A-1")).toBe(true);
    expect(nameKey("A-01")).not.toBe(nameKey("A-1"));
    const alphabet = ["a", "A", "é", "É", "e\u0301", " ", "  ", "\t", "\u00a0", "ß", "ẞ", "SS", "Σ", "σ", "ς", "ﬁ", "fi", "Ａ", "1", "01", "ǅ", "Ǆ", "ǆ", "İ", "i", "-"];
    let seed = 7;
    const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648);
    const byName = new Map<string, string[]>();
    for (let n = 0; n < 4_000; n++) {
      const text = Array.from({ length: 1 + Math.floor(random() * 6) }, () => alphabet[Math.floor(random() * alphabet.length)]).join("");
      byName.set(nameKey(text), [...(byName.get(nameKey(text)) ?? []), text]);
    }
    for (const [name, texts] of byName) for (const text of texts) expect(same(text, texts[0]!), `${JSON.stringify(text)} and ${JSON.stringify(texts[0])}, both ${JSON.stringify(name)}`).toBe(true);
  });

  it("refuses a string with a lone surrogate, which UTF-8 cannot hold", () => {
    expect(() => encodeKey(["\uD800"])).toThrow(/lone surrogate/);
    expect(() => encodeKey([{ folded: "a\uDC00" }])).toThrow(/lone surrogate/);
    expect(decodeKey(encodeKey(["😀"]))).toEqual(["😀"]);
  });

  it("orders parts of different types null, number, string, folded text, bytes", () => {
    inOrder([[null], [-1], [1e9], [""], ["zzz"], [{ folded: "" }], [{ folded: "zzz" }], [new Uint8Array(0)], [Uint8Array.of(0)], [Uint8Array.of(0, 0)], [Uint8Array.of(255)]]);
  });

  it("orders tuples part by part, a tuple before every tuple it begins", () => {
    inOrder([["K"], ["K", "task"], ["K", "task", "a0"], ["K", "task", "a0", "t1"], ["K", "task", "a0", "t2"], ["K", "task", "a1"], ["K", "taskx"], ["K#"], ["Ka"]]);
  });

  it("decodes every key to the tuple it was written from", () => {
    const tuples: KeyPart[][] = [[], [null], [0], [-1.25, 3], ["", "a\u0000b", "😀"], [{ folded: "Éclair 12" }], [Uint8Array.of(0, 255, 0, 1)], ["F", "task", "due", 1_700_000_000_000, "a0", "t1"]];
    for (const tuple of tuples) expect(decodeKey(encodeKey(tuple))).toEqual(tuple);
  });

  it("refuses a part it cannot place, and bytes it did not write", () => {
    expect(() => encodeKey([true as unknown as KeyPart])).toThrow(TypeError);
    expect(() => decodeKey(Uint8Array.of(0x99))).toThrow(RangeError);
    expect(() => decodeKey(Uint8Array.of(0x20, 0x61))).toThrow(RangeError);
  });

  it("answers a prefix's range holding every key that extends the tuple and none that does not", () => {
    const range = prefixRange(["K", "task"]);
    const inside = [encodeKey(["K", "task"]), encodeKey(["K", "task", "a"]), encodeKey(["K", "task", Uint8Array.of(255, 255)]), encodeKey(["K", "task", null])];
    const outside = [encodeKey(["K"]), encodeKey(["K", "taskx"]), encodeKey(["K", "tas"]), encodeKey(["K#", "task"])];
    for (const key of inside) expect(compareKeys(key, range.from) >= 0 && compareKeys(key, range.to) < 0).toBe(true);
    for (const key of outside) expect(compareKeys(key, range.from) >= 0 && compareKeys(key, range.to) < 0).toBe(false);
  });

  it("answers a string prefix's range holding exactly the strings that begin with it", () => {
    const range = stringPrefixRange(["F", "task", "ref"], "ab");
    const within = (key: Uint8Array) => compareKeys(key, range.from) >= 0 && compareKeys(key, range.to) < 0;
    for (const value of ["ab", "abc", "ab\u0000", "ab😀", "ab\u{10FFFF}z"]) expect(within(encodeKey(["F", "task", "ref", value, "r", "id"])), value).toBe(true);
    for (const value of ["a", "aa", "ac", "b", "AB"]) expect(within(encodeKey(["F", "task", "ref", value, "r", "id"])), value).toBe(false);
  });
});
