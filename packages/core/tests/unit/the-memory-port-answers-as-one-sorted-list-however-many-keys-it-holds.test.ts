import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { compareKeys, encodeKey, type Key } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import type { StoragePort, Write } from "../../src/storage/port.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";

/*
 * THE MEMORY PORT ANSWERS AS ONE SORTED LIST HOWEVER MANY KEYS IT HOLDS.
 * It keeps its keys in runs, so a write moves the keys of one run rather
 * than every key it holds (a large app's history is many keys). Across
 * thousands of keys, in batches large and small, every get and every scan,
 * forward and back, from any key to any other and to any limit, answers
 * what the SQLite port answers for the same writes: runs split, emptied
 * and taken out by deletes and range deletes alike.
 */

/** A small deterministic generator, so a failure is the same failure each run. */
function generator(seed: number) {
  let state = seed >>> 0;
  return (below: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % below;
  };
}

const keyOf = (n: number): Key => encodeKey(["k", Math.floor(n / 100), `r${n % 100}`]);
const valueOf = (n: number, round: number): Uint8Array => Uint8Array.of(n & 0xff, round & 0xff);

function scanAll(port: StoragePort, from: Key, to: Key, limit: number, reverse: boolean) {
  return [...port.scan({ from, to, limit, reverse })].map(([key, value]) => [[...key], [...value]]);
}

describe("the memory port answers as one sorted list however many keys it holds", () => {
  it("answers every get and scan as the SQLite port does, through thousands of puts, deletes and range deletes in batches large and small", () => {
    const memory = memoryPort();
    const sqlite = sqlitePort({ database: new DatabaseSync(":memory:") });
    const next = generator(7);
    const SPACE = 20_000;
    for (let round = 0; round < 60; round++) {
      const writes: Write[] = [];
      const size = round % 5 === 0 ? 3_000 : 1 + next(200);
      for (let at = 0; at < size; at++) {
        const pick = next(100);
        const n = next(SPACE);
        if (pick < 75) writes.push({ put: keyOf(n), value: valueOf(n, round) });
        else if (pick < 97) writes.push({ delete: keyOf(n) });
        else {
          const width = next(round % 7 === 0 ? 4_000 : 300);
          writes.push({ deleteRange: { from: keyOf(n), to: keyOf(n + width) } });
        }
      }
      memory.batch(writes);
      sqlite.batch(writes);
      for (let probe = 0; probe < 20; probe++) {
        const a = next(SPACE + 200);
        const b = a + next(probe % 4 === 0 ? SPACE : 2_500);
        const limit = probe % 3 === 0 ? Number.MAX_SAFE_INTEGER : 1 + next(1_500);
        for (const reverse of [false, true]) expect(scanAll(memory, keyOf(a), keyOf(b), limit, reverse)).toEqual(scanAll(sqlite, keyOf(a), keyOf(b), limit, reverse));
        const asked = Array.from({ length: 30 }, () => keyOf(next(SPACE)));
        expect(memory.get(asked)).toEqual(sqlite.get(asked));
      }
    }
    // The whole of what each holds, in order, at the end.
    const everything = (port: StoragePort) => scanAll(port, Uint8Array.of(), Uint8Array.of(0xff), Number.MAX_SAFE_INTEGER, false);
    const held = everything(memory);
    expect(held.length).toBeGreaterThan(2_000);
    expect(held).toEqual(everything(sqlite));
    for (let at = 1; at < held.length; at++) expect(compareKeys(Uint8Array.from(held[at - 1]![0]!), Uint8Array.from(held[at]![0]!))).toBeLessThan(0);
  }, 60_000);

  it("is empty again once every key is taken out, and takes keys again after", () => {
    const port = memoryPort();
    port.batch(Array.from({ length: 5_000 }, (_, n) => ({ put: keyOf(n), value: valueOf(n, 0) })));
    port.batch([{ deleteRange: { from: keyOf(0), to: keyOf(5_000) } }]);
    expect(port.scan({ from: Uint8Array.of(), to: Uint8Array.of(0xff), limit: 10 })).toEqual([]);
    expect(port.scan({ from: Uint8Array.of(), to: Uint8Array.of(0xff), limit: 10, reverse: true })).toEqual([]);
    port.batch([{ put: keyOf(3), value: valueOf(3, 1) }]);
    expect(port.get([keyOf(3), keyOf(4)])).toEqual([valueOf(3, 1), undefined]);
  });
});
